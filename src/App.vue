<script lang="ts" setup>
import { onMounted, onUnmounted } from 'vue';
import { useStickyNotesStore } from '@stores/stickyNotes';
import { useDesktopStore } from '@stores/desktopStore';
import { assertUnreachablePlatform, getPlatformCapabilities, getRuntimePlatform } from '@utils/storage';
import Dashboard from '@views/Dashboard.vue';
import BackgroundSurface from '@components/BackgroundSurface.vue';
import ImagePreviewModal from '@components/ImagePreviewModal.vue';
import NotePreviewModal from '@components/NotePreviewModal.vue';
import { resolveValidCategoryId } from './domain/category/categoryRules';
import { eventBus } from './domain/events/DomainEventBus';
import {
  bindUtoolsDetachedNoteDocking,
  handleDetachedNoteReady,
  minimizeDetachedNoteWindow,
  refreshDetachedNoteWindows,
  setDetachedNoteWindowAlwaysOnTop,
  toggleDetachedNoteWindowMaximize
} from './infrastructure/windows/detachedNoteWindow';

const store = useStickyNotesStore();
const desktopStore = useDesktopStore();
const platform = getRuntimePlatform();
const capabilities = getPlatformCapabilities(platform);
const unsubscribeCallbacks: Array<() => void> = [];

onMounted(() => {
  const isDevMode =
    import.meta.env.DEV ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    (typeof window !== 'undefined' && (window as any).utools?.isDev?.());

  if (isDevMode) {
    (window as any).resetTags = store.devResetTags;
    (window as any).resetNotes = store.devResetNotes;
    (window as any).resetAllData = store.devResetAllData;
    (window as any).removeTestNotes = () => {
      const raw = localStorage.getItem('sticky_notes_notes');
      if (raw) {
        try {
          const list = JSON.parse(raw);
          const filtered = list.filter((n: any) => !String(n.id).startsWith('test-note-'));
          localStorage.setItem('sticky_notes_notes', JSON.stringify(filtered));
        } catch (e) {
          console.error(e);
        }
      }
      store.reloadNotes();
      store.showToast('已清除所有测试便签', 'success');
    };
    console.log('%c[Dev Helper] 已挂载开发重置控制台指令: ', 'color: #3b82f6; font-weight: bold;');
    console.log('- resetTags(): 清空所有便签的标签(tags)');
    console.log('- resetNotes(): 重置所有便签内容为默认欢迎便签');
    console.log('- removeTestNotes(): 一键清除所有自动生成的测试便签');
    console.log('- resetAllData(): 清空缓存，完全重置分类与便签数据');
  }

  if (capabilities.fluentDesktopShell) {
    document.documentElement.classList.add('is-desktop-shell');
  }

  const registerStorageSync = () => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'sticky_notes_notes') {
        store.reloadNotes();
      }
    };
    window.addEventListener('storage', handleStorage);
    unsubscribeCallbacks.push(() => window.removeEventListener('storage', handleStorage));
  };

  switch (platform) {
    case 'utools': {
      let active = true;
      unsubscribeCallbacks.push(() => { active = false; });
      unsubscribeCallbacks.push(bindUtoolsDetachedNoteDocking());
      void desktopStore.init();
      const detachedNoteService = window.services?.detachedNote;
      if (detachedNoteService) {
        unsubscribeCallbacks.push(
          detachedNoteService.onReady?.((noteId: string) => {
            handleDetachedNoteReady(noteId);
          }) ?? (() => {}),
          detachedNoteService.onChildChanged(() => {
            store.reloadNotes();
            refreshDetachedNoteWindows();
          }),
          detachedNoteService.onAlwaysOnTopRequested(({ noteId, alwaysOnTop }) => {
            setDetachedNoteWindowAlwaysOnTop(noteId, alwaysOnTop);
          }),
          detachedNoteService.onToggleMaximizeRequested(({ noteId, currentBounds }) => {
            toggleDetachedNoteWindowMaximize(noteId, currentBounds);
          }),
          detachedNoteService.onMinimizeRequested?.((noteId: string) => {
            minimizeDetachedNoteWindow(noteId);
          }) ?? (() => {})
        );
      }

      // 监听 uTools 插件进入事件
      window.utools.onPluginEnter((action: any) => {
        if (!active) return;
        void desktopStore.init();
        // 触发数据加载以保证是最新的
        store.loadData();

        // 自动同步/更新主题
        store.initTheme('utools');

        // 判断是否是通过超级面板打开
        const isSuperPanel = action.code === 'save_note' || action.type === 'over';

        if (isSuperPanel) {
          // 读取并校验超级面板默认的打开分类
          const finalCategory = resolveValidCategoryId(store.superPanelDefaultCategory, store.categories, 'all');

          // uTools 提供了强大的文本输入匹配能力，支持将用户选中的文本快速保存
          // action.type 为 'text' 或 'over' (文本匹配指令)
          if (action.type === 'over') {
            const textPayload = action.payload;
            if (textPayload && textPayload.trim()) {
              // 新建便签保存到 finalCategory 分类下
              const newNote = store.addNote(finalCategory, textPayload.trim(), '💡 快捷导入');
              store.showToast('已自动从输入源新建便签');
              if (newNote && newNote.categoryId) {
                store.currentCategoryId = newNote.categoryId;
              }
            } else {
              store.currentCategoryId = finalCategory;
            }
          } else {
            store.currentCategoryId = finalCategory;
          }
        }
      });
      break;
    }
    case 'electron':
      registerStorageSync();
      // 桌面应用形态：把全局唤起快捷键、失焦隐藏两项设置同步给主进程
      void desktopStore.init();
      break;
    case 'browser':
      registerStorageSync();
      break;
    default:
      assertUnreachablePlatform(platform);
  }

  unsubscribeCallbacks.push(
    eventBus.subscribe('NOTE_CREATED', refreshDetachedNoteWindows),
    eventBus.subscribe('NOTE_UPDATED', refreshDetachedNoteWindows),
    eventBus.subscribe('NOTE_DELETED', refreshDetachedNoteWindows),
    eventBus.subscribe('NOTE_RESTORED', refreshDetachedNoteWindows)
  );
});

onUnmounted(() => {
  unsubscribeCallbacks.splice(0).forEach(unsubscribe => unsubscribe());
});
</script>

<template>
  <div class="app-wrapper" :class="{ 'is-desktop-shell': capabilities.fluentDesktopShell }">
    <BackgroundSurface />
    <Dashboard />
    <ImagePreviewModal />
    <NotePreviewModal />
  </div>
</template>

<style lang="scss">
.app-wrapper {
  position: relative;
  isolation: isolate;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
}
</style>
