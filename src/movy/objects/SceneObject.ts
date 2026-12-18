import {
  BufferGeometry,
  Group,
  Mesh,
  Object3D,
  Vector3,
} from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { WireframeGeometry2 } from 'three/examples/jsm/lines/WireframeGeometry2.js';
import { addDefaultLights, addObjectToScene, createMaterial, createPoints, convertScreenToWorld, updateTransform } from '../helpers';
import { app, enqueue } from '../state';
import type { AddObjectParameters, Transform } from '../types';
import { applyMixin } from './registry';
import { sceneObjectAnimations, type SceneObjectAnimations } from './SceneObjectAnimations';
import { sceneObjectShapes, type SceneObjectShapes } from './SceneObjectShapes';

const SCENE_OBJECT_KINDS: Record<string, string> = {
  SceneObject: '图形',
  GroupObject: '分组',
  TextObject: '文本',
  LineObject: '线条',
  GeometryObject: '几何',
  TexObject: '公式',
  Axes3DObject: '坐标轴',
  FrustumObject: '视锥',
};

export class SceneObject {
  static nextId = 0;

  readonly id: number;
  /** 对象类型（中文短名），用于时间轴轨道图标/颜色。 */
  readonly kind: string;
  /** 时间轴轨道显示名，默认“类型 + 序号”，文本/图片对象会覆盖成内容摘要。 */
  label: string;

  object3D: Object3D;
  parent: SceneObject;
  children: SceneObject[] = [];

  constructor(parent: SceneObject, transform?: Transform) {
    const ctorName = (new.target as any)?.name || 'SceneObject';
    this.id = ++SceneObject.nextId;
    this.kind = SCENE_OBJECT_KINDS[ctorName] || '对象';
    this.label = `${this.kind} ${this.id}`;

    this.parent = parent;
    if (this.parent) {
      this.parent.children.push(this);
    }

    if (transform !== undefined) {
      enqueue(() => {
        this.object3D = new Group();
        updateTransform(this.object3D, transform);
        addObjectToScene(this.object3D, this.parent.object3D);
      });
    }
  }

  add3DGeometry(params: AddObjectParameters = {}, geometry: BufferGeometry) {
    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      if (params.lighting === undefined) params.lighting = true;

      obj.object3D = new Group();

      if (params.showPoints) {
        obj.object3D.add(createPoints(geometry, params));
      } else {
        if (params.wireframe && params.lineWidth) {
          geometry = new WireframeGeometry2(geometry);
        }
        const material = createMaterial(params);
        const mesh = new Mesh(geometry, material);
        if (app.enableShadow) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }

        if (params.wireframe && params.lineWidth) {
          mesh.onBeforeRender = () => {
            (mesh.material as LineMaterial).linewidth = convertScreenToWorld(
              mesh,
              params.lineWidth
            );
          };
        }
        obj.object3D.add(mesh);
      }

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  _addMesh(mesh: Mesh, params: AddObjectParameters = {}): SceneObject {
    const obj = new SceneObject(params.parent || this);

    enqueue(async () => {
      addDefaultLights();

      obj.object3D = mesh;

      updateTransform(obj.object3D, params);

      addObjectToScene(obj.object3D, obj.parent.object3D);
    });

    return obj;
  }

  clone() {
    const obj = new SceneObject(this.parent);
    enqueue(async () => {
      obj.object3D = this.object3D.clone();
      obj.object3D.traverse((node) => {
        const mesh = node as Mesh;
        if (mesh.isMesh) {
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map((material) => material.clone())
            : mesh.material.clone();
        }
      });
      this.object3D.parent.add(obj.object3D);
    });
    return obj;
  }


  vertexToAnimate = new Map<number, Vector3>();
}

export interface SceneObject extends SceneObjectShapes, SceneObjectAnimations {}

applyMixin(SceneObject, sceneObjectShapes);
applyMixin(SceneObject, sceneObjectAnimations);
