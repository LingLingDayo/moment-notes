// @ts-check
'use strict';

const { clearInterval, clearTimeout, setInterval, setTimeout } = require('node:timers');
const { ipcRenderer } = require('electron');
const {
  DETACHED_NOTE_CHANGED_CHANNEL,
  DETACHED_NOTE_REFRESH_CHANNEL,
  DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL,
  DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL,
  DETACHED_NOTE_MAXIMIZE_CHANGED_CHANNEL,
  DETACHED_NOTE_WINDOW_SHOWN_CHANNEL,
  DETACHED_NOTE_READY_CHANNEL,
  DETACHED_NOTE_MINIMIZE_CHANNEL,
  DETACHED_NOTE_DOCK_TRANSITION_CHANNEL,
  DETACHED_NOTE_DOCK_TRANSITION_FINISHED_CHANNEL
} = require('./channels.json');
const {
  parseDetachedDockTransition,
  parseDetachedDockTransitionFinished
} = require('./detachedNoteDockingProtocol.cjs');

// 固定初始路由，页面修改地址后也不能通过此桥接操作其他便签。
const route = new URLSearchParams(window.location.search);
const currentNoteId = route.get('view') === 'detached-note' ? route.get('noteId')?.trim() : null;

/** @param {unknown} value */
function parseNoteId(value) {
  return typeof value === 'string' && value.length > 0 && value === value.trim() ? value : null;
}

/** @param {unknown} value */
function isCurrentNote(value) {
  return !!currentNoteId && parseNoteId(value) === currentNoteId;
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** @param {unknown} value */
function parseAlwaysOnTop(value) {
  if (!isRecord(value)) return null;
  const noteId = parseNoteId(value.noteId);
  const { alwaysOnTop } = value;
  return noteId && typeof alwaysOnTop === 'boolean' ? { noteId, alwaysOnTop } : null;
}

/** @param {unknown} value @returns {value is number} */
function isScreenCoordinate(value) {
  return typeof value === 'number' && Number.isInteger(value) && Math.abs(value) <= 0x7fffffff;
}

/** @param {unknown} value */
function parseToggleMaximize(value) {
  if (!isRecord(value)) return null;
  const noteId = parseNoteId(value.noteId);
  if (!noteId) return null;
  const bounds = value.currentBounds;
  if (bounds === undefined) return { noteId };
  if (!isRecord(bounds)) return null;
  const { x, y, width, height } = bounds;
  if (!isScreenCoordinate(x) || !isScreenCoordinate(y)) return null;
  if (!isScreenCoordinate(width) || !isScreenCoordinate(height) || width <= 0 || height <= 0) return null;
  return { noteId, currentBounds: { x, y, width, height } };
}

// 子窗口可以直接调用 uTools 的 sendToParent，所以接收端必须独立校验。
/**
 * @template T
 * @param {string} channel
 * @param {(raw: unknown) => T | null} parse
 * @param {(payload: T) => void} callback
 */
function subscribe(channel, parse, callback) {
  /** @param {unknown} _event @param {unknown} raw */
  function listener(_event, raw) {
    const payload = parse(raw);
    if (payload !== null) callback(payload);
  }
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.off(channel, listener);
}

/** @param {string} channel @param {() => void} callback */
function subscribeSignal(channel, callback) {
  return subscribe(channel, raw => raw === undefined ? true : null, () => callback());
}

/** @type {Window['services']['detachedNote']} */
module.exports = {
  notifyParentChanged(noteId) {
    if (isCurrentNote(noteId)) window.utools.sendToParent(DETACHED_NOTE_CHANGED_CHANNEL, noteId);
  },
  requestAlwaysOnTop(noteId, alwaysOnTop) {
    const payload = parseAlwaysOnTop({ noteId, alwaysOnTop });
    if (payload && isCurrentNote(noteId)) window.utools.sendToParent(DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL, payload);
  },
  requestToggleMaximize(noteId, currentBounds) {
    const payload = parseToggleMaximize({ noteId, currentBounds });
    if (payload && isCurrentNote(noteId)) window.utools.sendToParent(DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL, payload);
  },
  onChildChanged(callback) {
    return subscribe(DETACHED_NOTE_CHANGED_CHANNEL, parseNoteId, callback);
  },
  onAlwaysOnTopRequested(callback) {
    return subscribe(DETACHED_NOTE_ALWAYS_ON_TOP_CHANNEL, parseAlwaysOnTop, callback);
  },
  onToggleMaximizeRequested(callback) {
    return subscribe(DETACHED_NOTE_TOGGLE_MAXIMIZE_CHANNEL, parseToggleMaximize, callback);
  },
  onRefreshRequested(callback) {
    return subscribeSignal(DETACHED_NOTE_REFRESH_CHANNEL, callback);
  },
  onMaximizeChanged(callback) {
    return subscribe(DETACHED_NOTE_MAXIMIZE_CHANGED_CHANNEL, raw => typeof raw === 'boolean' ? raw : null, callback);
  },
  onWindowShown(callback) {
    return subscribeSignal(DETACHED_NOTE_WINDOW_SHOWN_CHANNEL, callback);
  },
  notifyReady(noteId) {
    if (isCurrentNote(noteId)) window.utools.sendToParent(DETACHED_NOTE_READY_CHANNEL, noteId);
  },
  onReady(callback) {
    return subscribe(DETACHED_NOTE_READY_CHANNEL, parseNoteId, callback);
  },
  requestMinimize(noteId) {
    if (isCurrentNote(noteId)) window.utools.sendToParent(DETACHED_NOTE_MINIMIZE_CHANNEL, noteId);
  },
  onMinimizeRequested(callback) {
    return subscribe(DETACHED_NOTE_MINIMIZE_CHANNEL, parseNoteId, callback);
  },
  onDockTransition(callback) {
    return subscribe(DETACHED_NOTE_DOCK_TRANSITION_CHANNEL, parseDetachedDockTransition, callback);
  },
  finishDockTransition(noteId, id) {
    const payload = parseDetachedDockTransitionFinished({ noteId, id });
    if (payload && isCurrentNote(noteId)) {
      window.utools.sendToParent(DETACHED_NOTE_DOCK_TRANSITION_FINISHED_CHANNEL, payload);
    }
  },
  onDockTransitionFinished(callback) {
    return subscribe(DETACHED_NOTE_DOCK_TRANSITION_FINISHED_CHANNEL, parseDetachedDockTransitionFinished, callback);
  },
  scheduleDockCallback(callback, delay, repeat) {
    // uTools 主界面隐藏时，页面定时器可能被 Chromium 限频。
    const timer = repeat ? setInterval(callback, delay) : setTimeout(callback, delay);
    timer.unref();
    return () => { if (repeat) clearInterval(timer); else clearTimeout(timer); };
  }
};
