import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DESKTOP_CHANNELS } from '../shared/channels';
import type { DetachedWindowDocking } from './detachedWindowDocking';
import type { ForegroundAppService } from './foreground/ForegroundAppService';
import type { TriggerExclusionController } from './foreground/TriggerExclusionController';
import type { CursorPasteService } from './cursorPaste/CursorPasteService';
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
  const mainWebContents = { mainFrame: {} };
  const detachedWebContents = { mainFrame: {} };
  const detachedWindow = {
    destroyed: false,
    isDestroyed() {
      return this.destroyed;
    },
    setMinimizable: vi.fn(),
    minimize: vi.fn()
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
    off: vi.fn((channel: string, handler: (...args: unknown[]) => void) => {
      if (onHandlers.get(channel) === handler) onHandlers.delete(channel);
    }),
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      handleHandlers.set(channel, handler);
    })
  }
}));

import { registerIpc } from './ipc';

const pasteMock = vi.fn(async () => true);

const docking = {
  has: vi.fn(),
  setEnabled: vi.fn(),
  setPinned: vi.fn(),
  setMaximized: vi.fn(),
  finishTransition: vi.fn()
};

const detachedEvent = { sender: mockDetachedWebContents, senderFrame: mockDetachedWebContents.mainFrame };
const mainEvent = { sender: mockMainWebContents, senderFrame: mockMainWebContents.mainFrame };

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
  } as unknown as TriggerExclusionController,
  detachedDocking: docking as unknown as DetachedWindowDocking,
  cursorPaste: { paste: pasteMock } as unknown as CursorPasteService
});

describe('registerIpc 独立便签窗口控制', () => {
  let unregisterDetachedIpc: () => void;

  beforeEach(() => {
    onHandlers.clear();
    handleHandlers.clear();
    fromWebContentsMock.mockReset();
    mockDetachedWindow.destroyed = false;
    mockDetachedWindow.setMinimizable.mockReset();
    mockDetachedWindow.minimize.mockReset();
    vi.clearAllMocks();
    pasteMock.mockResolvedValue(true);
    docking.has.mockImplementation(win => win === mockDetachedWindow);

    fromWebContentsMock.mockImplementation((sender: unknown) => {
      if (sender === mockDetachedWebContents) return mockDetachedWindow;
      return null;
    });

    unregisterDetachedIpc = registerIpc(createDeps());
  });

  it('独立窗口发送 minimizeDetachedWindow 时应启用可最小化并调用 minimize', () => {
    const handler = onHandlers.get(DESKTOP_CHANNELS.minimizeDetachedWindow);
    expect(handler).toBeTypeOf('function');

    handler?.(detachedEvent);

    expect(mockDetachedWindow.setMinimizable).toHaveBeenCalledWith(true);
    expect(mockDetachedWindow.minimize).toHaveBeenCalledTimes(1);
  });

  it('主窗口或已销毁/不存在的窗口发送 minimizeDetachedWindow 时应安全忽略', () => {
    const handler = onHandlers.get(DESKTOP_CHANNELS.minimizeDetachedWindow);

    handler?.(mainEvent);
    handler?.({ sender: { id: 'unknown-web-contents' } });
    mockDetachedWindow.destroyed = true;
    handler?.(detachedEvent);

    expect(mockDetachedWindow.setMinimizable).not.toHaveBeenCalled();
    expect(mockDetachedWindow.minimize).not.toHaveBeenCalled();
  });

  it('独立窗口发送 setDetachedWindowAlwaysOnTop 时应严格校验布尔值并设置置顶状态', () => {
    const handler = onHandlers.get(DESKTOP_CHANNELS.setDetachedWindowAlwaysOnTop);
    expect(handler).toBeTypeOf('function');

    handler?.(detachedEvent, true);
    handler?.(detachedEvent, false);
    handler?.(detachedEvent, 'true');
    handler?.(detachedEvent, 1);

    expect(docking.setPinned).toHaveBeenCalledTimes(2);
    expect(docking.setPinned).toHaveBeenNthCalledWith(1, mockDetachedWindow, true);
    expect(docking.setPinned).toHaveBeenNthCalledWith(2, mockDetachedWindow, false);
  });

  it('主窗口或已销毁/不存在的窗口发送 setDetachedWindowAlwaysOnTop 时应安全忽略', () => {
    const handler = onHandlers.get(DESKTOP_CHANNELS.setDetachedWindowAlwaysOnTop);

    handler?.(mainEvent, true);
    handler?.({ sender: { id: 'unknown-web-contents' } }, true);
    mockDetachedWindow.destroyed = true;
    handler?.(detachedEvent, true);

    expect(docking.setPinned).not.toHaveBeenCalled();
  });

  it('最大化与动画回执仅接收受管窗口顶层页面发来的合法参数', () => {
    const maximize = onHandlers.get(DESKTOP_CHANNELS.setDetachedWindowMaximized);
    const finish = onHandlers.get(DESKTOP_CHANNELS.finishDetachedDockTransition);
    const wrongFrame = { ...detachedEvent, senderFrame: {} };

    maximize?.(detachedEvent, true);
    maximize?.(detachedEvent, 'true');
    maximize?.(wrongFrame, false);
    finish?.(detachedEvent, 42);
    for (const malformed of [0, -1, 1.5, Infinity, '42', null]) finish?.(detachedEvent, malformed);
    finish?.(mainEvent, 43);
    finish?.(wrongFrame, 44);
    finish?.({ ...detachedEvent, senderFrame: null }, 45);
    docking.has.mockReturnValue(false);
    finish?.(detachedEvent, 46);

    expect(docking.setMaximized).toHaveBeenCalledExactlyOnceWith(mockDetachedWindow, true);
    expect(docking.finishTransition).toHaveBeenCalledExactlyOnceWith(mockDetachedWindow, 42);
  });

  it('退出时移除所有独立便签窗口监听', () => {
    unregisterDetachedIpc();
    expect(onHandlers.has(DESKTOP_CHANNELS.setDetachedWindowAlwaysOnTop)).toBe(false);
    expect(onHandlers.has(DESKTOP_CHANNELS.setDetachedWindowMaximized)).toBe(false);
    expect(onHandlers.has(DESKTOP_CHANNELS.minimizeDetachedWindow)).toBe(false);
    expect(onHandlers.has(DESKTOP_CHANNELS.finishDetachedDockTransition)).toBe(false);
    expect(onHandlers.has(DESKTOP_CHANNELS.setTriggerPaused)).toBe(true);
  });

  it('主窗口 applySettings 时同步贴边吸附开关状态到 detachedDocking', async () => {
    const applySettings = handleHandlers.get(DESKTOP_CHANNELS.applySettings);
    expect(applySettings).toBeTypeOf('function');

    await applySettings?.(mainEvent, {
      globalTrigger: { enabled: false, modifiers: [], input: { device: 'keyboard', key: 'F9' }, gesture: 'press' },
      hideOnBlur: true,
      detachedEdgeDocking: false,
      excludedApps: []
    });
    expect(docking.setEnabled).toHaveBeenLastCalledWith(false);

    await applySettings?.(mainEvent, {
      globalTrigger: { enabled: false, modifiers: [], input: { device: 'keyboard', key: 'F9' }, gesture: 'press' },
      hideOnBlur: false,
      detachedEdgeDocking: true,
      excludedApps: []
    });
    expect(docking.setEnabled).toHaveBeenLastCalledWith(true);
  });

  it('主窗口与独立便签窗口可以请求把文本粘贴到外部光标', async () => {
    const handler = handleHandlers.get(DESKTOP_CHANNELS.pasteTextAtCursor);
    const mainWindow = createDeps().mainWindow.getWindow();

    await expect(handler?.(mainEvent, '主窗口便签')).resolves.toBe(true);
    await expect(handler?.(detachedEvent, '独立便签')).resolves.toBe(true);

    expect(pasteMock).toHaveBeenNthCalledWith(1, '主窗口便签', mainWindow);
    expect(pasteMock).toHaveBeenNthCalledWith(2, '独立便签', mockDetachedWindow);
  });

  it('非法来源或非法文本不能触发光标粘贴', async () => {
    const handler = handleHandlers.get(DESKTOP_CHANNELS.pasteTextAtCursor);
    const wrongFrame = { ...mainEvent, senderFrame: {} };

    await expect(handler?.(mainEvent, 1)).resolves.toBe(false);
    await expect(handler?.(wrongFrame, '文本')).resolves.toBe(false);
    await expect(handler?.({ sender: { mainFrame: {} }, senderFrame: null }, '文本')).resolves.toBe(false);
    docking.has.mockReturnValue(false);
    await expect(handler?.(detachedEvent, '文本')).resolves.toBe(false);

    expect(pasteMock).not.toHaveBeenCalled();
  });
});
