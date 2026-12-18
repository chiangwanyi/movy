/**
 * movy · 对象模型层（model.ts）
 *
 * 职责
 *   定义场景对象（SceneObject）及其全部子类：对象负责“把 three.js 对象挂进场景”，
 *   同时承载场景脚本直接调用的形状构造（add*）与动画（moveTo/scale/reveal/...）API。
 *
 * 依赖方向
 *   core.ts  ←  model.ts  ←  runtime.ts
 *   本文件只依赖 core.ts 的类型/工具/状态，不 import runtime.ts。
 *
 * 结构
 *   §1 对象种类与轨道命名
 *   §2 SceneObject 基类
 *        - 标识与场景图（id/kind/label/children/object3D）
 *        - 装配（add3DGeometry / clone）
 *        - #region 形状构造：add* 家族，返回新建的子对象
 *        - #region 动画能力：把 tween 写进 mainTimeline，返回 this 以便链式调用
 *   §3 子类：GroupObject / LineObject / TextObject / TexObject / GeometryObject /
 *            Axes3DObject / FrustumObject
 *   §4 资源构造辅助：SVG 解析 / MathJax 公式 / 视频元素
 *
 * 约定
 *   - 所有场景操作都必须包在 enqueue() 里：资源与 three.js 对象需要按顺序装配，
 *     而场景脚本是同步书写的。
 *   - 形状方法一律返回“占位对象”（object3D 稍后才就绪），因此调用方可以立即
 *     继续链式调用动画。
 *
 * 结构说明、「改哪里发哪些文件」见 docs/movy-code-map.md。
 */

import gsap from 'gsap';
import {
  AddEquation,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CameraHelper,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CustomBlending,
  CylinderGeometry,
  DoubleSide,
  DstColorFactor,
  EllipseCurve,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FrontSide,
  Group,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Object3D,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Quaternion,
  SRGBColorSpace,
  ShapeGeometry,
  SphereGeometry,
  SrcAlphaFactor,
  TorusGeometry,
  Vector2,
  Vector3,
  VideoTexture,
} from 'three';
import type { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { WireframeGeometry2 } from 'three/examples/jsm/lines/WireframeGeometry2.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import type { SVGResult } from 'three/examples/jsm/loaders/SVGLoader.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  DEFAULT_LINE_WIDTH,
  DEG2RAD,
  GridLines,
  ThickLine,
  addDefaultLights,
  addObjectToScene,
  app,
  computeAABB,
  convertScreenToWorld,
  createAnimationTimeline,
  createArrowLine,
  createExplosionAnimation,
  createFadeInAnimation,
  createLine3D,
  createMaterial,
  createOpacityAnimation,
  createPoints,
  createTextTransformAnimation,
  createTransformAnimation,
  defaultAxesLabelScale,
  defaultSeg,
  enqueue,
  getAllMaterials,
  getPolygonVertices,
  getTriangleVertices,
  loadGLTF,
  loadObj,
  loadTexture,
  mainTimeline,
  renderer,
  tagAnimation,
  toThreeColor,
  toThreeVector3,
  updateLinePoints,
  updateTransform,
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
  type ChangeTextParameters,
  type ExplodeParameters,
  type FadeObjectParameters,
  type MoveObjectParameters,
  type RevealParameters,
  type RotateInParameters,
  type RotateParameters,
  type Shake2DParameters,
  type Transform,
  type TransformTexParameters,
  type TypeTextParameters,
  type WipeInParameters,
} from './core';

declare var MathJax: any;

// ============================================================================
// §1 对象种类与轨道命名
// ============================================================================
/** 子类名 -> 时间轴轨道上显示的对象类型短名。 */
const SCENE_OBJECT_KINDS: Record<string, string> = {
  SceneObject: '图形',
  GroupObject: '分组',
  TextObject: '文本',
  LineObject: '线条',
  GeometryObject: '几何',
  TexObject: '公式',
  Axes3DObject: '坐标轴',
  FrustumObject: '视锥',
};

/** 时间轴轨道名：文本用内容摘要，图片/视频用文件名，其余保留“类型 + 序号”。 */
function setContentLabel(obj: SceneObject, content: string) {
  const text = String(content == null ? '' : content)
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return;
  const short = text.length > 22 ? `${text.slice(0, 22)}…` : text;
  obj.label = short;
}

function baseName(file: string) {
  return String(file || '')
    .split(/[\\/]/)
    .filter(Boolean)
    .pop();
}

// ============================================================================
// §2 场景对象基类 SceneObject
// ============================================================================
/**
 * 场景对象基类：一个 SceneObject 对应时间轴面板上的一条轨道。
 *
 * - 两套能力都直接定义在类里（不再用 mixin 拼装）：
 *     形状构造 add*  —— 创建一个子对象并返回；
 *     动画能力        —— 往 mainTimeline 写入 tween，返回 this 便于链式调用。
 * - object3D 要等 enqueue() 里的装配任务执行后才可用，因此所有公开方法都先
 *   入队、后操作。
 */
export class SceneObject {
  static nextId = 0;

  readonly id: number;
  /** 对象类型（中文短名），用于时间轴轨道图标/颜色。 */
  readonly kind: string;
  /** 时间轴轨道显示名，默认“类型 + 序号”，文本/图片对象会覆盖成内容摘要。 */
  label: string;

  object3D: Object3D;
  parent: SceneObject;
  children: SceneObject[] = [];

  constructor(parent: SceneObject, transform?: Transform) {
    const ctorName = (new.target as any)?.name || 'SceneObject';
    this.id = ++SceneObject.nextId;
    this.kind = SCENE_OBJECT_KINDS[ctorName] || '对象';
    this.label = `${this.kind} ${this.id}`;

    this.parent = parent;
    if (this.parent) {
      this.parent.children.push(this);
    }

    if (transform !== undefined) {
      enqueue(() => {
        this.object3D = new Group();
        updateTransform(this.object3D, transform);
        addObjectToScene(this.object3D, this.parent.object3D);
      });
    }
  }

  add3DGeometry(params: AddObjectParameters = {}, geometry: BufferGeometry) {
    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      if (params.lighting === undefined) params.lighting = true;

      obj.object3D = new Group();

      if (params.showPoints) {
        obj.object3D.add(createPoints(geometry, params));
      } else {
        if (params.wireframe && params.lineWidth) {
          geometry = new WireframeGeometry2(geometry);
        }
        const material = createMaterial(params);
        const mesh = new Mesh(geometry, material);
        if (app.enableShadow) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }

        if (params.wireframe && params.lineWidth) {
          mesh.onBeforeRender = () => {
            (mesh.material as LineMaterial).linewidth = convertScreenToWorld(
              mesh,
              params.lineWidth
            );
          };
        }
        obj.object3D.add(mesh);
      }

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  clone() {
    const obj = new SceneObject(this.parent);
    enqueue(async () => {
      obj.object3D = this.object3D.clone();
      obj.object3D.traverse((node) => {
        const mesh = node as Mesh;
        if (mesh.isMesh) {
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map((material) => material.clone())
            : mesh.material.clone();
        }
      });
      this.object3D.parent.add(obj.object3D);
    });
    return obj;
  }

  // #region ── 形状构造（add* 家族：创建一个子对象并返回） ──────────────────
  // 索引（按用途分组，方法体保持历史顺序以免无谓 diff）：
  //   容器       addGroup
  //   2D 面      addCircle / addRect / addPolygon / addTriangle / setClipRect
  //   线条       addLine / addPolyline / addCurve / addArc / addArrow / addDoubleArrow /
  //              addArrow3D / addCircleOutline / addRectOutline / addTriangleOutline /
  //              addPolygonOutline / RoundedRectangle（内部几何）
  //   3D 体      addCube / addSphere / addCone / addCylinder / addTorus / addPyramid / add3DModel
  //   文本公式   addText / addText3D / addTextOutline / addTex
  //   媒体       addImage / addVideo
  //   坐标网格   addAxes2D / addAxes3D / addGrid
  //   点集       addPoint / addPoints
  //   示意       addFrustum
  addGroup(params: AddGroupParameters = {}) {
    return new GroupObject(params.parent || this, params);
  }

  add3DModel(url: string, params: AddObjectParameters = {}): GeometryObject {
    const obj = new GeometryObject(params.parent || this);

    enqueue(async () => {
      addDefaultLights();

      let object: Object3D;
      if (url.endsWith('.obj')) {
        object = await loadObj(url);
      } else if (url.endsWith('.gltf')) {
        object = await loadGLTF(url);
      }

      const { autoResize = true } = params;
      if (autoResize) {
        const aabb = computeAABB(object);

        const size = new Vector3();
        aabb.getSize(size);
        const length = Math.max(size.x, size.y, size.z);
        object.scale.divideScalar(length);

        const center = new Vector3();
        aabb.getCenter(center);
        center.divideScalar(length);
        object.position.sub(center);
      }

      const group = new Group();
      group.add(object);

      object.traverse((child: Object3D) => {
        if (child instanceof Mesh) {
          obj.geometry = child.geometry;
          if (params.showPoints) {
            child.parent.add(createPoints(child.geometry, params));
            child.removeFromParent();
          } else {
            if (params.lighting !== undefined) {
              child.material = createMaterial(params);
            }
            if (params.wireframe) {
              child.material.wireframe = true;
            }
            if (params.color) {
              child.material.color = toThreeColor(params.color);
            }
            if (params.opacity !== undefined) {
              child.material.opacity = params.opacity;
            }
            if (params.doubleSided !== undefined) {
              child.material.side = params.doubleSided ? DoubleSide : FrontSide;
            }
          }
        }
      });

      obj.object3D = group;
      updateTransform(group, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addCircle(params: AddCircleParameters = {}): SceneObject {
    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      if (params.lighting === undefined) params.lighting = false;
      const material = createMaterial({ ...params, doubleSided: true });

      const geometry = new CircleGeometry(params.radius || 0.5, 128);

      obj.object3D = new Group();
      obj.object3D.add(new Mesh(geometry, material));

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addArrow(
    p1: [number, number, number?],
    p2: [number, number, number?],
    params: AddArrowParameters = {}
  ): LineObject {
    // For back compat
    if (!Array.isArray(p1)) {
      params = p1;
      p1 = (params as any).from;
      p2 = (params as any).to;
    }

    return this.addPolyline([p1, p2], { ...params, arrowEnd: true });
  }

  addArrow3D(
    p1: [number, number, number?],
    p2: [number, number, number?],
    params: AddArrowParameters = {}
  ): SceneObject {
    const { lineWidth = app.lineWidth || 0.05, color } = params;

    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      obj.object3D = createArrowLine(toThreeVector3(p1), toThreeVector3(p2), {
        arrowStart: false,
        arrowEnd: true,
        threeDimensional: true,
        lighting: true,
        lineWidth,
        color,
      });

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addDoubleArrow(
    p1: [number, number, number?],
    p2: [number, number, number?],
    params: AddLineParameters = {}
  ): SceneObject {
    return this.addArrow(p1, p2, {
      ...params,
      arrowStart: true,
      arrowEnd: true,
    });
  }

  addAxes2D(params: AddAxes2DParameters = {}): SceneObject {
    const {
      xRange = [-4, 4],
      yRange = [-4, 4],
      tickIntervalX = 1,
      tickIntervalY = 1,
      showTicks = true,
      showTickLabels = true,
    } = params;
    const lineWidth = app.lineWidth || DEFAULT_LINE_WIDTH;
    const stickLabelSpacing = 0.2;
    const stickLength = 0.2;

    const obj = this.addGroup(params);

    if (showTicks) {
      // X ticks
      const numTicksX = Math.floor((xRange[1] - xRange[0]) / tickIntervalX);
      for (let i = 0; i <= numTicksX; i++) {
        const x = xRange[0] + i * tickIntervalX;
        if (x !== 0) {
          obj.addLine(
            [
              [x, -stickLength * 0.5],
              [x, stickLength * 0.5],
            ],
            {
              lineWidth,
            }
          );
          if (showTickLabels) {
            obj.addText(`${x}`, {
              x,
              y: -stickLabelSpacing,
              anchor: 'top',
              scale: defaultAxesLabelScale,
              font: 'math',
            });
          }
        }
      }

      // Y ticks
      const numTicksY = Math.floor((yRange[1] - yRange[0]) / tickIntervalY);
      for (let i = 0; i <= numTicksY; i++) {
        const y = yRange[0] + i * tickIntervalY;
        if (y !== 0) {
          obj.addLine(
            [
              [-stickLength * 0.5, y],
              [stickLength * 0.5, y],
            ],
            {
              lineWidth,
            }
          );
          if (showTickLabels) {
            obj.addText(`${y}`, {
              x: -stickLabelSpacing,
              y,
              anchor: 'right',
              scale: defaultAxesLabelScale,
              font: 'math',
            });
          }
        }
      }
    }

    obj.addArrow([xRange[0] - tickIntervalX * 0.5, 0, 0], [xRange[1] + tickIntervalX * 0.5, 0, 0], {
      lineWidth,
    });
    obj.addArrow([0, yRange[0] - tickIntervalY * 0.5, 0], [0, yRange[1] + tickIntervalY * 0.5, 0], {
      lineWidth,
    });

    enqueue(async () => {
      updateTransform(obj.object3D, params);
    });

    return obj;
  }

  addAxes3D(params: AddAxes3DParameters = {}): Axes3DObject {
    const {
      showLabels = true,
      xRange = [-4, 4],
      yRange = [-4, 4],
      zRange = [-4, 4],
      showAxisX = true,
      showAxisY = true,
      showAxisZ = true,
    } = params;

    const labelColors = ['red', 'green', 'blue'];
    const labelNames = ['x', 'y', 'z'];
    const showAxis = [showAxisX, showAxisY, showAxisZ];
    const arrowLines: { p0: [number, number, number]; p1: [number, number, number] }[] = [
      {
        p0: [xRange[0], 0, 0],
        p1: [xRange[1], 0, 0],
      },
      {
        p0: [0, yRange[0], 0],
        p1: [0, yRange[1], 0],
      },
      {
        p0: [0, 0, zRange[0]],
        p1: [0, 0, zRange[1]],
      },
    ];

    const axes3DObject = new Axes3DObject(params.parent || this, params);

    const axisGroups = [];
    for (let i = 0; i < 3; i++) {
      const axis = axes3DObject.addGroup();
      axisGroups.push(axis);

      if (showAxis[i]) {
        axis.addArrow3D(arrowLines[i].p0, arrowLines[i].p1, {
          color: labelColors[i],
        });

        if (showLabels) {
          axis.addTex(labelNames[i], {
            color: labelColors[i],
            x: i === 0 ? xRange[1] + 0.4 : 0,
            y: i === 1 ? yRange[1] + 0.4 : 0,
            z: i === 2 ? zRange[1] + 0.4 : 0,
            font: 'math',
            centerTextVertically: true,
            scale: 0.4,
            billboarding: true,
          });
        }
      }
    }

    axes3DObject.axisX = axisGroups[0];
    axes3DObject.axisY = axisGroups[1];
    axes3DObject.axisZ = axisGroups[2];

    return axes3DObject;
  }

  addArc(
    startAngle: number,
    endAngle: number,
    radius = 1,
    params: AddLineParameters = {}
  ): LineObject {
    const obj = new LineObject(params.parent || this);

    enqueue(async () => {
      addDefaultLights();

      if (params.lighting === undefined) params.lighting = false;

      const curve = new EllipseCurve(
        0,
        0,
        radius,
        radius,
        startAngle * DEG2RAD,
        endAngle * DEG2RAD,
        false,
        0
      );

      const points2d = curve.getSpacedPoints(64).reverse();
      for (const pt of points2d) {
        obj.verts.push(new Vector3(pt.x, pt.y, 0));
      }
      obj.verts.reverse();
      const line = new ThickLine(obj.verts, params);

      obj.object3D = new Group();
      obj.object3D.add(line);
      obj.line = line;

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addGrid(params: AddGridParameters = {}): SceneObject {
    const { size = params.gridSize || 10, color = '#606060' } = params;

    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      obj.object3D = new GridLines(params.sizeX || size, params.sizeY || size, toThreeColor(color));
      obj.object3D.rotation.x = Math.PI / 2;

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addImage(file: string, params: AddImageParameters = {}): SceneObject {
    const obj = new SceneObject(params.parent || this);
    setContentLabel(obj, baseName(file));

    const { color, ccw } = params;

    enqueue(async () => {
      if (file.endsWith('.svg')) {
        obj.object3D = await loadSVG(file, {
          ccw,
          color,
          opacity: params.opacity || 1.0,
        });
      } else {
        const texture = await loadTexture(file);
        if (params.filter == 'nearest') {
          texture.magFilter = NearestFilter;
          texture.minFilter = NearestFilter;
        }

        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

        const material = new MeshBasicMaterial({
          map: texture,
          side: DoubleSide,
          transparent: true,
          opacity: params.opacity || 1.0,
          color: toThreeColor(color),
        });

        const image = texture.image as { width: number; height: number };
        const aspect = image.width / image.height;
        const geometry = new PlaneGeometry(aspect > 1 ? aspect : 1, aspect > 1 ? 1 : 1 / aspect);
        const mesh = new Mesh(geometry, material);
        obj.object3D = mesh;
      }

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addVideo(file: string, params: AddObjectParameters = {}): SceneObject {
    const obj = new SceneObject(params.parent || this);
    setContentLabel(obj, baseName(file));

    enqueue(async () => {
      const video = await createVideoElement(file);
      const texture = new VideoTexture(video);
      texture.colorSpace = SRGBColorSpace;
      const material = createMaterial(params);

      if (!(material instanceof MeshBasicMaterial)) {
        throw 'invalid material type';
      }
      material.map = texture;

      const aspect = video.videoWidth / video.videoHeight;
      const geometry = new PlaneGeometry(aspect > 1 ? aspect : 1, aspect > 1 ? 1 : 1 / aspect);
      const mesh = new Mesh(geometry, material);
      obj.object3D = mesh;

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addLine(points: [number, number, number?][], params: AddLineParameters): LineObject;
  /** @deprecated 旧写法：addLine(p1, p2, params) */
  addLine(
    p1: [number, number, number?],
    p2: [number, number, number?],
    params: AddLineParameters
  ): LineObject;
  addLine(
    arg1: [number, number, number?] | [number, number, number?][],
    arg2: [number, number, number?] | AddLineParameters,
    arg3?: AddLineParameters
  ): LineObject {
    // For back compat
    if (!Array.isArray(arg1)) {
      const params = arg1;
      const { from } = params as any;
      const { to } = params as any;
      const p1: [number, number, number?] = Array.isArray(from)
        ? (from as [number, number, number?])
        : [from.x, from.y, from.z];
      const p2: [number, number, number?] = Array.isArray(to)
        ? (to as [number, number, number?])
        : [to.x, to.y, to.z];
      return this.addPolyline([p1, p2], arg1);
    } else {
      if (Array.isArray(arg2)) {
        return this.addPolyline([arg1 as [number, number, number?], arg2], arg3);
      } else {
        return this.addPolyline(arg1 as [number, number, number?][], arg2);
      }
    }
  }

  addPoint(params: AddObjectParameters = {}): GeometryObject {
    return this.addPoints([[0, 0, 0]], params);
  }

  addPoints(
    positions: [number, number, number][],
    params: AddObjectParameters = {}
  ): GeometryObject {
    const obj = new GeometryObject(params.parent || this);

    enqueue(async () => {
      const vertices = [].concat.apply([], positions);
      obj.geometry = new BufferGeometry();
      obj.geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));

      obj.object3D = createPoints(obj.geometry, params);

      updateTransform(obj.object3D, {
        ...params,
      });

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addPolyline(points: [number, number, number?][], params: AddLineParameters = {}): LineObject {
    const { arrowEnd = false, lineWidth = app.lineWidth || DEFAULT_LINE_WIDTH, color } = params;

    const arrowSize = params.arrowSize !== undefined ? params.arrowSize : lineWidth * 10;

    const pts = [...points];

    let from = toThreeVector3(pts[pts.length - 2]);
    let to = toThreeVector3(pts[pts.length - 1]);

    const dir = new Vector3();
    dir.subVectors(to, from);
    dir.normalize();

    if (arrowEnd) {
      to.sub(dir.clone().multiplyScalar(0.5 * arrowSize));

      const to2 = to.clone();
      to2.sub(dir.clone().multiplyScalar(0.5 * arrowSize));
      pts[pts.length - 1] = [to2.x, to2.y, to2.z];
    }

    const obj = new LineObject(params.parent || this);

    enqueue(async () => {
      const vec3d = pts.map((pt) => new Vector3(pt[0], pt[1], pt.length <= 2 ? 0 : pt[2]));
      obj.verts = vec3d;
      const line = new ThickLine(obj.verts, params);
      obj.object3D = new Group();
      obj.object3D.add(line);
      obj.line = line;
      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    // Create arrow
    if (arrowEnd) {
      const quat = new Quaternion();
      quat.setFromUnitVectors(new Vector3(0, 1, 0), dir);
      const eular = new Euler();
      eular.setFromQuaternion(quat, 'XYZ');

      obj.arrowEnd = obj.addCone({
        scale: arrowSize,
        position: [to.x, to.y, to.z],
        rx: MathUtils.radToDeg(eular.x) + 360,
        ry: MathUtils.radToDeg(eular.y) + 360,
        rz: MathUtils.radToDeg(eular.z) + 360,
        lighting: false,
        color,
      });
    }

    return obj;
  }

  addCurve(points: [number, number, number?][], params: AddLineParameters = {}): LineObject {
    const obj = new LineObject(params.parent || this);

    const vec3d = points.map((pt) => new Vector3(pt[0], pt[1], pt.length <= 2 ? 0 : pt[2]));

    if (vec3d.length === 3) {
      const curve = new QuadraticBezierCurve3(vec3d[0], vec3d[1], vec3d[2]);
      obj.verts = curve.getPoints(64);
    } else {
      throw 'the number of points must be 3';
    }

    enqueue(async () => {
      const line = new ThickLine(obj.verts, params);
      obj.object3D = new Group();
      obj.object3D.add(line);
      obj.line = line;
      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    // Create arrow
    if (params.arrowEnd) {
      const quat = new Quaternion();
      const direction = new Vector3()
        .subVectors(obj.verts[obj.verts.length - 1], obj.verts[obj.verts.length - 2])
        .normalize();
      quat.setFromUnitVectors(new Vector3(0, 1, 0), direction);
      const eular = new Euler();
      eular.setFromQuaternion(quat, 'XYZ');

      const lastVertex = obj.verts[obj.verts.length - 1];
      const lineWidth = params.lineWidth || app.lineWidth || DEFAULT_LINE_WIDTH;
      const arrowSize = params.arrowSize || lineWidth * 10;
      obj.arrowEnd = obj.addCone({
        scale: arrowSize,
        position: [lastVertex.x, lastVertex.y, lastVertex.z],
        rx: MathUtils.radToDeg(eular.x) + 360,
        ry: MathUtils.radToDeg(eular.y) + 360,
        rz: MathUtils.radToDeg(eular.z) + 360,
        lighting: false,
        color: params.color,
      });
    }

    return obj;
  }

  addPyramid(params: AddObjectParameters = {}): SceneObject {
    const geometry = new ConeGeometry(0.5, 1.0, 4, 1);
    return this.add3DGeometry({ ...params, flatShading: true }, geometry);
  }

  addCube(params: AddObjectParameters = {}): SceneObject {
    const geometry = new BoxGeometry(1, 1, 1);
    return this.add3DGeometry(params, geometry);
  }

  addSphere(params: AddObjectParameters = {}): SceneObject {
    const geometry = new SphereGeometry(
      0.5,
      params.divisions || defaultSeg(params),
      params.divisions || defaultSeg(params)
    );
    return this.add3DGeometry(params, geometry);
  }

  addCone(params: AddConeParameters = {}): SceneObject {
    const { radius = 0.5 } = params;
    const geometry = new ConeGeometry(radius, 1.0, defaultSeg(params), defaultSeg(params));
    return this.add3DGeometry(params, geometry);
  }

  addCylinder(params: AddObjectParameters = {}): SceneObject {
    const geometry = new CylinderGeometry(0.5, 0.5, 1, defaultSeg(params));
    return this.add3DGeometry(params, geometry);
  }

  addTorus(params: AddObjectParameters = {}): SceneObject {
    const geometry = new TorusGeometry(0.375, 0.125, defaultSeg(params), defaultSeg(params));
    return this.add3DGeometry(params, geometry);
  }

  addCircleOutline(params: AddCircleOutlineParameters = {}) {
    const { lineWidth = app.lineWidth || DEFAULT_LINE_WIDTH, color } = params;

    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      if (params.lighting === undefined) params.lighting = false;
      const verts = getPolygonVertices({
        sides: 128,
        radius: params.radius || 0.5,
      });
      const v3d = verts.map((v) => new Vector3(v[0], v[1], 0));
      obj.object3D = createLine3D(v3d.concat(v3d[0]), {
        lineWidth,
        color,
      });

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addRectOutline(params: AddOutlineParameters = {}) {
    const { width = 1, height = 1, lineWidth = app.lineWidth || DEFAULT_LINE_WIDTH } = params;

    const obj = new LineObject(params.parent || this);

    enqueue(async () => {
      if (params.lighting === undefined) params.lighting = false;

      const halfWidth = width * 0.5;
      const halfHeight = height * 0.5;
      obj.verts.push(
        new Vector3(-halfWidth, -halfHeight, 0),
        new Vector3(-halfWidth, halfHeight, 0),
        new Vector3(halfWidth, halfHeight, 0),
        new Vector3(halfWidth, -halfHeight, 0),
        new Vector3(-halfWidth, -halfHeight, 0)
      );

      const line = new ThickLine(obj.verts, { ...params, lineWidth });
      obj.object3D = new Group();
      obj.object3D.add(line);
      obj.line = line;

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  RoundedRectangle(w: number, h: number, r: number, s: number) {
    // width, height, radius corner, smoothness

    // helper const's
    const wi = w / 2 - r; // inner width
    const hi = h / 2 - r; // inner height
    const w2 = w / 2; // half width
    const h2 = h / 2; // half height
    const ul = r / w; // u left
    const ur = (w - r) / w; // u right
    const vl = r / h; // v low
    const vh = (h - r) / h; // v high

    let positions = [wi, hi, 0, -wi, hi, 0, -wi, -hi, 0, wi, -hi, 0];

    let uvs = [ur, vh, ul, vh, ul, vl, ur, vl];

    let n = [3 * (s + 1) + 3, 3 * (s + 1) + 4, s + 4, s + 5, 2 * (s + 1) + 4, 2, 1, 2 * (s + 1) + 3, 3, 4 * (s + 1) + 3, 4, 0]; // prettier-ignore

    let indices = [n[0], n[1], n[2], n[0], n[2], n[3], n[4], n[5], n[6], n[4], n[6], n[7], n[8], n[9], n[10], n[8], n[10], n[11]]; // prettier-ignore

    let phi, cos, sin, xc, yc, uc, vc, idx;

    for (let i = 0; i < 4; i++) {
      xc = i < 1 || i > 2 ? wi : -wi;
      yc = i < 2 ? hi : -hi;

      uc = i < 1 || i > 2 ? ur : ul;
      vc = i < 2 ? vh : vl;

      for (let j = 0; j <= s; j++) {
        phi = (Math.PI / 2) * (i + j / s);
        cos = Math.cos(phi);
        sin = Math.sin(phi);

        positions.push(xc + r * cos, yc + r * sin, 0);

        uvs.push(uc + ul * cos, vc + vl * sin);

        if (j < s) {
          idx = (s + 1) * i + j + 4;
          indices.push(i, idx, idx + 1);
        }
      }
    }

    const geometry = new BufferGeometry();
    geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1));
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));

    return geometry;
  }

  addRect(params: AddRectParameters = {}): SceneObject {
    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      if (params.lighting === undefined) params.lighting = false;
      const material = createMaterial({ ...params, doubleSided: true });

      const { width = 1, height = 1, radius = 0 } = params;

      const geometry =
        radius > 0
          ? this.RoundedRectangle(width, height, radius, 16)
          : new PlaneGeometry(width, height);

      obj.object3D = new Group();
      obj.object3D.add(new Mesh(geometry, material));

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  setClipRect(params: AddRectParameters = {}): SceneObject {
    enqueue(async () => {
      const { x = 0, y = 0, width = 1, height = 1 } = params;

      const clippingPlanes = [
        new Plane(new Vector3(1, 0, 0), 1),
        new Plane(new Vector3(-1, 0, 0), 1),
        new Plane(new Vector3(0, 1, 0), 1),
        new Plane(new Vector3(0, -1, 0), 1),
      ];

      (this.object3D as any).onUpdate = () => {
        getAllMaterials(this.object3D).forEach((material) => {
          material.clippingPlanes = clippingPlanes;
        });

        const worldPosition = new Vector3(x, y, 0);
        this.object3D.localToWorld(worldPosition);
        const worldScale = new Vector3();
        this.object3D.getWorldScale(worldScale);

        clippingPlanes[0].constant = -worldPosition.x + 0.5 * worldScale.x * width;
        clippingPlanes[1].constant = worldPosition.x + 0.5 * worldScale.x * width;
        clippingPlanes[2].constant = -worldPosition.y + 0.5 * worldScale.y * height;
        clippingPlanes[3].constant = worldPosition.y + 0.5 * worldScale.y * height;
      };
    });
    return this;
  }

  addPolygon(vertices: [number, number][], params: AddPolygonParameters = {}): SceneObject {
    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      if (params.lighting === undefined) params.lighting = false;
      const material = createMaterial({ ...params, doubleSided: true });

      // Vertex positions
      const positions: number[] = [];
      for (const v of vertices) {
        positions.push(v[0], v[1], 0);
      }

      // Indices
      const indices: number[] = [];
      for (let i = 0; i < vertices.length - 2; i++) {
        indices.push(0, i + 1, i + 2);
      }

      const geometry = new BufferGeometry();
      geometry.setIndex(indices);
      geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();

      obj.object3D = new Group();
      obj.object3D.add(new Mesh(geometry, material));

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addPolygonOutline(vertices: [number, number, number?][], params: AddPolygonParameters = {}) {
    return this.addPolyline(vertices.concat([vertices[0]]), params);
  }

  addTriangle(params: AddPolygonParameters = {}): SceneObject {
    return this.addPolygon(getTriangleVertices(), params);
  }

  addTriangleOutline(params: AddOutlineParameters = {}) {
    const { lineWidth = app.lineWidth || DEFAULT_LINE_WIDTH, color } = params;

    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      if (params.lighting === undefined) params.lighting = false;

      const verts = getPolygonVertices();
      const v3d = verts.map((v) => new Vector3(v[0], v[1], 0));
      obj.object3D = createLine3D(v3d.concat(v3d[0]), {
        lineWidth,
        color,
      });

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addText(text: string, params: AddTextParameters = {}): TextObject {
    const obj = new TextObject(params.parent || this);
    setContentLabel(obj, text);

    enqueue(async () => {
      const material = createMaterial({ ...params, doubleSided: true });

      const textObject = new TextMeshObject({
        ...params,
        color: toThreeColor(params.color),
        material,
        font: params.font || app.font,
        fontSize: params.fontSize || app.fontSize,
      });
      await textObject.init();
      textObject.setText(text, true);

      obj.object3D = textObject;

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addText3D(text: string, params: AddText3DParameters = {}): TextObject {
    const obj = new TextObject(params.parent || this);
    setContentLabel(obj, text);

    enqueue(async () => {
      const material = createMaterial({
        ...params,
        lighting: params.lighting !== undefined ? params.lighting : true,
        doubleSided: true,
      });

      const textObject = new TextMeshObject({
        ...params,
        color: toThreeColor(params.color),
        material,
        text3D: true,
        fontSize: params.fontSize || app.fontSize,
      });
      await textObject.init();
      textObject.setText(text, true);

      obj.object3D = textObject;
      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addTextOutline(text: string, params: AddTextOutlineParameters = {}): TextObject {
    const { lineWidth = app.lineWidth || DEFAULT_LINE_WIDTH } = params;
    const obj = new TextObject(params.parent || this);
    setContentLabel(obj, text);

    enqueue(async () => {
      const material = createMaterial({ ...params, doubleSided: true });

      const textObject = new TextMeshObject({
        ...params,
        color: toThreeColor(params.color),
        stroke: true,
        strokeWidth: lineWidth,
        material,
        fontSize: params.fontSize || app.fontSize,
      });
      await textObject.init();
      textObject.setText(text, true);

      obj.object3D = textObject;
      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addTex(tex: string, params: AddTextParameters = {}): TexObject {
    const obj = new TexObject(params.parent || this);
    obj._initParams = params;
    setContentLabel(obj, tex.replace(/^\$+|\$+$/g, ''));

    enqueue(async () => {
      const texObject = await createTexObject(tex, {
        color: `#${toThreeColor(params.color).getHexString()}`,
      });
      updateTransform(texObject, params);
      obj.object3D = texObject;

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  addFrustum(params: AddFrustumParameters = {}) {
    const obj = new FrustumObject(params.parent || this);

    enqueue(async () => {
      const { fov = 45, near = 1, far = 5, aspect = 1 } = params;

      const group = new Group();
      obj.perspectiveCamera = new PerspectiveCamera(fov, aspect, near, far);
      obj.perspectiveCameraHelper = new CameraHelper(obj.perspectiveCamera);
      // group.add(obj.perspectiveCamera);
      group.add(obj.perspectiveCameraHelper);
      obj.object3D = group;

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  // #endregion

  // #region ── 动画能力（写入 mainTimeline，返回 this 便于链式调用） ─────────
  // 索引：
  //   变换     moveTo / setPos / scale / scaleX/Y/Z / rotate / rotateX/Y/Z / spinning
  //   透明度   fadeIn / fadeOut / changeOpacity
  //   颜色     changeColor / setColor
  //   出现     grow / grow2 / grow3 / rotateIn / pulse
  //   消失     shrink / hide / show
  //   遮罩     reveal / revealL/R/U/D / conceal / concealL/R/U/D / wipeIn
  //   动效     shake2D / flying
  // 所有方法都是 `enqueue(...)` + `mainTimeline.add(tl, t)` 的结构：
  // 参数里的 t 决定起点，默认 duration/ease 取 app.defaultDuration/defaultEase。
  moveTo(params: MoveObjectParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;

      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });
      tl.add(
        createTransformAnimation({
          ...params,
          object3d: this.object3D,
          duration,
          ease,
        }),
        '<'
      );
      mainTimeline.add(tl, t);
    });
    return this;
  }

  setPos(pos: [number, number, number?], params: AnimationParameters = {}) {
    enqueue(() => {
      mainTimeline.set(
        this.object3D.position,
        {
          x: pos[0],
          y: pos[1],
          z: pos[2] || 0,
        },
        params.t
      );
    });
    return this;
  }

  scale(value: number, params: AnimationParameters = {}) {
    enqueue(() => {
      const tl = createAnimationTimeline(params);
      tl.to(this.object3D.scale, { x: value, y: value, z: value }, '<');
      mainTimeline.add(tl, params.t);
    });
    return this;
  }

  /**
   * @deprecated Use `scale()` instead.
   */
  scaleTo(scale: number, params: AnimationParameters = {}) {
    return this.scale(scale, params);
  }

  /** scaleX/Y/Z 的共享实现：只差一个轴名，避免三份几乎相同的 gsap 样板。 */
  private scaleAxis(axis: 'x' | 'y' | 'z', value: number, params: AnimationParameters = {}) {
    enqueue(() => {
      const tl = createAnimationTimeline(params);
      tl.to(this.object3D.scale, { [axis]: value }, '<');
      mainTimeline.add(tl, params.t);
    });
    return this;
  }

  scaleX(sx: number, params: AnimationParameters = {}) {
    return this.scaleAxis('x', sx, params);
  }

  scaleY(sy: number, params: AnimationParameters = {}) {
    return this.scaleAxis('y', sy, params);
  }

  scaleZ(sz: number, params: AnimationParameters = {}) {
    return this.scaleAxis('z', sz, params);
  }

  /**
   * @deprecated Use `scaleX()` instead.
   */
  scaleXTo(sx: number, params: AnimationParameters = {}) {
    return this.scaleX(sx, params);
  }

  /**
   * @deprecated Use `scaleY()` instead.
   */
  scaleYTo(sy: number, params: AnimationParameters = {}) {
    return this.scaleY(sy, params);
  }

  /**
   * @deprecated Use `scaleZ()` instead.
   */
  scaleZTo(sz: number, params: AnimationParameters = {}) {
    return this.scaleZ(sz, params);
  }

  fadeIn(params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      const tl = createFadeInAnimation(this.object3D, { duration, ease });
      mainTimeline.add(tl, t);
    });
    return this;
  }

  fadeOut(params: FadeObjectParameters = {}) {
    this.changeOpacity(params.opacity === undefined ? 0 : params.opacity, {
      ...params,
    });
    return this;
  }

  changeOpacity(opacity: number, params: FadeObjectParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      const tl = createOpacityAnimation(this.object3D, { duration, ease, opacity });
      mainTimeline.add(tl, t);
    });
    return this;
  }

  changeColor(color: string | number, params: AnimationParameters = {}) {
    return this.applyColor(color, params, false);
  }

  setColor(color: string | number, params: AnimationParameters = {}) {
    return this.applyColor(color, params, true);
  }

  /** changeColor / setColor 的共享实现：jump=false 渐变，jump=true 立即跳变。 */
  private applyColor(color: string | number, params: AnimationParameters, jump: boolean) {
    enqueue(() => {
      const tl = createAnimationTimeline(params);
      const destColor = toThreeColor(color);
      for (const material of getAllMaterials(this.object3D)) {
        const target = (material as any).color;
        if (!jump && !target) continue;
        const vars = { r: destColor.r, g: destColor.g, b: destColor.b };
        if (jump) {
          tl.set(target, vars, '<');
        } else {
          tl.to(target, vars, '<');
        }
      }

      mainTimeline.add(tl, params.t);
    });
    return this;
  }

  rotate(r: [number?, number?, number?], params: AnimationParameters = {}) {
    enqueue(() => {
      const tl = createAnimationTimeline(params);

      if (r[0] !== undefined) {
        tl.to(this.object3D.rotation, { x: r[0] * DEG2RAD }, '<');
      }
      if (r[1] !== undefined) {
        tl.to(this.object3D.rotation, { y: r[1] * DEG2RAD }, '<');
      }
      if (r[2] !== undefined) {
        tl.to(this.object3D.rotation, { z: r[2] * DEG2RAD }, '<');
      }

      mainTimeline.add(tl, params.t);
    });
    return this;
  }

  rotateX(degrees: number, params: AnimationParameters = {}) {
    this.rotate([degrees, undefined, undefined], params);
    return this;
  }

  rotateY(degrees: number, params: AnimationParameters = {}) {
    this.rotate([undefined, degrees, undefined], params);
    return this;
  }

  rotateZ(degrees: number, params: AnimationParameters = {}) {
    this.rotate([undefined, undefined, degrees], params);
    return this;
  }

  /**
   * @deprecated Use `rotate()` instead.
   */
  rotateTo(rx?: number, ry?: number, rz?: number, params: AnimationParameters = {}) {
    return this.rotate([rx, ry, rz], params);
  }

  /**
   * @deprecated Use `rotateX()` instead.
   */
  rotateXTo(degrees: number, params: AnimationParameters = {}) {
    return this.rotateX(degrees, params);
  }

  /**
   * @deprecated Use `rotateY()` instead.
   */
  rotateYTo(degrees: number, params: AnimationParameters = {}) {
    return this.rotateY(degrees, params);
  }

  spinning({
    t,
    duration = 5,
    repeat,
    ease = 'none',
    x = Math.PI * 2,
    y = -Math.PI * 2,
  }: RotateParameters = {}) {
    enqueue(() => {
      const tl = gsap.timeline({
        defaults: { duration, ease, repeat },
      });

      tl.to(this.object3D.rotation, { x, y }, '<');

      mainTimeline.add(tl, t);
    });
    return this;
  }

  rotateIn(params: RotateInParameters = {}) {
    enqueue(() => {
      const { axis = 'z', rotation = 360, duration = app.defaultDuration } = params;
      const tl = createAnimationTimeline({ duration, ease: params.ease });

      if (axis === 'x') {
        tl.from(this.object3D.rotation, { x: rotation * DEG2RAD, duration }, '<');
      } else if (axis === 'y') {
        tl.from(this.object3D.rotation, { y: rotation * DEG2RAD, duration }, '<');
      } else if (axis === 'z') {
        tl.from(this.object3D.rotation, { z: rotation * DEG2RAD, duration }, '<');
      }

      tl.from(
        this.object3D.scale,
        {
          x: Number.EPSILON,
          y: Number.EPSILON,
          z: Number.EPSILON,
          duration,
        },
        '<'
      );

      mainTimeline.add(tl, params.t);
    });
    return this;
  }

  grow(params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, ease = app.defaultEase, duration = app.defaultDuration } = params;
      this.object3D.visible = false;

      const tl = gsap.timeline();
      tl.set(this.object3D, { visible: true });
      tl.from(
        this.object3D.scale,
        {
          x: 0,
          y: 0,
          z: 0,
          ease,
          duration,
        },
        '<'
      );
      mainTimeline.add(tl, t);
    });
    return this;
  }

  grow2({ duration = 0.5, t }: AnimationParameters = {}) {
    enqueue(() => {
      const tl = gsap.timeline();

      tl.fromTo(
        this.object3D,
        { visible: false },
        { visible: true, ease: 'none', duration: 0.001 }
      );

      tl.from(
        this.object3D.scale,
        {
          x: 0,
          y: 0,
          z: 0,
          duration,
          ease: 'elastic.out(1, 0.75)',
          onStart: () => {
            this.object3D.visible = true;
          },
        },
        '<'
      );

      mainTimeline.add(tl, t);
    });
    return this;
  }

  grow3({ t }: AnimationParameters = {}) {
    enqueue(() => {
      mainTimeline.from(
        this.object3D.scale,
        {
          x: 0,
          y: 0,
          z: 0,
          ease: 'elastic.out(1, 0.2)',
          duration: 1.0,
        },
        t
      );
    });
    return this;
  }

  shrink(params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, ease = app.defaultEase, duration = app.defaultDuration } = params;

      const tl = gsap.timeline();
      tl.to(
        this.object3D.scale,
        {
          x: 0,
          y: 0,
          z: 0,
          ease,
          duration,
        },
        '<'
      );
      tl.set(this.object3D, { visible: false });
      mainTimeline.add(tl, t);
    });
    return this;
  }

  pulse(params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, ease = app.defaultEase, duration = app.defaultDuration } = params;

      const tl = gsap.timeline();
      tl.to(
        this.object3D.scale,
        {
          x: this.object3D.scale.x * 1.1,
          y: this.object3D.scale.y * 1.1,
          z: this.object3D.scale.z * 1.1,
          ease: 'power2.out',
          duration: duration * 0.5,
          yoyo: true,
          repeat: 1,
        },
        '<'
      );
      mainTimeline.add(tl, t);
    });
    return this;
  }

  flying({ t, duration = 5 }: AnimationParameters = {}) {
    const WIDTH = 30;
    const HEIGHT = 15;

    enqueue(() => {
      const tl = gsap.timeline();

      this.object3D.children.forEach((x: Object3D) => {
        tl.fromTo(
          x.position,
          {
            x: app.rng() * WIDTH - WIDTH / 2,
            y: app.rng() * HEIGHT - HEIGHT / 2,
          },
          {
            x: app.rng() * WIDTH - WIDTH / 2,
            y: app.rng() * HEIGHT - HEIGHT / 2,
            duration,
            ease: 'none',
          },
          0
        );
      });

      mainTimeline.add(tl, t);
    });
    return this;
  }

  revealOrConceal({ isConceal }: { isConceal: boolean }, params: RevealParameters = {}) {
    enqueue(() => {
      const {
        direction = 'up',
        t,
        duration = app.defaultDuration,
        ease = app.defaultEase,
      } = params;
      const object3d = this.object3D;
      const clippingPlanes: Plane[] = [];

      const aabb = computeAABB(object3d);
      // Slightly expand the aabb to avoid revealing objects outside the clip region
      aabb.expandByScalar(1e-3);

      const materials = getAllMaterials(object3d);

      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });

      let dx = 0;
      let dy = 0;
      if (direction === 'right') {
        clippingPlanes.push(new Plane(new Vector3(1, 0, 0), -aabb.min.x));
        dx = -(aabb.max.x - aabb.min.x);
      } else if (direction === 'left') {
        clippingPlanes.push(new Plane(new Vector3(-1, 0, 0), aabb.max.x));
        dx = aabb.max.x - aabb.min.x;
      } else if (direction === 'up') {
        clippingPlanes.push(new Plane(new Vector3(0, 1, 0), -aabb.min.y));
        dy = -(aabb.max.y - aabb.min.y);
      } else if (direction === 'down') {
        clippingPlanes.push(new Plane(new Vector3(0, -1, 0), aabb.max.y));
        dy = aabb.max.y - aabb.min.y;
      }

      if (!isConceal) {
        materials.forEach((material) => {
          material.clippingPlanes = clippingPlanes;
        });

        tl.fromTo(
          object3d,
          {
            visible: true,
          },
          {
            visible: true,
            duration: 0.001,
          }
        );
      }

      // Attach clipping planes to each material.
      const data = { enableClippingPlanes: 1 };
      tl.to(data, {
        enableClippingPlanes: 1,
        onUpdate: () => {
          let clippingPlanes2: Plane[];
          if (isConceal) {
            const aabb = computeAABB(object3d);
            if (direction === 'right') {
              clippingPlanes2 = [new Plane(new Vector3(1, 0, 0), -aabb.min.x)];
            } else if (direction === 'left') {
              clippingPlanes2 = [new Plane(new Vector3(-1, 0, 0), aabb.max.x)];
            } else if (direction === 'up') {
              clippingPlanes2 = [new Plane(new Vector3(0, 1, 0), -aabb.min.y)];
            } else if (direction === 'down') {
              clippingPlanes2 = [new Plane(new Vector3(0, -1, 0), aabb.max.y)];
            }
          } else {
            clippingPlanes2 = clippingPlanes;
          }

          materials.forEach((material) => {
            material.clippingPlanes = data.enableClippingPlanes > 0.5 ? clippingPlanes2 : null;
          });
        },
        duration: 0.001, // reverse() not working properly with zero duration
      });

      if (isConceal) {
        tl.to(object3d.position, {
          x: `+=${dx}`,
          y: `+=${dy}`,
        });
      } else {
        tl.from(object3d.position, {
          x: `+=${dx}`,
          y: `+=${dy}`,
        });
      }

      if (!isConceal) {
        tl.to(data, {
          enableClippingPlanes: 0,
          onUpdate: () => {
            materials.forEach((material) => {
              material.clippingPlanes = data.enableClippingPlanes > 0.5 ? clippingPlanes : null;
            });
          },
          duration: 0.001,
        });
      }

      mainTimeline.add(tl, t);
    });
    return this;
  }

  reveal(params: RevealParameters = {}) {
    return this.revealOrConceal({ isConceal: false }, params);
  }

  revealL(params: RevealParameters = {}) {
    return this.reveal({ ...params, direction: 'left' });
  }

  revealR(params: RevealParameters = {}) {
    return this.reveal({ ...params, direction: 'right' });
  }

  revealU(params: RevealParameters = {}) {
    return this.reveal({ ...params, direction: 'up' });
  }

  revealD(params: RevealParameters = {}) {
    return this.reveal({ ...params, direction: 'down' });
  }

  conceal(params: RevealParameters = {}) {
    return this.revealOrConceal({ isConceal: true }, params);
  }

  concealL(params: RevealParameters = {}) {
    return this.conceal({ ...params, direction: 'left' });
  }

  concealR(params: RevealParameters = {}) {
    return this.conceal({ ...params, direction: 'right' });
  }

  concealU(params: RevealParameters = {}) {
    return this.conceal({ ...params, direction: 'up' });
  }

  concealD(params: RevealParameters = {}) {
    return this.conceal({ ...params, direction: 'down' });
  }

  wipeIn(params: WipeInParameters = {}) {
    enqueue(() => {
      const {
        direction = 'right',
        t,
        duration = app.defaultDuration,
        ease = app.defaultEase,
      } = params;
      this.object3D.visible = false;

      const boundingBox = computeAABB(this.object3D);
      const materials = getAllMaterials(this.object3D);

      const tl = gsap.timeline({
        defaults: { duration, ease },
      });

      let clipPlane: Plane;
      if (direction === 'right') {
        clipPlane = new Plane(new Vector3(-1, 0, 0));
      } else if (direction === 'left') {
        clipPlane = new Plane(new Vector3(1, 0, 0));
      } else if (direction === 'up') {
        clipPlane = new Plane(new Vector3(0, -1, 0));
      } else if (direction === 'down') {
        clipPlane = new Plane(new Vector3(0, 1, 0));
      }

      tl.set(this.object3D, {
        visible: true,
        onComplete: () => {
          for (const material of materials) {
            material.clippingPlanes = [clipPlane];
          }
        },
      });

      if (direction === 'right') {
        tl.fromTo(clipPlane, { constant: boundingBox.min.x }, { constant: boundingBox.max.x });
      } else if (direction === 'left') {
        tl.fromTo(clipPlane, { constant: boundingBox.min.x }, { constant: boundingBox.max.x });
      } else if (direction === 'up') {
        tl.fromTo(clipPlane, { constant: boundingBox.min.y }, { constant: boundingBox.max.y });
      } else if (direction === 'down') {
        tl.fromTo(clipPlane, { constant: boundingBox.min.y }, { constant: boundingBox.max.y });
      }

      tl.set(
        {},
        {
          onComplete: () => {
            for (const material of materials) {
              material.clippingPlanes = null;
            }
          },
        }
      );

      mainTimeline.add(tl, t);
    });
    return this;
  }

  shake2D({ shakes = 50, duration = 0.25, strength = 0.2, t }: Shake2DParameters = {}) {
    function R(max: number, min: number) {
      return app.rng() * (max - min) + min;
    }

    enqueue(() => {
      const object3d = this.object3D;

      const tl = gsap.timeline({ defaults: { ease: 'linear' } });
      tl.set(object3d, { x: '+=0' }); // this creates a full _gsTransform on object3d

      // store the transform values that exist before the shake so we can return to them later
      const x = object3d.position.x;
      const y = object3d.position.y;

      // shake a bunch of times
      for (let i = 0; i < shakes - 1; i++) {
        const offset = R(-strength, strength);
        tl.to(object3d.position, {
          x: x + offset,
          y: y - offset,
          duration: duration / shakes,
        });
      }
      // return to pre-shake values
      tl.to(object3d.position, {
        x: x,
        y: y,
        duration: duration / shakes,
      });

      mainTimeline.add(tl, t);
    });
    return this;
  }

  show({ duration = 0.001, t }: AnimationParameters = {}) {
    enqueue(() => {
      const tl = gsap.timeline({ defaults: { ease: 'none', duration } });
      tl.fromTo(this.object3D, { visible: false }, { visible: true });

      mainTimeline.add(tl, t);
    });
    return this;
  }

  hide({ duration = 0.001, t }: AnimationParameters = {}) {
    enqueue(() => {
      const tl = gsap.timeline({ defaults: { ease: 'none', duration } });
      tl.to(this.object3D, { visible: false });

      mainTimeline.add(tl, t);
    });
    return this;
  }

  // #endregion
}

// ============================================================================
// §3 子类
// ============================================================================
/** 分组容器：子对象共享同一个变换，支持整体 explode2D / implode2D / flyIn。 */
export class GroupObject extends SceneObject {
  explode2D({
    t,
    ease = 'expo.out',
    duration = 2,
    minRotation = -2 * Math.PI,
    maxRotation = 2 * Math.PI,
    minRadius = 0,
    maxRadius = 4,
    minScale = 1,
    maxScale = 1,
    stagger = 0,
    speed,
  }: ExplodeParameters = {}) {
    enqueue(() => {
      let tl: gsap.core.Timeline;

      tl = createExplosionAnimation(this.object3D, {
        ease,
        duration,
        minRotation,
        maxRotation,
        minRadius,
        maxRadius,
        minScale,
        maxScale,
        stagger,
      });

      mainTimeline.add(tl, t);
    });
    return this;
  }

  implode2D(params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration } = params;
      const tl = gsap.timeline({
        defaults: {
          duration,
          ease: 'expo.inOut',
        },
      });

      tl.to(
        this.object3D.children.map((x) => x.position),
        {
          x: 0,
          y: 0,
        },
        0
      );
      tl.to(
        this.object3D.children.map((x) => x.scale),
        {
          x: 0.001,
          y: 0.001,
        },
        0
      );
      tl.to(
        this.object3D.children.map((x) => x.rotation),
        {
          x: 0,
          y: 0,
          z: 0,
        },
        0
      );
      mainTimeline.add(tl, t);
    });
    return this;
  }

  flyIn(params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;
      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });

      this.object3D.children.forEach((child) => {
        tl.from(child.rotation, { x: -Math.PI / 2 }, `<${duration * 0.1}`);
        tl.from(
          child.position,
          {
            y: -child.scale.length() * 0.5,
            z: -child.scale.length() * 2,
          },
          '<'
        );
        tl.add(createFadeInAnimation(child, { duration, ease }), '<');
      });

      mainTimeline.add(tl, t);
    });
    return this;
  }
}

/** 折线对象：持有 verts/line，支持逐点动画（moveVert/moveVerts）与 drawLine。 */
export class LineObject extends SceneObject {
  verts: Vector3[] = [];
  line: Line2;
  arrowEnd: SceneObject;

  /**
   * @deprecated Use `setVert()` instead.
   */
  updateVert(i: number, position: [number, number, number?], params: AnimationParameters = {}) {
    this.setVert(i, position, params.t);
    return this;
  }

  moveVert(i: number, position: [number, number, number?], params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      if (this.object3D.type == 'Line2') {
        console.assert(this.verts.length > 0);
        const line = this.line;

        const vert = this.verts[i];
        const onUpdate = () => {
          updateLinePoints(this.verts, line.geometry);
        };

        if (duration) {
          mainTimeline.to(
            vert,
            {
              ease,
              duration,
              x: position[0],
              y: position[1],
              z: position[2] || 0,
              onUpdate,
            },
            t
          );
        } else {
          mainTimeline.set(
            vert,
            { x: position[0], y: position[1], z: position[2] || 0, onUpdate },
            t
          );
        }
      }
    });
    return this;
  }

  moveVerts(positions: [number, number, number?][], params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      if (this.line.type == 'Line2') {
        console.assert(this.verts.length > 0);
        const line = this.line;

        const verts = this.verts;

        const tl = gsap.timeline({
          defaults: {
            duration,
            ease,
          },
          onUpdate: () => {
            updateLinePoints(verts, line.geometry);
          },
        });

        for (let i = 0; i < verts.length; i++) {
          tl.to(
            verts[i],
            {
              x: positions[i][0],
              y: positions[i][1],
              z: positions[i][2] || 0,
            },
            0
          );
        }

        mainTimeline.add(tl, t);
      }
    });
    return this;
  }

  setVert(i: number, position: [number, number, number?], t?: number | string) {
    return this.moveVert(i, position, { t, duration: 0 });
  }

  setVerts(positions: [number, number, number?][], t?: number | string) {
    return this.moveVerts(positions, { t, duration: 0 });
  }

  drawLine(params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;

      const animParams = {
        progress: 0,
      };

      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });

      this.object3D.visible = false;
      tl.set(this.object3D, { visible: true });
      tl.fromTo(
        animParams,
        { progress: 0 },
        {
          progress: 1,
          onUpdate: () => {
            updateLinePoints(this.verts, this.line.geometry, animParams.progress);
            this.line.computeLineDistances();
          },
        }
      );
      mainTimeline.add(tl, t);
    });

    if (this.arrowEnd) {
      this.arrowEnd.show({
        t: '>',
      });
    }

    return this;
  }
}

/** 文本对象：字符级动画（typeText）、内容插值（changeText）与字形形变（transformText）。 */
export class TextObject extends GroupObject {
  changeText(func: (val: number) => any, params: ChangeTextParameters = {}) {
    enqueue(() => {
      const {
        from = 0,
        to = 1,
        duration = app.defaultDuration,
        ease = app.defaultEase,
        t,
      } = params;

      const data = { val: from };
      const tween = mainTimeline.to(
        data,
        {
          val: to,
          duration,
          ease,
          onUpdate: () => {
            const text = func(data.val).toString();
            (this.object3D as TextMeshObject).setText(text);
          },
        },
        t
      );
      tagAnimation(tween, { owner: this, name: '文字内容' });
    });
    return this;
  }

  typeText({
    t,
    duration,
    interval = 0.1,
    cursorBlinkSpeed = 1,
    cursorBlinkCount = 3,
  }: TypeTextParameters = {}) {
    enqueue(() => {
      const textObject = this.object3D as TextMeshObject;

      let cursor: Mesh;
      if (cursorBlinkCount) {
        const material = createMaterial({ color: 'white', doubleSided: true });
        const geometry = new PlaneGeometry(0.5 * textObject.fontSize, 1 * textObject.fontSize);
        cursor = new Mesh(geometry, material);
        cursor.visible = false;
      }

      if (duration !== undefined) {
        interval = duration / textObject.children.length;
      }

      const tl = gsap.timeline();
      if (cursor) {
        tl.set(cursor, { visible: true });
      }

      textObject.children.forEach((letter) => {
        letter.visible = false;
        tl.set(letter, { visible: true }, `<${interval}`);
        if (cursor) {
          tl.set(cursor.position, {
            x: letter.position.x + (1 + textObject.letterSpacing) * textObject.fontSize,
            y: letter.position.y,
            z: letter.position.z,
          });
        }
      });

      if (cursor) {
        const blinkDuration = (1 / cursorBlinkSpeed) * 0.5;
        for (let i = 0; i < cursorBlinkCount - 1; i++) {
          tl.set(cursor, { visible: false }, `<${blinkDuration}`);
          tl.set(cursor, { visible: true }, `<${blinkDuration}`);
        }
        tl.set(cursor, { visible: false }, `<${blinkDuration}`);
        tl.set({}, {}, `<${blinkDuration}`);

        textObject.add(cursor);
      }

      mainTimeline.add(tl, t);
    });
    return this;
  }

  transformText(to: string, params: TransformTexParameters = {}) {
    enqueue(async () => {
      const dstTexObject = this.object3D.clone(true);
      await (dstTexObject as TextMeshObject).init();
      (dstTexObject as TextMeshObject).setText(to, true);

      this.object3D.parent.add(dstTexObject);
      const srcTexObject = this.object3D;

      mainTimeline.add(
        createTextTransformAnimation([srcTexObject], [dstTexObject], params),
        params.t
      );

      this.object3D = dstTexObject;
    });

    return this;
  }

  /**
   * @deprecated Use `setText()` instead.
   */
  updateText(text: string, params: AnimationParameters = {}) {
    this.setText(text, params);
    return this;
  }

  setText(text: string, params: AnimationParameters = {}) {
    enqueue(async () => {
      const { t, duration = 0.001 } = params;
      const tween = mainTimeline.set(
        {},
        {
          onComplete: () => {
            const textMesh = this.object3D as TextMeshObject;
            textMesh.setText(text);
          },
          duration,
        },
        t
      );
      tagAnimation(tween, { owner: this, name: '设置文本' });
    });
  }
}

/** 公式对象（MathJax 排版）：支持 transformTexTo / transformTexFrom / setTex。 */
export class TexObject extends GroupObject {
  _initParams: AddTextParameters;

  transformTexTo(to: string | TexObject | TexObject[], params: TransformTexParameters = {}) {
    enqueue(async () => {
      if (typeof to === 'string') {
        const dstTexObject = await createTexObject(to, {
          color: `#${toThreeColor(this._initParams.color).getHexString()}`,
        });
        // updateTransform(dstTexObject, this._initParams);
        this.object3D.parent.add(dstTexObject);
        const srcTexObject = this.object3D;

        const { duration = 1, ease = app.defaultEase } = params;
        const tl = gsap.timeline({ defaults: { ease, duration } });
        tl.set(
          {},
          {
            onComplete: () => {
              dstTexObject.position.copy(srcTexObject.position);
              dstTexObject.scale.copy(srcTexObject.scale);
              dstTexObject.rotation.copy(srcTexObject.rotation);
            },
          },
          0
        );
        tl.add(createTextTransformAnimation([srcTexObject], [dstTexObject], params), 0);
        mainTimeline.add(tl, params.t);

        this.object3D = dstTexObject;
      } else if (to instanceof TexObject) {
        const tl = createTextTransformAnimation([this.object3D], [to.object3D], params);
        mainTimeline.add(tl, params.t);
      } else {
        const tl = createTextTransformAnimation(
          [this.object3D],
          to.map((x) => x.object3D),
          params
        );
        mainTimeline.add(tl, params.t);
      }
    });

    return this;
  }

  transformTexFrom(from: TexObject | TexObject[], params: TransformTexParameters = {}) {
    enqueue(async () => {
      if (from instanceof TexObject) {
        from = [from];
      }

      const tl = createTextTransformAnimation(
        from.map((x) => x.object3D),
        [this.object3D],
        params
      );
      mainTimeline.add(tl, params.t);
    });

    return this;
  }

  clone() {
    const superClone = super.clone();
    const copy = Object.assign(new TexObject((superClone as GroupObject).parent), superClone);
    enqueue(async () => {
      for (const attr in superClone) {
        if (superClone.hasOwnProperty(attr)) {
          (copy as any)[attr] = (superClone as any)[attr];
        }
      }
    });
    return copy;
  }

  /**
   * @deprecated Use `setTex()` instead.
   */
  updateTex(tex: string, params: AnimationParameters = {}) {
    this.setTex(tex, params.t);
    return this;
  }

  setTex(tex: string, t?: number | string) {
    enqueue(async () => {
      const newTexObject = await createTexObject(tex, {
        color: `#${toThreeColor(this._initParams.color).getHexString()}`,
      });
      newTexObject.visible = false;
      this.object3D.add(newTexObject);

      const tl = gsap.timeline();
      tl.set(this.object3D.children, { visible: false }, '<');
      tl.set(newTexObject, { visible: true }, '<');
      mainTimeline.add(tl, t);
    });
  }
}

/** 点集 / 外部模型对象：持有 geometry，支持 getVerts 与 moveVerts 顶点动画。 */
export class GeometryObject extends SceneObject {
  private points: [number, number, number][];
  geometry: BufferGeometry;

  private init() {
    console.assert(!!this.geometry);
    if (!this.points) {
      this.points = [];
      const positions = this.geometry.getAttribute('position').array as unknown as number[];
      for (let i = 0; i < positions.length; i += 3) {
        this.points.push([positions[i], positions[i + 1], positions[i + 2]]);
      }
    }
  }

  getVerts(callback: (points: [number, number, number][]) => void) {
    enqueue(() => {
      this.init();
      callback(this.points);
    });
    return this;
  }

  moveVerts(positions: [number, number, number][], params: AnimationParameters = {}) {
    enqueue(() => {
      this.init();
      const srcPoints = this.points;
      console.assert(srcPoints.length === positions.length);

      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      const data = { progress: 0 };
      mainTimeline.to(
        data,
        {
          progress: 1,
          ease,
          duration,
          onUpdate: () => {
            const vertices: number[] = [];
            for (let i = 0; i < srcPoints.length; i++) {
              vertices.push(
                srcPoints[i][0] + (positions[i][0] - srcPoints[i][0]) * data.progress,
                srcPoints[i][1] + (positions[i][1] - srcPoints[i][1]) * data.progress,
                srcPoints[i][2] + (positions[i][2] - srcPoints[i][2]) * data.progress
              );
            }
            this.geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
          },
        },
        t
      );

      this.points = positions;
    });
    return this;
  }
}

/** 三维坐标轴：由 axisX/axisY/axisZ 三个分组组成，可逐轴淡入（animateCreation）。 */
export class Axes3DObject extends SceneObject {
  axisX: SceneObject;
  axisY: SceneObject;
  axisZ: SceneObject;

  animateCreation(params: AnimationParameters = {}) {
    const { t, ease = app.defaultEase } = params;
    this.axisX.fadeIn({ t, duration: 1.5, ease });
    this.axisY.fadeIn({ t: `<0.25`, duration: 1.5, ease });
    this.axisZ.fadeIn({ t: `<0.25`, duration: 1.5, ease });
  }
}

/** 相机视锥体示意：持有 PerspectiveCamera + CameraHelper，支持 changeFov。 */
export class FrustumObject extends SceneObject {
  perspectiveCamera: PerspectiveCamera;
  perspectiveCameraHelper: CameraHelper;

  changeFov(fov: number, params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      mainTimeline.to(
        this.perspectiveCamera,
        {
          fov,
          onUpdate: () => {
            this.perspectiveCamera.updateProjectionMatrix();
            this.perspectiveCameraHelper.update();
          },
          duration,
          ease,
        },
        t
      );
    });
  }
}

// ============================================================================
// §3.5 字形网格 TextMeshObject（文本排版核心）
// ============================================================================

const fontLoader = new FontLoader();

const fontMap: Record<string, Font> = {};

async function preloadFont(fontName: string): Promise<Font> {
  if (!(fontName in fontMap)) {
    let font: Font;
    if (fontName == 'zh') {
      font = await fontLoader.loadAsync('fonts/Source-Han-Sans-SC-Regular.subset.json');
    } else if (fontName == 'SourceHanSansSCBold') {
      font = await fontLoader.loadAsync('fonts/Source-Han-Sans-SC-Bold.subset.json');
    } else if (fontName == 'SourceHanSansSCHeavy') {
      font = await fontLoader.loadAsync('fonts/Source-Han-Sans-SC-Heavy.subset.json');
    } else if (fontName == 'FusionPixelFont12px') {
      font = await fontLoader.loadAsync('fonts/Fusion-Pixel-Font-12px-zh-hans-Regular.subset.json');
    } else if (fontName == 'PangMenZhengDaoBiaoTiTi') {
      font = await fontLoader.loadAsync('fonts/PangMenZhengDaoBiaoTiTi-Regular.subset.json');
    } else if (fontName == 'FiraCode') {
      font = await fontLoader.loadAsync('fonts/Fira-Code-Regular.json');
    } else if (fontName == 'en') {
      font = await fontLoader.loadAsync('fonts/Roboto-Regular.json');
    } else if (fontName == 'condensed') {
      font = await fontLoader.loadAsync('fonts/Roboto-Condensed-Regular.json');
    } else if (fontName == 'math') {
      font = await fontLoader.loadAsync('fonts/Computer-Modern-Regular.json');
    } else if (fontName == 'code') {
      font = await fontLoader.loadAsync('fonts/Consolas-Regular.json');
    } else if (fontName == 'gdh') {
      font = await fontLoader.loadAsync('fonts/zcool-gdh-Regular.subset.json');
    } else if (fontName == 'arcade') {
      font = await fontLoader.loadAsync('fonts/Public-Pixel-Regular.json');
    } else {
      throw `Invalid font name: ${fontName}`;
    }

    fontMap[fontName] = font;
  }
  return fontMap[fontName];
}

interface TextMeshObjectParams {
  fontSize?: number;
  letterSpacing?: number;
  color?: Color;
  font?: string;
  centerTextVertically?: boolean;
  material?: Material;
  text3D?: boolean;
  stroke?: boolean;
  strokeWidth?: number;
}

export class TextMeshObject extends Group {
  centerTextVertically: boolean;
  color: Color;
  font: string;
  fonts: Font[];
  fontSize: number;
  letterSpacing: number;
  material: Material;
  shouldUpdate = true;
  stroke: boolean;
  strokeWidth: number;
  text: string;
  text3D: boolean;

  constructor({
    centerTextVertically = false,
    color = new Color(0xffffff),
    font = 'en,zh',
    fontSize = 1.0,
    letterSpacing = 0,
    stroke = false,
    strokeWidth = 0.02,
    text3D = false,
    material,
  }: TextMeshObjectParams = {}) {
    super();

    this.centerTextVertically = centerTextVertically;
    this.color = color;
    this.font = font;
    this.fontSize = fontSize;
    this.letterSpacing = letterSpacing;
    this.stroke = stroke;
    this.strokeWidth = strokeWidth;
    this.text3D = text3D;

    if (material) {
      this.material = material.clone();
    } else {
      this.material = new MeshBasicMaterial({
        color,
        side: DoubleSide,
      });
    }
  }

  async init() {
    this.fonts = await Promise.all(this.font.split(',').map((fontName) => preloadFont(fontName)));
  }

  setText(text: string, forceUpdate = false) {
    this.text = text;
    this.shouldUpdate = true;
    if (forceUpdate) {
      this.updateText();
    }
  }

  updateText() {
    if (this.shouldUpdate) {
      // TODO: optimize: text update is slow.
      this.children.length = 0;

      let totalWidth = 0;
      const letterPosX: number[] = [];
      let minY = Number.MAX_VALUE;
      let maxY = Number.MIN_VALUE;
      const geometries: BufferGeometry[] = [];
      for (const [i, char] of [...this.text].entries()) {
        if (char === ' ') {
          totalWidth += this.fontSize * 0.5;
        } else {
          let font: Font;
          let glyph: any;
          for (let j = 0; j < this.fonts.length; j++) {
            font = this.fonts[j];
            glyph = (font.data as any).glyphs[char];
            if (glyph) {
              break;
            } else if (j == this.fonts.length - 1) {
              glyph = (font.data as any).glyphs['?'];
            }
          }

          const fontData = font.data as any;
          const resolution = fontData.resolution;
          const ha = (glyph.ha / resolution) * this.fontSize;

          const shapes = font.generateShapes(char, this.fontSize);

          let geometry;
          if (this.text3D) {
            const extrudeSettings = {
              depth: this.fontSize * 0.2,
              bevelEnabled: false,
            };
            geometry = new ExtrudeGeometry(shapes, extrudeSettings);
          } else if (this.stroke) {
            const style = SVGLoader.getStrokeStyle(
              this.strokeWidth,
              this.color.getStyle() // color in CSS context style
            );
            // Add shape.holes to shapes
            const holeShapes = [];
            for (let i = 0; i < shapes.length; i++) {
              const shape = shapes[i];
              if (shape.holes && shape.holes.length > 0) {
                for (let j = 0; j < shape.holes.length; j++) {
                  const hole = shape.holes[j];
                  holeShapes.push(hole);
                }
              }
            }
            shapes.push.apply(shapes, holeShapes);

            const geoms: BufferGeometry[] = [];
            for (const shape of shapes) {
              const points = shape.getPoints();
              const geom = SVGLoader.pointsToStroke(
                points.map((v: Vector2) => new Vector2(v.x, v.y)),
                style
              );
              geoms.push(geom);
            }
            geometry = geoms.length > 1 ? mergeGeometries(geoms) : geoms[0];
          } else {
            geometry = new ShapeGeometry(shapes);
          }

          geometry.computeBoundingBox();

          geometries.push(geometry);

          // Always create a separate material for each letter
          const mesh = new Mesh(geometry, this.material.clone());
          mesh.name = char;

          const letterWidth = ha;
          const xMid = 0.5 * letterWidth;
          geometry.translate(
            -0.5 * (geometry.boundingBox.min.x + geometry.boundingBox.max.x),
            -0.5 * this.fontSize,
            0
          );

          letterPosX.push(totalWidth + xMid);
          totalWidth +=
            letterWidth + (i < this.text.length - 1 ? this.letterSpacing * this.fontSize : 0);
          minY = Math.min(minY, geometry.boundingBox.min.y);
          maxY = Math.max(maxY, geometry.boundingBox.max.y);

          this.add(mesh);
        }
      }

      // Center text geometry vertically
      const deltaY = (maxY + minY) * 0.5;
      if (this.centerTextVertically) {
        for (const geometry of geometries) {
          geometry.translate(0, -deltaY, 0);
        }
      }

      this.children.forEach((letter, i) => {
        letter.position.set(-0.5 * totalWidth + letterPosX[i], 0, 0);
      });

      this.shouldUpdate = false;
    }
  }
}

// ============================================================================
// §4 资源构造辅助：SVG / MathJax 公式 / 视频元素
// ============================================================================

interface SVGParameters {
  color?: string | number;
  ccw?: boolean;
  opacity?: number;
}

function createSVGObject(svgResult: SVGResult, params: SVGParameters = {}) {
  const paths = svgResult.paths;
  const group = new Group();

  for (const path of paths) {
    const material = new MeshBasicMaterial({
      color: params.color !== undefined ? toThreeColor(params.color) : path.color,
      side: DoubleSide,
      opacity: params.opacity || 1.0,
      transparent: params.opacity !== undefined && params.opacity < 1,
    });

    const shapes = path.toShapes();
    const geometry = new ShapeGeometry(shapes);
    const mesh = new Mesh(geometry, material);

    const name = (path.userData?.node as SVGElement)?.id ?? '';
    mesh.name = name;

    {
      // HACK: turn off the blending for matrix brackets, as this will cause
      // artifacts during fade in animation.
      if (name.includes('TEX-S4-23A2') || name.includes('TEX-S4-23A5')) {
        material.blending = CustomBlending;
        material.blendEquation = AddEquation;
        material.blendSrc = SrcAlphaFactor;
        material.blendDst = DstColorFactor;
      }
    }

    group.add(mesh);
  }

  // Get bounding box of the whole object
  const aabb = computeAABB(group);

  const aabbCenter = new Vector3();
  aabb.getCenter(aabbCenter);

  const aabbSize = new Vector3();
  aabb.getSize(aabbSize);

  const geometryScale = 1 / 600;

  for (const object3d of group.children) {
    const mesh = object3d as Mesh;

    // Scale and translate geometry
    mesh.geometry.translate(-aabbCenter.x, -aabbCenter.y, -aabbCenter.z);
    mesh.geometry.scale(geometryScale, -geometryScale, geometryScale);

    // Set center of the subMesh to (0, 0)
    const center = new Vector3();
    mesh.geometry.boundingBox.getCenter(center);
    const size = mesh.geometry.boundingBox.getSize(new Vector3());

    // Center geometry and normalize its size
    mesh.geometry.translate(-center.x, -center.y, -center.z);
    mesh.geometry.scale(1 / size.x, 1 / size.y, 1);
    mesh.position.add(center);
    mesh.scale.set(size.x, size.y, 1);
  }

  return group;
}

export async function loadSVG(url: string, params: SVGParameters = {}): Promise<Object3D> {
  return new Promise((resolve, reject) => {
    const loader = new SVGLoader();
    loader.load(
      url,
      function (results) {
        resolve(createSVGObject(results, params));
      },
      function (xhr) {
        // console.log((xhr.loaded / xhr.total * 100) + '% loaded');
      },
      function (error) {
        console.log('An error happened');
        reject(error);
      }
    );
  });
}

export function parseSVG(text: string, params: SVGParameters = {}): Object3D {
  const loader = new SVGLoader();
  const svgResult = loader.parse(text);
  return createSVGObject(svgResult, params);
}

export async function tex2svg(tex: string, { color = 'white' } = {}): Promise<SVGElement> {
  return new Promise((resolve, _) => {
    const input = `\\color{${color}}{${tex}}`;
    MathJax.texReset();
    MathJax.tex2svgPromise(input)
      .then(function (node: any) {
        const svg = node.getElementsByTagName('svg')[0];
        MathJax.startup.document.clear();
        MathJax.startup.document.updateDocument();
        resolve(svg);
      })
      .catch(function (_: any) {})
      .then(function () {});
  });
}

function replaceColorMacro(tex: string): string {
  for (const color of ['white', 'red', 'green', 'blue', 'yellow', 'cyan', 'magenta']) {
    tex = tex.replace(new RegExp(`\\\\${color}`, 'g'), `\\textcolor{${color}}`);
  }
  return tex;
}

export async function createTexObject(
  tex: string,
  { color = 'white' } = {}
): Promise<Object3D> {
  tex = replaceColorMacro(tex);

  const svg = await tex2svg(tex, { color });

  // SVGLoader will throw exception if path element has empty d attribute
  const removePathElementsWithEmptyData = (node: Element) => {
    const nodes = node.children;

    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].nodeName === 'path') {
        if (nodes[i].getAttribute('d') === '') {
          nodes[i].remove();
        }
      } else {
        removePathElementsWithEmptyData(nodes[i]);
      }
    }
  };
  removePathElementsWithEmptyData(svg);

  // SVGLoader is not able to handle sub svg element which references defs in parent svg element.
  const expandSubSVGElements = (node: Element) => {
    const nodes = node.children;
    for (const child of nodes) {
      if (child.nodeName === 'svg' && child.parentNode !== null) {
        const translate = `translate(${child.getAttribute('x') || '0'}, ${
          child.getAttribute('y') || '0'
        })`;

        for (const childNode of child.children) {
          let transform = childNode.getAttribute('transform');
          transform = transform ? `${translate} ${transform}` : translate;
          childNode.setAttribute('transform', transform);
          child.parentNode.appendChild(childNode);
        }

        child.remove();
      }
      expandSubSVGElements(child);
    }
  };
  expandSubSVGElements(svg);

  const texObject = parseSVG(svg.outerHTML);
  texObject.traverse((x) => {
    if (x.name) {
      // Remove prefix of MathJax "MJX-*-""
      x.name = x.name.replace(/MJX-\d+-/g, '');
    }
  });

  return texObject;
}

export async function createTexSprite(
  tex: string,
  { color = 'white' } = {}
): Promise<Object3D> {
  const canvas = await tex2canvas(tex, {
    color: '#' + toThreeColor(color as string).getHexString(),
  });
  const texture = new CanvasTexture(canvas);
  const material = new MeshBasicMaterial({
    map: texture,
    side: DoubleSide,
    transparent: true,
  });
  const geometry = new PlaneGeometry(1, 1, 1, 1);
  const mesh = new Mesh(geometry, material);
  mesh.scale.x = texture.image.width / 120;
  mesh.scale.y = texture.image.height / 120;

  const parent = new Group();
  parent.add(mesh);
  return parent;
}

export async function tex2canvas(
  tex: string,
  { color = 'white' } = {}
): Promise<HTMLCanvasElement> {
  return new Promise((resolve, _) => {
    const input = `\\color{${color}}{${tex}}`;
    MathJax.texReset();
    MathJax.tex2svgPromise(input)
      .then(function (node: any) {
        const svg = node.getElementsByTagName('svg')[0];

        // Convert to canvas object.
        svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const image = new Image();
        image.src =
          'data:image/svg+xml;base64,' + window.btoa(unescape(encodeURIComponent(svg.outerHTML)));
        image.onload = function () {
          const canvas = document.createElement('canvas');

          canvas.width = image.width * 10;
          canvas.height = image.height * 10;
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas);
        };

        MathJax.startup.document.clear();
        MathJax.startup.document.updateDocument();
      })
      .catch(function (_: any) {})
      .then(function () {});
  });
}

export function createVideoElement(file: string): Promise<HTMLVideoElement> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.autoplay = true;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.src = file;
    video.crossOrigin = 'anonymous';
    video.style.display = 'none';
    document.body.prepend(video);
    video.addEventListener('canplay', () => {
      video.play();
      resolve(video);
    });
  });
}
