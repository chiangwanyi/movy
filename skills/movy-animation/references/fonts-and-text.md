# 字体与文字

movy 的文字不是浏览器排字 —— 它用 three.js 的 `FontLoader` 加载**字形 JSON**逐字生成几何体。所以：

1. 字体必须在 `assets/fonts/` 里真实存在同名 JSON（否则 `throw "Invalid font name: xxx"`，编译期直接失败）。
2. **每个字独立找字体**：`text` 的每个字符按 `font` 逗号列表顺序依次查 `font.glyphs[char]`，命中即用；整条链都缺这个字时，用**最后一个字体**的 `?` 字形顶替 —— 静默替换，不报错。

这是本引擎最容易踩的坑：中文句子里的全角标点会在成片里悄悄变成 `?`。**要么避开，要么把缺字的字符补到一条有它的字体链上。**

## 可用字体（11 个，`font` 值区分大小写）

| `font` 名 | 实际文件 | 内容/用途 |
| --- | --- | --- |
| `en`（默认链首位） | Roboto-Regular | 拉丁字母、数字、常用符号 |
| `zh`（默认链次位） | Source-Han-Sans-SC-Regular**子集** | 常用汉字 + 少数标点 |
| `SourceHanSansSCBold` | Source-Han-Sans-SC-Bold 子集 | 正文/字幕/标签首选 |
| `SourceHanSansSCHeavy` | Source-Han-Sans-SC-Heavy 子集 | 更粗的强调 |
| `FusionPixelFont12px` | Fusion-Pixel-Font-12px 子集 | 像素风中文字体 |
| `PangMenZhengDaoBiaoTiTi` | PangMenZhengDao 子集 | 标题体（标题卡标配，笔画有张力） |
| `gdh` | zcool-gdh 子集 | 站酷高端黑，中文正文备选 |
| `FiraCode` | Fira-Code-Regular | 等宽代码，含 `「」` |
| `code` | Consolas-Regular | 等宽拉丁 |
| `condensed` | Roboto-Condensed | 窄体拉丁 |
| `math` | Computer-Modern-Regular | 数学符号（`→ ← ↑ ↓` 只有它和 fira 有） |
| `arcade` | Public-Pixel | 像素英文字体 |

**默认值**：`font = 'en,zh'`、`fontSize = 1.0`、`letterSpacing` 默认 0；`setFont()` / `setFontSize()` 改全局默认。

**中文子集字体（zh / Bold / Heavy / gdh / PangMen / pixel）是 3000+ 常用字的子集**，生僻字、异体字可能没有 —— 拿不准就先跑一次验证/看图。

## 缺字表（`fontcheck.cjs` 全量扫描 12 个字库的结果）

**任何字体都没有（写了必然变成 `?`）**：

```
、 ？ ； 『 』 〈 〉 ～  (全角顿号、全角问号、全角分号、双引号、书名号变体、全角波浪)
```

**只在个别字体里有**：

| 字符 | 有它的字体 | 结论 |
| --- | --- | --- |
| `「` `」` | 仅 `FiraCode` | 中文链里想用就得 `'zh,FiraCode'` 或干脆别用 |
| `→` `←` `↑` `↓` | `math`, `FiraCode` | 含箭头的句子必须 `'en,zh,math'` |
| `²` `³` | en/code/condensed/fira **（zh 没有）** | 中文+平方写法 `'zh,en'`（默认链已覆盖） |
| `× ÷ ± ≥ ≤ ≠ ≈ √ π ° ∑ ∫ ∞` | en/code/math/condensed/fira | 默认 `'en,zh'` 链能覆盖多数；`√ ∫` 需 math |
| `「」`、`—…·` | `—` `…` `·` 全字体都有（含中文子集） | 放心用 |

**中文子集里有的标点（安全）**：`。 ， ！ ： （ ） 《 》 【 】 — … ·`

**实测后果**：`addText('n → n/2 → …', { font: 'en,zh' })` → 画面上是 `n ? n/2 ? …`（已在示例场景复现并修复为 `'en,zh,math'`）。全角 `？` 同理变 `?`（ASCII 问号由 en 提供）。

### 实践规则

```js
const BOLD = 'SourceHanSansSCBold';
// 1. 纯中文文案用中文子集字体即可，但标点用 ASCII 或已确认安全的全角（。，！：（）《》【】）
g.addText('中点是 11：11 比 17 小，答案在右半区。', { font: BOLD });   // 冒号用 ASCII ':' 或全角 '：' 都行（全角：安全）
// 2. 含箭头/数学符号 → 补 math
g.addText('n → n/2 → n/4 → … → 1', { font: 'en,zh,math' });
// 3. 中英混排标题 → 中文粗体 + en 兜底
g.addText('Binary Search · 每一步砍掉一半', { font: 'en,zh' });
```

自查脚本（当你要写不常见符号时）：把字逐一看 `assets/fonts/*.json` 的 `glyphs` 键。或者简单点：抓这一帧看一眼 —— 缺字就是 `?`，肉眼立刻看得出。

## `anchor` 定位（文字对齐用）

`addText(..., { anchor: 'left'|'right'|'top'|'bottom'|'topLeft'|'topRight'|'bottomLeft'|'bottomRight' })` 改文字自身原点位置（**已验证 addText 生效**；`addAxes2D` 内部刻度标签就这么用）。默认居中。

## MathJax 公式：`addTex`

需要真正的排版公式（分式、求和号、积分号）时用 `addTex`，它走 MathJax 渲染：

```js
const formula = mo.addTex('\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}', { fontSize: 1.2, color: '#f8fafc' });
formula.fadeIn({ t: 1 });
```

- 有 `TexObject` 专有动画：`transformTexTo(to, {type:'transform'|'crossfade', reverse})` 在两条公式间做形变/交叉淡化；`transformTexFrom`、`setTex(tex,t)`、`updateTex(tex,{t})`、`clone()`。
- `addTex` 的 `tex` 是 MathJax 字符串（反斜杠要在 JS 里双写 `\\frac`）。
- 别把普通文案塞进 `addTex`，它排版慢、不含中文。
- 普通文本里的简单上标下标 → 用字符 `²` 或 `addText('O(n²)')`（`²` 在 en/code/condensed/fira 有，默认 `en,zh` 链走 en）。

## 字号的经验值（1080p、viewportHeight=10）

| 元素 | `fontSize` |
| --- | --- |
| 大标题 | 1.6 – 2.0 |
| 副标题 / 段落标题 | 0.8 – 0.95 |
| 正文 / 大号说明 | 0.5 – 0.6 |
| 底部字幕 | 0.45 – 0.52 |
| 方块数字 / 小标签 | 0.3 – 0.44 |
| 角标 / 署名 | 0.28 – 0.32 |

（字体不同观感有差异：`PangMenZhengDaoBiaoTiTi` 同字号看起来比 `SourceHanSansSCBold` 大一圈。）