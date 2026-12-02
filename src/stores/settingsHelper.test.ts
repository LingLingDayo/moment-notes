import { describe, expect, it, vi } from 'vitest';
import type { AppSettings } from '@type';
import { applySettings, getCurrentSettings } from './settingsHelper';

describe('settingsHelper', () => {
  it('应通过设置 Codec 应用合法的双击动作', () => {
    const setDoubleClickNoteAction = vi.fn();

    applySettings(
      { doubleClickNoteAction: 'fullscreen' },
      { setDoubleClickNoteAction },
      {},
      {},
      {}
    );

    expect(setDoubleClickNoteAction).toHaveBeenCalledWith('fullscreen');
  });

  it('应忽略备份中的非法双击动作', () => {
    const setDoubleClickNoteAction = vi.fn();
    const settings = { doubleClickNoteAction: 'invalid' } as unknown as AppSettings;

    applySettings(settings, { setDoubleClickNoteAction }, {}, {}, {});

    expect(setDoubleClickNoteAction).not.toHaveBeenCalled();
  });

  it('应导出并应用 Ctrl+双击 快捷动作', () => {
    const settings = getCurrentSettings(
      { ctrlDoubleClickNoteAction: 'edit' },
      { sortMode: 'date', sortOrder: 'desc' },
      { shortcuts: [] },
      { collapsedCategoryIds: [] }
    );
    expect(settings.ctrlDoubleClickNoteAction).toBe('edit');

    const setCtrlDoubleClickNoteAction = vi.fn();
    applySettings(
      { ctrlDoubleClickNoteAction: 'delete' },
      { setCtrlDoubleClickNoteAction },
      {},
      {},
      {}
    );
    expect(setCtrlDoubleClickNoteAction).toHaveBeenCalledWith('delete');
  });

  it('应忽略备份中的非法 Ctrl+双击 动作', () => {
    const setCtrlDoubleClickNoteAction = vi.fn();
    const settings = { ctrlDoubleClickNoteAction: 'invalid' } as unknown as AppSettings;

    applySettings(settings, { setCtrlDoubleClickNoteAction }, {}, {}, {});

    expect(setCtrlDoubleClickNoteAction).not.toHaveBeenCalled();
  });

  it('应正确应用与导出 enableImmersiveFullscreen 设置', () => {
    const setEnableImmersiveFullscreen = vi.fn();

    applySettings(
      { enableImmersiveFullscreen: true },
      { setEnableImmersiveFullscreen },
      {},
      {},
      {}
    );

    expect(setEnableImmersiveFullscreen).toHaveBeenCalledWith(true);
  });
});
