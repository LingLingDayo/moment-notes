import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import channels from '../../../utools/preload/channels.json';

const script = new URL('../../../utools/preload/detachedNote.js', import.meta.url);
const preloadRequire = createRequire(script);
const noteId = 'note-1';
const bounds = { x: -1200, y: 0, width: 520, height: 640 };

function setup(search = '?view=detached-note&noteId=note-1') {
  const ipcRenderer = new EventEmitter();
  const sendToParent = vi.fn();
  const preload = { exports: {} as Window['services']['detachedNote'] };
  const location = { search };
  runInNewContext(readFileSync(script, 'utf8'), {
    module: preload,
    require: (id: string) => id === 'electron' ? { ipcRenderer } : preloadRequire(id),
    URLSearchParams,
    window: { location, utools: { sendToParent } }
  });
  return { service: preload.exports, ipcRenderer, sendToParent, location };
}

describe('uTools 独立便签 IPC', () => {
  it('只允许初始路由对应的子窗口发送有效请求，拒绝异常参数和其他便签 ID', () => {
    const { service, sendToParent, location } = setup();
    location.search = '?view=detached-note&noteId=other';
    service.notifyReady?.('other');
    service.requestMinimize?.('other');
    service.notifyParentChanged(' ');
    service.requestAlwaysOnTop(noteId, 'true' as unknown as boolean);
    service.requestToggleMaximize(noteId, { ...bounds, x: Infinity });
    service.finishDockTransition(noteId, -1);
    expect(sendToParent).not.toHaveBeenCalled();

    service.notifyReady?.(noteId);
    service.requestMinimize?.(noteId);
    service.notifyParentChanged(noteId);
    service.requestAlwaysOnTop(noteId, false);
    service.requestToggleMaximize(noteId, { ...bounds, extra: 1 } as typeof bounds);
    service.finishDockTransition(noteId, 3);
    expect(sendToParent.mock.calls).toEqual([
      [channels.DETACHED_NOTE_READY_CHANNEL, noteId],
      [channels.DETACHED_NOTE_MINIMIZE_CHANNEL, noteId],
      [channels.DETACHED_NOTE_CHANGED_CHANNEL, noteId],
      [channels.DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL, { noteId, alwaysOnTop: false }],
      [channels.DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL, { noteId, currentBounds: bounds }],
      [channels.DETACHED_NOTE_DOCK_TRANSITION_FINISHED_CHANNEL, { noteId, id: 3 }]
    ]);
    const mainWindow = setup('?noteId=note-1');
    mainWindow.service.requestMinimize?.(noteId);
    expect(mainWindow.sendToParent).not.toHaveBeenCalled();
  });

  it('父窗口收到直接发送的消息时重新校验，只转发有效字段并支持解除订阅', () => {
    const { service, ipcRenderer } = setup('');
    const minimize = vi.fn();
    const pin = vi.fn();
    const maximize = vi.fn();
    const unsubscribe = service.onMinimizeRequested?.(minimize);
    service.onAlwaysOnTopRequested(pin);
    service.onToggleMaximizeRequested(maximize);

    const send = (channel: string, payload: unknown) => ipcRenderer.emit(channel, {}, payload);
    for (const invalid of ['', ' ', null, {}, 123, ' note ']) {
      send(channels.DETACHED_NOTE_MINIMIZE_CHANNEL, invalid);
      send(channels.DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL, { noteId: invalid, alwaysOnTop: true });
    }
    send(channels.DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL, { noteId, alwaysOnTop: 'false' });
    for (const currentBounds of [null, {}, { ...bounds, width: 0 }, { ...bounds, y: NaN }, { ...bounds, height: -2 }]) {
      send(channels.DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL, { noteId, currentBounds });
    }
    expect(minimize).not.toHaveBeenCalled();
    expect(pin).not.toHaveBeenCalled();
    expect(maximize).not.toHaveBeenCalled();

    send(channels.DETACHED_NOTE_MINIMIZE_CHANNEL, noteId);
    unsubscribe?.();
    send(channels.DETACHED_NOTE_MINIMIZE_CHANNEL, noteId);
    send(channels.DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL, { noteId, alwaysOnTop: true, extra: 1 });
    send(channels.DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL, { noteId, currentBounds: bounds });
    send(channels.DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL, { noteId });
    expect(minimize.mock.calls).toEqual([[noteId]]);
    expect(pin.mock.calls).toEqual([[{ noteId, alwaysOnTop: true }]]);
    expect(maximize.mock.calls).toEqual([[{ noteId, currentBounds: bounds }], [{ noteId }]]);
  });

  it('子窗口忽略无效状态和携带额外参数的无参通知', () => {
    const { service, ipcRenderer } = setup();
    const maximized = vi.fn();
    const shown = vi.fn();
    service.onMaximizeChanged(maximized);
    service.onWindowShown(shown);
    ipcRenderer.emit(channels.DETACHED_NOTE_MAXIMIZE_CHANGED_CHANNEL, {}, 1);
    ipcRenderer.emit(channels.DETACHED_NOTE_MAXIMIZE_CHANGED_CHANNEL, {}, false);
    ipcRenderer.emit(channels.DETACHED_NOTE_WINDOW_SHOWN_CHANNEL, {}, 'unexpected');
    ipcRenderer.emit(channels.DETACHED_NOTE_WINDOW_SHOWN_CHANNEL, {});
    expect(maximized.mock.calls).toEqual([[false]]);
    expect(shown.mock.calls).toEqual([[]]);
  });
});
