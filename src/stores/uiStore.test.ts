import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useNoteStore } from './noteStore';
import { useUiStore } from './uiStore';

describe('uiStore 持久化与规范单测', () => {
  let storeMap: Map<string, string>;

  beforeEach(() => {
    setActivePinia(createPinia());
    storeMap = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (key: string) => storeMap.get(key) || null,
      setItem: (key: string, value: string) => storeMap.set(key, value),
      removeItem: (key: string) => storeMap.delete(key),
      clear: () => storeMap.clear(),
      length: 0,
      key: () => null
    } as any;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('initTheme 应优先使用本地存储，否则按运行平台读取主题', () => {
    const uiStore = useUiStore();
    storeMap.set('sticky_notes_theme', 'dark');
    const utoolsStorage = {
      getItem: (key: string) => storeMap.get(key) ?? null
    };
    vi.stubGlobal('window', {
      utools: { isDarkColors: () => false, dbStorage: utoolsStorage },
      matchMedia: () => ({ matches: false })
    });
    uiStore.initTheme('utools');
    expect(uiStore.isDark).toBe(true);

    storeMap.delete('sticky_notes_theme');
    vi.stubGlobal('window', {
      utools: { isDarkColors: () => true, dbStorage: utoolsStorage },
      matchMedia: () => ({ matches: false })
    });
    uiStore.initTheme('utools');
    expect(uiStore.isDark).toBe(true);

    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false })
    });
    uiStore.initTheme('electron');
    expect(uiStore.isDark).toBe(false);

    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: true })
    });
    uiStore.initTheme('browser');
    expect(uiStore.isDark).toBe(true);
  });

  it('doubleClickNoteAction 默认应为 copyAndPaste 并支持变更', () => {
    const uiStore = useUiStore();
    expect(uiStore.doubleClickNoteAction).toBe('copyAndPaste');

    uiStore.setDoubleClickNoteAction('fullscreen');
    expect(uiStore.doubleClickNoteAction).toBe('fullscreen');

    uiStore.setDoubleClickNoteAction('delete');
    expect(uiStore.doubleClickNoteAction).toBe('delete');

    uiStore.setDoubleClickNoteAction('none');
    expect(uiStore.doubleClickNoteAction).toBe('none');
    expect(globalThis.localStorage.getItem('sticky_notes_double_click_note_action')).toBe('none');

    uiStore.setDoubleClickNoteAction('invalid' as any);
    expect(uiStore.doubleClickNoteAction).toBe('copyAndPaste');
    expect(globalThis.localStorage.getItem('sticky_notes_double_click_note_action')).toBe('copyAndPaste');
  });

  it('doubleClickNoteAction 应在 Store 初始化时读取并修复持久化值', () => {
    storeMap.set('sticky_notes_double_click_note_action', 'fullscreen');
    expect(useUiStore().doubleClickNoteAction).toBe('fullscreen');

    setActivePinia(createPinia());
    storeMap.set('sticky_notes_double_click_note_action', 'invalid');

    expect(useUiStore().doubleClickNoteAction).toBe('copyAndPaste');
    expect(storeMap.get('sticky_notes_double_click_note_action')).toBe('copyAndPaste');
  });

  it('ctrlDoubleClickNoteAction 默认应为 fullscreen 且与普通双击动作独立持久化', () => {
    const uiStore = useUiStore();
    expect(uiStore.ctrlDoubleClickNoteAction).toBe('fullscreen');

    uiStore.setSetting('ctrlDoubleClickNoteAction', 'edit');
    expect(uiStore.ctrlDoubleClickNoteAction).toBe('edit');
    expect(uiStore.doubleClickNoteAction).toBe('copyAndPaste');
    expect(globalThis.localStorage.getItem('sticky_notes_ctrl_double_click_note_action')).toBe('edit');

    uiStore.setCtrlDoubleClickNoteAction('invalid' as any);
    expect(uiStore.ctrlDoubleClickNoteAction).toBe('fullscreen');
    expect(globalThis.localStorage.getItem('sticky_notes_ctrl_double_click_note_action')).toBe('fullscreen');
  });

  it('loadSettings 应同时恢复两种双击动作', () => {
    storeMap.set('sticky_notes_double_click_note_action', 'edit');
    storeMap.set('sticky_notes_ctrl_double_click_note_action', 'delete');

    const uiStore = useUiStore();
    uiStore.loadSettings();

    expect(uiStore.doubleClickNoteAction).toBe('edit');
    expect(uiStore.ctrlDoubleClickNoteAction).toBe('delete');
  });

  it('skipDeleteConfirm 默认应为 false 并支持变更持久化', () => {
    const uiStore = useUiStore();
    expect(uiStore.skipDeleteConfirm).toBe(false);

    uiStore.setSkipDeleteConfirm(true);
    expect(uiStore.skipDeleteConfirm).toBe(true);
    expect(globalThis.localStorage.getItem('sticky_notes_skip_delete_confirm')).toBe('true');

    uiStore.setSkipDeleteConfirm(false);
    expect(uiStore.skipDeleteConfirm).toBe(false);
    expect(globalThis.localStorage.getItem('sticky_notes_skip_delete_confirm')).toBe('false');
  });

  it('enableImmersiveFullscreen 默认应为 false 并支持变更持久化', () => {
    const uiStore = useUiStore();
    expect(uiStore.enableImmersiveFullscreen).toBe(false);

    uiStore.setEnableImmersiveFullscreen(true);
    expect(uiStore.enableImmersiveFullscreen).toBe(true);
    expect(globalThis.localStorage.getItem('sticky_notes_enable_immersive_fullscreen')).toBe('true');

    uiStore.setEnableImmersiveFullscreen(false);
    expect(uiStore.enableImmersiveFullscreen).toBe(false);
    expect(globalThis.localStorage.getItem('sticky_notes_enable_immersive_fullscreen')).toBe('false');
  });

  it('分类独立视图分别恢复已选模式和自定义列数', () => {
    const uiStore = useUiStore();
    const noteStore = useNoteStore();
    uiStore.setCategoryIndependentToolbar(true);
    for (const [category, columns] of [['work', 7], ['ideas', 10]] as const) {
      uiStore.setSetting('gridColumns', 'custom', category);
      uiStore.setSetting('customGridColumns', columns, category);
    }

    uiStore.loadSettings();
    noteStore.applyCategoryViewSettings('work');
    expect(uiStore.gridColumns).toBe('custom');
    expect(uiStore.customGridColumns).toBe(7);
    uiStore.setSetting('customGridColumns', '2.5', 'work');
    expect(uiStore.categoryViewSettings.work?.customGridColumns).toBe(7);
    noteStore.applyCategoryViewSettings('ideas');
    expect(uiStore.gridColumns).toBe('custom');
    expect(uiStore.customGridColumns).toBe(10);
  });

  it('背景外观设置能够安全编解码、持久化并通过 loadSettings 恢复', () => {
    const uiStore = useUiStore();
    expect(uiStore.backgroundMode).toBe('classic');
    expect(uiStore.backgroundPalette).toBe('warm');
    expect(uiStore.backgroundImageId).toBe('');
    expect(uiStore.backgroundOpacity).toBe(28);

    uiStore.setSetting('backgroundMode', 'custom');
    uiStore.setSetting('backgroundPalette', 'ocean');
    uiStore.setSetting('backgroundImageId', 'wallpaper-id');
    uiStore.setSetting('backgroundOpacity', 42);
    expect(uiStore.backgroundMode).toBe('custom');
    expect(uiStore.backgroundPalette).toBe('ocean');
    expect(uiStore.backgroundImageId).toBe('wallpaper-id');
    expect(uiStore.backgroundOpacity).toBe(42);

    uiStore.setSetting('backgroundOpacity', 120);
    expect(uiStore.backgroundOpacity).toBe(28);

    uiStore.setBackgroundOpacity(61);
    uiStore.loadSettings();
    expect(uiStore.backgroundMode).toBe('custom');
    expect(uiStore.backgroundPalette).toBe('ocean');
    expect(uiStore.backgroundImageId).toBe('wallpaper-id');
    expect(uiStore.backgroundOpacity).toBe(61);
  });
});
