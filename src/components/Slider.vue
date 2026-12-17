<template>
  <div
    :style="{
      height: '24px',
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: '#303030',
    }"
    aria-hidden="true"
    @click="onClick"
  >
    <div
      :style="{
        background: disabled ? 'gray' : 'blue',
        height: '100%',
        width: timeline ? `${(position / timeline.duration) * 100}%` : '0%',
      }"
    ></div>

    <template v-if="timeline">
      <div
        v-for="(anim, i) in timeline.animations"
        :key="`anim-${i}`"
        class="unselectable clickthrough"
        :style="{
          position: 'absolute',
          zIndex: 1,
          left: `${(anim.t / timeline.duration) * 100}%`,
          bottom: 0,
          transform: 'translate(-50%, 0%)',
          color: 'gray',
          fontSize: '0.75em',
        }"
      >
        |
      </div>
    </template>

    <template v-if="timeline">
      <div
        v-for="(marker, i) in timeline.markers"
        :key="`marker-${i}`"
        class="unselectable clickthrough"
        :style="{
          position: 'absolute',
          zIndex: 1,
          left: `${(marker.time / timeline.duration) * 100}%`,
          bottom: 0,
          color: '#ffffff',
          fontSize: '0.75em',
        }"
      >
        {{ marker.name }}
      </div>
    </template>

    <template v-if="timeline">
      <div
        v-for="i in ticks"
        :key="`tick-${i}`"
        class="unselectable clickthrough"
        :style="{
          position: 'absolute',
          zIndex: 2,
          top: 0,
          left: `${((i - 1) / timeline.duration) * 100}%`,
          textAlign: 'center',
          transform: 'translate(-50%, 0%)',
          fontSize: '0.75em',
        }"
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