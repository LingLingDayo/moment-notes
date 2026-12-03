import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { execFileMock, spawnMock, showOpenDialogMock, getFileIconMock, existsSyncMock } = vi.hoisted(() => ({
  execFileMock: vi.fn(),
  spawnMock: vi.fn(),
  showOpenDialogMock: vi.fn(),
  getFileIconMock: vi.fn(),
  existsSyncMock: vi.fn(() => true)
}));

vi.mock('node:child_process', () => ({
  execFile: execFileMock,
  spawn: spawnMock
}));

vi.mock('node:fs', async () => {
  const actual = await vi.importActual<typeof import('node:fs')>('node:fs');
  return {
    ...actual,
    default: {
      ...actual,
      existsSync: existsSyncMock
    },
    existsSync: existsSyncMock
  };
});

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/tmp'),
    getFileIcon: getFileIconMock
  },
  dialog: {
    showOpenDialog: showOpenDialogMock
  },
  shell: {
    readShortcutLink: vi.fn()
  }
}));

import { ForegroundAppService } from './ForegroundAppService';

const createMockChild = () => {
  const child = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter & { setEncoding: ReturnType<typeof vi.fn> };
    stderr: EventEmitter & { setEncoding: ReturnType<typeof vi.fn> };
    stdin: { end: ReturnType<typeof vi.fn> };
    killed: boolean;
    kill: ReturnType<typeof vi.fn>;
  };
  child.stdout = Object.assign(new EventEmitter(), { setEncoding: vi.fn() });
  child.stderr = Object.assign(new EventEmitter(), { setEncoding: vi.fn() });
  child.stdin = { end: vi.fn() };
  child.killed = false;
  child.kill = vi.fn(() => {
    child.killed = true;
    return true;
  });
  return child;
};

describe('ForegroundAppService macOS 支持', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    existsSyncMock.mockReturnValue(true);
    getFileIconMock.mockResolvedValue({
      isEmpty: () => false,
      toDataURL: () => 'data:image/png;base64,mac-icon'
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('darwin 下通过 osascript 枚举运行中应用，过滤系统进程并加载 .app 图标', async () => {
    execFileMock.mockImplementation((_cmd, _args, _opts, cb) => {
      cb(
        null,
        JSON.stringify([
          {
            pid: 101,
            processName: 'com.apple.dock',
            displayName: 'Dock',
            windowTitle: '',
            executablePath: '/System/Library/CoreServices/Dock.app'
          },
          {
            pid: 202,
            processName: 'com.tencent.xinWeChat',
            displayName: '微信',
            windowTitle: '',
            executablePath: '/Applications/WeChat.app'
          }
        ])
      );
      return {};
    });

    const service = new ForegroundAppService({ platform: 'darwin' });
    const apps = await service.listRunningApps();

    expect(execFileMock).toHaveBeenCalledWith(
      'osascript',
      ['-l', 'JavaScript', '-e', expect.any(String)],
      expect.any(Object),
      expect.any(Function)
    );
    expect(apps).toEqual([
      {
        processName: 'com.tencent.xinwechat',
        displayName: '微信',
        windowTitle: '',
        executablePath: '/Applications/WeChat.app',
        iconDataUrl: 'data:image/png;base64,mac-icon'
      }
    ]);
    service.dispose();
  });

  it('darwin 下 pickAppFiles 支持选择 .app 并解析 Bundle ID 与展示名', async () => {
    showOpenDialogMock.mockResolvedValue({
      canceled: false,
      filePaths: ['/Applications/Visual Studio Code.app']
    });
    execFileMock.mockImplementation((_cmd, _args, _opts, cb) => {
      cb(
        null,
        JSON.stringify({
          '/Applications/Visual Studio Code.app': {
            bundleId: 'com.microsoft.VSCode',
            displayName: 'Visual Studio Code'
          }
        })
      );
      return {};
    });

    const service = new ForegroundAppService({ platform: 'darwin' });
    const beforeOpen = vi.fn();
    const res = await service.pickAppFiles(null, beforeOpen);

    expect(beforeOpen).toHaveBeenCalledTimes(1);
    expect(showOpenDialogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: '/Applications',
        filters: [{ name: '应用程序 (*.app)', extensions: ['app'] }]
      })
    );
    expect(res).toEqual({
      status: 'selected',
      apps: [
        {
          processName: 'com.microsoft.vscode',
          displayName: 'Visual Studio Code',
          windowTitle: '',
          executablePath: '/Applications/Visual Studio Code.app',
          iconDataUrl: 'data:image/png;base64,mac-icon'
        }
      ]
    });
    service.dispose();
  });

  it('darwin 下监听前台应用切换并正常终止 osascript 子进程', () => {
    const child = createMockChild();
    spawnMock.mockReturnValue(child);

    const service = new ForegroundAppService({ platform: 'darwin' });
    const listener = vi.fn();
    service.onForegroundChange(listener);
    service.acquireWatcher('test');

    expect(spawnMock).toHaveBeenCalledWith(
      'osascript',
      ['-l', 'JavaScript', '-e', expect.any(String)],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    child.stdout.emit(
      'data',
      `${JSON.stringify({
        pid: 300,
        processName: 'com.apple.Safari',
        displayName: 'Safari',
        windowTitle: '',
        executablePath: '/Applications/Safari.app'
      })}\n`
    );

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        processName: 'com.apple.safari',
        displayName: 'Safari',
        executablePath: '/Applications/Safari.app'
      })
    );

    service.dispose();
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  });

  it('非 Windows / macOS 平台安全降级', async () => {
    const service = new ForegroundAppService({ platform: 'linux' });
    expect(await service.listRunningApps()).toEqual([]);
    expect(await service.captureNextForegroundApp(vi.fn())).toEqual(
      expect.objectContaining({ status: 'unsupported' })
    );
    expect(await service.getAppIcons(['/usr/bin/foo.exe'])).toEqual({});
    service.dispose();
  });
});
