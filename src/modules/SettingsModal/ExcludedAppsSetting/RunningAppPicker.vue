<script lang="ts" setup>
import { AppWindow, Check, Loader2, RefreshCw, Search, X } from '@lucide/vue';
import type { RunningAppInfo } from '../../../domain/desktop/ExcludedApp';

defineProps<{
  apps: readonly RunningAppInfo[];
  loading: boolean;
  search: string;
  isExcluded: (processName: string) => boolean;
}>();

const emit = defineEmits<{
  (e: 'update:search', val: string): void;
  (e: 'refresh'): void;
  (e: 'close'): void;
  (e: 'toggle', app: RunningAppInfo): void;
}>();
</script>

<template>
  <div class="running-picker">
    <div class="picker-toolbar">
      <div class="search-box">
        <Search class="search-icon" />
        <input
          type="text"
          class="search-input"
          :value="search"
          placeholder="搜索软件名、窗口标题或程序名…"
          @input="emit('update:search', ($event.target as HTMLInputElement).value)"
        />
      </div>
      <button
        type="button"
        class="toolbar-btn"
        data-tooltip="刷新运行中的应用"
        :disabled="loading"
        @click="emit('refresh')"
      >
        <RefreshCw class="toolbar-icon" :class="{ spinning: loading }" />
      </button>
      <button
        type="button"
        class="toolbar-btn"
        data-tooltip="收起列表"
        @click="emit('close')"
      >
        <X class="toolbar-icon" />
      </button>
    </div>

    <div v-if="loading && apps.length === 0" class="picker-state">
      <Loader2 class="state-icon spinning" />
      <span>正在扫描当前打开的应用…</span>
    </div>

    <div v-else-if="apps.length === 0" class="picker-state">
      <span>{{ search.trim() ? '没有找到匹配的应用' : '当前没有检测到其他可见应用窗口' }}</span>
    </div>

    <div v-else class="picker-list">
      <button
        v-for="app in apps"
        :key="app.processName"
        type="button"
        class="picker-item"
        :class="{ selected: isExcluded(app.processName) }"
        @click="emit('toggle', app)"
      >
        <img v-if="app.iconDataUrl" :src="app.iconDataUrl" alt="" class="app-icon" />
        <span v-else class="app-icon-fallback">
          <AppWindow class="fallback-svg" />
        </span>

        <div class="app-meta">
          <div class="app-title-row">
            <span class="app-name">{{ app.displayName }}</span>
            <span class="app-proc">{{ app.processName }}</span>
          </div>
          <div v-if="app.windowTitle" class="app-window-title">
            {{ app.windowTitle }}
          </div>
        </div>

        <span class="check-badge" :class="{ checked: isExcluded(app.processName) }">
          <Check v-if="isExcluded(app.processName)" class="check-icon" />
        </span>
      </button>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.running-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: $radius-lg;
  background: var(--input-bg, rgba(0, 0, 0, 0.05));
  border: 1px solid var(--input-border, rgba(255, 255, 255, 0.08));
}

.picker-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 10px;
  width: 14px;
  height: 14px;
  color: var(--text-muted);
  pointer-events: none;
}

.search-input {
  width: 100%;
  height: 32px;
  padding: 0 10px 0 30px;
  border-radius: $radius-md;
  border: 1px solid var(--input-border, rgba(255, 255, 255, 0.08));
  background: var(--popover-bg);
  color: var(--text-primary);
  font-size: 12px;
  outline: none;
  transition: border-color $transition-fast;

  &:focus {
    border-color: var(--accent-color);
  }
}

.toolbar-btn {
  @include flex-center;

  width: 32px;
  height: 32px;
  border-radius: $radius-md;
  border: 1px solid var(--btn-border, rgba(255, 255, 255, 0.08));
  background: var(--btn-bg, rgba(255, 255, 255, 0.03));
  color: var(--text-secondary);
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color $transition-fast,
    color $transition-fast,
    transform 0.18s cubic-bezier(0.2, 0, 0, 1);

  &:hover:not(:disabled) {
    background: var(--btn-hover-bg);
    color: var(--text-primary);
  }

  &:active:not(:disabled) {
    transform: scale(0.985);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.toolbar-icon,
.state-icon {
  width: 14px;
  height: 14px;
}

.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.picker-state {
  @include flex-center;

  gap: 8px;
  padding: 20px 12px;
  color: var(--text-muted);
  font-size: 12px;
}

.picker-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 220px;
  overflow-y: auto;
  padding-right: 2px;
}

.picker-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 10px;
  border-radius: $radius-md;
  border: 1px solid transparent;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition:
    background-color $transition-fast,
    border-color $transition-fast,
    transform 0.18s cubic-bezier(0.2, 0, 0, 1);

  &:hover {
    background: var(--btn-hover-bg, rgba(255, 255, 255, 0.06));
  }

  &:active {
    transform: scale(0.985);
  }

  &.selected {
    background: var(--accent-light);
    border-color: rgba(99, 102, 241, 0.25);
  }
}

.app-icon,
.app-icon-fallback {
  width: 22px;
  height: 22px;
  border-radius: 5px;
  flex-shrink: 0;
}

.app-icon-fallback {
  @include flex-center;

  background: var(--btn-bg, rgba(255, 255, 255, 0.06));
  color: var(--text-muted);

  .fallback-svg {
    width: 13px;
    height: 13px;
  }
}

.app-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.app-title-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.app-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.app-proc {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.app-window-title {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.check-badge {
  @include flex-center;

  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1px solid var(--btn-border, rgba(255, 255, 255, 0.14));
  color: #fff;
  flex-shrink: 0;
  transition: background-color $transition-fast, border-color $transition-fast;

  &.checked {
    background: var(--accent-color);
    border-color: var(--accent-color);
  }

  .check-icon {
    width: 12px;
    height: 12px;
  }
}
</style>
