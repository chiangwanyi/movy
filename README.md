![logo](img/logo.png)

**movy.js** 是一个直观的动画引擎，用于制作讲解类视频。

![gallery](img/gallery.png)

## 快速开始

> 请确保计算机上已安装 [node.js（版本 >= 26）](https://nodejs.org/en/download/)。

1. 安装 **movy.js**：`npm i movy@latest -g`
2. 运行 `movy` 打开示例列表（示例动画位于 `movy/examples` 文件夹）：

![examples](img/examples.png)

3. 要创建新动画，只需运行 `movy hello.js`。它会自动创建一个新的动画文件 `hello.js`（如果文件不存在）：

```js
import * as mo from "movy";

mo.addText("Hello, Movy!", {
  scale: 0.8,
  color: "yellow",
}).grow();
```

> 提示：修改源代码后，浏览器会自动刷新。

4. 点击 “Render” 按钮，将动画渲染为视频文件：`xxx.webm`

![](img/click-render-button.png)

## 向场景中添加对象

要添加新对象，可以使用 `mo.add___()`。例如：

| 方法               | 说明       | 预览                      |
| ------------------ | ---------- | ------------------------- |
| `mo.addCircle()`   | 添加一个圆 | ![](img/add-circle.png)   |
| `mo.addRect()`     | 添加一个矩形 | ![](img/add-rect.png)   |
| `mo.addTriangle()` | 添加一个三角形 | ![](img/add-triangle.png) |
| ...                | ...        | ...                       |

### 自定义对象

上述所有方法都可以接受**额外的**命名参数进行自定义。例如，要设置对象的颜色和缩放，可以使用

<img align=
"right" src="img/add-yellow-triangle.png" />

```
mo.addTriangle({ color: "yellow", scale: 0.5 });
```

这会创建一个半尺寸的黄色三角形。

此外，你还可以传入

<table>
<thead>
<tr>
<th>方法</th>
<th>说明</th>
<th>预览</th>
</tr>
</thead>
<tbody>

<tr>
<td><pre><code>mo.addCircle({
  x: 0.5, 
  y: 0.2
})</code></pre></td>
<td>将 X 和 Y 坐标设为 <code>(0.5, 0.2)</code>。注意 movy.js 对 2D 对象使用笛卡尔坐标系（y 轴向上）。</td>
<td><img src="img/set-pos.png"></td>
</tr>

<tr>
<td><pre><code>mo.addCircle({ 
  position: [0.1, 0.2, 0] 
})</code></pre></td>
<td><code>position</code> 的作用类似于 <code>x</code>、<code>y</code>、<code>z</code> 参数，用于指定圆的坐标，但它接收一个数字数组。</td>
<td><img src="img/set-pos.png"></td>
</tr>

<tr>
<td><pre><code>mo.addRect({
  rz: 0.25 * Math.PI,
});</code></pre></td>
<td>将矩形绕 Z 轴旋转 π/4。</td>
<td><img src="img/rotated-rect.png"></td>
</tr>

<tr>
<td><pre><code>mo.addRect({
  rx: 0.5,
  ry: 1
})</code></pre></td>
<td>注意 movy.js 内部使用 3D 坐标。你也可以通过 <code>rx</code> 和 <code>ry</code> 参数将任意 2D 对象绕 X 轴和 Y 轴旋转。</td>
<td><img src="img/rotated-rect-2.png"></td>
</tr>

<tr>
<td><pre><code>mo.addCircle({
  scale: 0.5,
})</code></pre></td>
<td>将圆缩放为 <code>0.5</code> 倍（半尺寸）。</td>
<td><img src="img/half-size-circle.png"></td>
</tr>

<tr>
<td><pre><code>mo.addCircle({
  sx: 1.5,
  sy: 0.5
})</code></pre></td>
<td>沿 X 轴和 Y 轴以不同比例缩放，创建一个椭圆。</td>
<td><img src="img/ellipse.png"></td>
</tr>

<tr>
<td><pre><code>mo.addCircle({
  color: "#3498db"
})</code></pre></td>
<td>可以传入十六进制颜色码（如 <code>"#3498db"</code>）来指定对象颜色。也可以使用 X11 颜色名，例如 <code>"blue"</code>。</td>
<td><img src="img/blue-circle.png"></td>
</tr>

</tbody>
</table>

### 更多形状

此外，你还可以使用 `mo.add___Outline()` 方法创建轮廓形状。例如：

| 方法                      | 说明           | 预览                          |
| ------------------------- | -------------- | ----------------------------- |
| `mo.addCircleOutline()`   | 添加圆形轮廓。 | ![](img/circle-outline.png)   |
| `mo.addRectOutline()`     | 添加矩形轮廓。 | ![](img/rect-outline.png)     |
| `mo.addTriangleOutline()` | 添加三角形轮廓。 | ![](img/triangle-outline.png) |
| ...                       | ...            | ...                           |

上一节提到的所有命名参数对轮廓形状同样适用。此外，你还可以传入

<table>
<thead>
<tr>
<th>方法</th>
<th>说明</th>
<th>预览</th>
</tr>
</thead>
<tbody>

<tr>
<td><pre><code>mo.addCircleOutline({
  lineWidth: 0.3,
})</code></pre></td>
<td>将圆形轮廓的线宽设为 <code>0.3</code>。</td>
<td><img src="img/set-circle-line-width.png"></td>
</tr>

<tr>
<td><pre><code>mo.addRectOutline({
  width: 1.5,
  height: 1,
})</code></pre></td>
<td>除了用 <code>sx</code> 和 <code>sy</code> 缩放形状外，你也可以用 <code>width</code> 和 <code>height</code> 指定形状的尺寸。这种方式不会让线条描边出现不均匀的缩放。</td>
<td><img src="img/set-rect-width.png"></td>
</tr>

</tbody>
</table>

### 添加动画

对于每个已添加的场景对象，你可以调用诸如 `obj.fadeIn()`、`obj.reveal()`、`obj.grow()` 等方法，为它添加不同的动画。

```
const rect = mo.addRect();

rect.grow();  // 这会为矩形对象添加 grow 动画。
```

下表列出了 `movy.js` 支持的常见动画。

<table>
<thead>

<tr>
<td><pre><code>rect.fadeIn()</code></pre></td>
<td><img src="img/fade-in.gif"></td>
<td><pre><code>rect.wipeIn()</code></pre></td>
<td><img src="img/wipe-in.gif"></td>
</tr>

<tr>
<td><pre><code>rect.grow()</code></pre></td>
<td><img src="img/grow.gif"></td>
<td><pre><code>rect.rotateIn()</code></pre></td>
<td><img src="img/rotate-in.gif"></td>
</tr>

<tr>
<td><pre><code>rect.reveal()</code></pre></td>
<td><img src="img/reveal.gif"></td>
<td><pre><code>rect.shake2D()</code></pre></td>
<td><img src="img/shake-2d.gif"></td>
</tr>

</tbody>
</table>

#### 自定义动画

所有动画都可以接受以下参数进行自定义。

<table>
<thead>
<tr>
<td><pre><code>rect.fadeIn({t: 1})</code></pre></td>
<td><code>t</code> 参数指定动画何时开始。所有动画都接受 <code>{ t, duration, ease }</code>。不传 <code>t</code> 时，动画会追加到整条时间轴的末尾。<br/>
常用写法：<code>t: 2</code> 表示绝对时间 2 秒；<code>t: '&lt;'</code> 表示与上一个动画同时开始；<code>t: '&lt;0.3'</code> 表示在上一个动画开始后 0.3 秒开始；<code>t: '&gt;'</code> 表示在最近添加的动画结束时开始；<code>t: '+=1'</code> 表示在整条时间轴末尾之后 1 秒开始。<br/>
<code>movy.js</code> 内部使用 <code>gsap</code>。更多信息请参考 <a href="https://greensock.com/position-parameter/">理解位置参数</a>。</td>
</tr>
<tr>
<td><pre><code>rect.fadeIn({duration: 2})</code></pre></td>
<td>将动画时长设为 <code>2</code> 秒。</td>
</tr>
<tr>
<td><pre><code>rect.fadeIn({ease: 'linear'})</code></pre></td>
<td><code>ease</code> 参数指定动画使用的缓动曲线。不同动画预配置了不同的默认缓动函数。不过你可以覆盖它，从而彻底改变动画的特性。更多信息请参考 <a href="https://greensock.com/docs/v3/Eases">gsap / Eases</a></td>
</tr>
</tbody>
</table>

注意：

- <code>t: '&gt;'</code> 指向最近添加的那个 tween 的结束位置，不一定是所有动画中最晚的结束时间。
- <code>mo.pause(秒数)</code> 会将后续动画的插入点移动到整条时间轴末尾再加上指定秒数。对于较长的 <code>changeText()</code>，可在后续动画前使用 <code>mo.pause(0.1)</code>，避免插入位置过早。
- 对于需要固定视频时长的场景，优先使用绝对时间 <code>t</code>，可参考 <code>src/examples/demo/quick-sort.js</code>，并用 <code>mo.addMarker(名称, t)</code> 标记关键节点。

注意，部分动画可以接受**额外参数**。例如，你可以在 `obj.reveal()` 中传入 `{ direction: 'down' }`，指定对象从哪个方向显现。

#### 组合动画

<img align=
"right" src="img/combined-animation.gif" />

通过组合已有的动画并微调一些参数，可以衍生出更复杂、更美观的动画。

```
mo.addRectOutline()
  .reveal()
  .moveTo({ rz: Math.PI * 4, duration: 2 })
  .fadeOut();
```

### 后期处理效果

效果默认关闭。在脚本顶部启用：

```js
mo.enableBloom(); // 让高亮像素周围产生辉光
mo.addGlitch({ duration: 0.2 }); // 添加短暂的数码故障效果
```

`enableMotionBlur({ samples })` 也存在，但仅在导出时生效，并会增加导出耗时。

### 3D 场景

默认使用 2D 正交相机。需要 3D 场景时，先调用 `mo.usePerspectiveCamera()`：

```js
import * as mo from "movy";

mo.usePerspectiveCamera();
mo.enableBloom();
mo.addFog();

mo.addCube({ scale: 2, color: "orange" }).grow();
mo.cameraMoveTo({ position: [6, 3, 8], lookAt: [0, 0, 0], duration: 2 });
```

常用能力包括：

- `cameraMoveTo({ position, lookAt, fov, zoom })`、`camera.dollyZoom()`
- `addPolyline()` + `drawLine()`：线条描绘
- `addPoints()` + `moveVerts()`：粒子动画
- `addText3D()`：3D 文字
- `addDirectionalLight()`：方向光
- `addGlitch()`：故障效果

完整示例见 `src/examples/demo/computer-graphics/fov.js` 和
`src/examples/basic/3d-geometry.js`。

### 字体与默认值

全局默认值会作用于之后创建的所有对象：

```js
mo.setFont('en,zh'); // 回退链，用逗号分隔
mo.setFontSize(1.0);
mo.setLineWidth(0.02);
mo.setDefaultDuration(0.5);
mo.setDefaultEase('power2.out');
```

可用字体名：`en`、`zh`、`condensed`、`math`、`code`、`gdh`、`arcade`、`FiraCode`、
`SourceHanSansSCBold`、`SourceHanSansSCHeavy`、`FusionPixelFont12px`、`PangMenZhengDaoBiaoTiTi`。

### 画面与单位

- 默认可见区域高度为 **10** 个世界单位，宽度约为 **17.8** 个单位（默认渲染尺寸 1920×1080）。
  建议将内容控制在 `x ∈ [-8.3, 8.3]`、`y ∈ [-4.5, 4.5]` 范围内。
- 默认使用正交相机（2D，Y 轴向上）。调用 `mo.usePerspectiveCamera()` 可切换为 3D 透视相机。
- 文字的 `scale: 1` 时，英文字符宽度约为 0.55～0.6 个单位，可据此估算一行文字的宽度。
- `lineWidth` 和 `pointSize` 与屏幕尺寸相关，并会乘以对象的世界缩放。透视相机下，点的尺寸还会随距离衰减，因此 2D 场景中的数值（例如 `0.1`）在 3D 中可能过大，可从 `0.003` 左右开始尝试。
- 旋转参数：
  - `rx`、`ry`、`rz` 的绝对值大于或等于 10 时按角度处理，否则按弧度处理。
  - `obj.rotateY(deg)` 等方法接受**绝对角度**（degrees），不是增量。

## 已知注意事项

- **状态快照：** `shake2D()` 和 `pulse()` 会在脚本执行时读取对象当前的位置或缩放。若同一对象之前还安排了 `moveTo()` 或缩放动画，可能出现抖动结束后回到旧位置、脉冲缩放不正确等问题。建议将它们用于位置和缩放固定的对象。
- **`reveal()`（待确认）：** 可能使用世界坐标系下的裁剪平面。对于之后还要移动的对象，建议优先使用 `fadeIn()` 或 `grow()`。
- **`typeText()` 与 `transformText()`（待确认）：** 不建议在同一个文字对象上组合使用。
- **文字更新：** `changeText()` 和 `transformText()` 会重建几何体，执行较慢，尽量保持动态更新的字符串简短。
- **Motion Blur：** `enableMotionBlur()` 仅在导出时生效，并会增加导出耗时。
- **对象创建：** 对象操作通过 `enqueue` 异步排队。创建对象后不要立即读取 `object3D`，此时对象可能尚未完成初始化。

## 从 movy 0.0.17 升级

此版本将 three.js 从 `0.132` 升级到 `0.187`，并将 TypeScript 升级到 `5.x`。大多数脚本无需修改，但以下细节有所变化：

- **光照。** three.js r155 默认改用物理正确的光照。movy 将内置光照强度乘以 `PI`，使现有场景保持原有的亮度。如果你需要物理值，请显式传入 `intensity` 并考虑该乘数的影响。
- **文字轮廓。** `SVGLoader.pointsToStroke()` 现在接收 `Vector2[]` 而不是 `Vector3[]`。`addTextOutline()` 不受影响。
- **SVG 加载。** `toShapes()` 不再接收 `ccw` 参数。`addImage()` 上的 `ccw` 参数仍会被接受，但会被忽略。
- **`mo.run()` 已移除。** 它本来就是一个空操作。

## 实例与导出管理

编辑器不再是纯 demo 播放器，自带实例和导出管理：

- **实例**：左侧栏列出仓库示例（只读）和当前工作目录下的场景脚本。可以新建、切换、删除（磁盘文件同步增删）；编辑后自动保存（800ms 防抖，Ctrl+S 立即保存）。
- **导出管理**：顶部选格式（WebM 逐帧 / WebM 实时 / PNG 序列 .tar），EXPORT（Ctrl+M）后文件上传到 `.movy-exports/`，右下角面板列出历史导出，支持在新标签页下载和删除。
- **本地服务**（`bin/movy.js` 自带，不依赖 live-server）：静态文件 + `/api/instances`、`/api/exports`（由 `server/api.mjs` 提供，Vite dev/preview 共用）。
- 启动方式不变：`movy <你的场景.js>` 会把该场景所在目录作为可写实例目录，`src/examples` 仅作只读示例；`npm run dev` 默认用 `.movy-instances/`。

**安全提醒（根据源码阅读，待进一步验证）：** 本地服务可能默认监听 `0.0.0.0`，且没有身份认证；API 可以写入或删除场景文件，而编辑器会执行这些脚本。不要在不可信网络中直接暴露开发服务器。若需要对外提供访问，应考虑绑定 `127.0.0.1`、校验 `/api/*` 的 Origin/Host，并检查文件操作中的路径穿越风险。

## 开发

```bash
npm install
npm run build   # 生产构建产物输出到 dist/（Vite + Vue 3）
npm run dev     # Vite 开发服务器（编辑器热更新，复用实例/导出 API）
npm run watch   # 监听构建 movy 库
```

发布的包包含预构建的 `dist/` 文件夹。`npm publish` 前会自动运行 `npm run build`。