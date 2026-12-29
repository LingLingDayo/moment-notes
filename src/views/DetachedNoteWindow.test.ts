import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const readDetachedWindowSource = () =>
  readFile(path.resolve('src/views/DetachedNoteWindow.vue'), 'utf8');

const extractRuleBody = (source: string, selectorPattern: RegExp): string => {
  const match = source.match(selectorPattern);
  expect(match, `未找到样式块: ${selectorPattern}`).toBeTruthy();
  return match?.[1] ?? '';
};

describe('DetachedNoteWindow 顶栏拖动区域样式约束', () => {
  it('拖拽热区应覆盖完整顶栏宽度且不与内容区编辑按钮重叠', async () => {
    const source = await readDetachedWindowSource();
    const dragRegion = extractRuleBody(source, /\.window-drag-region\s*\{([^}]+)\}/u);
    const editBtn = extractRuleBody(
      source,
      /\.note-window-content\s*:deep\(\.absolute-edit-btn\)\s*\{([^}]+)\}/u
    );

    expect(dragRegion).toMatch(/inset:\s*0\s+0\s+auto\s+0\s*;/u);
    expect(dragRegion).toMatch(/height:\s*48px\s*;/u);
    expect(dragRegion).toMatch(/user-select:\s*none\s*;/u);
    expect(dragRegion).toMatch(/-webkit-app-region:\s*drag\s*;/u);
    expect(editBtn).toMatch(/top:\s*48px\s*;/u);
  });

  it('仅对窗口控制按钮禁用拖拽，保留按钮周围及间隙可拖动', async () => {
    const source = await readDetachedWindowSource();
    const controlsContainer = extractRuleBody(source, /\.window-controls\s*\{([^}]+)\}/u);
    const controlButton = extractRuleBody(source, /\.window-control\s*\{([^}]+)\}/u);

    expect(controlsContainer).not.toMatch(/-webkit-app-region:\s*no-drag\s*;/u);
    expect(controlButton).toMatch(/-webkit-app-region:\s*no-drag\s*;/u);
  });

  it('入场完成后释放 shell 的 transform 合成层，避免祖先变换干扰拖拽命中', async () => {
    const source = await readDetachedWindowSource();
    const enteredRule = extractRuleBody(source, /&\.is-entered\s*\{([^}]+)\}/u);

    expect(enteredRule).toMatch(/transform:\s*none\s*;/u);
    expect(enteredRule).not.toMatch(/transform:\s*scale\(/u);
  });
});
