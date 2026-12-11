import type { BrowserWindow } from 'electron';
import { createRequire } from 'node:module';
import { MacPasteInjector } from './macPasteInjector';
import { WindowsPasteInjector } from './winPasteInjector';

const require = createRequire(import.meta.url);

/** 避免渲染进程传入超大字符串拖住剪贴板与按键注入 */
const MAX_PASTE_TEXT_LENGTH = 2_000_000;

export interface PasteInjector {
  warmup(): void;
  pasteToPreviousApp(): Promise<boolean>;
  dispose(): void;
}

export interface CursorPasteClipboard {
  writeText(text: string): void;
}

export interface CursorPasteServiceOptions {
  platform?: typeof process.platform;
  clipboard?: CursorPasteClipboard;
  injector?: PasteInjector;
  onBeforeInject?: () => void;
  isMainWindow?: (win: BrowserWindow) => boolean;
  hideMainWindow?: () => void;
}

const createNoopInjector = (): PasteInjector => ({
  warmup() {},
  pasteToPreviousApp: async () => false,
  dispose() {}
});

/**
 * 把便签文本写入系统剪贴板，并粘贴到双击发生前正在使用的外部应用光标处。
 * 成功后隐藏发起这次操作的窗口，避免它继续挡住目标应用。
 */
export class CursorPasteService {
  private readonly platform: typeof process.platform;
  private readonly clipboard: CursorPasteClipboard;
  private readonly injector: PasteInjector;
  private readonly onBeforeInject?: () => void;
  private readonly isMainWindow: (win: BrowserWindow) => boolean;
  private readonly hideMainWindow: () => void;
  private readonly supportsInject: boolean;

  constructor(options: CursorPasteServiceOptions = {}) {
    this.platform = options.platform ?? process.platform;
    this.clipboard = options.clipboard ?? loadElectronClipboard();
    this.supportsInject = this.platform === 'win32' || this.platform === 'darwin';
    this.injector = options.injector ?? this.createDefaultInjector();
    this.onBeforeInject = options.onBeforeInject;
    this.isMainWindow = options.isMainWindow ?? (() => false);
    this.hideMainWindow = options.hideMainWindow ?? (() => undefined);
  }

  warmup(): void {
    this.injector.warmup();
  }

  /**
   * @returns 是否已经模拟粘贴。false 表示文本已尽量写入剪贴板，但没有送到外部光标。
   */
  async paste(text: string, source: BrowserWindow | null): Promise<boolean> {
    if (!this.isPasteableText(text)) return false;

    try {
      this.clipboard.writeText(text);
    } catch (error) {
      console.error('[cursorPaste] 写入剪贴板失败:', error);
      return false;
    }

    if (!this.supportsInject) return false;

    // 先卸掉全局快捷键，避免注入的 Ctrl/Command+V 被自己的唤起热键吃掉
    this.onBeforeInject?.();
    let pasted = false;
    try {
      pasted = await this.injector.pasteToPreviousApp();
    } catch (error) {
      console.error('[cursorPaste] 粘贴到光标处失败:', error);
      return false;
    }

    if (pasted) this.hideSource(source);
    return pasted;
  }

  dispose(): void {
    this.injector.dispose();
  }

  private isPasteableText(text: string): boolean {
    return typeof text === 'string' && text.length > 0 && text.length <= MAX_PASTE_TEXT_LENGTH;
  }

  private hideSource(source: BrowserWindow | null): void {
    if (!source || source.isDestroyed()) return;
    if (this.isMainWindow(source)) {
      this.hideMainWindow();
      return;
    }
    source.setAlwaysOnTop(false);
    source.hide();
  }

  private createDefaultInjector(): PasteInjector {
    if (this.platform === 'win32') return new WindowsPasteInjector({ platform: this.platform });
    if (this.platform === 'darwin') return new MacPasteInjector();
    return createNoopInjector();
  }
}

const loadElectronClipboard = (): CursorPasteClipboard => {
  const electron = require('electron') as { clipboard?: CursorPasteClipboard };
  if (!electron.clipboard) {
    return {
      writeText() {
        throw new Error('clipboard unavailable');
      }
    };
  }
  return electron.clipboard;
};
