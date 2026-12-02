import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  ABOUT_HIGHLIGHTS,
  ABOUT_SECONDARY_LINKS,
  APP_LICENSE,
  GITHUB_ISSUES_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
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
    expect(getRuntimePlatformLabel('electron')).toBe('独立桌面应用');
    expect(getRuntimePlatformLabel('browser')).toBe('网页预览');
  });

  it('ABOUT_HIGHLIGHTS 与 ABOUT_SECONDARY_LINKS 应具备完整的展示元数据', () => {
    expect(ABOUT_HIGHLIGHTS).toHaveLength(4);
    for (const item of ABOUT_HIGHLIGHTS) {
      expect(item.title.trim().length).toBeGreaterThan(0);
      expect(item.desc.trim().length).toBeGreaterThan(0);
    }

    expect(ABOUT_SECONDARY_LINKS.map(link => link.id)).toEqual(['issues', 'releases']);
    for (const link of ABOUT_SECONDARY_LINKS) {
      expect(link.url).toMatch(/^https:\/\/github\.com\/LingLingDayo\/moment-notes\//);
      expect(link.tooltip.trim().length).toBeGreaterThan(0);
    }
  });

  it('AboutPanel.vue 遵守体积限制、宿主桥接、Tooltip 与新版文案规范', async () => {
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

    // 已替换旧版“专为 uTools 打造”文案，且覆盖双形态说明
    expect(source).not.toContain('专为 <strong>uTools</strong> 打造');
    expect(source).toContain('uTools 插件');
    expect(source).toContain('独立桌面应用');
  });
});
