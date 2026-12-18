/// <reference types="vite/client" />

declare const __MOVY_MODULE__: string;

interface Window {
  exportVideo: (options?: { name?: string; format?: string }) => void;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';

  const component: DefineComponent<Record<string, never>, Record<string, never>, any>;
  export default component;
}

declare module 'seedrandom';