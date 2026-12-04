import { nextDockExposure, type DockExposure } from '../../domain/window/dockExposure';
import {
  containsDockPoint,
  findEdgeDock,
  isDockTrigger,
  type DockBounds,
  type DockDisplay,
  type DockPoint,
  type EdgeDock
} from '../../domain/window/edgeDocking';
import type { DetachedDockTransition } from '../desktop/DesktopApi';
import { DETACHED_NOTE_DOCK_TRANSITION_CHANNEL } from './detachedNoteDockingProtocol';

const POLL_INTERVAL_MS = 40;
const MANIPULATION_SETTLE_MS = 200;
const DISPLAY_CHECK_MS = 400;
const TRANSITION_TIMEOUT_MS = 600;
const FOCUS_REVEAL_GRACE_MS = 1000;
const NATIVE_BOUNDS_TOLERANCE = 2;

type DetachedWindow = ReturnType<typeof utools.createBrowserWindow>;
interface DockScreen {
  getCursorScreenPoint(): DockPoint;
  getDisplayMatching(bounds: DockBounds): DockDisplay | undefined;
  getAllDisplays(): readonly DockDisplay[];
}

interface DockedWindow {
  win: DetachedWindow;
  onDestroyed: () => void;
  dock: EdgeDock | null;
  exposure: DockExposure;
  userPinned: boolean;
  temporarilyRaised: boolean;
  workAreaMaximized: boolean;
  lastBounds?: DockBounds;
  awaitingSnapSample: boolean;
  checkDock: boolean;
  lastChangeAt?: number;
  focusGraceUntil: number;
  transitionId?: number;
  cancelTransitionTimeout?: () => void;
}

interface ScreenSample {
  matching(bounds: DockBounds): DockDisplay | undefined;
  displays(): readonly DockDisplay[];
  cursor(): DockPoint;
}

const getUtoolsScreen = (): DockScreen | undefined => {
  if (typeof window === 'undefined') return undefined;
  const api = window.utools;
  if (typeof api?.getCursorScreenPoint === 'function' &&
    typeof api.getDisplayMatching === 'function' && typeof api.getAllDisplays === 'function') return api;
  return undefined;
};

const matchesBounds = (a: DockBounds, b: DockBounds, tolerance = 0): boolean =>
  Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance &&
  Math.abs(a.width - b.width) <= tolerance && Math.abs(a.height - b.height) <= tolerance;

const scheduleDockCallback = (callback: () => void, delay: number, repeat = false): (() => void) => {
  const service = typeof window === 'undefined' ? undefined : window.services?.detachedNote;
  if (service?.scheduleDockCallback) return service.scheduleDockCallback(callback, delay, repeat);
  if (repeat) {
    const timer = setInterval(callback, delay);
    return () => clearInterval(timer);
  }
  const timer = setTimeout(callback, delay);
  return () => clearTimeout(timer);
};

export class UtoolsDetachedWindowDocking {
  private readonly windows = new Map<string, DockedWindow>();
  private enabled = false;
  private cancelPolling?: () => void;
  private nextDisplayCheckAt = 0;
  private lastTransitionId = 0;

  constructor(private readonly resolveScreen: () => DockScreen | undefined = getUtoolsScreen) {}

  track(noteId: string, win: DetachedWindow, onDestroyed: () => void): void {
    if (this.windows.get(noteId)?.win === win) return;
    this.untrack(noteId);
    if (win.isDestroyed()) {
      onDestroyed();
      return;
    }
    this.windows.set(noteId, {
      win,
      onDestroyed,
      dock: null,
      exposure: 'expanded',
      userPinned: win.isAlwaysOnTop(),
      temporarilyRaised: false,
      workAreaMaximized: false,
      checkDock: this.enabled,
      lastBounds: win.isVisible() ? win.getBounds() : undefined,
      awaitingSnapSample: false,
      focusGraceUntil: 0
    });
    try {
      win.webContents?.setBackgroundThrottling?.(false);
    } catch {
      // 部分 uTools 版本会拒绝在定制窗口上调用可选的 WebContents 方法。
    }
    this.syncPolling();
  }

  untrack(noteId: string): void {
    const state = this.windows.get(noteId);
    if (!state) return;
    this.clearTransition(state);
    this.windows.delete(noteId);
    this.syncPolling();
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled !== enabled) {
      this.enabled = enabled;
      this.nextDisplayCheckAt = 0;
      for (const [noteId, state] of this.windows) {
        if (state.win.isDestroyed()) {
          this.removeDestroyed(noteId, state);
          continue;
        }
        if (!enabled) this.releaseDock(state);
        state.lastBounds = undefined;
        state.lastChangeAt = undefined;
        state.checkDock = enabled;
      }
    }
    this.syncPolling();
  }

  dispose(): void {
    this.setEnabled(false);
    for (const noteId of this.windows.keys()) this.untrack(noteId);
  }

  setPinned(noteId: string, pinned: boolean): void {
    const state = this.windows.get(noteId);
    if (!state || state.win.isDestroyed()) return;
    state.userPinned = pinned;
    if (pinned) state.temporarilyRaised = false;
    this.syncLayer(state);
    if (pinned) this.reveal(state);
  }

  setMaximized(noteId: string, maximized: boolean): void {
    const state = this.windows.get(noteId);
    if (!state || state.win.isDestroyed()) return;
    state.workAreaMaximized = maximized;
    this.recoverWindow(state);
    state.lastBounds = state.win.getBounds();
    state.lastChangeAt = undefined;
    state.awaitingSnapSample = false;
    state.checkDock = this.enabled && (state.checkDock || !!state.dock);
  }

  prepareMinimize(noteId: string): void {
    const state = this.windows.get(noteId);
    if (state && !state.win.isDestroyed()) this.suspend(state);
  }

  revealForFocus(noteId: string): void {
    const state = this.windows.get(noteId);
    if (!state?.dock || state.win.isDestroyed()) return;
    // 再次打开时光标仍在父窗口，留出完成展开并移回便签的时间。
    state.focusGraceUntil = Date.now() + FOCUS_REVEAL_GRACE_MS;
    this.reveal(state);
  }

  finishTransition(noteId: string, id: number): void {
    const state = this.windows.get(noteId);
    if (!state || state.transitionId === undefined || state.transitionId !== id || state.win.isDestroyed()) return;
    if (state.exposure === 'collapsing' && this.isCollapseInterrupted(state)) {
      this.resetExposure(state);
      return;
    }
    this.clearTransition(state);
    state.exposure = nextDockExposure(state.exposure, { type: 'animation-finished' });
    if (state.exposure === 'collapsed') {
      state.win.hide();
      state.temporarilyRaised = false;
      this.syncLayer(state);
    }
  }

  private syncPolling(): void {
    if (this.enabled && this.windows.size > 0 && this.resolveScreen()) {
      this.cancelPolling ??= scheduleDockCallback(this.poll, POLL_INTERVAL_MS, true);
    } else {
      this.cancelPolling?.();
      this.cancelPolling = undefined;
    }
  }

  private readonly poll = (): void => {
    const screen = this.resolveScreen();
    if (!screen) {
      for (const state of this.windows.values()) {
        if (!state.win.isDestroyed()) this.releaseDock(state);
      }
      this.syncPolling();
      return;
    }
    const now = Date.now();
    const checkDisplays = now >= this.nextDisplayCheckAt;
    if (checkDisplays) this.nextDisplayCheckAt = now + DISPLAY_CHECK_MS;
    let displays: readonly DockDisplay[] | undefined;
    let cursor: DockPoint | undefined;
    const sample: ScreenSample = {
      displays: () => displays ??= screen.getAllDisplays(),
      cursor: () => cursor ??= screen.getCursorScreenPoint(),
      matching: bounds => screen.getDisplayMatching(bounds)
    };
    for (const [noteId, state] of this.windows) {
      if (state.win.isDestroyed()) this.removeDestroyed(noteId, state);
      else this.pollWindow(state, sample, now, checkDisplays);
    }
  };

  private pollWindow(state: DockedWindow, sample: ScreenSample, now: number, checkDisplays: boolean): void {
    const { win } = state;
    const visible = win.isVisible();
    if (this.isWindowSuspended(state) || (!visible && state.exposure !== 'collapsed')) {
      this.suspend(state);
      return;
    }

    const bounds = win.getBounds();
    const previous = state.lastBounds;
    state.lastBounds = bounds;
    const nativeSnap = state.awaitingSnapSample && state.dock &&
      matchesBounds(bounds, state.dock.bounds, NATIVE_BOUNDS_TOLERANCE);
    state.awaitingSnapSample = false;
    if (previous && !nativeSnap && !matchesBounds(previous, bounds)) {
      if (state.exposure === 'collapsed') this.releaseDock(state);
      else this.resetExposure(state, false);
      state.lastChangeAt = now;
      state.checkDock = true;
      return;
    }
    if (state.checkDock) {
      state.lastChangeAt ??= now;
      // uTools 不提供移动/缩放结束事件，用连续稳定的 bounds 确认拖动结束。
      if (now - state.lastChangeAt < MANIPULATION_SETTLE_MS) return;
      state.lastChangeAt = undefined;
      state.checkDock = false;
      this.alignDock(state, sample, bounds);
    }

    if (!state.dock) return;
    if (checkDisplays && !this.isDockStillValid(state.dock, sample.displays())) {
      this.releaseDock(state);
      return;
    }
    if (state.exposure === 'collapsed' && visible) {
      state.focusGraceUntil = now + FOCUS_REVEAL_GRACE_MS;
      this.reveal(state);
      return;
    }
    if (!state.userPinned && now >= state.focusGraceUntil) {
      const cursor = sample.cursor();
      const exposure = nextDockExposure(state.exposure, {
        type: 'pointer',
        inside: containsDockPoint(state.lastBounds ?? bounds, cursor) || containsDockPoint(state.dock.bounds, cursor),
        atEdge: isDockTrigger(cursor, state.dock)
      });
      if (exposure !== state.exposure && (exposure === 'collapsing' || exposure === 'expanding')) {
        this.animate(state, exposure);
      }
    }
  }

  private alignDock(state: DockedWindow, sample: ScreenSample, bounds: DockBounds): void {
    const display = sample.matching(bounds);
    const candidate = display && findEdgeDock(bounds, display, sample.displays(), state.dock?.edge);
    if (!candidate) {
      this.releaseDock(state);
      return;
    }
    if (!matchesBounds(candidate.bounds, bounds)) {
      const { win } = state;
      if (typeof win.setBounds === 'function') win.setBounds(candidate.bounds);
      else win.setPosition(candidate.bounds.x, candidate.bounds.y);
      state.lastBounds = win.getBounds();
      if (!matchesBounds(candidate.bounds, state.lastBounds, NATIVE_BOUNDS_TOLERANCE)) {
        this.releaseDock(state);
        return;
      }
      state.awaitingSnapSample = true;
    }
    state.dock = candidate;
  }

  private isDockStillValid(dock: EdgeDock, displays: readonly DockDisplay[]): boolean {
    const display = displays.find(item => item.id === dock.displayId);
    const candidate = display && findEdgeDock(dock.bounds, display, displays, dock.edge);
    return !!candidate && candidate.edge === dock.edge &&
      matchesBounds(dock.bounds, candidate.bounds, NATIVE_BOUNDS_TOLERANCE);
  }

  private reveal(state: DockedWindow): void {
    const exposure = nextDockExposure(state.exposure, { type: 'pin' });
    if (exposure === 'expanding' && exposure !== state.exposure) this.animate(state, exposure);
  }

  private isWindowSuspended(state: DockedWindow): boolean {
    const { win } = state;
    return state.workAreaMaximized || win.isMaximized() || win.isMinimized() || win.isFullScreen();
  }

  private isCollapseInterrupted(state: DockedWindow): boolean {
    if (this.isWindowSuspended(state) || !state.win.isVisible() || !state.lastBounds) return true;
    const bounds = state.win.getBounds();
    // 回执可能先于下一次采样到达，隐藏前再排除刚发生的原生拖动或缩放。
    if (state.awaitingSnapSample && state.dock && matchesBounds(bounds, state.dock.bounds, NATIVE_BOUNDS_TOLERANCE)) {
      return false;
    }
    return !matchesBounds(bounds, state.lastBounds);
  }

  private suspend(state: DockedWindow): void {
    this.resetExposure(state);
    state.lastBounds = undefined;
    state.lastChangeAt = undefined;
    state.awaitingSnapSample = false;
    state.checkDock = this.enabled && (state.checkDock || !!state.dock);
  }

  private animate(state: DockedWindow, exposure: 'collapsing' | 'expanding'): void {
    const { dock, win } = state;
    if (!dock || !this.enabled) return;
    this.clearTransition(state);
    const wasHidden = state.exposure === 'collapsed';
    state.exposure = exposure;
    const id = ++this.lastTransitionId;
    state.transitionId = id;
    state.cancelTransitionTimeout = scheduleDockCallback(() => this.releaseDock(state), TRANSITION_TIMEOUT_MS);
    if (exposure === 'expanding') {
      state.temporarilyRaised = !state.userPinned;
      this.syncLayer(state);
      if (wasHidden && !win.isVisible()) this.showWithoutFocus(win);
    }
    this.sendTransition(state, { id, edge: dock.edge, hidden: exposure === 'collapsing' });
  }

  private showWithoutFocus(win: DetachedWindow): void {
    if (typeof win.showInactive === 'function') {
      try {
        win.showInactive();
        return;
      } catch {
        // 定制窗口可能暴露不可调用的 showInactive 代理。
      }
    }
    win.show();
    win.moveTop();
  }

  private releaseDock(state: DockedWindow): void {
    state.dock = null;
    state.focusGraceUntil = 0;
    state.awaitingSnapSample = false;
    this.recoverWindow(state);
  }

  private recoverWindow(state: DockedWindow): void {
    const { win } = state;
    if (state.exposure === 'collapsed' && !win.isVisible() && !win.isMinimized()) win.show();
    this.resetExposure(state);
  }

  private resetExposure(state: DockedWindow, restoreLayer = true): void {
    const previous = state.exposure;
    this.clearTransition(state);
    state.exposure = nextDockExposure(previous, { type: 'reset' });
    if (restoreLayer && state.temporarilyRaised) {
      state.temporarilyRaised = false;
      this.syncLayer(state);
    }
    if (previous !== 'expanded') {
      this.sendTransition(state, { id: ++this.lastTransitionId, edge: null, hidden: false });
    }
  }

  private clearTransition(state: DockedWindow): void {
    state.cancelTransitionTimeout?.();
    state.cancelTransitionTimeout = undefined;
    state.transitionId = undefined;
  }

  private syncLayer(state: DockedWindow): void {
    const top = state.userPinned || state.temporarilyRaised;
    if (state.win.isAlwaysOnTop() !== top) state.win.setAlwaysOnTop(top);
  }

  private sendTransition(state: DockedWindow, transition: DetachedDockTransition): void {
    if (!state.win.isDestroyed()) state.win.webContents.send(DETACHED_NOTE_DOCK_TRANSITION_CHANNEL, transition);
  }

  private removeDestroyed(noteId: string, state: DockedWindow): void {
    this.untrack(noteId);
    state.onDestroyed();
  }
}
