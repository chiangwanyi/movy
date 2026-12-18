import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  EllipseCurve,
  Euler,
  Float32BufferAttribute,
  FrontSide,
  Group,
  MathUtils,
  Mesh,
  CameraHelper,
  MeshBasicMaterial,
  PerspectiveCamera,
  NearestFilter,
  Object3D,
  Plane,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Quaternion,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  VideoTexture,
} from 'three';
import TextMeshObject from '../../objects/TextMeshObject';
import { toThreeColor } from '../../utils/color';
import { computeAABB } from '../../utils/math';
import { createTexObject } from '../../utils/tex';
import { loadSVG } from '../../utils/svg';
import { createVideoElement } from '../../utils/video';
import {
  addDefaultLights,
  addObjectToScene,
  createArrowLine,
  createLine3D,
  createMaterial,
  createPoints,
  getAllMaterials,
  defaultSeg,
  getPolygonVertices,
  getTriangleVertices,
  Line_,
  loadGLTF,
  loadObj,
  loadTexture,
  MyGrid,
  toThreeVector3,
  updateTransform,
} from '../helpers';
import { app, defaultAxesLabelScale, DEFAULT_LINE_WIDTH, DEG2RAD, enqueue, renderer } from '../state';
import type {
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
} from '../types';
import type { Axes3DObject } from './Axes3DObject';
import type { FrustumObject } from './FrustumObject';
import type { GeometryObject } from './GeometryObject';
import type { GroupObject } from './GroupObject';
import type { LineObject } from './LineObject';
import { creators } from './registry';
import { SceneObject } from './SceneObject';
import type { TexObject } from './TexObject';
import type { TextObject } from './TextObject';

// 时间轴轨道名：文本用内容摘要，图片/视频用文件名，其余保留“类型 + 序号”。
function setContentLabel(obj: SceneObject, content: string) {
  const text = String(content == null ? '' : content).replace(/\s+/g, ' ').trim();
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

export const sceneObjectShapes = {
  addGroup(this: SceneObject, params: AddGroupParameters = {}) {
    return new creators.GroupObject(params.parent || this, params);
  },

  add3DModel(this: SceneObject, url: string, params: AddObjectParameters = {}): GeometryObject {
    const obj = new creators.GeometryObject(params.parent || this);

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
  },

  addCircle(this: SceneObject, params: AddCircleParameters = {}): SceneObject {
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
  },

  addArrow(this: SceneObject, 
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
  },

  addArrow3D(this: SceneObject, 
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
  },

  addDoubleArrow(this: SceneObject, 
    p1: [number, number, number?],
    p2: [number, number, number?],
    params: AddLineParameters = {}
  ): SceneObject {
    return this.addArrow(p1, p2, {
      ...params,
      arrowStart: true,
      arrowEnd: true,
    });
  },

  addAxes2D(this: SceneObject, params: AddAxes2DParameters = {}): SceneObject {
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
  },

  addAxes3D(this: SceneObject, params: AddAxes3DParameters = {}): Axes3DObject {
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

    const axes3DObject = new creators.Axes3DObject(params.parent || this, params);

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
  },

  addArc(this: SceneObject, 
    startAngle: number,
    endAngle: number,
    radius = 1,
    params: AddLineParameters = {}
  ): LineObject {
    const obj = new creators.LineObject(params.parent || this);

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
      const line = new Line_(obj.verts, params);

      obj.object3D = new Group();
      obj.object3D.add(line);
      obj.line = line;

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  },

  addGrid(this: SceneObject, params: AddGridParameters = {}): SceneObject {
    const { size = params.gridSize || 10, color = '#606060' } = params;

    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      obj.object3D = new MyGrid(params.sizeX || size, params.sizeY || size, toThreeColor(color));
      obj.object3D.rotation.x = Math.PI / 2;

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  },

  addImage(this: SceneObject, file: string, params: AddImageParameters = {}): SceneObject {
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
        const geometry = new PlaneGeometry(
          aspect > 1 ? aspect : 1,
          aspect > 1 ? 1 : 1 / aspect
        );
        const mesh = new Mesh(geometry, material);
        obj.object3D = mesh;
      }

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  },

  addVideo(this: SceneObject, file: string, params: AddObjectParameters = {}): SceneObject {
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
      const geometry = new PlaneGeometry(
        aspect > 1 ? aspect : 1,
        aspect > 1 ? 1 : 1 / aspect
      );
      const mesh = new Mesh(geometry, material);
      obj.object3D = mesh;

      updateTransform(obj.object3D, params);
      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  },

  addLine(this: SceneObject, 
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
  },

  addPoint(this: SceneObject, params: AddObjectParameters = {}): GeometryObject {
    return this.addPoints([[0, 0, 0]], params);
  },

  addPoints(this: SceneObject, 
    positions: [number, number, number][],
    params: AddObjectParameters = {}
  ): GeometryObject {
    const obj = new creators.GeometryObject(params.parent || this);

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
  },

  addPolyline(this: SceneObject, points: [number, number, number?][], params: AddLineParameters = {}): LineObject {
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

    const obj = new creators.LineObject(params.parent || this);

    enqueue(async () => {
      const vec3d = pts.map((pt) => new Vector3(pt[0], pt[1], pt.length <= 2 ? 0 : pt[2]));
      obj.verts = vec3d;
      const line = new Line_(obj.verts, params);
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
  },

  addCurve(this: SceneObject, points: [number, number, number?][], params: AddLineParameters = {}): LineObject {
    const obj = new creators.LineObject(params.parent || this);

    const vec3d = points.map((pt) => new Vector3(pt[0], pt[1], pt.length <= 2 ? 0 : pt[2]));

    if (vec3d.length === 3) {
      const curve = new QuadraticBezierCurve3(vec3d[0], vec3d[1], vec3d[2]);
      obj.verts = curve.getPoints(64);
    } else {
      throw 'the number of points must be 3';
    }

    enqueue(async () => {
      const line = new Line_(obj.verts, params);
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
  },

  addPyramid(this: SceneObject, params: AddObjectParameters = {}): SceneObject {
    const geometry = new ConeGeometry(0.5, 1.0, 4, 1);
    return this.add3DGeometry({ ...params, flatShading: true }, geometry);
  },

  addCube(this: SceneObject, params: AddObjectParameters = {}): SceneObject {
    const geometry = new BoxGeometry(1, 1, 1);
    return this.add3DGeometry(params, geometry);
  },

  addSphere(this: SceneObject, params: AddObjectParameters = {}): SceneObject {
    const geometry = new SphereGeometry(
      0.5,
      params.divisions || defaultSeg(params),
      params.divisions || defaultSeg(params)
    );
    return this.add3DGeometry(params, geometry);
  },

  addCone(this: SceneObject, params: AddConeParameters = {}): SceneObject {
    const { radius = 0.5 } = params;
    const geometry = new ConeGeometry(radius, 1.0, defaultSeg(params), defaultSeg(params));
    return this.add3DGeometry(params, geometry);
  },

  addCylinder(this: SceneObject, params: AddObjectParameters = {}): SceneObject {
    const geometry = new CylinderGeometry(0.5, 0.5, 1, defaultSeg(params));
    return this.add3DGeometry(params, geometry);
  },

  addTorus(this: SceneObject, params: AddObjectParameters = {}): SceneObject {
    const geometry = new TorusGeometry(0.375, 0.125, defaultSeg(params), defaultSeg(params));
    return this.add3DGeometry(params, geometry);
  },

  addCircleOutline(this: SceneObject, params: AddCircleOutlineParameters = {}) {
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
  },

  addRectOutline(this: SceneObject, params: AddOutlineParameters = {}) {
    const { width = 1, height = 1, lineWidth = app.lineWidth || DEFAULT_LINE_WIDTH } = params;

    const obj = new creators.LineObject(params.parent || this);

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

      const line = new Line_(obj.verts, { ...params, lineWidth });
      obj.object3D = new Group();
      obj.object3D.add(line);
      obj.line = line;

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  },

  RoundedRectangle(this: SceneObject, w: number, h: number, r: number, s: number) {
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
  },

  addRect(this: SceneObject, params: AddRectParameters = {}): SceneObject {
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
  },

  setClipRect(this: SceneObject, params: AddRectParameters = {}): SceneObject {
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
  },

  addPolygon(this: SceneObject, vertices: [number, number][], params: AddPolygonParameters = {}): SceneObject {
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
  },

  addPolygonOutline(this: SceneObject, vertices: [number, number, number?][], params: AddPolygonParameters = {}) {
    return this.addPolyline(vertices.concat([vertices[0]]), params);
  },

  addTriangle(this: SceneObject, params: AddPolygonParameters = {}): SceneObject {
    return this.addPolygon(getTriangleVertices(), params);
  },

  addTriangleOutline(this: SceneObject, params: AddOutlineParameters = {}) {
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
  },

  addText(this: SceneObject, text: string, params: AddTextParameters = {}): TextObject {
    const obj = new creators.TextObject(params.parent || this);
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
  },

  addText3D(this: SceneObject, text: string, params: AddText3DParameters = {}): TextObject {
    const obj = new creators.TextObject(params.parent || this);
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
  },

  addTextOutline(this: SceneObject, text: string, params: AddTextOutlineParameters = {}): TextObject {
    const { lineWidth = app.lineWidth || DEFAULT_LINE_WIDTH } = params;
    const obj = new creators.TextObject(params.parent || this);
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
  },

  addTex(this: SceneObject, tex: string, params: AddTextParameters = {}): TexObject {
    const obj = new creators.TexObject(params.parent || this);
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
  },

  addFrustum(this: SceneObject, params: AddFrustumParameters = {}) {
    const obj = new creators.FrustumObject(params.parent || this);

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
  },
};

export type SceneObjectShapes = Omit<typeof sceneObjectShapes, 'addLine'> & {
  addLine(points: [number, number, number?][], params: AddLineParameters): LineObject;

  /**
   * @deprecated
   */
  addLine(
    p1: [number, number, number?],
    p2: [number, number, number?],
    params: AddLineParameters
  ): LineObject;
};
