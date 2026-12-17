<template>
  <div>
    <div
      :style="{
        position: 'fixed',
        zIndex: 10,
        background: 'black',
        borderBottom: '1px solid #808080',
        left: 0,
        right: 0,
      }"
    >
      <div class="pure-menu" style="float: left">
        <ul class="pure-menu-list">
          <li class="pure-menu-item pure-menu-has-children pure-menu-allow-hover">
            <a href="#" class="pure-menu-link">Examples</a>
            <ul class="pure-menu-children">
              <ExampleMenuItem
                v-for="item in examples"
                :key="item.name"
                :item="item"
                :disabled="uiDisabled"
                @select="selectExample"
              />
            </ul>
          </li>
        </ul>
      </div>
      <button
        type="button"
        :class="['pure-button', uiDisabled ? 'pure-button-disabled' : '']"
        :style="{
          background: 'rgb(202, 60, 60)',
          color: 'white',
          float: 'right',
          textShadow: '0 1px 1px rgba(0, 0, 0, 0.2)',
        }"
        @click.prevent="exportVideo()"
      >
        {{ isExporting ? 'Exporting' : 'EXPORT (ctrl-m)' }}
      </button>
    </div>

    <div
      class="pure-g"
      :style="{
        position: 'absolute',
        top: '36px',
        bottom: 0,
        width: '100%',
      }"
    >
      <div class="pure-u-1 pure-u-lg-1-2">
        <div style="position: relative">
          <div
            ref="containerRef"
            :style="{
              position: 'relative',
              width: '100%',
              paddingTop: `${(1 / aspect) * 100}%`,
            }"
          ></div>
          <Slider :timeline="timeline" :position="position" :disabled="uiDisabled" @seek="seek" />
          <div
            v-if="isLoading"
            :style="{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 5,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              background: '#000',
            }"
          >
            (loading...)
          </div>
        </div>
      </div>
      <div
        class="pure-u-1 pure-u-lg-1-2"
        :style="{
          position: 'relative',
          maxHeight: '100%',
          overflow: 'hidden',
          overflowY: 'scroll',
          scrollbarWidth: 'thin',
        }"
      >
        <CodeMirrorEditor :value="sourceCode" @change="setLiveCode" />

        <button
          type="button"
          class="pure-button"
          :style="{
            position: 'absolute',
            background: 'rgba(0, 255, 0, 0.3)',
            color: 'white',
            textShadow: '0 1px 1px rgba(0, 0, 0, 0.2)',
            right: '4px',
            top: '4px',
          }"
          @click.prevent="runCode(liveCode)"
        >
          RUN (ctrl-enter)
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import CodeMirrorEditor from './components/CodeMirrorEditor.vue';
import ExampleMenuItem from './components/ExampleMenuItem.vue';
import Slider from './components/Slider.vue';
import {
  loadFile,
  getParameterByName,
  getFileNameWithoutExtension,
} from './utils/editorUtils';
import 'purecss/build/pure.css';
// grids-responsive.css must come after pure.css
import 'purecss/build/grids-responsive.css';
import './style/editor.css';
import './style/scrollbar.css';

interface TimelineEvent {
  animations: { t: number }[];
  markers: { name: string; time: number }[];
  duration: number;
}

interface ExampleMenuItemData {
  children?: ExampleMenuItemData[];
  name: string;
  path: string;
}

const containerRef = ref<HTMLDivElement>(null);
const isExporting = ref(false);
const isLoading = ref(false);
const sourceCode = ref('');
const liveCode = ref('');
const filePath = ref<string>(null);
const iframe = ref<HTMLIFrameElement>(null);
const aspect = ref(16 / 9);
const timeline = ref<TimelineEvent>(null);
const position = ref(0);

const examples = __EXAMPLES__;

const uiDisabled = computed(() => isLoading.value || isExporting.value);

function setLiveCode(value: string) {
  liveCode.value = value;
}

function seek(p: number) {
  if (iframe.value) {
    iframe.value.contentWindow.postMessage({ type: 'seek', position: p }, '*');
  }
}

function exportVideo(options?: { name?: string; format?: string }) {
  if (iframe.value) {
    iframe.value.contentWindow.postMessage(
      {
        type: 'exportVideo',
        name: options?.name || getFileNameWithoutExtension(filePath.value) || 'untitled',
        format: options?.format,
      },
      '*'
    );
  }
  isExporting.value = true;
}

function runCode(code: string) {
  if (!containerRef.value) {
    return;
  }

  isLoading.value = true;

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

function loadAnimation(file: string) {
  isLoading.value = true;
  return loadFile(file).then((code: string) => {
    filePath.value = file;
    sourceCode.value = code;
    liveCode.value = code;
    return runCode(code);
  });
}

function reloadAnimation() {
  const file = getParameterByName('file');
  if (file) {
    loadAnimation(file);
  } else {
    loadAnimation('examples/hello-movy.js');
  }
}

function selectExample(item: ExampleMenuItemData) {
  if (!uiDisabled.value) {
    window.history.pushState(null, '', `?file=${item.path}`);
    reloadAnimation();
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.ctrlKey) {
    if (e.key === 'Enter') {
      e.preventDefault();
      runCode(liveCode.value);
    } else if (e.key === 'm') {
      e.preventDefault();
      exportVideo();
    }
  }
}

function handleMessage(event: MessageEvent) {
  if (typeof event.data !== 'object' || !event.data.type) {
    return;
  }
  if (event.data.type === 'videoExported') {
    isExporting.value = false;
  } else if (event.data.type === 'exportFailed') {
    console.error('Export failed:', event.data.message);
  } else if (event.data.type === 'scriptLoaded') {
    isLoading.value = false;
    aspect.value = event.data.aspect;
    timeline.value = event.data.timeline;
  } else if (event.data.type === 'positionChanged' && !isExporting.value) {
    position.value = event.data.position;
  }
}

function handlePopState() {
  reloadAnimation();
}

onMounted(() => {
  window.exportVideo = exportVideo;
  window.addEventListener('message', handleMessage);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('popstate', handlePopState);
  reloadAnimation();
});

onBeforeUnmount(() => {
  window.exportVideo = undefined;
  window.removeEventListener('message', handleMessage);
  window.removeEventListener('keydown', onKeyDown, true);
  window.removeEventListener('popstate', handlePopState);
});
</script>