import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DesktopApi } from './DesktopApi';
import { desktopBridge } from './desktopBridge';

describe('desktopBridge 独立便签窗口控制', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('在无 window.desktop 环境下调用独立窗口控制方法不应抛出异常', () => {
    delete (globalThis as { window?: unknown }).window;
    expect(() => desktopBridge.minimizeDetachedWindow()).not.toThrow();
    expect(() => desktopBridge.setDetachedWindowAlwaysOnTop(true)).not.toThrow();

    (globalThis as { window?: unknown }).window = {};
    expect(() => desktopBridge.minimizeDetachedWindow()).not.toThrow();
    expect(() => desktopBridge.setDetachedWindowAlwaysOnTop(false)).not.toThrow();
  });

  it('存在 window.desktop 时应正确透传最小化与置顶调用', () => {
    const minimizeDetachedWindow = vi.fn();
    const setDetachedWindowAlwaysOnTop = vi.fn();
    (globalThis as { window?: { desktop?: Partial<DesktopApi> } }).window = {
      desktop: {
        platform: 'electron',
        minimizeDetachedWindow,
        setDetachedWindowAlwaysOnTop
      }
    };

    desktopBridge.minimizeDetachedWindow();
    desktopBridge.setDetachedWindowAlwaysOnTop(true);
    desktopBridge.setDetachedWindowAlwaysOnTop(false);

    expect(minimizeDetachedWindow).toHaveBeenCalledTimes(1);
    expect(setDetachedWindowAlwaysOnTop).toHaveBeenNthCalledWith(1, true);
    expect(setDetachedWindowAlwaysOnTop).toHaveBeenNthCalledWith(2, false);
  });

  it('pasteTextAtCursor 在无桌面桥时返回 false，有桥时透传结果', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    delete (globalThis as { window?: unknown }).window;
    await expect(desktopBridge.pasteTextAtCursor('便签')).resolves.toBe(false);

    const pasteTextAtCursor = vi.fn(async () => true);
    (globalThis as { window?: { desktop?: Partial<DesktopApi> } }).window = {
      desktop: { platform: 'electron', pasteTextAtCursor }
    };
    await expect(desktopBridge.pasteTextAtCursor('便签')).resolves.toBe(true);
    expect(pasteTextAtCursor).toHaveBeenCalledWith('便签');

    pasteTextAtCursor.mockRejectedValue(new Error('ipc failed'));
    await expect(desktopBridge.pasteTextAtCursor('便签')).resolves.toBe(false);
  });
});
