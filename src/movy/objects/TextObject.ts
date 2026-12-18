import gsap from 'gsap';
import { Mesh, PlaneGeometry } from 'three';
import TextMeshObject from '../../objects/TextMeshObject';
import { createMaterial, createTextTransformAnimation } from '../helpers';
import { app, enqueue, mainTimeline } from '../state';
import { tagAnimation } from '../timeline';
import type { AnimationParameters, ChangeTextParameters, TransformTexParameters, TypeTextParameters } from '../types';
import { GroupObject } from './GroupObject';
import { creators } from './registry';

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

creators.TextObject = TextObject;
