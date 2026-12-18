/**
 * movy · 运行时与公开 API 层（runtime.ts）
 *
 * 职责
 *   把 core/model 装配成一个可播放的 movy 应用，并暴露场景脚本使用的全局 API。
 *   - 应用装配：renderer、scene、正交/透视相机、后处理 composer
 *   - 渲染循环与播放控制（含编辑器 iframe 的 postMessage 协议）
 *   - 时间轴快照 getTimeline()（编辑器 Timeline 面板的数据源）
 *   - 帧精确视频导出（WebCodecs / PNG 序列 / 实时录制兜底）
 *   - 公开 API：add* 包装、camera、随机数、渲染设置、导出触发
 *
 * 依赖方向
 *   core.ts  ←  model.ts  ←  runtime.ts（本文件处于最上层）
 *
 * 章节
 *   §1 应用装配
 *   §2 渲染循环
 *   §3 播放控制
 *   §4 时间轴快照
 *   §5 视频导出与消息协议
 *   §6 相机 API
 *   §7 场景与随机数 API
 *   §8 渲染/默认值设置 API
 *   §9 时间轴与批量控制 API
 *   §10 对象创建 API（add*）
 *   §11 对象动画快捷入口
 *   §12 启动入口
 *
 * 结构说明、「改哪里发哪些文件」见 docs/movy-code-map.md。
 */

import gsap from 'gsap';
import seedrandom from 'seedrandom';
import { ArrayBufferTarget, Muxer } from 'webm-muxer';
import {
  Color,
  FogExp2,
  Group,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Camera,
} from 'three';
import type { Material, Object3D } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { GammaCorrectionShader } from 'three/examples/jsm/shaders/GammaCorrectionShader.js';
import TextMeshObject from '../objects/TextMeshObject';
import {
  DEFAULT_LINE_WIDTH,
  DEG2RAD,
  app,
  createOpacityAnimation,
  createTransformAnimation,
  enqueue,
  framerate,
  getAnimationTag,
  getMarkers,
  globalTimeline,
  mainTimeline,
  motionBlurSamples,
  promise,
  renderer,
  renderTargetHeight,
  renderTargetWidth,
  runtime,
  setApp,
  setFramerate,
  setMotionBlurSamples,
  setPromise,
  setRenderer,
  setResolutionSize,
  toThreeColor,
  toThreeVector3,
  viewportHeight,
  type AddArrowParameters,
  type AddAxes2DParameters,
  type AddAxes3DParameters,
  type AddCircleOutlineParameters,
  type AddCircleParameters,
  type AddConeParameters,
  type AddFrustumParameters,
  type AddGridParameters,
  type AddGroupParameters,
  type AddImageParameters,
  type AddLineParameters,
  type AddObjectParameters,
  type AddOutlineParameters,
  type AddPolygonParameters,
  type AddRectParameters,
  type AddText3DParameters,
  type AddTextOutlineParameters,
  type AddTextParameters,
  type AnimationParameters,
  type DollyZoomParameters,
  type MoveCameraParameters,
  type MoveObjectParameters,
  type MovyApp,
  type Shake2DParameters,
  type Timeline,
  type TimelineClip,
  type TimelineClipCategory,
  type TimelineTrack,
} from './core';
import {
  Axes3DObject,
  FrustumObject,
  GeometryObject,
  GroupObject,
  LineObject,
  SceneObject,
  TexObject,
  TextObject,
} from './model';

// ============================================================================
// §1 应用装配
// ============================================================================

export function createOrthographicCamera() {
  const aspect = renderTargetWidth / renderTargetHeight;
  const camera = new OrthographicCamera(
    (viewportHeight * aspect) / -2,
    (viewportHeight * aspect) / 2,
    viewportHeight / 2,
    viewportHeight / -2,
    -1000,
    1000
  );

  camera.position.set(0, 0, 10);
  return camera;
}

export function createPerspectiveCamera(): Camera {
  // This will ensure the size of 10 in the vertical direction.
  const camera = new PerspectiveCamera(60, renderTargetWidth / renderTargetHeight, 0.1, 5000);
  camera.position.set(0, 0, 8.66);
  camera.lookAt(new Vector3(0, 0, 0));
  return camera;
}

/**
 * 装配一个 movy 应用：renderer（单例）、scene + uiScene、正交/透视相机、
 * 多重采样 renderTarget 与后处理 composer。由 startMovy() 调用。
 */
export function createMovyApp(container?: HTMLElement): MovyApp {
  mainTimeline.clear();

  // Create renderer
  const enableShadow = false;
  if (renderer === undefined) {
    setRenderer(
      new WebGLRenderer({
        alpha: true,
        antialias: true,
      })
    );
    renderer.localClippingEnabled = true;
    renderer.setSize(renderTargetWidth, renderTargetHeight);
    renderer.setClearColor(0x000000, 1.0);
    renderer.shadowMap.enabled = enableShadow;

    if (container !== undefined) {
      container.appendChild(renderer.domElement);
    } else {
      document.body.appendChild(renderer.domElement);
    }
  }

  const scene = new Scene();
  const root = new GroupObject(null);
  root.object3D = new Group();
  scene.add(root.object3D);

  const uiScene = new Scene();
  const uiRoot = new GroupObject(null);
  uiRoot.object3D = new Group();
  uiScene.add(uiRoot.object3D);

  scene.background = new Color(0);

  const mainCamera = createOrthographicCamera();
  const uiCamera = createOrthographicCamera();

  // Create multi-sample render target in order to reduce aliasing (better
  // quality than FXAA).
  const renderTarget = new WebGLRenderTarget(renderTargetWidth, renderTargetHeight, {
    samples: 8,
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setSize(renderTargetWidth, renderTargetHeight);

  // Always use a render pass for gamma correction. This avoid adding an extra
  // copy pass to resolve MSAA samples.
  composer.insertPass(new ShaderPass(GammaCorrectionShader), 1);

  const newApp: MovyApp = {
    activeLayer: 'main',
    composer,
    glitchPass: undefined,
    mainCamera,
    renderTarget,
    rng: seedrandom('hello.'),
    root,
    scene,
    uiCamera,
    uiRoot,
    uiScene,
    defaultDuration: 0.5,
    defaultEase: 'power2.out',
    enableShadow,
    font: 'en,zh',
    fontSize: 1.0,
    lineWidth: DEFAULT_LINE_WIDTH,
  };

  setPromise(
    new Promise((resolve, reject) => {
      resolve();
    })
  );

  return newApp;
}

// ============================================================================
// §2 渲染循环
// ============================================================================

export function renderScene() {
  if (app.scene) {
    app.scene.traverse((child: any) => {
      if (child instanceof TextMeshObject) {
        child.updateText();
      }

      // check if onUpdate is defined
      if (child.onUpdate) {
        child.onUpdate();
      }

      if (child.billboarding) {
        const quat = child.quaternion;
        quat.copy(app.mainCamera.quaternion);
        child.traverseAncestors((o: any) => {
          quat.multiply(o.quaternion.clone().invert());
        });
      }
    });

    renderer.setRenderTarget(app.renderTarget);

    // Render scene
    renderer.render(app.scene, app.mainCamera);

    // Render UI on top of the scene
    renderer.autoClearColor = false;
    renderer.render(app.uiScene, app.uiCamera);
    renderer.autoClearColor = true;

    renderer.setRenderTarget(null);

    // Post processing
    app.composer.readBuffer = app.renderTarget;
    app.composer.render();
  }
}

let lastPlaying: boolean | undefined;

export function animate() {
  const nowInSecs = Date.now() / 1000;

  requestAnimationFrame(animate);

  // 确定性逐帧导出期间，播放头由导出流程手动驱动，rAF 循环不参与推进或渲染。
  if (runtime.exportingFrames) {
    return;
  }

  let delta: number;
  {
    // Compute `timeElapsed`. This works for both animation preview and capture.
    if (runtime.lastTimestamp === undefined) {
      delta = 0.000001;
      runtime.lastTimestamp = nowInSecs;
      globalTimeline.seek(0, false);
    } else {
      delta = nowInSecs - runtime.lastTimestamp;
      runtime.lastTimestamp = nowInSecs;
    }

    runtime.timeElapsed += delta;
  }

  gsap.updateRoot(runtime.timeElapsed);

  // 播放完成/暂停状态变化时同步给父窗口（onUpdate 只负责位置）。
  const playing = isTimelinePlaying();
  if (lastPlaying !== undefined && playing !== lastPlaying) {
    postPlaybackState();
  }
  lastPlaying = playing;

  renderScene();
}

/**
 * 在任务队列排空后启动主时间轴，并把时间轴快照/播放状态推给父窗口（编辑器）。
 * 由 startMovy() 调用一次。
 */
export function startAnimation() {
  // Always Add 0.5s to the end of animation to avoid zero-length video.
  if (mainTimeline.duration() < Number.EPSILON) {
    mainTimeline.set({}, {}, '+=0.5');
  }

  globalTimeline.play(0, false);
  lastPlaying = isTimelinePlaying();

  globalTimeline.eventCallback('onUpdate', () => {
    window.parent.postMessage(
      {
        type: 'positionChanged',
        position: globalTimeline.time(),
        duration: globalTimeline.duration(),
      },
      '*'
    );
  });
  window.parent.postMessage(
    {
      type: 'scriptLoaded',
      timeline: getTimeline(),
      aspect: renderTargetWidth / renderTargetHeight,
      playing: isTimelinePlaying(),
    },
    '*'
  );
  postPlaybackState();
}

// ============================================================================
// §3 播放控制
// ============================================================================

export function isTimelinePlaying() {
  return !globalTimeline.paused() && globalTimeline.isActive();
}

function postPlaybackState() {
  window.parent.postMessage(
    {
      type: 'playbackState',
      playing: isTimelinePlaying(),
      position: globalTimeline.time(),
      duration: globalTimeline.duration(),
      frameRate: framerate,
    },
    '*'
  );
}

/** 播放（若已在末尾则从头开始）。编辑器播放按钮/空格键调用。 */
export function playTimeline() {
  const duration = globalTimeline.duration();
  if (duration > 0 && globalTimeline.time() >= duration - 1e-4) {
    globalTimeline.seek(0, false);
  }
  globalTimeline.play();
  postPlaybackState();
}

/** 暂停在当前帧。 */
export function pauseTimeline() {
  globalTimeline.pause();
  postPlaybackState();
}

/** 按帧步进（正数下一帧，负数上一帧），并保持暂停。 */
export function stepTimeline(frames: number) {
  const fps = Math.max(1, framerate);
  const duration = globalTimeline.duration();
  const currentFrame = Math.round(globalTimeline.time() * fps);
  const target = Math.min(duration, Math.max(0, (currentFrame + frames) / fps));
  globalTimeline.pause();
  globalTimeline.seek(target, false);
  postPlaybackState();
}

// ============================================================================
// §4 时间轴快照
// ============================================================================

/** 时间轴轨道对应的对象。SceneObject 之外还有相机/特效/场景等伪轨道。 */
interface TrackOwner {
  id: string;
  label: string;
  kind: string;
  order: number;
  sceneObject?: SceneObject;
}

const CAMERA_OWNER: TrackOwner = { id: 'camera', label: '相机', kind: 'camera', order: 900000 };

const EFFECTS_OWNER: TrackOwner = {
  id: 'effects',
  label: '特效',
  kind: 'effects',
  order: 910000,
};

const SCENE_OWNER: TrackOwner = { id: 'scene', label: '场景', kind: 'scene', order: 0 };

const OTHER_OWNER: TrackOwner = { id: 'other', label: '其他', kind: 'other', order: 950000 };

const CONTROL_KEYS = new Set([
  'duration',
  'ease',
  'delay',
  'repeat',
  'repeatDelay',
  'yoyo',
  'yoyoEase',
  'stagger',
  'overwrite',
  'immediateRender',
  'onUpdate',
  'onComplete',
  'onStart',
  'onRepeat',
  'onInterrupt',
  'callbackScope',
  'parent',
  'data',
  'id',
  'paused',
  'reversed',
  'runBackwards',
  'startAt',
  'lazy',
  'defaults',
  'inherit',
  'smoothChildTiming',
  'keyframes',
]);

function isAnimation(value: any): boolean {
  return value && typeof value === 'object' && typeof value.startTime === 'function';
}

function collectTargets(animation: any): unknown[] {
  if (!isAnimation(animation)) return [];
  if (typeof animation.targets === 'function') {
    const out: unknown[] = [];
    for (const target of animation.targets()) {
      if (Array.isArray(target)) out.push(...target);
      else out.push(target);
    }
    return out;
  }
  if (typeof animation.getChildren === 'function') {
    const out: unknown[] = [];
    for (const child of animation.getChildren(true, true, false)) {
      out.push(...collectTargets(child));
    }
    return out;
  }
  return [];
}

function collectPropertyKeys(animation: any, out = new Set<string>()): Set<string> {
  if (!isAnimation(animation)) return out;
  if (typeof animation.targets === 'function' && animation.vars) {
    for (const key of Object.keys(animation.vars)) {
      if (!CONTROL_KEYS.has(key) && key[0] !== '_') out.add(key);
    }
    return out;
  }
  if (typeof animation.getChildren === 'function') {
    for (const child of animation.getChildren(true, true, false)) {
      collectPropertyKeys(child, out);
    }
  }
  return out;
}

function isAncestor(ancestor: SceneObject, node: SceneObject): boolean {
  let cursor: SceneObject | null = node;
  while (cursor) {
    if (cursor === ancestor) return true;
    cursor = cursor.parent || null;
  }
  return false;
}

function commonSceneAncestor(objects: SceneObject[]): SceneObject | null {
  if (!objects.length) return null;
  let candidate: SceneObject | null = objects[0];
  for (const other of objects.slice(1)) {
    while (candidate && !isAncestor(candidate, other)) {
      candidate = candidate.parent || null;
    }
    if (!candidate) return null;
  }
  return candidate;
}

function classify(keys: Set<string>): { name: string; category: TimelineClipCategory } {
  const has = (key: string) => keys.has(key);

  if (has('val')) return { name: '文字内容', category: 'text' };
  if (has('visible')) return { name: '显隐', category: 'visibility' };
  if (has('opacity')) return { name: '透明度', category: 'opacity' };
  if (has('fov') || has('zoom')) return { name: '镜头', category: 'camera' };
  if (has('factor')) return { name: '故障', category: 'effect' };
  if (has('color')) return { name: '颜色', category: 'color' };

  const position = has('x') || has('y') || has('z') || has('position');
  const rotation = has('rx') || has('ry') || has('rz') || has('rotation');
  const scale =
    has('sx') || has('sy') || has('sz') || has('scale') || has('scaleX') || has('scaleY');

  if (rotation && !position && !scale) return { name: '旋转', category: 'rotation' };
  if (scale && !position && !rotation) return { name: '缩放', category: 'scale' };
  if (position && !rotation && !scale) return { name: '位置', category: 'position' };
  if (position || rotation || scale) return { name: '变换', category: 'transform' };

  if (!keys.size) return { name: '间隔', category: 'wait' };
  return { name: '动画', category: 'other' };
}

function buildOwnerLookup() {
  const nodeToScene = new Map<Object3D, SceneObject>();
  const sceneOrder = new Map<SceneObject, number>();
  let order = 1;

  const collect = (sceneObject: SceneObject) => {
    sceneOrder.set(sceneObject, order++);
    if (sceneObject.object3D) nodeToScene.set(sceneObject.object3D, sceneObject);
    for (const child of sceneObject.children) collect(child);
  };
  if (app.root) collect(app.root);
  if (app.uiRoot) collect(app.uiRoot);

  const targetOwner = new WeakMap<object, TrackOwner>();
  const ownerCache = new Map<SceneObject, TrackOwner>();

  const sceneOwner = (sceneObject: SceneObject): TrackOwner => {
    if (!sceneObject.parent) return SCENE_OWNER;
    const cached = ownerCache.get(sceneObject);
    if (cached) return cached;
    const owner: TrackOwner = {
      id: `object-${sceneObject.id}`,
      label: sceneObject.label || sceneObject.kind,
      kind: sceneObject.kind,
      order: sceneOrder.get(sceneObject) ?? 500000,
      sceneObject,
    };
    ownerCache.set(sceneObject, owner);
    return owner;
  };

  const scan = (object3d: Object3D, inherited: SceneObject | null) => {
    const sceneObject = nodeToScene.get(object3d) || inherited;
    if (sceneObject) {
      const owner = sceneOwner(sceneObject);
      targetOwner.set(object3d, owner);
      if (object3d.position) targetOwner.set(object3d.position, owner);
      if (object3d.rotation) targetOwner.set(object3d.rotation, owner);
      if (object3d.scale) targetOwner.set(object3d.scale, owner);
      if (object3d.quaternion) targetOwner.set(object3d.quaternion, owner);
      const material = (object3d as any).material;
      if (material) {
        for (const item of Array.isArray(material) ? material : [material]) {
          if (item) targetOwner.set(item as Material, owner);
        }
      }
    }
    for (const child of object3d.children || []) scan(child, sceneObject);
  };

  if (app.root?.object3D) scan(app.root.object3D, app.root);
  if (app.uiRoot?.object3D) scan(app.uiRoot.object3D, app.uiRoot);

  // 相机与后处理特效不在场景树里，单独映射。
  if (app.mainCamera) {
    targetOwner.set(app.mainCamera, CAMERA_OWNER);
    targetOwner.set(app.mainCamera.position, CAMERA_OWNER);
    targetOwner.set(app.mainCamera.rotation, CAMERA_OWNER);
    targetOwner.set(app.mainCamera.scale, CAMERA_OWNER);
    targetOwner.set(app.mainCamera.quaternion, CAMERA_OWNER);
  }
  for (const effect of [app.glitchPass, app.bloomPass, app.fxaaPass, app.composer]) {
    if (effect) targetOwner.set(effect, EFFECTS_OWNER);
  }

  return { targetOwner, sceneOwner };
}

function resolveOwner(targets: unknown[], lookup: ReturnType<typeof buildOwnerLookup>): TrackOwner {
  // 纯等待/占位动画（set({}, {}, '+=0.5') 等）没有可归属对象，放进“场景”轨道。
  if (!targets.length) return SCENE_OWNER;

  const sceneObjects: SceneObject[] = [];
  let camera = false;
  let effects = false;

  for (const target of targets) {
    if (!target || (typeof target !== 'object' && typeof target !== 'function')) continue;
    const owner = lookup.targetOwner.get(target as object);
    if (!owner) continue;
    if (owner.id === CAMERA_OWNER.id) camera = true;
    else if (owner.id === EFFECTS_OWNER.id) effects = true;
    else if (owner.sceneObject) sceneObjects.push(owner.sceneObject);
    else if (owner.id === SCENE_OWNER.id && !sceneObjects.length) {
      // 根节点本身不属于任何具体对象，归入“场景”。
    }
  }

  if (sceneObjects.length) {
    const ancestor = commonSceneAncestor(sceneObjects);
    if (ancestor) return lookup.sceneOwner(ancestor);
    return SCENE_OWNER;
  }
  if (camera) return CAMERA_OWNER;
  if (effects) return EFFECTS_OWNER;
  return OTHER_OWNER;
}

function getAbsoluteStart(animation: any): number {
  let time = 0;
  let cursor = animation;
  while (cursor && cursor !== mainTimeline) {
    if (typeof cursor.startTime === 'function') time += cursor.startTime();
    cursor = cursor.parent;
  }
  return Math.max(0, time);
}

/**
 * 从 gsap 主时间轴生成编辑器可渲染的轨道/剪辑数据。
 *
 * 主时间轴的每个直接子动画对应一个“剪辑”（和 CapCut/PR 的 clip 概念一致），
 * 子动画内部的 tween 用来推断它属于哪个场景对象、属于哪类属性。
 */
export function getTimeline(): Timeline {
  const lookup = buildOwnerLookup();
  const tracks = new Map<string, TimelineTrack>();
  const clips: TimelineClip[] = [];

  const children = mainTimeline.getChildren(false, true, true) as any[];
  for (let index = 0; index < children.length; index++) {
    const animation = children[index];
    if (!isAnimation(animation)) continue;

    const tag = getAnimationTag(animation);
    const targets = collectTargets(animation);
    let owner = tag?.owner ? lookup.sceneOwner(tag.owner) : resolveOwner(targets, lookup);
    if (!owner) owner = OTHER_OWNER;

    const keys = collectPropertyKeys(animation);
    const fallback = classify(keys);
    const start = getAbsoluteStart(animation);
    const duration = Math.max(
      0,
      Number(animation.totalDuration?.() ?? animation.duration?.() ?? 0)
    );

    const clip: TimelineClip = {
      id: `clip-${index}-${start.toFixed(4)}`,
      trackId: owner.id,
      name: tag?.name || fallback.name,
      category: fallback.category,
      start,
      duration,
    };
    clips.push(clip);

    if (!tracks.has(owner.id)) {
      tracks.set(owner.id, {
        id: owner.id,
        label: owner.label,
        kind: owner.kind,
        order: owner.order,
      });
    }
  }

  clips.sort((a, b) => a.start - b.start || a.trackId.localeCompare(b.trackId));
  const trackList = [...tracks.values()].sort((a, b) => a.order - b.order);

  return {
    clips,
    tracks: trackList,
    markers: getMarkers(),
    duration: Math.max(0, globalTimeline.duration()),
    frameRate: Math.max(1, framerate),
  };
}

// ============================================================================
// §5 视频导出与消息协议
// ============================================================================

// ---- 导出后端：PNG-tar / WebCodecs WebM / MediaRecorder 兜底 / 帧混合 ----

const TAR_RECORD_SIZE = 512;
const tarEncoder = new TextEncoder();

function tarWriteString(target: Uint8Array, offset: number, value: string) {
  const bytes = tarEncoder.encode(value);
  target.set(
    bytes.subarray(0, Math.max(0, Math.min(bytes.length, target.length - offset))),
    offset
  );
}

function tarWriteOctal(target: Uint8Array, offset: number, value: number, length: number) {
  const octal = value.toString(8).padStart(length - 1, '0');
  tarWriteString(target, offset, octal.slice(-(length - 1)));
  target[offset + length - 1] = 0;
}

function tarCreateHeader(name: string, size: number, mtime = 0) {
  const header = new Uint8Array(TAR_RECORD_SIZE);

  tarWriteString(header, 0, name);
  tarWriteOctal(header, 100, 0o644, 8); // mode
  tarWriteOctal(header, 108, 0, 8); // uid
  tarWriteOctal(header, 116, 0, 8); // gid
  tarWriteOctal(header, 124, size, 12); // size
  tarWriteOctal(header, 136, mtime, 12); // mtime
  header[148] = 0x20; // checksum placeholder (8 spaces)
  for (let i = 0; i < 8; i++) header[148 + i] = 0x20;
  header[156] = 0x30; // typeflag '0'
  tarWriteString(header, 257, 'ustar'); // magic (6 bytes: ustar + NUL)
  tarWriteString(header, 263, '00'); // version

  let checksum = 0;
  for (let i = 0; i < TAR_RECORD_SIZE; i++) checksum += header[i];
  const checksumOctal = checksum.toString(8).padStart(6, '0');
  tarWriteString(header, 148, checksumOctal);
  header[154] = 0;
  header[155] = 0x20;

  return header;
}

class TarWriter {
  private parts: Uint8Array[] = [];

  addFile(name: string, data: Uint8Array) {
    this.parts.push(tarCreateHeader(name, data.length));
    this.parts.push(data);
    const padding = (TAR_RECORD_SIZE - (data.length % TAR_RECORD_SIZE)) % TAR_RECORD_SIZE;
    if (padding > 0) {
      this.parts.push(new Uint8Array(padding));
    }
  }

  finish(): Blob {
    this.parts.push(new Uint8Array(TAR_RECORD_SIZE * 2));
    return new Blob(this.parts as BlobPart[], { type: 'application/x-tar' });
  }
}

/** PNG 序列帧导出：逐帧编码为 PNG，按 USTAR 格式打包成 tar。 */
class PngTarExporter {
  private tar = new TarWriter();

  private frameCount = 0;

  async addFrame(canvas: HTMLCanvasElement): Promise<void> {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('Failed to encode PNG frame.'));
        }
      }, 'image/png');
    });
    const data = new Uint8Array(await blob.arrayBuffer());
    const filename = `${String(this.frameCount).padStart(7, '0')}.png`;
    this.tar.addFile(filename, data);
    this.frameCount += 1;
  }

  async finish(): Promise<Blob> {
    return this.tar.finish();
  }
}

/** 多帧累加求平均：用于运动模糊/超采样导出时混合子帧。 */
class FrameBlender {
  private width: number;

  private height: number;

  private samples: number;

  private canvas: HTMLCanvasElement;

  private ctx: CanvasRenderingContext2D;

  private accum: Float32Array;

  private imageData: ImageData;

  constructor(width: number, height: number, samples: number) {
    this.width = width;
    this.height = height;
    this.samples = samples;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.accum = new Float32Array(width * height * 3);
    this.imageData = this.ctx.createImageData(width, height);
    this.imageData.data.fill(255);
  }

  accumulate(source: HTMLCanvasElement) {
    this.ctx.drawImage(source, 0, 0, this.width, this.height);
    const { data } = this.ctx.getImageData(0, 0, this.width, this.height);
    const accum = this.accum;
    for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
      accum[j] += data[i];
      accum[j + 1] += data[i + 1];
      accum[j + 2] += data[i + 2];
    }
  }

  average(): HTMLCanvasElement {
    const { data } = this.imageData;
    const accum = this.accum;
    const scale = 1 / this.samples;
    for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
      data[i] = accum[j] * scale;
      data[i + 1] = accum[j + 1] * scale;
      data[i + 2] = accum[j + 2] * scale;
      data[i + 3] = 255;
      accum[j] = 0;
      accum[j + 1] = 0;
      accum[j + 2] = 0;
    }
    this.ctx.putImageData(this.imageData, 0, 0);
    return this.canvas;
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) {
      return;
    }
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.accum = new Float32Array(width * height * 3);
    this.imageData = this.ctx.createImageData(width, height);
    this.imageData.data.fill(255);
  }
}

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

/** WebCodecs + webm-muxer 帧精确编码（优先 VP9，回退 VP8）。 */
class WebmExporter {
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

/** MediaRecorder 实时录制兜底（快，但受实机性能影响）。 */
export class WebmMediaRecorder {
  recordedBlobs: Blob[];

  name: string;

  autoDownload: boolean;

  stream: MediaStream;

  mediaRecorder: MediaRecorder;

  constructor({
    name = 'unnamed',
    framerate = 60,
    autoDownload = true,
  }: { name?: string; framerate?: number; autoDownload?: boolean } = {}) {
    this.recordedBlobs = [];
    this.name = name;
    this.autoDownload = autoDownload;

    const canvas = document.querySelector('canvas');
    this.stream = canvas.captureStream(framerate); // maximum frame rate for capturing

    this.mediaRecorder = new MediaRecorder(this.stream, {
      // Looks like 8Mbps is the highest bitrate chrome supports?
      videoBitsPerSecond: 8.0 * 1000000,
      mimeType: 'video/webm',
    });
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.recordedBlobs.push(event.data);
      }
    };
  }

  start() {
    this.mediaRecorder.start(100); // collect 100ms of data
  }

  stop() {
    this.mediaRecorder.stop();

    const blob = new Blob(this.recordedBlobs, { type: 'video/webm' });
    this.recordedBlobs.length = 0;
    if (!this.autoDownload) return blob;

    // Download as webm file
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = this.name + '.webm';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 100);
    return blob;
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.style.display = 'none';
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * 导出整段动画，按优先级选择实现：
 *   png       —— 逐帧 PNG 打包成 tar（无损、慢）
 *   webm      —— WebCodecs 逐帧编码（帧精确；浏览器不支持时自动退回 webm-fast）
 *   webm-fast —— MediaRecorder 实时录制（快，但受实机性能影响）
 * 由 setupMessaging() 收到父窗口的 exportVideo 消息后触发。
 */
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
        if (
          format !== 'png' &&
          (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined')
        ) {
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
        const exporter =
          format === 'png'
            ? new PngTarExporter()
            : await WebmExporter.create({ width, height, fps });

        runtime.exportingFrames = true;
        globalTimeline.pause();
        globalTimeline.seek(0, false);
        const blender = samples > 1 ? new FrameBlender(width, height, samples) : null;
        try {
          for (let i = 0; i < totalFrames; i++) {
            const frameTime = i / fps;
            if (blender) {
              for (let s = 0; s < samples; s++) {
                globalTimeline.seek(
                  Math.min(frameTime + (s * 1) / (fps * samples), duration),
                  false
                );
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
            window.parent.postMessage(
              { type: 'exportProgress', progress: (i + 1) / totalFrames },
              '*'
            );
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
    window.parent.postMessage({ type: 'exportReady', name: fileName, format, blob, metadata }, '*');
    return;
  }
  downloadBlob(blob, fileName);
  downloadObjectAsJson(metadata, runtime.exportFileName || fileName.replace(/\.[^.]+$/, ''));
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

function seek(t: number) {
  const duration = globalTimeline.duration();
  const target = Math.min(duration, Math.max(0, Number(t) || 0));
  globalTimeline.seek(target, false);
}

/**
 * 安装编辑器 iframe 消息协议（父窗口 -> 场景）：seek / play / pause / step / exportVideo。
 * 由 startMovy() 调用；独立打开 movy 脚本时同样可用（父窗口即自身）。
 */
export function setupMessaging() {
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
}

// ============================================================================
// §6 相机 API
// ============================================================================

/** 切换为正交相机（等价于 2D 视图）。 */
export function useOrthographicCamera() {
  app.mainCamera = createOrthographicCamera();
}

/** 切换为透视相机（等价于 3D 视图）。 */
export function usePerspectiveCamera() {
  app.mainCamera = createPerspectiveCamera();
}

export function cameraMoveTo(params: MoveCameraParameters = {}) {
  enqueue(() => {
    const { t, lookAt, duration = app.defaultDuration, ease = app.defaultEase, fov, zoom } = params;

    const tl = gsap.timeline({
      defaults: {
        duration,
        ease,
      },
      onUpdate: () => {
        // Keep looking at the target while camera is moving.
        if (lookAt) {
          app.mainCamera.lookAt(toThreeVector3(lookAt));
        }
      },
    });

    if (app.mainCamera instanceof PerspectiveCamera) {
      const perspectiveCamera = app.mainCamera as PerspectiveCamera;

      // Animate FoV
      if (fov !== undefined) {
        tl.to(
          perspectiveCamera,
          {
            fov,
            onUpdate: () => {
              perspectiveCamera.updateProjectionMatrix();
            },
          },
          '<'
        );
      }
    }

    tl.add(
      createTransformAnimation({
        ...params,
        object3d: app.mainCamera,
        duration,
        ease,
      }),
      '<'
    );

    if (zoom !== undefined) {
      tl.to(
        app.mainCamera,
        {
          zoom,
          onUpdate: () => {
            (app.mainCamera as any).updateProjectionMatrix();
          },
        },
        '<'
      );
    }

    mainTimeline.add(tl, t);
  });
}

class CameraObject {
  dollyZoom(params: DollyZoomParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, fov = 60, t } = params;

      const cam = app.mainCamera as PerspectiveCamera;
      const halfViewportHeight = viewportHeight * 0.5;

      mainTimeline.to(
        cam,
        {
          immediateRender: false,
          fov,
          duration,
          ease,
          onUpdate: () => {
            const dist = (1 / Math.tan(cam.fov * 0.5 * DEG2RAD)) * halfViewportHeight;
            const dir = new Vector3();
            cam.getWorldDirection(dir);
            dir.multiplyScalar(-dist);
            cam.position.copy(dir);
            cam.updateProjectionMatrix();
          },
        },
        t
      );
    });

    return this;
  }
}

export const camera = new CameraObject();

// ============================================================================
// §7 场景与随机数 API
// ============================================================================

export function setSeed(val: any) {
  app.rng = seedrandom(val);
}

export function random(min = 0, max = 1) {
  return min + app.rng() * (max - min);
}

export function randomInt(min: number, max: number) {
  return Math.floor(random() * (max - min + 1)) + min;
}

export function generateRandomString(length: number) {
  let result = '';
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
}

export function getQueryString(url: string = undefined) {
  // get query string from url (optional) or window
  let queryString = url ? url.split('?')[1] : window.location.search.slice(1);

  // we'll store the parameters here
  const obj: any = {};

  // if query string exists
  if (queryString) {
    // stuff after # is not part of query string, so get rid of it
    queryString = queryString.split('#')[0];

    // split our query string into its component parts
    const arr = queryString.split('&');

    for (let i = 0; i < arr.length; i++) {
      // separate the keys and the values
      const a = arr[i].split('=');

      // set parameter name and value (use 'true' if empty)
      let paramName = a[0];
      let paramValue = typeof a[1] === 'undefined' ? true : a[1];

      // (optional) keep case consistent
      paramName = paramName.toLowerCase();
      if (typeof paramValue === 'string') {
        // paramValue = paramValue.toLowerCase();
        paramValue = decodeURIComponent(paramValue);
      }

      // if the paramName ends with square brackets, e.g. colors[] or colors[2]
      if (paramName.match(/\[(\d+)?\]$/)) {
        // create key if it doesn't exist
        const key = paramName.replace(/\[(\d+)?\]/, '');
        if (!obj[key]) obj[key] = [];

        // if it's an indexed array e.g. colors[2]
        if (paramName.match(/\[\d+\]$/)) {
          // get the index value and add the entry at the appropriate position
          const index = /\[(\d+)\]/.exec(paramName)[1];
          obj[key][index] = paramValue;
        } else {
          // otherwise add the value to the end of the array
          obj[key].push(paramValue);
        }
      } else {
        // we're dealing with a string
        if (!obj[paramName]) {
          // if it doesn't exist, create property
          obj[paramName] = paramValue;
        } else if (obj[paramName] && typeof obj[paramName] === 'string') {
          // if property does exist and it's a string, convert it to an array
          obj[paramName] = [obj[paramName]];
          obj[paramName].push(paramValue);
        } else {
          // otherwise add the property
          obj[paramName].push(paramValue);
        }
      }
    }
  }

  return obj;
}

export function setActiveLayer(layer: 'ui' | 'main') {
  app.activeLayer = layer;
}

// ============================================================================
// §8 渲染与默认值设置 API
// ============================================================================

export function enableMotionBlur({ samples = 16 } = {}) {
  setMotionBlurSamples(samples);
}

export function setResolution(w: number, h: number) {
  setResolutionSize(w, h);
}

export function setFPS(fps: number) {
  setFramerate(fps);
}

export function setBackgroundColor(color: number | string | null) {
  enqueue(() => {
    if (color === null) {
      app.scene.background = null;
      renderer.setClearColor(0x000000, 0);
    } else {
      app.scene.background = toThreeColor(color);
      renderer.setClearColor(0x000000, 1);
    }
  });
}

export function enableBloom() {
  enqueue(() => {
    if (!app.composer.passes.includes(app.bloomPass)) {
      app.bloomPass = new UnrealBloomPass(
        new Vector2(renderTargetWidth, renderTargetHeight),
        0.5, // Strength
        0.4, // radius
        0.85 // threshold
      );
      app.composer.addPass(app.bloomPass);

      // TODO: find a better way to remove the aliasing introduced in BloomPass.
      app.fxaaPass = new ShaderPass(FXAAShader);
      const ratio = renderer.getPixelRatio();
      app.fxaaPass.uniforms.resolution.value.x = 1 / (renderTargetWidth * ratio);
      app.fxaaPass.uniforms.resolution.value.y = 1 / (renderTargetHeight * ratio);
      app.composer.addPass(app.fxaaPass);
    }
  });
}

export function addFog() {
  enqueue(() => {
    app.scene.fog = new FogExp2(0x0, 0.03);
  });
}

export function setDefaultDuration(duration: number) {
  enqueue(() => {
    app.defaultDuration = duration;
  });
}

export function setDefaultEase(ease: string) {
  enqueue(() => {
    app.defaultEase = ease;
  });
}

export function setFont(font: string) {
  enqueue(() => {
    app.font = font;
  });
}

export function setFontSize(size: number) {
  enqueue(() => {
    app.fontSize = size;
  });
}

export function setLineWidth(lineWidth: number) {
  app.lineWidth = lineWidth;
}

// ============================================================================
// §9 时间轴与批量控制 API
// ============================================================================

export function pause(duration: number | string) {
  enqueue(() => {
    mainTimeline.set({}, {}, typeof duration === 'number' ? `+=${duration.toString()}` : duration);
  });
}

function getNextAvailableName(usedNames: string[], name: string) {
  const set = new Set<string>(usedNames);
  if (!set.has(name)) {
    return name;
  }
  let i = 2;
  while (set.has(`${name}${i}`)) {
    i++;
  }
  return `${name}${i}`;
}

export function addMarker(name: string = undefined, t: string | number = undefined) {
  enqueue(() => {
    if (!name) {
      name = 'm';
    }
    name = getNextAvailableName(Object.keys(mainTimeline.labels), name);
    mainTimeline.addLabel(name, t);
  });
}

export function fadeOutAll(params: AnimationParameters = {}) {
  const root = getRoot();
  enqueue(() => {
    const tl = gsap.timeline();
    for (const object3d of root.object3D.children) {
      tl.add(createOpacityAnimation(object3d, { duration: params.duration }), '<');
    }
    mainTimeline.add(tl, params.t);
  });
}

export function hideAll(params: AnimationParameters = {}) {
  const root = getRoot();
  enqueue(() => {
    const tl = gsap.timeline();
    for (const object3d of root.object3D.children) {
      tl.set(object3d, { visible: false }, '<');
    }
    mainTimeline.add(tl, params.t);
  });
}

// ============================================================================
// §10 对象创建 API（add*）
// ============================================================================

function getRoot(): GroupObject {
  if (app.activeLayer === 'ui') {
    return app.uiRoot;
  } else if (app.activeLayer === 'main') {
    return app.root;
  } else {
    throw new Error('Invalid active layer');
  }
}

export function addCircle(params: AddCircleParameters = {}): SceneObject {
  return getRoot().addCircle(params);
}

export function addCircleOutline(params: AddCircleOutlineParameters = {}): SceneObject {
  return getRoot().addCircleOutline(params);
}

export function addCone(params: AddConeParameters = {}): SceneObject {
  return getRoot().addCone(params);
}

export function addCube(params: AddObjectParameters = {}): SceneObject {
  return getRoot().addCube(params);
}

export function addCylinder(params: AddObjectParameters = {}): SceneObject {
  return getRoot().addCylinder(params);
}

export function addGrid(params: AddGridParameters = {}): SceneObject {
  return getRoot().addGrid(params);
}

export function addGroup(params: AddGroupParameters = {}): GroupObject {
  return getRoot().addGroup(params);
}

export function addImage(file: string, params: AddImageParameters = {}): SceneObject {
  return getRoot().addImage(file, params);
}

export function addVideo(file: string, params: AddObjectParameters = {}): SceneObject {
  return getRoot().addVideo(file, params);
}

export function addLine(points: [number, number, number?][], params: AddLineParameters): LineObject;

/**
 * @deprecated
 */
export function addLine(
  p1: [number, number, number?],
  p2: [number, number, number?],
  params: AddLineParameters
): LineObject;

export function addLine(
  arg1: [number, number, number?] | [number, number, number?][],
  arg2: [number, number, number?] | AddLineParameters,
  arg3?: AddLineParameters
): LineObject {
  if (Array.isArray(arg2)) {
    return getRoot().addLine([arg1 as [number, number, number?], arg2], arg3);
  } else {
    return getRoot().addLine(arg1 as [number, number, number?][], arg2);
  }
}

export function addPoint(params: AddObjectParameters = {}): GeometryObject {
  return getRoot().addPoint(params);
}

export function addPoints(
  positions: [number, number, number][],
  params: AddObjectParameters = {}
): GeometryObject {
  return getRoot().addPoints(positions, params);
}

export function addPolyline(
  points: [number, number, number][],
  params: AddObjectParameters = {}
): LineObject {
  return getRoot().addPolyline(points, params);
}

export function addCurve(
  points: [number, number, number?][],
  params: AddLineParameters = {}
): LineObject {
  return getRoot().addCurve(points, params);
}

export function addPolygonOutline(
  points: [number, number, number?][],
  params: AddObjectParameters = {}
): SceneObject {
  return getRoot().addPolygonOutline(points, params);
}

export function addPyramid(params: AddObjectParameters = {}): SceneObject {
  return getRoot().addPyramid(params);
}

export function addRect(params: AddRectParameters = {}): SceneObject {
  return getRoot().addRect(params);
}

export function setClipRect(params: AddRectParameters = {}): SceneObject {
  return getRoot().setClipRect(params);
}

export function addRectOutline(params: AddOutlineParameters = {}): LineObject {
  return getRoot().addRectOutline(params);
}

export function addSphere(params: AddObjectParameters = {}): SceneObject {
  return getRoot().addSphere(params);
}

export function addText(text: string, params: AddTextParameters = {}): TextObject {
  return getRoot().addText(text, params);
}

export function addText3D(text: string, params: AddText3DParameters = {}): TextObject {
  return getRoot().addText3D(text, params);
}

export function addTextOutline(text: string, params: AddTextOutlineParameters = {}): TextObject {
  return getRoot().addTextOutline(text, params);
}

export function addTex(tex: string, params: AddTextParameters = {}): TexObject {
  return getRoot().addTex(tex, params);
}

export function addTorus(params: AddObjectParameters = {}): SceneObject {
  return getRoot().addTorus(params);
}

export function addTriangle(params: AddPolygonParameters = {}): SceneObject {
  return getRoot().addTriangle(params);
}

export function addPolygon(
  vertices: [number, number][],
  params: AddPolygonParameters = {}
): SceneObject {
  return getRoot().addPolygon(vertices, params);
}

export function addTriangleOutline(params: AddOutlineParameters = {}): SceneObject {
  return getRoot().addTriangleOutline(params);
}

export function add3DModel(url: string, params: AddObjectParameters = {}): GeometryObject {
  return getRoot().add3DModel(url, params);
}

export function addArrow(
  p1: [number, number, number?],
  p2: [number, number, number?],
  params: AddArrowParameters = {}
): LineObject {
  return getRoot().addArrow(p1, p2, params);
}

export function addArrow3D(
  p1: [number, number, number?],
  p2: [number, number, number?],
  params: AddArrowParameters = {}
): SceneObject {
  return getRoot().addArrow3D(p1, p2, params);
}

export function addDoubleArrow(
  p1: [number, number, number?],
  p2: [number, number, number?],
  params: AddLineParameters = {}
): SceneObject {
  return getRoot().addDoubleArrow(p1, p2, params);
}

export function addAxes2D(params: AddAxes2DParameters = {}): SceneObject {
  return getRoot().addAxes2D(params);
}

export function addAxes3D(params: AddAxes3DParameters = {}): Axes3DObject {
  return getRoot().addAxes3D(params);
}

export function addArc(
  startAngle: number,
  endAngle: number,
  radius = 1,
  params: AddLineParameters = {}
): LineObject {
  return getRoot().addArc(startAngle, endAngle, radius, params);
}

export function addFrustum(params: AddFrustumParameters = {}): FrustumObject {
  return getRoot().addFrustum(params);
}

// ============================================================================
// §11 对象动画快捷入口
// ============================================================================

export function moveTo(params: MoveObjectParameters = {}) {
  return getRoot().moveTo(params);
}

export function shake2D(params: Shake2DParameters = {}) {
  return getRoot().shake2D(params);
}

// ============================================================================
// §12 启动入口
// ============================================================================
/**
 * 启动 movy 运行时：装配应用 -> 启动逐帧渲染 -> 等待任务队列落定 -> 播放主时间轴。
 * 由库入口 src/movy.ts 调用一次。
 */
export function startMovy() {
  setApp(createMovyApp());
  requestAnimationFrame(animate);
  setupMessaging();

  setTimeout(() => {
    promise.then(async () => {
      // HACK: 资源（字体/图片/模型）经 enqueue 串联，这里等队列彻底排空再启动时间轴。
      for (let i = 0; i < 10; i++) {
        await promise;
      }

      startAnimation();
    });
  });
}
