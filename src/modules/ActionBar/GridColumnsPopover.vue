<script lang="ts" setup>
import { useStickyNotesStore } from '@stores/stickyNotes';
import { useUiStore } from '@stores/uiStore';
import { GRID_COLUMN_PRESETS, type GridColumns } from '../../domain/settings/AppSettingRegistry';
import { LayoutGrid } from '@lucide/vue';

const store = useStickyNotesStore();
const uiStore = useUiStore();

defineProps<{
  isOpen: boolean;
}>();

const emit = defineEmits<{
  (e: 'toggle'): void;
  (e: 'close'): void;
}>();

// 切换列数
const changeGridColumns = (cols: GridColumns) => {
  store.setGridColumns(cols);
  emit('close');

  const count = cols === 'custom' ? uiStore.customGridColumns : cols;
  const label = count === 'auto' ? '自动' : `${count} 列`;
  store.showToast(`已强制设置卡片列数为：${label}`, 'success');
};
</script>

<template>
  <div class="action-popover-wrapper" @click.stop>
    <button
      class="icon-btn"
      :class="{ active: isOpen }"
      data-tooltip="列数设置"
      @click="emit('toggle')"
    >
      <LayoutGrid class="btn-icon" />
    </button>

    <div v-if="isOpen" class="columns-popover">
      <div class="popover-title">
        列数设置
      </div>
      <div class="columns-list">
        <!-- 自动选项 -->
        <button
          class="columns-item"
          :class="{ active: store.gridColumns === 'auto' }"
          @click="changeGridColumns('auto')"
        >
          <span class="columns-item-icon">⚡</span>
          <span>自动适应</span>
        </button>

        <!-- 1-4 列：固定列数始终可选，在容器宽度内等分，不设最小宽度门槛 -->
        <button
          v-for="cols in GRID_COLUMN_PRESETS"
          :key="cols"
          class="columns-item"
          :class="{ active: store.gridColumns === cols }"
          @click="changeGridColumns(cols)"
        >
          <span class="columns-item-icon">📊</span>
          <span>{{ cols }} 列布局</span>
        </button>

        <button
          class="columns-item"
          :class="{ active: store.gridColumns === 'custom' }"
          @click="changeGridColumns('custom')"
        >
          <span class="columns-item-icon">📊</span>
          <span>自定义 · {{ uiStore.customGridColumns }} 列</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.action-popover-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--btn-bg);
  border: 1px solid var(--btn-border);
  color: var(--text-secondary);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;
  background-clip: padding-box;

  &:hover:not(:disabled) {
    background: var(--btn-hover-bg);
    color: var(--btn-hover-color);
    border-color: var(--btn-hover-border);
  }

  .btn-icon {
    width: 16px;
    height: 16px;
  }

  &.active {
    color: var(--accent-color);
    border-color: rgba(99, 102, 241, 0.25);
    background: var(--accent-light);
  }
}

.columns-popover {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  background: var(--popover-bg);
  border: 1px solid var(--popover-border);
  padding: 8px;
  border-radius: 12px;
  box-shadow: var(--popover-shadow);
  z-index: $z-index-popover;
  min-width: 130px;
  animation: popoverFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);

  .popover-title {
    font-size: 10px;
    font-weight: 700;
    color: var(--text-muted);
    margin-bottom: 6px;
    padding: 0 4px;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }
}

.columns-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.columns-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  padding: 6px 8px;
  border-radius: 6px;
  font-size: 11px;
  color: var(--text-secondary);
  cursor: pointer;
  background: transparent;
  border: none;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    transform 0.15s ease;

  &:hover {
    background: var(--item-hover-bg);
    color: var(--text-primary);
  }

  &.active {
    background: var(--accent-light);
    color: var(--accent-color);
    font-weight: 600;
  }

  .columns-item-icon {
    font-size: 12px;
    flex-shrink: 0;
  }
}

@keyframes popoverFadeIn {
  from {
    opacity: 0;
    transform: translateY(-8px) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (max-width: $screen-compact) {
  .icon-btn {
    width: 34px;
    height: 34px;
    border-radius: 10px;
  }
}
</style>
