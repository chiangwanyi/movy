---
name: movy-animation
description: Make explainer / motion-graphics animations with movy.js by writing declarative scene scripts. Use when a user wants a code-driven animated video — math or algorithm explainers, data-story charts, diagram build-ups, title cards with subtitles, 3D geometry demos — or needs an existing movy scene debugged, verified frame-by-frame, or exported to webm/png. Covers the scene-script API surface, timeline and coordinate rules, font fallback and glyph gaps, the fadeOut/fadeIn trap, and a headless QA harness that captures frames and renders the final video.
display_name: movy.js 动画制作
display_name_en: movy.js Motion Graphics
description_zh: 用 movy.js 写场景脚本做讲解/动态图形动画：脚本 API、时间轴与坐标规则、字体回退与缺字陷阱、fadeOut 后无法 fadeIn 的修复、无头逐帧校验与 webm/png 导出。
description_en: Author, debug, verify and export code-driven animations with movy.js — scene API, timeline/coordinate rules, font fallback gaps, the fadeOut/fadeIn trap, headless frame checks, webm/png export.
category: creative
version: 1.0.0
author: custom
agent_created: true
---

# movy.js 动画制作

movy.js 是"用代码写视频"的引擎：一个场景就是一个普通 ES module，`import * as mo from 'movy'`，每次 `mo.addXxx()` / `obj.moveTo()` 都同步入队，视频时长 = 时间轴总长。没有 GUI 时间轴，没有关键帧面板 —— 只有脚本。

这个 SKILL 教你把脑子里的一段讲解，变成一条跑得通、看得对、导得出的动画。

## 何时用 / 何时不用

用：
- 讲解动画（算法/数学/概念）、数据故事、结构图逐层搭建、标题卡 + 字幕、3D 几何演示
- 已有 movy 场景要改、要查错、要抽帧核对、要导出 webm/png

不用：
- 真人实拍、实景素材剪辑 → 用视频剪辑工具
- 需要复杂手绘逐帧动画、镜头语言调度 → movy 是程序化图形，不是分镜绘制

## 环境前提（先查这一步，别跳）

1. **必须有带构建产物的本地 movy 仓库**：`<repo>/dist/movy.js` 存在。npm 上 `movy@0.0.17` 的 tarball **不含 dist**，装的包只能跑空壳。缺 dist 就在仓库根执行 `npm run build`。
2. **本机通常没有全局 `movy` 命令**，用 `node bin/movy.js <scene.js>` 启动本地编辑器服务（自带静态服务 + 实例/导出管理 API）。
3. Node ≥ 22（`verify.mjs` 依赖全局 `WebSocket`/`fetch`），Chrome 或 Edge 其中一个。
4. 场景脚本里 `import * as mo from 'movy'` 由编辑器内 importmap 解析 —— 脚本本身不需要 `npm install`。

## 工作流（五步，别跳步）

### 第 1 步：定骨架

先想清楚三件事再动手：**时长**（`addMarker` 打章节，估算每段秒数）、**画面分区**（结论/主体/字幕各占哪条 y 带）、**状态变化**（哪一步变色、哪一步淡出、哪一步抬起）。坐标按正交相机默认视野规划：可见约 x∈[-8.9, 8.9]、y∈[-5, 5]。

抄一份 `assets/example-scene.js` 当骨架最快 —— 它是一份跑通并通过逐帧 QA 的 18 秒中文讲解（二分查找），含调色板、marker、标题卡、交错入场、`say()` 字幕、组内相对坐标标签、区间括号、小结卡。

### 第 2 步：写场景，守住四条硬规则

```js
import * as mo from 'movy';
mo.addMarker('intro', 0);               // 起点就标章节，别等写完再补
mo.addRect({ scale: 100, z: -10, color: '#0d1224' });  // 背景铺满
const boss = mo.addText('标题', { font: 'SourceHanSansSCBold', fontSize: 1.6 });
boss.fadeIn({ t: 0, duration: 0.5 });
```

1. **调色板与字体写常量**：颜色一个 `C` 对象、字体 `TITLE_FONT`/`BOLD` 两个常量，全篇引用；别在 30 处散落魔法色值。
2. **坐标用相对布局算**：`SLOT_X = i => (i - (n-1)/2) * step` 之类，别手敲绝对 x；子元素挂组用**组内相对坐标**，组动全动。
3. **每步动画都给 `t`**（绝对秒）或 gsap 位置串（`'<0.5'`、`'+=0.4'`、`'<'`）；不给就接在末尾，容易和章节错位。
4. **中文文案避开缺字表**：所有中文字体都缺 `？、；「」『』〈〉～→←↑↓`（详见 `references/fonts-and-text.md`）；箭头 `→` 必须在 `font` 链里带 `math`。渲染缺字会静默变成 `?` —— 导出后才发现就晚了。

需要 API 细节时查 `references/api-cheatsheet.md`；踩坑清单（`fadeOut` 后 `fadeIn` 无效、正交相机 z 不缩放、`wipeIn` 参数名是 `direction`）在 `references/patterns-and-pitfalls.md`，**写之前扫一眼**。

### 第 3 步：无头校验（不要跳过，肉眼在编辑器里看不出静默失败）

```bash
node <skill>/scripts/verify.mjs <scene.js> --times 0.3,1.5,2.5,3.2
```

一条命令完成：起 movy 服务 → 起无头 Chrome/Edge(CDP) → 打开编辑器 → 抓编译后时间轴（duration/markers）→ 按 `--times` 逐点抓 PNG → 报 console/404 错误，退出码 0/1。输出看三样：`duration` 是否符合预期、`markers` 时间点是否对、`errors: none`。

抓到帧后用看图工具逐一核对：构图有没有出框、文字有没有变成 `?`、该高亮的对象是不是真的高亮了。先抽 3–5 个关键时刻，别一上来整片导出。

**期间会遇到的三个坑**（`verify.mjs` 已内置处理，你手写别的脚本时要知道）：
- 无头页面 WebGL canvas 没有 `preserveDrawingBuffer`，`toDataURL()`/`getImageData` 取不到内容 → 只能 `Page.captureScreenshot` 按 iframe 矩形裁剪。
- `seek` 之后播放会自动继续，延迟截图会拍到漂移后的帧 → 抓帧期间要 16ms 间隔反复重发 `seek`。
- iframe 消息协议：父→子 `{type:'seek',position}` / `{type:'exportVideo',name,format}`；子→父 `scriptLoaded`（带 `timeline:{animations,markers,duration}`）、`positionChanged`、`exportProgress`、`videoExported`、`exportFailed`。

### 第 4 步：导出成片

```bash
node <skill>/scripts/verify.mjs <scene.js> --export webm --out outdir
```

- `webm`：WebCodecs VP9 **确定性逐帧**，画质稳，耗时约 动画时长 × 5（18s 成片约 97s）；同时落盘 `${name}.json`（markers 清单）。
- `png`：打 tar 包，帧名 `NNNNNNN.png`（0 起，30fps），帧数 = 时长 × 30，适合再进剪辑软件；18.2s 示例出 546 帧约 42MB。
- `webm-fast`：实时 MediaRecorder，快但掉帧/画质不可控，只适合看节奏预览。

导出参数不传会落到编辑器默认：1920×1080 @30fps。要改分辨率/帧率在场景脚本里 `mo.setResolution(w,h)` / `mo.setFPS(n)`。细节（导出耗时、格式取舍、ffprobe 校验）在 `references/verify-and-export.md`。

### 第 5 步：交付与清理

- 交付：场景 `.js` 文件 +（要成片就）导出的 `.webm` 或 `.tar` + `${name}.json` markers。
- CLI 会在场景旁边的目录**自动写入一个 `jsconfig.json`** —— 删掉，别留在仓库里。
- 校验脚本会拉起 headless Chrome 与本地服务；`verify.mjs` 默认自行收尾，用 `--keep` 才是留现场。若用过 `headless-chrome-cdp` 的 daemon，按它的规范 `node browser.mjs close` 关掉。
- 所有临时产物（抓帧目录、探针脚本）丢在项目 `.workbuddy/tmp/`，别污染 `src/`。

## 速查（高频三事）

- **可见范围**：正交相机 1920×1080、viewportHeight=10 → x∈[-8.9,8.9]、y∈[-5,5]，y 向上，z 越大越靠前（背景 z=-10）。
- **动画参数三件套**：`{ t, duration, ease }`，`t` 省略 = 接在时间轴末尾，默认 duration=0.5、ease=`'power2.out'`。
- **`fadeOut()` 之后别再 `fadeIn()`** —— 淡出会把 `visible` 置 false，`fadeIn()` 恢复不了；要恢复必须 `obj.show({t})` + `obj.changeOpacity(1,{t,duration})` 两条一起用。

## 参考文件

| 文件 | 内容 |
| --- | --- |
| `references/api-cheatsheet.md` | 全部 `add*` 全局函数、对象动画方法、文本/线/组专有 API、相机、时序参数 |
| `references/patterns-and-pitfalls.md` | 已验证的坑与套路：fadeOut/fadeIn、正交相机缩放、wipeIn 方向、组相对坐标、stagger、背景、marker |
| `references/fonts-and-text.md` | 字体清单、字形缺字表、回退链写法、MathJax `addTex` |
| `references/verify-and-export.md` | 编辑器与 iframe 消息协议、无头验证原理、导出格式与耗时、`verify.mjs` 全参数 |
| `assets/example-scene.js` | 可直接运行、已通过逐帧 QA 的 18 秒中文讲解模板 |