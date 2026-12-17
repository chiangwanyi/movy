import { ArrayBufferTarget, Muxer } from 'webm-muxer';

interface WebmExporterOptions {
  width: number;
  height: number;
  fps: number;
  bitrate?: number;
}

interface CodecChoice {
  webmCodec: string;
  encoderCodec: string;
  config: VideoEncoderConfig;
}

export default class WebmExporter {
  private muxer: Muxer<ArrayBufferTarget>;

  private encoder: VideoEncoder;

  private fps: number;

  private frameCount = 0;

  private keyFrameInterval: number;

  private target: ArrayBufferTarget;

  private error: Error | null = null;

  private constructor(
    muxer: Muxer<ArrayBufferTarget>,
    encoder: VideoEncoder,
    target: ArrayBufferTarget,
    fps: number
  ) {
    this.muxer = muxer;
    this.encoder = encoder;
    this.target = target;
    this.fps = fps;
    this.keyFrameInterval = Math.max(1, Math.round(fps * 2));
  }

  static async create({
    width,
    height,
    fps,
    bitrate,
  }: WebmExporterOptions): Promise<WebmExporter> {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
      throw new Error('WebCodecs is not supported in this browser. Try format "webm-fast".');
    }

    const resolvedBitrate =
      bitrate ?? Math.min(20_000_000, Math.max(1_000_000, Math.round(width * height * fps * 0.15)));

    const candidates: { webmCodec: string; codec: string }[] = [
      { webmCodec: 'V_VP9', codec: 'vp09.00.10.08' },
      { webmCodec: 'V_VP8', codec: 'vp8' },
    ];

    let choice: CodecChoice | null = null;
    for (const candidate of candidates) {
      const config: VideoEncoderConfig = {
        codec: candidate.codec,
        width,
        height,
        bitrate: resolvedBitrate,
        framerate: fps,
        latencyMode: 'quality',
      };
      try {
        const support = await VideoEncoder.isConfigSupported(config);
        if (support.supported) {
          choice = { webmCodec: candidate.webmCodec, encoderCodec: candidate.codec, config };
          break;
        }
      } catch {
        // Try the next codec.
      }
    }
    if (!choice) {
      throw new Error('No supported WebM video encoder configuration found.');
    }

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: choice.webmCodec,
        width,
        height,
        frameRate: fps,
      },
      firstTimestampBehavior: 'offset',
    });

    let exporter: WebmExporter;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        exporter.muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        if (exporter) exporter.error = err;
      },
    });
    encoder.configure(choice.config);
    exporter = new WebmExporter(muxer, encoder, target, fps);
    return exporter;
  }

  async addFrame(canvas: HTMLCanvasElement, index?: number): Promise<void> {
    if (this.error) throw this.error;
    const i = index ?? this.frameCount;
    this.frameCount = i + 1;
    const duration = Math.round(1_000_000 / this.fps);
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((i * 1_000_000) / this.fps),
      duration,
    });
    try {
      this.encoder.encode(frame, {
        keyFrame: i % this.keyFrameInterval === 0,
      });
    } finally {
      frame.close();
    }

    while (this.encoder.encodeQueueSize > 4 && !this.error) {
      // Wait for the encoder to drain before queueing more work.
      // eslint-disable-next-line no-await-in-loop
      await new Promise<void>((resolve) => {
        const onDequeue = () => {
          this.encoder.removeEventListener('dequeue', onDequeue);
          resolve();
        };
        this.encoder.addEventListener('dequeue', onDequeue);
      });
    }
  }

  async finish(): Promise<Blob> {
    if (this.error) throw this.error;
    await this.encoder.flush();
    this.encoder.close();
    this.muxer.finalize();
    return new Blob([this.target.buffer], { type: 'video/webm' });
  }

  close() {
    if (this.encoder.state !== 'closed') {
      this.encoder.close();
    }
  }
}