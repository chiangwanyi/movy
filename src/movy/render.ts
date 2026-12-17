import gsap from 'gsap';
import {
  Camera,
  Color,
  Group,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
import { GammaCorrectionShader } from 'three/examples/jsm/shaders/GammaCorrectionShader.js';
import seedrandom from 'seedrandom';
import TextMeshObject from '../objects/TextMeshObject';
import { GroupObject } from './objects';
import {
  app,
  DEFAULT_LINE_WIDTH,
  getTimeline,
  globalTimeline,
  mainTimeline,
  renderer,
  renderTargetHeight,
  renderTargetWidth,
  runtime,
  setApp,
  setPromise,
  setRenderer,
  viewportHeight,
  type MovyApp,
} from './state';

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

  renderScene();
}

export const startAnimation = () => {
  // Always Add 0.5s to the end of animation to avoid zero-length video.
  if (mainTimeline.duration() < Number.EPSILON) {
    mainTimeline.set({}, {}, '+=0.5');
  }

  globalTimeline.play(0, false);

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
    },
    '*'
  );
};

export function usePerspectiveCamera() {
  app.mainCamera = createPerspectiveCamera();
}

export function useOrthographicCamera() {
  app.mainCamera = createOrthographicCamera();
}
