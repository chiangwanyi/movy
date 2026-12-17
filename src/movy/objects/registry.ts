import type { Axes3DObject } from './Axes3DObject';
import type { FrustumObject } from './FrustumObject';
import type { GeometryObject } from './GeometryObject';
import type { GroupObject } from './GroupObject';
import type { LineObject } from './LineObject';
import type { TexObject } from './TexObject';
import type { TextObject } from './TextObject';

export const creators: {
  GroupObject: typeof GroupObject;
  TextObject: typeof TextObject;
  LineObject: typeof LineObject;
  TexObject: typeof TexObject;
  GeometryObject: typeof GeometryObject;
  Axes3DObject: typeof Axes3DObject;
  FrustumObject: typeof FrustumObject;
} = {} as any;

export function applyMixin(target: abstract new (...args: any[]) => any, methods: object) {
  for (const key of Object.keys(methods)) {
    Object.defineProperty(target.prototype, key, {
      value: (methods as any)[key],
      writable: true,
      configurable: true,
    });
  }
}
