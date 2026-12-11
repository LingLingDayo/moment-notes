import type { DesktopWindowSettings, TriggerRegistrationResult } from '../../domain/desktop/DesktopSettings';
import type {
  CaptureNextAppResult,
  PickAppFilesResult,
  RunningAppInfo
} from '../../domain/desktop/ExcludedApp';
import type { DesktopApi, DetachedDockTransition, SaveBinaryFileOptions, SaveTextFileOptions, SaveTextFileResult } from './DesktopApi';

const getApi = (): DesktopApi | undefined => (typeof window === 'undefined' ? undefined : window.desktop);

const toErrorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * 渲染进程访问 Electron 主进程的唯一入口。
 * Store 和组件只依赖这里，不直接读 window.desktop，非桌面形态下所有方法都安全降级。
 */
export const desktopBridge = {
  isAvailable(): boolean {
    return getApi() !== undefined;
  },

  async applyWindowSettings(settings: DesktopWindowSettings): Promise<TriggerRegistrationResult> {
    const api = getApi();
    if (!api) {
      return { ok: false, backend: 'none', message: '当前不是桌面应用形态' };
    }
    try {
      // 先深拷贝成普通对象：响应式代理无法通过 IPC 的结构化克隆
      const plain = JSON.parse(JSON.stringify(settings)) as DesktopWindowSettings;
      return await api.applyWindowSettings(plain);
    } catch (error) {
      return { ok: false, backend: 'none', message: toErrorMessage(error) };
    }
  },

  setTriggerPaused(paused: boolean): void {
    getApi()?.setTriggerPaused(paused);
  },

  suspendAutoHideUntilFocus(): void {
    getApi()?.suspendAutoHideUntilFocus();
  },

  saveTextFile(options: SaveTextFileOptions): SaveTextFileResult {
    const api = getApi();
    if (!api) return 'failed';
    try {
      return api.saveTextFile(options);
    } catch (error) {
      console.error('保存文件失败:', error);
      return 'failed';
    }
  },

  async saveBinaryFile(options: SaveBinaryFileOptions): Promise<SaveTextFileResult> {
    const api = getApi();
    if (!api) return 'failed';
    try {
      return await api.saveBinaryFile(options);
    } catch (error) {
      console.error('保存二进制文件失败:', error);
      return 'failed';
    }
  },

  async listRunningApps(): Promise<RunningAppInfo[]> {
    const api = getApi();
    if (!api) return [];
    try {
      return await api.listRunningApps();
    } catch (error) {
      console.error('获取运行中应用列表失败:', error);
      return [];
    }
  },

  async pickAppFiles(): Promise<PickAppFilesResult> {
    const api = getApi();
    if (!api) {
      return { status: 'failed', apps: [], message: '当前不是桌面应用形态' };
    }
    try {
      return await api.pickAppFiles();
    } catch (error) {
      return { status: 'failed', apps: [], message: toErrorMessage(error) };
    }
  },

  async captureNextForegroundApp(): Promise<CaptureNextAppResult> {
    const api = getApi();
    if (!api) {
      return { status: 'unsupported', message: '当前不是桌面应用形态' };
    }
    try {
      return await api.captureNextForegroundApp();
    } catch (error) {
      return { status: 'failed', message: toErrorMessage(error) };
    }
  },

  cancelCaptureForegroundApp(): void {
    getApi()?.cancelCaptureForegroundApp();
  },

  async getAppIcons(executablePaths: readonly string[]): Promise<Record<string, string>> {
    const api = getApi();
    if (!api || executablePaths.length === 0) return {};
    try {
      return await api.getAppIcons([...executablePaths]);
    } catch {
      return {};
    }
  },

  async pasteTextAtCursor(text: string): Promise<boolean> {
    const api = getApi();
    if (!api) return false;
    try {
      return await api.pasteTextAtCursor(text);
    } catch (error) {
      console.error('粘贴到光标处失败:', error);
      return false;
    }
  },

  minimizeDetachedWindow(): void {
    getApi()?.minimizeDetachedWindow();
  },

  setDetachedWindowAlwaysOnTop(alwaysOnTop: boolean): void {
    getApi()?.setDetachedWindowAlwaysOnTop(alwaysOnTop);
  },

  setDetachedWindowMaximized(maximized: boolean): void {
    getApi()?.setDetachedWindowMaximized(maximized);
  },

  onDetachedDockTransition(listener: (transition: DetachedDockTransition) => void): () => void {
    return getApi()?.onDetachedDockTransition(listener) ?? (() => undefined);
  },

  finishDetachedDockTransition(id: number): void {
    getApi()?.finishDetachedDockTransition(id);
  }
};
