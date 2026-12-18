# movy 源码地图：core / model / runtime

`src/movy/` 曾经被拆成 19 个小模块（提交 `6dfb51e`），现在按**分层架构**重新合并为 3 个文件。
合并不是把旧文件首尾相接，而是：类型契约独立成章、mixin 展平为类方法、模板代码收敛成公共原语、
每个文件带章节编号与 `#region` 折叠区。

```
                ┌──────────────────────────────────────────────┐
                │ runtime.ts  运行时装配 + 公开 API（最上层）   │
                └───────────────┬──────────────────────────────┘
                                │ 依赖
                ┌───────────────▼──────────────────────────────┐
                │ model.ts    场景对象模型（SceneObject 及子类）│
                └───────────────┬──────────────────────────────┘
                                │ 依赖
                ┌───────────────▼──────────────────────────────┐
                │ core.ts     类型 + 状态 + three.js 基础设施  │
                └──────────────────────────────────────────────┘
```

依赖只能自上而下。`core.ts` 只用 `import type` 引用 `transform.parent`、`MovyApp.root`
之类的对象类型（编译期擦除），因此三者之间没有运行时循环依赖。

## 三个文件

| 文件                  | 规模     | 章节                                                                                                                                                                                                                    |
| --------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/movy/core.ts`    | ~1470 行 | §1 公共类型契约 · §2 全局常量与状态 · §3 坐标/变换工具 · §4 材质与几何图元 · §5 折线绘制 · §6 光照与后期 · §7 资源加载 · §8 动画原语 · §9 动画标签                                                                      |
| `src/movy/model.ts`   | ~2520 行 | §1 对象种类与轨道命名 · §2 `SceneObject` 基类（`#region 形状构造` / `#region 动画能力`）· §3 子类（Group/Line/Text/Tex/Geometry/Axes3D/Frustum）                                                                        |
| `src/movy/runtime.ts` | ~1490 行 | §1 应用装配 · §2 渲染循环 · §3 播放控制 · §4 时间轴快照 · §5 视频导出与消息协议 · §6 相机 API · §7 场景与随机数 API · §8 渲染/默认值设置 API · §9 时间轴与批量控制 API · §10 对象创建 API · §11 对象动画入口 · §12 启动 |
| `src/movy.ts`         | ~135 行  | 库入口：注入 CSS、`startMovy()`、公开 API 重导出                                                                                                                                                                        |

## 按任务选择要发给模型的文件

| 我想改的事                                                       | 建议发送                  | 说明                                                      |
| ---------------------------------------------------------------- | ------------------------- | --------------------------------------------------------- |
| 新增 / 修改形状（`addXxx`）或动画（`moveTo`/`fadeIn`/`reveal`…） | `model.ts` + `core.ts`    | model 里是方法本体，core 提供类型、gsap 原语与 three 工具 |
| 渲染、播放、时间轴面板数据、视频导出                             | `runtime.ts` + `core.ts`  | runtime §1–§5                                             |
| 新增一个公开 API 包装（`add*` / `set*`）                         | `runtime.ts` + `model.ts` | 包装在 runtime §10/§11，底层方法在 model                  |
| 只改参数/类型契约（新增 option）                                 | `core.ts`                 | 再按需带上 model 中用到它的方法                           |
| 跨层重构、改依赖关系                                             | 三个都发                  | 顺序：core → model → runtime                              |
| 只想让模型看某个 bug 现场                                        | 单个文件 + 报错栈对应函数 | 文件内 `§` / `#region` 足够定位                           |

## 旧模块 → 新位置

| 旧文件                                                                | 新位置                                              |
| --------------------------------------------------------------------- | --------------------------------------------------- |
| `movy/types.ts`                                                       | `core.ts` §1                                        |
| `movy/state.ts`                                                       | `core.ts` §2                                        |
| `movy/helpers.ts`                                                     | `core.ts` §3–§8                                     |
| `movy/timeline.ts` 的 `tagAnimation`/`clipTags`                       | `core.ts` §9                                        |
| `movy/timeline.ts` 的轨道推断与 `getTimeline`                         | `runtime.ts` §4                                     |
| `movy/objects/SceneObject.ts`                                         | `model.ts` §2 字段/构造/装配                        |
| `movy/objects/SceneObjectShapes.ts`                                   | `model.ts` §2 `#region 形状构造`                    |
| `movy/objects/SceneObjectAnimations.ts`                               | `model.ts` §2 `#region 动画能力`                    |
| `movy/objects/{Group,Line,Text,Tex,Geometry,Axes3D,Frustum}Object.ts` | `model.ts` §3                                       |
| `movy/objects/registry.ts`（`creators` / `applyMixin`）               | 已删除：类直接互相引用，不再需要注册表与 mixin      |
| `movy/render.ts`                                                      | `runtime.ts` §1–§3                                  |
| `movy/export.ts`                                                      | `runtime.ts` §5                                     |
| `movy/api.ts`                                                         | `runtime.ts` §6–§11                                 |
| `movy.ts` 里的启动逻辑                                                | `runtime.ts` §12 `startMovy()` + 入口 `src/movy.ts` |

## 给模型讲清楚的四条约定

1. **一切场景操作都在 `enqueue()` 里。** 资源与 three.js 对象按队列顺序装配，场景脚本是同步书写的；
   在 `enqueue` 之外直接改 `object3D` 会和装配顺序打架。
2. **形状方法返回“占位对象”。** `object3D` 要等装配任务执行后才可用，所以调用方可以立即链式接动画。
3. **时间轴归属靠 tween 推断。** 运行时把 tween 的 target 映射到 `SceneObject`；临时对象（如文本内容）
   用 `tagAnimation()` 手动标注 owner/name。新增动画时保留 `x/y/z/scale/opacity/visible/color/val`
   这类 vars key，时间轴分类（`CONTROL_KEYS`/`classify`）依赖它们。
4. **公开 API 与内部实现分开看。** `runtime.ts` §1–§5 是内部实现，§6–§11 才是 `import * as mo from 'movy'`
   能拿到的东西；`src/movy.ts` 末尾的重导出列表是公开契约的唯一真源。

## 文件之外的依赖

三个文件合计约 150 KB（≈4.5 万 token）。它们仍然 import 仓库里几个小模块，模型看不到时可能会反问：

| 被 import 的模块                                                            | 作用                          | 什么时候需要一起给                             |
| --------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------- |
| `src/utils/color.ts`                                                        | 颜色字符串 → three.Color      | 改颜色/材质相关时                              |
| `src/utils/math.ts`                                                         | `computeAABB`（包围盒）       | 改 anchor / reveal / 布局时                    |
| `src/utils/tex.ts`、`src/utils/svg.ts`、`src/utils/video.ts`                | MathJax 公式、SVG、视频帧加载 | 改 `addTex` / `addImage(.svg)` / `addVideo` 时 |
| `src/objects/TextMeshObject.ts`                                             | 字形网格（文本排版核心）      | 改文字排版、`typeText` 时                      |
| `src/utils/{WebmExporter,PngTarExporter,FrameBlender,WebmMediaRecorder}.ts` | 导出后端                      | 改导出时                                       |
| `src/movy/core.ts` 引用的 `three` / `gsap`                                  | 第三方库                      | 不用给，模型都认识                             |

## 改完怎么验

```bash
# 类型
node node_modules/typescript/bin/tsc --noEmit

# 构建（编辑器 + 库）
node node_modules/vite/bin/vite.js build
node node_modules/vite/bin/vite.js build --mode lib

# 端到端冒烟（需要 Chrome/Edge，会起本地编辑器 + 无头浏览器截图）
node skills/movy-animation/scripts/verify.mjs src/examples/basic/type-text.js --times 0.5,1.5
```
