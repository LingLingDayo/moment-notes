import { ref, computed, onMounted, onUnmounted, getCurrentInstance } from 'vue';
import { useStickyNotesStore } from '@stores/stickyNotes';
import { useUiStore } from '@stores/uiStore';
import { useNoteStore } from '@stores/noteStore';
import { useShortcutStore } from '@stores/shortcutStore';
import { useDesktopStore } from '@stores/desktopStore';
import {
  DETACHED_EDGE_DOCKING_SETTING,
  HIDE_ON_BLUR_SETTING
} from '../../domain/desktop/DesktopSettings';

export function useSettings() {
  const store = useStickyNotesStore();
  const uiStore = useUiStore();
  const noteStore = useNoteStore();
  const shortcutStore = useShortcutStore();
  const desktopStore = useDesktopStore();
  const activeTab = ref<string>('general');
  const fileInputRef = ref<HTMLInputElement | null>(null);

  // 双向绑定映射器，负责 Setter 拦截与 Pinia Store 的 side-effects 同步
  const getSettingValue = (key: string) => {
    return computed({
      get() {
        const shortcut = shortcutStore.shortcuts.find(s => s.id === key);
        if (shortcut) {
          return shortcut.currentKey;
        }
        if (key === HIDE_ON_BLUR_SETTING.key) {
          return desktopStore.hideOnBlur;
        }
        if (key === DETACHED_EDGE_DOCKING_SETTING.key) {
          return desktopStore.detachedEdgeDocking;
        }
        if (key in uiStore) {
          return (uiStore as any)[key];
        }
        if (key in noteStore) {
          return (noteStore as any)[key];
        }
        return (store as any)[key];
      },
      set(val) {
        const shortcut = shortcutStore.shortcuts.find(s => s.id === key);
        if (shortcut) {
          shortcutStore.updateShortcut(key, val);
          return;
        }
        if (key === HIDE_ON_BLUR_SETTING.key) {
          void desktopStore.setHideOnBlur(val);
          return;
        }
        if (key === DETACHED_EDGE_DOCKING_SETTING.key) {
          void desktopStore.setDetachedEdgeDocking(val);
          return;
        }
        if (key === 'sortMode') {
          noteStore.setSortMode(val);
          return;
        }
        if (key === 'sortOrder') {
          noteStore.setSortOrder(val);
          return;
        }
        uiStore.setSetting(key, val, noteStore.currentCategoryId);
      }
    });
  };

  // 备份与恢复操作
  const triggerFileInput = () => {
    // 系统的文件选择框会抢走焦点：先挂起失焦自动隐藏，否则窗口会连同选择框一起被收走
    desktopStore.suspendAutoHideUntilFocus();
    fileInputRef.value?.click();
  };

  const handleFileImport = (event: Event) => {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;

    store.prepareImportFile(file);
    target.value = '';
  };

  const exportBackup = () => {
    store.openExportModal();
  };

  const cleanOrphanImages = async () => {
    const ok = await store.askConfirm(
      '清理未使用的图片？',
      '系统将扫描所有便签（包括最近删除），彻底删除没有任何便签引用的本地图片附件以释放存储空间。'
    );
    if (ok) {
      await store.cleanOrphanImages();
    }
  };

  const close = () => {
    store.closeSettings();
  };

  // 按键关闭弹窗生命周期逻辑
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && store.showSettings) {
      close();
    }
  };

  if (getCurrentInstance()) {
    onMounted(() => window.addEventListener('keydown', handleKeyDown));
    onUnmounted(() => window.removeEventListener('keydown', handleKeyDown));
  }

  return {
    store,
    activeTab,
    fileInputRef,
    getSettingValue,
    triggerFileInput,
    handleFileImport,
    exportBackup,
    cleanOrphanImages,
    close
  };
}
export type UseSettingsReturn = ReturnType<typeof useSettings>;
