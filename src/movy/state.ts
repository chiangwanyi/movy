import gsap from 'gsap';
import type { Camera, Group, Scene, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
import type WebmMediaRecorder from '../utils/WebmMediaRecorder';
import type { GroupObject } from './objects';
import type { Marker, Timeline } from './types';

export const debug = false;

/*
 * three.js r155 起默认改用物理正确的光照模型（原 `useLegacyLights` 默认值由
 * true 变为 false），同一 intensity 的等效亮度约为旧版的 1/PI。movy 在
 * r132 时代固定下来的默认观感是按旧模型调的，这里统一乘 PI 以保持既有
 * 脚本（含 src/examples 下全部示例）的视觉效果不变。该开关在 r165 之后
 * 已被 three.js 移除，无法通过渲染器配置还原。
 */
export const LEGACY_LIGHT_MULTIPLIER = Math.PI;

export const DEFAULT_LINE_WIDTH = 0.02;
export const DEFAULT_POINT_SIZE = 0.1;
export const DEG2RAD = Math.PI / 180;
export const defaultAxesLabelScale = 0.25;

gsap.ticker.remove(gsap.updateRoot);

export let renderTargetWidth = 1920;
export let renderTargetHeight = 1080;
export let framerate = 30;
export const viewportHeight = 10;
export let motionBlurSamples = 1;
export const globalTimeline = gsap.timeline({ paused: true });
export const mainTimeline = gsap.timeline();

export interface MovyApp {
  defaultDuration: number;
  defaultEase: string;

  activeLayer: string;
  composer: EffectComposer;
  lightGroup?: Group;

  scene: Scene;
  root: GroupObject;
  mainCamera: Camera;

  uiScene: Scene;
  uiRoot: GroupObject;
  uiCamera: Camera;

  renderTarget: WebGLRenderTarget;
  rng: any;

  enableShadow: boolean;

  bloomPass?: UnrealBloomPass;
  fxaaPass?: ShaderPass;
  glitchPass?: any;

  font: string;
  fontSize: number;

  lineWidth: number;
}

export let app: MovyApp;
export let renderer: WebGLRenderer;

export const runtime: {
  lastTimestamp: number;
  timeElapsed: number;
  exportingFrames: boolean;
  recorder: WebmMediaRecorder | undefined;
  exportFileName: string | undefined;
} = {
  lastTimestamp: undefined,
  timeElapsed: 0,
  exportingFrames: false,
  recorder: undefined,
  exportFileName: undefined,
};

export let promise: Promise<void> = new Promise((resolve) => {
  resolve();
});

export function setPromise(p: Promise<void>) {
  promise = p;
}

export function enqueue(task: () => void | Promise<void>): Promise<void> {
  promise = promise.then(task);
  return promise;
}

export function setApp(value: MovyApp) {
  app = value;
}

export function setRenderer(value: WebGLRenderer) {
  renderer = value;
}

export function setResolutionSize(w: number, h: number) {
  renderTargetWidth = w;
  renderTargetHeight = h;
}

export function setFramerate(fps: number) {
  framerate = fps;
}

export function setMotionBlurSamples(samples: number) {
  motionBlurSamples = samples;
}

globalTimeline.add(mainTimeline, '0');

export function getMarkers(): Marker[] {
  return Object.keys(mainTimeline.labels).map((name) => ({
    name,
    time: mainTimeline.labels[name],
  }));
}

export function getTimeline(): Timeline {
  return {
    animations: mainTimeline.getChildren().map((child) => {
      return { t: child.startTime() };
    }),
    markers: getMarkers(),
    duration: globalTimeline.duration(),
  };
}
