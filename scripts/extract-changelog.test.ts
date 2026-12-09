import { describe, expect, it } from 'vitest';
import { extractChangelog } from './extract-changelog.js';

describe('extractChangelog', () => {
  const sampleChangelog = `# 更新日志 (Changelog)

本项目的所有显著变更都将记录在此文件中。

---

## [Unreleased]
- 正在开发的一些草稿特性

---

## [1.7.0] - 2026-12-07

✨ Features
feat: 新增 Electron 独立桌面应用，支持 Windows 与 macOS 双端运行

⚡ Perf & Refactor
perf: 便签列表引入动态行高虚拟网格渲染

🔧 Fixes
fix: 修复双击便签时浏览器自动选词干扰问题

---

## [1.6.0] - 2026-08-25

✨ Features
feat: 新增独立便签窗口并支持实时双向数据同步

---

## 1.5.0 (2026-07-30)

✨ Features
feat: 支持 Markdown 格式

---

[1.7.0]: https://github.com/LingLingDayo/moment-notes/releases/tag/v1.7.0
[1.6.0]: https://github.com/LingLingDayo/moment-notes/releases/tag/v1.6.0
`;

  it('应该能准确通过带 v 前缀的 tag 提取版本日志并剔除首尾分隔线', () => {
    const result = extractChangelog(sampleChangelog, 'v1.7.0');
    expect(result).toMatch(/feat: 新增 Electron 独立桌面应用/);
    expect(result).toMatch(/perf: 便签列表引入动态行高虚拟网格渲染/);
    expect(result).toMatch(/fix: 修复双击便签时浏览器自动选词干扰问题/);
    expect(result).not.toMatch(/## \[1\.7\.0\]/);
    expect(result).not.toMatch(/feat: 新增独立便签窗口/);
    expect(result).not.toMatch(/https:\/\/github\.com/);
    expect(result).not.toMatch(/^---$/m);
  });

  it('应该能兼容不带 v 前缀的纯版本号', () => {
    const result = extractChangelog(sampleChangelog, '1.7.0');
    expect(result).toMatch(/feat: 新增 Electron 独立桌面应用/);
    expect(result).not.toMatch(/feat: 新增独立便签窗口/);
  });

  it('应该能支持 refs/tags/v* 格式的 Git 引用传参', () => {
    const result = extractChangelog(sampleChangelog, 'refs/tags/v1.6.0');
    expect(result).toMatch(/feat: 新增独立便签窗口/);
    expect(result).not.toMatch(/feat: 支持 Markdown 格式/);
  });

  it('应该能支持无方括号包裹的标题版本（如 1.5.0）', () => {
    const result = extractChangelog(sampleChangelog, 'v1.5.0');
    expect(result).toMatch(/feat: 支持 Markdown 格式/);
  });

  it('在未指定 tag 时应跳过 Unreleased 并自动选取第一个已发布版本', () => {
    const result = extractChangelog(sampleChangelog, '');
    expect(result).toMatch(/feat: 新增 Electron 独立桌面应用/);
    expect(result).not.toMatch(/正在开发的一些草稿特性/);
  });

  it('当指定了不存在的 tag 时应返回友好的提示说明而不是静默展示旧版本', () => {
    const result = extractChangelog(sampleChangelog, 'v9.9.9');
    expect(result).toMatch(/9\.9\.9/);
    expect(result).toMatch(/CHANGELOG\.md 中暂未记录该版本的详细说明/);
    expect(result).not.toMatch(/feat: 新增 Electron 独立桌面应用/);
  });

  it('输入空或非法文本时应能安全降级返回', () => {
    expect(extractChangelog('', 'v1.7.0')).toBe('No changelog content available.');
    expect(extractChangelog(null as unknown as string, 'v1.7.0')).toBe(
      'No changelog content available.'
    );
  });
});
