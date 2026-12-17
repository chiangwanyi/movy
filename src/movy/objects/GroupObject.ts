import gsap from 'gsap';
import { createExplosionAnimation, createFadeInAnimation } from '../helpers';
import { app, enqueue, mainTimeline } from '../state';
import type { AnimationParameters, ExplodeParameters } from '../types';
import { SceneObject } from './SceneObject';
import { creators } from './registry';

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

creators.GroupObject = GroupObject;
