import './style/player.css';
import './movy/export';
import { createMovyApp, animate, startAnimation } from './movy/render';
import { app, promise, setApp } from './movy/state';

export * from './movy/types';
export * from './movy/api';
export {
  addDirectionalLight,
  addGlitch,
  addPointLight,
  getPolygonVertices,
  getTriangleVertices,
} from './movy/helpers';
export { useOrthographicCamera, usePerspectiveCamera } from './movy/render';

setApp(createMovyApp());

requestAnimationFrame(animate);

setTimeout(() => {
  promise.then(async () => {
    // HACK: find a better solution.
    for (let i = 0; i < 10; i++) {
      await promise;
    }

    startAnimation();
  });
});
