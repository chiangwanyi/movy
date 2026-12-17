<template>
  <li v-if="!item.children || item.children.length === 0" class="pure-menu-item">
    <a href="#" class="pure-menu-link" @click.prevent="select(item)">{{ item.name }}</a>
  </li>
  <li v-else class="pure-menu-item pure-menu-has-children pure-menu-allow-hover">
    <a href="#" class="pure-menu-link">{{ item.name }}</a>
    <ul class="pure-menu-children">
      <ExampleMenuItem
        v-for="child in item.children"
        :key="child.name"
        :item="child"
        :disabled="disabled"
        @select="select"
      />
    </ul>
  </li>
</template>

<script setup lang="ts">
interface ExampleMenuItemData {
  children?: ExampleMenuItemData[];
  name: string;
  path: string;
}

defineOptions({ name: 'ExampleMenuItem' });

const props = defineProps<{
  item: ExampleMenuItemData;
  disabled: boolean;
}>();

const emit = defineEmits<{ select: [item: ExampleMenuItemData] }>();

function select(item: ExampleMenuItemData) {
  emit('select', item);
}
</script>