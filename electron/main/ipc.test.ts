import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DESKTOP_CHANNELS } from '../shared/channels';
import type { ForegroundAppService } from './foreground/ForegroundAppService';
import type { TriggerExclusionController } from './foreground/TriggerExclusionController';
import type { MainWindowController } from './mainWindow';
import type { TriggerService } from './trigger/TriggerService';

const {
  onHandlers,
  handleHandlers,
  fromWebContentsMock,
  mockMainWebContents,
  mockDetachedWebContents,
  mockDetachedWindow
} = vi.hoisted(() => {
  const onMap = new Map<string, (...args: unknown[]) => void>();
  const handleMap = new Map<string, (...args: unknown[]) => unknown>();
  const mainWebContents = { id: 'main-web-contents' };
  const detachedWebContents = { id: 'detached-web-contents' };
  const detachedWindow = {
    destroyed: false,
    isDestroyed() {
      return this.destroyed;
    },
    setMinimizable: vi.fn(),
    minimize: vi.fn(),
    setAlwaysOnTop: vi.fn()
  };

  return {
    onHandlers: onMap,
    handleHandlers: handleMap,
    fromWebContentsMock: vi.fn(),
    mockMainWebContents: mainWebContents,
    mockDetachedWebContents: detachedWebContents,
    mockDetachedWindow: detachedWindow
  };
});

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => 'C:\\Users\\test\\Downloads')
  },
  BrowserWindow: {
    fromWebContents: fromWebContentsMock
  },
  dialog: {
    showSaveDialogSync: vi.fn(),
    showSaveDialog: vi.fn()
  },
  ipcMain: {
    on: vi.fn((channel: string, handler: (...args: unknown[]) => void) => {
      onHandlers.set(channel, handler);
    }),
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      handleHandlers.set(channel, handler);
    })
  }
}));

import { registerIpc } from './ipc';

const createDeps = () => ({
  mainWindow: {
    getWindow: () => ({ webContents: mockMainWebContents }),
    setHideOnBlur: vi.fn(),
    show: vi.fn(),
    suspendAutoHideUntilFocus: vi.fn()
  } as unknown as MainWindowController,
  triggers: {
    apply: vi.fn(),
    setPaused: vi.fn()
  } as unknown as TriggerService,
  foregroundApps: {
    listRunningApps: vi.fn(),
    pickAppFiles: vi.fn(),
    captureNextForegroundApp: vi.fn(),
    cancelCaptureForegroundApp: vi.fn(),
    getAppIcons: vi.fn()
  } as unknown as ForegroundAppService,
  exclusionController: {
    update: vi.fn()
  } as unknown as TriggerExclusionController
});

describe('registerIpc 独立便签窗口控制', () => {
  beforeEach(() => {
    onHandlers.clear();
    handleHandlers.clear();
    fromWebContentsMock.mockReset();
    mockDetachedWindow.destroyed = false;
    mockDetachedWindow.setMinimizable.mockReset();
    mockDetachedWindow.minimize.mockReset();
    mockDetachedWindow.setAlwaysOnTop.mockReset();

    fromWebContentsMock.mockImplementation((sender: unknown) => {
      if (sender === mockDetachedWebContents) return mockDetachedWindow;
      return null;
    });

    registerIpc(createDeps());
  });

  it('独立窗口发送 minimizeDetachedWindow 时应启用可最小化并调用 minimize', () => {
    const handler = onHandlers.get(DESKTOP_CHANNELS.minimizeDetachedWindow);
    expect(handler).toBeTypeOf('function');

    handler?.({ sender: mockDetachedWebContents });

    expect(mockDetachedWindow.setMinimizable).toHaveBeenCalledWith(true);
    expect(mockDetachedWindow.minimize).toHaveBeenCalledTimes(1);
  });

  it('主窗口或已销毁/不存在的窗口发送 minimizeDetachedWindow 时应安全忽略', () => {
    const handler = onHandlers.get(DESKTOP_CHANNELS.minimizeDetachedWindow);

    handler?.({ sender: mockMainWebContents });
    handler?.({ sender: { id: 'unknown-web-contents' } });
    mockDetachedWindow.destroyed = true;
    handler?.({ sender: mockDetachedWebContents });

    expect(mockDetachedWindow.setMinimizable).not.toHaveBeenCalled();
    expect(mockDetachedWindow.minimize).not.toHaveBeenCalled();
  });

  it('独立窗口发送 setDetachedWindowAlwaysOnTop 时应严格校验布尔值并设置置顶状态', () => {
    const handler = onHandlers.get(DESKTOP_CHANNELS.setDetachedWindowAlwaysOnTop);
    expect(handler).toBeTypeOf('function');

    handler?.({ sender: mockDetachedWebContents }, true);
    handler?.({ sender: mockDetachedWebContents }, false);
    handler?.({ sender: mockDetachedWebContents }, 'true');
    handler?.({ sender: mockDetachedWebContents }, 1);

    expect(mockDetachedWindow.setAlwaysOnTop).toHaveBeenNthCalledWith(1, true);
    expect(mockDetachedWindow.setAlwaysOnTop).toHaveBeenNthCalledWith(2, false);
    expect(mockDetachedWindow.setAlwaysOnTop).toHaveBeenNthCalledWith(3, false);
    expect(mockDetachedWindow.setAlwaysOnTop).toHaveBeenNthCalledWith(4, false);
  });

  it('主窗口或已销毁/不存在的窗口发送 setDetachedWindowAlwaysOnTop 时应安全忽略', () => {
    const handler = onHandlers.get(DESKTOP_CHANNELS.setDetachedWindowAlwaysOnTop);

    handler?.({ sender: mockMainWebContents }, true);
    handler?.({ sender: { id: 'unknown-web-contents' } }, true);
    mockDetachedWindow.destroyed = true;
    handler?.({ sender: mockDetachedWebContents }, true);

    expect(mockDetachedWindow.setAlwaysOnTop).not.toHaveBeenCalled();
  });
});
