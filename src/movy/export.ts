import WebmExporter from '../utils/WebmExporter';
import WebmMediaRecorder from '../utils/WebmMediaRecorder';
import PngTarExporter from '../utils/PngTarExporter';
import FrameBlender from '../utils/FrameBlender';
import { downloadBlob } from '../utils/download';
import { pauseTimeline, playTimeline, renderScene, stepTimeline } from './render';
import {
  framerate,
  getMarkers,
  globalTimeline,
  motionBlurSamples,
  promise,
  renderer,
  runtime,
  setPromise,
} from './state';

function exportVideo({
  resetTiming = true,
  name = document.title,
  format = 'webm',
}: {
  resetTiming?: boolean;
  name?: string;
  format?: 'webm' | 'png' | 'webm-fast';
} = {}) {
  runtime.exportFileName = name;
  if (resetTiming) {
    runtime.lastTimestamp = undefined;
  }

  setPromise(
    promise
      .then(async () => {
      if (format === 'webm-fast') {
        startRealtimeExport(name);
        return;
      }

      // WebCodecs 只在安全上下文（https / localhost / file://）可用；不可用时退回实时录制。
      if (format !== 'png' && (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined')) {
        console.warn('WebCodecs unavailable, falling back to webm-fast export.');
        startRealtimeExport(name);
        return;
      }

      const fps = Math.max(1, framerate);
      const duration = globalTimeline.duration();
      const totalFrames = Math.max(1, Math.ceil(duration * fps));
      const samples = Math.max(1, Math.round(motionBlurSamples || 1));
      const width = renderer.domElement.width;
      const height = renderer.domElement.height;
      const exporter = format === 'png' ? new PngTarExporter() : await WebmExporter.create({ width, height, fps });

      runtime.exportingFrames = true;
      globalTimeline.pause();
      globalTimeline.seek(0, false);
      const blender = samples > 1 ? new FrameBlender(width, height, samples) : null;
      try {
        for (let i = 0; i < totalFrames; i++) {
          const frameTime = i / fps;
          if (blender) {
            for (let s = 0; s < samples; s++) {
              globalTimeline.seek(Math.min(frameTime + (s * 1) / (fps * samples), duration), false);
              renderScene();
              blender.accumulate(renderer.domElement);
            }
            // eslint-disable-next-line no-await-in-loop
            await exporter.addFrame(blender.average());
          } else {
            globalTimeline.seek(Math.min(frameTime, duration), false);
            renderScene();
            // eslint-disable-next-line no-await-in-loop
            await exporter.addFrame(renderer.domElement);
          }
          window.parent.postMessage({ type: 'exportProgress', progress: (i + 1) / totalFrames }, '*');
        }
        const blob = await exporter.finish();
        deliverExport(blob, format === 'png' ? `${name}.tar` : `${name}.webm`, format);
      } finally {
        if (exporter instanceof WebmExporter) {
          exporter.close();
        }
        runtime.exportingFrames = false;
        runtime.lastTimestamp = undefined;
        globalTimeline.seek(0, false);
        globalTimeline.play(0, false);
        window.parent.postMessage({ type: 'videoExported' }, '*');
      }
    })
    .catch((error) => {
      console.error('Export failed:', error);
      runtime.exportingFrames = false;
      runtime.lastTimestamp = undefined;
      window.parent.postMessage(
        { type: 'exportFailed', message: String((error as any)?.message || error) },
        '*'
      );
      window.parent.postMessage({ type: 'videoExported' }, '*');
    })
  );
}

function startRealtimeExport(name: string) {
  runtime.recorder = new WebmMediaRecorder({ name, framerate, autoDownload: false });
  runtime.recorder.start();
  runtime.lastTimestamp = undefined;
  globalTimeline.pause();
  globalTimeline.seek(0, false);
  globalTimeline.eventCallback('onComplete', stopRender);
  globalTimeline.play(0, false);
}

function downloadObjectAsJson(exportObj: any, exportName: string) {
  var dataStr =
    'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportObj, null, 2));
  var downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute('href', dataStr);
  downloadAnchorNode.setAttribute('download', exportName + '.json');
  document.body.appendChild(downloadAnchorNode); // required for firefox
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
}

// 导出完成后：在编辑器 iframe 内时把文件与元数据交给父窗口（由编辑器上传到实例/导出管理服务），
// 独立打开时退回浏览器下载。
function deliverExport(blob: Blob, fileName: string, format: string) {
  const metadata = { markers: getMarkers() };
  if (window.parent !== window) {
    window.parent.postMessage(
      { type: 'exportReady', name: fileName, format, blob, metadata },
      '*'
    );
    return;
  }
  downloadBlob(blob, fileName);
  downloadObjectAsJson(metadata, runtime.exportFileName || fileName.replace(/\.[^.]+$/, ''));
}

function exportVideoMetadata() {
  const data = {
    markers: getMarkers(),
  };
  downloadObjectAsJson(data, runtime.exportFileName);
}

function stopRender() {
  globalTimeline.eventCallback('onComplete', null);

  if (runtime.recorder) {
    const recorder = runtime.recorder;
    runtime.recorder = undefined;
    const blob = recorder.stop();
    if (!(blob instanceof Blob)) {
      window.parent.postMessage({ type: 'videoExported' }, '*');
      return;
    }
    deliverExport(blob, `${recorder.name}.webm`, 'webm-fast');
  }

  window.parent.postMessage({ type: 'videoExported' }, '*');
}

window.addEventListener('message', (event) => {
  if (typeof event.data !== 'object' || !event.data.type) {
    return;
  }

  if (event.data.type === 'seek') {
    seek(event.data.position);
  } else if (event.data.type === 'play') {
    playTimeline();
  } else if (event.data.type === 'pause') {
    pauseTimeline();
  } else if (event.data.type === 'step') {
    stepTimeline(Number(event.data.frames) || 0);
  } else if (event.data.type === 'exportVideo') {
    exportVideo({ name: event.data.name, format: event.data.format });
  }
});

function seek(t: number) {
  const duration = globalTimeline.duration();
  const target = Math.min(duration, Math.max(0, Number(t) || 0));
  globalTimeline.seek(target, false);
}
