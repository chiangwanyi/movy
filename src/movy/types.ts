import type { SceneObject } from './objects';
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
