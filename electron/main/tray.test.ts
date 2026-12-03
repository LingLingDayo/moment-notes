import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  resizeMock,
  createFromPathMock,
  buildFromTemplateMock,
  trayInstances
} = vi.hoisted(() => {
  const resize = vi.fn(() => ({ id: 'resized-icon' }));
  const createFromPath = vi.fn(() => ({ resize }));
  const buildFromTemplate = vi.fn(template => ({ template }));
  const instances: Array<{
    setToolTip: ReturnType<typeof vi.fn>;
    setContextMenu: ReturnType<typeof vi.fn>;
    popUpContextMenu: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn>;
    handlers: Record<string, () => void>;
  }> = [];

  return {
    resizeMock: resize,
    createFromPathMock: createFromPath,
    buildFromTemplateMock: buildFromTemplate,
    trayInstances: instances
  };
});

vi.mock('electron', () => {
  class MockTray {
    handlers: Record<string, () => void> = {};
    setToolTip = vi.fn();
    setContextMenu = vi.fn();
    popUpContextMenu = vi.fn();
    on = vi.fn((event: string, cb: () => void) => {
      this.handlers[event] = cb;
    });

    constructor() {
      trayInstances.push(this);
    }
  }

  return {
    Tray: MockTray,
    Menu: { buildFromTemplate: buildFromTemplateMock },
    nativeImage: { createFromPath: createFromPathMock }
  };
});

import { createTray } from './tray';

describe('createTray 跨平台行为', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    trayInstances.length = 0;
  });

  it('Windows 下使用 32x32 图标并绑定 setContextMenu 与 click', () => {
    const onToggle = vi.fn();
    createTray({
      iconPath: 'logo.png',
      tooltip: '拾光便签',
      onToggle,
      onShow: vi.fn(),
      onQuit: vi.fn(),
      platform: 'win32'
    });

    expect(resizeMock).toHaveBeenCalledWith({ width: 32, height: 32, quality: 'best' });
    const tray = trayInstances[0];
    expect(tray.setContextMenu).toHaveBeenCalledTimes(1);
    expect(tray.handlers.click).toBeDefined();
    expect(tray.handlers['right-click']).toBeUndefined();

    tray.handlers.click();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('macOS 下使用 18x18 图标，不绑定 setContextMenu 以免劫持左键单击，改为右键弹出菜单', () => {
    const onToggle = vi.fn();
    createTray({
      iconPath: 'logo.png',
      tooltip: '拾光便签',
      onToggle,
      onShow: vi.fn(),
      onQuit: vi.fn(),
      platform: 'darwin'
    });

    expect(resizeMock).toHaveBeenCalledWith({ width: 18, height: 18, quality: 'best' });
    const tray = trayInstances[0];
    expect(tray.setContextMenu).not.toHaveBeenCalled();

    tray.handlers.click();
    expect(onToggle).toHaveBeenCalledTimes(1);

    tray.handlers['right-click']();
    expect(tray.popUpContextMenu).toHaveBeenCalledTimes(1);
  });
});
