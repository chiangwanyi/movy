<template>
  <div
    class="relative h-6 shrink-0 cursor-pointer overflow-hidden border-t border-border-subtle bg-panel select-none"
    :class="{ 'cursor-not-allowed opacity-60': disabled }"
    aria-hidden="true"
    @click="onClick"
  >
    <div
      class="h-full bg-accent transition-[width] duration-75"
      :style="{ width: timeline ? `${(position / timeline.duration) * 100}%` : '0%' }"
    ></div>

    <template v-if="timeline">
      <div
        v-for="(anim, i) in timeline.animations"
        :key="`anim-${i}`"
        class="pointer-events-none absolute bottom-0 z-[1] -translate-x-1/2 text-[10px] text-gray-500 select-none"
        :style="{ left: `${(anim.t / timeline.duration) * 100}%` }"
      >
        |
      </div>
    </template>

    <template v-if="timeline">
      <div
        v-for="(marker, i) in timeline.markers"
        :key="`marker-${i}`"
        class="pointer-events-none absolute bottom-0 z-[1] text-[10px] text-white select-none"
        :style="{ left: `${(marker.time / timeline.duration) * 100}%` }"
      >
        {{ marker.name }}
      </div>
    </template>

    <template v-if="timeline">
      <div
        v-for="i in ticks"
        :key="`tick-${i}`"
        class="pointer-events-none absolute top-0 z-[2] -translate-x-1/2 text-[10px] text-gray-400 select-none"
        :style="{ left: `${((i - 1) / timeline.duration) * 100}%` }"
      >
        {{ i - 1 }}
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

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

const ticks = computed(() =>
  props.timeline ? Array.from({ length: Math.floor(props.timeline.duration + 1) }, (_, i) => i + 1) : []
);

function onClick(e: MouseEvent) {
  if (props.disabled || !props.timeline) return;
  const el = e.currentTarget as HTMLElement;
  const x = e.offsetX;
  const width = el.offsetWidth;
  const p = (x / width) * props.timeline.duration;
  emit('seek', p);
}
</script>