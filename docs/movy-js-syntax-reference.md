# movy.js 语法与 API 参考

movy.js 是"用代码写视频"的引擎。一个场景就是一个普通 ES module：`import * as mo from 'movy'`。
每次 `mo.addXxx()` / `obj.moveTo()` 都**同步入队**，真正执行发生在时间轴搭建阶段，所以脚本从上到下就是时间轴语义，视频时长 = 时间轴总长。没有 GUI 时间轴，没有关键帧面板 —— 只有脚本。

用户给你需求（主题、时长、风格、要讲的内容）时，据此写出一份完整可运行的场景 `.js` 文件。

---

## 1. 场景结构

- 一个 `.js` 文件，首行 `import * as mo from 'movy';`
- 顶层代码顺序执行并入队；不做 `export default`，不写 `mo.run()`（已移除）
- 一个最小骨架：

```js
import * as mo from 'movy';

const C = { bg: '#0d1224', ink: '#f8fafc', accent: '#f59e0b' };
const TITLE_FONT = 'PangMenZhengDaoBiaoTiTi';
const BOLD = 'SourceHanSansSCBold';

mo.addMarker('title', 0);
mo.addRect({ scale: 100, z: -10, color: C.bg });        // 背景铺满，放最上面、所有对象之前

const title = mo.addText('标题', { font: TITLE_FONT, fontSize: 1.9, color: C.ink });
title.grow3({ t: 0 });
title.fadeOut({ t: 2.0, duration: 0.4 });

const cap = mo.addText('字幕', { font: BOLD, fontSize: 0.5, color: '#f1f5ff', y: -4.12 });
cap.fadeIn({ t: 2.4, duration: 0.3 });
cap.fadeOut({ t: 4.6, duration: 0.3 });
```

- 本地运行（用户本机执行）：`node bin/movy.js <scene.js>` 启动编辑器；场景在编辑器页面的 iframe 里编译，时长即时间轴末尾。
- 图片 / 模型路径一律相对场景文件目录（`./assets/x.png`），不要写本机绝对路径。

---

## 2. 坐标系与画面

- 默认主相机是**正交相机**：视野高 10 单位、aspect 1920/1080 → 可见 **x∈[-8.89, 8.89]、y∈[-5, 5]**，相机在 z=10 看向 -z。
- **y 向上**："下方"是 y 更小。字幕常放 y≈-4.1。
- **z 越大越靠前**。背景常规 `mo.addRect({ scale: 100, z: -10, color })`，或 `mo.setBackgroundColor('#0d1224')`。
- 正交投影与深度无关：`cameraMoveTo({z})` 和 `dollyZoom` **没有视觉效果**；缩放用 `cameraMoveTo({ zoom: 1.5, duration: 1 })`（zoom>1 放大）。
- 透视相机：`usePerspectiveCamera()`（fov 60、z=8.66，纵向视野与正交 10 单位对齐），此时 `z` 位移 / `fov` / `dollyZoom({fov})` 才有效。
- 元素出了 x∈[-8.9, 8.9] / y∈[-5, 5] 就会被画面裁掉。规划坐标时留边距。

---

## 3. 时间轴与动画参数

### 3.1 时序参数（所有动画方法共用）

| 参数 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `t` | number \| string | 省略 = 接在末尾 | 绝对秒数，或 gsap 位置串 `'<'` `'+=0.4'` `'<0.5'` `'>-0.5'` `'1.5'` `'title+=0.3'` |
| `duration` | number | `0.5` | 秒 |
| `ease` | string | `'power2.out'` | 任意 gsap ease，如 `'back.out(1.4)'` `'elastic.out(1, 0.75)'` `'linear'` |

全局默认：`mo.setDefaultDuration(0.5)` / `mo.setDefaultEase('power2.out')` / `mo.setFont(...)` / `mo.setFontSize(1)` / `mo.setLineWidth(0.02)`。

动画第一参**必须是 options 对象**：`obj.fadeIn({ t: 1 })`；`obj.fadeIn(1)` 不成立。

```js
obj.moveTo({ x: 2, t: 1.0 });                  // 绝对秒
obj.fadeIn({ t: '<' });                        // 与上一条动画同起点
obj.fadeOut({ t: '+=0.4' });                   // 上一条结束后 0.4s
obj.scale(1.2, { t: 'intro+=0.5' });           // 相对 marker 'intro' 后 0.5s
box.moveTo({ y: 1, t: '<0.5', duration: 0.4 });// 上一条起点后 0.5s
```

### 3.2 时间轴行为

- **省略 `t` = 接在时间轴末尾**（append），不是从 0 开始。要让动画可控，每个动画都显式给 `t`。
- 对象一 `add*` 就可见。想让它在某刻才出现，用 `fadeIn` / `grow`（开头会先隐藏）或 `hide({ t: 0 })`。
- `mo.addMarker(name, t)`：在时间点 `t` 打标签（重名追加 `2,3…`），导出时写入 `${name}.json`。
- `mo.pause(duration)`：在时间轴当前位置插一段空白停顿。
- 视频时长 = 最后一条动画的结束时间。

### 3.3 语义区分

- `moveTo` 补间到绝对坐标；`setPos` 瞬时设位置。
- `scale(s)` 补间到**绝对** scale 值，不是乘倍数；`scaleTo(s)` 同义。
- `setColor` 瞬切颜色；`changeColor(color, {t})` 过渡。
- `rotate([x,y,z])` 补间到绝对角度（度），不是相对增量。

---

## 4. `add*` 工厂（全局 `mo.addXxx`）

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
| `addCurve(pts, params)` | **必须 3 个点**（二次贝塞尔），否则抛 `the number of points must be 3` | — | `LineObject` |
| `addArc(startAngle, endAngle, radius=1, params)` | 弧度制角度 | — | `LineObject` |
| `addPoint(params)` / `addPoints(positions, params)` | 点 / 点云，`pointSize` | — | `GeometryObject` |
| `addText(text, params)` | `font, fontSize, color, letterSpacing, anchor, centerTextVertically, ccw` | fontSize 1 | `TextObject` |
| `addTextOutline(text, params)` | 同上 + `lineWidth` | — | `TextObject` |
| `addText3D(text, params)` | 立体文字 | — | `TextObject` |
| `addTex(tex, params)` | MathJax / LaTeX 数学排版（见 6.4） | — | `TexObject` |
| `addImage(file, params)` | `filter:'linear'\|'nearest'`，路径**相对场景文件目录** | 随图 | `SceneObject` |
| `addVideo(file, params)` | 同上 | — | `SceneObject` |
| `addGrid(params)` | `size` 或 `sizeX,sizeY`（旧 `gridSize` 已废弃） | — | `SceneObject` |
| `addAxes2D(params)` | `{xRange:[-4,4], yRange:[-4,4], tickIntervalX, tickIntervalY, showTicks, showTickLabels}` | — | `GroupObject` |
| `addAxes3D(params)` | `showAxisX/Y/Z` | — | `Axes3DObject` |
| `addCube/addSphere/addCylinder/addCone/addTorus/addPyramid/addCapsule…` | 3D 基本体，`lighting: true` 才吃光 | — | `SceneObject` |
| `add3DModel(url, params)` | 相对路径的 `.obj` / gltf 模型 | — | `GeometryObject` |
| `addFrustum(params)` | `fov, aspect, near, far`，可 `changeFov(fov, params)` | — | `FrustumObject` |
| `addGlitch(params)` | 故障特效（全屏后处理 pass），`{ duration=0.2, t }` | — | — |
| `setClipRect(params)` | 给当前对象/根挂裁剪矩形，`{x,y,width,height}`，对整棵子树生效 | — | 自身 |

**旧签名兼容（仓库里有老示例在用，都能跑）**：
- `addLine({ from, to, ...params })`、`addArrow({ from, to, ...params })`：`from`/`to` 可以是数组或 `{x,y,z}`。
- `addArrow(p1, p2, params)` 内部就是 `addPolyline([p1, p2], { ...params, arrowEnd: true })`；`addDoubleArrow` 额外置 `arrowStart: true`。
- `addGrid` 的旧字段 `gridSize` 仍生效：`size = params.size || params.gridSize || 10`；`sizeX/sizeY` 优先。`addGrid` 网格默认躺在 xz 平面（rotation.x = π/2，即 y=0 的水平面），当 2D 用要配 `rx:0` 或 `rz:90`。
- `addAxes3D(params)` 返回的 `Axes3DObject` 有 `.axisX` `.axisY` `.axisZ` 三个子对象，可单独做动画（`a.axisZ.grow2({t})`）；`params` 支持 `xRange/yRange/zRange` 等。
- `addImage` 支持 `.svg`：额外认 `color`（给 SVG 染色）与 `ccw`；栅格图认 `filter: 'linear'|'nearest'`、`opacity`。
- 颜色处处可传 `'#rrggbb'`、CSS 颜色名（`'red'` `'yellow'`）、数字 `0xrrggbb`（`rasterization.js` 用数字拼颜色）。

**公共 Transform 字段**（所有 `add*` 都认）：`x, y, z, rx, ry, rz, sx, sy, sz, position:[x,y,z], scale:number, parent:SceneObject, anchor, billboarding, autoResize`。

`anchor` 取值 `'left'|'right'|'top'|'bottom'|'topLeft'|'topRight'|'bottomLeft'|'bottomRight'|[x,y,z]`，**已实测对 `addText` 生效**，其他对象按需测试。默认居中。

**公共 BasicMaterial 字段**：`color, opacity, wireframe, lighting, doubleSided, flatShading, lineWidth, showPoints, pointSize, dashed`。

**子元素写法**：组对象也有同名 `add*` 方法，与 `mo.addXxx({ parent: g })` 等价。

```js
const g = mo.addGroup({ x: 0, y: 1 });
g.addRect({ width: 1, height: 1, color: '#3b82f6' });  // 坐标相对组原点
g.addText('标签', { fontSize: 0.4 });
```

---

## 5. 对象动画方法（所有对象都有）

- `moveTo({x,y,z,duration,ease,t})` / `setPos([x,y,z], params)` / `scale(s, params)` / `scaleX/Y/Z(s, params)` / `scaleTo(s, params)` / `scaleXTo/YTo/ZTo` / `fadeIn(params)` / `fadeOut(params)`（等价 `changeOpacity(0)`）/ `changeOpacity(opacity, params)` / `changeColor(color, params)`（过渡）/ `setColor(color, params)`（瞬切）/ `rotate([rx?,ry?,rz?], params)` / `rotateX/Y/Z(deg, params)` / `rotateTo(rx, ry, rz, params)` / `rotateXTo/YTo/ZTo` / `spinning({duration, …})` / `rotateIn({axis, rotation, duration})` / `grow(params)` / `grow2(params)` / `grow3({t})` / `shrink(params)` / `pulse(params)` / `flying({t, duration})` / `reveal(params)` `revealL/R/U/D` / `conceal(params)` `concealL/R/U/D` / `wipeIn({direction, …})` / `shake2D({shakes, strength, duration})` / `show({t})` / `hide({t})` / `clone()`。

`moveTo` 可带**任意 Transform 字段**：`x,y,z,position,sx,sy,sz,scale,rx,ry,rz` 一起补间（例：`moveTo({ position: [0,0,-0.1], scale: 4, ease: 'expo.in', t: 2, duration: 0.4 })`）。`scaleX/Y` 只改对应轴，常用于分步压扁/拉伸（`view-transformation.js`）。

逐个说明（均经源码核实）：

- **`grow`**：从 scale 0 长到 1，`duration` 可配 ease；开始时 `visible=false`。
- **`grow2`**：固定 `elastic.out(1, 0.75)` 弹入，约 0.5s；开始时隐藏。
- **`grow3({t})`**：固定 `elastic.out(1, 0.2)`、1.0s 弹入，不隐藏（靠 from 补间）。标题卡标配。
- **`reveal`/`conceal`**：`direction` 取 `'up'`（默认）`|'down'|'left'|'right'`，裁剪面 + 位移做"揭幕/收幕"；reveal 结束后清掉 clippingPlanes。
- **`wipeIn`**：方向参数名是 **`direction`**（默认 `'right'`），取值 `'up'|'down'|'left'|'right'`；写 `dir` 会被静默忽略。适合下划线 / 进度条。
- **`pulse`**：scale 到 ×1.1 再回来（yoyo），`duration` 内部折半（传 0.5 实际 0.25×2）。
- **`shrink`**：缩到 0 后 `visible=false`。
- **`shake2D({shakes=50, strength=0.2, duration, t})`**：抖动，自动回原位。对象上可调，`mo.shake2D()` / `mo.moveTo()` 作用于整个根。
- **`spinning({t, duration=5, repeat, ease='none', x=2π, y=-2π})`**：持续旋转（3D 球/环常用）。
- **`rotateIn({axis='z'|'x'|'y', rotation=360, duration, t, ease})`**：从旋转 + scale≈0 转入。
- **`flying({t, duration=5})`**：缓慢飘动（背景粒子/图标用，配 `opacity:0.3` 和 `z:-1`）。
- **`grow2`/`grow3`/`grow` 之后还能接 `changeOpacity` / `moveTo` 等**，它们是独立时间轴条目。
- **`show({t})` / `hide({t})`**：只切 `visible`，不动透明度（`show` 的 duration 默认 0.001s，瞬时）。

---

## 6. 组 / 文本 / 线 / Tex 专有 API

### 6.1 GroupObject

- `explode2D({speed='1s', minRotation, maxRotation, minRadius, maxRadius, minScale, maxScale, stagger, duration, t})`：子元素四散。
- `implode2D(params)`：反向聚合。
- `flyIn(params)`：子元素飞入。
- 组上 `fadeOut` / `changeOpacity` / `fadeIn` 对整组生效（递归所有子材质）。

### 6.2 TextObject

- `changeText(func, {from=0, to=1, duration, ease, t})`：把 `from→to` 数值补间送进 `func(val)`，返回文本替换显示。计数器 `v => v.toFixed(0)`；也可以不看数值看进度 `(t) => ...`（`opening.js` 用 `t` 当 0–1 进度刷随机符号）。
- `typeText({t, duration?, interval=0.1, cursorBlinkSpeed=1, cursorBlinkCount=3})`：打字机，逐字显隐（**interval 单位是秒**，0.1s/字）；传 `duration` 会用 `duration/字数` 反算 interval；`cursorBlinkCount` 设 0 不要光标。
- `transformText(to, {type:'transform'|'crossfade', reverse?, …})`：两段文本间逐字变换（会克隆一个新对象，原 `this.object3D` 换成新对象）。
- `setText(text, {t, duration})`：立即切文本；旧名 `updateText(text, params)` 是 `setText` 的废弃别名。
- 文本也接受通用 Transform 字段：`scale` / `fontSize` 二选一都行（`scale: 0.5` 等价缩放；仓库示例大量用 `scale`），`position` 可替代 `x/y/z`。

### 6.3 LineObject / GeometryObject

- `moveVert(i, [x,y,z?], params)` / `moveVerts([...], params)` / `updateVert` / `updateVerts`：逐顶点补间。
- `setVert(i, pos, t)` / `setVerts(positions, t)`：瞬时设顶点。
- `drawLine(params)`：沿折线顺序画出（逐段显隐）。
- `GeometryObject.getVerts(cb)` / `moveVerts(positions, params)`。

### 6.4 TexObject（MathJax）

- `addTex('\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}', { fontSize: 1.2, color: '#f8fafc' })`
- `transformTexTo(to, {type, reverse, duration, t})` / `transformTexFrom(from, …)` / `setTex(tex, t)` / `clone()`。`type` 默认 `'transform'`，`'crossfade'` 做交叉淡化。注意：`transformTexTo` 可传字符串（重复调用会逐次链式变形，如 `formula-transform-2.js`）。
- **颜色宏**：tex 里可用 `\red{x}` `\green{x}` `\blue{x}` `\yellow{x}` `\cyan{x}` `\magenta{x}` `\white{x}`（源码里统一换成 `\textcolor{...}`），如 `\\frac{\\yellow{y'}}{\\yellow{y}}`。
- `tex` 是 MathJax 字符串，JS 里反斜杠双写；矩阵换行写 `\\\\`，`String.raw` 模板字符串可避免转义地狱。不含中文，普通文案别塞进 `addTex`。

---

## 7. 相机与全局控制

- `cameraMoveTo({x, y, z, zoom, fov, lookAt:{x,y,z}, duration, ease, t})`；`lookAt` 传 `[x,y,z]` 或 `{x,y,z}`（`fov.js` 用数组）。
  - 正交相机：`x/y` 平移视野，**`zoom` 缩放**（>1 放大，<1 缩小），`z` 无效，`lookAt` 无意义
  - 透视相机：`z` 位移改透视大小，`fov` 可补间，`camera.dollyZoom({fov, duration})` 仅透视相机生效（链式可 `mo.camera.dollyZoom({fov:10}).dollyZoom({fov:90})`）
- `usePerspectiveCamera()` / `useOrthographicCamera()`：切换主相机（`import { usePerspectiveCamera } from 'movy'`）
- `fadeOutAll({duration, t})` / `hideAll({t})`：根下所有对象批量淡出 / 隐藏（全根，不是局部）
- `setBackgroundColor(color)`；`setResolution(w,h)`；`setFPS(fps)`；`enableBloom()`；`enableMotionBlur({samples})`；`addFog()`；`addPointLight` / `addDirectionalLight`
- `enableBloom()`：辉光后处理；`addGlitch({duration=0.2, t})`：故障闪屏特效（`opening.js` 用多次调用来做字幕抖动）
- `shake2D(params)` / `moveTo(params)` 作为全局函数时作用于整个场景根（`mo.shake2D({t, duration})`）
- 随机：`setSeed(v)` / `random(min,max)` / `randomInt(min,max)` / `generateRandomString(n)`
- `document.createElement('canvas')` 可用（场景在浏览器里跑，`rasterization.js` 用 canvas 画图后 `getImageData` 生成像素数据）

---

## 8. 字体与文字

movy 的文字用 three.js `FontLoader` 加载**字形 JSON** 逐字生成几何体（不是浏览器排字），因此：

1. 字体必须在 `assets/fonts/` 里存在同名 JSON，否则编译期 `throw "Invalid font name: xxx"`。**font 值区分大小写**。
2. **每个字独立找字体**：按 `font` 逗号列表顺序依次查 `font.glyphs[char]`，命中即用；整条链都缺时用**最后一个字体**的 `?` 顶替 —— 静默替换，不报错、不警告。

### 8.1 可用字体（12 个）

| `font` 名 | 内容 / 用途 |
| --- | --- |
| `en`（默认链首位） | 拉丁字母、数字、常用符号（Roboto） |
| `zh`（默认链次位） | 常用汉字 + 少数标点（思源黑体 regular 子集） |
| `SourceHanSansSCBold` | 正文 / 字幕 / 标签首选（bold 子集） |
| `SourceHanSansSCHeavy` | 更粗的强调（heavy 子集） |
| `FusionPixelFont12px` | 像素风中文字体（子集） |
| `PangMenZhengDaoBiaoTiTi` | 标题体，标题卡标配（子集） |
| `gdh` | 站酷高端黑，中文正文备选（子集） |
| `FiraCode` | 等宽代码，含 `「」` |
| `code` | 等宽拉丁（Consolas） |
| `condensed` | 窄体拉丁（Roboto Condensed） |
| `math` | 数学符号（`→ ← ↑ ↓` 只有它和 FiraCode 有） |
| `arcade` | 像素英文字体 |

默认 `font = 'en,zh'`、`fontSize = 1.0`、`letterSpacing = 0`。中文子集字体是 3000+ 常用字子集，生僻字 / 异体字可能没有。

### 8.2 缺字表（12 个字库全量扫描结果）

**任何字体都没有（写了必然变 `?`）**：

```
、 ？ ； 『 』 〈 〉 ～      （全角顿号、问号、分号、双引号、书名号变体、全角波浪）
```

**只在个别字体里有**：

| 字符 | 有它的字体 | 结论 |
| --- | --- | --- |
| `「` `」` | 仅 `FiraCode` | 中文链想用得写 `'zh,FiraCode'`，最好直接用 ASCII 引号 |
| `→` `←` `↑` `↓` | `math`, `FiraCode` | 含箭头的句子 `font` 必须 `'en,zh,math'` |
| `²` `³` | en/code/condensed/fira（zh 没有） | 默认 `'en,zh'` 已覆盖 |
| `× ÷ ± ≥ ≤ ≠ ≈ √ π ° ∑ ∫ ∞` | en/code/math/condensed/fira | 多数默认链覆盖，`√ ∫` 需 `math` |
| `—` `…` `·` | 全字体都有（含中文子集） | 放心用 |

**中文子集里安全的全角标点**：`。 ， ！ ： （ ） 《 》 【 】 — … ·`

**规则**：中文文案别用 `？ 、 ； 「 」 『 』 〈 〉 ～`，改用 ASCII `?` `,` `;` 或空格 / 破折号 / 圆括号。

```js
const BOLD = 'SourceHanSansSCBold';
g.addText('中点是 11：11 比 17 小，答案在右半区。', { font: BOLD });          // 全角冒号是安全的
g.addText('n → n/2 → n/4 → … → 1', { font: 'en,zh,math' });                 // 含箭头 → 补 math
g.addText('Binary Search · 每一步砍掉一半', { font: 'en,zh' });             // 中英混排
```

### 8.3 字号经验值（1080p、viewportHeight=10）

| 元素 | `fontSize` |
| --- | --- |
| 大标题 | 1.6 – 2.0 |
| 副标题 / 段落标题 | 0.8 – 0.95 |
| 正文 / 大号说明 | 0.5 – 0.6 |
| 底部字幕 | 0.45 – 0.52 |
| 方块数字 / 小标签 | 0.3 – 0.44 |
| 角标 / 署名 | 0.28 – 0.32 |

`PangMenZhengDaoBiaoTiTi` 同字号看起来比 `SourceHanSansSCBold` 大一圈。

---

## 9. 必须遵守的规则（踩过的坑）

1. **`fadeOut()` 之后不能再 `fadeIn()`**：淡出会把 `visible` 置 false，且 `fadeIn` 以当下 opacity（0）为终值，从 0 补到 0，永远看不见且不报错。恢复必须两条并用：`obj.show({ t }); obj.changeOpacity(1, { t, duration: 0.4 });`。只想临时隐藏就用 `changeOpacity(0.02, { t })`，之后 `changeOpacity(1, { t })` 即可恢复（不触发 visible=false）。
2. **正交相机下 `cameraMoveTo({ z })` 不缩放**。缩放用 `zoom`；透视效果先 `usePerspectiveCamera()`。
3. **`wipeIn` / `reveal` / `conceal` 的方向参数是 `direction`，不是 `dir`**。写 `dir` 不报错但被忽略。
4. **中文全角 `？ 、 ； 「 」 『 』 〈 〉 ～` 会静默变成 `?`**。含 `→ ← ↑ ↓` 或数学符号的文本，`font` 链带 `math`。
5. **不给 `t` 的动画接在时间轴末尾**，不是从 0 开始。每个动画显式给 `t`。
6. **对象一 `add*` 就可见**。要"某刻才出现"，用 `fadeIn` / `grow` 或 `hide({ t: 0 })`。
7. **命名易错**：
   - `addText` 用 `fontSize`（不是 `fontsize` / `size`）
   - `addRect` 圆角是 `radius`，`addCircle` 半径也是 `radius`，`addRectOutline` 线宽是 `lineWidth`
   - `addCurve` 只能传 3 个点
   - `addLine` 支持 `addLine([[x,y],…], params)` 与 `addLine(p1, p2, params)` 两种签名
   - 动画第一参是 options 对象，不是秒数
   - 旋转用**角度**（度），如 `rotateX(90)`
   - 颜色传 `'#rrggbb'` 字符串；透明一律用 `opacity`，`color` 里写 `rgba()` 无效
   - `addTex` 的 `tex` 反斜杠双写：`'\\frac{a}{b}'`
   - `addImage` / `add3DModel` 路径相对**场景文件目录**，写错静默 404 / 加载失败
   - 3D 基本体不带 `lighting: true` 不会吃光，可能一片黑
   - 没有 `mo.run()`
8. **`fadeOutAll()` / `hideAll()` 作用于根下所有对象**，包括刚创建的下一段。换场清场要写在"下一段创建之前"，别当局部隐藏用。
9. **marker 时间要按动画实际完成时间算**：交错入场 `2.6 + i*0.06` 的最后一盏到 2.6 + (n-1)*0.06 + duration 才完成，章节切换时间不能早于它。
10. **视频时长 = 最后一条动画的结束时间**（末尾 `fadeOut` 的 `t + duration` 也算进去），别留一截空白尾巴。

---

## 10. 示例场景（全部来自本仓库 `src/examples/`，均可直接运行）

### 10.1 完整讲解动画模板：binary-search（约 18 秒，中文讲解）

这份脚本演示了常用骨架：调色板 + 字体常量、marker 章节、标题卡、组内相对坐标、交错入场、`changeColor` 状态强调、`say()` 字幕、区间括号、小结卡。

```js
// binary-search.js —— 约 18 秒中文讲解
import * as mo from 'movy';

const C = {
  bg: '#0d1224',
  base: '#3b82f6',
  accent: '#f59e0b',
  hit: '#22c55e',
  dim: '#475569',
  ink: '#0b1224',
  caption: '#f1f5ff',
  muted: '#94a3b8',
  line: '#243049',
  sub: '#93a7ff',
};

const TITLE_FONT = 'PangMenZhengDaoBiaoTiTi';
const BOLD = 'SourceHanSansSCBold';
const CAPTION_Y = -4.12;

const ARR = [2, 5, 8, 11, 14, 17, 20, 23];
const TARGET = 17;
const N = ARR.length;
const SLOT_X = (i) => (i - (N - 1) / 2) * 1.35;
const BASE_Y = 0.55;
const BOX_W = 0.95;
const BOX_H = 0.95;

mo.addMarker('title', 0);
mo.addMarker('array', 2.6);
mo.addMarker('probe', 6.4);
mo.addMarker('right-half', 8.2);
mo.addMarker('found', 12.0);
mo.addMarker('summary', 14.6);

mo.addRect({ scale: 100, z: -10, color: C.bg });

// ---------------------------------------------------------------------------
// 1. 标题卡 (0s - 2.5s)
// ---------------------------------------------------------------------------
const title = mo.addGroup();
title
  .addText('二分查找', { font: TITLE_FONT, fontSize: 1.9, color: '#f8fafc', y: 0.95 })
  .grow3({ t: 0 });
title.addRect({ width: 2.4, height: 0.055, color: C.accent, y: -0.5 }).wipeIn({ t: 0.45, duration: 0.5 });
title
  .addText('Binary Search · 每一步砍掉一半', { font: 'en,zh', fontSize: 0.52, color: C.sub, y: -1.25 })
  .fadeIn({ t: 0.75, duration: 0.6 });
title.fadeOut({ t: 2.35, duration: 0.5 });

// ---------------------------------------------------------------------------
// 2. 数组入场 (2.6s)
// ---------------------------------------------------------------------------
const boxes = ARR.map((v, i) => {
  const g = mo.addGroup({ x: SLOT_X(i), y: BASE_Y });
  const rect = g.addRect({ width: BOX_W, height: BOX_H, radius: 0.14, color: C.base });
  g.addText(String(v), { font: 'en', fontSize: 0.44, color: '#ffffff' });
  return { v, g, rect };
});
boxes.forEach((b, i) => b.g.grow({ t: 2.6 + i * 0.06, duration: 0.45, ease: 'back.out(1.4)' }));

say('有序数组里找 17：先看正中间的数。', 3.2, 6.2);

// 目标提示：在数组下方标出要找的数字
const targetTag = mo.addGroup({ y: BASE_Y - 1.15 });
targetTag.addRect({ width: 2.3, height: 0.52, radius: 0.14, color: C.muted });
targetTag.addText('目标 17', { font: BOLD, fontSize: 0.32, color: C.ink });
targetTag.fadeIn({ t: 3.4, duration: 0.3 });
targetTag.fadeOut({ t: 13.6, duration: 0.3 });

// ---------------------------------------------------------------------------
// 3. 第一轮：中点是 11 (6.4s)
// ---------------------------------------------------------------------------
const mid1 = 3; // 值 11
liftBox(boxes[mid1], 6.4);
boxes[mid1].rect.changeColor(C.accent, { t: 6.4, duration: 0.3 });
tag(boxes[mid1], '中点', 6.5, 8.0);
say('中点是 11：11 比 17 小，答案在右半区。', 6.2, 8.4);

// 左半区变暗
boxes.forEach((b, i) => {
  if (i <= mid1) b.g.changeOpacity(0.25, { t: 8.0, duration: 0.35 });
});
boxes[mid1].g.moveTo({ y: BASE_Y, t: 8.0, duration: 0.3, ease: 'power2.out' });
boxes[mid1].rect.changeColor(C.dim, { t: 8.0, duration: 0.3 });

// ---------------------------------------------------------------------------
// 4. 第二轮：右半区中点 17 (8.2s)
// ---------------------------------------------------------------------------
const mid2 = 5; // 值 17
liftBox(boxes[mid2], 8.6);
boxes[mid2].rect.changeColor(C.accent, { t: 8.6, duration: 0.3 });
tag(boxes[mid2], '中点', 8.7, 10.2);
say('右半区的中点是 17：正好命中！', 9.6, 12.0);

bracket(SLOT_X(mid2) - 0.62, SLOT_X(N - 1) + 0.62, C.accent, '只需再查这一半', 8.3, 11.9);
boxes[mid2].g.pulse({ t: 10.6, duration: 0.5 });

// 命中：变色 + 弹一下 + 清理其他元素
boxes[mid2].rect.changeColor(C.hit, { t: 11.0, duration: 0.35 });
boxes[mid2].g.moveTo({ y: BASE_Y, t: 11.6, duration: 0.35, ease: 'power2.out' });
boxes.forEach((b, i) => {
  if (i !== mid2) b.g.fadeOut({ t: 12.4 + Math.abs(i - mid2) * 0.04, duration: 0.4 });
});
boxes[mid2].g.fadeOut({ t: 14.2, duration: 0.4 });

// ---------------------------------------------------------------------------
// 5. 小结卡 (14.6s -> end)
// ---------------------------------------------------------------------------
say('每一步砍掉一半，8 个数最多查 3 次。', 14.6, 17.4);

const sum = mo.addGroup();
sum
  .addText('为什么快', { font: TITLE_FONT, fontSize: 0.9, color: '#f8fafc', y: 1.9 })
  .fadeIn({ t: 14.8, duration: 0.4 });
sum.addText('每轮比较后，搜索区间大约缩小一半', { font: BOLD, fontSize: 0.44, color: C.muted, y: 0.95 }).fadeIn({ t: 15.1, duration: 0.4 });
// 箭头 → 只存在于 math / fira 字体，font 回退链里必须带上 math
sum
  .addText('n → n/2 → n/4 → … → 1', { font: 'en,zh,math', fontSize: 0.72, color: C.sub, y: 0 })
  .fadeIn({ t: 15.4, duration: 0.45 });
sum
  .addText('时间复杂度 O(log n)', { font: BOLD, fontSize: 0.56, color: C.hit, y: -1.1 })
  .fadeIn({ t: 15.9, duration: 0.45 });
sum
  .addText('made with movy.js', { font: 'en', fontSize: 0.3, color: C.dim, y: -3.3 })
  .fadeIn({ t: 16.6, duration: 0.4 });
sum.fadeOut({ t: 17.8, duration: 0.4 });

// ---------------------------------------------------------------------------
// 辅助函数
// ---------------------------------------------------------------------------

/** 底部字幕：统一字体、位置和淡入淡出时间。 */
function say(text, t, end) {
  const c = mo.addText(text, { font: BOLD, fontSize: 0.5, color: C.caption, y: CAPTION_Y });
  c.fadeIn({ t, duration: 0.3 });
  c.fadeOut({ t: end, duration: 0.3 });
  return c;
}

/** 把柱子 / 方块临时抬高，突出「当前考察对象」。 */
function liftBox(box, t, lift = 0.55, duration = 0.4) {
  box.g.moveTo({ y: BASE_Y + lift, duration, ease: 'power2.out', t });
  box.g.pulse({ t: t + duration, duration: 0.4 });
}

/** 挂在方块顶部的小标签，随方块一起升降。 */
function tag(box, text, tIn, tOut) {
  const g = box.g.addGroup({ y: BOX_H / 2 + 0.42 });
  g.addRect({ width: 1.3, height: 0.48, radius: 0.14, color: C.accent });
  g.addText(text, { font: BOLD, fontSize: 0.3, color: C.ink });
  g.fadeIn({ t: tIn, duration: 0.26 });
  g.fadeOut({ t: tOut, duration: 0.24 });
  return g;
}

/** 区间括号：两端竖线 + 底部横线 + 说明文字。 */
function bracket(x0, x1, color, text, tIn, tOut) {
  const y = -1.55;
  const cx = (x0 + x1) / 2;
  const g = mo.addGroup();
  g.addLine(
    [
      [x0, y + 0.16],
      [x0, y],
      [x1, y],
      [x1, y + 0.16],
    ],
    { lineWidth: 0.05, color }
  );
  g.addText(text, { font: BOLD, fontSize: 0.3, color, x: cx, y: y - 0.36 });
  g.fadeIn({ t: tIn, duration: 0.3 });
  g.fadeOut({ t: tOut, duration: 0.3 });
  return g;
}
```

---

### 10.2 仓库示例（demo/ 复杂场景 + basic/ 单一 API + vfx/）

**先看这几个，覆盖最全**：
- **算法讲解 / 中文长视频**：`demo/quick-sort.js`（41 秒，9 个 marker，分区重排 + 基准柱 + 分治高亮，是二分查找模板的"进阶完整版"）
- **3D 模型 + 矩阵 + 分屏**：`demo/computer-graphics/view-transformation.js`、`perspective-projection.js`、`fov.js`
- **特效 / 片头**：`demo/opening.js`（爆炸/聚合/glitch/bloom）、`demo/movy-logo.js`、`demo/rasterization.js`
- **循环布局**：`demo/prime-numbers.js`、`demo/symmetric-crypto.js`、`demo/line-chart.js`

**API → 示例 覆盖索引**：

| 特性 / API | 看哪个示例 |
| --- | --- |
| 标题卡 grow3 + wipeIn 下划线 | `demo/quick-sort.js`、`demo/opening.js`、10.1 |
| 组内相对坐标、整组 moveTo | `demo/quick-sort.js`（liftPivot/tagPivot）、10.1 |
| 变透明→瞬移→淡入（regroup） | `demo/quick-sort.js`（changeOpacity(0)+setPos+show+changeOpacity(1)） |
| 分屏、裁剪 setClipRect | `view-transformation.js`（两侧剖分）、`basic/clip-rect.js` |
| add3DModel + getVerts + moveVerts | `view-transformation.js`、`basic/draw-points.js` |
| addAxes3D（含 .axisZ） | `view-transformation.js`、`fov.js`、`perspective-projection.js` |
| addFrustum + changeFov | `fov.js` |
| addArc | `fov.js` |
| addPolygonOutline + moveVert | `perspective-projection.js` |
| addLine 折线 drawLine | `quick-sort.js`(`bracket`)、`line-chart.js`、`basic/draw-line.js` |
| addPolyline + drawLine | `line-chart.js` |
| addArrow | `line-chart.js`、`fov.js`、`basic/arrow.js` |
| addDoubleArrow | 无示例（等价 addArrow 加 arrowStart:true） |
| reveal({direction}) | `line-chart.js`（刻度）、`basic/hello-movy.js` |
| addTex + transformTexTo + 颜色宏 | `perspective-projection.js`、`view-transformation.js`、`basic/formula-transform*.js`、`basic/matrix.js` |
| changeText 计数器 | `fov.js`（fov 数字）、`opening.js`（随机字符） |
| typeText 打字机 | `basic/type-text.js` |
| transformText 文本变形 | `basic/transform-text.js` |
| addText3D / addTextOutline | `basic/text-3d.js`、`basic/text-outline.js` |
| explode2D / implode2D / flying | `opening.js`、`movy-logo.js` |
| enableBloom / addGlitch | `opening.js`、`movy-logo.js` |
| flyIn | `opening.js`（direction 'down'）、`basic/text-3d.js` |
| rotateIn | `perspective-projection.js` |
| spinning | `basic/3d-geometry.js` |
| shake2D（对象级 / 根级） | `movy-logo.js`、`opening.js`、`vfx/shake.js` |
| 透视相机 + dollyZoom | `basic/dolly-zoom.js` |
| cameraMoveTo 全程 / lookAt | `line-chart.js`、`fov.js` |
| addAxes2D | `basic/axes-2d.js` |
| addGrid（旧 gridSize / parent） | `rasterization.js`、`prime-numbers.js`、`view-transformation.js` |
| addImage（png / svg / color / ccw） | `symmetric-crypto.js`、`movy-logo.js`、`line-chart.js` |
| mo.random / setSeed | `opening.js`、`line-chart.js` |
| pause | `symmetric-crypto.js`、`view-transformation.js` |
| addPoints / moveVerts | `basic/add-points.js` |
| scaleXTo / scaleTo 链式 | `basic/scaling.js` |
| document.createElement('canvas') + getImageData | `rasterization.js` |
| 循环批量 add + parent 参数 | `prime-numbers.js`、`rasterization.js` |

---

#### `src/examples/demo/quick-sort.js` — 最复杂：分区重排（变透明→瞬移→淡入）、基准柱标签、分治高亮

覆盖/要点：addMarker / 背景 addRect / addGroup / grow3 / wipeIn / grow / pulse / changeColor / changeOpacity / setPos 整组瞬移 / show / setColor / moveTo / addLine 折线 / addRectOutline / fadeOut / 交错入场 / 辅助函数 say/tagPivot/regroup/dimMany/markDone/bracket

```js
import * as mo from 'movy';

/**
 * 快速排序 Quick Sort — 用 movy 的几何图形 + 动画 API 做的一段中文讲解视频（约 41 秒）。
 *
 * 叙事：标题 -> 数组入场 -> 取首元素 5 为基准 -> 小的放左、大的放右 -> 5 归位（分而治之）
 *       -> 左半 [2,1,3,4] 递归 -> 右半 [8,9,7,6] 递归 -> 全部有序 -> 复杂度小结。
 */

const C = {
  bg: '#0d1224',
  base: '#3b82f6',
  pivot: '#f59e0b',
  small: '#34d399',
  large: '#fb7185',
  done: '#22c55e',
  ink: '#0b1224',
  caption: '#f1f5ff',
  muted: '#94a3b8',
  dim: '#64748b',
  line: '#243049',
  accent: '#93a7ff',
};

const N = 9;
const INITIAL = [5, 2, 8, 1, 9, 3, 7, 4, 6];
const SLOT_X = (i) => (i - (N - 1) / 2) * 1.22;
const BASE_Y = -1.95;
const PIVOT_LIFT = 0.55;
const BAR_W = 0.86;
const BAR_H = (v) => 0.38 + v * 0.32;
const CAPTION_Y = -4.12;
const FONT = 'SourceHanSansSCBold,en';

mo.addMarker('title', 0);
mo.addMarker('array', 4);
mo.addMarker('pivot', 9.2);
mo.addMarker('partition', 13.5);
mo.addMarker('divide', 19.7);
mo.addMarker('left', 23.2);
mo.addMarker('right', 27.5);
mo.addMarker('done', 32.9);
mo.addMarker('summary', 36.8);

mo.addRect({ scale: 100, z: -10, color: C.bg });

// ---------------------------------------------------------------------------
// 标题卡 (0s - 3.6s)
// ---------------------------------------------------------------------------
const titleGroup = mo.addGroup();
titleGroup
  .addText('快速排序', { font: 'PangMenZhengDaoBiaoTiTi', fontSize: 1.9, color: '#f8fafc', y: 0.95 })
  .grow3({ t: 0 });
titleGroup
  .addRect({ width: 2.4, height: 0.055, color: C.pivot, y: -0.5 })
  .wipeIn({ t: 0.45, duration: 0.5 });
titleGroup
  .addText('Quick Sort · 分而治之', { font: 'en,zh', fontSize: 0.55, color: C.accent, y: -1.25 })
  .fadeIn({ t: 0.75, duration: 0.6 });
titleGroup.fadeOut({ t: 3.1, duration: 0.55 });

// ---------------------------------------------------------------------------
// 数组入场 (4.0s)
// ---------------------------------------------------------------------------
const floorLine = mo.addRect({ width: 11.6, height: 0.035, y: BASE_Y - 0.03, color: C.line });
floorLine.wipeIn({ t: 3.9, duration: 0.6 });

const bars = INITIAL.map((v, i) => {
  const g = mo.addGroup({ x: SLOT_X(i), y: BASE_Y });
  const h = BAR_H(v);
  const rect = g.addRect({ width: BAR_W, height: h, y: h / 2, radius: 0.08, color: C.base });
  g.addText(String(v), { font: 'en', fontSize: 0.5, color: C.ink, y: h - 0.44 });
  return { v, g, rect, h };
});
const byVal = {};
bars.forEach((b) => (byVal[b.v] = b));

bars.forEach((b, i) => b.g.grow({ t: 4.0 + i * 0.07, duration: 0.5, ease: 'back.out(1.4)' }));

say('给定一个无序数组，把它从小到大排好。', 4.6, 8.9);

// ---------------------------------------------------------------------------
// 第一轮：基准 = 5 (9.2s)
// ---------------------------------------------------------------------------
liftPivot(byVal[5], 9.2);
tagPivot(byVal[5], '基准', 9.4, 13.42);
say('选第一个数 5 作为基准（pivot）。', 9.2, 11.9);

[2, 1, 3, 4].forEach((v) => byVal[v].rect.changeColor(C.small, { t: 12.0, duration: 0.35 }));
[8, 9, 7, 6].forEach((v) => byVal[v].rect.changeColor(C.large, { t: 12.0, duration: 0.35 }));
say('比 5 小的放到左边，比 5 大的放到右边。', 12.0, 16.2);

// 重新分组：淡出 -> 就位 -> 淡入（5 归位并落回基线）
regroup(
  [
    { v: 2, slot: 0 },
    { v: 1, slot: 1, color: C.base },
    { v: 3, slot: 2, color: C.base },
    { v: 4, slot: 3, color: C.base },
    { v: 5, slot: 4, color: C.done },
    { v: 8, slot: 5, color: C.base },
    { v: 9, slot: 6, color: C.base },
    { v: 7, slot: 7, color: C.base },
    { v: 6, slot: 8, color: C.base },
  ],
  13.5
);
place(['2', '1', '3', '4', '5', '8', '9', '7', '6'], 0);

say('基准 5 归位：左边都比它小，右边都比它大。', 16.4, 19.3);

bracket(SLOT_X(0) - 0.55, SLOT_X(3) + 0.55, C.small, '都比 5 小', 16.6, 19.4);
bracket(SLOT_X(5) - 0.55, SLOT_X(8) + 0.55, C.large, '都比 5 大', 16.6, 19.4);

// ---------------------------------------------------------------------------
// 分而治之 (19.7s)
// ---------------------------------------------------------------------------
say('把大问题拆成两个更小的问题：分而治之。', 19.9, 22.9);
focusOutline(SLOT_X(1.5), 4.7, C.small, 19.7, 22.9);
focusOutline(SLOT_X(6.5), 4.7, C.large, 19.7, 22.9);
byVal[5].g.pulse({ t: 20.0, duration: 0.5 });

// ---------------------------------------------------------------------------
// 左半部分 [2,1,3,4] (23.2s)
// ---------------------------------------------------------------------------
say('左半部分：选 2 作基准，同样分区归位。', 23.2, 27.4);
dimMany([5, 8, 9, 7, 6], 0.22, 23.2);

liftPivot(byVal[2], 23.4);
tagPivot(byVal[2], '基准', 23.6, 24.82);
byVal[1].rect.changeColor(C.small, { t: 24.2, duration: 0.3 });
byVal[3].rect.changeColor(C.large, { t: 24.2, duration: 0.3 });
byVal[4].rect.changeColor(C.large, { t: 24.2, duration: 0.3 });

// [2,1,3,4] -> [1,2,3,4]
regroup(
  [
    { v: 1, slot: 0, color: C.done },
    { v: 2, slot: 1, color: C.done },
    { v: 3, slot: 2, color: C.base },
    { v: 4, slot: 3, color: C.base },
  ],
  24.9
);
place(['1', '2', '3', '4', '5', '8', '9', '7', '6'], 0);

// 剩下 [3,4]：选 3 作基准，4 比它大，已经在右边
liftPivot(byVal[3], 26.3);
tagPivot(byVal[3], '基准', 26.42, 27.05);
markDone(byVal[3], 27.0);
markDone(byVal[4], 27.0);

// ---------------------------------------------------------------------------
// 右半部分 [8,9,7,6] (27.5s)
// ---------------------------------------------------------------------------
say('右半部分：选 8 作基准，重复同样的操作。', 27.5, 32.9);
dimMany([1, 2, 3, 4], 0.22, 27.7);
dimMany([8, 9, 7, 6], 1, 27.7);

liftPivot(byVal[8], 27.8);
tagPivot(byVal[8], '基准', 27.95, 28.98);
byVal[7].rect.changeColor(C.small, { t: 28.5, duration: 0.3 });
byVal[6].rect.changeColor(C.small, { t: 28.5, duration: 0.3 });
byVal[9].rect.changeColor(C.large, { t: 28.5, duration: 0.3 });

// [8,9,7,6] -> [7,6,8,9]
regroup(
  [
    { v: 7, slot: 5, color: C.base },
    { v: 6, slot: 6, color: C.base },
    { v: 8, slot: 7, color: C.done },
    { v: 9, slot: 8, color: C.done },
  ],
  29.1
);
place(['1', '2', '3', '4', '5', '7', '6', '8', '9'], 0);

// 剩下 [7,6]：选 7 作基准，6 更小，放到左边
liftPivot(byVal[7], 30.45);
tagPivot(byVal[7], '基准', 30.58, 31.12);
byVal[6].rect.changeColor(C.small, { t: 31.0, duration: 0.3 });

regroup(
  [
    { v: 6, slot: 5, color: C.done },
    { v: 7, slot: 6, color: C.done },
  ],
  31.25
);
place(['1', '2', '3', '4', '5', '6', '7', '8', '9'], 0);
dimMany([1, 2, 3, 4, 5, 6, 7, 8, 9], 1, 32.5);

// ---------------------------------------------------------------------------
// 全部有序 (32.9s)
// ---------------------------------------------------------------------------
say('所有元素归位，数组从小到大排好！', 32.9, 35.9);
bars.forEach((b, i) => b.g.pulse({ t: 33.0 + i * 0.05, duration: 0.35 }));

// ---------------------------------------------------------------------------
// 收尾：复杂度小结 (36.0s -> end)
// ---------------------------------------------------------------------------
bars.forEach((b, i) => b.g.fadeOut({ t: 36.0 + i * 0.03, duration: 0.45 }));
floorLine.fadeOut({ t: 36.0, duration: 0.4 });

const endGroup = mo.addGroup();
endGroup
  .addText('快速排序', { font: 'PangMenZhengDaoBiaoTiTi', fontSize: 0.95, color: '#f8fafc', y: 1.8 })
  .fadeIn({ t: 36.8, duration: 0.45 });
endGroup.addRect({ width: 0.03, height: 2.0, y: 0.1, color: C.line }).fadeIn({ t: 37.0, duration: 0.4 });
endGroup
  .addText('平均', { font: 'SourceHanSansSCBold', fontSize: 0.46, color: C.muted, x: -3.2, y: 0.85 })
  .fadeIn({ t: 37.1, duration: 0.4 });
endGroup
  .addText('O(n log n)', { font: 'en', fontSize: 0.86, color: C.small, x: -3.2, y: -0.45 })
  .fadeIn({ t: 37.4, duration: 0.45 });
endGroup
  .addText('最坏', { font: 'SourceHanSansSCBold', fontSize: 0.46, color: C.muted, x: 3.2, y: 0.85 })
  .fadeIn({ t: 37.5, duration: 0.4 });
endGroup
  .addText('O(n²)', { font: 'en', fontSize: 0.86, color: C.large, x: 3.2, y: -0.45 })
  .fadeIn({ t: 37.8, duration: 0.45 });
endGroup
  .addText('分而治之 · 用代码做讲解视频', { font: FONT, fontSize: 0.42, color: '#cbd5e1', y: -2.45 })
  .fadeIn({ t: 38.4, duration: 0.45 });
endGroup
  .addText('made with movy.js', { font: 'en', fontSize: 0.32, color: C.dim, y: -3.55 })
  .fadeIn({ t: 38.8, duration: 0.45 });
endGroup.fadeOut({ t: 40.2, duration: 0.55 });

// ---------------------------------------------------------------------------
// 辅助函数
// ---------------------------------------------------------------------------
function say(text, t, end) {
  const c = mo.addText(text, { font: FONT, fontSize: 0.52, color: C.caption, y: CAPTION_Y });
  c.fadeIn({ t, duration: 0.35 });
  c.fadeOut({ t: end, duration: 0.3 });
}

function liftPivot(bar, t, duration = 0.45) {
  bar.g.moveTo({ y: BASE_Y + PIVOT_LIFT, duration, ease: 'power2.out', t });
  bar.rect.changeColor(C.pivot, { t, duration: 0.3 });
}

/** 「基准」标签挂在基准柱的组上，随柱子升降；位于柱顶上方 0.52。 */
function tagPivot(bar, text, tIn, tOut) {
  const tag = bar.g.addGroup({ y: bar.h + 0.52 });
  tag.addRect({ width: 1.5, height: 0.6, radius: 0.16, color: C.pivot });
  tag.addText(text, { font: 'SourceHanSansSCBold', fontSize: 0.36, color: C.ink });
  tag.fadeIn({ t: tIn, duration: 0.28 });
  tag.fadeOut({ t: tOut, duration: 0.25 });
}

/**
 * 分区重排：短暂淡出 -> 瞬移到新槽位并复位颜色 -> 淡入。
 * 避免柱子横向穿越时的相互遮挡，视觉上干净利落。
 */
function regroup(moves, t) {
  const fadeOut = 0.22;
  const gap = 0.1;
  const fadeIn = 0.32;
  moves.forEach(({ v, slot, color }) => {
    const b = byVal[v];
    b.g.changeOpacity(0, { t, duration: fadeOut, ease: 'power1.in' });
    b.g.setPos([SLOT_X(slot), BASE_Y, 0], { t: t + fadeOut + gap });
    b.g.show({ t: t + fadeOut + gap });
    b.g.changeOpacity(1, { t: t + fadeOut + gap, duration: fadeIn, ease: 'power1.out' });
    if (color) b.rect.setColor(color, { t: t + fadeOut + gap });
  });
}

/** 断言式记录：当前槽位顺序（仅用于脚本可读性，不影响画面）。 */
function place(values, _startSlot) {
  void values;
}

function bracket(x0, x1, color, text, tIn, tOut) {
  const y = -2.35;
  const cx = (x0 + x1) / 2;
  const g = mo.addGroup();
  g.addLine(
    [
      [x0, y + 0.14, 0.05],
      [x0, y, 0.05],
      [x1, y, 0.05],
      [x1, y + 0.14, 0.05],
    ],
    { lineWidth: 0.045, color }
  );
  g.addText(text, { font: 'SourceHanSansSCBold', fontSize: 0.34, color, x: cx, y: y - 0.42 });
  g.fadeIn({ t: tIn, duration: 0.35 });
  g.fadeOut({ t: tOut, duration: 0.3 });
  return g;
}

function focusOutline(cx, width, color, tIn, tOut) {
  const o = mo.addRectOutline({ x: cx, y: -0.5, width, height: 3.75, lineWidth: 0.05, color });
  o.fadeIn({ t: tIn, duration: 0.4 });
  o.fadeOut({ t: tOut, duration: 0.4 });
}

function dimMany(values, opacity, t) {
  values.forEach((v) => byVal[v].g.changeOpacity(opacity, { t, duration: 0.4 }));
}

function markDone(bar, t) {
  bar.rect.changeColor(C.done, { t, duration: 0.35 });
  bar.g.moveTo({ y: BASE_Y, t, duration: 0.35, ease: 'power2.out' });
}
```

#### `src/examples/demo/computer-graphics/view-transformation.js` — 3D 模型 + 矩阵投影 + 分屏对比（最硬核的 3D/数学示例）

覆盖/要点：setDefaultDuration/Ease / setClipRect / addAxes3D / add3DModel + getVerts 改顶点 / moveVerts / addGrid(旧 gridSize) / pause / addRectOutline.drawLine / addTex / addGroup.show().moveTo({sx,sy}) / addImage.grow / scaleX/scaleY 逐轴补间 / 相对时间 "<" "<0.5"

```js
import * as mo from "movy";

mo.setDefaultDuration(1);
mo.setDefaultEase("power2.inOut");

const n = 2;
const f = 10;
const P = [
  [n, 0, 0, 0],
  [0, n, 0, 0],
  [0, 0, -(f + n) / (f - n), -(2 * f * n) / (f - n)],
  [0, 0, -1, 0],
];

const teapotGroup = mo.addGroup();
teapotGroup.setClipRect({ width: 9.5, height: 9.5 });
teapotGroup.addAxes3D();

const teapot = teapotGroup
  .add3DModel("teapot.obj", {
    wireframe: true,
    pointSize: 0.01,
    autoResize: false,
    sx: 2,
    sy: 2,
    sz: -1,
  })
  .getVerts((verts) => {
    // Update verts
    verts.forEach((v) => {
      v[1] -= 1.25;
      v[2] -= 4;
    });

    const verts2 = [];
    verts.forEach((v) => {
      const pt1 = [[v[0]], [v[1]], [v[2]], [1]];
      const pt2 = matMult(P, pt1);
      const x1 = pt2[0] / pt2[3];
      const y1 = pt2[1] / pt2[3];
      const z1 = pt2[2] / pt2[3];
      verts2.push([x1, y1, z1]);
    });

    teapot.addGrid({ scale: 0.5, gridSize: 40, color: "#606060" });

    mo.addMarker("show");
    teapot.moveVerts(verts2, { duration: 0 });
    mo.pause(0.5);
    // teapot.wipeIn();

    teapotGroup
      .addRectOutline({
        width: 2 * 2,
        height: 2 * 2,
        z: 10,
        color: "yellow",
        lineWidth: 0.03,
      })
      .drawLine({ duration: 1 });
    teapotGroup
      .addTex("-1", { x: -2, z: 10, scale: 0.3, color: "yellow" })
      .fadeIn({ t: "<0.5" });
    teapotGroup
      .addTex("1", { x: 2, z: 10, scale: 0.3, color: "yellow" })
      .fadeIn({ t: "<0.1" });
    teapotGroup
      .addTex("-1", { y: -2, z: 10, scale: 0.3, color: "yellow" })
      .fadeIn({ t: "<0.1" });
    teapotGroup
      .addTex("1", { y: 2, z: 10, scale: 0.3, color: "yellow" })
      .fadeIn({ t: "<0.1" });

    mo.addMarker("screen");
    teapotGroup.moveTo({ x: -4 });
    const screenGroup = mo.addGroup({ x: 4 });
    screenGroup.addImage("images/monitor.png", { scale: 5, z: -10 }).grow({
      duration: 1,
      t: "<",
      ease: "power2.inOut",
    });
    const tmp = mo
      .addGroup({
        z: 10,
        x: -4,
      })
      .show()
      .moveTo({ x: 4, y: 0.42, sx: 1.5, sy: 0.95 });

    const yellowBorder = tmp.addRectOutline({
      color: "yellow",
      width: 4,
      height: 4,
      lineWidth: 0.03,
    });

    const screenInner = screenGroup.addGroup({
      y: 0.42,
      sx: 1.5,
      sy: 0.95,
    });
    screenInner.setClipRect({ width: 4, height: 4 });
    const teapot2 = screenInner.add3DModel("teapot.obj", {
      wireframe: true,
      pointSize: 0.01,
      autoResize: false,
      sx: 2,
      sy: 2,
      sz: -1,
    });
    teapot2.moveVerts(verts2, { duration: 0 });
    yellowBorder.fadeOut({ duration: 0.5, ease: "power2.out" });
    teapot2.fadeIn({ duration: 1, ease: "power2.in", t: "<" });

    mo.addMarker("scale");
    mo.setDefaultDuration(2);
    teapot.scaleX(1);
    teapot.scaleY(1.5, { t: "<" });
    teapot2.scaleX(1, { t: "<" });
    teapot2.scaleY(1.5, { t: "<" });
    teapot.scaleX(2);
    teapot.scaleY(2, { t: "<" });
    teapot2.scaleX(2, { t: "<" });
    teapot2.scaleY(2, { t: "<" });

    mo.addMarker("zoom");
    teapot
      .addRect({
        color: "#303030",
        width: 4,
        height: 4 / 1.5,
        lineWidth: 0.1,
        z: 10,
      })
      .fadeIn();

    mo.setDefaultDuration(3);
    teapot.scaleX(1);
    teapot.scaleY(1.5, { t: "<" });
    teapot2.scaleX(1, { t: "<" });
    teapot2.scaleY(1.5, { t: "<" });

    mo.addMarker("tblr");
    mo.setDefaultDuration(0.5);
    teapot.scaleX(2);
    teapot.scaleY(2, { t: "<" });
    teapot2.scaleX(2, { t: "<" });
    teapot2.scaleY(2, { t: "<" });

    teapotGroup
      .addRectOutline({
        width: 4 * 2,
        height: 2.667 * 2,
        z: 10,
        color: "red",
        lineWidth: 0.03,
      })
      .drawLine({ duration: 1 });
    teapotGroup
      .addTex("l", { x: -4, z: 10, scale: 0.4, color: "red" })
      .fadeIn({ t: "<0.5" });
    teapotGroup
      .addTex("r", { x: 4, z: 10, scale: 0.4, color: "red" })
      .fadeIn({ t: "<0.1" });
    teapotGroup
      .addTex("b", { y: -2.667, z: 10, scale: 0.4, color: "red" })
      .fadeIn({ t: "<0.1" });
    teapotGroup
      .addTex("t", { y: 2.667, z: 10, scale: 0.4, color: "red" })
      .fadeIn({ t: "<0.1" });

    mo.addMarker("mat");
    screenGroup.fadeOut();
    const mat = mo
      .addTex(
        String.raw`
        \begin{bmatrix}
        \frac{2}{r-l} &  & \frac{r+l}{r-l} &  \\
         & \frac{2}{t-b} & \frac{t+b}{t-b} & \\
         &  & 1 &  \\
         &  &  & 1
        \end{bmatrix}`,
        { scale: 0.35, x: 4.5 }
      )
      .fadeIn({ t: "<0.2", duration: 1 });
    mo.setDefaultDuration(2);
    teapot.scaleX(1);
    teapot.scaleY(1.5, { t: "<" });
    teapot2.scaleX(1, { t: "<" });
    teapot2.scaleY(1.5, { t: "<" });

    mo.addMarker("mat2");
    mat.transformTexTo(
      String.raw`
        \begin{bmatrix}
        \frac{2n}{r-l} &  & \frac{r+l}{r-l} & \\
         & \frac{2n}{t-b} & \frac{t+b}{t-b} & \\
         &  & -\frac{f+n}{f-n} & -\frac{2fn}{f-n} \\
         &  & -1 &
        \end{bmatrix}`,
      { duration: 2 }
    );
  });

function matMult(a, b) {
  const c = [];
  for (let i = 0; i < a.length; i++) {
    c[i] = [];
    for (let j = 0; j < b[0].length; j++) {
      let sum = 0;
      for (let k = 0; k < a[0].length; k++) {
        sum += a[i][k] * b[k][j];
      }
      c[i][j] = sum;
    }
  }
  return c;
}
```

#### `src/examples/demo/computer-graphics/perspective-projection.js` — 透视投影 + 相似三角形 + 公式逐帧变换

覆盖/要点：add3DModel 两次 / grow2 / rotateIn / addAxes3D / addPolygonOutline + drawLine + moveVert 顶点变形 / addLine.drawLine / addTex 里的 \yellow \red 着色 / transformTexTo type:crossfade / billboarding / addRectOutline.drawLine / addGroup({rx,ry,scale})

```js
import * as mo from 'movy';

mo.addMarker();
const near = 1.5;
const P = [5, 3];
const Pp = [near, (P[1] * near) / P[0]];
const textScale = 0.3;
const textMargin = textScale * 1.2;

// define points
const points = new Map();
points.set('A', [0, 0]);
points.set("P'", Pp);
points.set('B', [near, 0]);
points.set('P', [P[0], P[1]]);
points.set('C', [P[0], 0]);

const g = mo.addGroup({
  scale: 1.25,
  y: -1.5,
  rx: 20,
  ry: 45,
  // scale: 2,
  // position: [-p[0] * 0.5 * 2, -p[1] * 0.5 * 2],
});
g.add3DModel('model/camera.obj', {
  scale: 1.2,
  x: -0.8,
  color: 'lightblue',
}).grow2({ t: '<0.2' });

g.add3DModel('model/tree.obj', {
  color: '#42692f',
  position: [P[0], P[1] * 0.5, 0],
  scale: P[1],
}).rotateIn({ axis: 'y', t: '<0.2', duration: 1.5 });
const projectionPlane = g
  .addRect({
    sx: 2.5,
    sy: 2.5,
    sz: 0.1,
    ry: 90,
    position: [near, 2.5 * 0.1, 0],
    opacity: 0.1,
  })
  .fadeIn({ ease: 'linear', t: '<1' });
g.addAxes3D({ ry: -90, zRange: [-6, 4] }).fadeIn({
  t: '<',
  ease: 'linear',
  t: '<0.2',
});

// Project P to P'
addLetter('P');
g.addLine(P, [0, 0, 0], { lineWidth: 0.04 }).drawLine();
addLetter("P'");

g.add3DModel('model/tree.obj', {
  color: '#42692f',
  position: [Pp[0], Pp[1] * 0.5, 0],
  sx: 0.5,
  sy: Pp[1],
  sz: Pp[1],
}).grow({ t: '<0.2', ease: 'power4.out' });

// Zoom in
mo.pause(0);
mo.addMarker();
g.moveTo({
  x: -2,
  y: -2,
  duration: 3,
  rx: 0,
  ry: 0,
  rz: 0,
  scale: 1.5,
  ease: 'power1.inOut',
});

// Show similar triangles
mo.addMarker();
const triOutline = g
  .addPolygonOutline([points.get('A'), points.get('B'), points.get("P'")], {
    z: 5,
    lineWidth: 0.1,
  })
  .drawLine()
  .moveVert(1, points.get('C'), { t: '<1', duration: 1 })
  .moveVert(2, points.get('P'), { t: '<', duration: 1 });

// Show A/B/C
mo.addMarker();
triOutline.fadeOut();
['A', 'B', 'C'].forEach((letter) => {
  addLetter(letter, '<', 5);
});
// BP' / CP
const formula = mo.addGroup({ scale: 0.4, x: -5, y: 2 });
const t = formula.addTex("\\frac{\\yellow{BP'}}{\\yellow{CP}}").fadeIn();
const BPp = g
  .addLine(points.get('B'), points.get("P'"), {
    lineWidth: 0.05,
    color: 'yellow',
    z: 1,
  })
  .drawLine({
    t: '<',
  });
const CP = g
  .addLine(points.get('C'), points.get('P'), {
    lineWidth: 0.05,
    color: 'yellow',
    z: 1,
  })
  .drawLine({
    t: '<',
  });

// = AB' / AC
t.transformTexTo("\\frac{\\yellow{BP'}}{\\yellow{CP}}=\\frac{\\red{AB}}{\\red{AC}}", { t: '<1' });
const AB = g
  .addLine(points.get('A'), points.get('B'), {
    lineWidth: 0.05,
    color: 'red',
    y: 0.05,
    z: 1,
  })
  .drawLine({
    t: '<',
    duration: 1,
  });
const AC = g
  .addLine(points.get('A'), points.get('C'), {
    lineWidth: 0.05,
    color: 'red',
    y: -0.05,
    z: 1,
  })
  .drawLine({
    t: '<',
    duration: 1,
  });

mo.addMarker();
// Fadeout highlights
BPp.fadeOut();
CP.fadeOut({ t: '<' });
AB.fadeOut({ t: '<' });
AC.fadeOut({ t: '<' });

// BP' => y'
t.transformTexTo("\\frac{\\yellow{y'}}{\\yellow{CP}}=\\frac{\\red{AB}}{\\red{AC}}", {
  t: '<1',
});
g.addTex("←y'→", {
  position: [near + 0.1, Pp[1] * 0.5, 1],
  scale: 0.17,
  rz: 90,
  color: 'yellow',
}).grow({ t: '<' });

mo.addMarker();
// CP => y'
t.transformTexTo("\\frac{\\yellow{y'}}{\\yellow{y}}=\\frac{\\red{AB}}{\\red{AC}}", { t: '<1' });
g.addTex(String.raw`\longleftarrow \>\>\>\> y \>\>\>\>  \longrightarrow`, {
  position: [P[0] + 0.1, P[1] * 0.5, 1],
  scale: textScale,
  rz: 90,
  color: 'yellow',
}).grow({ t: '<' });

mo.addMarker();
// AB => n
t.transformTexTo("\\frac{\\yellow{y'}}{\\yellow{y}}=\\frac{\\red{n}}{\\red{AC}}", {
  t: '<1',
  type: 'crossfade',
});
g.addTex('←n→', {
  position: [near / 2, -0.35],
  color: 'red',
  scale: 0.25,
}).grow({ t: '<' });

mo.addMarker();
// AC => -z
t.transformTexTo("\\frac{\\yellow{y'}}{\\yellow{y}}=-\\frac{\\red{n}}{\\red{z}}", { t: '<1' });
g.addTex('\\longleftarrow\\qquad -z \\qquad\\longrightarrow', {
  position: [P[0] * 0.5, -0.65, 1],
  color: 'red',
  scale: 0.34,
}).grow({ t: '<' });

mo.addMarker();
// move x to right side
t.transformTexTo("\\yellow{y'}=-\\frac{\\red{n}\\cdot \\yellow{y}}{\\red{z}}", {
  t: '<1',
});

mo.addMarker();
mo.addRectOutline({
  x: -5,
  y: 2,
  width: 4,
  height: 2,
  lineWidth: 0.05,
  color: 'red',
}).drawLine({ duration: 1, ease: 'power2.inOut' });

// ------------------------------------------------------------
function addLetter(letter, t, z = 0) {
  let [x, y] = points.get(letter);
  if (y === 0) {
    y -= textMargin;
  } else {
    y += textMargin;
  }
  return g
    .addTex(letter, {
      position: [x, y, z],
      scale: textScale,
      billboarding: true,
    })
    .grow({
      t,
    });
}
```

#### `src/examples/demo/computer-graphics/fov.js` — 视锥（Frustum）与 fov 数值补间

覆盖/要点：addFrustum + changeFov / changeText 计数器 (i)=>`fov=${Math.round(i)}` with from/to / cameraMoveTo lookAt + x/y/z / addArc / addPolygonOutline / addArrow / addGrid rz + scale / a.axisZ.grow2 / addLine 3D 点 / billboarding

```js
import * as mo from 'movy';

const near = 3;
const width = 0.41421356237 * 2 * near;
const height = 0.41421356237 * 2 * near;

mo.addMarker('border');
mo.setDefaultDuration(1);
mo.setDefaultEase('power2.inOut');

mo.add3DModel('model/camera.obj', { z: 1, ry: 90, color: 'lightblue', scale: 1.5 });
const a = mo.addAxes3D({ position: [0, 0, -near], zRange: [-6, 6] });

mo.add3DModel('model/teapot.obj', { z: -6, scale: 5.5, color: 'lightgray' });
const frustum = mo.addFrustum({ near, far: 8 });

mo.cameraMoveTo({ x: 10, y: near, z: 10, lookAt: [0, 0, -near], duration: 2 });

const highlightGroup = mo.addGroup();
highlightGroup
  .addRectOutline({
    z: -near,
    width,
    height,
    lineWidth: 0.05,
    color: 'yellow',
  })
  .drawLine({ t: '>-0.5' });

highlightGroup
  .addTex('l', {
    x: -width * 0.7,
    scale: 0.5,
    color: 'yellow',
    z: -near + 0.1,
    billboarding: true,
  })
  .fadeIn({
    t: '<0.5',
  });
highlightGroup
  .addTex('r', {
    x: width * 0.7,
    scale: 0.5,
    color: 'yellow',
    z: -near + 0.1,
    billboarding: true,
  })
  .fadeIn({
    t: '<0.1',
  });
highlightGroup
  .addTex('b', {
    y: -height * 0.7,
    scale: 0.5,
    color: 'yellow',
    z: -near + 0.1,
    billboarding: true,
  })
  .fadeIn({
    t: '<0.1',
  });
highlightGroup
  .addTex('t', {
    y: height * 0.7,
    scale: 0.5,
    color: 'yellow',
    z: -near + 0.1,
    billboarding: true,
  })
  .fadeIn({
    t: '<0.1',
  });

mo.addMarker('fov');
highlightGroup.fadeOut({ duration: 0.5 });
mo.cameraMoveTo({
  x: 10,
  y: 0,
  z: -near,
  lookAt: [0, 0, -near],
  duration: 1.5,
  t: '<',
});
const grid = mo.addGrid({ rz: 90, gridSize: 50, color: '#303030', scale: 0.5 }).fadeIn({
  t: '<',
});
a.axisZ.grow2({ duration: 1, t: '<1' });

mo.setDefaultDuration(0.5);
const arc = mo
  .addArc(-45 * 0.5, 45 * 0.5, 0.6, {
    x: 10,
    ry: 90,
    lineWidth: 0.025,
    color: 'red',
  })
  .drawLine();
const fovText = mo
  .addText('fov=45', {
    billboarding: true,
    x: 10,
    z: -1.75,
    color: 'red',
    scale: 0.4,
    font: 'math',
  })
  .fadeIn({ t: '<0.25' });

mo.addMarker('fov2');
mo.setDefaultDuration(2);
frustum.changeFov(90);
fovText.changeText((i) => `fov=${Math.round(i)}`, {
  from: 45,
  to: 90,
  t: '<',
});
arc.scaleY(2.3, { t: '<' });

frustum.changeFov(45);
fovText.changeText((i) => `fov=${Math.round(i)}`, {
  from: 90,
  to: 45,
  t: '<',
});
arc.scaleY(1, { t: '<' });

mo.addMarker('calc');
mo.setDefaultDuration(0.5);
arc.fadeOut();
fovText.fadeOut({ t: '<' });

const measureN = mo
  .addTex('\\longleftarrow \\>\\>\\>\\> n \\>\\>\\>\\> \\longrightarrow', {
    billboarding: true,
    z: -near * 0.5,
    y: -0.5,
    scale: 0.3,
    color: 'yellow',
  })
  .grow();
const thinLine = mo.addLine([0, 0.75, 0], [0, -0.75, 0], { color: 'yellow' }).drawLine({
  t: '<0.25',
});

const top = Math.tan((45 * 0.5 * Math.PI) / 180) * near;
const tri = mo
  .addPolygonOutline(
    [
      [0, 0, 0],
      [0, 0, -near],
      [0, top, -near],
    ],
    { lineWidth: 0.05, x: 10, color: 'yellow' }
  )
  .drawLine({ duration: 1, t: '<0.25' });

const arc2 = mo
  .addArc(0, 45 * 0.5, 1, {
    billboarding: true,
    lineWidth: 0.05,
    color: 'yellow',
  })
  .drawLine();
const fovTex = mo
  .addTex('\\frac{fov}{2}', {
    billboarding: true,
    z: -near * 0.5,
    y: 0.25,
    scale: 0.25,
    color: 'yellow',
  })
  .fadeIn({ t: '<0.25' });

mo.addArrow([0, top + 0.6, -near], [0, top, -near], {
  lineWidth: 0.03,
  color: 'yellow',
}).drawLine();

mo.addTex('t=\\tan(\\frac{fov}{2})\\cdot n', {
  billboarding: true,
  z: -near,
  y: top + 1,
  scale: 0.25,
  color: 'yellow',
}).fadeIn({ t: '<0.25' });

tri.fadeOut();
arc2.fadeOut({ t: '<' });
measureN.fadeOut({ t: '<' });
fovTex.fadeOut({ t: '<' });
thinLine.fadeOut({ t: '<' });
grid.fadeOut({ t: '<' });

mo.cameraMoveTo({ x: 10, y: near, z: 10, lookAt: [0, 0, -near], duration: 2 });

mo.addTex('b=-t', {
  billboarding: true,
  z: -near,
  y: -top - 0.5,
  scale: 0.25,
  color: 'yellow',
}).fadeIn({ t: '<0.25' });
mo.addTex('r=-t \\cdot aspect', {
  billboarding: true,
  z: -near,
  x: top + 1.5,
  y: 0.3,
  scale: 0.25,
  color: 'yellow',
}).fadeIn({ t: '<0.25' });
mo.addTex('l=-r', {
  billboarding: true,
  z: -near,
  x: -top,
  y: 0.1,
  scale: 0.25,
  color: 'yellow',
}).fadeIn({ t: '<0.25' });
```

#### `src/examples/demo/opening.js` — 片头：粒子爆散/聚合、图标飞入、故障特效

覆盖/要点：enableBloom / addGlitch / changeText((t)=>...) 随时间刷字符 / explode2D / implode2D / flying / flyIn({direction}) / 全局 shake2D / mo.random / addImage / moveTo elastic / cameraMoveTo z（正交无效）

```js
import * as mo from 'movy';

const SYMBOLS = '.<>?/;\\{}[]()*&^%$#@!';

mo.enableBloom();

const bgRect = mo.addRect({ scale: 100, z: -5, color: '#272727' });

const symbol = mo
  .addText('', { font: 'gdh', scale: 2 })
  .changeText((t) => (t >= 1 ? '' : SYMBOLS[Math.floor(t * 100) % (SYMBOLS.length - 1)]), {
    duration: 3,
    t: '<',
    ease: 'linear',
  });

const icons = addExplodingIcons();
icons.implode2D({ t: '>-0.5' });
symbol.moveTo({ scale: 0.001, t: '<' });

const textParent = mo.addGroup({ scale: 1.5 });
const bracketGroup = textParent.addGroup();
const brackets = bracketGroup.addText('{ }', {
  fontSize: 0.75,
  color: '#ffff00',
  letterSpacing: 0.1,
});
bracketGroup.addText('3', {
  fontSize: 0.75,
  color: '#ffff00',
});
bracketGroup.fadeIn({ t: '<0.4' }).grow3({ t: '<' });
mo.shake2D({ t: '<', duration: 0.5 });

mo.cameraMoveTo({ z: 6, t: '<', duration: 0.2 });
bgRect
  .changeColor('#eb4d4b', {
    t: '<',
    duration: 0.2,
  })
  .changeColor('#f6e58d', {
    t: '>',
    duration: 0.2,
  })
  .changeColor('#272727', {
    t: '>',
    duration: 0.2,
  });

mo.cameraMoveTo({ z: 8, t: '<', duration: 0.2 });
addFlyingIcons();
textParent
  .addText('编程', {
    font: 'gdh',
    x: -10,
  })
  .moveTo({ x: -2, t: '<', ease: 'elastic.out(1, 0.2)' });
textParent
  .addText('分钟', {
    font: 'gdh',
    x: 10,
  })
  .moveTo({ x: 2, t: '<', ease: 'elastic.out(1, 0.2)' });

mo.addText('奇乐编程学院', {
  font: 'gdh',
  fontSize: 0.5,
  letterSpacing: 0.4,
  color: '#efefef',
  position: [0, -3, 0],
}).flyIn({ direction: 'down', t: '<0.2' });

mo.addGlitch({ t: '<-0.2' });
mo.addGlitch({ t: '<0.25' });
mo.addGlitch({ t: '<0.75' });
mo.addGlitch({ t: '<1' });

brackets
  .moveTo({ sx: -1, t: 5 })
  .moveTo({ sx: 1, t: '>' })
  .moveTo({ sx: -1, t: '>1' })
  .moveTo({ sx: 1, t: '>' });

bgRect.changeColor('#000000', { t: 1.8, duration: 0.5 });

// ----------------------------------------------------------------------------
// Helper functions

function addIcons({ opacity = 1.0, z = 0 } = {}) {
  const group = mo.addGroup({ z });
  const images = [
    'images/c.png',
    'images/cpp.png',
    'images/csharp.png',
    'images/css.png',
    'images/go.png',
    'images/haskell.png',
    'images/html.png',
    'images/java.png',
    'images/javascript.png',
    'images/kotlin.png',
    'images/lua.png',
    'images/php.png',
    'images/python.png',
    'images/r.png',
    'images/ruby.png',
    'images/swift.png',
    'images/typescript.png',
  ];
  for (const image of images) {
    group.addImage(image, {
      x: mo.random(-10, 10),
      y: mo.random(-10, 10),
      opacity,
    });
  }
  return group;
}

function addFlyingIcons() {
  return addIcons({ opacity: 0.3, z: -1 }).fadeIn({ t: '<' }).flying({ t: '<', duration: 15 });
}

function addExplodingIcons() {
  return addIcons({ z: -1 }).explode2D({
    t: '<',
    minScale: 1,
    maxScale: 1.2,
    stagger: 0.05,
    minRadius: 3,
    maxRadius: 6,
    minRotation: -4 * Math.PI,
    maxRotation: 4 * Math.PI,
  });
}
```

#### `src/examples/demo/line-chart.js` — 手写折线图：坐标轴、刻度、数据映射、逐段画线

覆盖/要点：addPolyline.drawLine / addArrow.grow2 / reveal({direction}) / addLine({from,to}) 旧签名 / cameraMoveTo 首帧 x,y / addText rz 旋转 / addText scale

```js
import * as mo from 'movy';

// Generate fake data
const data = [];
for (let i = 0; i < 50; i++) {
  data.push([1990 + i, (mo.random(-0.2, 0.2) + Math.sin(i / 5)) * 10 + 10]);
}

addLineChart({
  data,
  labelX: 'Time',
  labelY: 'Stock Price',
  tickIntervalX: 5,
  tickIntervalY: 2,
});

// ---------------------------------------
// Helper function to create a line chart.
// ---------------------------------------
function addLineChart({
  data,
  sizeX = 10,
  sizeY = 6,
  tickIntervalX = 5,
  tickIntervalY = 5,
  labelX = 'Label X',
  labelY = 'Label Y',
} = {}) {
  const xMin = Math.min(...data.map((v) => v[0]));
  const xMax = Math.max(...data.map((v) => v[0]));
  const yMin = Math.min(...data.map((v) => v[1]));
  const yMax = Math.max(...data.map((v) => v[1]));
  const transform = (point) => [
    ((point[0] - xMin) / (xMax - xMin)) * sizeX,
    ((point[1] - yMin) / (yMax - yMin)) * sizeY,
  ];

  mo.cameraMoveTo({
    x: sizeX / 2,
    y: sizeY / 2,
    z: 10,
    duration: 0,
  });
  mo.cameraMoveTo({ z: 8, t: '<', duration: 2 });

  // X ticks
  const numTicksX = Math.floor((xMax - xMin) / tickIntervalX);
  for (let i = 1; i <= numTicksX; i++) {
    const x = xMin + i * tickIntervalX;
    const tickX = transform([x, 0])[0];

    mo.addText(`${x}`, { x: tickX, y: -0.2, scale: 0.2 }).fadeIn({ t: '<' });
    mo.addLine({ from: [tickX, 0], to: [tickX, 0.1], lineWidth: 0.02 }).reveal({
      t: '<',
      direction: 'down',
    });
  }

  // Y ticks
  const numTicksY = Math.floor((yMax - yMin) / tickIntervalY);
  for (let i = 1; i <= numTicksY; i++) {
    const y = yMin + i * tickIntervalY;
    const tickY = transform([0, y])[1];

    mo.addLine({ from: [0, tickY], to: [0.1, tickY], lineWidth: 0.02 }).fadeIn({
      t: '<',
    });
    mo.addText(`${y.toFixed(2)}`, { x: -0.5, y: tickY, scale: 0.2 }).reveal({
      t: '<',
      direction: 'left',
    });
  }

  mo.addArrow({ from: [0, 0, 0], to: [sizeX * 1.1, 0, 0] }).grow2({ t: '<' });
  mo.addArrow({ from: [0, 0, 0], to: [0, sizeY * 1.1, 0] }).grow2({
    t: '<0.1',
  });
  mo.addText(labelX, { scale: 0.3, x: sizeX / 2, y: -0.75 }).reveal({
    direction: 'down',
    t: '<0.1',
  });
  mo.addText(labelY, {
    scale: 0.3,
    y: sizeY / 2,
    x: -1.5,
    rz: Math.PI / 2,
  }).reveal({
    direction: 'left',
    t: '<0.1',
  });

  mo.addPolyline(data.map(transform), {
    lineWidth: 0.05,
    color: 'green',
  }).drawLine({
    t: '<',
    ease: 'power2.inOut',
    duration: 3,
  });
}
```

#### `src/examples/demo/symmetric-crypto.js` — 动态多轮布局（循环里 add + 批量 fadeOut）

覆盖/要点：addImage .svg 带 color/ccw / grow2 / moveTo 复用已有对象（users[i].moveTo）/ addLine({from,to}) / pause / 数组攒对象后批量 fadeOut / z 排序 layering

```js
import * as mo from 'movy';

const rainbowPalette = [
  '#9C4F96',
  '#FF6355',
  '#FBA949',
  '#FAE442',
  '#8BD448',
  '#2AA8F2',
];
const N = 6;
const d = 4;

const positions = [];
const users = [];
const keys = [];
const lines = [];

for (let n = 2; n <= N; n++) {
  positions.length = 0;

  // fade out keys
  for (const key of keys) {
    key.fadeOut({ t: '<' });
  }
  keys.length = 0;

  // fade out lines
  for (const line of lines) {
    line.fadeOut({ t: '<' });
  }
  lines.length = 0;

  const beginAngle = Math.PI / n - Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 + beginAngle;

    positions.push({
      x: Math.cos(angle) * d,
      y: Math.sin(angle) * d,
      z: -0.01,
    });
  }

  positions.forEach((pos, i) => {
    if (i >= users.length) {
      const user = mo.addImage('images/user.png', {
        x: pos.x,
        y: pos.y,
        z: 0.01,
        scale: 1.2,
        t: '<',
      });
      user.grow2({ t: '<' });
      users.push(user);
    } else {
      users[i].moveTo({ x: pos.x, y: pos.y, t: '<' });
    }
  });

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const line = mo.addLine({
        from: positions[i],
        to: positions[j],
        lineWidth: 0.04,
        color: '#9f9f9f',
      });
      line.fadeIn({ t: '<' });
      lines.push(line);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    for (const pos of positions) {
      const key = mo.addImage('images/key.svg', {
        x: pos.x + 1 + i * 0.35,
        y: pos.y + 0.5,
        z: 0.01,
        scale: 0.6,
        color: rainbowPalette[i],
        ccw: false,
      });
      key.fadeIn({ t: '<0.05' });
      keys.push(key);
    }
  }

  mo.pause(1);
}
```

#### `src/examples/demo/movy-logo.js` — logo 动画：双圆合并、弹性位移、粒子爆炸

覆盖/要点：enableBloom / addCircle / moveTo({position, scale, ease}) / shake2D 组级 / changeOpacity / fadeOut / addText / grow2 / addRectOutline addTriangleOutline addCircleOutline / explode2D / pause

```js
import * as mo from 'movy';

const TEXT1_POS = [-1, 0];
const TEXT2_POS = [3, 0];
const DOT_POS = [1.8, -0.6];

mo.enableBloom();

const g = mo.addGroup();
const r1 = g.addCircle({
  scale: 0.1,
  position: [-10, -5],

  color: '#ffff00',
});
const r2 = g.addCircle({
  scale: 0.1,
  position: [10, 5],
});

r1.moveTo({
  position: [0, 0],
  t: 0.5,
  scale: 1.5,
  ease: 'elastic.out(1, 0.75)',
});
r2.moveTo({
  position: [0.1, 0.1, -0.1],
  t: 0.5,
  scale: 1.5,
  ease: 'elastic.out(1, 0.75)',
});

g.shake2D({ t: 0.6 });

addParticle({ t: 0.5 });

r1.changeOpacity(0.3, { t: 2 });
r2.fadeOut({ t: 2 });

r1.moveTo({
  position: TEXT1_POS.concat([-0.1]),
  ease: 'expo.in',
  t: 2,
  duration: 0.4,
  scale: 4,
});
mo.addText('movy', {
  fontSize: 1.5,
  position: TEXT1_POS,
  letterSpacing: 0.02,
}).grow2({ t: '<0.4' });

r1.moveTo({
  position: TEXT2_POS.concat([-0.1]),
  ease: 'expo.in',
  t: 2.4,
  duration: 0.4,
});
mo.addText('js', {
  fontSize: 1.5,
  position: TEXT2_POS,
  color: '#ffff00',
  letterSpacing: 0.02,
}).grow2({
  t: '<0.4',
});

r1.moveTo({ position: DOT_POS, scale: 0.3 });
r1.changeOpacity(1, { t: '<' });

mo.addGlitch({ t: 3.2 });
mo.addGlitch({ t: 3.7 });

mo.pause(1);

function addParticle({ position, t }) {
  const particles = mo.addGroup({ scale: 0.5, position });
  for (let i = 0; i < 3; i++) {
    particles.addRectOutline({ opacity: 0.7, scale: 0.8, lineWidth: 0.05 });
    particles.addTriangleOutline({ opacity: 0.7, scale: 0.8, lineWidth: 0.05 });
    particles.addCircleOutline({ opacity: 0.7, scale: 0.8, lineWidth: 0.05 });
  }
  particles.explode2D({ t });
  particles.fadeOut({ t: '1.5', duration: 1 });
}
```

#### `src/examples/demo/rasterization.js` — 网格光栅化（36×36 像素点）

覆盖/要点：addGrid({gridSize, parent, z, color}) / parent 参数挂组 / addRect({position, color:number, parent}) / 大量 fadeIn 交错 / document.createElement(canvas) + getImageData

```js
import * as mo from 'movy';

const GRID_SIZE = 36;

const group = mo.addGroup({ scale: 9 / GRID_SIZE });

const grid = mo.addGrid({
  gridSize: GRID_SIZE,
  parent: group,
  z: 0.01,
  color: 'darkgray',
});
grid.wipeIn();

let t = 0.5;
const texels = generateTriangleTexture();
for (let i = GRID_SIZE - 1; i >= 0; i--) {
  for (let j = 0; j < GRID_SIZE; j++) {
    if (texels[(i * GRID_SIZE + j) * 4 + 3] > 150) {
      const pixel = mo.addRect({
        position: [j - GRID_SIZE * 0.5 + 0.5, i - GRID_SIZE * 0.5 + 0.5, 0],
        color: ((i * GRID_SIZE + j) / (GRID_SIZE * GRID_SIZE)) * 256 + 0x02a9f7,
        parent: group,
      });
      pixel.fadeIn({ t, duration: 0.25 });
      t += 0.005;
    }
  }
}

function generateTriangleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = GRID_SIZE;
  canvas.height = GRID_SIZE;
  const ctx = canvas.getContext('2d');

  // Draw filled triangle on canvas
  ctx.beginPath();
  ctx.moveTo(Math.floor(0.2 * GRID_SIZE), Math.floor(0.4 * GRID_SIZE));
  ctx.lineTo(Math.floor(0.8 * GRID_SIZE), Math.floor(0.95 * GRID_SIZE));
  ctx.lineTo(Math.floor(0.7 * GRID_SIZE), Math.floor(0.05 * GRID_SIZE));
  ctx.fill();

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return data;
}
```

#### `src/examples/demo/prime-numbers.js` — 素数表：循环生成上百个对象

覆盖/要点：addGroup scale / addText position+scale+font:math / addRectOutline / addRect.fadeIn 相对 t "<0.1" / 嵌套循环

```js
import * as mo from 'movy';

const gridSize = [21, 12];

const group = mo.addGroup({
  scale: 0.75,
});

let num = 1;
for (let i = 1; i < gridSize[1]; i++) {
  for (let j = 1; j < gridSize[0]; j++) {
    const prime = isPrime(num);
    const pos = [-gridSize[0] * 0.5 + j, gridSize[1] * 0.5 - i];

    group.addText(num.toString(), {
      position: pos.concat([0.02]),
      scale: 0.35,
      font: 'math',
      color: prime ? 'black' : 'white',
    });

    group.addRectOutline({ position: pos, lineWidth: 0.02 });

    if (prime) {
      group
        .addRect({
          position: [pos[0], pos[1], -0.1],
          color: 'white',
        })
        .fadeIn({
          t: '<0.1',
        });
    }

    num++;
  }
}

function isPrime(num) {
  for (let i = 2, s = Math.sqrt(num); i <= s; i++) if (num % i === 0) return false;
  return num > 1;
}
```

#### `src/examples/demo/progress-bar.js` — 进度条（注意：dir 是仓库笔误，正确写法是 direction）

覆盖/要点：addRectOutline / addRect.sx + wipeIn({duration}) / addText

```js
import * as mo from 'movy';

const text = 'loading...';
const duration = 4;

const progressBar = mo.addGroup();
progressBar.addRectOutline({
  width: 10,
  z: 0.1,
  lineWidth: 0.08,
});
progressBar.addRect({ sx: 10, color: '#44abda' }).wipeIn({
  dir: 'right',
  duration,
});
progressBar.addText(text, { scale: 0.5 });
```

### 10.3 basic/ 最小示例（19 个，逐个覆盖单一 API）

##### `basic/2d-geometry.js`

```js
import * as mo from 'movy';

mo.addCircle({ position: [2, -3.75] });
mo.addText('mo.addCircle()', { position: [-2, -3.75], scale: 0.3 });

mo.addCircleOutline({ position: [2, -2.25] });
mo.addText('mo.addCircleOutline()', { position: [-2, -2.25], scale: 0.3 });

mo.addTriangle({ position: [2, -0.75] });
mo.addText('mo.addTriangle()', { position: [-2, -0.75], scale: 0.3 });

mo.addTriangleOutline({ position: [2, 0.75] });
mo.addText('mo.addTriangleOutline()', { position: [-2, 0.75], scale: 0.3 });

mo.addRect({ position: [2, 2.25] });
mo.addText('mo.addRect()', { position: [-2, 2.25], scale: 0.3 });

mo.addRectOutline({ position: [2, 3.75] });
mo.addText('mo.addRectOutline()', { position: [-2, 3.75], scale: 0.3 });
```

##### `basic/3d-geometry.js`

```js
import * as mo from 'movy';

mo.addText('Torus', { y: 3.5, scale: 0.5 });

mo.addTorus({ color: 'red', scale: 4 }).spinning({ duration: 5 });
```

##### `basic/add-points.js`

```js
import * as mo from 'movy';

mo.addPoints([
  [-1, -1, 0],
  [-1, 1, 0],
  [1, 1, 0],
  [1, -1, 0],
]).moveVerts([
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
]);
```

##### `basic/arrow.js`

```js
import * as mo from 'movy';

mo.addGrid({ gridSize: 100 });

mo.addArrow([-2, -2], [2, 2], { lineWidth: 0.1 }).drawLine({ duration: 1 });
```

##### `basic/axes-2d.js`

```js
import * as mo from 'movy';

mo.addAxes2D({ xRange: [-1, 4], yRange: [-1, 4], anchor: [1.5, 1.5], scale: 1.15 });
```

##### `basic/clip-rect.js`

```js
import * as mo from 'movy';

const g = mo.addGroup();
g.addCircle({ scale: 4 });
g.setClipRect({ width: 3.5, height: 3.5 });
```

##### `basic/dolly-zoom.js`

```js
import * as mo from 'movy';

mo.setDefaultEase('power2.inOut');
mo.setDefaultDuration(1.5);
mo.usePerspectiveCamera();
mo.cameraMoveTo({ position: [0, 1, 3], lookAt: [0, 0, 0], duration: 0 });
mo.addGrid({ color: '#404040', rx: 0, gridSize: 100, scale: 0.5, y: -1 });

for (let i = -4; i <= 4; i += 1) {
  mo.addSphere({ position: [0, 0, i * 4], scale: 2 });
}

mo.camera.dollyZoom({ fov: 10 }).dollyZoom({ fov: 90 }).dollyZoom({ fov: 10 });
```

##### `basic/draw-line.js`

```js
import * as mo from 'movy';

mo.addGrid();
mo.addLine(
  [
    [-2, -2],
    [2, 2],
  ],
  { lineWidth: 0.1 }
).drawLine();
```

##### `basic/draw-points.js`

```js
import * as mo from 'movy';

mo.add3DModel('model/teapot.obj', { showPoints: true, pointSize: 0.1, scale: 10, color: 'yellow' });
```

##### `basic/eases.js`

```js
import * as mo from 'movy';

mo.addText('ease: "expo.out"', { x: -6, y: -2, fontSize: 0.3 });
mo.addImage('images/black-moon.png', { x: -3, y: -2, scale: 2 }).moveTo({
  x: 5,
  rz: -720,
  duration: 2,
  ease: 'expo.out',
  t: 0,
});

mo.addText('ease: "linear"', { x: -6, y: 2, fontSize: 0.3 });
mo.addImage('images/black-moon.png', { x: -3, y: 2, scale: 2 }).moveTo({
  x: 5,
  rz: -720,
  duration: 1,
  ease: 'linear',
  t: 0,
});

mo.pause(0.5);
```

##### `basic/fonts.js`

```js
import * as mo from 'movy';

const fonts = [
  ['en', 'Hello, World!'],
  ['condensed', 'Hello, World!'],
  ['code', 'Hello, World!'],
  ['math', 'Hello, World!'],
  ['arcade', 'Hello, World!'],
  ['zh', '你好，世界！'],
  ['gdh', '你好，世界！'],
];

const textGroup = mo.addGroup({ scale: 1.25 });

let y = 3;
fonts.forEach(([font, text]) => {
  textGroup.addText(text, {
    color: 'yellow',
    font,
    y,
    scale: 0.5,
  });
  y -= 1;
});
```

##### `basic/formula-transform-2.js`

```js
import * as mo from 'movy';

mo.addTex('a=\\frac{8}{4}')
  .transformTexTo('a=\\frac{2}{1}')
  .transformTexTo('a=2');
```

##### `basic/formula-transform.js`

```js
import * as mo from 'movy';

const t1 = mo.addTex('a+b=c', { scale: 0.5 }).wipeIn({ t: 0 });
const t2 = mo.addTex('\\sqrt{a^2+1}', { scale: 0.5 });
const t3 = mo.addTex('\\begin{bmatrix}d & b\\\\c & a^2\\end{bmatrix}', {
  scale: 0.5,
});

t1.transformTexTo(t2, { t: 2, duration: 2 });
t2.transformTexTo(t3, { t: 4, duration: 2 });
```

##### `basic/matrix.js`

```js
import * as mo from 'movy';

const matrix1 = mo.addTex(
  `
    \\begin{bmatrix}
    a & b & c \\\\
    d & e & f \\\\
    g & h & i
    \\end{bmatrix}
    `,
  { scale: 0.5 },
);

const matrix2 = mo.addTex(
  `
  \\begin{bmatrix}
  \\frac{2n}{r-l} & 0 & 0 & 0 \\\\
  0 & \\frac{2n}{t-b} & 0 & 0 \\\\
  0 & 0 & \\frac{2n}{f-n} & 0 \\\\
  0 & 0 & 0 & 1
  \\end{bmatrix}
  `,
  { scale: 0.5 },
);

matrix1.transformTexTo(matrix2, { t: 1 });
```

##### `basic/scaling.js`

```js
import * as mo from 'movy';

mo.addText('Hello').scaleXTo(2).scaleYTo(2).scaleTo(1);
```

##### `basic/text-3d.js`

```js
import * as mo from 'movy';

mo.usePerspectiveCamera();

mo.addText3D('Hello, Movy!', {
  color: 'yellow',
  font: 'math',
}).flyIn();
```

##### `basic/text-outline.js`

```js
import * as mo from 'movy';

mo.addTextOutline('Hello, Movy!', {
  color: 'yellow',
  font: 'arcade',
  lineWidth: 0.05,
});
```

##### `basic/transform-text.js`

```js
import * as mo from 'movy';

mo.addText('Hello').transformText('Movy', { duration: 1, ease: 'power2.inOut' });
```

##### `basic/type-text.js`

```js
import * as mo from 'movy';

mo.addText('Hello, Movy!', { font: 'code' }).typeText();
```


### 10.4 vfx/ 与 hello-movy

##### `vfx/shake.js`

```js
import * as mo from 'movy';

mo.addRect({ scale: 2 }).shake2D({ t: 0.5 });
```

##### `hello-movy.js`

```js
import * as mo from 'movy';

mo.addText('Hello, Movy!', {
  scale: 1,
  color: 'yellow',
  font: 'en',
}).reveal();
```
