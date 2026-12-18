<script setup lang="ts">
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { basicSetup } from 'codemirror';
import { EditorView } from '@codemirror/view';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{ value: string }>();
const emit = defineEmits<{ change: [value: string] }>();

const containerRef = ref<HTMLDivElement>(null);
let view: EditorView = null;

onMounted(() => {
  view = new EditorView({
    doc: props.value,
    parent: containerRef.value,
    extensions: [
      basicSetup,
      javascript(),
      oneDark,
      EditorView.theme({
        '&': { height: '100%', maxHeight: '100%' },
        '.cm-scroller': { overflow: 'auto' },
        '&.cm-focused': { outline: 'none' },
      }),
      EditorView.updateListener.of((vu) => {
        if (vu.docChanged) {
          emit('change', vu.state.doc.toString());
        }
      }),
    ],
  });
});

watch(
  () => props.value,
  (value) => {
    if (!view) return;
    const current = view.state.doc.toString();
    if (value !== current) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value || '' },
      });
    }
  }
);

onBeforeUnmount(() => {
  if (view) {
    view.destroy();
    view = null;
  }
});
</script>

<template>
  <div ref="containerRef" class="h-full w-full text-sm"></div>
</template>

<style scoped>
:deep(.cm-editor) {
  background-color: var(--color-code-bg) !important;
}

:deep(.cm-editor .cm-gutters) {
  background-color: var(--color-code-bg);
  border-right: 1px solid var(--color-border-subtle);
}
</style>