/**
 * movy 库入口（Vite lib 构建入口、tsc 声明入口）。
 *
 * 这里只做两件事：
 *   1) 注入播放器样式；
 *   2) 启动运行时，并把场景脚本可用的公开 API 重新导出（import * as mo from 'movy'）。
 *
 * 源码结构（三个分层文件，可按需单独阅读或分发）：
 *   src/movy/core.ts    —— 类型契约 + 全局状态 + three.js 基础设施 + 动画原语
 *   src/movy/model.ts   —— 场景对象模型（SceneObject 及子类的形状/动画 API）
 *   src/movy/runtime.ts —— 应用装配 + 渲染/播放 + 时间轴快照 + 导出 + 公开 API
 *
 * 依赖方向：core ← model ← runtime，禁止反向引用。
 */
import { startMovy } from './movy/runtime';

// 播放器样式随库一起注入：编辑器 iframe 在运行时加载本模块，
// 不需要再额外链接 movy.css。
const PLAYER_STYLES = `
body {
  margin: 0;
}

canvas {
  display: block;
  width: auto !important;
  height: auto !important;
  max-width: 100%;
  max-height: 100%;
  margin-left: auto;
  margin-right: auto;
}
`;

function injectPlayerStyles() {
  if (typeof document === 'undefined' || document.getElementById('movy-player-styles')) return;
  const style = document.createElement('style');
  style.id = 'movy-player-styles';
  style.textContent = PLAYER_STYLES;
  document.head.appendChild(style);
}

injectPlayerStyles();

export type {
  AddArrowParameters,
  AddAxes2DParameters,
  AddAxes3DParameters,
  AddCircleOutlineParameters,
  AddCircleParameters,
  AddConeParameters,
  AddFrustumParameters,
  AddGridParameters,
  AddGroupParameters,
  AddImageParameters,
  AddLineParameters,
  AddObjectParameters,
  AddOutlineParameters,
  AddPolygonParameters,
  AddRectParameters,
  AddText3DParameters,
  AddTextOutlineParameters,
  AddTextParameters,
  AnimationParameters,
  BasicMaterial,
  ChangeTextParameters,
  CreateArrowLineParameters,
  DollyZoomParameters,
  ExplodeParameters,
  FadeObjectParameters,
  Marker,
  MoveCameraParameters,
  MoveObjectParameters,
  RevealParameters,
  RotateInParameters,
  RotateParameters,
  Shake2DParameters,
  Timeline,
  TimelineClip,
  TimelineClipCategory,
  TimelineTrack,
  Transform,
  TransformTexParameters,
  TypeTextParameters,
  WipeInParameters,
} from './movy/core';

export {
  addDirectionalLight,
  addGlitch,
  addPointLight,
  getPolygonVertices,
  getTriangleVertices,
} from './movy/core';

export {
  add3DModel,
  addArc,
  addArrow,
  addArrow3D,
  addAxes2D,
  addAxes3D,
  addCircle,
  addCircleOutline,
  addCone,
  addCube,
  addCurve,
  addCylinder,
  addDoubleArrow,
  addFog,
  addFrustum,
  addGrid,
  addGroup,
  addImage,
  addLine,
  addMarker,
  addPoint,
  addPoints,
  addPolygon,
  addPolygonOutline,
  addPolyline,
  addPyramid,
  addRect,
  addRectOutline,
  addSphere,
  addTex,
  addText,
  addText3D,
  addTextOutline,
  addTorus,
  addTriangle,
  addTriangleOutline,
  addVideo,
  camera,
  cameraMoveTo,
  enableBloom,
  enableMotionBlur,
  fadeOutAll,
  generateRandomString,
  getQueryString,
  hideAll,
  moveTo,
  pause,
  random,
  randomInt,
  setActiveLayer,
  setBackgroundColor,
  setClipRect,
  setDefaultDuration,
  setDefaultEase,
  setFont,
  setFontSize,
  setFPS,
  setLineWidth,
  setResolution,
  setSeed,
  shake2D,
  useOrthographicCamera,
  usePerspectiveCamera,
} from './movy/runtime';

startMovy();
