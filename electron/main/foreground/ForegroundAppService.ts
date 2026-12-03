import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, type BrowserWindow, type OpenDialogOptions } from 'electron';
import {
  formatDefaultDisplayName,
  normalizeProcessName,
  type CaptureNextAppResult,
  type PickAppFilesResult,
  type RunningAppInfo
} from '../../../src/domain/desktop/ExcludedApp';
import {
  createMacForegroundWatcherScript,
  createMacInspectAppBundlesScript,
  createMacListVisibleAppsScript
} from './macScripts';
import { isIgnorableSystemSnapshot, type ForegroundAppSnapshot } from './types';
import { resolveWindowsPickedFiles } from './winResolver';
import {
  createForegroundWatcherScript,
  createListVisibleAppsScript,
  encodePowerShellCommand
} from './winScripts';

const CAPTURE_STABLE_DELAY_MS = 350;
const CAPTURE_TIMEOUT_MS = 30_000;
const WATCHER_IDLE_STOP_MS = 3_000;
const MAX_WATCHER_RESTARTS = 3;
const MAX_ICON_QUERY_PATHS = 200;

export type ForegroundChangeListener = (snapshot: ForegroundAppSnapshot) => void;

export interface ForegroundAppServiceOptions {
  platform?: typeof process.platform;
}

const toPowerShellArgs = (script: string): string[] => [
  '-NoProfile',
  '-NonInteractive',
  '-WindowStyle',
  'Hidden',
  '-OutputFormat',
  'Text',
  '-EncodedCommand',
  encodePowerShellCommand(script)
];

const parseSnapshot = (raw: unknown): ForegroundAppSnapshot | null => {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const pid = typeof obj.pid === 'number' && Number.isFinite(obj.pid) ? obj.pid : 0;
  const processName = typeof obj.processName === 'string' ? normalizeProcessName(obj.processName) : null;
  if (!processName) return null;

  const displayName =
    typeof obj.displayName === 'string' && obj.displayName.trim()
      ? obj.displayName.trim()
      : formatDefaultDisplayName(processName);
  const windowTitle = typeof obj.windowTitle === 'string' ? obj.windowTitle.trim() : '';
  const windowClass = typeof obj.windowClass === 'string' ? obj.windowClass.trim() : undefined;
  const executablePath =
    typeof obj.executablePath === 'string' && obj.executablePath.trim()
      ? obj.executablePath.trim()
      : undefined;

  return { pid, processName, displayName, windowTitle, windowClass, executablePath };
};

const toRunningAppInfo = (snapshot: ForegroundAppSnapshot, iconDataUrl?: string): RunningAppInfo => ({
  processName: snapshot.processName,
  displayName: snapshot.displayName,
  windowTitle: snapshot.windowTitle,
  ...(snapshot.executablePath ? { executablePath: snapshot.executablePath } : {}),
  ...(iconDataUrl ? { iconDataUrl } : {})
});

/**
 * 桌面端前台应用服务（支持 Windows 与 macOS）：
 * 负责按需启停常驻前台窗口监听、枚举运行中应用、解析应用文件以及切窗口自动识别。
 */
export class ForegroundAppService {
  private readonly iconCache = new Map<string, string>();
  private readonly listeners = new Set<ForegroundChangeListener>();
  private readonly watcherOwners = new Set<string>();
  private readonly platform: typeof process.platform;

  private watcherProcess: ChildProcess | null = null;
  private watcherStopTimer: ReturnType<typeof setTimeout> | null = null;
  private watcherRestartTimer: ReturnType<typeof setTimeout> | null = null;
  private restartAttempts = 0;
  private stdoutBuffer = '';
  private currentSnapshot: ForegroundAppSnapshot | null = null;
  private disposed = false;

  private activeCapture: {
    resolve: (result: CaptureNextAppResult) => void;
    onCaptured: () => void;
    timeoutTimer: ReturnType<typeof setTimeout>;
    stableTimer: ReturnType<typeof setTimeout> | null;
    pendingCandidate: ForegroundAppSnapshot | null;
  } | null = null;

  constructor(options: ForegroundAppServiceOptions = {}) {
    this.platform = options.platform ?? process.platform;
  }

  private get isWindows(): boolean {
    return this.platform === 'win32';
  }

  private get isMac(): boolean {
    return this.platform === 'darwin';
  }

  private get isSupportedPlatform(): boolean {
    return this.isWindows || this.isMac;
  }

  getCurrentApp(): ForegroundAppSnapshot | null {
    return this.currentSnapshot;
  }

  onForegroundChange(listener: ForegroundChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  acquireWatcher(ownerId: string): void {
    if (!this.isSupportedPlatform || this.disposed) return;
    this.watcherOwners.add(ownerId);
    this.clearWatcherStopTimer();
    this.ensureWatcherRunning();
  }

  releaseWatcher(ownerId: string): void {
    this.watcherOwners.delete(ownerId);
    if (this.watcherOwners.size > 0) return;

    this.clearWatcherRestartTimer();
    this.clearWatcherStopTimer();
    this.watcherStopTimer = setTimeout(() => {
      this.watcherStopTimer = null;
      if (this.watcherOwners.size === 0) {
        this.stopWatcherProcess();
        this.currentSnapshot = null;
      }
    }, WATCHER_IDLE_STOP_MS);
  }

  async listRunningApps(): Promise<RunningAppInfo[]> {
    if (!this.isSupportedPlatform || this.disposed) return [];

    try {
      const stdout = this.isMac
        ? await this.execOsaScript(createMacListVisibleAppsScript(process.pid))
        : await this.execPowerShell(createListVisibleAppsScript(process.pid));
      const parsed = JSON.parse(stdout || '[]');
      if (!Array.isArray(parsed)) return [];

      const snapshots: ForegroundAppSnapshot[] = [];
      const seen = new Set<string>();

      for (const item of parsed) {
        const snapshot = parseSnapshot(item);
        if (!snapshot || isIgnorableSystemSnapshot(snapshot, process.pid)) continue;
        if (seen.has(snapshot.processName)) continue;
        seen.add(snapshot.processName);
        snapshots.push(snapshot);
      }

      const icons = await this.getAppIcons(
        snapshots.map(s => s.executablePath).filter((p): p is string => Boolean(p))
      );

      return snapshots
        .map(s => toRunningAppInfo(s, s.executablePath ? icons[s.executablePath] : undefined))
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'zh-CN'));
    } catch (error) {
      console.error('[foreground] 枚举运行中应用失败:', error);
      return [];
    }
  }

  async pickAppFiles(
    parentWindow: BrowserWindow | null,
    beforeOpenDialog: () => void
  ): Promise<PickAppFilesResult> {
    if (!this.isSupportedPlatform) {
      return { status: 'failed', apps: [], message: '当前系统不支持选择桌面程序' };
    }

    try {
      beforeOpenDialog();
      const options: OpenDialogOptions = this.isMac
        ? {
            title: '选择要屏蔽的应用程序',
            defaultPath: '/Applications',
            properties: ['openFile', 'multiSelections'],
            filters: [{ name: '应用程序 (*.app)', extensions: ['app'] }]
          }
        : {
            title: '选择要屏蔽的软件或快捷方式',
            defaultPath: app.getPath('desktop'),
            properties: ['openFile', 'multiSelections'],
            filters: [
              { name: '应用与快捷方式', extensions: ['exe', 'lnk'] },
              { name: '应用程序 (*.exe)', extensions: ['exe'] },
              { name: '快捷方式 (*.lnk)', extensions: ['lnk'] }
            ]
          };
      const result = parentWindow
        ? await dialog.showOpenDialog(parentWindow, options)
        : await dialog.showOpenDialog(options);

      if (result.canceled || result.filePaths.length === 0) {
        return { status: 'canceled', apps: [] };
      }

      if (this.isMac) {
        return await this.resolveMacPickedFiles(result.filePaths);
      }
      return await resolveWindowsPickedFiles(result.filePaths, {
        execPowerShell: (script, stdinInput) => this.execPowerShell(script, stdinInput),
        getAppIcons: paths => this.getAppIcons(paths)
      });
    } catch (error) {
      console.error('[foreground] 选择程序文件失败:', error);
      return {
        status: 'failed',
        apps: [],
        message: error instanceof Error ? error.message : String(error)
      };
    }
  }

  captureNextForegroundApp(onCaptured: () => void): Promise<CaptureNextAppResult> {
    if (!this.isSupportedPlatform) {
      return Promise.resolve({
        status: 'unsupported',
        message: '切窗口识别目前仅支持 Windows 与 macOS 桌面端'
      });
    }
    if (this.disposed) {
      return Promise.resolve({ status: 'canceled' });
    }

    this.cancelCaptureForegroundApp();
    this.acquireWatcher('capture');

    return new Promise(resolve => {
      const timeoutTimer = setTimeout(() => {
        this.finishCapture({
          status: 'timeout',
          message: '等待切换窗口超时，已自动取消识别'
        });
      }, CAPTURE_TIMEOUT_MS);

      this.activeCapture = {
        resolve,
        onCaptured,
        timeoutTimer,
        stableTimer: null,
        pendingCandidate: null
      };
    });
  }

  cancelCaptureForegroundApp(): void {
    if (!this.activeCapture) return;
    this.finishCapture({ status: 'canceled' });
  }

  async getAppIcons(executablePaths: readonly string[]): Promise<Record<string, string>> {
    if (!this.isSupportedPlatform || executablePaths.length === 0) return {};

    const requiredSuffix = this.isMac ? '.app' : '.exe';
    const uniquePaths = Array.from(
      new Set(
        executablePaths.filter(
          p => typeof p === 'string' && p.trim().toLowerCase().endsWith(requiredSuffix)
        )
      )
    ).slice(0, MAX_ICON_QUERY_PATHS);

    const result: Record<string, string> = {};
    await Promise.all(
      uniquePaths.map(async exePath => {
        const icon = await this.loadIconDataUrl(exePath);
        if (icon) result[exePath] = icon;
      })
    );
    return result;
  }

  dispose(): void {
    this.disposed = true;
    this.cancelCaptureForegroundApp();
    this.watcherOwners.clear();
    this.clearWatcherStopTimer();
    this.clearWatcherRestartTimer();
    this.stopWatcherProcess();
    this.listeners.clear();
  }

  private async resolveMacPickedFiles(filePaths: readonly string[]): Promise<PickAppFilesResult> {
    const validPaths = filePaths.filter(p => p.trim().toLowerCase().endsWith('.app'));
    if (validPaths.length === 0) {
      return { status: 'failed', apps: [], message: '未找到有效的 .app 应用程序' };
    }

    let metaByPath: Record<string, { bundleId?: string; displayName?: string }> = {};
    try {
      const stdout = await this.execOsaScript(createMacInspectAppBundlesScript(validPaths));
      if (stdout) {
        metaByPath = JSON.parse(stdout) as Record<string, { bundleId?: string; displayName?: string }>;
      }
    } catch {
      // 元信息读取失败时兜底使用 .app 文件名
    }

    const icons = await this.getAppIcons(validPaths);
    const seen = new Set<string>();
    const apps: RunningAppInfo[] = [];

    for (const appPath of validPaths) {
      const meta = metaByPath[appPath];
      const fallbackName = path.basename(appPath, '.app').trim();
      const processName = normalizeProcessName(meta?.bundleId || appPath, { platform: 'darwin' });
      if (!processName || seen.has(processName)) continue;
      seen.add(processName);

      const displayName = meta?.displayName?.trim() || fallbackName || formatDefaultDisplayName(processName);
      apps.push({
        processName,
        displayName,
        windowTitle: '',
        executablePath: appPath,
        ...(icons[appPath] ? { iconDataUrl: icons[appPath] } : {})
      });
    }

    return apps.length > 0
      ? { status: 'selected', apps }
      : { status: 'failed', apps: [], message: '未找到有效的 .app 应用程序' };
  }

  private async loadIconDataUrl(exePath: string): Promise<string | undefined> {
    const cacheKey = this.isWindows ? exePath.toLowerCase() : exePath;
    const cached = this.iconCache.get(cacheKey);
    if (cached) return cached;

    try {
      if (!fs.existsSync(exePath)) return undefined;
      const icon = await app.getFileIcon(exePath, { size: 'normal' });
      if (icon.isEmpty()) return undefined;
      const dataUrl = icon.toDataURL();
      this.iconCache.set(cacheKey, dataUrl);
      return dataUrl;
    } catch {
      return undefined;
    }
  }

  private execPowerShell(script: string, stdinInput?: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = execFile(
        'powershell.exe',
        toPowerShellArgs(script),
        { windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
        (error, stdout) => {
          if (error) {
            reject(error);
            return;
          }
          resolve(stdout.trim());
        }
      );
      if (stdinInput !== undefined && child.stdin) {
        child.stdin.write(stdinInput, 'utf8');
        child.stdin.end();
      }
    });
  }

  private execOsaScript(script: string): Promise<string> {
    return new Promise((resolve, reject) => {
      execFile(
        'osascript',
        ['-l', 'JavaScript', '-e', script],
        { maxBuffer: 4 * 1024 * 1024 },
        (error, stdout) => {
          if (error) {
            reject(error);
            return;
          }
          resolve(stdout.trim());
        }
      );
    });
  }

  private ensureWatcherRunning(): void {
    if (this.watcherProcess || this.disposed) return;

    const child = this.isMac
      ? spawn('osascript', ['-l', 'JavaScript', '-e', createMacForegroundWatcherScript()], {
          stdio: ['ignore', 'pipe', 'pipe']
        })
      : spawn('powershell.exe', toPowerShellArgs(createForegroundWatcherScript()), {
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe']
        });
    this.watcherProcess = child;
    this.stdoutBuffer = '';

    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      this.stdoutBuffer += chunk;
      const lines = this.stdoutBuffer.split(/\r?\n/);
      this.stdoutBuffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        this.handleWatcherLine(trimmed);
      }
    });

    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      const text = chunk.trim();
      if (text) console.warn('[foreground] watcher stderr:', text);
    });

    child.once('exit', () => {
      if (this.watcherProcess !== child) return;
      this.watcherProcess = null;
      if (this.disposed || this.watcherOwners.size === 0) return;
      if (this.restartAttempts >= MAX_WATCHER_RESTARTS) return;

      const delay = 500 * 2 ** this.restartAttempts;
      this.restartAttempts += 1;
      this.clearWatcherRestartTimer();
      this.watcherRestartTimer = setTimeout(() => {
        this.watcherRestartTimer = null;
        if (!this.disposed && this.watcherOwners.size > 0) {
          this.ensureWatcherRunning();
        }
      }, delay);
    });
  }

  private handleWatcherLine(line: string): void {
    try {
      const snapshot = parseSnapshot(JSON.parse(line));
      if (!snapshot) return;
      this.restartAttempts = 0;
      this.currentSnapshot = snapshot;
      for (const listener of this.listeners) {
        listener(snapshot);
      }
      this.handleCaptureSnapshot(snapshot);
    } catch {
      // 忽略偶发非 JSON 输出
    }
  }

  private handleCaptureSnapshot(snapshot: ForegroundAppSnapshot): void {
    const capture = this.activeCapture;
    if (!capture) return;

    if (isIgnorableSystemSnapshot(snapshot, process.pid)) {
      if (capture.stableTimer) {
        clearTimeout(capture.stableTimer);
        capture.stableTimer = null;
      }
      capture.pendingCandidate = null;
      return;
    }

    if (capture.pendingCandidate?.processName === snapshot.processName) return;

    if (capture.stableTimer) clearTimeout(capture.stableTimer);
    capture.pendingCandidate = snapshot;
    capture.stableTimer = setTimeout(() => {
      void this.completeCapture(snapshot);
    }, CAPTURE_STABLE_DELAY_MS);
  }

  private async completeCapture(snapshot: ForegroundAppSnapshot): Promise<void> {
    if (!this.activeCapture || this.activeCapture.pendingCandidate?.processName !== snapshot.processName) {
      return;
    }
    const onCaptured = this.activeCapture.onCaptured;
    const icon = snapshot.executablePath
      ? await this.loadIconDataUrl(snapshot.executablePath)
      : undefined;

    if (!this.activeCapture || this.activeCapture.pendingCandidate?.processName !== snapshot.processName) {
      return;
    }
    this.finishCapture({ status: 'captured', app: toRunningAppInfo(snapshot, icon) });
    onCaptured();
  }

  private finishCapture(result: CaptureNextAppResult): void {
    const capture = this.activeCapture;
    if (!capture) return;
    this.activeCapture = null;

    clearTimeout(capture.timeoutTimer);
    if (capture.stableTimer) clearTimeout(capture.stableTimer);
    this.releaseWatcher('capture');
    capture.resolve(result);
  }

  private stopWatcherProcess(): void {
    const child = this.watcherProcess;
    this.watcherProcess = null;
    if (!child) return;

    if (this.isMac) {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      return;
    }

    try {
      child.stdin?.end();
    } catch {
      // ignore
    }
    setTimeout(() => {
      if (!child.killed) {
        try {
          child.kill();
        } catch {
          // ignore
        }
      }
    }, 300);
  }

  private clearWatcherStopTimer(): void {
    if (!this.watcherStopTimer) return;
    clearTimeout(this.watcherStopTimer);
    this.watcherStopTimer = null;
  }

  private clearWatcherRestartTimer(): void {
    if (!this.watcherRestartTimer) return;
    clearTimeout(this.watcherRestartTimer);
    this.watcherRestartTimer = null;
  }
}
