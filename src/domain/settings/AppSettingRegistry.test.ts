import { describe, it, expect } from 'vitest';
import {
  APP_SETTING_DEFINITIONS,
  APP_SETTINGS_MAP,
  getSettingDefinition,
  ENABLE_AUTO_COPY_SELECTION_SETTING,
  CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING,
  GRID_COLUMNS_SETTING,
  CUSTOM_GRID_COLUMNS_SETTING,
  MARKDOWN_OUTLINE_EXPANDED_SETTING,
  MIN_NOTE_WIDTH_SETTING,
  SORT_MODE_SETTING,
  BACKGROUND_IMAGE_ID_SETTING,
  BACKGROUND_MODE_SETTING,
  BACKGROUND_OPACITY_SETTING,
  BACKGROUND_PALETTE_SETTING
} from './AppSettingRegistry';
import { decodeSettingValue, resolveSettingValue } from './SettingDefinition';

describe('AppSettingRegistry 领域设置注册表', () => {
  it('注册表中所有设置项均具备合法的 key、storageKey 与 defaultValue', () => {
    expect(APP_SETTING_DEFINITIONS.length).toBeGreaterThan(20);

    for (const def of APP_SETTING_DEFINITIONS) {
      expect(def.key).toBeTruthy();
      expect(def.storageKey).toBeTruthy();
      expect(def.codec).toBeDefined();
      expect(APP_SETTINGS_MAP.get(def.key)).toBe(def);
      expect(getSettingDefinition(def.key)).toBe(def);
    }
  });

  it('Ctrl+双击 动作设置应纳入注册表并由 Codec 兜底默认值', () => {
    const definition = getSettingDefinition('ctrlDoubleClickNoteAction');
    expect(definition).toBe(CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING);
    expect(resolveSettingValue(definition!, 'invalid')).toBe('fullscreen');
    expect(resolveSettingValue(definition!, 'edit')).toBe('edit');
  });

  it('ENABLE_AUTO_COPY_SELECTION_SETTING 正确编解码', () => {
    expect(ENABLE_AUTO_COPY_SELECTION_SETTING.defaultValue).toBe(true);
    expect(decodeSettingValue(ENABLE_AUTO_COPY_SELECTION_SETTING, 'false')).toBe(false);
    expect(decodeSettingValue(ENABLE_AUTO_COPY_SELECTION_SETTING, false)).toBe(false);
    expect(decodeSettingValue(ENABLE_AUTO_COPY_SELECTION_SETTING, 'invalid')).toBeUndefined();
    expect(resolveSettingValue(ENABLE_AUTO_COPY_SELECTION_SETTING, 'invalid')).toBe(true);
  });

  it('GRID_COLUMNS_SETTING 兼容已有列数和自定义模式', () => {
    expect(decodeSettingValue(GRID_COLUMNS_SETTING, 'auto')).toBe('auto');
    expect(decodeSettingValue(GRID_COLUMNS_SETTING, '3')).toBe(3);
    expect(decodeSettingValue(GRID_COLUMNS_SETTING, 2)).toBe(2);
    expect(decodeSettingValue(GRID_COLUMNS_SETTING, 'custom')).toBe('custom');
    expect(decodeSettingValue(GRID_COLUMNS_SETTING, 5)).toBeUndefined();
    expect(decodeSettingValue(GRID_COLUMNS_SETTING, '3abc')).toBeUndefined();
  });

  it('自定义列数只接受 1～12 的整数', () => {
    expect(decodeSettingValue(CUSTOM_GRID_COLUMNS_SETTING, 1)).toBe(1);
    expect(decodeSettingValue(CUSTOM_GRID_COLUMNS_SETTING, '12')).toBe(12);
    for (const invalid of [0, 13, 2.5, '2.5', '4px', '']) {
      expect(decodeSettingValue(CUSTOM_GRID_COLUMNS_SETTING, invalid)).toBeUndefined();
    }
  });

  it('MIN_NOTE_WIDTH_SETTING 范围约束与数字解码', () => {
    expect(decodeSettingValue(MIN_NOTE_WIDTH_SETTING, '280')).toBe(280);
    expect(decodeSettingValue(MIN_NOTE_WIDTH_SETTING, 50)).toBeUndefined(); // 小于 min 100
    expect(decodeSettingValue(MIN_NOTE_WIDTH_SETTING, 'abc')).toBeUndefined();
  });

  it('SORT_MODE_SETTING 枚举白名单过滤', () => {
    expect(decodeSettingValue(SORT_MODE_SETTING, 'title')).toBe('title');
    expect(decodeSettingValue(SORT_MODE_SETTING, 'date')).toBe('date');
    expect(decodeSettingValue(SORT_MODE_SETTING, 'unknown')).toBeUndefined();
  });

  it('MARKDOWN_OUTLINE_EXPANDED_SETTING 正确编解码', () => {
    expect(MARKDOWN_OUTLINE_EXPANDED_SETTING.defaultValue).toBe(false);
    expect(decodeSettingValue(MARKDOWN_OUTLINE_EXPANDED_SETTING, 'true')).toBe(true);
    expect(decodeSettingValue(MARKDOWN_OUTLINE_EXPANDED_SETTING, true)).toBe(true);
    expect(decodeSettingValue(MARKDOWN_OUTLINE_EXPANDED_SETTING, 'invalid')).toBeUndefined();
    expect(resolveSettingValue(MARKDOWN_OUTLINE_EXPANDED_SETTING, 'invalid')).toBe(false);
  });

  it('外观背景设置拥有安全的默认值和范围校验', () => {
    expect(BACKGROUND_MODE_SETTING.defaultValue).toBe('classic');
    expect(decodeSettingValue(BACKGROUND_MODE_SETTING, 'custom')).toBe('custom');
    expect(decodeSettingValue(BACKGROUND_MODE_SETTING, 'invalid')).toBeUndefined();
    expect(BACKGROUND_IMAGE_ID_SETTING.defaultValue).toBe('');
    expect(decodeSettingValue(BACKGROUND_IMAGE_ID_SETTING, 'asset-id')).toBe('asset-id');
    expect(BACKGROUND_OPACITY_SETTING.defaultValue).toBe(28);
    expect(decodeSettingValue(BACKGROUND_OPACITY_SETTING, '72')).toBe(72);
    expect(decodeSettingValue(BACKGROUND_OPACITY_SETTING, 101)).toBeUndefined();
    expect(BACKGROUND_PALETTE_SETTING.defaultValue).toBe('warm');
    expect(decodeSettingValue(BACKGROUND_PALETTE_SETTING, 'ocean')).toBe('ocean');
    expect(decodeSettingValue(BACKGROUND_PALETTE_SETTING, 'unknown')).toBeUndefined();
  });
});
