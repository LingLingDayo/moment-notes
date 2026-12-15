import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileStyle, parse } from 'vue/compiler-sfc';
import { describe, expect, it } from 'vitest';
import { APPEARANCE_SETTINGS_GROUP } from '../modules/SettingsModal/appearanceGroup';

describe('背景主题样式', () => {
  it('每种配色的预览与页面共用渐变，暗色主题下各有独立配色', () => {
    const filename = resolve('src/styles/main.scss');
    const result = compileStyle({
      source: `@use './variables' as *;\n${readFileSync(filename, 'utf8')}`,
      filename, id: 'theme', scoped: false, preprocessLang: 'scss'
    });
    expect(result.errors).toEqual([]);
    const root = result.rawResult!.root;
    const light = new Map<string, string>();
    const dark = new Map<string, string>();
    root.walkDecls(/^--soft-gradient-/, declaration => {
      const rule = declaration.parent;
      if (rule?.type !== 'rule') return;
      if (rule.selector === ':root') light.set(declaration.prop, declaration.value);
      if (rule.selector === '.dark-theme') dark.set(declaration.prop, declaration.value);
    });

    const palette = APPEARANCE_SETTINGS_GROUP.items.find(item => item.key === 'backgroundPalette');
    const options = Array.isArray(palette?.options) ? palette.options : [];
    expect(options.length).toBeGreaterThan(0);
    for (const { value, color } of options) {
      const key = `--soft-gradient-${value}`;
      expect(color).toBe(`var(${key})`);
      expect(light.get(key)).toContain('radial-gradient');
      expect(dark.get(key)).toContain('radial-gradient');
      expect(dark.get(key)).not.toBe(light.get(key));
    }
    expect(new Set(dark.values()).size).toBe(options.length);
  });

  it('编译后深色图片遮罩仍限定在自定义背景层', () => {
    const filename = 'src/components/BackgroundSurface.vue';
    const { descriptor } = parse(readFileSync(filename, 'utf8'));
    const result = compileStyle({
      source: descriptor.styles[0].content, filename, id: 'data-v-test', scoped: true, preprocessLang: 'scss'
    });
    expect(result.errors).toEqual([]);
    expect(result.code).toContain('.dark-theme .background-mode-custom[data-v-test]::before');
  });
});
