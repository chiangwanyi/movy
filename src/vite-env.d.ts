/// <reference types="vite/client" />

interface ExampleMenuItem {
  children?: ExampleMenuItem[];
  name: string;
  path: string;
}

declare const __EXAMPLES__: ExampleMenuItem[];
declare const __MOVY_MODULE__: string;
declare const __MOVY_STYLES__: string | null;

interface Window {
  exportVideo: (options?: { name?: string; format?: string }) => void;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';

  const component: DefineComponent<Record<string, never>, Record<string, never>, any>;
  export default component;
}

declare module 'seedrandom';