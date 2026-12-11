import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { hide: vi.fn(), show: vi.fn() }
}));

import { MacPasteInjector, type MacPasteDeps } from './macPasteInjector';

const createDeps = (overrides: Partial<MacPasteDeps> = {}): MacPasteDeps => ({
  isTrusted: vi.fn(async () => true),
  hideApp: vi.fn(),
  showApp: vi.fn(),
  keystrokePaste: vi.fn(async () => true),
  delay: vi.fn(async () => undefined),
  ...overrides
});

describe('MacPasteInjector', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('没有辅助功能权限时不隐藏应用', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const deps = createDeps({ isTrusted: vi.fn(async () => false) });
    const injector = new MacPasteInjector(deps);

    await expect(injector.pasteToPreviousApp()).resolves.toBe(false);
    expect(deps.hideApp).not.toHaveBeenCalled();
    expect(deps.keystrokePaste).not.toHaveBeenCalled();
  });

  it('先隐藏应用再发送 Command+V', async () => {
    const order: string[] = [];
    const deps = createDeps({
      hideApp: vi.fn(() => order.push('hide')),
      keystrokePaste: vi.fn(async () => {
        order.push('paste');
        return true;
      })
    });
    const injector = new MacPasteInjector(deps);

    await expect(injector.pasteToPreviousApp()).resolves.toBe(true);
    expect(order).toEqual(['hide', 'paste']);
    expect(deps.showApp).not.toHaveBeenCalled();
    expect(deps.delay).toHaveBeenCalledWith(100);
  });

  it('按键发送失败时恢复应用', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const deps = createDeps({ keystrokePaste: vi.fn(async () => false) });
    const injector = new MacPasteInjector(deps);

    await expect(injector.pasteToPreviousApp()).resolves.toBe(false);
    expect(deps.hideApp).toHaveBeenCalledTimes(1);
    expect(deps.showApp).toHaveBeenCalledTimes(1);
  });

  it('按键发送抛错时恢复应用', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const deps = createDeps({
      keystrokePaste: vi.fn(async () => {
        throw new Error('osascript failed');
      })
    });
    const injector = new MacPasteInjector(deps);

    await expect(injector.pasteToPreviousApp()).resolves.toBe(false);
    expect(deps.showApp).toHaveBeenCalledTimes(1);
  });
});
