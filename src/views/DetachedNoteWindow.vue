<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { Copy, Minus, Pin, Square, X } from '@lucide/vue';
import NoteCard from '@modules/NoteCard/NoteCard.vue';
import Toast from '@components/Toast.vue';
import ConfirmModal from '@components/ConfirmModal.vue';
import ImagePreviewModal from '@components/ImagePreviewModal.vue';
import { COLOR_PRESETS, useStickyNotesStore } from '@stores/stickyNotes';
import {
  assertUnreachablePlatform,
  getOsPlatform,
  getOsRelease,
  getPlatformCapabilities,
  getRuntimePlatform
} from '@utils/storage';
import { desktopBridge } from '../infrastructure/desktop/desktopBridge';
import { eventBus } from '../domain/events/DomainEventBus';
import {
  applyRendererWindowBounds,
  computeDetachedNoteMaximizeToggle,
  getCurrentRendererWindowBounds,
  getDetachedNoteId,
  isWindows10ClientEdgeClip,
  resolveRendererWorkAreaBounds,
  type WindowBounds
} from '../infrastructure/windows/detachedNoteWindow';
import type { Note } from '@type';
import { useDetachedNoteDocking } from './useDetachedNoteDocking';

const store = useStickyNotesStore();
const noteId = getDetachedNoteId();
const platform = getRuntimePlatform();
useDetachedNoteDocking(platform, noteId);
const capabilities = getPlatformCapabilities(platform);
const isReady = ref(false);
const isAlwaysOnTop = ref(false);
const isMaximized = ref(false);
const isEntered = ref(false);
const isWin10ClientClip = isWindows10ClientEdgeClip(getOsPlatform(), getOsRelease());
const rendererRestoreBounds = ref<WindowBounds | null>(null);
const unsubscribeCallbacks: Array<() => void> = [];

const playEnterAnimation = () => {
  if (isEntered.value) return;
  // 双 rAF 先画出透明起始帧，再放大渐入；否则会直接整窗出现
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      isEntered.value = true;
    });
  });
};

const note = computed(() => {
  if (!noteId) return null;
  return store.allNotes.find(item => item.id === noteId && !item.isDeleted) || null;
});

const windowColorStyle = computed(() => {
  const preset = COLOR_PRESETS[note.value?.color || 'yellow'] || COLOR_PRESETS.yellow;
  return {
    '--detached-note-bg': preset.lightBg,
    '--detached-note-bg-dark': preset.darkBg,
    '--detached-note-border': preset.lightBorder,
    '--detached-note-border-dark': preset.darkBorder,
    '--detached-note-text': preset.lightText,
    '--detached-note-text-dark': preset.darkText,
    '--detached-note-btn-hover-bg': preset.lightBtnHoverBg,
    '--detached-note-btn-hover-color': preset.lightBtnHoverColor,
    '--detached-note-btn-hover-bg-dark': preset.darkBtnHoverBg,
    '--detached-note-btn-hover-color-dark': preset.darkBtnHoverColor
  };
});

const closeWindow = () => {
  window.close();
};

const toggleAlwaysOnTop = () => {
  if (!noteId) return;
  switch (platform) {
    case 'utools':
      if (!window.services?.detachedNote) return;
      isAlwaysOnTop.value = !isAlwaysOnTop.value;
      window.services.detachedNote.requestAlwaysOnTop(noteId, isAlwaysOnTop.value);
      break;
    case 'electron':
      isAlwaysOnTop.value = !isAlwaysOnTop.value;
      desktopBridge.setDetachedWindowAlwaysOnTop(isAlwaysOnTop.value);
      break;
    case 'browser':
      break;
    default:
      assertUnreachablePlatform(platform);
  }
};

const minimizeWindow = () => {
  if (!noteId) return;
  switch (platform) {
    case 'utools':
      if (window.services?.detachedNote?.requestMinimize) {
        window.services.detachedNote.requestMinimize(noteId);
      } else if (window.utools?.sendToParent) {
        window.utools.sendToParent('moment-notes:detached-note-minimize', noteId);
      }
      break;
    case 'electron':
      desktopBridge.minimizeDetachedWindow();
      break;
    case 'browser':
      break;
    default:
      assertUnreachablePlatform(platform);
  }
};

const toggleMaximize = () => {
  const currentBounds = getCurrentRendererWindowBounds();
  switch (platform) {
    case 'utools':
      if (window.services?.detachedNote && noteId) {
        window.services.detachedNote.requestToggleMaximize(noteId, currentBounds);
        return;
      }
      break;
    case 'electron':
    case 'browser':
      break;
    default:
      assertUnreachablePlatform(platform);
  }

  const plan = computeDetachedNoteMaximizeToggle({
    currentBounds,
    workArea: resolveRendererWorkAreaBounds(),
    restoreBounds: rendererRestoreBounds.value
  });
  if (platform === 'electron' && plan.maximized) desktopBridge.setDetachedWindowMaximized(true);
  applyRendererWindowBounds(plan.nextBounds);
  if (platform === 'electron' && !plan.maximized) desktopBridge.setDetachedWindowMaximized(false);
  rendererRestoreBounds.value = plan.nextRestoreBounds;
  isMaximized.value = plan.maximized;
};

const notifyParentChanged = () => {
  if (!noteId) return;
  switch (platform) {
    case 'utools':
      window.services?.detachedNote?.notifyParentChanged(noteId);
      break;
    case 'electron':
    case 'browser':
      break;
    default:
      assertUnreachablePlatform(platform);
  }
};

onMounted(() => {
  document.documentElement.classList.add('detached-note-window');
  document.body.classList.add('detached-note-window');

  store.loadData();
  store.initTheme(platform);
  isReady.value = true;

  const registerStorageSync = () => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'sticky_notes_notes') {
        store.reloadNotes();
      }
    };
    window.addEventListener('storage', handleStorage);
    unsubscribeCallbacks.push(() => window.removeEventListener('storage', handleStorage));
    playEnterAnimation();
  };

  switch (platform) {
    case 'utools':
      if (window.services?.detachedNote) {
        unsubscribeCallbacks.push(
          window.services.detachedNote.onRefreshRequested(() => {
            store.reloadNotes();
          }),
          window.services.detachedNote.onMaximizeChanged((maximized: boolean) => {
            isMaximized.value = maximized;
            if (!maximized) {
              rendererRestoreBounds.value = null;
            }
          }),
          // 等主进程剥完 DWM 系统边框后再入场，不要在 focus 时抢先播放
          window.services.detachedNote.onWindowShown
            ? window.services.detachedNote.onWindowShown(() => {
                playEnterAnimation();
              })
            : () => undefined
        );
        // 通知父窗口子窗口已挂载并就绪，可剥除边框并触发入场
        if (noteId) {
          window.services.detachedNote.notifyReady?.(noteId);
        }
      } else {
        playEnterAnimation();
      }
      break;
    case 'electron':
    case 'browser':
      registerStorageSync();
      break;
    default:
      assertUnreachablePlatform(platform);
  }

  // 漏收 shown 时避免窗口一直透明；正常路径会先剥边再入场，此定时器只是兜底
  const enterFallbackTimer = window.setTimeout(playEnterAnimation, 500);
  unsubscribeCallbacks.push(() => window.clearTimeout(enterFallbackTimer));

  unsubscribeCallbacks.push(
    eventBus.subscribe<Note>('NOTE_UPDATED', event => {
      if (event.payload.id === noteId) {
        notifyParentChanged();
      }
    }),
    eventBus.subscribe<string>('NOTE_DELETED', event => {
      if (event.payload !== noteId) return;
      notifyParentChanged();
      window.setTimeout(closeWindow, 0);
    })
  );
});

onUnmounted(() => {
  unsubscribeCallbacks.splice(0).forEach(unsubscribe => unsubscribe());
  document.documentElement.classList.remove('detached-note-window');
  document.body.classList.remove('detached-note-window');
});
</script>

<template>
  <main
    class="detached-note-shell"
    :class="{
      'is-maximized': isMaximized,
      'is-entered': isEntered,
      'is-win10-client-clip': isWin10ClientClip
    }"
    :style="windowColorStyle"
  >
    <div class="window-drag-region" aria-hidden="true"></div>

    <div class="window-controls">
      <button
        v-if="capabilities.nativeDetachedWindowControls"
        class="window-control pin-btn"
        :class="{ active: isAlwaysOnTop }"
        :aria-label="isAlwaysOnTop ? '取消窗口置顶' : '窗口置顶'"
        :data-tooltip="isAlwaysOnTop ? '取消窗口置顶' : '窗口置顶'"
        @click="toggleAlwaysOnTop"
      >
        <Pin class="window-control-icon pin-icon" />
      </button>
      <button
        v-if="capabilities.nativeDetachedWindowControls"
        class="window-control minimize-btn"
        aria-label="最小化到任务栏"
        data-tooltip="最小化到任务栏"
        @click="minimizeWindow"
      >
        <Minus class="window-control-icon minimize-icon" />
      </button>
      <button
        class="window-control maximize-btn"
        :class="{ active: isMaximized }"
        :aria-label="isMaximized ? '向下还原' : '最大化'"
        :data-tooltip="isMaximized ? '向下还原' : '最大化'"
        @click="toggleMaximize"
      >
        <Copy v-if="isMaximized" class="window-control-icon restore-icon" />
        <Square v-else class="window-control-icon maximize-icon" />
      </button>
      <button
        class="window-control close-btn"
        aria-label="关闭便签"
        data-tooltip="关闭便签"
        @click="closeWindow"
      >
        <X class="window-control-icon" />
      </button>
    </div>

    <div v-if="isReady && note" class="note-window-content">
      <NoteCard :note="note" :is-full-screen="true" />
    </div>

    <div v-else-if="isReady" class="note-missing-state">
      <p>便签不存在或已被删除</p>
      <button class="close-missing-btn" @click="closeWindow">
        关闭
      </button>
    </div>

    <Toast />
    <ConfirmModal />
    <ImagePreviewModal />
  </main>
</template>

<style lang="scss" scoped>
:global(html.detached-note-window),
:global(body.detached-note-window) {
  background: transparent !important;
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border: none !important;
}

.detached-note-shell {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
  border-radius: $radius-xl;
  box-sizing: border-box;
  background: var(--detached-note-bg);
  border: 1px solid var(--detached-note-border);
  color: var(--text-primary);
  box-shadow: none;
  // 先保持透明，给主进程留出剥 DWM 系统黑边的时间；is-entered 后再放大渐入
  opacity: 0;
  transform: scale(0.92);
  transform-origin: center center;
  transition:
    border-radius 0.15s ease,
    border-color 0.15s ease,
    opacity $transition-slow,
    transform $transition-bounce;

  &.is-entered {
    opacity: 1;
    transform: scale(1);
  }

  // Win10 DWM 会裁掉无边框分层窗客户区右/下 1px，边框让出该像素；最大化已无边框，保持铺满
  &.is-win10-client-clip:not(.is-maximized) {
    width: calc(100% - 1px);
    height: calc(100% - 1px);
  }

  &.is-maximized {
    border-radius: 0;
    border: none;
    opacity: 1;
    transform: none;
  }

  .dark-theme &,
  &.dark-theme {
    background: var(--detached-note-bg-dark);
    border-color: var(--detached-note-border-dark);
    box-shadow: none;

    &.is-maximized {
      border: none;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .detached-note-shell {
    opacity: 1;
    transform: none;
    transition: border-radius 0.15s ease, border-color 0.15s ease;
  }
}

.window-drag-region {
  position: absolute;
  inset: 0 160px auto 0;
  height: 42px;
  z-index: 120;
  -webkit-app-region: drag;
}

.window-controls {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 130;
  display: flex;
  align-items: center;
  gap: 8px;
  -webkit-app-region: no-drag;
}

.window-control {
  width: 28px;
  height: 28px;
  padding: 6px;
  border-radius: $radius-round;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--detached-note-border);
  color: var(--detached-note-text);
  box-shadow: var(--shadow-sm);
  transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s, color 0.2s;

  .dark-theme & {
    background: var(--detached-note-border-dark);
    color: var(--detached-note-text-dark);
  }

  &.pin-btn {
    &:hover {
      transform: scale(1.1) rotate(15deg);
      background: var(--detached-note-btn-hover-bg);
      color: var(--detached-note-btn-hover-color);

      .dark-theme & {
        background: var(--detached-note-btn-hover-bg-dark);
        color: var(--detached-note-btn-hover-color-dark);
      }
    }

    &.active {
      transform: scale(1.05);
      background: var(--detached-note-btn-hover-bg);
      color: var(--detached-note-btn-hover-color);

      .dark-theme & {
        background: var(--detached-note-btn-hover-bg-dark);
        color: var(--detached-note-btn-hover-color-dark);
      }

      .pin-icon {
        transform: rotate(45deg);
        fill: currentColor;
      }
    }
  }

  &.minimize-btn,
  &.maximize-btn {
    &:hover {
      transform: scale(1.1);
      background: var(--detached-note-btn-hover-bg);
      color: var(--detached-note-btn-hover-color);

      .dark-theme & {
        background: var(--detached-note-btn-hover-bg-dark);
        color: var(--detached-note-btn-hover-color-dark);
      }
    }
  }

  &.close-btn {
    &:hover {
      transform: scale(1.1);
      background: var(--danger-hover-bg);
      color: var(--danger-color);
    }
  }
}

.window-control-icon {
  width: 14px;
  height: 14px;
  transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.note-window-content {
  width: 100%;
  height: 100%;
}

.note-window-content :deep(.note-card.is-full-screen) {
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  padding-top: 48px;
}

.note-window-content :deep(.absolute-edit-btn) {
  top: 46px;
}

.note-missing-state {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: var(--text-secondary);
}

.close-missing-btn {
  padding: 7px 16px;
  border-radius: 7px;
  background: var(--btn-bg);
  border: 1px solid var(--btn-border);
  color: var(--text-primary);

  &:hover {
    background: var(--btn-hover-bg);
    border-color: var(--btn-hover-border);
  }
}
</style>
