<script lang="ts" setup>
import { ref, watch, nextTick } from 'vue';
import type { MarkdownOutlineItem } from '../../domain/markdown/markdownOutline';

const props = withDefaults(
  defineProps<{
    items: MarkdownOutlineItem[];
    activeIndex: number;
    compact?: boolean;
  }>(),
  {
    compact: false
  }
);

const emit = defineEmits<{
  (e: 'select', item: MarkdownOutlineItem): void;
}>();

const listRef = ref<HTMLElement | null>(null);

watch(
  () => props.activeIndex,
  async index => {
    if (index < 0 || !listRef.value) return;
    await nextTick();
    const activeEl = listRef.value.querySelector<HTMLElement>(`[data-outline-list-index="${index}"]`);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }
);
</script>

<template>
  <div
    ref="listRef"
    class="markdown-outline-list"
    :class="{ 'is-compact': compact }"
    @dblclick.stop
  >
    <button
      v-for="item in items"
      :key="`${item.index}-${item.line}`"
      type="button"
      class="outline-item-btn"
      :class="{
        active: item.index === activeIndex,
        'is-top-level': item.indentLevel === 0
      }"
      :style="{ paddingLeft: `${8 + Math.min(item.indentLevel, 4) * 12}px` }"
      :data-outline-list-index="item.index"
      :data-tooltip="item.text"
      data-tooltip-only-overflow
      @mousedown.prevent
      @click.stop="emit('select', item)"
      @dblclick.stop
    >
      <span class="outline-item-dot"></span>
      <span class="outline-item-text">{{ item.text }}</span>
    </button>
  </div>
</template>

<style lang="scss" scoped>
@use '@styles/variables' as *;

.markdown-outline-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
  overflow-x: hidden;
  min-height: 0;
  padding-right: 2px;

  &.is-compact {
    max-height: 240px;

    .outline-item-btn {
      padding-top: 5px;
      padding-bottom: 5px;
      font-size: 11px;
    }
  }
}

.outline-item-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  padding: 6px 8px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  transition:
    background-color $transition-fast,
    color $transition-fast;

  &.is-top-level {
    font-weight: 600;
    color: inherit;
  }

  &:hover {
    background: var(--item-hover-bg);
    color: var(--text-primary);

    .outline-item-dot {
      opacity: 0.9;
    }
  }

  &.active {
    background: var(--accent-light);
    color: var(--accent-color);
    font-weight: 600;

    .outline-item-dot {
      opacity: 1;
      background: var(--accent-color);
      transform: scale(1.25);
    }
  }
}

.outline-item-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.4;
  flex-shrink: 0;
  transition:
    opacity $transition-fast,
    transform $transition-fast,
    background-color $transition-fast;
}

.outline-item-text {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
