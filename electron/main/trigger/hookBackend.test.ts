import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { isTrustedAccessibilityClientMock, uiohookStartMock, uiohookStopMock, uiohookOnMock, uiohookOffMock } =
  vi.hoisted(() => ({
    isTrustedAccessibilityClientMock: vi.fn(),
    uiohookStartMock: vi.fn(),
    uiohookStopMock: vi.fn(),
    uiohookOnMock: vi.fn(),
    uiohookOffMock: vi.fn()
  }));

vi.mock('electron', () => ({
  systemPreferences: {
    isTrustedAccessibilityClient: isTrustedAccessibilityClientMock
  }
}));

vi.mock('uiohook-napi', () => ({
  uIOhook: {
    start: uiohookStartMock,
    stop: uiohookStopMock,
    on: uiohookOnMock,
    off: uiohookOffMock
  },
  UiohookKey: {
    Ctrl: 29,
    Alt: 56,
    Shift: 42,
    Meta: 3675,
    N: 49
  }
}));

import {
  createHookBackend,
  ensureMacAccessibilityPermission,
  resetAccessibilityPromptForTests
} from './hookBackend';
import { DEFAULT_GLOBAL_TRIGGER } from '../../../src/domain/desktop/GlobalTrigger';

describe('hookBackend macOS 辅助功能权限校验', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAccessibilityPromptForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('非 darwin 平台跳过权限检查', () => {
    ensureMacAccessibilityPermission({ platform: 'win32' });
    expect(isTrustedAccessibilityClientMock).not.toHaveBeenCalled();
  });

  it('darwin 未授权时首次触发系统弹窗并抛出清晰错误，二次调用不再重复弹窗', () => {
    isTrustedAccessibilityClientMock.mockReturnValue(false);

    expect(() =>
      ensureMacAccessibilityPermission({
        platform: 'darwin',
        isTrustedAccessibilityClient: isTrustedAccessibilityClientMock
      })
    ).toThrow('辅助功能');
    expect(isTrustedAccessibilityClientMock).toHaveBeenNthCalledWith(1, false);
    expect(isTrustedAccessibilityClientMock).toHaveBeenNthCalledWith(2, true);

    isTrustedAccessibilityClientMock.mockClear();
    expect(() =>
      ensureMacAccessibilityPermission({
        platform: 'darwin',
        isTrustedAccessibilityClient: isTrustedAccessibilityClientMock
      })
    ).toThrow('辅助功能');
    expect(isTrustedAccessibilityClientMock).toHaveBeenCalledTimes(1);
    expect(isTrustedAccessibilityClientMock).toHaveBeenCalledWith(false);
  });

  it('darwin 已授权时允许启动 uiohook', async () => {
    isTrustedAccessibilityClientMock.mockReturnValue(true);
    ensureMacAccessibilityPermission({
      platform: 'darwin',
      isTrustedAccessibilityClient: isTrustedAccessibilityClientMock
    });
    expect(isTrustedAccessibilityClientMock).toHaveBeenCalledWith(false);

    const backend = await createHookBackend(DEFAULT_GLOBAL_TRIGGER, vi.fn());
    expect(uiohookStartMock).toHaveBeenCalledTimes(1);
    backend.dispose();
    expect(uiohookStopMock).toHaveBeenCalledTimes(1);
  });
});
