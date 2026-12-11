import { beforeEach, describe, expect, it, vi } from 'vitest';

const { pasteTextAtCursor, getRuntimePlatform } = vi.hoisted(() => ({
  pasteTextAtCursor: vi.fn(),
  getRuntimePlatform: vi.fn()
}));

vi.mock('../infrastructure/desktop/desktopBridge', () => ({
  desktopBridge: {
    pasteTextAtCursor
  }
}));

vi.mock('../infrastructure/platform/platform', async () => {
  const actual = await vi.importActual<typeof import('../infrastructure/platform/platform')>(
    '../infrastructure/platform/platform'
  );
  return {
    ...actual,
    getRuntimePlatform
  };
});

import { pasteTextToCursor } from './storage';

describe('pasteTextToCursor', () => {
  const writeText = vi.fn(async () => undefined);

  beforeEach(() => {
    pasteTextAtCursor.mockReset();
    getRuntimePlatform.mockReset();
    writeText.mockClear();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
  });

  it('Electron 模拟粘贴成功时不再走浏览器剪贴板', async () => {
    getRuntimePlatform.mockReturnValue('electron');
    pasteTextAtCursor.mockResolvedValue(true);

    await expect(pasteTextToCursor('便签内容')).resolves.toBe(true);
    expect(pasteTextAtCursor).toHaveBeenCalledWith('便签内容');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('Electron 模拟粘贴失败时退回为仅复制', async () => {
    getRuntimePlatform.mockReturnValue('electron');
    pasteTextAtCursor.mockResolvedValue(false);

    await expect(pasteTextToCursor('便签内容')).resolves.toBe(false);
    expect(writeText).toHaveBeenCalledWith('便签内容');
  });

  it('浏览器环境只复制到剪贴板', async () => {
    getRuntimePlatform.mockReturnValue('browser');

    await expect(pasteTextToCursor('便签内容')).resolves.toBe(false);
    expect(pasteTextAtCursor).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith('便签内容');
  });
});
