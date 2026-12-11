import type { DesktopWindowSettings, TriggerRegistrationResult } from '../../domain/desktop/DesktopSettings';
import type { DockEdge } from '../../domain/window/edgeDocking';
import type {
  CaptureNextAppResult,
  PickAppFilesResult,
  RunningAppInfo
} from '../../domain/desktop/ExcludedApp';

export interface SaveTextFileOptions {
  content: string;
  /** 默认文件名（不含目录） */
  filename: string;
  /** 保存对话框里文件类型过滤器的名称 */
  filterName: string;
  /** 不带点的扩展名，例如 ['json'] */
  extensions: string[];
}

export interface SaveBinaryFileOptions {
  data: Uint8Array;
  /** 默认文件名（不含目录） */
  filename: string;
  /** 保存对话框里文件类型过滤器的名称 */
  filterName: string;
  /** 不带点的扩展名，例如 ['png'] */
  extensions: string[];
}

export type SaveTextFileResult = 'success' | 'canceled' | 'failed';

export interface DetachedDockTransition {
  id: number;
  edge: DockEdge | null;
  hidden: boolean;
}

/**
 * Electron preload 通过 contextBridge 暴露给渲染进程的接口（window.desktop）。
 * preload 的实现和渲染进程的调用方都以这份类型为准。
 */
export interface DesktopApi {
  readonly platform: 'electron';
  /** 宿主操作系统平台标识（process.platform） */
  readonly osPlatform?: string;
  /** 宿主操作系统内核版本号（process.getSystemVersion()） */
  readonly osRelease?: string;
  /** 把窗口行为设置推给主进程，返回全局触发器的实际注册结果 */
  applyWindowSettings(settings: DesktopWindowSettings): Promise<TriggerRegistrationResult>;
  /** 录制快捷键期间暂停全局触发器，避免录制时把窗口切走 */
  setTriggerPaused(paused: boolean): void;
  /** 即将打开系统文件选择框时调用：在窗口重新获得焦点之前不做失焦隐藏 */
  suspendAutoHideUntilFocus(): void;
  /** 弹出保存对话框并写入文本文件（对话框与写盘都在主进程完成） */
  saveTextFile(options: SaveTextFileOptions): SaveTextFileResult;
  /** 弹出保存对话框并写入二进制文件（对话框与写盘都在主进程完成） */
  saveBinaryFile(options: SaveBinaryFileOptions): Promise<SaveTextFileResult>;
  /** 获取当前正在运行且有可见窗口的应用列表 */
  listRunningApps(): Promise<RunningAppInfo[]>;
  /** 弹出文件选择框挑选可执行程序（.exe）或快捷方式（.lnk） */
  pickAppFiles(): Promise<PickAppFilesResult>;
  /** 监听下一次切换到其他应用窗口，用于不了解进程名的用户直接切窗口识别 */
  captureNextForegroundApp(): Promise<CaptureNextAppResult>;
  /** 取消正在进行的切窗口识别 */
  cancelCaptureForegroundApp(): void;
  /** 按可执行文件路径批量读取应用图标（Data URL） */
  getAppIcons(executablePaths: string[]): Promise<Record<string, string>>;
  /**
   * 把文本写入系统剪贴板，并粘贴到双击前正在使用的外部应用光标处。
   * 返回 true 表示已经模拟粘贴并隐藏了发起窗口；false 表示只保证尝试过写入剪贴板。
   */
  pasteTextAtCursor(text: string): Promise<boolean>;
  /** 将当前独立便签窗口最小化到任务栏/程序坞 */
  minimizeDetachedWindow(): void;
  /** 设置当前独立便签窗口是否始终置顶 */
  setDetachedWindowAlwaysOnTop(alwaysOnTop: boolean): void;
  setDetachedWindowMaximized(maximized: boolean): void;
  onDetachedDockTransition(listener: (transition: DetachedDockTransition) => void): () => void;
  finishDetachedDockTransition(id: number): void;
}
