import gsap from 'gsap';
import { Plane, Vector3 } from 'three';
import type { Object3D } from 'three';
import { toThreeColor } from '../../utils/color';
import { computeAABB } from '../../utils/math';
import { createFadeInAnimation, createOpacityAnimation, createTransformAnimation, getAllMaterials } from '../helpers';
import { app, DEG2RAD, enqueue, mainTimeline } from '../state';
import type {
  AnimationParameters,
  FadeObjectParameters,
  MoveObjectParameters,
  RevealParameters,
  RotateInParameters,
  RotateParameters,
  Shake2DParameters,
  WipeInParameters,
} from '../types';
import type { SceneObject } from './SceneObject';

export const sceneObjectAnimations = {
  moveTo(this: SceneObject, params: MoveObjectParameters = {}) {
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
  },

  setPos(this: SceneObject, pos: [number, number, number?], params: AnimationParameters = {}) {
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
  },

  scale(this: SceneObject, scale: number, params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;

      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });

      tl.to(
        this.object3D.scale,
        {
          x: scale,
          y: scale,
          z: scale,
        },
        '<'
      );

      mainTimeline.add(tl, t);
    });
    return this;
  },

  /**
   * @deprecated Use `scale()` instead.
   */
  scaleTo(this: SceneObject, scale: number, params: AnimationParameters = {}) {
    return this.scale(scale, params);
  },

  scaleX(this: SceneObject, sx: number, params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;

      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });

      tl.to(this.object3D.scale, { x: sx }, '<');
      mainTimeline.add(tl, t);
    });
    return this;
  },

  scaleY(this: SceneObject, sy: number, params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;

      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });

      tl.to(this.object3D.scale, { y: sy }, '<');
      mainTimeline.add(tl, t);
    });
    return this;
  },

  scaleZ(this: SceneObject, sz: number, params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;

      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });

      tl.to(this.object3D.scale, { z: sz }, '<');
      mainTimeline.add(tl, t);
    });
    return this;
  },

  /**
   * @deprecated Use `scaleX()` instead.
   */
  scaleXTo(this: SceneObject, sx: number, params: AnimationParameters = {}) {
    return this.scaleX(sx, params);
  },

  /**
   * @deprecated Use `scaleY()` instead.
   */
  scaleYTo(this: SceneObject, sy: number, params: AnimationParameters = {}) {
    return this.scaleY(sy, params);
  },

  /**
   * @deprecated Use `scaleZ()` instead.
   */
  scaleZTo(this: SceneObject, sz: number, params: AnimationParameters = {}) {
    return this.scaleZ(sz, params);
  },

  fadeIn(this: SceneObject, params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      const tl = createFadeInAnimation(this.object3D, { duration, ease });
      mainTimeline.add(tl, t);
    });
    return this;
  },

  fadeOut(this: SceneObject, params: FadeObjectParameters = {}) {
    this.changeOpacity(params.opacity === undefined ? 0 : params.opacity, {
      ...params,
    });
    return this;
  },

  changeOpacity(this: SceneObject, opacity: number, params: FadeObjectParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      const tl = createOpacityAnimation(this.object3D, { duration, ease, opacity });
      mainTimeline.add(tl, t);
    });
    return this;
  },

  changeColor(this: SceneObject, color: string | number, params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      const tl = gsap.timeline({ defaults: { duration, ease } });

      const materials = getAllMaterials(this.object3D);
      for (const material of materials) {
        if ((material as any).color) {
          const destColor = toThreeColor(color);
          tl.to(
            (material as any).color,
            {
              r: destColor.r,
              g: destColor.g,
              b: destColor.b,
            },
            '<'
          );
        }
      }

      mainTimeline.add(tl, t);
    });
    return this;
  },

  setColor(this: SceneObject, color: string | number, params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      const tl = gsap.timeline({ defaults: { duration, ease } });

      const materials = getAllMaterials(this.object3D);
      const destColor = toThreeColor(color);
      for (const m of materials) {
        tl.set(
          (m as any).color,
          {
            r: destColor.r,
            g: destColor.g,
            b: destColor.b,
          },
          '<'
        );
      }

      mainTimeline.add(tl, t);
    });
    return this;
  },

  rotate(this: SceneObject, r: [number?, number?, number?], params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;
      const tl = gsap.timeline({ defaults: { duration, ease } });

      if (r[0] !== undefined) {
        tl.to(this.object3D.rotation, { x: r[0] * DEG2RAD }, '<');
      }
      if (r[1] !== undefined) {
        tl.to(this.object3D.rotation, { y: r[1] * DEG2RAD }, '<');
      }
      if (r[2] !== undefined) {
        tl.to(this.object3D.rotation, { z: r[2] * DEG2RAD }, '<');
      }

      mainTimeline.add(tl, t);
    });
    return this;
  },

  rotateX(this: SceneObject, degrees: number, params: AnimationParameters = {}) {
    this.rotate([degrees, undefined, undefined], params);
    return this;
  },

  rotateY(this: SceneObject, degrees: number, params: AnimationParameters = {}) {
    this.rotate([undefined, degrees, undefined], params);
    return this;
  },

  rotateZ(this: SceneObject, degrees: number, params: AnimationParameters = {}) {
    this.rotate([undefined, undefined, degrees], params);
    return this;
  },

  /**
   * @deprecated Use `rotate()` instead.
   */
  rotateTo(this: SceneObject, rx?: number, ry?: number, rz?: number, params: AnimationParameters = {}) {
    return this.rotate([rx, ry, rz], params);
  },

  /**
   * @deprecated Use `rotateX()` instead.
   */
  rotateXTo(this: SceneObject, degrees: number, params: AnimationParameters = {}) {
    return this.rotateX(degrees, params);
  },

  /**
   * @deprecated Use `rotateY()` instead.
   */
  rotateYTo(this: SceneObject, degrees: number, params: AnimationParameters = {}) {
    return this.rotateY(degrees, params);
  },

  spinning(this: SceneObject, {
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
  },

  rotateIn(this: SceneObject, params: RotateInParameters = {}) {
    enqueue(() => {
      const {
        t,
        duration = app.defaultDuration,
        ease = app.defaultEase,
        axis = 'z',
        rotation = 360,
      } = params;
      const tl = gsap.timeline({ defaults: { duration, ease } });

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

      mainTimeline.add(tl, t);
    });
    return this;
  },

  grow(this: SceneObject, params: AnimationParameters = {}) {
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
  },

  grow2(this: SceneObject, { duration = 0.5, t }: AnimationParameters = {}) {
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
  },

  grow3(this: SceneObject, { t }: AnimationParameters = {}) {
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
  },

  shrink(this: SceneObject, params: AnimationParameters = {}) {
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
  },

  pulse(this: SceneObject, params: AnimationParameters = {}) {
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
  },

  flying(this: SceneObject, { t, duration = 5 }: AnimationParameters = {}) {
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
  },

  revealOrConceal(this: SceneObject, { isConceal }: { isConceal: boolean }, params: RevealParameters = {}) {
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
  },

  reveal(this: SceneObject, params: RevealParameters = {}) {
    return this.revealOrConceal({ isConceal: false }, params);
  },

  revealL(this: SceneObject, params: RevealParameters = {}) {
    return this.reveal({ ...params, direction: 'left' });
  },

  revealR(this: SceneObject, params: RevealParameters = {}) {
    return this.reveal({ ...params, direction: 'right' });
  },

  revealU(this: SceneObject, params: RevealParameters = {}) {
    return this.reveal({ ...params, direction: 'up' });
  },

  revealD(this: SceneObject, params: RevealParameters = {}) {
    return this.reveal({ ...params, direction: 'down' });
  },

  conceal(this: SceneObject, params: RevealParameters = {}) {
    return this.revealOrConceal({ isConceal: true }, params);
  },

  concealL(this: SceneObject, params: RevealParameters = {}) {
    return this.conceal({ ...params, direction: 'left' });
  },

  concealR(this: SceneObject, params: RevealParameters = {}) {
    return this.conceal({ ...params, direction: 'right' });
  },

  concealU(this: SceneObject, params: RevealParameters = {}) {
    return this.conceal({ ...params, direction: 'up' });
  },

  concealD(this: SceneObject, params: RevealParameters = {}) {
    return this.conceal({ ...params, direction: 'down' });
  },


  wipeIn(this: SceneObject, params: WipeInParameters = {}) {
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
  },

  shake2D(this: SceneObject, { shakes = 50, duration = 0.25, strength = 0.2, t }: Shake2DParameters = {}) {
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
  },

  show(this: SceneObject, { duration = 0.001, t }: AnimationParameters = {}) {
    enqueue(() => {
      const tl = gsap.timeline({ defaults: { ease: 'none', duration } });
      tl.fromTo(this.object3D, { visible: false }, { visible: true });

      mainTimeline.add(tl, t);
    });
    return this;
  },

  hide(this: SceneObject, { duration = 0.001, t }: AnimationParameters = {}) {
    enqueue(() => {
      const tl = gsap.timeline({ defaults: { ease: 'none', duration } });
      tl.to(this.object3D, { visible: false });

      mainTimeline.add(tl, t);
    });
    return this;
  },
};

export type SceneObjectAnimations = typeof sceneObjectAnimations;
