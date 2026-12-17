import { app } from '../state';
import type { AnimationParameters } from '../types';
import { SceneObject } from './SceneObject';
import { creators } from './registry';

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

creators.Axes3DObject = Axes3DObject;
