import * as Diff from 'diff';
import gsap from 'gsap';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three';
import type { Object3DEventMap } from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader';
import { toThreeColor } from '../utils/color';
import { GlitchPass } from '../utils/GlitchPass';
import { computeAABB } from '../utils/math';
import {
  app,
  debug,
  DEFAULT_LINE_WIDTH,
  DEFAULT_POINT_SIZE,
  DEG2RAD,
  enqueue,
  LEGACY_LIGHT_MULTIPLIER,
  mainTimeline,
  renderer,
  renderTargetHeight,
  renderTargetWidth,
} from './state';
import type {
  AddObjectParameters,
  AnimationParameters,
  BasicMaterial,
  Transform,
  TransformTexParameters,
} from './types';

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

export function createFadeInAnimation(object3d: Object3D, { duration, ease }: AnimationParameters = {}) {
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
    const hemiLight = new HemisphereLight(
      0xffffff,
      0x3f3f3f,
      0.2 * LEGACY_LIGHT_MULTIPLIER
    );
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

interface CreateArrowLineParameters extends BasicMaterial {
  arrowEnd?: boolean;
  arrowStart?: boolean;
  threeDimensional?: boolean;
}

export function createArrowLine(from: Vector3, to: Vector3, params: CreateArrowLineParameters = {}) {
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

export function convertScreenToWorld(object3d: Object3D, v: number) {
  const worldScale = new Vector3();
  object3d.getWorldScale(worldScale);
  return ((v * worldScale.length()) / 10) * 0.5 * renderTargetHeight;
}

export class Line_ extends Line2 {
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

interface RotateInParameters extends AnimationParameters {
  axis?: 'x' | 'y' | 'z';
  rotation?: number;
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

export function addObjectToScene(object3D: Object3D, parentObject3D: Object3D) {
  console.assert(!!object3D);
  console.assert(!!parentObject3D);

  parentObject3D.add(object3D);

  if (debug) {
    addTransformControl(object3D);
  }
}

export class MyGrid extends LineSegments {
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

export function defaultSeg({ wireframe }: AddObjectParameters) {
  return wireframe ? 16 : 64;
}

export function toThreeVector3(v?: { x?: number; y?: number; z?: number } | [number, number, number?]) {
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

export function fixRotation(rotation: number) {
  // XXX: when rx is greater than 10, use it as a degrees instead of radians.
  return Math.abs(rotation) >= 10 ? rotation * DEG2RAD : rotation;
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
