import type { Material, Object3D } from 'three';
import { app, framerate, getMarkers, globalTimeline, mainTimeline } from './state';
import type { SceneObject } from './objects';
import type {
  Timeline,
  TimelineClip,
  TimelineClipCategory,
  TimelineTrack,
} from './types';

/** 时间轴轨道对应的对象。SceneObject 之外还有相机/特效/场景等伪轨道。 */
interface TrackOwner {
  id: string;
  label: string;
  kind: string;
  order: number;
  sceneObject?: SceneObject;
}

interface ClipTag {
  name?: string;
  owner?: SceneObject;
}

const clipTags = new WeakMap<object, ClipTag>();

/**
 * 给一次动画打标签，让时间轴得到更准确的所有者/名称。
 * 大多数动画可以通过 tween 的 target 自动归属，只有临时对象（如文字内容）需要手动标注。
 */
export function tagAnimation(animation: object, tag: ClipTag) {
  if (!animation) return;
  const prev = clipTags.get(animation) || {};
  clipTags.set(animation, { ...prev, ...tag });
}

const CAMERA_OWNER: TrackOwner = { id: 'camera', label: '相机', kind: 'camera', order: 900000 };
const EFFECTS_OWNER: TrackOwner = {
  id: 'effects',
  label: '特效',
  kind: 'effects',
  order: 910000,
};
const SCENE_OWNER: TrackOwner = { id: 'scene', label: '场景', kind: 'scene', order: 0 };
const OTHER_OWNER: TrackOwner = { id: 'other', label: '其他', kind: 'other', order: 950000 };

const CONTROL_KEYS = new Set([
  'duration',
  'ease',
  'delay',
  'repeat',
  'repeatDelay',
  'yoyo',
  'yoyoEase',
  'stagger',
  'overwrite',
  'immediateRender',
  'onUpdate',
  'onComplete',
  'onStart',
  'onRepeat',
  'onInterrupt',
  'callbackScope',
  'parent',
  'data',
  'id',
  'paused',
  'reversed',
  'runBackwards',
  'startAt',
  'lazy',
  'defaults',
  'inherit',
  'smoothChildTiming',
  'keyframes',
]);

function isAnimation(value: any): boolean {
  return value && typeof value === 'object' && typeof value.startTime === 'function';
}

function collectTargets(animation: any): unknown[] {
  if (!isAnimation(animation)) return [];
  if (typeof animation.targets === 'function') {
    const out: unknown[] = [];
    for (const target of animation.targets()) {
      if (Array.isArray(target)) out.push(...target);
      else out.push(target);
    }
    return out;
  }
  if (typeof animation.getChildren === 'function') {
    const out: unknown[] = [];
    for (const child of animation.getChildren(true, true, false)) {
      out.push(...collectTargets(child));
    }
    return out;
  }
  return [];
}

function collectPropertyKeys(animation: any, out = new Set<string>()): Set<string> {
  if (!isAnimation(animation)) return out;
  if (typeof animation.targets === 'function' && animation.vars) {
    for (const key of Object.keys(animation.vars)) {
      if (!CONTROL_KEYS.has(key) && key[0] !== '_') out.add(key);
    }
    return out;
  }
  if (typeof animation.getChildren === 'function') {
    for (const child of animation.getChildren(true, true, false)) {
      collectPropertyKeys(child, out);
    }
  }
  return out;
}

function isAncestor(ancestor: SceneObject, node: SceneObject): boolean {
  let cursor: SceneObject | null = node;
  while (cursor) {
    if (cursor === ancestor) return true;
    cursor = cursor.parent || null;
  }
  return false;
}

function commonSceneAncestor(objects: SceneObject[]): SceneObject | null {
  if (!objects.length) return null;
  let candidate: SceneObject | null = objects[0];
  for (const other of objects.slice(1)) {
    while (candidate && !isAncestor(candidate, other)) {
      candidate = candidate.parent || null;
    }
    if (!candidate) return null;
  }
  return candidate;
}

function classify(keys: Set<string>): { name: string; category: TimelineClipCategory } {
  const has = (key: string) => keys.has(key);

  if (has('val')) return { name: '文字内容', category: 'text' };
  if (has('visible')) return { name: '显隐', category: 'visibility' };
  if (has('opacity')) return { name: '透明度', category: 'opacity' };
  if (has('fov') || has('zoom')) return { name: '镜头', category: 'camera' };
  if (has('factor')) return { name: '故障', category: 'effect' };
  if (has('color')) return { name: '颜色', category: 'color' };

  const position = has('x') || has('y') || has('z') || has('position');
  const rotation = has('rx') || has('ry') || has('rz') || has('rotation');
  const scale =
    has('sx') || has('sy') || has('sz') || has('scale') || has('scaleX') || has('scaleY');

  if (rotation && !position && !scale) return { name: '旋转', category: 'rotation' };
  if (scale && !position && !rotation) return { name: '缩放', category: 'scale' };
  if (position && !rotation && !scale) return { name: '位置', category: 'position' };
  if (position || rotation || scale) return { name: '变换', category: 'transform' };

  if (!keys.size) return { name: '间隔', category: 'wait' };
  return { name: '动画', category: 'other' };
}

function buildOwnerLookup() {
  const nodeToScene = new Map<Object3D, SceneObject>();
  const sceneOrder = new Map<SceneObject, number>();
  let order = 1;

  const collect = (sceneObject: SceneObject) => {
    sceneOrder.set(sceneObject, order++);
    if (sceneObject.object3D) nodeToScene.set(sceneObject.object3D, sceneObject);
    for (const child of sceneObject.children) collect(child);
  };
  if (app.root) collect(app.root);
  if (app.uiRoot) collect(app.uiRoot);

  const targetOwner = new WeakMap<object, TrackOwner>();
  const ownerCache = new Map<SceneObject, TrackOwner>();

  const sceneOwner = (sceneObject: SceneObject): TrackOwner => {
    if (!sceneObject.parent) return SCENE_OWNER;
    const cached = ownerCache.get(sceneObject);
    if (cached) return cached;
    const owner: TrackOwner = {
      id: `object-${sceneObject.id}`,
      label: sceneObject.label || sceneObject.kind,
      kind: sceneObject.kind,
      order: sceneOrder.get(sceneObject) ?? 500000,
      sceneObject,
    };
    ownerCache.set(sceneObject, owner);
    return owner;
  };

  const scan = (object3d: Object3D, inherited: SceneObject | null) => {
    const sceneObject = nodeToScene.get(object3d) || inherited;
    if (sceneObject) {
      const owner = sceneOwner(sceneObject);
      targetOwner.set(object3d, owner);
      if (object3d.position) targetOwner.set(object3d.position, owner);
      if (object3d.rotation) targetOwner.set(object3d.rotation, owner);
      if (object3d.scale) targetOwner.set(object3d.scale, owner);
      if (object3d.quaternion) targetOwner.set(object3d.quaternion, owner);
      const material = (object3d as any).material;
      if (material) {
        for (const item of Array.isArray(material) ? material : [material]) {
          if (item) targetOwner.set(item as Material, owner);
        }
      }
    }
    for (const child of object3d.children || []) scan(child, sceneObject);
  };

  if (app.root?.object3D) scan(app.root.object3D, app.root);
  if (app.uiRoot?.object3D) scan(app.uiRoot.object3D, app.uiRoot);

  // 相机与后处理特效不在场景树里，单独映射。
  if (app.mainCamera) {
    targetOwner.set(app.mainCamera, CAMERA_OWNER);
    targetOwner.set(app.mainCamera.position, CAMERA_OWNER);
    targetOwner.set(app.mainCamera.rotation, CAMERA_OWNER);
    targetOwner.set(app.mainCamera.scale, CAMERA_OWNER);
    targetOwner.set(app.mainCamera.quaternion, CAMERA_OWNER);
  }
  for (const effect of [app.glitchPass, app.bloomPass, app.fxaaPass, app.composer]) {
    if (effect) targetOwner.set(effect, EFFECTS_OWNER);
  }

  return { targetOwner, sceneOwner };
}

function resolveOwner(targets: unknown[], lookup: ReturnType<typeof buildOwnerLookup>): TrackOwner {
  // 纯等待/占位动画（set({}, {}, '+=0.5') 等）没有可归属对象，放进“场景”轨道。
  if (!targets.length) return SCENE_OWNER;

  const sceneObjects: SceneObject[] = [];
  let camera = false;
  let effects = false;

  for (const target of targets) {
    if (!target || (typeof target !== 'object' && typeof target !== 'function')) continue;
    const owner = lookup.targetOwner.get(target as object);
    if (!owner) continue;
    if (owner.id === CAMERA_OWNER.id) camera = true;
    else if (owner.id === EFFECTS_OWNER.id) effects = true;
    else if (owner.sceneObject) sceneObjects.push(owner.sceneObject);
    else if (owner.id === SCENE_OWNER.id && !sceneObjects.length) {
      // 根节点本身不属于任何具体对象，归入“场景”。
    }
  }

  if (sceneObjects.length) {
    const ancestor = commonSceneAncestor(sceneObjects);
    if (ancestor) return lookup.sceneOwner(ancestor);
    return SCENE_OWNER;
  }
  if (camera) return CAMERA_OWNER;
  if (effects) return EFFECTS_OWNER;
  return OTHER_OWNER;
}

function getAbsoluteStart(animation: any): number {
  let time = 0;
  let cursor = animation;
  while (cursor && cursor !== mainTimeline) {
    if (typeof cursor.startTime === 'function') time += cursor.startTime();
    cursor = cursor.parent;
  }
  return Math.max(0, time);
}

/**
 * 从 gsap 主时间轴生成编辑器可渲染的轨道/剪辑数据。
 *
 * 主时间轴的每个直接子动画对应一个“剪辑”（和 CapCut/PR 的 clip 概念一致），
 * 子动画内部的 tween 用来推断它属于哪个场景对象、属于哪类属性。
 */
export function getTimeline(): Timeline {
  const lookup = buildOwnerLookup();
  const tracks = new Map<string, TimelineTrack>();
  const clips: TimelineClip[] = [];

  const children = mainTimeline.getChildren(false, true, true) as any[];
  for (let index = 0; index < children.length; index++) {
    const animation = children[index];
    if (!isAnimation(animation)) continue;

    const tag = clipTags.get(animation);
    const targets = collectTargets(animation);
    let owner = tag?.owner ? lookup.sceneOwner(tag.owner) : resolveOwner(targets, lookup);
    if (!owner) owner = OTHER_OWNER;

    const keys = collectPropertyKeys(animation);
    const fallback = classify(keys);
    const start = getAbsoluteStart(animation);
    const duration = Math.max(0, Number(animation.totalDuration?.() ?? animation.duration?.() ?? 0));

    const clip: TimelineClip = {
      id: `clip-${index}-${start.toFixed(4)}`,
      trackId: owner.id,
      name: tag?.name || fallback.name,
      category: fallback.category,
      start,
      duration,
    };
    clips.push(clip);

    if (!tracks.has(owner.id)) {
      tracks.set(owner.id, {
        id: owner.id,
        label: owner.label,
        kind: owner.kind,
        order: owner.order,
      });
    }
  }

  clips.sort((a, b) => a.start - b.start || a.trackId.localeCompare(b.trackId));
  const trackList = [...tracks.values()].sort((a, b) => a.order - b.order);

  return {
    clips,
    tracks: trackList,
    markers: getMarkers(),
    duration: Math.max(0, globalTimeline.duration()),
    frameRate: Math.max(1, framerate),
  };
}