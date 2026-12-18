/**
 * movy · 核心层（core.ts）
 *
 * 职责
 *   1) 定义场景脚本可见的参数类型与时间轴数据模型；
 *   2) 持有全局单例状态：renderer / scene / camera / gsap 时间轴 / 任务队列；
 *   3) 提供 three.js 基础设施：材质、图元、折线、光照、加载器、变换与锚点；
 *   4) 提供可复用的动画原语（gsap Timeline 工厂）与时间轴归属标签。
 *
 * 依赖方向（只能单向，禁止反向运行时引用）
 *   core.ts  ←  model.ts  ←  runtime.ts
 *   本文件不 import model/runtime 的运行时值；只以 `import type` 引用对象类型
 *   （Transform.parent、MovyApp.root 等），编译期擦除，不构成循环依赖。
 *
 * 章节
 *   §1 公共类型契约      —— 所有 add* 造型与动画参数的唯一真源
 *   §2 全局常量与状态     —— 单例 app、渲染器、时间轴、任务队列
 *   §3 坐标与变换工具
 *   §4 材质与几何图元
 *   §5 折线绘制
 *   §6 光照与后期特效
 *   §7 资源加载
 *   §8 动画原语          —— 返回 gsap.core.Timeline 的纯函数
 *   §9 动画标签          —— 供时间轴把 tween 归属到具体对象
 *
 * 结构说明、「改哪里发哪些文件」见 docs/movy-code-map.md。
 */

import * as Diff from 'diff';
import gsap from 'gsap';
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  FrontSide,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Texture,
  TextureLoader,
  UniformsUtils,
  Vector2,
  Vector3,
} from 'three';
import type { Camera, Object3DEventMap, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import type { GroupObject, SceneObject } from './model';
import type { WebmMediaRecorder } from './runtime';

// ============================================================================
// §1 公共类型契约
// ============================================================================
export interface Marker {
  name: string;
  time: number;
}

export interface MoveCameraParameters extends Transform, AnimationParameters {
  lookAt?: { x?: number; y?: number; z?: number } | [number, number, number?];
  fov?: number;
  zoom?: number;
}

export interface CreateArrowLineParameters extends BasicMaterial {
  arrowEnd?: boolean;
  arrowStart?: boolean;
  threeDimensional?: boolean;
}

export interface AnimationParameters {
  t?: number | string;
  duration?: number;
  ease?: string;
}

export interface MoveObjectParameters extends Transform, AnimationParameters {}

export interface Shake2DParameters extends AnimationParameters {
  shakes?: number;
  strength?: number;
}

export interface FadeObjectParameters extends AnimationParameters {
  opacity?: number;
}

export interface WipeInParameters extends AnimationParameters {
  direction?: 'up' | 'down' | 'left' | 'right';
}

export interface RevealParameters extends AnimationParameters {
  direction?: 'up' | 'down' | 'left' | 'right';
}

export interface RotateParameters extends AnimationParameters {
  x?: number;
  y?: number;
  repeat?: number;
}

export interface RotateInParameters extends AnimationParameters {
  axis?: 'x' | 'y' | 'z';
  rotation?: number;
}

export interface ExplodeParameters extends AnimationParameters {
  speed?: string;
  minRotation?: number;
  maxRotation?: number;
  minRadius?: number;
  maxRadius?: number;
  minScale?: number;
  maxScale?: number;
  stagger?: number;
}

export interface ChangeTextParameters extends AnimationParameters {
  from?: number;
  to?: number;
}

export interface TypeTextParameters extends AnimationParameters {
  interval?: number;
  cursorBlinkSpeed?: number;
  cursorBlinkCount?: number;
}

export interface TransformTexParameters extends AnimationParameters {
  type?: 'transform' | 'crossfade';
  reverse?: boolean;
}

export interface AddTextParameters extends Transform, BasicMaterial {
  font?: 'en' | 'condensed' | 'code' | 'math' | 'arcade' | 'zh' | 'gdh';
  fontSize?: number;
  letterSpacing?: number;
  centerTextVertically?: boolean;
  ccw?: boolean;
}

export interface AddText3DParameters extends AddTextParameters {}

export interface AddTextOutlineParameters extends AddTextParameters {
  lineWidth?: number;
}

export interface AddRectParameters extends Transform, BasicMaterial {
  width?: number;
  height?: number;
  radius?: number;
}

export interface AddCircleParameters extends Transform, BasicMaterial {
  radius?: number;
}

export interface AddPolygonParameters extends Transform, BasicMaterial {}

export interface AddOutlineParameters extends Transform, BasicMaterial {
  lineWidth?: number;
  width?: number;
  height?: number;
}

export interface AddCircleOutlineParameters extends Transform, BasicMaterial {
  lineWidth?: number;
  radius?: number;
}

export interface AddLineParameters extends Transform, BasicMaterial {
  lineWidth?: number;
  arrowStart?: boolean;
  arrowEnd?: boolean;
  arrowSize?: number;
}

export interface AddArrowParameters extends AddLineParameters {}

export interface AddAxes2DParameters extends Transform, BasicMaterial {
  xRange?: [number, number, number?];
  yRange?: [number, number, number?];
  showTicks?: boolean;
  showTickLabels?: boolean;
  tickIntervalX?: number;
  tickIntervalY?: number;
}

export interface AddAxes3DParameters extends Transform, BasicMaterial {
  showAxisX?: boolean;
  showAxisY?: boolean;
  showAxisZ?: boolean;
  xRange?: [number, number, number?];
  yRange?: [number, number, number?];
  zRange?: [number, number, number?];
  showLabels?: boolean;
}

export interface AddGridParameters extends Transform, BasicMaterial {
  /**
   * @deprecated use size instead.
   */
  gridSize?: number;

  size?: number;

  sizeX?: number;
  sizeY?: number;
}

export interface Transform {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  position?: [number, number, number?];
  scale?: number;
  parent?: SceneObject;
  anchor?:
    | 'left'
    | 'right'
    | 'top'
    | 'bottom'
    | 'topLeft'
    | 'topRight'
    | 'bottomLeft'
    | 'bottomRight'
    | [number, number, number?];
  billboarding?: boolean;
  autoResize?: boolean;
}

export interface AddObjectParameters extends Transform, BasicMaterial {
  vertices?: any;
  outline?: any;
  width?: any;
  height?: any;
  t?: number | string;
  parent?: SceneObject;
  lighting?: any;
  ccw?: any;
  font?: any;
  fontSize?: any;
  start?: any;
  end?: any;
  centralAngle?: any;
  letterSpacing?: any;
  duration?: any;
  type?: any;
  divisions?: number;
}

export interface AddImageParameters extends AddObjectParameters {
  filter?: 'linear' | 'nearest';
}

export interface AddConeParameters extends AddObjectParameters {
  radius?: number;
}

export interface BasicMaterial {
  color?: string | number;
  opacity?: number;
  wireframe?: boolean;
  lighting?: boolean;
  doubleSided?: boolean;
  flatShading?: boolean;
  lineWidth?: number;
  showPoints?: boolean;
  pointSize?: number;
  dashed?: boolean;
}

export interface AddGroupParameters extends Transform {}

export interface AddFrustumParameters extends Transform, BasicMaterial {
  fov?: number;
  aspect?: number;
  near?: number;
  far?: number;
}

export interface DollyZoomParameters extends AnimationParameters {
  fov?: number;
}

export type TimelineClipCategory =
  | 'transform'
  | 'position'
  | 'rotation'
  | 'scale'
  | 'opacity'
  | 'visibility'
  | 'text'
  | 'color'
  | 'camera'
  | 'effect'
  | 'wait'
  | 'other';

export interface TimelineClip {
  id: string;
  trackId: string;
  /** 剪辑显示名，如“位置”“透明度”“文字内容”。 */
  name: string;
  category: TimelineClipCategory;
  /** 相对主时间轴的绝对起点（秒）。 */
  start: number;
  /** 绝对时长（秒）。 */
  duration: number;
}

export interface TimelineTrack {
  id: string;
  /** 轨道所属对象的名字，如“文本 Hello”“相机”“场景”。 */
  label: string;
  /** text / group / line / geometry / camera / effects / scene / other */
  kind: string;
  /** 场景中的创建顺序，用于稳定排序。 */
  order: number;
}

export interface Timeline {
  clips: TimelineClip[];
  tracks: TimelineTrack[];
  markers: Marker[];
  duration: number;
  frameRate: number;
}

// ============================================================================
// §2 全局常量与运行时状态
// ============================================================================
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

// ============================================================================
// §3 坐标与变换工具
// ============================================================================

// three r152+ 默认启用 ColorManagement：`new Color(color)` 已把 sRGB 输入转换到
// 线性工作空间，这里不能再手动 convertSRGBToLinear()（否则会双重 gamma，颜色变暗）。
export function toThreeColor(color?: string | number): Color {
  return color === undefined ? new Color(0xffffff) : new Color(color);
}

export function computeAABB(object3D: Object3D) {
  // Force update the world matrix so that we get the correct scale.
  object3D.updateWorldMatrix(true, true);
  const aabb = new Box3().expandByObject(object3D);
  return aabb;
}

export function toThreeVector3(
  v?: { x?: number; y?: number; z?: number } | [number, number, number?]
) {
  if (v === undefined) {
    return new Vector3(0, 0, 0);
  }
  if (Array.isArray(v)) {
    if (v.length == 2) {
      return new Vector3(v[0], v[1]);
    }
    if (v.length == 3) {
      return new Vector3(v[0], v[1], v[2]);
    }
  } else {
    return new Vector3(
      v.x === undefined ? 0 : v.x,
      v.y === undefined ? 0 : v.y,
      v.z === undefined ? 0 : v.z
    );
  }
}

export function fixRotation(rotation: number) {
  // XXX: when rx is greater than 10, use it as a degrees instead of radians.
  return Math.abs(rotation) >= 10 ? rotation * DEG2RAD : rotation;
}

export function defaultSeg({ wireframe }: AddObjectParameters) {
  return wireframe ? 16 : 64;
}

export function convertScreenToWorld(object3d: Object3D, v: number) {
  const worldScale = new Vector3();
  object3d.getWorldScale(worldScale);
  return ((v * worldScale.length()) / 10) * 0.5 * renderTargetHeight;
}

export function getPolygonVertices({ sides = 3, radius = 0.5 } = {}) {
  const verts: [number, number][] = [];
  for (let i = 0; i < sides; i++) {
    verts.push([
      radius * Math.sin((2 * i * Math.PI) / sides),
      radius * Math.cos((2 * i * Math.PI) / sides),
    ]);
  }
  return verts;
}

export function getTriangleVertices({ radius = 0.5 }: { radius?: number } = {}) {
  return getPolygonVertices({ sides: 3, radius });
}

export function updateTransform(obj: Object3D, transform: Transform) {
  // Position
  if (transform.position !== undefined) {
    obj.position.copy(toThreeVector3(transform.position));
  } else {
    for (const prop of ['x', 'y', 'z']) {
      const T = transform as any;
      const V = obj.position as any;
      if (T[prop] !== undefined) {
        V[prop] = T[prop];
      }
    }
  }

  if (transform.anchor !== undefined) {
    if (obj.children.length > 0) {
      const aabb = computeAABB(obj);
      const size = aabb.getSize(new Vector3());
      if (transform.anchor === 'left') {
        for (const child of obj.children) {
          child.translateX(size.x / 2);
        }
      } else if (transform.anchor === 'right') {
        for (const child of obj.children) {
          child.translateX(-size.x / 2);
        }
      } else if (transform.anchor === 'top') {
        for (const child of obj.children) {
          child.translateY(-size.y / 2);
        }
      } else if (transform.anchor === 'bottom') {
        for (const child of obj.children) {
          child.translateY(size.y / 2);
        }
      } else if (transform.anchor === 'topLeft') {
        for (const child of obj.children) {
          child.translateX(size.x / 2);
          child.translateY(-size.y / 2);
        }
      } else if (transform.anchor === 'topRight') {
        for (const child of obj.children) {
          child.translateX(-size.x / 2);
          child.translateY(-size.y / 2);
        }
      } else if (transform.anchor === 'bottomLeft') {
        for (const child of obj.children) {
          child.translateX(size.x / 2);
          child.translateY(size.y / 2);
        }
      } else if (transform.anchor === 'bottomRight') {
        for (const child of obj.children) {
          child.translateX(-size.x / 2);
          child.translateY(size.y / 2);
        }
      } else if (Array.isArray(transform.anchor)) {
        for (const child of obj.children) {
          child.position.sub(toThreeVector3(transform.anchor));
        }
      } else {
        console.error(`invalid anchor parameter: ${transform.anchor}`);
      }
    }
  }

  // Scale
  if (transform.scale !== undefined) {
    obj.scale.multiplyScalar(transform.scale);
  } else {
    if (transform.sx !== undefined) {
      obj.scale.x = transform.sx;
    }
    if (transform.sy !== undefined) {
      obj.scale.y = transform.sy;
    }
    if (transform.sz !== undefined) {
      obj.scale.z = transform.sz;
    }
  }

  // Rotation
  if (transform.rx !== undefined) {
    obj.rotation.x = fixRotation(transform.rx);
  }
  if (transform.ry !== undefined) {
    obj.rotation.y = fixRotation(transform.ry);
  }
  if (transform.rz !== undefined) {
    obj.rotation.z = fixRotation(transform.rz);
  }

  if (transform.billboarding) {
    // TODO: avoid monkey patching
    (obj as any).billboarding = true;
  }
}

export function addObjectToScene(object3D: Object3D, parentObject3D: Object3D) {
  console.assert(!!object3D);
  console.assert(!!parentObject3D);

  parentObject3D.add(object3D);

  if (debug) {
    addTransformControl(object3D);
  }
}

export function addTransformControl(object: Object3D<Object3DEventMap>) {
  const control = new TransformControls(app.mainCamera, renderer.domElement);
  control.attach(object);
  app.scene.add(control.getHelper());
  control.addEventListener('mouseUp', () => {
    const p = object.position;
    const clipboard = `x: ${p.x.toFixed(4)}, y: ${p.y.toFixed(4)}, z: ${p.z.toFixed(4)}`;
    window.navigator.clipboard.writeText(clipboard);
  });
}

export function getAllMaterials(object3d: Object3D): Material[] {
  const materials = new Set<Material>();

  const getMaterialsRecursive = (object3d: Object3D) => {
    const mesh = object3d as Mesh;
    if (mesh && mesh.material) {
      materials.add(mesh.material as Material);
    }

    if (object3d.children) {
      object3d.children.forEach((child) => {
        getMaterialsRecursive(child);
      });
    }
  };

  getMaterialsRecursive(object3d);
  return Array.from(materials);
}

export function getGridPosition({ rows = 1, cols = 1, width = 25, height = 14 } = {}) {
  const gapX = width / cols;
  const gapY = height / rows;

  const startX = (width / cols - width) * 0.5;
  const startY = (height / rows - height) * 0.5;

  const results = [];
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      results.push(new Vector3(j * gapX + startX, -(i * gapY + startY), 0));
    }
  }
  return results;
}

// ============================================================================
// §4 材质与几何图元
// ============================================================================

export function createMaterial(params: BasicMaterial = {}) {
  const side = params.doubleSided === undefined ? FrontSide : DoubleSide;

  if (params.showPoints) {
    return new PointsMaterial({ color: toThreeColor(params.color) });
  }
  if (params.wireframe) {
    if (params.lineWidth) {
      return createLineMaterial(params.color, params.lineWidth, params.dashed);
    } else {
      return new MeshBasicMaterial({
        side,
        color: toThreeColor(params.color),
        wireframe: true,
      });
    }
  }
  if (params.lighting) {
    addDefaultLights();

    return new MeshStandardMaterial({
      side,
      color: toThreeColor(params.color),
      roughness: 0.5,
      transparent: params.opacity !== undefined && params.opacity < 1.0,
      opacity: params.opacity || 1.0,
      flatShading: params.flatShading,
    });
  }
  return new MeshBasicMaterial({
    side,
    color: toThreeColor(params.color),
    transparent: params.opacity !== undefined && params.opacity < 1.0,
    opacity: params.opacity || 1.0,
  });
}

export function createLineMaterial(color?: string | number, lineWidth?: number, dashed?: boolean) {
  lineWidth ||= DEFAULT_LINE_WIDTH;
  const material = new LineMaterial({
    color: toThreeColor(color).getHex(),
    linewidth: lineWidth,
    worldUnits: false,
    alphaToCoverage: false, // TODO: this will cause artifact during fadeIn and fadeOut
    dashed: dashed || false,
    dashSize: lineWidth * 2,
    gapSize: lineWidth * 2,
    resolution: new Vector2(renderTargetWidth, renderTargetHeight),
  });
  return material;
}

export function createLine3D(
  points: Vector3[],
  {
    color,
    lineWidth = 0.1,
  }: {
    color?: string | number;
    lineWidth: number;
  }
) {
  if (points.length === 0) {
    points.push(new Vector3(-1.73, -1, 0));
    points.push(new Vector3(1.73, -1, 0));
    points.push(new Vector3(0, 2, 0));
    points.push(points[0]);
  }

  const lineColor = new Color(0xffffff);
  const style = SVGLoader.getStrokeStyle(lineWidth, lineColor.getStyle(), 'miter', 'butt', 4);
  // style.strokeLineJoin = "round";
  const geometry = SVGLoader.pointsToStroke(
    points.map((p) => new Vector2(p.x, p.y)),
    style,
    12,
    0.001
  );

  const material = createMaterial({ color, doubleSided: true });
  const mesh = new Mesh(geometry, material);
  return mesh;
}

export function createPoints(geometry: BufferGeometry, params: BasicMaterial = {}) {
  const points = new Points(geometry, createMaterial({ ...params, showPoints: true }));
  points.onBeforeRender = () => {
    (points.material as PointsMaterial).size = convertScreenToWorld(
      points,
      params.pointSize || DEFAULT_POINT_SIZE
    );
  };
  return points;
}

/** 顶点着色的网格线（addGrid 用），每条线的两端同色以避免渐变。 */
export class GridLines extends LineSegments {
  constructor(sizeX: number, sizeY: number, color: Color) {
    const halfSizeX = sizeX / 2;
    const halfSizeY = sizeY / 2;

    const vertices = [];
    const colors: number[] = [];

    for (let i = 0, j = 0, k = -halfSizeX; i <= sizeX; i++, k += 1) {
      vertices.push(k, 0, -halfSizeY, k, 0, halfSizeY);

      color.toArray(colors, j);
      j += 3;
      color.toArray(colors, j);
      j += 3;
      color.toArray(colors, j);
      j += 3;
      color.toArray(colors, j);
      j += 3;
    }
    for (let i = 0, j = 0, k = -halfSizeY; i <= sizeY; i++, k += 1) {
      vertices.push(-halfSizeX, 0, k, halfSizeX, 0, k);

      color.toArray(colors, j);
      j += 3;
      color.toArray(colors, j);
      j += 3;
      color.toArray(colors, j);
      j += 3;
      color.toArray(colors, j);
      j += 3;
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));

    const material = new LineBasicMaterial({ vertexColors: true, toneMapped: false });

    super(geometry, material);
  }
}

export function createArrow2DGeometry(arrowSize: number) {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    // prettier-ignore
    new BufferAttribute(new Float32Array([
      -0.5 * arrowSize, -0.5 * arrowSize, 0,
      0.5 * arrowSize, -0.5 * arrowSize, 0,
      0, 0.5 * arrowSize, 0,
    ]), 3)
  );
  geometry.computeVertexNormals();
  return geometry;
}

export function createArrowLine(
  from: Vector3,
  to: Vector3,
  params: CreateArrowLineParameters = {}
) {
  const {
    lineWidth = DEFAULT_LINE_WIDTH,
    arrowEnd = true,
    arrowStart = false,
    threeDimensional = false,
  } = params;

  const material = createMaterial({ ...params, doubleSided: true });

  const direction = new Vector3();
  direction.subVectors(to, from);
  const halfLength = direction.length() * 0.5;
  direction.subVectors(to, from).normalize();

  const center = new Vector3();
  center.addVectors(from, to).multiplyScalar(0.5);

  const quaternion = new Quaternion(); // create one and reuse it
  quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction);

  const group = new Group();

  let length = halfLength * 2;
  const arrowSize = lineWidth * 10;
  let offset = 0;

  {
    // Create line
    if (arrowEnd) {
      length -= arrowSize;
      offset -= 0.5 * arrowSize;
    }
    if (arrowStart) {
      length -= arrowSize;
      offset += 0.5 * arrowSize;
    }

    const geometry = !threeDimensional
      ? new PlaneGeometry(lineWidth, length)
      : new CylinderGeometry(lineWidth / 2, lineWidth / 2, length, 16);

    const line = new Mesh(geometry, material);
    line.position.copy(direction.clone().multiplyScalar(offset));
    line.setRotationFromQuaternion(quaternion);

    group.add(line);
  }

  // Create arrows
  for (let i = 0; i < 2; i++) {
    if (i === 0 && !arrowStart) continue;
    if (i === 1 && !arrowEnd) continue;

    const geometry = !threeDimensional
      ? createArrow2DGeometry(arrowSize)
      : new ConeGeometry(arrowSize * 0.5, arrowSize, 32);
    geometry.translate(0, -arrowSize * 0.5, 0);

    const arrow = new Mesh(geometry, material);
    arrow.setRotationFromQuaternion(quaternion);
    arrow.position.copy(i === 0 ? from : to);
    arrow.position.sub(center);
    group.add(arrow);

    if (i === 0) arrow.rotateZ(Math.PI);
  }

  group.position.copy(center);
  return group;
}

// ============================================================================
// §5 折线绘制
// ============================================================================

/**
 * 屏幕空间恒定宽度的折线（three 的 Line2）。
 * 每帧按世界缩放换算线宽，保证缩放后视觉粗细稳定。
 */
export class ThickLine extends Line2 {
  lineWidth: number;

  constructor(
    verts: Vector3[],
    {
      lineWidth,
      color,
      dashed,
    }: { lineWidth?: number; color?: string | number; opacity?: number; dashed?: boolean } = {}
  ) {
    const geometry = new LineGeometry();
    updateLinePoints(verts, geometry, 1);

    const material = createLineMaterial(color, lineWidth, dashed);

    super(geometry, material);

    this.lineWidth = lineWidth || DEFAULT_LINE_WIDTH;
    this.onBeforeRender = () => {
      this.material.linewidth = convertScreenToWorld(this, this.lineWidth);
    };
    this.computeLineDistances();
  }
}

export function updateLinePoints(verts: Vector3[], geometry: LineGeometry, progress = 1) {
  const points: Vector3[] = [];

  let division = [];
  for (let i = 0; i < verts.length - 1; i++) {
    const len = new Vector3().subVectors(verts[i], verts[i + 1]).length();
    division.push(len);
  }
  const totalLen = division.reduce((a, b) => a + b);
  division = division.map((x) => x / totalLen);

  let cumsum = 0;
  let k = 0;
  for (let i = 0; i < verts.length; i++) {
    if (cumsum <= progress) {
      points.push(verts[i]);
      k = i;
      cumsum += division[i];
    } else {
      const point = new Vector3();
      point.lerpVectors(verts[k], verts[k + 1], (progress - cumsum + division[k]) / division[k]);
      points.push(point);
    }
  }

  const vertexBuffer: number[] = [];
  for (const v of points) {
    vertexBuffer.push(v.x, v.y, v.z);
  }
  // TODO: perf optimization: multiple vertice update.
  geometry.setPositions(vertexBuffer);
}

// ============================================================================
// §6 光照与后期特效
// ============================================================================

export function addDefaultLights({ addDirectionalLight = true } = {}) {
  if (app.lightGroup === undefined) {
    app.lightGroup = new Group();
    app.scene.add(app.lightGroup);

    // Create directional light
    if (addDirectionalLight) {
      const directionalLight = new DirectionalLight(0xffffff, 0.8 * LEGACY_LIGHT_MULTIPLIER);
      directionalLight.position.set(0.3, 1, 0.5);
      if (app.enableShadow) {
        directionalLight.castShadow = true;
      }
      app.lightGroup.add(directionalLight);
    }

    // Create ambient light
    const hemiLight = new HemisphereLight(0xffffff, 0x3f3f3f, 0.2 * LEGACY_LIGHT_MULTIPLIER);
    app.lightGroup.add(hemiLight);
  }
}

export function addDirectionalLight({
  dir = [0, -1, 0],
  intensity = 1.0,
  color = '#ffffff',
}: { dir?: [number, number, number]; intensity?: number; color?: string | number } = {}) {
  addDefaultLights({ addDirectionalLight: false });

  const light = new DirectionalLight(color, intensity * LEGACY_LIGHT_MULTIPLIER);
  light.position.set(-dir[0], -dir[1], -dir[2]);
  app.lightGroup.add(light);
}

export function addPointLight({
  pos,
  intensity = 1.0,
  color = '#ffffff',
}: { pos?: [number, number, number?]; intensity?: number; color?: string | number } = {}) {
  addDefaultLights({ addDirectionalLight: false });

  const light = new PointLight(color, intensity * LEGACY_LIGHT_MULTIPLIER);
  light.position.set(pos[0], pos[1], pos[2] || 0);
  app.lightGroup.add(light);
}

// ---- 数码故障特效 Pass（移植自 three.js 示例，alteredq / felixturner）----

const DigitalGlitch = {
  uniforms: {
    tDiffuse: { value: null as any }, // diffuse texture
    tDisp: { value: null as any }, // displacement texture for digital glitch squares
    byp: { value: 0 }, // apply the glitch ?
    amount: { value: 0.08 },
    angle: { value: 0.02 },
    seed: { value: 0.02 },
    seed_x: { value: 0.02 }, // -1,1
    seed_y: { value: 0.02 }, // -1,1
    distortion_x: { value: 0.5 },
    distortion_y: { value: 0.6 },
    col_s: { value: 0.05 },
  },

  vertexShader: `varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }`,

  fragmentShader: `uniform int byp; //should we apply the glitch
    uniform sampler2D tDiffuse;
    uniform sampler2D tDisp;
    uniform float amount;
    uniform float angle;
    uniform float seed;
    uniform float seed_x;
    uniform float seed_y;
    uniform float distortion_x;
    uniform float distortion_y;
    uniform float col_s;
    varying vec2 vUv;
    float rand(vec2 co){
      return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
    }
    void main() {
      if(byp<1) {
        vec2 p = vUv;
        float xs = floor(gl_FragCoord.x / 0.5);
        float ys = floor(gl_FragCoord.y / 0.5);
        //based on staffantans glitch shader for unity https://github.com/staffantan/unityglitch
        vec4 normal = texture2D (tDisp, p*seed*seed);
        if(p.y<distortion_x+col_s && p.y>distortion_x-col_s*seed) {
          if(seed_x>0.){
            p.y = 1. - (p.y + distortion_y);
          }
          else {
            p.y = distortion_y;
          }
        }
        p.x+=normal.x*seed_x*(seed/5.);
        p.y+=normal.y*seed_y*(seed/5.);
        //base from RGB shift shader
        vec2 offset = amount * vec2( cos(angle), sin(angle));
        vec4 cr = texture2D(tDiffuse, p + offset);
        vec4 cga = texture2D(tDiffuse, p);
        vec4 cb = texture2D(tDiffuse, p - offset);
        gl_FragColor = vec4(cr.r, cga.g, cb.b, cga.a);
      }
      else {
        gl_FragColor=texture2D (tDiffuse, vUv);
      }
    }`,
};

const GLITCH_UPDATE_INTERVAL = 1000 / 25;
let glitchLastUpdateTime = 0;

export class GlitchPass extends Pass {
  uniforms: any;

  material: ShaderMaterial;

  camera: OrthographicCamera;

  scene: Scene;

  quad: Mesh;

  factor: number;

  constructor(dtSize = 64) {
    super();
    this.uniforms = UniformsUtils.clone(DigitalGlitch.uniforms);
    this.uniforms['tDisp'].value = this.generateHeightmap(dtSize);
    this.material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: DigitalGlitch.vertexShader,
      fragmentShader: DigitalGlitch.fragmentShader,
    });
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new Scene();
    this.quad = new Mesh(new PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false; // Avoid getting clipped
    this.scene.add(this.quad);
    this.factor = 0;
  }

  render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
    _deltaTime: number,
    _maskActive: boolean
  ) {
    const now = Date.now();
    if (now - glitchLastUpdateTime > GLITCH_UPDATE_INTERVAL) {
      const factor = Math.max(0, this.factor);
      this.uniforms['tDiffuse'].value = readBuffer.texture;
      this.uniforms['seed'].value = Math.random() * factor; // default seeding
      this.uniforms['byp'].value = 0;
      if (factor) {
        this.uniforms['amount'].value = (Math.random() / 90) * factor;
        this.uniforms['angle'].value = MathUtils.randFloat(-Math.PI, Math.PI) * factor;
        this.uniforms['distortion_x'].value = MathUtils.randFloat(0, 1) * factor;
        this.uniforms['distortion_y'].value = MathUtils.randFloat(0, 1) * factor;
        this.uniforms['seed_x'].value = MathUtils.randFloat(-0.3, 0.3) * factor;
        this.uniforms['seed_y'].value = MathUtils.randFloat(-0.3, 0.3) * factor;
      } else this.uniforms['byp'].value = 1;

      glitchLastUpdateTime = now;
    }

    this.quad.material = this.material;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      renderer.render(this.scene, this.camera);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
      renderer.render(this.scene, this.camera);
    }
  }

  generateHeightmap(dtSize: number) {
    const dataArr = new Float32Array(dtSize * dtSize * 3);
    const length = dtSize * dtSize;

    for (let i = 0; i < length; i++) {
      const val = MathUtils.randFloat(0, 1);
      dataArr[i * 3 + 0] = val;
      dataArr[i * 3 + 1] = val;
      dataArr[i * 3 + 2] = val;
    }

    const texture = new DataTexture(dataArr, dtSize, dtSize, RGBAFormat, FloatType);
    texture.needsUpdate = true;
    return texture;
  }
}

export function addGlitch({ duration = 0.2, t }: AnimationParameters = {}) {
  enqueue(() => {
    if (app.glitchPass === undefined) {
      app.glitchPass = new GlitchPass();
    }

    if (app.composer.passes.indexOf(app.glitchPass) === -1) {
      app.composer.insertPass(app.glitchPass, 0);
    }

    const tl = gsap.timeline();
    tl.set(app.glitchPass, { factor: 1 });
    tl.set(app.glitchPass, { factor: 0 }, `<${duration}`);
    mainTimeline.add(tl, t);
  });
}

// ============================================================================
// §7 资源加载
// ============================================================================

export async function loadTexture(url: string): Promise<Texture> {
  return new Promise((resolve, reject) => {
    new TextureLoader().load(
      url,
      (texture) => {
        resolve(texture);
      },
      undefined,
      (err) => {
        reject(err);
      }
    );
  });
}

export async function loadObj(url: string): Promise<Group> {
  return new Promise((resolve, reject) => {
    const loader = new OBJLoader();

    loader.load(
      url,
      (object) => {
        resolve(object);
      },
      (xhr) => {
        console.log(`${(xhr.loaded / xhr.total) * 100}% loaded`);
      },
      (error) => {
        reject(error);
      }
    );
  });
}

export const gltfLoader = new GLTFLoader();

export function loadGLTF(url: string): Promise<Object3D> {
  return new Promise((resolve, reject) => {
    gltfLoader.load(
      url,
      function (gltf) {
        const group = gltf.scene;
        resolve(group);
      },
      function (xhr) {},
      function (error) {
        reject(error);
      }
    );
  });
}

// ============================================================================
// §8 动画原语
// ============================================================================

export function createFadeInAnimation(
  object3d: Object3D,
  { duration, ease }: AnimationParameters = {}
) {
  const tl = gsap.timeline();

  // Set initial visibility to false.
  object3d.visible = false;

  tl.set(object3d, { visible: true }, '<');

  const materials = getAllMaterials(object3d);
  for (const material of materials) {
    const initialOpacity = material.opacity;
    tl.set(material, { transparent: true }, '<');
    tl.fromTo(
      material,
      {
        opacity: 0,
      },
      { opacity: initialOpacity, duration, ease },
      '<'
    );
  }

  return tl;
}

export function createOpacityAnimation(
  obj: Object3D,
  {
    duration = app.defaultDuration,
    ease = app.defaultEase,
    opacity = 0,
  }: { duration?: number; ease?: string; opacity?: number } = {}
): gsap.core.Timeline {
  const tl = gsap.timeline({ defaults: { duration, ease } });

  const materials = getAllMaterials(obj);
  for (const material of materials) {
    tl.set(material, { transparent: true }, '<');
    tl.to(
      material,
      {
        opacity,
      },
      '<'
    );
  }

  if (opacity == 0) {
    tl.set(obj, { visible: false }, '>');
  }

  return tl;
}

export function createTransformAnimation({
  position,
  x,
  y,
  z,
  rx,
  ry,
  rz,
  sx,
  sy,
  sz,
  scale,
  object3d,
  ease,
  duration,
}: {
  x?: number | ((t: number) => number);
  y?: number | ((t: number) => number);
  z?: number | ((t: number) => number);
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  position?: [number, number, number?];
  scale?: number;
  object3d: Object3D;
  duration?: number;
  ease?: string;
}) {
  const tl = gsap.timeline({
    defaults: {
      duration,
      ease,
    },
  });

  if (position) {
    const p = toThreeVector3(position);
    tl.to(object3d.position, { x: p.x, y: p.y, z: p.z }, '<');
  } else {
    if (x !== undefined) tl.to(object3d.position, { x }, '<');
    if (y !== undefined) tl.to(object3d.position, { y }, '<');
    if (z !== undefined) tl.to(object3d.position, { z }, '<');
  }

  if (rx !== undefined) tl.to(object3d.rotation, { x: fixRotation(rx) }, '<');
  if (ry !== undefined) tl.to(object3d.rotation, { y: fixRotation(ry) }, '<');
  if (rz !== undefined) tl.to(object3d.rotation, { z: fixRotation(rz) }, '<');

  if (scale !== undefined) {
    tl.to(
      object3d.scale,
      {
        x: scale,
        y: scale,
        z: scale,
      },
      '<'
    );
  } else {
    if (sx !== undefined) tl.to(object3d.scale, { x: sx }, '<');
    if (sy !== undefined) tl.to(object3d.scale, { y: sy }, '<');
    if (sz !== undefined) tl.to(object3d.scale, { z: sz }, '<');
  }

  return tl;
}

export function createExplosionAnimation(
  objectGroup: Object3D,
  {
    ease = 'expo.out',
    duration = 2,
    minRotation = -4 * Math.PI,
    maxRotation = 4 * Math.PI,
    minRadius = 1,
    maxRadius = 4,
    minScale = 1,
    maxScale = 1,
    stagger = 0.03,
  } = {}
) {
  const children = objectGroup.children;

  // Generate evenly distributed points using the golden angle method
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const points = Array.from({ length: children.length }, (_, index) => {
    const t = (index + 0.5) / children.length;
    const radial = maxRadius * Math.sqrt(t);
    const angle = index * goldenAngle;

    return {
      x: radial * Math.cos(angle),
      y: radial * Math.sin(angle),
    };
  });

  // Shuffle points
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(app.rng() * (i + 1));
    [points[i], points[j]] = [points[j], points[i]];
  }

  const tl = gsap.timeline({
    defaults: {
      duration,
      ease,
    },
  });

  children.forEach((child, index) => {
    const { x, y } = points[index];
    child.position.z += 0.01 * index;

    const rotation = minRotation + app.rng() * (maxRotation - minRotation);
    tl.fromTo(child.rotation, { z: 0 }, { z: rotation }, index * stagger);

    const scaleValue = minScale + (maxScale - minScale) * app.rng();
    child.scale.setScalar(scaleValue);

    tl.fromTo(child.position, { x: 0, y: 0 }, { x, y }, index * stagger);
    tl.fromTo(
      child.scale,
      { x: 0.001, y: 0.001, z: 0.001 },
      { x: scaleValue, y: scaleValue, z: scaleValue },
      index * stagger
    );
  });

  return tl;
}

export function createTextTransformAnimation(
  from: Object3D[],
  to: Object3D[],
  params: TransformTexParameters = {}
) {
  const { duration = 1, ease = app.defaultEase, type = 'transform' } = params;

  if (type === 'transform') {
    const tl = gsap.timeline({ defaults: { ease, duration } });

    // From tex objects
    const fromTexObjects = [];
    for (const o of from) {
      tl.set(o, { visible: true }, '<');
      tl.set(o.children, { visible: true }, '<');
      o.updateWorldMatrix(true, true);
      console.assert(o instanceof Group);
      for (const c of o.children) {
        fromTexObjects.push(c);
      }
    }

    // Dest tex objects
    const toTexObjects = [];
    for (const o of to) {
      tl.set(o, { visible: true }, '<');
      for (const c of o.children) {
        c.visible = false;
      }
      o.updateWorldMatrix(true, true);
      console.assert(o instanceof Group);
      for (const c of o.children) {
        toTexObjects.push(c);
      }
    }

    if (params.reverse) {
      toTexObjects.reverse();
      fromTexObjects.reverse();
    }

    const diff: ['+' | '-' | '=', number, number?][] = [];
    {
      const a = fromTexObjects.map((x) => `${x.name}`);
      const b = toTexObjects.map((x) => `${x.name}`);
      let j = 0;
      let k = 0;
      for (const d of Diff.diffArrays(a, b)) {
        for (let i = 0; i < d.count; i++) {
          if (d.added) {
            diff.push(['+', k]);
            k++;
          } else if (d.removed) {
            diff.push(['-', j]);
            j++;
          } else {
            diff.push(['=', j, k]);
            j++;
            k++;
          }
        }
      }
    }

    for (const [op, i, j] of diff) {
      if (op === '=') {
        const c1 = fromTexObjects[i];
        const c2 = toTexObjects[j];

        const posInSrcTexObject = new Vector3();
        const scaleInSrcTexObject = new Vector3();
        tl.set(
          {},
          {
            onComplete: () => {
              c2.getWorldPosition(posInSrcTexObject);
              c1.parent.worldToLocal(posInSrcTexObject);

              c2.getWorldScale(scaleInSrcTexObject);
              scaleInSrcTexObject.divide(c1.parent.getWorldScale(new Vector3()));
            },
          },
          0
        );

        tl.to(
          c1.position,
          {
            x: () => posInSrcTexObject.x,
            y: () => posInSrcTexObject.y,
            z: () => posInSrcTexObject.z,
          },
          0
        );
        tl.to(
          c1.scale,
          {
            x: () => scaleInSrcTexObject.x,
            y: () => scaleInSrcTexObject.y,
            z: () => scaleInSrcTexObject.z,
          },
          0
        );
      } else if (op === '-') {
        const c1 = fromTexObjects[i];
        tl.add(createOpacityAnimation(c1, { duration, ease: 'power4.out' }), 0);
      } else if (op === '+') {
        const c = toTexObjects[i];
        tl.add(createFadeInAnimation(c, { duration, ease: 'power4.in' }), 0);
      }
    }

    // Hide all symbols in srcTexObject
    tl.set(fromTexObjects, { visible: false }, '+=0');

    // Show all symbols in dstTexObject
    tl.set(toTexObjects, { visible: true }, '+=0');

    return tl;
  } else if (type === 'crossfade') {
    const tl = gsap.timeline({ defaults: { ease, duration } });

    // From tex objects
    for (const o of from) {
      tl.add(createOpacityAnimation(o, { duration, ease: 'expo.out' }), 0);
    }

    // Dest tex objects
    for (const o of to) {
      tl.add(createFadeInAnimation(o, { duration, ease: 'expo.out' }), 0);
    }

    return tl;
  } else {
    throw new Error(`Unknown type: ${type}`);
  }
}

// ============================================================================
// §9 动画标签
// ============================================================================

interface ClipTag {
  name?: string;
  owner?: SceneObject;
}

const clipTags = new WeakMap<object, ClipTag>();

/**
 * 给一次动画打标签，让时间轴得到更准确的所有者/名称。
 * 大多数动画可以通过 tween 的 target 自动归属，只有临时对象（如文字内容）需要手动标注。
 */
export function tagAnimation(animation: object, tag: ClipTag) {
  if (!animation) return;
  const prev = clipTags.get(animation) || {};
  clipTags.set(animation, { ...prev, ...tag });
}

/** 创建一个带默认 duration/ease 的 gsap 时间轴：所有动画 API 的统一入口。 */
export function createAnimationTimeline(params: AnimationParameters = {}): gsap.core.Timeline {
  const { duration = app.defaultDuration, ease = app.defaultEase } = params;
  return gsap.timeline({ defaults: { duration, ease } });
}

/** 读取一次动画的归属标签（供时间轴快照使用）；未打标签时返回 undefined。 */
export function getAnimationTag(animation: object): ClipTag | undefined {
  return clipTags.get(animation);
}
