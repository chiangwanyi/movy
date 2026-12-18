import * as mo from 'movy';

/**
 * 二分查找 Binary Search — movy 讲解动画模板（约 18 秒）
 *
 * 这个文件同时是一份可运行的参考实现，演示了 movy 场景的常用骨架：
 *  - 统一调色板 + 全局字体常量
 *  - 用 addMarker 给时间轴打章节点
 *  - 标题卡 / 主体演示 / 小结卡 三段叙事
 *  - 组内相对坐标、交错入场（stagger）、changeColor / fadeOut 做状态强调
 *  - say() 字幕助手：统一位置、字号、入出场时间
 *
 * 运行：在 movy 仓库根目录执行 node bin/movy.js <本文件路径> --open
 * 校验：node <skill>/scripts/verify.mjs <本文件路径> --times 1.2,7,12.6
 */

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