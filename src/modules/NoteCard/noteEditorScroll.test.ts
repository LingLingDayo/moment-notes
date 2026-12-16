import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileStyle } from 'vue/compiler-sfc';
import { describe, expect, it, vi } from 'vitest';
import { fitEditorTextarea } from './noteEditorScroll';

describe('便签编辑区滚动条', () => {
  it('桌面端只对编辑区外层启用纵向滚动，保留输入框的溢出隐藏样式', () => {
    const filename = resolve('src/styles/main.scss');
    const result = compileStyle({
      source: `@use './variables' as *;\n${readFileSync(filename, 'utf8')}`,
      filename, id: 'editor-scroll', scoped: false, preprocessLang: 'scss'
    });
    expect(result.errors).toEqual([]);

    const scrollSelectors: string[] = [];
    result.rawResult!.root.walkDecls(/^overflow(-y)?$/, declaration => {
      const rule = declaration.parent;
      if (rule?.type !== 'rule' || !/^(auto|overlay|scroll)$/.test(declaration.value)) return;
      scrollSelectors.push(...rule.selectors.filter(selector => selector.includes('.is-desktop-shell')));
    });

    expect(scrollSelectors).not.toContainEqual(expect.stringContaining('.content-textarea'));
    expect(scrollSelectors).toContainEqual(expect.stringContaining('.card-body-editor-scroll'));
  });

  it('计算高度时包含边框，并在滚动条挤窄文字后补足换行高度、恢复滚动位置', () => {
    const editor = { scrollTop: 120, scrollTo: vi.fn() } as unknown as HTMLElement;
    const textarea = {
      style: { height: '600px' },
      get offsetHeight() {
        return Number.parseInt(this.style.height) || 200;
      },
      get clientHeight() {
        return this.offsetHeight - 2;
      },
      get scrollHeight() {
        return this.offsetHeight > 200 ? 526 : 500;
      }
    };

    fitEditorTextarea(textarea as HTMLTextAreaElement, editor);

    expect(textarea.style.height).toBe('528px');
    expect(editor.scrollTo).toHaveBeenCalledWith({ top: 120, behavior: 'instant' });
  });

  it('长文本删短后回到自适应高度，不保留多余的滚动空间', () => {
    const editor = { scrollTop: 0 } as HTMLElement;
    const textarea = {
      style: { height: '600px' }, scrollHeight: 198, clientHeight: 198
    } as HTMLTextAreaElement;

    fitEditorTextarea(textarea, editor);

    expect(textarea.style.height).toBe('auto');
  });
});
