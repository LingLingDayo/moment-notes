import type { BrowserWindow, Event, Screen, WebContentsDidStartNavigationEventParams } from 'electron';
import { nextDockExposure, type DockExposure } from '../../src/domain/window/dockExposure';
import {
  containsDockPoint,
  findEdgeDock,
  isDockTrigger,
  type DockBounds,
  type EdgeDock
} from '../../src/domain/window/edgeDocking';
import type { DetachedDockTransition } from '../../src/infrastructure/desktop/DesktopApi';
import { DESKTOP_CHANNELS } from '../shared/channels';
import { observeDetachedWindowManipulation, supportsDetachedWindowManipulation } from './detachedWindowManipulation';

const POINTER_POLL_MS = 32;
const TRANSITION_TIMEOUT_MS = 600;
const NATIVE_BOUNDS_TOLERANCE = 2;

type DockScreen = Pick<Screen, 'getCursorScreenPoint' | 'getDisplayMatching' | 'getAllDisplays' | 'on' | 'off'>;

interface SettledEdgeDock {
  target: EdgeDock;
  bounds: DockBounds;
}

interface DockedWindow {
  win: BrowserWindow;
  dock: SettledEdgeDock | null;
  exposure: DockExposure;
  userPinned: boolean;
  temporarilyRaised: boolean;
  manipulating: boolean;
  workAreaMaximized: boolean;
  transitionId?: number;
  transitionTimer?: ReturnType<typeof setTimeout>;
  cleanup: () => void;
}

const matchesBounds = (a: DockBounds, b: DockBounds, tolerance = NATIVE_BOUNDS_TOLERANCE): boolean =>
  Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance &&
  Math.abs(a.width - b.width) <= tolerance && Math.abs(a.height - b.height) <= tolerance;

export class DetachedWindowDocking {
  private readonly windows = new Map<number, DockedWindow>();
  private pollTimer?: ReturnType<typeof setInterval>;
  private observingDisplays = false;
  private lastTransitionId = 0;
  private enabled = true;

  constructor(
    private readonly screen: DockScreen,
    private readonly platform = process.platform
  ) {}

  track(win: BrowserWindow): void {
    if (this.has(win)) return;
    const state: DockedWindow = {
      win,
      dock: null,
      exposure: 'expanded',
      userPinned: win.isAlwaysOnTop(),
      temporarilyRaised: false,
      manipulating: false,
      workAreaMaximized: false,
      cleanup: () => undefined
    };
    const id = win.id;
    this.windows.set(id, state);
    const onClosed = () => this.untrack(id);
    win.once('closed', onClosed);
    state.cleanup = () => { win.off('closed', onClosed); };
    if (!supportsDetachedWindowManipulation(this.platform)) return;

    const onSuspended = () => {
      if (state.exposure !== 'collapsed') this.resetExposure(state);
      this.syncObservers();
    };
    const onShown = () => {
      if (state.dock && state.exposure === 'collapsed' && !this.isSuspended(state)) {
        this.animate(state, 'expanding');
      }
      this.syncObservers();
    };
    const onHide = () => {
      if (state.exposure !== 'collapsed') onSuspended();
    };
    const onRendererChanged = () => {
      this.releaseDock(state, true);
      state.workAreaMaximized = false;
    };
    const contents = win.webContents;
    const onNavigation = ({ isMainFrame, isSameDocument }: Event<WebContentsDidStartNavigationEventParams>) => {
      if (isMainFrame && !isSameDocument) onRendererChanged();
    };

    const unobserveManipulation = observeDetachedWindowManipulation(win, {
      start: () => {
        state.manipulating = true;
        if (state.exposure === 'collapsing' || state.exposure === 'expanding') {
          this.resetExposure(state, false);
        }
        this.syncObservers();
      },
      end: moved => {
        state.manipulating = false;
        if (this.enabled && (moved || state.dock) && !this.isSuspended(state) && win.isVisible()) {
          this.alignDock(state, moved);
        }
        this.syncObservers();
      }
    }, this.platform);

    win.on('show', onShown);
    win.on('hide', onHide);
    win.on('minimize', onSuspended);
    win.on('maximize', onSuspended);
    win.on('enter-full-screen', onSuspended);
    win.on('restore', onShown);
    win.on('unmaximize', onShown);
    win.on('leave-full-screen', onShown);
    contents.on('did-start-navigation', onNavigation);
    contents.on('render-process-gone', onRendererChanged);
    state.cleanup = () => {
      unobserveManipulation();
      win.off('closed', onClosed);
      win.off('show', onShown);
      win.off('hide', onHide);
      win.off('minimize', onSuspended);
      win.off('maximize', onSuspended);
      win.off('enter-full-screen', onSuspended);
      win.off('restore', onShown);
      win.off('unmaximize', onShown);
      win.off('leave-full-screen', onShown);
      contents.off('did-start-navigation', onNavigation);
      contents.off('render-process-gone', onRendererChanged);
    };
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) {
      for (const state of this.windows.values()) this.releaseDock(state, true);
      this.syncObservers();
      return;
    }
    if (!supportsDetachedWindowManipulation(this.platform)) return;
    for (const state of this.windows.values()) {
      if (!this.isSuspended(state) && state.win.isVisible()) {
        this.alignDock(state, true);
        this.updatePointer(state);
      }
    }
    this.syncObservers();
  }

  has(win: BrowserWindow): boolean {
    return this.windows.get(win.id)?.win === win;
  }

  setPinned(win: BrowserWindow, pinned: boolean): void {
    const state = this.windows.get(win.id);
    if (!state || state.win !== win) return;
    state.userPinned = pinned;
    this.syncLayer(state);
    const exposure = nextDockExposure(state.exposure, { type: 'pin' });
    if (pinned && exposure !== state.exposure && !this.isSuspended(state)) {
      this.animate(state, 'expanding');
    }
    if (!pinned) this.updatePointer(state);
    this.syncObservers();
  }

  setMaximized(win: BrowserWindow, maximized: boolean): void {
    const state = this.windows.get(win.id);
    if (!state || state.win !== win) return;
    state.workAreaMaximized = maximized;
    if (maximized && state.dock) this.resetExposure(state);
    this.syncObservers();
  }

  finishTransition(win: BrowserWindow, id: number): void {
    const state = this.windows.get(win.id);
    if (!state || state.win !== win || state.transitionId !== id) return;
    this.clearTransition(state);
    state.exposure = nextDockExposure(state.exposure, { type: 'animation-finished' });
    if (state.exposure === 'collapsed') {
      win.hide();
      state.temporarilyRaised = false;
      this.syncLayer(state);
    }
  }

  dispose(): void {
    for (const id of this.windows.keys()) this.untrack(id);
  }

  private untrack(id: number): void {
    const state = this.windows.get(id);
    if (!state) return;
    this.windows.delete(id);
    this.clearTransition(state);
    state.cleanup();
    this.syncObservers();
  }

  private isSuspended(state: DockedWindow): boolean {
    const { win } = state;
    return state.manipulating || state.workAreaMaximized || win.isMaximized() || win.isMinimized() || win.isFullScreen();
  }

  private shouldPoll(state: DockedWindow): boolean {
    return this.enabled && !!state.dock && !state.userPinned && !this.isSuspended(state) &&
      (state.win.isVisible() || state.exposure === 'collapsed');
  }

  private alignDock(state: DockedWindow, allowNewEdge: boolean): void {
    const { win } = state;
    const bounds = win.getBounds();
    const display = this.screen.getDisplayMatching(bounds);
    const previous = state.dock?.target;
    const candidate = findEdgeDock(bounds, display, this.screen.getAllDisplays(), previous?.edge);
    if (!candidate || (!allowNewEdge && (candidate.edge !== previous?.edge || candidate.displayId !== previous?.displayId))) {
      this.releaseDock(state);
      return;
    }
    let settledBounds = bounds;
    if (!matchesBounds(candidate.bounds, bounds, 0)) {
      win.setBounds(candidate.bounds);
      settledBounds = win.getBounds();
    }
    if (!matchesBounds(candidate.bounds, settledBounds)) {
      this.releaseDock(state);
      return;
    }
    // DIP 往返物理像素可能舍入；位置校验以系统实际落点为基准。
    state.dock = { target: candidate, bounds: settledBounds };
  }

  private syncLayer(state: DockedWindow): void {
    const top = state.userPinned || state.temporarilyRaised;
    if (state.win.isAlwaysOnTop() !== top) state.win.setAlwaysOnTop(top);
  }

  private readonly onDisplaysChanged = (): void => {
    const displays = this.screen.getAllDisplays();
    for (const state of this.windows.values()) {
      const { dock, win } = state;
      if (!dock) continue;
      const { target } = dock;
      const display = displays.find(item => item.id === target.displayId);
      const candidate = display && findEdgeDock(target.bounds, display, displays, target.edge);
      if (!candidate || candidate.edge !== target.edge || !matchesBounds(candidate.bounds, target.bounds)) {
        this.releaseDock(state, true);
      } else if (!this.isSuspended(state) && !matchesBounds(win.getBounds(), dock.bounds)) {
        this.releaseDock(state, true);
      }
    }
    this.syncObservers();
  };

  private syncObservers(): void {
    const states = [...this.windows.values()];
    if (states.some(state => this.shouldPoll(state))) {
      this.pollTimer ??= setInterval(this.pollPointer, POINTER_POLL_MS);
    } else {
      clearInterval(this.pollTimer);
      this.pollTimer = undefined;
    }

    const observeDisplays = states.some(state => state.dock);
    if (observeDisplays === this.observingDisplays) return;
    this.observingDisplays = observeDisplays;
    if (observeDisplays) {
      this.screen.on('display-added', this.onDisplaysChanged);
      this.screen.on('display-removed', this.onDisplaysChanged);
      this.screen.on('display-metrics-changed', this.onDisplaysChanged);
    } else {
      this.screen.off('display-added', this.onDisplaysChanged);
      this.screen.off('display-removed', this.onDisplaysChanged);
      this.screen.off('display-metrics-changed', this.onDisplaysChanged);
    }
  }

  private readonly pollPointer = (): void => {
    const point = this.screen.getCursorScreenPoint();
    for (const state of this.windows.values()) this.updatePointer(state, point);
  };

  private updatePointer(state: DockedWindow, point?: ReturnType<Screen['getCursorScreenPoint']>): void {
    const { dock, win } = state;
    if (!dock || !this.shouldPoll(state)) return;
    const bounds = win.getBounds();
    if (!matchesBounds(dock.bounds, bounds)) {
      this.releaseDock(state, true);
      return;
    }
    const cursor = point ?? this.screen.getCursorScreenPoint();
    const exposure = nextDockExposure(state.exposure, {
      type: 'pointer',
      // 唤醒区域以工作区贴边点为准，即使原生窗口向内舍入了 1px 也不会反复收展。
      inside: containsDockPoint(bounds, cursor) || containsDockPoint(dock.target.bounds, cursor),
      atEdge: isDockTrigger(cursor, dock.target)
    });
    if (exposure !== state.exposure && (exposure === 'collapsing' || exposure === 'expanding')) {
      this.animate(state, exposure);
    }
  }

  private animate(state: DockedWindow, exposure: 'collapsing' | 'expanding'): void {
    const { dock, win } = state;
    if (!dock || !this.enabled) return;
    this.clearTransition(state);
    const wasHidden = state.exposure === 'collapsed';
    state.exposure = exposure;
    const id = ++this.lastTransitionId;
    state.transitionId = id;
    if (exposure === 'expanding') {
      state.temporarilyRaised = !state.userPinned;
      this.syncLayer(state);
      // collapsed 只在渲染层确认已完全移出视口后才成立，显示时不会闪出旧帧。
      if (wasHidden && !win.isVisible()) win.showInactive();
    }
    this.sendTransition(state, { id, edge: dock.target.edge, hidden: exposure === 'collapsing' });
    // 未确认的帧不用于隐藏，避免渲染进程失去响应后留下无法安全唤醒的窗口。
    state.transitionTimer = setTimeout(() => this.releaseDock(state, true), TRANSITION_TIMEOUT_MS);
  }

  private clearTransition(state: DockedWindow): void {
    clearTimeout(state.transitionTimer);
    state.transitionTimer = undefined;
    state.transitionId = undefined;
  }

  private resetExposure(state: DockedWindow, restoreLayer = true): void {
    const previous = state.exposure;
    this.clearTransition(state);
    state.exposure = nextDockExposure(previous, { type: 'reset' });
    if (restoreLayer) {
      state.temporarilyRaised = false;
      this.syncLayer(state);
    }
    if (previous !== 'expanded') {
      this.sendTransition(state, { id: ++this.lastTransitionId, edge: null, hidden: false });
    }
  }

  private releaseDock(state: DockedWindow, show = false): void {
    if (!state.dock) return;
    state.dock = null;
    if (show && state.exposure === 'collapsed' && !state.win.isVisible()) {
      // 先按隐藏帧显示，再清理偏移；show 监听不应再次发起展开。
      state.win.showInactive();
    }
    this.resetExposure(state);
    this.syncObservers();
  }

  private sendTransition(state: DockedWindow, transition: DetachedDockTransition): void {
    const contents = state.win.webContents;
    if (!contents.isDestroyed()) contents.send(DESKTOP_CHANNELS.detachedDockTransition, transition);
  }
}
