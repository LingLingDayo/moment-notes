import { describe, it, expect } from 'vitest';
import { COLOR_PRESETS } from './colorPresets';
import { NOTE_COLOR_OPTIONS } from '../modules/SettingsModal/noteColorOptions';
import type { NoteColorPreset } from '../types';

const PRESET_FIELDS: (keyof NoteColorPreset)[] = [
  'name',
  'lightBg',
  'darkBg',
  'lightBorder',
  'darkBorder',
  'lightText',
  'darkText',
  'lightBtnHoverBg',
  'lightBtnHoverColor',
  'darkBtnHoverBg',
  'darkBtnHoverColor'
];

describe('colorPresets 便签配色注册表', () => {
  it('每个配色都具备完整的明暗两套样式字段', () => {
    for (const [key, preset] of Object.entries(COLOR_PRESETS)) {
      for (const field of PRESET_FIELDS) {
        expect(typeof preset[field], `${key}.${field}`).toBe('string');
        expect(preset[field].trim(), `${key}.${field}`).not.toBe('');
      }
    }
  });

  it('提供纯净白配色，且暗色模式使用中性深色而非纯白', () => {
    const white = COLOR_PRESETS.white;
    expect(white).toBeDefined();
    expect(white.name).toBe('纯净白');
    expect(white.lightBg.toUpperCase()).toBe('#FFFFFF');
    expect(white.darkBg.toUpperCase()).not.toBe(white.lightBg.toUpperCase());
  });

  it('设置面板的默认颜色选项始终由配色注册表派生', () => {
    const presetKeys = Object.keys(COLOR_PRESETS);
    const colorOptions = NOTE_COLOR_OPTIONS.slice(1);

    expect(NOTE_COLOR_OPTIONS[0].value).toBe('random');
    expect(NOTE_COLOR_OPTIONS).toHaveLength(presetKeys.length + 1);
    expect(colorOptions.map(option => option.value)).toEqual(presetKeys);
    expect(colorOptions.map(option => option.label)).toEqual(
      presetKeys.map(key => COLOR_PRESETS[key].name)
    );
    expect(colorOptions.every(option => option.color === option.value)).toBe(true);
  });
});
