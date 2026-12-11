import fs from 'node:fs';
import path from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type SaveDialogOptions,
  type SaveDialogSyncOptions,
  type WebContents
} from 'electron';
import type { TriggerRegistrationResult } from '../../src/domain/desktop/DesktopSettings';
import { parseExcludedApps } from '../../src/domain/desktop/ExcludedApp';
import { parseGlobalTrigger, validateGlobalTrigger } from '../../src/domain/desktop/triggerValidation';
import type {
  SaveBinaryFileOptions,
  SaveTextFileOptions,
  SaveTextFileResult
} from '../../src/infrastructure/desktop/DesktopApi';
import { DESKTOP_CHANNELS } from '../shared/channels';
import type { DetachedWindowDocking } from './detachedWindowDocking';
import type { ForegroundAppService } from './foreground/ForegroundAppService';
import type { TriggerExclusionController } from './foreground/TriggerExclusionController';
import type { CursorPasteService } from './cursorPaste/CursorPasteService';
import type { MainWindowController } from './mainWindow';
import type { TriggerService } from './trigger/TriggerService';

export interface IpcDependencies {
  mainWindow: MainWindowController;
  triggers: TriggerService;
  foregroundApps: ForegroundAppService;
  exclusionController: TriggerExclusionController;
  detachedDocking: DetachedWindowDocking;
  cursorPaste: CursorPasteService;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const parseSaveOptions = (value: unknown): SaveTextFileOptions | undefined => {
  if (!isRecord(value)) return undefined;
  const { content, filename, filterName, extensions } = value;
  if (typeof content !== 'string' || typeof filename !== 'string' || typeof filterName !== 'string') {
    return undefined;
  }
  if (!Array.isArray(extensions) || !extensions.every(item => typeof item === 'string')) {
    return undefined;
  }
  return { content, filename, filterName, extensions };
};

const parseSaveBinaryOptions = (value: unknown): SaveBinaryFileOptions | undefined => {
  if (!isRecord(value)) return undefined;
  const { data, filename, filterName, extensions } = value;
  if (!(data instanceof Uint8Array) || data.byteLength === 0) return undefined;
  if (typeof filename !== 'string' || filename.trim().length === 0 || typeof filterName !== 'string') {
    return undefined;
  }
  if (!Array.isArray(extensions) || !extensions.every(item => typeof item === 'string')) {
    return undefined;
  }
  return { data, filename, filterName, extensions };
};

export const registerIpc = ({
  mainWindow,
  triggers,
  foregroundApps,
  exclusionController,
  detachedDocking,
  cursorPaste
}: IpcDependencies): (() => void) => {
  /** 窗口行为只接受主窗口的指令，独立便签窗口不参与 */
  const isFromMainWindow = (sender: WebContents): boolean =>
    mainWindow.getWindow()?.webContents === sender;

  /** 获取发送方所属的独立便签窗口，主窗口与已销毁窗口一律忽略 */
  const getDetachedWindow = (sender: WebContents): BrowserWindow | null => {
    if (isFromMainWindow(sender)) return null;
    const win = BrowserWindow.fromWebContents(sender);
    if (!win || win.isDestroyed() || !detachedDocking.has(win)) return null;
    return win;
  };

  const isFromWindowFrame = (event: IpcMainEvent | IpcMainInvokeEvent): boolean =>
    event.senderFrame !== null && event.senderFrame === event.sender.mainFrame;

  const detachedListeners: Array<[string, (event: IpcMainEvent, raw: unknown) => void]> = [];
  const listenDetached = (channel: string, handler: (event: IpcMainEvent, raw: unknown) => void) => {
    detachedListeners.push([channel, handler]);
    ipcMain.on(channel, handler);
  };

  ipcMain.handle(DESKTOP_CHANNELS.applySettings, async (event, raw: unknown): Promise<TriggerRegistrationResult> => {
    if (!isFromMainWindow(event.sender)) {
      return { ok: false, backend: 'none', message: '只有主窗口可以修改窗口设置' };
    }
    const settings = isRecord(raw) ? raw : {};
    mainWindow.setHideOnBlur(settings.hideOnBlur === true);
    detachedDocking.setEnabled(settings.detachedEdgeDocking !== false);

    // 渲染进程传来的数据一律重新解析和校验，不信任界面侧的结果
    const trigger = parseGlobalTrigger(settings.globalTrigger);
    if (!trigger) return { ok: false, backend: 'none', message: '快捷键配置无效' };
    const problem = validateGlobalTrigger(trigger);
    if (problem) return { ok: false, backend: 'none', message: problem };

    const excludedApps = parseExcludedApps(settings.excludedApps, { platform: process.platform }) ?? [];
    exclusionController.update({ triggerEnabled: trigger.enabled, excludedApps });

    return triggers.apply(trigger);
  });

  ipcMain.handle(DESKTOP_CHANNELS.listRunningApps, async event => {
    if (!isFromMainWindow(event.sender)) return [];
    return foregroundApps.listRunningApps();
  });

  ipcMain.handle(DESKTOP_CHANNELS.pickAppFiles, async event => {
    if (!isFromMainWindow(event.sender)) {
      return { status: 'failed', apps: [], message: '只有主窗口可以执行此操作' };
    }
    return foregroundApps.pickAppFiles(mainWindow.getWindow(), () => {
      mainWindow.suspendAutoHideUntilFocus();
    });
  });

  ipcMain.handle(DESKTOP_CHANNELS.captureNextForegroundApp, async event => {
    if (!isFromMainWindow(event.sender)) {
      return { status: 'failed', message: '只有主窗口可以执行此操作' };
    }
    return foregroundApps.captureNextForegroundApp(() => mainWindow.show());
  });

  ipcMain.on(DESKTOP_CHANNELS.cancelCaptureForegroundApp, event => {
    if (isFromMainWindow(event.sender)) foregroundApps.cancelCaptureForegroundApp();
  });

  ipcMain.handle(DESKTOP_CHANNELS.getAppIcons, async (event, rawPaths: unknown) => {
    if (!isFromMainWindow(event.sender) || !Array.isArray(rawPaths)) return {};
    const paths = rawPaths.filter((item): item is string => typeof item === 'string');
    return foregroundApps.getAppIcons(paths);
  });

  ipcMain.handle(DESKTOP_CHANNELS.pasteTextAtCursor, async (event, raw: unknown) => {
    if (typeof raw !== 'string' || !isFromWindowFrame(event)) return false;
    const source = isFromMainWindow(event.sender)
      ? mainWindow.getWindow()
      : getDetachedWindow(event.sender);
    if (!source) return false;
    return cursorPaste.paste(raw, source);
  });

  ipcMain.on(DESKTOP_CHANNELS.setTriggerPaused, (event, paused: unknown) => {
    if (isFromMainWindow(event.sender)) triggers.setPaused(paused === true);
  });

  ipcMain.on(DESKTOP_CHANNELS.suspendAutoHide, event => {
    if (isFromMainWindow(event.sender)) mainWindow.suspendAutoHideUntilFocus();
  });

  listenDetached(DESKTOP_CHANNELS.minimizeDetachedWindow, event => {
    if (!isFromWindowFrame(event)) return;
    const win = getDetachedWindow(event.sender);
    if (!win) return;
    if (typeof win.setMinimizable === 'function') {
      win.setMinimizable(true);
    }
    win.minimize();
  });

  listenDetached(DESKTOP_CHANNELS.setDetachedWindowAlwaysOnTop, (event, alwaysOnTop) => {
    if (!isFromWindowFrame(event) || typeof alwaysOnTop !== 'boolean') return;
    const win = getDetachedWindow(event.sender);
    if (win) detachedDocking.setPinned(win, alwaysOnTop);
  });

  listenDetached(DESKTOP_CHANNELS.setDetachedWindowMaximized, (event, maximized) => {
    if (!isFromWindowFrame(event) || typeof maximized !== 'boolean') return;
    const win = getDetachedWindow(event.sender);
    if (win) detachedDocking.setMaximized(win, maximized);
  });

  listenDetached(DESKTOP_CHANNELS.finishDetachedDockTransition, (event, id) => {
    if (!isFromWindowFrame(event) || typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return;
    const win = getDetachedWindow(event.sender);
    if (win) detachedDocking.finishTransition(win, id);
  });

  const saveTextFile = (event: IpcMainEvent, raw: unknown): SaveTextFileResult => {
    try {
      const options = parseSaveOptions(raw);
      if (!options) return 'failed';

      const dialogOptions: SaveDialogSyncOptions = {
        title: '选择保存路径',
        // 只取文件名，防止传入的名称里带目录
        defaultPath: path.join(app.getPath('downloads'), path.basename(options.filename)),
        buttonLabel: '保存',
        filters: [
          { name: options.filterName, extensions: options.extensions },
          { name: 'All Files', extensions: ['*'] }
        ]
      };

      // 保存对话框会抢走焦点，期间不能把主窗口隐藏
      mainWindow.suspendAutoHideUntilFocus();
      const parent = BrowserWindow.fromWebContents(event.sender);
      const filePath = parent
        ? dialog.showSaveDialogSync(parent, dialogOptions)
        : dialog.showSaveDialogSync(dialogOptions);
      if (!filePath) return 'canceled';

      fs.writeFileSync(filePath, options.content, 'utf-8');
      return 'success';
    } catch (error) {
      console.error('[ipc] 保存文件失败:', error);
      return 'failed';
    }
  };

  ipcMain.on(DESKTOP_CHANNELS.saveTextFile, (event, raw: unknown) => {
    event.returnValue = saveTextFile(event, raw);
  });

  ipcMain.handle(DESKTOP_CHANNELS.saveBinaryFile, async (event, raw: unknown): Promise<SaveTextFileResult> => {
    try {
      const options = parseSaveBinaryOptions(raw);
      if (!options) return 'failed';

      const dialogOptions: SaveDialogOptions = {
        title: '保存图片',
        // 只取文件名，防止传入的名称里带目录
        defaultPath: path.join(app.getPath('downloads'), path.basename(options.filename)),
        buttonLabel: '保存',
        filters: [
          { name: options.filterName, extensions: options.extensions },
          { name: 'All Files', extensions: ['*'] }
        ]
      };

      // 保存对话框会抢走焦点，期间不能把主窗口隐藏
      mainWindow.suspendAutoHideUntilFocus();
      const parent = BrowserWindow.fromWebContents(event.sender);
      const { canceled, filePath } = parent
        ? await dialog.showSaveDialog(parent, dialogOptions)
        : await dialog.showSaveDialog(dialogOptions);
      if (canceled || !filePath) return 'canceled';

      await fs.promises.writeFile(filePath, options.data);
      return 'success';
    } catch (error) {
      console.error('[ipc] 保存二进制文件失败:', error);
      return 'failed';
    }
  });

  return () => {
    for (const [channel, handler] of detachedListeners.splice(0)) ipcMain.off(channel, handler);
  };
};
