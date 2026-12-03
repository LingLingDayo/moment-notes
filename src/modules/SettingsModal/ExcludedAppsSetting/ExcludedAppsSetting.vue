<script lang="ts" setup>
import { AppWindow, Crosshair, FolderOpen, Monitor, Plus, ShieldOff, Trash2, X } from '@lucide/vue';
import SettingWrapper from '../controls/SettingWrapper.vue';
import type { SettingItem } from '../settingsConfig';
import RunningAppPicker from './RunningAppPicker.vue';
import { useExcludedAppsEditor } from './useExcludedAppsEditor';

defineProps<{
  item: SettingItem;
}>();

const captureTooltip = `点击后切到目标游戏或软件窗口，会自动识别并添加。
部分游戏桌面图标只是启动器；若进游戏后热键仍会触发，请在进入游戏画面后再次使用「切窗口识别」添加游戏本体。`;

const {
  excludedApps,
  triggerEnabled,
  iconMap,
  pickerOpen,
  pickerLoading,
  pickerSearch,
  filteredRunningApps,
  isCapturing,
  manualInputOpen,
  manualInput,
  manualError,
  pickFilesTooltip,
  manualInputPlaceholder,
  isExcluded,
  togglePicker,
  closePicker,
  refreshRunningApps,
  toggleRunningApp,
  startCapture,
  cancelCapture,
  pickFromFiles,
  toggleManualInput,
  submitManualInput,
  removeApp,
  clearAll
} = useExcludedAppsEditor();
</script>

<template>
  <SettingWrapper :item="item">
    <div class="excluded-apps-editor" :class="{ inactive: !triggerEnabled }">
      <div v-if="!triggerEnabled" class="paused-hint">
        当前已停用全局唤起快捷键；开启后以下屏蔽规则将自动生效。
      </div>

      <!-- 4 种人性化添加入口 -->
      <div class="action-bar">
        <button
          type="button"
          class="add-btn"
          :class="{ active: pickerOpen }"
          data-tooltip="从当前已经打开的窗口中直接勾选，不用记程序名"
          @click="togglePicker"
        >
          <Monitor class="btn-icon" />
          <span>运行中应用</span>
        </button>

        <button
          type="button"
          class="add-btn"
          :class="{ active: isCapturing }"
          :data-tooltip="isCapturing ? '再次点击取消识别' : captureTooltip"
          @click="startCapture"
        >
          <Crosshair class="btn-icon" />
          <span>{{ isCapturing ? '取消识别' : '切窗口识别' }}</span>
        </button>

        <button
          type="button"
          class="add-btn"
          :data-tooltip="pickFilesTooltip"
          @click="pickFromFiles"
        >
          <FolderOpen class="btn-icon" />
          <span>选择程序</span>
        </button>

        <button
          type="button"
          class="add-btn"
          :class="{ active: manualInputOpen }"
          data-tooltip="适合已知程序进程名的进阶用户手动填写"
          @click="toggleManualInput"
        >
          <Plus class="btn-icon" />
          <span>手动输入</span>
        </button>
      </div>

      <!-- 切窗口识别中的实时引导提示条 -->
      <div v-if="isCapturing" class="capture-banner" role="status">
        <span class="pulse-dot"></span>
        <span class="capture-text">
          请切换到要屏蔽的窗口，停留片刻自动识别…
        </span>
        <button type="button" class="banner-cancel-btn" @click="cancelCapture">
          取消
        </button>
      </div>

      <!-- 运行中应用挑选面板 -->
      <RunningAppPicker
        v-if="pickerOpen"
        v-model:search="pickerSearch"
        :apps="filteredRunningApps"
        :loading="pickerLoading"
        :is-excluded="isExcluded"
        @refresh="refreshRunningApps"
        @close="closePicker"
        @toggle="toggleRunningApp"
      />

      <!-- 手动输入折叠区 -->
      <div v-if="manualInputOpen" class="manual-box">
        <div class="manual-row">
          <input
            v-model="manualInput"
            type="text"
            class="manual-input"
            :placeholder="manualInputPlaceholder"
            @keydown.enter.prevent="submitManualInput"
          />
          <button type="button" class="manual-submit-btn" @click="submitManualInput">
            添加
          </button>
        </div>
        <div v-if="manualError" class="manual-error">
          {{ manualError }}
        </div>
      </div>

      <!-- 已屏蔽应用列表 -->
      <div class="excluded-list-card">
        <div class="list-header">
          <span class="list-count">
            已屏蔽应用<template v-if="excludedApps.length > 0">（{{ excludedApps.length }}）</template>
          </span>
          <button
            v-if="excludedApps.length > 0"
            type="button"
            class="clear-btn"
            data-tooltip="移除全部已屏蔽应用"
            @click="clearAll"
          >
            <Trash2 class="clear-icon" />
            <span>清空</span>
          </button>
        </div>

        <div v-if="excludedApps.length === 0" class="empty-state">
          <ShieldOff class="empty-icon" />
          <span>暂无屏蔽应用，快捷键对所有程序生效</span>
        </div>

        <TransitionGroup v-else name="rule-list" tag="div" class="rule-list">
          <div
            v-for="rule in excludedApps"
            :key="rule.processName"
            class="rule-item"
          >
            <img
              v-if="rule.executablePath && iconMap[rule.executablePath]"
              :src="iconMap[rule.executablePath]"
              alt=""
              class="rule-icon"
            />
            <span v-else class="rule-icon-fallback">
              <AppWindow class="fallback-svg" />
            </span>

            <div class="rule-info">
              <span class="rule-display-name">{{ rule.displayName }}</span>
              <span class="rule-process-name">{{ rule.processName }}</span>
            </div>

            <button
              type="button"
              class="remove-btn"
              :data-tooltip="`取消屏蔽 ${rule.displayName}`"
              @click="removeApp(rule.processName)"
            >
              <X class="remove-icon" />
            </button>
          </div>
        </TransitionGroup>
      </div>
    </div>
  </SettingWrapper>
</template>

<style lang="scss" scoped>
.excluded-apps-editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  margin-top: 4px;

  &.inactive {
    opacity: 0.72;
  }
}

.paused-hint {
  padding: 8px 12px;
  border-radius: $radius-md;
  background: var(--input-bg, rgba(0, 0, 0, 0.05));
  color: var(--text-muted);
  font-size: 11.5px;
}

.action-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.add-btn {
  @include flex-center;

  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: $radius-md;
  border: 1px solid var(--btn-border, rgba(255, 255, 255, 0.08));
  background: var(--btn-bg, rgba(255, 255, 255, 0.04));
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 14px;
  cursor: pointer;
  transition:
    background-color $transition-fast,
    border-color $transition-fast,
    color $transition-fast,
    transform 0.18s cubic-bezier(0.2, 0, 0, 1);

  &:hover {
    background: var(--btn-hover-bg);
    color: var(--text-primary);
    border-color: var(--btn-hover-border);
  }

  &:active {
    transform: scale(0.985);
  }

  &.active {
    background: var(--accent-light);
    color: var(--accent-color);
    border-color: rgba(99, 102, 241, 0.3);
    font-weight: 600;
  }

  .btn-icon {
    display: block;
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }
}

.capture-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
  border-radius: $radius-lg;
  background: var(--accent-light);
  border: 1px solid rgba(99, 102, 241, 0.3);
  color: var(--text-primary);
  font-size: 12px;
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: $radius-round;
  background: var(--accent-color);
  flex-shrink: 0;
  animation: pulse 1.2s ease-in-out infinite;
}

@keyframes pulse {
  0%,
  100% {
    transform: scale(0.9);
    opacity: 0.6;
  }
  50% {
    transform: scale(1.25);
    opacity: 1;
  }
}

.capture-text {
  flex: 1;
  min-width: 0;
  line-height: 1.45;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.banner-cancel-btn {
  padding: 4px 10px;
  border-radius: $radius-sm;
  border: 1px solid var(--btn-border);
  background: var(--popover-bg);
  color: var(--text-secondary);
  font-size: 11.5px;
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    color: var(--text-primary);
  }
}

.manual-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: $radius-lg;
  background: var(--input-bg, rgba(0, 0, 0, 0.05));
  border: 1px solid var(--input-border, rgba(255, 255, 255, 0.08));
}

.manual-row {
  display: flex;
  gap: 8px;
}

.manual-input {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border-radius: $radius-md;
  border: 1px solid var(--input-border, rgba(255, 255, 255, 0.08));
  background: var(--popover-bg);
  color: var(--text-primary);
  font-size: 12px;
  outline: none;

  &:focus {
    border-color: var(--accent-color);
  }
}

.manual-submit-btn {
  height: 32px;
  padding: 0 14px;
  border-radius: $radius-md;
  background: var(--accent-color);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    opacity: 0.92;
  }
}

.manual-error {
  font-size: 11.5px;
  color: var(--danger-color, #ef4444);
}

.excluded-list-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: $radius-lg;
  background: var(--input-bg, rgba(0, 0, 0, 0.04));
  border: 1px solid var(--input-border, rgba(255, 255, 255, 0.07));
}

.list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.list-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.clear-btn {
  @include flex-center;

  gap: 4px;
  padding: 3px 8px;
  border-radius: $radius-sm;
  color: var(--text-muted);
  font-size: 11.5px;
  cursor: pointer;
  transition:
    background-color $transition-fast,
    color $transition-fast,
    transform 0.18s cubic-bezier(0.2, 0, 0, 1);

  &:hover {
    background: var(--danger-hover-bg, rgba(239, 68, 68, 0.1));
    color: var(--danger-color, #ef4444);
  }

  &:active {
    transform: scale(0.985);
  }

  .clear-icon {
    width: 12px;
    height: 12px;
  }
}

.empty-state {
  @include flex-center;

  gap: 8px;
  padding: 14px 8px;
  color: var(--text-muted);
  font-size: 12px;

  .empty-icon {
    width: 15px;
    height: 15px;
    opacity: 0.75;
  }
}

.rule-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rule-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border-radius: $radius-md;
  background: var(--popover-bg);
  border: 1px solid var(--btn-border, rgba(255, 255, 255, 0.06));
}

.rule-icon,
.rule-icon-fallback {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  flex-shrink: 0;
}

.rule-icon-fallback {
  @include flex-center;

  background: var(--btn-bg, rgba(255, 255, 255, 0.06));
  color: var(--text-muted);

  .fallback-svg {
    width: 12px;
    height: 12px;
  }
}

.rule-info {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.rule-display-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rule-process-name {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.remove-btn {
  @include flex-center;

  width: 24px;
  height: 24px;
  border-radius: $radius-sm;
  color: var(--text-muted);
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color $transition-fast,
    color $transition-fast,
    transform 0.18s cubic-bezier(0.2, 0, 0, 1);

  &:hover {
    background: var(--danger-hover-bg, rgba(239, 68, 68, 0.1));
    color: var(--danger-color, #ef4444);
  }

  &:active {
    transform: scale(0.985);
  }

  .remove-icon {
    width: 13px;
    height: 13px;
  }
}

.rule-list-enter-active,
.rule-list-leave-active {
  transition: opacity $transition-fast, transform $transition-fast;
}

.rule-list-enter-from,
.rule-list-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

</style>
