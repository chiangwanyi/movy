import gsap from 'gsap';
import seedrandom from 'seedrandom';
import {
  BufferGeometry,
  Float32BufferAttribute,
  FogExp2,
  PerspectiveCamera,
  Vector2,
  Vector3,
} from 'three';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
import { toThreeColor } from '../utils/color';
import {
  Axes3DObject,
  FrustumObject,
  GeometryObject,
  GroupObject,
  LineObject,
  SceneObject,
  TexObject,
  TextObject,
} from './objects';
import {
  app,
  DEFAULT_LINE_WIDTH,
  DEG2RAD,
  enqueue,
  framerate,
  mainTimeline,
  motionBlurSamples,
  renderer,
  renderTargetHeight,
  renderTargetWidth,
  runtime,
  setFramerate,
  setMotionBlurSamples,
  setResolutionSize,
  viewportHeight,
} from './state';
import {
  addDefaultLights,
  createOpacityAnimation,
  createTransformAnimation,
  toThreeVector3,
} from './helpers';
import { createOrthographicCamera, createPerspectiveCamera } from './render';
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
  AnimationParameters,
  DollyZoomParameters,
  FadeObjectParameters,
  MoveCameraParameters,
  MoveObjectParameters,
  Shake2DParameters,
} from './types';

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

export function generateRandomString(length: number) {
  let result = '';
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
}

export function randomInt(min: number, max: number) {
  return Math.floor(random() * (max - min + 1)) + min;
}

export function setActiveLayer(layer: 'ui' | 'main') {
  app.activeLayer = layer;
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

export function setSeed(val: any) {
  app.rng = seedrandom(val);
}

export function random(min = 0, max = 1) {
  return min + app.rng() * (max - min);
}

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

export function pause(duration: number | string) {
  enqueue(() => {
    mainTimeline.set({}, {}, typeof duration === 'number' ? `+=${duration.toString()}` : duration);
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

export function moveTo(params: MoveObjectParameters = {}) {
  return getRoot().moveTo(params);
}

export function shake2D(params: Shake2DParameters = {}) {
  return getRoot().shake2D(params);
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

export function addFrustum(params: AddFrustumParameters = {}): FrustumObject {
  return getRoot().addFrustum(params);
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
