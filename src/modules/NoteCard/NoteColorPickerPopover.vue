<script lang="ts" setup>
import { Palette, Check } from '@lucide/vue';
import { COLOR_PRESETS } from '@stores/stickyNotes';
import BasePopover from '@components/BasePopover.vue';

withDefaults(
  defineProps<{
    isOpen: boolean;
    currentColor: string;
    align?: 'left' | 'right';
  }>(),
  {
    align: 'right'
  }
);

const emit = defineEmits<{
  (e: 'update:isOpen', value: boolean): void;
  (e: 'select-color', colorKey: string): void;
  (e: 'toggle'): void;
}>();
</script>

<template>
  <BasePopover
    class="note-color-popover"
    :is-open="isOpen"
    width="auto"
    :align="align"
    @close="emit('update:isOpen', false)"
  >
    <template #trigger>
      <button
        class="action-btn"
        data-tooltip="更改颜色"
        @click="emit('toggle')"
      >
        <Palette class="action-icon" />
      </button>
    </template>
    <div class="color-picker-list">
      <button
        v-for="(preset, key) in COLOR_PRESETS"
        :key="key"
        class="color-dot"
        :class="{ 'is-selected': currentColor === key }"
        :style="{ background: preset.lightBg, border: `1px solid ${preset.lightBorder}` }"
        :data-tooltip="preset.name"
        @click="emit('select-color', key.toString())"
      >
        <Check v-if="currentColor === key" class="dot-check-icon" />
      </button>
    </div>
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

  &:hover {
    background: var(--card-btn-hover-bg);
    color: var(--card-btn-hover-color);
  }

  .action-icon {
    width: 12px;
    height: 12px;
  }
}

.note-color-popover :deep(.base-popover-panel) {
  padding: 6px;
  border-radius: 10px;
}

.color-picker-list {
  display: flex;
  gap: 6px;
  padding: 1px;
}

.color-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.12);
  transition:
    transform $transition-fast,
    box-shadow $transition-fast,
    filter $transition-fast;

  &:hover {
    transform: scale(1.16);
    filter: brightness(1.04);
  }

  // 色点始终使用浅色底，勾选图标需固定深色才能在暗色主题下保持可读
  &.is-selected {
    box-shadow: 0 0 0 2px var(--popover-bg), 0 0 0 3px var(--accent-color);
  }

  .dot-check-icon {
    width: 9px;
    height: 9px;
    color: rgba(15, 23, 42, 0.78);
  }
}
</style>
