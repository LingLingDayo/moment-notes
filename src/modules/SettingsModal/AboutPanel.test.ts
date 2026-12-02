import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  ABOUT_LINKS,
  APP_LICENSE,
  GITHUB_ISSUES_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
  getAboutTagline,
  getRuntimePlatformLabel
} from './aboutInfo';

describe('AboutPanel 配置与规范单测', () => {
  it('GitHub 链接地址均指向 moment-notes 官方仓库及正确子路径', () => {
    expect(GITHUB_REPO_URL).toBe('https://github.com/LingLingDayo/moment-notes');
    expect(GITHUB_ISSUES_URL).toBe('https://github.com/LingLingDayo/moment-notes/issues');
    expect(GITHUB_RELEASES_URL).toBe('https://github.com/LingLingDayo/moment-notes/releases');
    expect(APP_LICENSE).toBe('MIT License');
  });

  it('getRuntimePlatformLabel 应准确映射三种运行形态标签', () => {
    expect(getRuntimePlatformLabel('utools')).toBe('uTools 插件');
    expect(getRuntimePlatformLabel('electron')).toBe('桌面应用');
    expect(getRuntimePlatformLabel('browser')).toBe('网页预览');
  });

  it('getAboutTagline 应按当前运行形态返回单形态副标题，不交叉提及无关形态', () => {
    const utoolsTagline = getAboutTagline('utools');
    const electronTagline = getAboutTagline('electron');
    const browserTagline = getAboutTagline('browser');

    expect(utoolsTagline.trim().length).toBeGreaterThan(0);
    expect(electronTagline.trim().length).toBeGreaterThan(0);
    expect(browserTagline.trim().length).toBeGreaterThan(0);

    expect(electronTagline).not.toContain('uTools');
    expect(utoolsTagline).not.toContain('桌面');
  });

  it('ABOUT_LINKS 应具备完整的展示元数据与仓库子路径', () => {
    expect(ABOUT_LINKS.map(link => link.id)).toEqual(['repo', 'releases', 'issues']);
    for (const link of ABOUT_LINKS) {
      expect(link.label.trim().length).toBeGreaterThan(0);
      expect(link.meta.trim().length).toBeGreaterThan(0);
      expect(link.url).toMatch(/^https:\/\/github\.com\/LingLingDayo\/moment-notes(?:\/|$)/);
      expect(link.tooltip.trim().length).toBeGreaterThan(0);
    }
  });

  it('AboutPanel.vue 遵守体积限制、宿主桥接、Tooltip 与单形态文案规范', async () => {
    const filePath = path.resolve('src/modules/SettingsModal/AboutPanel.vue');
    const source = await readFile(filePath, 'utf8');
    const lineCount = source.split('\n').length;

    expect(lineCount).toBeLessThan(450);

    // 外链必须统一走 hostBridge.openExternalUrl，禁止直连宿主 API 或 <a> 标签
    expect(source).toContain('openExternalUrl');
    expect(source).not.toContain('window.utools');
    expect(source).not.toContain('window.desktop');
    expect(source).not.toContain('window.open');
    expect(source).not.toMatch(/<a\s+[^>]*href=/i);

    // 禁止原生 title 属性，统一使用 data-tooltip
    const hasNativeTitle = /<(?:button|div|span|a|p|img|i|input)\s+[^>]*\btitle="[^"]*"/i.test(source);
    expect(hasNativeTitle).toBe(false);
    expect(source).toContain('data-tooltip');

    // 禁止在模板中硬编码跨形态宣传文案
    expect(source).not.toContain('uTools 插件');
    expect(source).not.toContain('独立桌面应用');
    expect(source).not.toContain('双形态');
  });
});
