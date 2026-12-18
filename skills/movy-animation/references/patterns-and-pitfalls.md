# 已验证的套路与坑

以下全部经逐帧导出 / 源码核实，不是"可能"。写场景前先扫一遍，能省掉一轮返工。

## 坑 1：`fadeOut()` 之后 `fadeIn()` 恢复不了 ⚠️ 最高频

源码（`src/movy/core.ts` §8 动画原语）：

- `createOpacityAnimation` 在 `opacity == 0` 时会在时间轴末尾追加 `tl.set(obj, { visible: false })`；
- `createFadeInAnimation` 是 `fromTo(material, {opacity:0}, {opacity: initialOpacity})`，而 `initialOpacity` 是**执行那一刻**的 material.opacity —— 已经淡出过就是 0，于是永远从 0 补间到 0，且 `object3d.visible=true` 后依然全透明。

结果：`obj.fadeOut({t:2}); obj.fadeIn({t:5})` 在 t=5 时**什么都看不见**，没有任何报错。

**正确恢复写法**（两条必须同时用）：

```js
// 隐藏了一次之后，想让它重新显示：
obj.show({ t: 5 });                                  // visible = true
obj.changeOpacity(1, { t: 5, duration: 0.4 });       // opacity 0 -> 1
```

- 只 `show()` → 透明度还是 0，看不见。
- 只 `changeOpacity(1)` → `visible` 仍为 false，看不见。
- 连续多轮 显示/隐藏 也按"淡出 → 淡入时 show+changeOpacity"的模式，可反复。

**怎么避开**：如果对象只是临时隐藏，用 `changeOpacity(0.02, {t})` 而不用 `fadeOut()`（不触发 visible=false），后续 `changeOpacity(1,{t})` 即可恢复。或者干脆给"第二轮显示"另 `add` 一个新对象 —— 比修旧对象省事。

## 坑 2：正交相机下 `cameraMoveTo({z})` 不缩放

默认主相机是正交相机（`createOrthographicCamera`，view 高 10 单位、aspect 1920/1080 → 可见 x∈[-8.89,8.89]、y∈[-5,5]，相机在 z=10 看向 -z）。正交投影与深度无关，**`z` 位移和 `dollyZoom` 都没有视觉效果**。

- 要缩放用 `cameraMoveTo({ zoom: 1.5, duration: 1 })`（`zoom > 1` 放大；`zoom < 1` 缩小）。
- 要透视视差先 `usePerspectiveCamera()`（fov 60、z=8.66，纵向视野与正交 10 单位对齐），此时 `dollyZoom({fov})` / `cameraMoveTo({z, fov})` 才有效。
- 坐标系：**y 向上**，所以"在下方"是 y 更小（字幕常在 y=-4.1 左右）。`z` 越大越靠前 —— 背景常规做法 `addRect({scale: 100, z: -10, color})`，或 `setBackgroundColor(color)`。

## 坑 3：`wipeIn` 的方向参数是 `direction`，不是 `dir`

```js
g.addRect({width:2.4, height:0.055, color:C.accent, y:-0.5}).wipeIn({ t:0.45, duration:0.5 });           // 默认 direction:'right'
g.addRect(...).wipeIn({ direction: 'down', t: 1 });   // 可选 'up'|'down'|'left'|'right'
```

仓库自带 `src/examples/demo/progress-bar.js` 里写的是 `dir:` —— 传了也不会报错，但被忽略（退回默认从右扫）。写 `dir` 是无效写法。同理 `reveal`/`conceal` 用的是 `direction`（默认 `'up'`）。

## 坑 4：中文全角标点缺字 → 静默变 `?`

中文字体子集（`zh`、`SourceHanSansSCBold`、`SourceHanSansSCHeavy`、`gdh`、`PangMenZhengDaoBiaoTiTi`、`FusionPixelFont12px`）**都没有** `？、；「」『』〈〉～→←↑↓` 这些全角符号，渲染时逐字找字体链，全缺就渲染最后一个字体的 `?` —— 不报错、不警告，导出后在画面上才看见。

**规则**：中文文案里**不要用全角标点** `？、；`，改用 ASCII `?`、`,`、`;` 或空格/破折号；`「」` 只有 `FiraCode` 有，别依赖；箭头 `→` 只存在于 `math` 和 `fira`，于是写中文含箭头的句子要 `font: 'en,zh,math'`；数学符号 `² × ÷ ± ≥ ≤ ≈ √ π ° ∑ ∫ ∞` 在 `en/code/math/condensed/fira` 有，中文链里也要补 `math`。

完整字体/缺字表见 `fonts-and-text.md`。

## 坑 5：不给 `t` 的动画会"接在时间轴末尾"，不是 0

默认 `t` 省略时 gsap 按顺序拼到 `mainTimeline` 最后 —— 意味着"片头先播 2.5s，然后第 3 个对象才淡入"这类错位。**每个动画显式给 `t`**（绝对秒或 `'<'`/`'+=x'` 串）才可控。

另一个相关点：所有 `add*` 本身是立即创建对象（`visible` 默认 true，除非后续 `fadeIn`/`grow` 之类会先隐藏它）。所以"创建即出现"的对象要自己控制入场时刻：`obj.fadeIn({t})` 前它就已经在产品画面里了（第一帧就可能看到它）。想让对象从某刻才出现，用 `fadeIn`/`grow`（两者开头都会先把对象隐藏）/ 或 `hide({t:0})`。

## 坑 6：`seek` 后播放自动继续；无头下 canvas 读不到像素

只影响你自写校验脚本，`scripts/verify.mjs` 已处理：

- 无头 Chromium 的 WebGL canvas 没开 `preserveDrawingBuffer`，`canvas.toDataURL()` / `getImageData` 全是空白/零像素；只能 CDP `Page.captureScreenshot` 再按 iframe 的 `getBoundingClientRect()` 裁剪。
- 编辑器里 postMessage `{type:'seek', position}` 之后播放会继续推进（`positionChanged` 显示时间在涨），延迟截图会拍到"漂移后"的画面。抓帧期间以 16ms 间隔反复重发 seek 保持帧，截完再停。
- 导出整片不要在页面里 `await window.exportVideo()` 同步等（CDP `Runtime.evaluate` 会超时）；正确操作是 `Browser.setDownloadBehavior({behavior:'allow', downloadPath})` 让文件落盘，轮询文件大小稳定后再取。

## 套路：组内相对坐标 + 子元素随组动

把一组元素塞进 `mo.addGroup({x,y})`，子元素坐标**相对组原点**。好处：`g.moveTo({y})` 一个动作全组一起动（示例里的"抬起方块 + 顶端标签一起升起"就是靠这个）。

```js
const g = mo.addGroup({ x: slotX, y: BASE_Y });
const rect = g.addRect({ width: 0.95, height: 0.95, radius: 0.14, color: C.base });
g.addText('11', { font: 'en', fontSize: 0.44, color: '#fff' });
// 标签挂在方块顶部：相对组坐标，组一抬起标签跟着走
const tag = g.addGroup({ y: 0.48 + 0.42 });
tag.addRect({...}); tag.addText('中点', {...});
g.moveTo({ y: BASE_Y + 0.55, t, duration: 0.4, ease: 'power2.out' });
```

`group.addGroup()` 返回的仍是 `GroupObject`，嵌套层数无硬限制。

## 套路：交错入场（stagger）

gsap 的 stagger 在 movy 里没有直接暴露，手写循环就行：

```js
items.forEach((it, i) => it.g.grow({ t: 2.6 + i * 0.06, duration: 0.45, ease: 'back.out(1.4)' }));
```

反向清理也同理：`fadeOut({ t: 12.4 + Math.abs(i - mid) * 0.04, duration: 0.4 })`。

## 套路：文字/对象入场方式选型

| 场景 | 用什么 |
| --- | --- |
| 大标题弹出 | `grow3({t})`（elastic 弹入 1.0s）；或 `grow2({t})`（elastic，0.5s） |
| 普通元素出现 | `fadeIn({t, duration:0.4})` |
| 条形/下划线/进度条 | `wipeIn({direction, t, duration})` |
| 字幕 | `fadeIn` + 约 0.3s，位置统一常量 `CAPTION_Y` |
| 强调 | `changeColor(color, {t})` + `pulse({t})` |
| 淘汰/清场 | `changeOpacity(0.25, {t})` 变暗，或 `fadeOut({t})` 彻底隐藏 |

## 套路：marker 打章节

**在每个段落的起点都能打一个**，且尽量在写完段落后回头核对：

```js
mo.addMarker('title', 0);
mo.addMarker('array', 2.6);
mo.addMarker('probe', 6.4);
```

marker 时间错 0.3s 很常见（数组交错入场 `2.6 + i*0.06` 最后一盏到 2.6+0.48 才完成，镜头切 3.2 才是对的）。`verify.mjs` 会打印 markers 实际时间，抓帧时按 marker 去核对。

## 套路：背景与清场

- 背景一律 `mo.addRect({ scale: 100, z: -10, color: C.bg })`（或 `setBackgroundColor`），放在脚本最上方、所有对象之前。
- 换大段/收尾不用逐个 `fadeOut`，`mo.fadeOutAll({t, duration})` 一次清场更省事；但注意它同时对根下所有对象做透明动画，包括你刚建好的下一段 —— 要按顺序写在"下一段创建之前"。
- **不要**把 `hideAll()` 当局部隐藏用，它是全根对象。

## 坑 7：西班牙式命名 / 拼写易错项

- `addText` 的参数是 `fontSize`（不是 `fontsize`/`size`）。
- `addRect` 的圆角是 `radius`；`addCircle` 的半径也是 `radius`；`addRectOutline` 的线宽 `lineWidth`。
- `addPolygon` 第一参是顶点数组；`addCurve` 要 3 个点，传 2 个直接抛 `the number of points must be 3`。
- `addLine` 支持 `addLine([[x,y],[x,y],…], params)` 与 `addLine(p1, p2, params)` 两种签名。
- 动画第一参是 options 对象，不是秒数：`obj.fadeIn({ t })`。旋转换算用角度（`rotateX(90)`）。
- `text.color` 传 `'#rrggbb'` 字符串（`toThreeColor` 也吃 0x 数字）。透明一律走 `opacity`，`color` 里写 `rgba()` 没用。