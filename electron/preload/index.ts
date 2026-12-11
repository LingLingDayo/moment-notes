import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { DesktopApi, DetachedDockTransition } from '../../src/infrastructure/desktop/DesktopApi';
import { DESKTOP_CHANNELS } from '../shared/channels';

const electronProcess = process as typeof process & { getSystemVersion?: () => string };

/**
 * 沙箱 preload：只暴露界面真正需要的最小接口，
 * 文件读写、全局监听等能力全部留在主进程。
 */
const api: DesktopApi = {
  platform: 'electron',
  osPlatform: process.platform,
  osRelease: typeof electronProcess.getSystemVersion === 'function' ? electronProcess.getSystemVersion() : undefined,
  applyWindowSettings: settings => ipcRenderer.invoke(DESKTOP_CHANNELS.applySettings, settings),
  setTriggerPaused: paused => ipcRenderer.send(DESKTOP_CHANNELS.setTriggerPaused, paused),
  suspendAutoHideUntilFocus: () => ipcRenderer.send(DESKTOP_CHANNELS.suspendAutoHide),
  saveTextFile: options => ipcRenderer.sendSync(DESKTOP_CHANNELS.saveTextFile, options),
  saveBinaryFile: options => ipcRenderer.invoke(DESKTOP_CHANNELS.saveBinaryFile, options),
  listRunningApps: () => ipcRenderer.invoke(DESKTOP_CHANNELS.listRunningApps),
  pickAppFiles: () => ipcRenderer.invoke(DESKTOP_CHANNELS.pickAppFiles),
  captureNextForegroundApp: () => ipcRenderer.invoke(DESKTOP_CHANNELS.captureNextForegroundApp),
  cancelCaptureForegroundApp: () => ipcRenderer.send(DESKTOP_CHANNELS.cancelCaptureForegroundApp),
  getAppIcons: executablePaths => ipcRenderer.invoke(DESKTOP_CHANNELS.getAppIcons, executablePaths),
  pasteTextAtCursor: text => ipcRenderer.invoke(DESKTOP_CHANNELS.pasteTextAtCursor, text),
  minimizeDetachedWindow: () => ipcRenderer.send(DESKTOP_CHANNELS.minimizeDetachedWindow),
  setDetachedWindowAlwaysOnTop: alwaysOnTop =>
    ipcRenderer.send(DESKTOP_CHANNELS.setDetachedWindowAlwaysOnTop, alwaysOnTop),
  setDetachedWindowMaximized: maximized =>
    ipcRenderer.send(DESKTOP_CHANNELS.setDetachedWindowMaximized, maximized),
  onDetachedDockTransition: listener => {
    const handler = (_event: IpcRendererEvent, transition: DetachedDockTransition) => listener(transition);
    ipcRenderer.on(DESKTOP_CHANNELS.detachedDockTransition, handler);
    return () => { ipcRenderer.removeListener(DESKTOP_CHANNELS.detachedDockTransition, handler); };
  },
  finishDetachedDockTransition: id => ipcRenderer.send(DESKTOP_CHANNELS.finishDetachedDockTransition, id)
};

contextBridge.exposeInMainWorld('desktop', api);
