<script lang="ts" setup>
import { ListTree } from '@lucide/vue';
import BasePopover from '@components/BasePopover.vue';
import type { MarkdownOutlineItem } from '../../domain/markdown/markdownOutline';
import MarkdownOutlineList from './MarkdownOutlineList.vue';

withDefaults(
  defineProps<{
    isOpen: boolean;
    items: MarkdownOutlineItem[];
    activeIndex: number;
    isFullScreen?: boolean;
    isOutlineExpanded?: boolean;
    align?: 'left' | 'right';
  }>(),
  {
    isFullScreen: false,
    isOutlineExpanded: false,
    align: 'right'
  }
);

const emit = defineEmits<{
  (e: 'update:isOpen', value: boolean): void;
  (e: 'toggle'): void;
  (e: 'select', item: MarkdownOutlineItem): void;
}>();

const handleSelect = (item: MarkdownOutlineItem) => {
  emit('select', item);
  emit('update:isOpen', false);
};
</script>

<template>
  <button
    v-if="isFullScreen"
    type="button"
    class="action-btn"
    :class="{ active: isOutlineExpanded }"
    :data-tooltip="isOutlineExpanded ? '收起大纲' : '展开大纲'"
    @click.stop="emit('toggle')"
    @dblclick.stop
  >
    <ListTree class="action-icon" />
  </button>

  <BasePopover
    v-else
    :is-open="isOpen"
    :title="`文档大纲 (${items.length})`"
    width="220px"
    :align="align"
    @close="emit('update:isOpen', false)"
  >
    <template #trigger>
      <button
        type="button"
        class="action-btn"
        :class="{ active: isOpen }"
        data-tooltip="文档大纲"
        @click="emit('toggle')"
        @dblclick.stop
      >
        <ListTree class="action-icon" />
      </button>
    </template>

    <MarkdownOutlineList
      :items="items"
      :active-index="activeIndex"
      compact
      @select="handleSelect"
    />
  </BasePopover>
</template>

<style lang="scss" scoped>
@use '@styles/variables' as *;

.action-btn {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  color: inherit;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color $transition-fast,
    color $transition-fast,
    transform $transition-fast;

  &:hover,
  &.active {
    background: var(--card-btn-hover-bg);
    color: var(--card-btn-hover-color);
  }

  .action-icon {
    width: 12px;
    height: 12px;
  }
}
</style>
