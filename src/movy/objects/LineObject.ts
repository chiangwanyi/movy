import gsap from 'gsap';
import type { Vector3 } from 'three';
import type { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { updateLinePoints } from '../helpers';
import { app, enqueue, mainTimeline } from '../state';
import type { AnimationParameters } from '../types';
import { SceneObject } from './SceneObject';
import { creators } from './registry';

export class LineObject extends SceneObject {
  verts: Vector3[] = [];
  line: Line2;
  arrowEnd: SceneObject;

  /**
   * @deprecated Use `setVert()` instead.
   */
  updateVert(i: number, position: [number, number, number?], params: AnimationParameters = {}) {
    this.setVert(i, position, params.t);
    return this;
  }

  moveVert(i: number, position: [number, number, number?], params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      if (this.object3D.type == 'Line2') {
        console.assert(this.verts.length > 0);
        const line = this.line;

        const vert = this.verts[i];
        const onUpdate = () => {
          updateLinePoints(this.verts, line.geometry);
        };

        if (duration) {
          mainTimeline.to(
            vert,
            {
              ease,
              duration,
              x: position[0],
              y: position[1],
              z: position[2] || 0,
              onUpdate,
            },
            t
          );
        } else {
          mainTimeline.set(
            vert,
            { x: position[0], y: position[1], z: position[2] || 0, onUpdate },
            t
          );
        }
      }
    });
    return this;
  }

  moveVerts(positions: [number, number, number?][], params: AnimationParameters = {}) {
    enqueue(() => {
      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      if (this.line.type == 'Line2') {
        console.assert(this.verts.length > 0);
        const line = this.line;

        const verts = this.verts;

        const tl = gsap.timeline({
          defaults: {
            duration,
            ease,
          },
          onUpdate: () => {
            updateLinePoints(verts, line.geometry);
          },
        });

        for (let i = 0; i < verts.length; i++) {
          tl.to(
            verts[i],
            {
              x: positions[i][0],
              y: positions[i][1],
              z: positions[i][2] || 0,
            },
            0
          );
        }

        mainTimeline.add(tl, t);
      }
    });
    return this;
  }

  setVert(i: number, position: [number, number, number?], t?: number | string) {
    return this.moveVert(i, position, { t, duration: 0 });
  }

  setVerts(positions: [number, number, number?][], t?: number | string) {
    return this.moveVerts(positions, { t, duration: 0 });
  }

  drawLine(params: AnimationParameters = {}) {
    enqueue(() => {
      const { t, duration = app.defaultDuration, ease = app.defaultEase } = params;

      const animParams = {
        progress: 0,
      };

      const tl = gsap.timeline({
        defaults: {
          duration,
          ease,
        },
      });

      this.object3D.visible = false;
      tl.set(this.object3D, { visible: true });
      tl.fromTo(
        animParams,
        { progress: 0 },
        {
          progress: 1,
          onUpdate: () => {
            updateLinePoints(this.verts, this.line.geometry, animParams.progress);
            this.line.computeLineDistances();
          },
        }
      );
      mainTimeline.add(tl, t);
    });

    if (this.arrowEnd) {
      this.arrowEnd.show({
        t: '>',
      });
    }

    return this;
  }
}

creators.LineObject = LineObject;
