import { CameraHelper, PerspectiveCamera } from 'three';
import { app, enqueue, mainTimeline } from '../state';
import type { AnimationParameters } from '../types';
import { SceneObject } from './SceneObject';
import { creators } from './registry';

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

creators.FrustumObject = FrustumObject;
