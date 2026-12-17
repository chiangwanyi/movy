import gsap from 'gsap';
import { toThreeColor } from '../../utils/color';
import { createTexObject } from '../../utils/tex';
import { createTextTransformAnimation } from '../helpers';
import { app, enqueue, mainTimeline } from '../state';
import type { AddTextParameters, AnimationParameters, TransformTexParameters } from '../types';
import { GroupObject } from './GroupObject';
import { creators } from './registry';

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

creators.TexObject = TexObject;
