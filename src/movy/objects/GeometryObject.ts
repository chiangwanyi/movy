import { BufferGeometry, Float32BufferAttribute } from 'three';
import { app, enqueue, mainTimeline } from '../state';
import type { AnimationParameters } from '../types';
import { SceneObject } from './SceneObject';
import { creators } from './registry';

export class GeometryObject extends SceneObject {
  private points: [number, number, number][];
  geometry: BufferGeometry;

  private init() {
    console.assert(!!this.geometry);
    if (!this.points) {
      this.points = [];
      const positions = this.geometry.getAttribute('position').array as unknown as number[];
      for (let i = 0; i < positions.length; i += 3) {
        this.points.push([positions[i], positions[i + 1], positions[i + 2]]);
      }
    }
  }

  getVerts(callback: (points: [number, number, number][]) => void) {
    enqueue(() => {
      this.init();
      callback(this.points);
    });
    return this;
  }

  moveVerts(positions: [number, number, number][], params: AnimationParameters = {}) {
    enqueue(() => {
      this.init();
      const srcPoints = this.points;
      console.assert(srcPoints.length === positions.length);

      const { duration = app.defaultDuration, ease = app.defaultEase, t } = params;
      const data = { progress: 0 };
      mainTimeline.to(
        data,
        {
          progress: 1,
          ease,
          duration,
          onUpdate: () => {
            const vertices: number[] = [];
            for (let i = 0; i < srcPoints.length; i++) {
              vertices.push(
                srcPoints[i][0] + (positions[i][0] - srcPoints[i][0]) * data.progress,
                srcPoints[i][1] + (positions[i][1] - srcPoints[i][1]) * data.progress,
                srcPoints[i][2] + (positions[i][2] - srcPoints[i][2]) * data.progress
              );
            }
            this.geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
          },
        },
        t
      );

      this.points = positions;
    });
    return this;
  }
}

creators.GeometryObject = GeometryObject;
