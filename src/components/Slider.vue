<template>
  <div
    ref="rootRef"
    class="relative h-14 shrink-0 overflow-hidden border-t border-border-subtle bg-panel select-none"
    :class="disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'"
    role="slider"
    aria-label="时间轴"
    :aria-valuemin="0"
    :aria-valuemax="duration"
    :aria-valuenow="Math.round(position * 100) / 100"
    :aria-disabled="disabled"
    @pointerdown="onPointerDown"
  >
    <!-- 播放进度底色 -->
    <div
      class="pointer-events-none absolute inset-y-0 left-0 bg-accent/15"
      :style="{ width: pct(position) }"
    ></div>

    <!-- 刻度线与秒标签 -->
    <template v-for="t in tickTimes" :key="`tick-${t}`">
      <div
        class="pointer-events-none absolute inset-y-0 z-0 w-px bg-white/5"
        :style="{ left: pct(t) }"
      ></div>
      <span
        class="pointer-events-none absolute top-0.5 left-1 text-[10px] leading-none text-gray-500"
      >
        {{ t }}
      </span>
    </template>

    <!-- 标记：竖线 + 防碰撞标签 -->
    <template v-for="(m, i) in markerLayout" :key="`marker-${i}`">
      <div
        class="pointer-events-none absolute inset-y-0 z-[1] w-px bg-amber-400/40"
        :style="{ left: pct(m.time) }"
      ></div>
      <div
        v-if="m.showLabel"
        class="pointer-events-none absolute bottom-2 z-[2] max-w-40 truncate rounded bg-amber-400/15 px-1 text-[10px] leading-4 whitespace-nowrap text-amber-300"
        :style="{ left: `${m.labelLeft}px` }"
        :title="m.name"
      >
        {{ m.name }}
      </div>
    </template>

    <!-- 动画起点密度条 -->
    <div class="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-1.5">
      <div
        v-for="(t, i) in animTicks"
        :key="`anim-${i}`"
        class="absolute bottom-0 h-1.5 w-px bg-white/20"
        :style="{ left: pct(t) }"
      ></div>
    </div>

    <!-- 播放头 -->
    <div
      class="pointer-events-none absolute inset-y-0 z-10 w-px bg-accent"
      :style="{ left: pct(position) }"
    >
      <div
        class="absolute -top-0.5 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 rounded-[1px] bg-accent"
      ></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

interface TimelineEvent {
  animations: { t: number }[];
  markers: { name: string; time: number }[];
  duration: number;
}

const props = defineProps<{
  timeline: TimelineEvent | null;
  position: number;
  disabled: boolean;
}>();

const emit = defineEmits<{ seek: [position: number] }>();

const rootRef = ref<HTMLDivElement>(null);
const width = ref(0);
let observer: ResizeObserver | undefined;

onMounted(() => {
  if (!rootRef.value) return;
  width.value = rootRef.value.clientWidth;
  observer = new ResizeObserver((entries) => {
    width.value = entries[0].contentRect.width;
  });
  observer.observe(rootRef.value);
});

onBeforeUnmount(() => observer?.disconnect());

const duration = computed(() => (props.timeline ? Math.max(props.timeline.duration, 0) : 0));

function pct(t: number) {
  if (!duration.value) return '0%';
  return `${Math.min(100, Math.max(0, (t / duration.value) * 100))}%`;
}

// 刻度步长按像素间距选，避免秒数挤在一起
const tickTimes = computed(() => {
  if (!duration.value || !width.value) return [];
  const pxPerSec = width.value / duration.value;
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * pxPerSec >= 44) || 600;
  const out: number[] = [];
  for (let t = 0; t <= duration.value + 1e-6; t += step) out.push(Math.round(t * 1000) / 1000);
  return out;
});

// 相同起点的动画只画一根条，减少 DOM 噪音
const animTicks = computed(() => {
  if (!props.timeline) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const a of props.timeline.animations) {
    const key = Math.round(a.t * 50);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(a.t);
    }
  }
  return out;
});

// 标签按像素碰撞检测：放不下就隐藏，只留竖线
const markerLayout = computed(() => {
  if (!props.timeline || !width.value) return [];
  const sorted = [...props.timeline.markers].sort((a, b) => a.time - b.time);
  let lastRight = -Infinity;
  return sorted.map((m) => {
    const charW = 5.5;
    const labelW = Math.min(160, m.name.length * charW + 10);
    const x = (m.time / duration.value) * width.value;
    const left = Math.max(0, Math.min(x, width.value - labelW));
    const showLabel = left >= lastRight + 4;
    if (showLabel) lastRight = left + labelW;
    return { ...m, labelLeft: left, showLabel };
  });
});

function seekFromEvent(e: PointerEvent) {
  if (props.disabled || !props.timeline || !rootRef.value) return;
  const rect = rootRef.value.getBoundingClientRect();
  const x = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
  emit('seek', (x / rect.width) * props.timeline.duration);
}

function onPointerDown(e: PointerEvent) {
  if (props.disabled || !props.timeline || !rootRef.value) return;
  e.preventDefault();
  seekFromEvent(e);
  const onMove = (ev: PointerEvent) => seekFromEvent(ev);
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}
</script>