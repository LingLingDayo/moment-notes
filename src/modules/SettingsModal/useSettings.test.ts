import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useSettings } from './useSettings';
import { SETTINGS_SCHEMA, type SliderProps } from './settingsConfig';
import { useStickyNotesStore } from '@stores/stickyNotes';
import { useUiStore } from '@stores/uiStore';
import { storage } from '@utils/storage';
import {
  CUSTOM_GRID_COLUMNS_SETTING,
  GRID_COLUMNS_SETTING,
  DETACHED_EDGE_DOCKING_SETTING,
  ENABLE_AUTO_COPY_SELECTION_SETTING,
  NOTE_HEADER_ACTIONS_MODE_SETTING
} from '../../domain/settings/AppSettingRegistry';
import {
  DOUBLE_CLICK_NOTE_ACTIONS,
  CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING
} from '../../domain/noteInteractions/DoubleClickNoteActionRegistry';

vi.mock('./AboutPanel.vue', () => ({ default: {} }));

describe('useSettings 设置项双向绑定 Hook', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => vi.unstubAllGlobals());

  it('读取与修改常规设置项（重点覆盖修复后的 enableAutoCopySelection）', () => {
    const { getSettingValue } = useSettings();
    const uiStore = useUiStore();

    const autoCopyRef = getSettingValue('enableAutoCopySelection');
    expect(autoCopyRef.value).toBe(true);

    // 修改为 false，不仅内存变更，必须落盘到 storage
    autoCopyRef.value = false;
    expect(uiStore.enableAutoCopySelection).toBe(false);
    expect(storage.getItem(ENABLE_AUTO_COPY_SELECTION_SETTING.storageKey)).toBe('false');

    // 修改为 true
    autoCopyRef.value = true;
    expect(uiStore.enableAutoCopySelection).toBe(true);
    expect(storage.getItem(ENABLE_AUTO_COPY_SELECTION_SETTING.storageKey)).toBe('true');
  });

  it('修改列数与主题设置正确派发 side-effects', () => {
    const { getSettingValue } = useSettings();
    const uiStore = useUiStore();

    const gridCols = getSettingValue('gridColumns');
    gridCols.value = 3;
    expect(uiStore.gridColumns).toBe(3);

    const isDark = getSettingValue('isDark');
    const initial = isDark.value;
    isDark.value = !initial;
    expect(uiStore.isDark).toBe(!initial);
  });

  it('修改排序模式和排序顺序正确派发', () => {
    const { getSettingValue } = useSettings();
    const store = useStickyNotesStore();

    const sortMode = getSettingValue('sortMode');
    sortMode.value = 'title';
    expect(store.sortMode).toBe('title');

    const sortOrder = getSettingValue('sortOrder');
    sortOrder.value = 'asc';
    expect(store.sortOrder).toBe('asc');
  });

  it('设置页签中「数据管理」紧邻「关于应用」之上', () => {
    const ids = SETTINGS_SCHEMA.map(group => group.id);
    expect(ids.indexOf('data')).toBe(ids.indexOf('about') - 1);
    expect(ids.indexOf('data')).toBeGreaterThan(ids.indexOf('desktop'));
  });

  it('自定义列数仅在自定义模式下显示，切换预设不会清除自定义值', () => {
    const { store, getSettingValue } = useSettings();
    const appearance = SETTINGS_SCHEMA.find(group => group.id === 'appearance');
    const modeItem = appearance?.items.find(item => item.key === GRID_COLUMNS_SETTING.key);
    const slider = appearance?.items.find(item => item.key === CUSTOM_GRID_COLUMNS_SETTING.key);
    const mode = getSettingValue(GRID_COLUMNS_SETTING.key);
    const custom = getSettingValue(CUSTOM_GRID_COLUMNS_SETTING.key);
    const isVisible = () => typeof slider?.visible === 'function' && slider.visible(store);

    expect(modeItem?.options).toEqual(expect.arrayContaining([{ label: '自定义', value: 'custom' }]));
    expect(slider?.props).toMatchObject({ min: 1, max: 12, step: 1 });
    mode.value = 'auto';
    expect(isVisible()).toBe(false);
    mode.value = 'custom';
    expect(isVisible()).toBe(true);
    custom.value = 8;
    mode.value = 3;
    expect(isVisible()).toBe(false);
    mode.value = 'custom';
    useUiStore().loadSettings();
    expect(mode.value).toBe('custom');
    expect(custom.value).toBe(8);
    expect(storage.getItem(CUSTOM_GRID_COLUMNS_SETTING.storageKey)).toBe('8');
  });

  it('外观设置单独成页并收纳视觉相关选项', () => {
    const appearance = SETTINGS_SCHEMA.find(group => group.id === 'appearance');
    const general = SETTINGS_SCHEMA.find(group => group.id === 'general');
    const appearanceKeys = appearance?.items.map(item => item.key) ?? [];
    const generalKeys = general?.items.map(item => item.key) ?? [];

    expect(appearance?.title).toBe('外观设置');
    expect(appearance?.tabTitle).toBe('外观设置');
    expect(SETTINGS_SCHEMA.slice(0, 2).map(group => group.id)).toEqual(['general', 'appearance']);
    expect(appearanceKeys).toContain('backgroundMode');
    const backgroundModeSetting = appearance?.items.find(item => item.key === 'backgroundMode');
    const modes = Array.isArray(backgroundModeSetting?.options) ? backgroundModeSetting.options : [];
    expect(modes.map(option => option.label)).toEqual(['简约底色', '柔彩渐变', '自定义图片']);
    const palette = appearance?.items.find(item => item.key === 'backgroundPalette');
    const paletteOptions = Array.isArray(palette?.options) ? palette.options : [];
    expect(paletteOptions.map(option => option.value)).toEqual(['warm', 'ocean', 'blossom', 'mint', 'lavender']);
    expect(paletteOptions.every(option => typeof option.color === 'string')).toBe(true);
    expect(backgroundModeSetting?.default).toBe(modes[0].value);
    const store = useStickyNotesStore();
    const uiStore = useUiStore();
    expect(store.backgroundMode).toBe(modes[0].value);
    expect(typeof palette?.visible === 'function' && palette.visible(store)).toBe(false);
    uiStore.setBackgroundMode('video');
    expect(typeof palette?.visible === 'function' && palette.visible(store)).toBe(true);
    uiStore.setBackgroundMode('custom');
    expect(typeof palette?.visible === 'function' && palette.visible(store)).toBe(false);
    const imageSetting = appearance?.items.find(item => item.key === 'backgroundImage');
    expect(typeof imageSetting?.visible === 'function' && imageSetting.visible(store)).toBe(true);
    uiStore.setBackgroundMode('classic');
    const opacitySetting = appearance?.items.find(item => item.key === 'backgroundOpacity');
    expect(typeof opacitySetting?.visible === 'function' && opacitySetting.visible(store)).toBe(false);
    expect(appearanceKeys).toContain('backgroundPalette');
    expect(appearanceKeys).toContain('backgroundImage');
    expect(appearanceKeys).toContain('backgroundOpacity');
    expect(appearanceKeys).toContain('isDark');
    expect(appearanceKeys).toContain('gridColumns');
    expect(generalKeys).not.toContain('isDark');
    expect(generalKeys).not.toContain('defaultNoteColor');
    expect(generalKeys).not.toContain('gridColumns');
    expect(generalKeys).not.toContain('showNoteCount');
    expect(generalKeys).not.toContain('prefixTagWithHash');
  });

  it('渐变透明度仅在柔彩渐变模式下显示，并与图片透明度独立保存', () => {
    const { store, getSettingValue } = useSettings();
    const appearance = SETTINGS_SCHEMA.find(group => group.id === 'appearance');
    const slider = appearance?.items.find(item => item.key === 'gradientOpacity');
    const visible = () => typeof slider?.visible === 'function' && slider.visible(store);
    const mode = getSettingValue('backgroundMode');
    const opacity = getSettingValue('gradientOpacity');
    const imageOpacity = getSettingValue('backgroundOpacity');

    mode.value = 'classic';
    expect(visible()).toBe(false);
    mode.value = 'video';
    expect(visible()).toBe(true);
    expect(slider?.default).toBe(50);
    expect(opacity.value).toBe(50);
    const props = slider?.props as SliderProps;
    props.preview?.(45);
    expect(opacity.value).toBe(45);
    useUiStore().loadSettings();
    expect(opacity.value).toBe(50);
    opacity.value = 0;
    mode.value = 'custom';
    expect(visible()).toBe(false);
    imageOpacity.value = 63;
    mode.value = 'video';
    useUiStore().loadSettings();
    expect(opacity.value).toBe(0);
    expect(imageOpacity.value).toBe(63);
  });

  it('便签左上角操作栏默认始终显示，可从外观页切换并保存悬停显示', () => {
    const { getSettingValue } = useSettings();
    const { key, storageKey } = NOTE_HEADER_ACTIONS_MODE_SETTING;
    const appearance = SETTINGS_SCHEMA.find(group => group.id === 'appearance');
    const item = appearance?.items.find(option => option.key === key);
    expect(item).toMatchObject({
      type: 'radio',
      label: '便签左上角操作栏',
      default: 'always',
      options: [
        { label: '始终显示', value: 'always' },
        { label: '悬停时显示', value: 'hover' }
      ]
    });

    const mode = getSettingValue(key);
    expect(mode.value).toBe('always');
    try {
      mode.value = 'hover';
      expect(storage.getItem(storageKey)).toBe('hover');
      setActivePinia(createPinia());
      expect(useUiStore().noteHeaderActionsMode).toBe('hover');
    } finally {
      storage.removeItem(storageKey);
    }
  });

  it('背景图片透明度可从外观页读写到设置仓储', () => {
    const { getSettingValue } = useSettings();
    const uiStore = useUiStore();
    const opacity = getSettingValue('backgroundOpacity');

    opacity.value = 54;
    expect(uiStore.backgroundOpacity).toBe(54);
    expect(storage.getItem('sticky_notes_background_opacity')).toBe('54');
  });

  it.each([
    ['electron', { desktop: { platform: 'electron' } }, true],
    ['utools', { utools: {} }, true],
    ['browser', {}, false]
  ] as const)('常规设置的贴边开关在 %s 的显隐符合注册表', (_platform, window, visible) => {
    vi.stubGlobal('window', window);
    const group = SETTINGS_SCHEMA.find(group => group.id === 'general');
    const setting = group?.items.find(item => item.key === DETACHED_EDGE_DOCKING_SETTING.key);
    const desktop = SETTINGS_SCHEMA.find(group => group.id === 'desktop');

    expect(setting?.type).toBe('switch');
    expect(setting?.default).toBe(DETACHED_EDGE_DOCKING_SETTING.defaultValue);
    expect(typeof setting?.visible === 'function' && setting.visible({})).toBe(visible);
    expect(desktop?.items.some(item => item.key === DETACHED_EDGE_DOCKING_SETTING.key)).toBe(false);
  });

  it('SETTINGS_SCHEMA 不再包含已移除的快捷操作与快捷操作指南板块', () => {
    const itemKeys = SETTINGS_SCHEMA.flatMap(group => [
      ...group.items.map(item => item.key),
      ...(group.sections ?? []).flatMap(section => section.items.map(item => item.key))
    ]);
    expect(itemKeys).not.toContain('quickActions');
    expect(itemKeys).not.toContain('shortcutTips');
  });

  it('快捷设置页应包含「快捷操作」板块并收纳两种双击动作', () => {
    const shortcuts = SETTINGS_SCHEMA.find(group => group.id === 'shortcuts');
    const section = shortcuts?.sections?.find(item => item.title === '快捷操作');
    expect(section).toBeDefined();

    const keys = section?.items.map(item => item.key) ?? [];
    expect(keys).toEqual([
      'doubleClickNoteAction',
      CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING.key
    ]);
    expect(section?.items.every(item => !item.label.includes('响应动作'))).toBe(true);

    const generalKeys = SETTINGS_SCHEMA
      .find(group => group.id === 'general')?.items.map(item => item.key) ?? [];
    expect(generalKeys).not.toContain('doubleClickNoteAction');

    const ctrlItem = section?.items.find(item => item.key === CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING.key);
    expect(ctrlItem?.default).toBe('fullscreen');
    const options = Array.isArray(ctrlItem?.options) ? ctrlItem.options : [];
    expect(options.map(option => option.value)).toEqual(DOUBLE_CLICK_NOTE_ACTIONS.map(action => action.id));
  });

  it('Ctrl+双击 动作可读写并独立落盘', () => {
    const { getSettingValue } = useSettings();
    const uiStore = useUiStore();
    const ctrlRef = getSettingValue(CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING.key);

    expect(ctrlRef.value).toBe('fullscreen');
    ctrlRef.value = 'edit';
    expect(uiStore.ctrlDoubleClickNoteAction).toBe('edit');
    expect(storage.getItem(CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING.storageKey)).toBe('edit');
    expect(uiStore.doubleClickNoteAction).toBe('copyAndPaste');
  });
});
