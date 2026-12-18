# 校验与导出

## 编辑器与消息协议（做校验/自写脚本的背景知识）

`node <repo>/bin/movy.js <scene.js> --port N --no-open` 启动的是自带 Node HTTP 服务：静态根 = `dist/`，场景所在目录挂载为可写实例目录，仓库 `src/examples` 为只读示例，并挂载 `/api/instances`、`/api/exports`；页面是 `/?file=<basename>`（编辑器 UI，对应当前场景）。`?file=` 指向的 js 在**一个 iframe**里加载编译后的 `dist/movy.js` 并 `import` 你的场景模块。

父页面（编辑器）↔ iframe（播放器）的 postMessage 协议：

| 方向 | 消息 | 说明 |
| --- | --- | --- |
| 父 → 子 | `{ type:'seek', position }` | 跳到绝对秒 `position`（之后播放会继续推进） |
| 父 → 子 | `{ type:'exportVideo', name, format }` | `format: 'webm' \| 'png' \| 'webm-fast'` |
| 子 → 父 | `{ type:'scriptLoaded', timeline:{animations, markers, duration}, aspect }` | 场景编译完成；`markers` 是 `addMarker` 写入的 `{name,time}` 数组 |
| 子 → 父 | `{ type:'positionChanged', position }` | 播放进度 |
| 子 → 父 | `{ type:'exportProgress', progress }` | 导出进度 0–1 |
| 子 → 父 | `{ type:'exportReady', name, format, blob, metadata }` | 导出完成，编辑器收到后上传到 `/api/exports`（`.movy-exports/<name>.webm|tar` + 同名 `.json`） |
| 子 → 父 | `{ type:'videoExported', ... }` | 导出收尾（实时录制等路径的兜底） |
| 子 → 父 | `{ type:'exportFailed', ... }` | 导出失败 |

在页面里也能直接调 `window.exportVideo({ name, format })`。编辑器 UI 里 RUN 按钮 = 重新加载 iframe（重新编译场景），EXPORT（Ctrl+M）= 调导出；导出文件不再走浏览器下载，而是落到服务端 `.movy-exports/`，在右侧"导出管理"面板下载/删除。独立打开（非 iframe）时仍退回浏览器下载。

**为什么不能靠 `add*` 的返回对象做校验**：脚本是异步编译的（场景里 `await` 字体/贴图/模型加载），且时间轴是 gsap 搭建的。**唯一可靠的真相源是 `scriptLoaded` 里带回的 `timeline`（duration/markers）与渲染出的画面** —— 所以校验流程一律是"跑编辑器 → 拿 timeline → 抓画面"。

## 无头校验的三个环境事实（自己写脚本必踩）

1. **无头 Chromium 的 WebGL canvas 没有 `preserveDrawingBuffer`**。`canvas.toDataURL()`、`gl.readPixels`/`getImageData` 在 headless 里拿到的全是空白/零像素 —— 页面明明在动，读出来是空的。唯一稳的办法是 CDP `Page.captureScreenshot`（截的是合成后的页面像素），再按 iframe 的 `getBoundingClientRect()` 裁剪。
2. **`seek` 之后播放会自动继续**。`positionChanged` 会显示时间在涨（1.5 → 1.57 → 1.64…），截图耗时约 0.5–1s，期间画面已经漂到你不想看的那一帧。做法：抓帧期间用 16ms 的 setInterval 反复 `postMessage({type:'seek', position})` 把帧钉住，截完再 `clearInterval`。
3. **导出是异步 + 触发下载**。不要 `await window.exportVideo()` 同步等（CDP `Runtime.evaluate` 默认超时会崩）；用 `Browser.setDownloadBehavior({behavior:'allow', downloadPath: dir})` 让浏览器把文件落盘，然后轮询 `dir/${name}.webm` 等文件大小稳定。`--out` 里的产物是这个下载文件的拷贝。

## 导出格式与实测耗时

分辨率固定 1920×1080、30fps（场景脚本里 `mo.setResolution(w,h)` / `mo.setFPS(n)` 可改）。

| format | 编码 | 确定性 | 实测（本机） | 适用 |
| --- | --- | --- | --- | --- |
| `webm` | WebCodecs VP9 逐帧 | **是**（每帧按时间轴精确渲染） | 3.7s 场景 → 262 KB / 19.3s；18.2s 场景 → 约 97s（≈ 时长 × 5） | 交付成片、发视频 |
| `png` | 逐帧 PNG 打 tar | **是**（帧名 `NNNNNNN.png`，0 起，30fps） | 3.7s → 111 帧 / 5.8 MB / 21.4s；18.2s → 546 帧 / 41.6 MB / 96.7s | 进剪辑/压缩、逐帧 QA |
| `webm-fast` | MediaRecorder 实时录屏 | 否（掉帧/画质不稳） | 时长 ≈ 动画时长，更快 | 只看节奏预览，不交付 |

`png` 的 tar 是朴素 tar（512 字节头 + 内容按 512 补齐，`size` 字段是八进制），可以用任何 tar 解；`verify.mjs` 顺手数了帧数。

导出同时会落盘 `${name}.json`（markers 元信息，可用于剪辑时对字幕/章节）。`mo.run()` 早已移除 —— 别写。

**耗时预期**：18 秒左右的典型讲解成片，webm 约 1.5–2 分钟、png 约 1.5 分钟。`verify.mjs` 的导出超时按 `max(60s, 时长×8s + 30s)` 设置，可用 `--timeout <ms>` 覆盖。

## `scripts/verify.mjs` 用法

```bash
node <skill>/scripts/verify.mjs <scene.js> [options]
```

| 选项 | 说明 |
| --- | --- |
| `--times 0.5,2,3.5` | 逐点抓帧（PNG 写到 `--out`，默认系统临时目录 `<tmp>/movy-check/<场景名>/`，不污染项目）；**与 `--export` 互斥**：都传时只导出不抓帧 |
| `--export webm\|png\|webm-fast` | 整片导出到 `--out`（+ `${name}.json`）；产物由编辑器上传到 `<repo>/.movy-exports/`，`verify.mjs` 自动从那里取回 |
| `--out <dir>` | 输出目录，默认系统临时目录 `<tmp>/movy-check/<场景名>` |
| `--port <n>` | 指定 movy 编辑器端口（默认自动找空闲端口） |
| `--movy <repo>` | 指定 movy 仓库根（默认从场景目录/当前目录向上找 `bin/movy.js`+`package.json`，也认 `MOVY_HOME`） |
| `--chrome <path>` | 指定浏览器（默认找 Chrome/Edge；认 `CHROME_PATH`/`AB_CHROME_PATH`） |
| `--timeout <ms>` | 导出等待上限 |
| `--keep` | 不关闭浏览器/服务端（排查用，**用完自己清理**） |

**输出契约**：

```
scene:    <abs path>
duration: 18.20s   markers: title@0.00, array@2.60, probe@6.40, ...
capture:  <out>/t-1.20.png  (seek 1.20s)
exported: <out>/xxx.webm  (262442 bytes, 19.3s)
frames:   546  (18.20s assumed at 30fps)
errors:   none
outDir:   <out>
```

退出码：0 = 无 console/page error 且无 404；1 = 有错误或流程失败（错误清单会打印）；2 = 用法/环境问题（场景不存在、缺 dist、找不到浏览器）。**不改场景的纯校验，退出码 0 才算"跑通了"**。

**依赖**：Node ≥ 22（全局 `WebSocket`/`fetch`）、本地 Chrome 或 Edge、零 npm 依赖。它会自动起停 movy 服务与 headless 浏览器（不依赖 `headless-chrome-cdp` 的 daemon）。

## 推荐校验节奏

1. **写完先只跑 timeline**：`node verify.mjs <scene.js>`（不传 `--times`/`--export`）—— 1 分钟内拿到 `duration` 和 `markers`，确认时长和章节点对。
2. **挑 3–5 个关键时刻抓帧**：`--times <marker±0.2>,…`，逐张看：构图出框了吗？文字变 `?` 了吗？该出现的对象出现了吗（注意 `fadeOut` 后 `fadeIn` 的坑）？该高亮的真的高亮了？
3. **最后整片导出**：`--export webm --out <dir>`，同时核对 `ffprobe`（若装了）能读出 vp9 1920×1080 及秒数。
4. **改完再跑一次第 1 步**，确认 duration 没因为多写了一行动画而变长、marker 没被顶掉。

## 常见校验结论怎么读

- `duration` 比预期短/长：多半是有动画没写 `t`（接在末尾）或 `t` 写成了 0.2 这样的小数被当成 0.2 秒。`markers` 与 `t` 对不上也是同一原因。
- `errors:` 有 `[exception]` 或 `[console]`：场景跑了但抛错。常见是 `Invalid font name: xxx`（字体名拼错/大小写不对）、`the number of points must be 3`（`addCurve` 传错点数）、`Failed to load ...`（`addImage`/`addModel` 路径相对场景目录而写错）。
- `network errors` 里有 404：跑在 `dist/` 下的静态资源没找到（通常是图片/字体/模型相对路径不对）。
- 导出超时或 `exportFailed`：先看 `errors`；再看是不是场景时长太大（缩短或拆段）；长场景导出给足 `--timeout`。

## 清理

- `verify.mjs` 默认自己关浏览器/服务、删临时 profile，`--keep` 才会留。
- 若用过 `headless-chrome-cdp` skill 的 daemon：关它用 `node <该skill>/scripts/browser.mjs close`。
- CLI 会在场景目录旁写 `jsconfig.json`（编辑器类型提示用）—— 交付前删掉，别提交。
- 临时产物（抓帧目录、探针脚本）统一丢 `.workbuddy/tmp/`。