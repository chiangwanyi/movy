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