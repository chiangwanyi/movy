# movy.js API 速查

所有 API 都从 `movy` 包导出：`import * as mo from 'movy'`。每次调用**同步入队**，真正执行发生在时间轴安排阶段，因此脚本从上到下就是时间轴语义。除特别说明外，所有动画方法都接受同一组时序参数：

| 参数 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `t` | number \| string | 省略 = 接在末尾 | 绝对秒数，或 gsap 位置串 `'<'` `'+=0.4'` `'<0.5'` `'>-0.5'` `'1.5'` `'title+=0.3'` |
| `duration` | number | `0.5` | 秒 |
| `ease` | string | `'power2.out'` | 任意 gsap ease，如 `'back.out(1.4)'` `'elastic.out(1, 0.75)'` `'linear'` |

全局默认值可通过 `setDefaultDuration(0.5)` / `setDefaultEase('power2.out')` / `setFont(...)` / `setFontSize(1)` / `setLineWidth(0.02)` 改。

## 1. 全局 `add*` 工厂

| 函数 | 签名要点 | 默认尺寸 | 返回 |
| --- | --- | --- | --- |
| `addGroup(params)` | `{x,y,z,rx,ry,rz,scale,…}` | — | `GroupObject`（子元素坐标是组内相对坐标） |
| `addRect(params)` | `width, height, radius, color` | 1×1，radius 0 | `SceneObject` |
| `addRectOutline(params)` | `width, height, lineWidth, color` | 1×1 | `LineObject` |
| `addCircle(params)` | `radius` | 0.5 | `SceneObject` |
| `addCircleOutline(params)` | `radius, lineWidth` | 0.5 | `SceneObject` |
| `addPolygon(pts, params)` | 顶点数组 `[[x,y],…]`，或 `{vertices}` | — | `SceneObject` |
| `addPolygonOutline(pts, params)` | 同上 + `lineWidth` | — | `LineObject` |
| `addTriangle(pts, params)` | 3 个顶点 | — | `SceneObject` |
| `addTriangleOutline` | 同上 | — | `SceneObject` |
| `addLine(pts, params)` | 折线顶点数组；也支持 `(p1, p2, params)` 两参数写法 | — | `LineObject` |
| `addPolyline(pts, params)` | 同上，`arrowEnd/arrowStart/arrowSize` 画箭头 | — | `LineObject` |
| `addArrow(p1, p2, params)` | 两点箭头（2D 面片） | `lineWidth 0.05` | `LineObject` |
| `addArrow3D(p1, p2, params)` | 3D 管状箭头 | `lineWidth 0.05` | `SceneObject` |
| `addDoubleArrow(p1, p2, params)` | 双向箭头 | — | `SceneObject` |
| `addCurve(pts, params)` | **必须 3 个点**（二次贝塞尔），否则抛错 | — | `LineObject` |
| `addArc(startAngle, endAngle, radius=1, params)` | 弧度制角度 | — | `LineObject` |
| `addPoint(params)` / `addPoints(positions, params)` | 点/点云，`pointSize` | — | `GeometryObject` |
| `addText(text, params)` | `font, fontSize, color, letterSpacing, anchor, centerTextVertically, ccw` | fontSize 1 | `TextObject` |
| `addTextOutline(text, params)` | 同上 + `lineWidth` | — | `TextObject` |
| `addText3D(text, params)` | 立体文字 | — | `TextObject` |
| `addTex(tex, params)` | MathJax/LaTeX 数学排版（详见 `fonts-and-text.md`） | — | `TexObject` |
| `addImage(file, params)` | `filter:'linear'\|'nearest'`，**相对场景文件目录**（`./assets/x.png`） | 随图 | `SceneObject` |
| `addVideo(file, params)` | 同上 | — | `SceneObject` |
| `addGrid(params)` | `size` 或 `sizeX,sizeY`（旧 `gridSize` 已废弃） | — | `SceneObject` |
| `addAxes2D(params)` | `{xRange:[-4,4], yRange:[-4,4], tickIntervalX, tickIntervalY, showTicks, showTickLabels}` | — | `GroupObject` |
| `addAxes3D(params)` | `showAxisX/Y/Z` | — | `Axes3DObject` |
| `addCube/addSphere/addCylinder/addCone/addTorus/addPyramid/addCapsule…` | 3D 基本体，`lighting:true` 可吃光 | — | `SceneObject` |
| `add3DModel(url, params)` | 相对路径的 `.obj`/gltf 模型 | — | `GeometryObject` |
| `addFrustum(params)` | `fov, aspect, near, far`，可 `changeFov()` | — | `FrustumObject` |

公共 `Transform` 字段（所有 `add*` 都认）：`x, y, z, rx, ry, rz, sx, sy, sz, position:[x,y,z], scale:number, parent:SceneObject, anchor, billboarding, autoResize`。
`anchor` 取值 `'left'|'right'|'top'|'bottom'|'topLeft'|'topRight'|'bottomLeft'|'bottomRight'|[x,y,z]`，**实测对 addText 生效**，其他对象未逐一验证、按需测试。

公共 `BasicMaterial` 字段：`color, opacity, wireframe, lighting, doubleSided, flatShading, lineWidth, showPoints, pointSize, dashed`。

**子元素写法**：组对象也有同名 `add*` 方法，且是**共用一个 enqueue 队列的对象工厂** —— `g.addRect(...)` 与 `mo.addRect({parent:g})` 等价。更常见的是 `const g = mo.addGroup({x,y}); g.addRect(...); g.addText(...)`，子对象坐标相对组原点。

## 2. 对象动画（所有对象都有）

`moveTo({x,y,z,duration,ease,t})` / `setPos([x,y,z], params)` / `scale(s, params)`（相对乘）/ `scaleX/Y/Z(s, params)` / `scaleTo(s, params)` / `scaleXTo/YTo/ZTo` / `fadeIn(params)` / `fadeOut(params)`（等价 `changeOpacity(0)`）/ `changeOpacity(opacity, params)` / `changeColor(color, params)`（过渡）/ `setColor(color, params)`（瞬切）/ `rotate([rx?,ry?,rz?], params)` / `rotateX/Y/Z(deg, params)` / `rotateTo(rx, ry, rz, params)` / `rotateXTo/YTo/ZTo` / `spinning({duration, …})` / `rotateIn({axis, rotation, duration})` / `grow(params)` / `grow2(params)` / `grow3({t})` / `shrink(params)` / `pulse(params)` / `flying({t, duration})` / `reveal(params)` `revealL/R/U/D` / `conceal(params)` `concealL/R/U/D` / `wipeIn({direction, …})` / `shake2D({shakes, strength, duration})` / `show({t})` / `hide({t})` / `clone()`。

方向性说明（代码核实）：

- **`grow`**：从 scale 0 长到 1，`duration` 可配 ease；**`grow2`**：固定 `elastic.out(1,0.75)` 弹入（0.5s）；**`grow3({t})`**：固定 `elastic.out(1,0.2)` 1.0s 弹入，是标题卡标配。`grow`/`grow2` 开始时 `visible=false`，`grow3` 不隐藏（靠 `from` 补间）。
- **`revealXxx` / `concealXxx`**：`direction` 取 `'up'(默认)|'down'|'left'|'right'`，用裁剪面 + 位移实现"揭幕/收幕"；`reveal` 结束后会把 clippingPlanes 清成 null。
- **`wipeIn`**：方向参数名是 **`direction`**（`'right'` 默认），`'up'|'down'|'left'|'right'`；写法 `dir` 不生效（仓库示例 `progress-bar.js` 里是笔误）。它用 clippingPlane 从 bounding box 一侧扫到另一侧，适合下划线/进度条。
- **`pulse`**：scale 到 ×1.1 再回来（yoyo），`duration` 被内部折半，传 0.5 实际 0.25×2。
- **`shrink`**：缩到 0 后 `visible=false`。
- **`shake2D({shakes=50, strength=0.2, duration=0.25})`**：抖动，自动回原位。

## 3. 组对象（GroupObject）

- `explode2D({speed='1s', minRotation, maxRotation, minRadius, maxRadius, minScale, maxScale, stagger, duration, t})`：子元素四散。
- `implode2D(params)`：反向聚合。
- `flyIn(params)`：子元素飞入。
- 组上 `fadeOut`/`changeOpacity`/`fadeIn` 对整组生效（`getAllMaterials` 递归子材质）。

## 4. 文本对象（TextObject）

- `changeText(func, {from, to, duration, t})`：`func` 是 `(val:number)=>any`，数值型补间文字（如计数器 `v => v.toFixed(0)`）。
- `typeText({text?, interval?, cursorBlinkSpeed?, cursorBlinkCount?, duration?, t})`：打字机效果（`interval` 每字毫秒，默认约 30）。
- `transformText(to, {type:'transform'|'crossfade', reverse?, …})`：两段文本之间逐字变换（形变或交叉淡化）。
- `updateText(text, params)`：平滑替换文字；`setText(text, {t})`：立即切文字。
- 字体与 `font` 回退链见 `fonts-and-text.md`（**中文缺字是这个引擎的头号坑**）。

## 5. 线对象（LineObject）与几何对象（GeometryObject）

- `moveVert(i, [x,y,z?], params)` / `moveVerts([...], params)` / `updateVert` / `updateVerts`：**逐顶点补间**，可做"折线展开/变形"。
- `setVert(i, pos, t)` / `setVerts(positions, t)`：瞬时设顶点。
- `drawLine(params)`：沿折线顺序画出（显隐逐段）。
- `GeometryObject.getVerts(cb)`：拿当前顶点；`moveVerts(positions, params)`：整体形变。

## 6. Tex 对象（MathJax）

- `transformTexTo(to, {type, reverse, duration, t})` / `transformTexFrom(from, …)`：**公式变换**（`to` 可传 tex 字符串或 TexObject）。
- `setTex(tex, t)` / `updateTex(tex, params)` / `clone()`。
- 公式字符串是 MathJax 语法，例：`.addTex('\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}', {fontSize:1})`。`addTex` 的参数与 `addText` 同族。

## 7. 相机

- `cameraMoveTo({x, y, z, zoom, fov, lookAt:{x,y,z}, duration, ease, t})`。
  - 正交相机下：`x/y` 平移视野、**`zoom` 缩放**（`zoom>1` 放大）；**`z` 位移不产生缩放**；`lookAt` 只在透视相机下有意义。
  - 透视相机下：`z` 位移会改变透视大小、`fov` 可补间；`camera.dollyZoom({fov, duration})` **只对透视相机生效**。
- `usePerspectiveCamera()` / `useOrthographicCamera()` 切换主相机（`import { usePerspectiveCamera } from 'movy'`，非 `mo.` 前缀 —— 实际 `mo.usePerspectiveCamera` 也可用，见 `src/movy.ts` 导出）。透视相机 fov 60、z=8.66，纵向视野与正交的 10 单位对齐。

## 8. 时间轴与全局控制

- `addMarker(name, t)`：在同一时间点 `t` 给时间轴打标签，重名会追加 `2,3…`；导出写入 `${name}.json` 的 `markers:[{name,time}]`。
- `pause(duration)`：在时间轴当前位置插入空白停顿（number 秒或 gsap 位置串）。
- `fadeOutAll({duration,t})` / `hideAll({t})`：对根下所有对象批量淡出/隐藏（换镜头/清场用，**不要用它做局部隐藏**）。
- `setBackgroundColor('#0d1224')` 或 `addRect({scale:100, z:-10, color})`。
- `setResolution(w,h)`、`setFPS(fps)`、`enableBloom()`、`enableMotionBlur({samples})`、`addFog()`、`addPointLight/addDirectionalLight`（3D 照明）。
- 随机：`setSeed(v)`、`random(min,max)`、`randomInt(min,max)`、`generateRandomString(n)`。

## 9. 动画参数串速记

```js
obj.moveTo({ x: 2, t: 1.0 })                 // 绝对秒
obj.fadeIn({ t: '<' })                        // 与上一条动画同起点
obj.fadeOut({ t: '+=0.4' })                   // 上一条结束后 0.4s
obj.scale(1.2, { t: 'intro+=0.5' })           // 相对 marker 'intro' 后 0.5s
box.moveTo({ y: 1, t: '<0.5', duration: 0.4 })// 上一条起点后 0.5s
```

`obj.fadeIn({t})` 这种"选项对象"是唯一写法，`obj.fadeIn(t)` 不成立。语义区分：`moveTo` 补间到绝对坐标；`setPos` 瞬时设位置；`scale(s)` 补间到**绝对** scale 值（`tl.to(scale, {x:s,y:s,z:s})`，不是乘倍数）；`setColor` 瞬切颜色、`changeColor` 过渡；`rotate([x,y,z])` 补间到绝对角度（度），不是相对增量。