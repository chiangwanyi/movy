<template>
  <section
    class="flex h-[254px] shrink-0 flex-col border-t border-border-subtle bg-panel select-none"
    aria-label="时间轴"
    data-testid="timeline"
  >
    <!-- 控制栏 -->
    <div class="flex h-11 shrink-0 items-center gap-2 border-b border-border-subtle px-2">
      <div class="flex items-center gap-0.5">
        <button
          type="button"
          class="timeline-tool-btn"
          title="跳到开头 (Home)"
          :disabled="!ready || disabled"
          @click="emit('seek', 0)"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4"><path d="M6 5h2v14H6zM19 5v14l-9-7z" fill="currentColor" /></svg>
        </button>
        <button
          type="button"
          class="timeline-tool-btn"
          title="上一帧 (←)"
          :disabled="!ready || disabled"
          data-testid="timeline-prev-frame"
          @click="emit('step', -1)"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4"><path d="M7 5h2v14H7zM18 5v14l-8-7z" fill="currentColor" /></svg>
        </button>
        <button
          type="button"
          class="mx-0.5 flex h-7 w-8 items-center justify-center rounded-md text-white transition disabled:cursor-not-allowed disabled:opacity-40"
          :class="playing ? 'bg-accent hover:bg-accent-hover' : 'bg-accent/90 hover:bg-accent-hover'"
          :title="playing ? '暂停 (空格)' : '播放 (空格)'"
          :disabled="!ready || disabled"
          data-testid="timeline-play"
          @click="togglePlay"
        >
          <svg v-if="playing" viewBox="0 0 24 24" class="h-4 w-4">
            <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" />
          </svg>
          <svg v-else viewBox="0 0 24 24" class="h-4 w-4">
            <path d="M8 5v14l11-7z" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          class="timeline-tool-btn"
          title="下一帧 (→)"
          :disabled="!ready || disabled"
          data-testid="timeline-next-frame"
          @click="emit('step', 1)"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4"><path d="M15 5h2v14h-2zM6 5v14l8-7z" fill="currentColor" /></svg>
        </button>
        <button
          type="button"
          class="timeline-tool-btn"
          title="跳到结尾 (End)"
          :disabled="!ready || disabled"
          @click="emit('seek', duration)"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4"><path d="M16 5h2v14h-2zM5 5v14l9-7z" fill="currentColor" /></svg>
        </button>
      </div>

      <div class="mx-1 h-5 w-px bg-white/10"></div>

      <div class="flex min-w-0 items-baseline gap-2">
        <span class="font-mono text-[13px] tracking-tight text-white tabular-nums" data-testid="timeline-timecode">{{ timecode }}</span>
        <span class="truncate text-[10px] text-gray-500" data-testid="timeline-frame-info">
          帧 {{ currentFrame }} / {{ totalFrames }} · {{ fps }} FPS
        </span>
      </div>

      <div class="ml-auto flex shrink-0 items-center gap-1.5">
        <span class="mr-1 hidden text-[10px] text-gray-500 sm:inline">
          {{ tracks.length }} 轨 · {{ clips.length }} 剪辑
        </span>
        <button type="button" class="timeline-mini-btn" title="缩小 (-)" :disabled="!ready" @click="zoomBy(1 / 1.5)">−</button>
        <span class="w-10 text-center text-[10px] text-gray-400 tabular-nums">{{ zoomLabel }}</span>
        <button type="button" class="timeline-mini-btn" title="放大 (+)" :disabled="!ready" @click="zoomBy(1.5)">+</button>
        <button
          type="button"
          class="rounded border border-border-subtle px-1.5 py-0.5 text-[10px] text-gray-400 transition hover:border-accent/60 hover:text-white disabled:opacity-40"
          title="缩放到适合宽度"
          :disabled="!ready"
          @click="fitToWidth"
        >
          适合
        </button>
      </div>
    </div>

    <!-- 时间轴主体 -->
    <div
      ref="scrollRef"
      class="relative min-h-0 flex-1 overflow-auto overscroll-contain"
      @wheel="onWheel"
    >
      <div v-if="!ready" class="flex h-full items-center justify-center text-xs text-gray-500">
        {{ timeline ? '场景没有可显示的动画' : '运行脚本后在这里显示时间轴' }}
      </div>

      <div
        v-else
        class="relative min-h-full"
        :style="{ width: `${HEADER_WIDTH + laneWidth}px` }"
      >
        <!-- 标尺 -->
        <div class="sticky top-0 z-30 flex h-[30px] border-b border-border-subtle bg-panel">
          <div
            class="sticky left-0 z-40 flex w-[188px] shrink-0 items-center justify-between border-r border-border-subtle bg-panel px-2 text-[10px] tracking-wider text-gray-500 uppercase"
            :style="{ width: `${HEADER_WIDTH}px` }"
          >
            <span>时间轴</span>
            <span class="text-gray-600">{{ formatSeconds(duration) }}</span>
          </div>
          <div
            ref="rulerRef"
            class="relative h-full shrink-0 cursor-ew-resize overflow-hidden"
            :style="{ width: `${laneWidth}px` }"
            @pointerdown="startScrub"
            @pointermove="onRulerMove"
            @pointerleave="hover = null"
          >
            <!-- 刻度 -->
            <div
              v-for="tick in ticks"
              :key="`tick-${tick.time}`"
              class="pointer-events-none absolute inset-y-0 w-px bg-white/10"
              :style="{ left: `${tick.x}px` }"
            ></div>
            <span
              v-for="tick in ticks"
              :key="`label-${tick.time}`"
              class="pointer-events-none absolute top-[1px] text-[9px] leading-none text-gray-500 tabular-nums"
              :style="{ left: `${tick.x + 3}px` }"
            >
              {{ tick.label }}
            </span>

            <!-- 标记 -->
            <div
              v-for="marker in markerLayout"
              :key="`marker-${marker.name}-${marker.time}`"
              class="pointer-events-none absolute inset-y-0 z-[1] w-px bg-amber-400/50"
              :style="{ left: `${marker.x}px` }"
            ></div>
            <div
              v-for="marker in markerLayout.filter((m) => m.showLabel)"
              :key="`marker-label-${marker.name}-${marker.time}`"
              class="pointer-events-auto absolute bottom-[1px] z-[2] h-[13px] max-w-36 cursor-pointer truncate rounded-sm bg-amber-400/20 px-1 text-[9px] leading-[13px] text-amber-200 transition hover:bg-amber-400/30"
              :style="{ left: `${marker.labelLeft}px` }"
              :title="`${marker.name} · ${formatSeconds(marker.time)}`"
              @click.stop="emit('seek', marker.time)"
            >
              {{ marker.name }}
            </div>

            <!-- 播放头手柄 -->
            <div
              class="absolute top-0 z-20 h-full w-3 -translate-x-1/2 cursor-ew-resize"
              :style="{ left: `${playheadX}px` }"
              title="拖动播放头"
              @pointerdown.stop="startScrub($event, rulerRef)"
            >
              <div class="mx-auto h-[10px] w-[10px] bg-red-400" style="clip-path: polygon(0 0, 100% 0, 50% 100%)"></div>
              <div class="mx-auto h-2 w-px bg-red-400/80"></div>
            </div>

            <!-- 时间提示 -->
            <div
              v-if="hover !== null"
              class="pointer-events-none absolute top-full z-50 mt-1 -translate-x-1/2 rounded bg-black/90 px-1.5 py-0.5 font-mono text-[10px] text-gray-200 tabular-nums shadow-lg"
              :style="{ left: `${hover.x}px` }"
            >
              {{ formatSeconds(hover.time) }}
            </div>
          </div>
        </div>

        <!-- 轨道 -->
        <div class="relative">
          <!-- 网格与标记贯穿线 -->
          <div
            class="pointer-events-none absolute inset-y-0"
            :style="{
              left: `${HEADER_WIDTH}px`,
              width: `${laneWidth}px`,
              backgroundImage: gridImage,
              backgroundSize: `${gridSize}px 100%`,
            }"
          ></div>
          <div
            v-for="marker in markerLayout"
            :key="`marker-line-${marker.name}-${marker.time}`"
            class="pointer-events-none absolute inset-y-0 z-[1] w-px bg-amber-400/20"
            :style="{ left: `${HEADER_WIDTH + marker.x}px` }"
          ></div>

          <div
            v-for="track in tracks"
            :key="track.id"
            class="flex h-[30px] border-b border-white/5"
            data-testid="timeline-track"
            :class="selectedTrackId === track.id ? 'bg-white/[0.025]' : ''"
          >
            <div
              class="sticky left-0 z-20 flex h-full shrink-0 items-center gap-1.5 border-r border-border-subtle bg-panel px-2"
              :style="{ width: `${HEADER_WIDTH}px` }"
            >
              <span
                class="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9px] font-semibold"
                :class="kindBadge(track.kind).class"
              >
                {{ kindBadge(track.kind).text }}
              </span>
              <span class="min-w-0 flex-1 truncate text-[11px] text-gray-300" :title="track.label">
                {{ track.label }}
              </span>
              <span class="shrink-0 text-[9px] text-gray-600 tabular-nums">
                {{ clipsFor(track.id).length }}
              </span>
            </div>

            <div
              class="relative h-full shrink-0 cursor-crosshair"
              :style="{ width: `${laneWidth}px` }"
              @pointerdown="startScrub"
            >
              <div
                v-for="clip in clipsFor(track.id)"
                :key="clip.id"
                class="absolute top-[4px] z-[2] h-[22px] cursor-pointer overflow-hidden rounded-[3px] border px-1.5 text-[10px] leading-[20px] whitespace-nowrap transition-colors"
                :class="[clipClass(clip.category), selectedClipId === clip.id ? 'z-10 ring-1 ring-white/80' : '']"
                :style="{ left: `${clip.start * pps}px`, width: `${clipWidth(clip)}px` }"
                data-testid="timeline-clip"
                :title="`${clip.name} · ${formatSeconds(clip.start)} → ${formatSeconds(clip.start + clip.duration)}`"
                @pointerdown.stop
                @click.stop="selectClip(clip)"
              >
                <span v-if="clipWidth(clip) >= 34" class="block truncate">{{ clip.name }}</span>
              </div>
            </div>
          </div>

          <div
            v-if="!tracks.length"
            class="flex h-16 items-center justify-center text-[11px] text-gray-500"
          >
            该场景还没有动画剪辑
          </div>

          <!-- 播放头贯穿线 -->
          <div
            class="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-red-400/80"
            :style="{ left: `${HEADER_WIDTH + playheadX}px` }"
          ></div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Timeline, TimelineClip, TimelineClipCategory } from '../movy/types';

const HEADER_WIDTH = 188;
const NICE_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];

const props = defineProps<{
  timeline: Timeline | null;
  position: number;
  playing: boolean;
  disabled: boolean;
}>();

const emit = defineEmits<{
  seek: [position: number];
  play: [];
  pause: [];
  step: [frames: number];
}>();

const scrollRef = ref<HTMLDivElement>(null);
const rulerRef = ref<HTMLDivElement>(null);
const viewportWidth = ref(800);
const pps = ref(80);
const autoFit = ref(true);
const selectedClipId = ref<string | null>(null);
const selectedTrackId = computed(() => {
  const clip = clips.value.find((item) => item.id === selectedClipId.value);
  return clip ? clip.trackId : null;
});
const hover = ref<{ x: number; time: number } | null>(null);

const clips = computed(() => props.timeline?.clips || []);
const tracks = computed(() => props.timeline?.tracks || []);
const duration = computed(() => Math.max(0, props.timeline?.duration || 0));
const fps = computed(() => Math.max(1, Math.round(props.timeline?.frameRate || 30)));
const ready = computed(() => !!props.timeline);

const laneMinWidth = computed(() => Math.max(160, viewportWidth.value - HEADER_WIDTH - 2));
const fitPps = computed(() => (duration.value > 0 ? laneMinWidth.value / duration.value : 80));
const laneWidth = computed(() => Math.max(laneMinWidth.value, duration.value * pps.value));

const gridSize = computed(() => Math.max(24, majorStep.value * pps.value));
const gridImage = computed(
  () =>
    'repeating-linear-gradient(to right, rgba(255,255,255,0.055) 0, rgba(255,255,255,0.055) 1px, transparent 1px, transparent 100%)'
);

const majorStep = computed(() => {
  if (pps.value <= 0) return NICE_STEPS[NICE_STEPS.length - 1];
  return NICE_STEPS.find((step) => step * pps.value >= 64) ?? 600;
});

const ticks = computed(() => {
  if (!duration.value) return [];
  const step = majorStep.value;
  const out: { time: number; x: number; label: string }[] = [];
  for (let t = 0; t <= duration.value + 1e-6; t += step) {
    const time = Math.round(t * 1000) / 1000;
    out.push({ time, x: time * pps.value, label: rulerLabel(time, step) });
  }
  return out;
});

const markerLayout = computed(() => {
  const timeline = props.timeline;
  if (!timeline || !duration.value) return [];
  const sorted = [...timeline.markers].sort((a, b) => a.time - b.time);
  let lastRight = -Infinity;
  return sorted.map((marker) => {
    const x = Math.min(laneWidth.value, Math.max(0, marker.time * pps.value));
    const labelWidth = Math.min(140, Math.max(26, marker.name.length * 11 + 10));
    const labelLeft = Math.max(0, Math.min(x, laneWidth.value - labelWidth));
    const showLabel = labelLeft >= lastRight + 4 && marker.time <= duration.value;
    if (showLabel) lastRight = labelLeft + labelWidth;
    return { ...marker, x, labelLeft, showLabel };
  });
});

const playheadX = computed(() => Math.min(duration.value, Math.max(0, props.position)) * pps.value);
const currentFrame = computed(() => Math.round(Math.min(duration.value, Math.max(0, props.position)) * fps.value));
const totalFrames = computed(() => Math.round(duration.value * fps.value));
const timecode = computed(() => formatTimecode(props.position, fps.value));
const zoomLabel = computed(() => {
  if (autoFit.value) return '适合';
  if (!fitPps.value) return '100%';
  return `${Math.max(1, Math.round((pps.value / fitPps.value) * 100))}%`;
});

const CLIP_CLASSES: Record<TimelineClipCategory, string> = {
  transform: 'border-sky-400/50 bg-sky-500/25 text-sky-100 hover:bg-sky-500/35',
  position: 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35',
  rotation: 'border-cyan-400/50 bg-cyan-500/25 text-cyan-100 hover:bg-cyan-500/35',
  scale: 'border-teal-400/50 bg-teal-500/25 text-teal-100 hover:bg-teal-500/35',
  opacity: 'border-violet-400/50 bg-violet-500/25 text-violet-100 hover:bg-violet-500/35',
  visibility: 'border-slate-400/50 bg-slate-500/25 text-slate-100 hover:bg-slate-500/35',
  text: 'border-amber-400/50 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35',
  color: 'border-pink-400/50 bg-pink-500/25 text-pink-100 hover:bg-pink-500/35',
  camera: 'border-fuchsia-400/50 bg-fuchsia-500/25 text-fuchsia-100 hover:bg-fuchsia-500/35',
  effect: 'border-rose-400/50 bg-rose-500/25 text-rose-100 hover:bg-rose-500/35',
  wait: 'border-zinc-400/40 bg-zinc-500/20 text-zinc-200 hover:bg-zinc-500/30',
  other: 'border-indigo-400/50 bg-indigo-500/25 text-indigo-100 hover:bg-indigo-500/35',
};

const KIND_BADGES: Record<string, { text: string; class: string }> = {
  文本: { text: 'T', class: 'bg-amber-500/20 text-amber-300' },
  分组: { text: '▣', class: 'bg-sky-500/20 text-sky-300' },
  线条: { text: '⌁', class: 'bg-cyan-500/20 text-cyan-300' },
  几何: { text: '◆', class: 'bg-emerald-500/20 text-emerald-300' },
  公式: { text: 'ƒ', class: 'bg-violet-500/20 text-violet-300' },
  坐标轴: { text: '✛', class: 'bg-teal-500/20 text-teal-300' },
  视锥: { text: '◺', class: 'bg-indigo-500/20 text-indigo-300' },
  相机: { text: '◉', class: 'bg-fuchsia-500/20 text-fuchsia-300' },
  特效: { text: '✦', class: 'bg-rose-500/20 text-rose-300' },
  场景: { text: '▤', class: 'bg-zinc-500/20 text-zinc-300' },
  对象: { text: '•', class: 'bg-gray-500/20 text-gray-300' },
};

function kindBadge(kind: string) {
  return KIND_BADGES[kind] || KIND_BADGES['对象'];
}

function clipClass(category: TimelineClipCategory) {
  return CLIP_CLASSES[category] || CLIP_CLASSES.other;
}

function clipsFor(trackId: string) {
  return clips.value.filter((clip) => clip.trackId === trackId);
}

function clipWidth(clip: TimelineClip) {
  return Math.max(clip.duration > 0 ? 5 : 3, clip.duration * pps.value - 1);
}

function selectClip(clip: TimelineClip) {
  selectedClipId.value = clip.id;
  emit('seek', clip.start);
}

function togglePlay() {
  if (props.playing) emit('pause');
  else emit('play');
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function formatSeconds(value: number) {
  if (!Number.isFinite(value)) return '0.00s';
  return `${value.toFixed(2)}s`;
}

function formatTimecode(value: number, rate: number) {
  const total = Math.max(0, Math.round(value * rate));
  const frames = total % rate;
  const seconds = Math.floor(total / rate);
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(
    seconds % 60
  )}:${pad(frames)}`;
}

function rulerLabel(time: number, step: number) {
  if (step < 1) return `${time.toFixed(1)}s`;
  if (duration.value >= 60) {
    const total = Math.round(time);
    return `${Math.floor(total / 60)}:${pad(total % 60)}`;
  }
  return `${Math.round(time)}s`;
}

function setZoom(next: number, anchorClientX?: number) {
  if (!ready.value) return;
  const element = scrollRef.value;
  const previous = pps.value;
  const min = Math.max(0.4, fitPps.value * 0.25);
  // 短场景的 fitPps 可能很大，放大上限必须跟着 fit 走，否则“+”会失效。
  const max = Math.max(1000, fitPps.value * 20);
  const clamped = Math.min(max, Math.max(min, next));
  if (!element || clamped === previous) {
    autoFit.value = false;
    pps.value = clamped;
    return;
  }

  const rect = element.getBoundingClientRect();
  const pointerOffset = anchorClientX === undefined
    ? Math.max(0, (rect.width - HEADER_WIDTH) / 2)
    : Math.max(0, Math.min(element.clientWidth - HEADER_WIDTH, anchorClientX - rect.left - HEADER_WIDTH));
  const anchorTime = (element.scrollLeft + pointerOffset) / previous;

  autoFit.value = false;
  pps.value = clamped;
  nextTick(() => {
    if (!scrollRef.value) return;
    scrollRef.value.scrollLeft = Math.max(0, anchorTime * clamped - pointerOffset);
  });
}

function zoomBy(factor: number) {
  setZoom(pps.value * factor);
}

function fitToWidth() {
  autoFit.value = true;
  pps.value = fitPps.value;
  if (scrollRef.value) scrollRef.value.scrollLeft = 0;
}

function onWheel(event: WheelEvent) {
  if (!ready.value) return;
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    setZoom(pps.value * Math.exp(-event.deltaY * 0.0015), event.clientX);
    return;
  }
  if (event.shiftKey && scrollRef.value) {
    event.preventDefault();
    scrollRef.value.scrollLeft += event.deltaY;
  }
}

function timeFromEvent(event: PointerEvent, element: HTMLElement | null) {
  if (!element) return 0;
  const rect = element.getBoundingClientRect();
  const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left));
  return Math.min(duration.value, x / pps.value);
}

function onRulerMove(event: PointerEvent) {
  if (!ready.value) return;
  const time = timeFromEvent(event, rulerRef.value);
  const rect = rulerRef.value?.getBoundingClientRect();
  hover.value = { x: rect ? event.clientX - rect.left : 0, time };
}

function startScrub(event: PointerEvent, elementOverride?: HTMLElement | null) {
  if (!ready.value || props.disabled || event.button !== 0) return;
  event.preventDefault();
  const element = elementOverride || (event.currentTarget as HTMLElement);
  emit('seek', timeFromEvent(event, element));

  const onMove = (moveEvent: PointerEvent) => emit('seek', timeFromEvent(moveEvent, element));
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

let observer: ResizeObserver | undefined;

onMounted(() => {
  if (!scrollRef.value) return;
  viewportWidth.value = scrollRef.value.clientWidth;
  observer = new ResizeObserver((entries) => {
    viewportWidth.value = entries[0].contentRect.width;
    if (autoFit.value) pps.value = fitPps.value;
  });
  observer.observe(scrollRef.value);
  pps.value = fitPps.value;
});

onBeforeUnmount(() => observer?.disconnect());

watch(
  () => props.timeline,
  () => {
    selectedClipId.value = null;
    autoFit.value = true;
    nextTick(() => {
      pps.value = fitPps.value;
      if (scrollRef.value) scrollRef.value.scrollLeft = 0;
    });
  }
);

watch(duration, () => {
  if (autoFit.value) pps.value = fitPps.value;
});

// 播放时让播放头保持在可视范围内（与 PR/剪映一致的跟随行为）。
watch(
  () => props.position,
  (position) => {
    if (!props.playing || !scrollRef.value) return;
    const element = scrollRef.value;
    const x = Math.min(duration.value, Math.max(0, position)) * pps.value;
    const visible = Math.max(80, element.clientWidth - HEADER_WIDTH);
    const start = element.scrollLeft;
    const end = start + visible;
    if (x < start + 24 || x > end - 40) {
      element.scrollLeft = Math.max(0, x - visible * 0.2);
    }
  }
);
</script>

<style scoped>
.timeline-tool-btn {
  display: inline-flex;
  height: 28px;
  width: 28px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  color: #9ca3af;
  transition:
    color 0.15s,
    background-color 0.15s;
}
.timeline-tool-btn:hover:not(:disabled) {
  background-color: rgb(255 255 255 / 0.06);
  color: #fff;
}
.timeline-tool-btn:disabled {
  cursor: not-allowed;
  opacity: 0.35;
}

.timeline-mini-btn {
  display: inline-flex;
  height: 20px;
  width: 20px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-border-subtle);
  border-radius: 4px;
  font-size: 13px;
  line-height: 1;
  color: #9ca3af;
  transition:
    color 0.15s,
    border-color 0.15s;
}
.timeline-mini-btn:hover:not(:disabled) {
  border-color: rgb(59 130 246 / 0.6);
  color: #fff;
}
.timeline-mini-btn:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
</style>