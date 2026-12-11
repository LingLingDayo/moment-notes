import type { BrowserWindow } from 'electron';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  clipboard: { writeText: vi.fn() },
  app: { hide: vi.fn(), show: vi.fn() }
}));

import { CursorPasteService, type PasteInjector } from './CursorPasteService';

const createInjector = (pasted: boolean | Error): PasteInjector => ({
  warmup: vi.fn(),
  pasteToPreviousApp: vi.fn(async () => {
    if (pasted instanceof Error) throw pasted;
    return pasted;
  }),
  dispose: vi.fn()
});

const createWindow = () => {
  const win = {
    isDestroyed: vi.fn(() => false),
    setAlwaysOnTop: vi.fn(),
    hide: vi.fn()
  };
  return win as unknown as BrowserWindow & typeof win;
};

describe('CursorPasteService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('空文本和超长文本不写剪贴板也不粘贴', async () => {
    const clipboard = { writeText: vi.fn() };
    const injector = createInjector(true);
    const service = new CursorPasteService({
      platform: 'win32',
      clipboard,
      injector
    });

    await expect(service.paste('', createWindow())).resolves.toBe(false);
    await expect(service.paste('a'.repeat(2_000_001), createWindow())).resolves.toBe(false);
    expect(clipboard.writeText).not.toHaveBeenCalled();
    expect(injector.pasteToPreviousApp).not.toHaveBeenCalled();
  });

  it('Windows 粘贴成功后隐藏主窗口', async () => {
    const clipboard = { writeText: vi.fn() };
    const injector = createInjector(true);
    const hideMainWindow = vi.fn();
    const source = createWindow();
    const order: string[] = [];
    const service = new CursorPasteService({
      platform: 'win32',
      clipboard,
      injector,
      onBeforeInject: () => order.push('suppress'),
      isMainWindow: win => win === source,
      hideMainWindow: () => {
        order.push('hide');
        hideMainWindow();
      }
    });
    injector.pasteToPreviousApp = vi.fn(async () => {
      order.push('paste');
      return true;
    });

    await expect(service.paste(' hello ', source)).resolves.toBe(true);
    expect(clipboard.writeText).toHaveBeenCalledWith(' hello ');
    expect(order).toEqual(['suppress', 'paste', 'hide']);
    expect(hideMainWindow).toHaveBeenCalledTimes(1);
    expect(source.hide).not.toHaveBeenCalled();
  });

  it('独立便签窗口粘贴成功后取消置顶并隐藏', async () => {
    const source = createWindow();
    const hideMainWindow = vi.fn();
    const service = new CursorPasteService({
      platform: 'win32',
      clipboard: { writeText: vi.fn() },
      injector: createInjector(true),
      isMainWindow: () => false,
      hideMainWindow
    });

    await expect(service.paste('便签', source)).resolves.toBe(true);
    expect(source.setAlwaysOnTop).toHaveBeenCalledWith(false);
    expect(source.hide).toHaveBeenCalledTimes(1);
    expect(hideMainWindow).not.toHaveBeenCalled();
  });

  it('模拟粘贴失败时保留窗口，文本仍已写入剪贴板', async () => {
    const clipboard = { writeText: vi.fn() };
    const source = createWindow();
    const hideMainWindow = vi.fn();
    const service = new CursorPasteService({
      platform: 'win32',
      clipboard,
      injector: createInjector(false),
      isMainWindow: () => true,
      hideMainWindow
    });

    await expect(service.paste('便签', source)).resolves.toBe(false);
    expect(clipboard.writeText).toHaveBeenCalledWith('便签');
    expect(hideMainWindow).not.toHaveBeenCalled();
    expect(source.hide).not.toHaveBeenCalled();
  });

  it('注入过程抛错时不隐藏窗口', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const hideMainWindow = vi.fn();
    const service = new CursorPasteService({
      platform: 'darwin',
      clipboard: { writeText: vi.fn() },
      injector: createInjector(new Error('inject failed')),
      hideMainWindow
    });

    await expect(service.paste('便签', createWindow())).resolves.toBe(false);
    expect(hideMainWindow).not.toHaveBeenCalled();
  });

  it('不支持的系统只写剪贴板', async () => {
    const clipboard = { writeText: vi.fn() };
    const injector = createInjector(true);
    const service = new CursorPasteService({
      platform: 'linux',
      clipboard,
      injector
    });

    await expect(service.paste('便签', createWindow())).resolves.toBe(false);
    expect(clipboard.writeText).toHaveBeenCalledWith('便签');
    expect(injector.pasteToPreviousApp).not.toHaveBeenCalled();
  });

  it('剪贴板写入失败时不继续注入按键', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const injector = createInjector(true);
    const service = new CursorPasteService({
      platform: 'win32',
      clipboard: {
        writeText() {
          throw new Error('clipboard locked');
        }
      },
      injector
    });

    await expect(service.paste('便签', createWindow())).resolves.toBe(false);
    expect(injector.pasteToPreviousApp).not.toHaveBeenCalled();
  });
});
