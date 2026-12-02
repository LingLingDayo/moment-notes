import { describe, expect, it } from 'vitest';
import { resolveNoteDoubleClickAction } from './resolveNoteDoubleClickAction';

describe('resolveNoteDoubleClickAction 双击修饰键决策单测', () => {
  it('普通双击应使用默认动作', () => {
    expect(resolveNoteDoubleClickAction({}, {
      defaultAction: 'copyAndPaste',
      ctrlAction: 'fullscreen'
    })).toBe('copyAndPaste');
  });

  it('Ctrl + 双击应使用独立的快捷动作', () => {
    expect(resolveNoteDoubleClickAction({ ctrlKey: true }, {
      defaultAction: 'copyAndPaste',
      ctrlAction: 'fullscreen'
    })).toBe('fullscreen');
  });

  it('macOS 的 Command + 双击应等价于 Ctrl + 双击', () => {
    expect(resolveNoteDoubleClickAction({ metaKey: true }, {
      defaultAction: 'edit',
      ctrlAction: 'delete'
    })).toBe('delete');
  });

  it('快捷动作设为 none 时不应回退到默认动作', () => {
    expect(resolveNoteDoubleClickAction({ ctrlKey: true }, {
      defaultAction: 'copyAndPaste',
      ctrlAction: 'none'
    })).toBe('none');
  });
});
