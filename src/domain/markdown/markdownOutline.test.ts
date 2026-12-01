import { describe, it, expect } from 'vitest';
import {
  extractMarkdownOutline,
  resolveActiveOutlineIndex,
  resolveActiveOutlineIndexByOffset
} from './markdownOutline';

describe('markdownOutline 领域大纲解析与定位算法', () => {
  it('空内容或无标题文本应返回空大纲', () => {
    expect(extractMarkdownOutline('')).toEqual([]);
    expect(extractMarkdownOutline('普通段落内容\n- 列表项 1\n- 列表项 2')).toEqual([]);
  });

  it('正确解析 ATX 多级标题并基于最小层级归一化 indentLevel', () => {
    const content = [
      '## 二级起始',
      '正文内容',
      '### 三级子标题',
      '#### 四级标题',
      '## 另一个二级'
    ].join('\n');

    const outline = extractMarkdownOutline(content);
    expect(outline).toHaveLength(4);
    expect(outline.map(i => ({ index: i.index, level: i.level, indentLevel: i.indentLevel, text: i.text, line: i.line }))).toEqual([
      { index: 0, level: 2, indentLevel: 0, text: '二级起始', line: 0 },
      { index: 1, level: 3, indentLevel: 1, text: '三级子标题', line: 2 },
      { index: 2, level: 4, indentLevel: 2, text: '四级标题', line: 3 },
      { index: 3, level: 2, indentLevel: 0, text: '另一个二级', line: 4 }
    ]);
  });

  it('正确解析 Setext 标题并忽略围栏代码块中的 # 注释', () => {
    const content = [
      'Setext 一级标题',
      '===',
      '',
      '```bash',
      '# 这不是标题',
      '## 这也不是标题',
      '```',
      '',
      '~~~python',
      '# 波浪号围栏里的注释',
      '~~~',
      '',
      'Setext 二级标题',
      '---'
    ].join('\n');

    const outline = extractMarkdownOutline(content);
    expect(outline).toHaveLength(2);
    expect(outline[0]).toMatchObject({ index: 0, level: 1, indentLevel: 0, text: 'Setext 一级标题', line: 0 });
    expect(outline[1]).toMatchObject({ index: 1, level: 2, indentLevel: 1, text: 'Setext 二级标题', line: 12 });
  });

  it('清洗标题中的粗体、斜体、行内代码、链接、删除线与图片 alt 文本', () => {
    const content = '# **粗体** *斜体* `code` [链接文字](https://example.com) ~~删除~~ ![图标](asset://1.png) &amp; 实体';
    const outline = extractMarkdownOutline(content);

    expect(outline).toHaveLength(1);
    expect(outline[0].text).toBe('粗体 斜体 code 链接文字 删除 图标 & 实体');
  });

  it('重复同名标题应拥有各自独立的 index、line 与精确字符 offset', () => {
    const content = '# 小结\n第一段\n# 小结\n第二段\n## 小结';
    const outline = extractMarkdownOutline(content);

    expect(outline).toHaveLength(3);
    expect(outline[0]).toMatchObject({ index: 0, line: 0, offset: 0 });
    expect(outline[1]).toMatchObject({ index: 1, line: 2, offset: content.indexOf('# 小结\n第二段') });
    expect(outline[2]).toMatchObject({ index: 2, line: 4, offset: content.indexOf('## 小结') });
  });

  it('兼容 CRLF (\\r\\n) 换行符并准确计算原始字符串 offset', () => {
    const content = '前言\r\n# 第一章\r\n正文\r\n## 第二节';
    const outline = extractMarkdownOutline(content);

    expect(outline).toHaveLength(2);
    expect(outline[0]).toMatchObject({
      index: 0,
      line: 1,
      offset: content.indexOf('# 第一章')
    });
    expect(outline[1]).toMatchObject({
      index: 1,
      line: 3,
      offset: content.indexOf('## 第二节')
    });
  });

  it('支持解析引用块内的标题', () => {
    const content = '> # 引用标题\n\n# 普通标题';
    const outline = extractMarkdownOutline(content);

    expect(outline).toHaveLength(2);
    expect(outline[0]).toMatchObject({ index: 0, level: 1, text: '引用标题', line: 0, offset: 0 });
    expect(outline[1]).toMatchObject({ index: 1, level: 1, text: '普通标题', line: 2 });
  });

  it('resolveActiveOutlineIndex 在空数组、顶部和滚动区间内返回正确索引', () => {
    expect(resolveActiveOutlineIndex([], 100)).toBe(-1);
    expect(resolveActiveOutlineIndex([40, 180, 420], 0)).toBe(0);
    expect(resolveActiveOutlineIndex([40, 180, 420], 150)).toBe(0);
    expect(resolveActiveOutlineIndex([40, 180, 420], 160)).toBe(1);
    expect(resolveActiveOutlineIndex([40, 180, 420], 400)).toBe(2);
  });

  it('resolveActiveOutlineIndexByOffset 根据光标位置返回正确索引', () => {
    const outline = extractMarkdownOutline('前言\n# 第一章\n内容\n## 第一节\n更多内容');
    expect(resolveActiveOutlineIndexByOffset([], 10)).toBe(-1);
    expect(resolveActiveOutlineIndexByOffset(outline, 0)).toBe(0);
    expect(resolveActiveOutlineIndexByOffset(outline, outline[0].offset)).toBe(0);
    expect(resolveActiveOutlineIndexByOffset(outline, outline[1].offset - 1)).toBe(0);
    expect(resolveActiveOutlineIndexByOffset(outline, outline[1].offset)).toBe(1);
    expect(resolveActiveOutlineIndexByOffset(outline, outline[1].offset + 4)).toBe(1);
  });
});
