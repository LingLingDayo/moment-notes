import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { createMacAccessibilityTrustedScript, createMacPasteKeystrokeScript } from './macPasteScript';

const require = createRequire(import.meta.url);

const FOCUS_SETTLE_MS = 100;

export interface MacPasteDeps {
  /** 不弹授权框，检查能否向其他应用发送按键 */
  isTrusted(): Promise<boolean>;
  /** 隐藏整个应用，让 macOS 把前台还给上一个应用 */
  hideApp(): void;
  showApp(): void;
  keystrokePaste(): Promise<boolean>;
  delay(ms: number): Promise<void>;
}

const execOsaScript = (script: string): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile('osascript', ['-l', 'JavaScript', '-e', script], { maxBuffer: 1024 * 1024 }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(stdout.trim());
    });
  });

const loadElectronApp = (): { hide?: () => void; show?: () => void } => {
  const electron = require('electron') as { app?: { hide?: () => void; show?: () => void } };
  return electron.app ?? {};
};

const createDefaultMacPasteDeps = (): MacPasteDeps => ({
  isTrusted: async () => (await execOsaScript(createMacAccessibilityTrustedScript())) === '1',
  hideApp: () => {
    loadElectronApp().hide?.();
  },
  showApp: () => {
    loadElectronApp().show?.();
  },
  keystrokePaste: async () => (await execOsaScript(createMacPasteKeystrokeScript())) === '1',
  delay: ms => new Promise(resolve => setTimeout(resolve, ms))
});

/**
 * macOS 粘贴注入器。
 * 先隐藏本应用让系统回到上一个前台应用，再发送 Command+V。
 * 缺少辅助功能权限时不隐藏窗口，调用方会退回为仅复制。
 */
export class MacPasteInjector {
  private disposed = false;

  constructor(private readonly deps: MacPasteDeps = createDefaultMacPasteDeps()) {}

  warmup(): void {
    // macOS 不需要常驻进程，权限和按键都在粘贴时按需执行
  }

  async pasteToPreviousApp(): Promise<boolean> {
    if (this.disposed) return false;

    let trusted = false;
    try {
      trusted = await this.deps.isTrusted();
    } catch (error) {
      console.warn('[cursorPaste] 检查 macOS 辅助功能权限失败:', error);
      return false;
    }
    if (!trusted) {
      console.warn('[cursorPaste] 缺少辅助功能权限，无法把便签粘贴到光标处');
      return false;
    }

    this.deps.hideApp();
    try {
      await this.deps.delay(FOCUS_SETTLE_MS);
      const pasted = await this.deps.keystrokePaste();
      if (!pasted) this.deps.showApp();
      return pasted;
    } catch (error) {
      console.warn('[cursorPaste] macOS 模拟粘贴失败:', error);
      this.deps.showApp();
      return false;
    }
  }

  dispose(): void {
    this.disposed = true;
  }
}
