import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { clearInterval, clearTimeout, setInterval, setTimeout } from 'node:timers';
import { ipcRenderer } from 'electron';
import {
  DETACHED_NOTE_DOCK_TRANSITION_CHANNEL,
  DETACHED_NOTE_DOCK_TRANSITION_FINISHED_CHANNEL,
  parseDetachedDockTransition,
  parseDetachedDockTransitionFinished
} from '../../src/infrastructure/windows/detachedNoteDockingProtocol';

// uTools Preload Service Entry
const DETACHED_NOTE_CHANGED_CHANNEL = 'moment-notes:detached-note-changed';
const DETACHED_NOTE_REFRESH_CHANNEL = 'moment-notes:detached-note-refresh';
const DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL = 'moment-notes:detached-note-always-on-top';
const DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL = 'moment-notes:detached-note-toggle-maximize';
const DETACHED_NOTE_MAXIMIZE_CHANGED_CHANNEL = 'moment-notes:detached-note-maximize-changed';
const DETACHED_NOTE_WINDOW_SHOWN_CHANNEL = 'moment-notes:detached-note-window-shown';
const DETACHED_NOTE_READY_CHANNEL = 'moment-notes:detached-note-ready';
const DETACHED_NOTE_MINIMIZE_CHANNEL = 'moment-notes:detached-note-minimize';

function subscribeIpc(channel: string, callback: (payload: any) => void): () => void {
  const listener = (_event: any, payload: any) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.off(channel, listener);
}

function formatDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}.${pad(date.getMinutes())}.${pad(date.getSeconds())}`;
}


const electronProcess = process as NodeJS.Process & { getSystemVersion?: () => string };

const runtime = {
  platform: process.platform,
  osRelease:
    typeof electronProcess.getSystemVersion === 'function'
      ? electronProcess.getSystemVersion()
      : os.release()
};

// 通过 window 对象向渲染进程注入 nodejs 能力
window.services = {
  runtime,
  // 读文件
  readFile(file: string): string {
    return fs.readFileSync(file, { encoding: 'utf-8' });
  },
  // 文本写入到下载目录或指定路径
  writeTextFile(text: string, filePath?: string): string {
    const timeStr = formatDateTime(new Date());
    const targetPath = filePath || path.join(window.utools.getPath('downloads'), timeStr + '.txt');
    fs.writeFileSync(targetPath, text, { encoding: 'utf-8' });
    return targetPath;
  },
  // 图片写入到指定路径或下载目录
  writeImageFile(base64Url: string, filePath?: string): string | undefined {
    const matchs = /^(?:data:image\/([a-z0-9.+-]{1,30});base64,)/i.exec(base64Url);
    if (!matchs) return;
    const rawSubtype = matchs[1].toLowerCase();
    const ext = rawSubtype === 'svg+xml' ? 'svg' : rawSubtype === 'jpeg' ? 'jpg' : rawSubtype;
    const timeStr = formatDateTime(new Date());
    const targetPath = filePath || path.join(window.utools.getPath('downloads'), `${timeStr}.${ext}`);
    fs.writeFileSync(targetPath, base64Url.substring(matchs[0].length), { encoding: 'base64' });
    return targetPath;
  },
  detachedNote: {
    notifyParentChanged(noteId: string): void {
      window.utools.sendToParent(DETACHED_NOTE_CHANGED_CHANNEL, noteId);
    },
    requestAlwaysOnTop(noteId: string, alwaysOnTop: boolean): void {
      window.utools.sendToParent(DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL, { noteId, alwaysOnTop });
    },
    requestToggleMaximize(
      noteId: string,
      currentBounds?: { x: number; y: number; width: number; height: number }
    ): void {
      window.utools.sendToParent(DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL, { noteId, currentBounds });
    },
    onChildChanged(callback: (noteId: string) => void): () => void {
      return subscribeIpc(DETACHED_NOTE_CHANGED_CHANNEL, callback);
    },
    onAlwaysOnTopRequested(callback: (payload: { noteId: string; alwaysOnTop: boolean }) => void): () => void {
      return subscribeIpc(DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL, callback);
    },
    onToggleMaximizeRequested(
      callback: (payload: {
        noteId: string;
        currentBounds?: { x: number; y: number; width: number; height: number };
      }) => void
    ): () => void {
      return subscribeIpc(DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL, callback);
    },
    onRefreshRequested(callback: () => void): () => void {
      return subscribeIpc(DETACHED_NOTE_REFRESH_CHANNEL, callback);
    },
    onMaximizeChanged(callback: (isMaximized: boolean) => void): () => void {
      return subscribeIpc(DETACHED_NOTE_MAXIMIZE_CHANGED_CHANNEL, callback);
    },
    // 主进程已剥掉 DWM 系统边框后才会触发，此时才能播放大渐入
    onWindowShown(callback: () => void): () => void {
      return subscribeIpc(DETACHED_NOTE_WINDOW_SHOWN_CHANNEL, callback);
    },
    // 子窗口 DOM 与 Vue 挂载完毕后通知父窗口
    notifyReady(noteId: string): void {
      window.utools.sendToParent(DETACHED_NOTE_READY_CHANNEL, noteId);
    },
    onReady(callback: (noteId: string) => void): () => void {
      return subscribeIpc(DETACHED_NOTE_READY_CHANNEL, callback);
    },
    requestMinimize(noteId: string): void {
      window.utools.sendToParent(DETACHED_NOTE_MINIMIZE_CHANNEL, noteId);
    },
    onMinimizeRequested(callback: (noteId: string) => void): () => void {
      return subscribeIpc(DETACHED_NOTE_MINIMIZE_CHANNEL, callback);
    },
    onDockTransition(callback) {
      return subscribeIpc(DETACHED_NOTE_DOCK_TRANSITION_CHANNEL, raw => {
        const transition = parseDetachedDockTransition(raw);
        if (transition) callback(transition);
      });
    },
    finishDockTransition(noteId, id) {
      window.utools.sendToParent(DETACHED_NOTE_DOCK_TRANSITION_FINISHED_CHANNEL, { noteId, id });
    },
    onDockTransitionFinished(callback) {
      return subscribeIpc(DETACHED_NOTE_DOCK_TRANSITION_FINISHED_CHANNEL, raw => {
        const result = parseDetachedDockTransitionFinished(raw);
        if (result) callback(result);
      });
    },
    scheduleDockCallback(callback, delay, repeat) {
      // uTools 主界面隐藏时，页面定时器可能被 Chromium 限频。
      const timer = repeat ? setInterval(callback, delay) : setTimeout(callback, delay);
      timer.unref();
      return () => { if (repeat) clearInterval(timer); else clearTimeout(timer); };
    }
  }
};
