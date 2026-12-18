<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden bg-surface text-gray-200">
    <header
      class="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-panel px-4"
    >
      <div class="flex min-w-0 items-center gap-3">
        <span class="shrink-0 select-none text-sm font-semibold tracking-wide text-white">movy.js</span>
        <span class="h-4 w-px bg-border-subtle"></span>
        <span class="truncate text-sm text-gray-300">{{ currentInstance?.name || '未选择实例' }}</span>
        <span v-if="dirty" class="shrink-0 text-xs text-amber-400">未保存</span>
        <span v-else-if="savedAt" class="shrink-0 text-xs text-gray-500">已保存</span>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <select
          v-model="exportFormat"
          class="rounded-md border border-border-subtle bg-surface px-2 py-1.5 text-sm text-gray-300 outline-none focus:border-accent"
          aria-label="导出格式"
        >
          <option value="webm">WebM (逐帧)</option>
          <option value="webm-fast">WebM (实时)</option>
          <option value="png">PNG 序列 (.tar)</option>
        </select>
        <button
          type="button"
          :disabled="uiDisabled"
          class="rounded-md bg-danger px-4 py-1.5 text-sm font-medium text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-50"
          @click.prevent="exportVideo()"
        >
          {{ isExporting ? 'Exporting…' : 'EXPORT (ctrl-m)' }}
        </button>
      </div>
    </header>

    <main class="flex min-h-0 flex-1 overflow-hidden">
      <!-- 项目 / 实例树 -->
      <ProjectExplorer
        :items="instances"
        :dirs="instanceDirs"
        :folders="instanceFolders"
        :current="currentInstance"
        :disabled="uiDisabled"
        @select="selectInstance"
        @delete="removeInstance"
        @delete-folder="removeFolder"
        @created="handleCreated"
        @changed="refreshInstances"
      />

      <!-- 预览 -->
      <section class="flex min-h-0 min-w-0 flex-1 flex-col">
        <div class="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black p-4">
          <div class="relative w-full">
            <div
              ref="containerRef"
              class="relative w-full"
              :style="{ paddingTop: `${(1 / aspect) * 100}%` }"
            ></div>
            <div
              v-if="isLoading"
              class="absolute inset-0 z-10 flex items-center justify-center gap-3 bg-black/95 text-sm tracking-wider text-gray-400"
            >
              <span
                class="h-4 w-4 animate-spin rounded-full border-2 border-gray-600 border-t-accent"
              ></span>
              loading…
            </div>
          </div>
        </div>
        <Timeline
          :timeline="timeline"
          :position="position"
          :playing="playing"
          :disabled="uiDisabled"
          @seek="seek"
          @play="play"
          @pause="pause"
          @step="stepFrames"
        />
      </section>

      <!-- 代码 + 导出管理 -->
      <section class="flex w-[420px] shrink-0 flex-col border-l border-border-subtle bg-code-bg">
        <div class="relative min-h-0 flex-1 overflow-hidden">
          <CodeMirrorEditor :value="sourceCode" @change="setLiveCode" />
          <div class="absolute right-3 top-3 z-10 flex gap-2">
            <button
              type="button"
              :disabled="!currentInstance || currentInstance.readonly"
              class="rounded-md border border-border-subtle bg-panel/80 px-3 py-1.5 text-xs font-medium text-gray-300 backdrop-blur transition hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              @click.prevent="saveCurrent()"
            >
              保存 (ctrl-s)
            </button>
            <button
              type="button"
              class="rounded-md bg-emerald-600/80 px-3 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-emerald-500"
              @click.prevent="runCode(liveCode)"
            >
              RUN (ctrl-enter)
            </button>
          </div>
        </div>

        <div class="flex h-56 shrink-0 flex-col border-t border-border-subtle bg-panel">
          <div class="flex items-center justify-between px-3 py-2">
            <span class="text-xs font-medium tracking-wider text-gray-500 uppercase">导出管理</span>
            <button
              type="button"
              class="text-xs text-gray-500 transition hover:text-white"
              @click="refreshExports"
            >
              刷新
            </button>
          </div>

          <div v-if="isExporting" class="px-3 pb-2">
            <div class="h-1.5 w-full overflow-hidden rounded bg-white/10">
              <div
                class="h-full bg-accent transition-[width]"
                :style="{ width: `${Math.round(exportProgress * 100)}%` }"
              ></div>
            </div>
            <p class="mt-1 text-[11px] text-gray-400">
              {{ exportStatus || '导出中…' }} {{ Math.round(exportProgress * 100) }}%
            </p>
          </div>

          <ul class="min-h-0 flex-1 overflow-auto px-1 pb-1">
            <li
              v-for="item in exports"
              :key="item.name"
              class="group flex items-center gap-2 rounded px-2 py-1.5 hover:bg-white/5"
            >
              <span
                class="shrink-0 rounded px-1 text-[10px]"
                :class="
                  item.format === 'webm'
                    ? 'bg-blue-500/20 text-blue-300'
                    : 'bg-purple-500/20 text-purple-300'
                "
              >
                {{ item.format.toUpperCase() }}
              </span>
              <span class="min-w-0 flex-1 truncate text-xs text-gray-300" :title="item.name">
                {{ item.name }}
              </span>
              <span class="shrink-0 text-[10px] text-gray-500">{{ formatSize(item.size) }}</span>
              <a
                :href="exportDownloadUrl(item.name)"
                class="shrink-0 rounded px-1 text-xs text-accent opacity-0 transition group-hover:opacity-100 hover:text-white"
                :download="item.name"
                title="下载"
              >
                ↓
              </a>
              <button
                type="button"
                class="shrink-0 rounded px-1 text-xs text-gray-500 opacity-0 transition group-hover:opacity-100 hover:text-red-400"
                :title="`删除 ${item.name}`"
                @click="removeExport(item)"
              >
                ✕
              </button>
            </li>
            <li v-if="!exports.length" class="px-2 py-2 text-xs text-gray-500">
              还没有导出文件，点击右上角 EXPORT 生成。
            </li>
          </ul>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import CodeMirrorEditor from './components/CodeMirrorEditor.vue';
import ProjectExplorer from './components/ProjectExplorer.vue';
import Timeline from './components/Timeline.vue';
import {
  deleteExport,
  deleteFolder,
  deleteInstance,
  exportDownloadUrl,
  listExports,
  listInstances,
  readInstance,
  saveInstance,
  uploadExport,
  type ExportInfo,
  type InstanceDirInfo,
  type InstanceFolderInfo,
  type InstanceInfo,
} from './api';
import type { Timeline as TimelineData } from './movy/types';
import { getParameterByName, getFileNameWithoutExtension } from './utils/editorUtils';
import './style/editor.css';

const containerRef = ref<HTMLDivElement>(null);
const isExporting = ref(false);
const isLoading = ref(false);
const sourceCode = ref('');
const liveCode = ref('');
const dirty = ref(false);
const savedAt = ref(0);
const iframe = ref<HTMLIFrameElement>(null);
const aspect = ref(16 / 9);
const timeline = ref<TimelineData>(null);
const position = ref(0);
const playing = ref(false);

const instances = ref<InstanceInfo[]>([]);
const instanceDirs = ref<InstanceDirInfo[]>([]);
const instanceFolders = ref<InstanceFolderInfo[]>([]);
const writeRoot = ref<string>(null);
const currentInstance = ref<InstanceInfo>(null);

const exports = ref<ExportInfo[]>([]);
const exportFormat = ref('webm');
const exportProgress = ref(0);
const exportStatus = ref('');

let saveTimer: ReturnType<typeof setTimeout> | undefined;

const uiDisabled = computed(() => isLoading.value || isExporting.value);

function isCurrent(item: InstanceInfo) {
  return currentInstance.value?.path === item.path && currentInstance.value?.folder === item.folder;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}



function setLiveCode(value: string) {
  liveCode.value = value;
  if (!currentInstance.value || currentInstance.value.readonly) return;
  if (value === sourceCode.value) return;
  dirty.value = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveCurrent(true), 800);
}

async function saveCurrent(silent = false) {
  if (!currentInstance.value || currentInstance.value.readonly) return;
  if (saveTimer) clearTimeout(saveTimer);
  const content = liveCode.value;
  try {
    await saveInstance(currentInstance.value.path, content);
    sourceCode.value = content;
    dirty.value = false;
    savedAt.value = Date.now();
    await refreshInstances();
  } catch (err) {
    if (!silent) console.error('Save failed:', err);
  }
}

async function refreshInstances() {
  const data = await listInstances();
  instances.value = data.items;
  instanceDirs.value = data.dirs;
  instanceFolders.value = data.folders;
  writeRoot.value = data.writeRoot;
}

async function refreshExports() {
  try {
    exports.value = await listExports();
  } catch (err) {
    console.error('Failed to list exports:', err);
  }
}

async function selectInstance(item: InstanceInfo) {
  if (uiDisabled.value) return;
  if (isCurrent(item)) return;
  if (dirty.value) await saveCurrent();
  window.history.pushState(null, '', `?file=${encodeURIComponent(item.path)}`);
  await loadAnimation(item.path);
}

async function handleCreated(item: InstanceInfo) {
  await refreshInstances();
  await selectInstance(item);
}

function resetPreview() {
  if (iframe.value) {
    iframe.value.remove();
    iframe.value = null;
  }
  if (containerRef.value) {
    while (containerRef.value.firstChild) containerRef.value.firstChild.remove();
  }
  currentInstance.value = null;
  sourceCode.value = '';
  liveCode.value = '';
  dirty.value = false;
  timeline.value = null;
  position.value = 0;
  playing.value = false;
}

async function removeInstance(item: InstanceInfo) {
  if (item.readonly) return;
  if (!window.confirm(`确认删除实例 ${item.name}？此操作会删除磁盘文件。`)) return;
  try {
    await deleteInstance(item.path);
    await refreshInstances();
    if (isCurrent(item)) {
      // 切到列表里的第一个可用实例；没有就清空预览
      const next = instances.value.find((candidate) => !candidate.readonly) || instances.value[0];
      resetPreview();
      if (next) await selectInstance(next);
    }
  } catch (err) {
    console.error('Delete instance failed:', err);
  }
}

async function removeFolder(target: { folder: string; path: string; root: string }) {
  if (!window.confirm(`确认删除文件夹 ${target.path}？里面的实例会一并删除。`)) return;
  try {
    await deleteFolder(target.path, target.root);
    await refreshInstances();
    const current = currentInstance.value;
    if (current && current.folder === target.folder && current.path.startsWith(`${target.path}/`)) {
      const next = instances.value.find((candidate) => !candidate.readonly) || instances.value[0];
      resetPreview();
      if (next) await selectInstance(next);
    }
  } catch (err) {
    console.error('Delete folder failed:', err);
    window.alert(`删除文件夹失败：${(err as any)?.message || err}`);
  }
}

/** 用户拖动/点击时间轴：先暂停再定位，避免播放头跟播放进度打架。 */
function seek(p: number) {
  if (!iframe.value) return;
  if (playing.value) pause();
  const duration = timeline.value?.duration || 0;
  const target = Math.min(duration, Math.max(0, Number(p) || 0));
  position.value = target;
  iframe.value.contentWindow.postMessage({ type: 'seek', position: target }, '*');
}

function play() {
  if (!iframe.value) return;
  playing.value = true;
  iframe.value.contentWindow.postMessage({ type: 'play' }, '*');
}

function pause() {
  if (!iframe.value) return;
  playing.value = false;
  iframe.value.contentWindow.postMessage({ type: 'pause' }, '*');
}

function stepFrames(frames: number) {
  if (!iframe.value) return;
  if (playing.value) pause();
  playing.value = false;
  iframe.value.contentWindow.postMessage({ type: 'step', frames }, '*');
}

function exportVideo(options?: { name?: string; format?: string }) {
  if (!currentInstance.value && !options) return;
  const name = options?.name || currentInstance.value?.name || 'untitled';
  const format = options?.format || exportFormat.value;
  exportProgress.value = 0;
  exportStatus.value = '准备导出…';
  isExporting.value = true;
  if (iframe.value) {
    iframe.value.contentWindow.postMessage({ type: 'exportVideo', name, format }, '*');
  }
}

async function handleExportReady(data: { name: string; format: string; blob: Blob; metadata: any }) {
  const baseName = getFileNameWithoutExtension(data.name);
  exportStatus.value = '上传到导出目录…';
  try {
    await uploadExport(baseName, data.format, data.blob);
    if (data.metadata) {
      await uploadExport(
        baseName,
        'json',
        new Blob([JSON.stringify(data.metadata, null, 2)], { type: 'application/json' })
      );
    }
    await refreshExports();
    exportStatus.value = '完成';
  } catch (err) {
    console.error('Upload export failed:', err);
    exportStatus.value = `上传失败：${err}`;
  }
  isExporting.value = false;
  exportProgress.value = 1;
}

function runCode(code: string) {
  if (!containerRef.value) {
    return;
  }

  isLoading.value = true;
  timeline.value = null;
  position.value = 0;
  playing.value = false;

  const container = containerRef.value;
  while (container.firstChild) {
    container.firstChild.remove();
  }

  const iframeNew = document.createElement('iframe');
  iframeNew.style.border = 'none';
  iframeNew.style.position = 'absolute';
  iframeNew.style.top = '0';
  iframeNew.style.left = '0';
  iframeNew.style.width = '100%';
  iframeNew.style.height = '100%';
  iframeNew.src = document.URL;
  container.appendChild(iframeNew);

  const imports: Record<string, string> = { movy: __MOVY_MODULE__ };
  const importRegex = /import\s+(?:[^'";]+?from\s+)?["']([^"']+)["']/g;
  let match = importRegex.exec(code);
  while (match) {
    const moduleName = match[1];
    if (!moduleName.startsWith('.') && !moduleName.startsWith('/')) {
      if (!imports[moduleName]) {
        imports[moduleName] = `./${moduleName}.js`;
      }
    }
    match = importRegex.exec(code);
  }

  const doc = iframeNew.contentWindow.document;
  doc.open();
  doc.write('<html><body>');
  doc.write(`<script type="importmap">${JSON.stringify({ imports }, null, 2)}</scr` + `ipt>`);
  doc.write('<script src="mathjax/tex-svg.js"></scr' + 'ipt>');
  if (__MOVY_STYLES__) {
    doc.write(`<link rel="stylesheet" href="${__MOVY_STYLES__}" />`);
  }
  doc.write('<script type="module">');
  doc.write(code.replace(/<\/script>/g, '<\\/scr' + 'ipt>'));
  doc.write('</scr' + 'ipt></body></html>');
  doc.close();

  iframe.value = iframeNew;
}

async function loadAnimation(file: string) {
  isLoading.value = true;
  const rel = file.startsWith('examples/') ? file.slice('examples/'.length) : file;
  try {
    const info = await readInstance(rel);
    currentInstance.value = { ...info };
    sourceCode.value = info.content;
    liveCode.value = info.content;
    dirty.value = false;
    savedAt.value = 0;
    runCode(info.content);
  } catch (err) {
    console.error('Load instance failed:', err);
    isLoading.value = false;
  }
}

async function reloadAnimation() {
  const file = getParameterByName('file');
  if (file) {
    await loadAnimation(file);
    return;
  }
  // 默认优先打开可写实例（第一个非只读项），没有则回退 hello-movy 或列表首项。
  const list = instances.value;
  const fallback = list.find((i) => i.path === 'hello-movy.js' && !i.readonly) || list.find((i) => !i.readonly) || list[0];
  if (fallback) await loadAnimation(fallback.path);
}

async function removeExport(item: ExportInfo) {
  if (!window.confirm(`确认删除导出文件 ${item.name}？`)) return;
  try {
    await deleteExport(item.name);
    await refreshExports();
  } catch (err) {
    console.error('Delete export failed:', err);
  }
}

function isTypingTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  if (!element) return false;
  const tag = element.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A' ||
    element.isContentEditable
  );
}

function onKeyDown(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'Enter') {
      e.preventDefault();
      runCode(liveCode.value);
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      exportVideo();
    } else if (e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrent();
    }
    return;
  }
  if (isTypingTarget(e.target) || uiDisabled.value) return;

  if (e.code === 'Space') {
    e.preventDefault();
    if (playing.value) pause();
    else play();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    stepFrames(e.shiftKey ? -10 : -1);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    stepFrames(e.shiftKey ? 10 : 1);
  } else if (e.key === 'Home') {
    e.preventDefault();
    seek(0);
  } else if (e.key === 'End') {
    e.preventDefault();
    seek(timeline.value?.duration || 0);
  }
}

function handleMessage(event: MessageEvent) {
  if (!event.data || typeof event.data !== 'object' || !event.data.type) {
    return;
  }
  if (event.data.type === 'videoExported') {
    // exportReady 负责收尾；webm-fast 等没有 blob 的路径在 2s 后兜底结束导出态
    window.setTimeout(() => {
      if (isExporting.value && !/上传|完成/.test(exportStatus.value)) {
        isExporting.value = false;
      }
    }, 2000);
  } else if (event.data.type === 'exportFailed') {
    console.error('Export failed:', event.data.message);
    exportStatus.value = `导出失败：${event.data.message}`;
    isExporting.value = false;
  } else if (event.data.type === 'exportReady') {
    handleExportReady(event.data);
  } else if (event.data.type === 'exportProgress') {
    exportProgress.value = event.data.progress || 0;
    exportStatus.value = '逐帧渲染中…';
  } else if (event.data.type === 'scriptLoaded') {
    isLoading.value = false;
    aspect.value = event.data.aspect;
    timeline.value = event.data.timeline;
    playing.value = event.data.playing !== false;
    position.value = 0;
  } else if (event.data.type === 'playbackState') {
    playing.value = !!event.data.playing;
    if (typeof event.data.position === 'number') {
      position.value = event.data.position;
    }
  } else if (event.data.type === 'positionChanged' && !isExporting.value) {
    position.value = event.data.position;
  }
}

function handlePopState() {
  reloadAnimation();
}

onMounted(async () => {
  window.exportVideo = exportVideo;
  window.addEventListener('message', handleMessage);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('popstate', handlePopState);
  await Promise.all([refreshInstances(), refreshExports()]);
  await reloadAnimation();
});

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer);
  window.exportVideo = undefined;
  window.removeEventListener('message', handleMessage);
  window.removeEventListener('keydown', onKeyDown, true);
  window.removeEventListener('popstate', handlePopState);
});
</script>