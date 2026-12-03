import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { MockBrowserWindow } = vi.hoisted(() => {
  type Listener = (...args: unknown[]) => void;

  class HoistedMockBrowserWindow {
    static instances: HoistedMockBrowserWindow[] = [];

    private readonly listeners = new Map<string, Set<Listener>>();
    focused = false;
    visible = false;
    minimized = false;
    enabled = true;
    destroyed = false;
    alwaysOnTopCalls: Array<{ flag: boolean; level?: string }> = [];

    webContents = {
      focus: vi.fn(),
      isDevToolsOpened: vi.fn(() => false),
      isDevToolsFocused: vi.fn(() => false)
    };

    constructor() {
      HoistedMockBrowserWindow.instances.push(this);
    }

    on(event: string, listener: Listener): this {
      const set = this.listeners.get(event) ?? new Set<Listener>();
      set.add(listener);
      this.listeners.set(event, set);
      return this;
    }

    once(event: string, listener: Listener): this {
      const wrapped: Listener = (...args) => {
        this.listeners.get(event)?.delete(wrapped);
        listener(...args);
      };
      return this.on(event, wrapped);
    }

    emit(event: string, ...args: unknown[]): boolean {
      const set = this.listeners.get(event);
      if (!set || set.size === 0) return false;
      for (const listener of Array.from(set)) {
        listener(...args);
      }
      return true;
    }

    isDestroyed = () => this.destroyed;
    isMinimized = () => this.minimized;
    isMaximized = () => false;
    isFullScreen = () => false;
    isVisible = () => this.visible;
    isFocused = () => this.focused;
    isEnabled = () => this.enabled;
    getBounds = () => ({ x: 0, y: 0, width: 960, height: 640 });
    setBounds = vi.fn();
    restore = vi.fn(() => {
      this.minimized = false;
    });
    show = vi.fn(() => {
      this.visible = true;
    });
    hide = vi.fn(() => {
      this.visible = false;
      this.focused = false;
    });
    focus = vi.fn();
    moveTop = vi.fn();
    setVisibleOnAllWorkspaces = vi.fn();
    setAlwaysOnTop = vi.fn((flag: boolean, level?: string) => {
      this.alwaysOnTopCalls.push({ flag, level });
    });
    loadURL = vi.fn(async () => undefined);
    loadFile = vi.fn(async () => undefined);
  }

  return { MockBrowserWindow: HoistedMockBrowserWindow };
});

type MockBrowserWindowInstance = InstanceType<typeof MockBrowserWindow>;

const { appHideMock, appFocusMock } = vi.hoisted(() => ({
  appHideMock: vi.fn(),
  appFocusMock: vi.fn()
}));

vi.mock('electron', () => ({
  app: {
    focus: appFocusMock,
    hide: appHideMock
  },
  BrowserWindow: Object.assign(MockBrowserWindow, {
    getAllWindows: () => MockBrowserWindow.instances
  }),
  screen: {
    getCursorScreenPoint: () => ({ x: 100, y: 100 }),
    getDisplayNearestPoint: () => ({ id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1080 } }),
    getDisplayMatching: () => ({ id: 1 })
  }
}));

import { MainWindowController } from './mainWindow';
import type { WindowActivatorPort } from './winWindowActivator';

const createController = (
  windowActivator?: WindowActivatorPort,
  platform?: typeof process.platform
) => {
  const controller = new MainWindowController({
    title: '拾光便签',
    iconPath: 'logo.png',
    preloadPath: 'preload.cjs',
    indexHtmlPath: 'index.html',
    windowActivator,
    platform
  });
  const win = controller.create() as unknown as MockBrowserWindowInstance;
  return { controller, win };
};

describe('MainWindowController 唤起聚焦行为', () => {
  beforeEach(() => {
    MockBrowserWindow.instances = [];
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('同步聚焦成功时不触发原生激活器，并聚焦窗口与 webContents 后按时取消置顶', () => {
    const activate = vi.fn(async () => true);
    const { controller, win } = createController({ activate, dispose: vi.fn() });
    win.focus.mockImplementation(() => {
      win.focused = true;
    });

    controller.show();

    expect(win.focus).toHaveBeenCalledTimes(1);
    expect(win.webContents.focus).toHaveBeenCalledTimes(1);
    expect(activate).not.toHaveBeenCalled();
    expect(win.alwaysOnTopCalls).toEqual([{ flag: true, level: 'screen-saver' }]);

    vi.advanceTimersByTime(150);
    expect(win.alwaysOnTopCalls).toEqual([
      { flag: true, level: 'screen-saver' },
      { flag: false, level: undefined }
    ]);
  });

  it('同步未聚焦时触发 windowActivator，完成后补调聚焦再取消置顶', async () => {
    let resolveActivate!: (ok: boolean) => void;
    const activate = vi.fn(
      () =>
        new Promise<boolean>(resolve => {
          resolveActivate = resolve;
        })
    );
    const { controller, win } = createController({ activate, dispose: vi.fn() });

    controller.show();

    expect(activate).toHaveBeenCalledTimes(1);
    expect(win.focus).toHaveBeenCalledTimes(1);
    // 异步激活未完成前不会提前取消置顶
    vi.advanceTimersByTime(200);
    expect(win.alwaysOnTopCalls).toEqual([{ flag: true, level: 'screen-saver' }]);

    resolveActivate(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(win.focus).toHaveBeenCalledTimes(2);
    expect(win.webContents.focus).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(150);
    expect(win.alwaysOnTopCalls).toEqual([
      { flag: true, level: 'screen-saver' },
      { flag: false, level: undefined }
    ]);
  });

  it('异步激活期间如果调用 hide()，旧激活回调不会重新聚焦窗口', async () => {
    let resolveActivate!: (ok: boolean) => void;
    const activate = vi.fn(
      () =>
        new Promise<boolean>(resolve => {
          resolveActivate = resolve;
        })
    );
    const { controller, win } = createController({ activate, dispose: vi.fn() });

    controller.show();
    expect(win.focus).toHaveBeenCalledTimes(1);

    controller.hide();
    expect(win.isVisible()).toBe(false);

    resolveActivate(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(win.focus).toHaveBeenCalledTimes(1);
    expect(win.webContents.focus).toHaveBeenCalledTimes(1);
  });

  it('show() 会清除挂起的 blurTimer，避免刚唤起就被之前的失焦定时器隐藏', () => {
    const { controller, win } = createController();
    controller.setHideOnBlur(true);
    win.visible = true;
    win.focused = false;

    win.emit('blur');
    vi.advanceTimersByTime(30);

    win.focus.mockImplementation(() => {
      win.focused = true;
    });
    controller.show();

    vi.advanceTimersByTime(100);
    expect(win.hide).not.toHaveBeenCalled();
    expect(win.isVisible()).toBe(true);
  });

  it('DevTools 已打开且持有焦点时不强行抢走 webContents 焦点', () => {
    const { controller, win } = createController();
    win.webContents.isDevToolsOpened.mockReturnValue(true);
    win.webContents.isDevToolsFocused.mockReturnValue(true);
    win.focus.mockImplementation(() => {
      win.focused = true;
    });

    controller.show();

    expect(win.focus).toHaveBeenCalledTimes(1);
    expect(win.webContents.focus).not.toHaveBeenCalled();
  });

  it('macOS 唤起时应开启全工作区可见并激活应用，隐藏且无可见窗时调用 app.hide 交还焦点', () => {
    const { controller, win } = createController(undefined, 'darwin');
    win.focus.mockImplementation(() => {
      win.focused = true;
    });

    controller.show();
    expect(win.setVisibleOnAllWorkspaces).toHaveBeenCalledWith(true, { visibleOnFullScreen: true });
    expect(appFocusMock).toHaveBeenCalledWith({ steal: true });

    controller.hide();
    expect(win.setVisibleOnAllWorkspaces).toHaveBeenCalledWith(false);
    expect(appHideMock).toHaveBeenCalledTimes(1);
  });
});
