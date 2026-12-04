import { EventEmitter } from 'node:events';
import type { BrowserWindow } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EDGE_DOCK_THRESHOLD, type DockBounds, type DockDisplay } from '../../src/domain/window/edgeDocking';
import type { DetachedDockTransition } from '../../src/infrastructure/desktop/DesktopApi';
import { DESKTOP_CHANNELS } from '../shared/channels';
import { DetachedWindowDocking } from './detachedWindowDocking';

const WM_ENTERSIZEMOVE = 0x0231;
const WM_EXITSIZEMOVE = 0x0232;
const DISPLAY_EVENTS = ['display-added', 'display-removed', 'display-metrics-changed'];
const MAIN_DISPLAY: DockDisplay = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1200, height: 900 },
  workArea: { x: 0, y: 0, width: 1200, height: 860 }
};

const createHarness = (platform: typeof process.platform = 'win32') => {
  const contents = Object.assign(new EventEmitter(), {
    send: vi.fn<(channel: string, transition: DetachedDockTransition) => void>(),
    isDestroyed: () => false
  });
  const hooks = new Map<number, () => void>();
  const win = Object.assign(new EventEmitter(), {
    id: 1,
    bounds: { x: 40, y: 100, width: 520, height: 640 },
    visible: true,
    pinned: false,
    minimized: false,
    maximized: false,
    destroyed: false,
    webContents: contents,
    isDestroyed: () => win.destroyed,
    isVisible: () => win.visible,
    isAlwaysOnTop: () => win.pinned,
    isMinimized: () => win.minimized,
    isMaximized: () => win.maximized,
    isFullScreen: () => false,
    getBounds: () => ({ ...win.bounds }),
    setBounds: vi.fn((bounds: DockBounds) => { win.bounds = { ...bounds }; }),
    setAlwaysOnTop: vi.fn((pinned: boolean) => { win.pinned = pinned; }),
    hide: vi.fn(() => {
      win.visible = false;
      win.emit('hide');
    }),
    showInactive: vi.fn(() => {
      win.visible = true;
      win.emit('show');
    }),
    focus: vi.fn(),
    hookWindowMessage: (message: number, listener: () => void) => hooks.set(message, listener),
    unhookWindowMessage: (message: number) => hooks.delete(message)
  });
  const screen = Object.assign(new EventEmitter(), {
    cursor: { x: 200, y: 260 },
    displays: [MAIN_DISPLAY],
    getCursorScreenPoint: vi.fn(() => screen.cursor),
    getAllDisplays: () => screen.displays,
    getDisplayMatching: () => MAIN_DISPLAY
  });
  const docking = new DetachedWindowDocking(
    screen as unknown as ConstructorParameters<typeof DetachedWindowDocking>[0],
    platform
  );
  const tracked = win as unknown as BrowserWindow;
  docking.track(tracked);

  const begin = () => hooks.get(WM_ENTERSIZEMOVE)?.();
  const end = () => {
    hooks.get(WM_EXITSIZEMOVE)?.();
    vi.advanceTimersByTime(1);
  };
  const drag = (x: number, y = win.bounds.y) => {
    begin();
    win.emit('will-move');
    win.bounds.x = x;
    win.bounds.y = y;
    end();
  };
  const latestTransition = () => {
    const call = contents.send.mock.lastCall;
    expect(call?.[0]).toBe(DESKTOP_CHANNELS.detachedDockTransition);
    if (!call) throw new Error('Expected dock transition');
    return call[1];
  };
  const point = (x: number, y: number) => {
    screen.cursor = { x, y };
    vi.advanceTimersByTime(40);
  };
  const finish = (transition = latestTransition()) => docking.finishTransition(tracked, transition.id);
  const collapse = () => {
    drag(EDGE_DOCK_THRESHOLD);
    point(700, 260);
    finish();
  };
  return { win, screen, contents, hooks, docking, tracked, begin, end, drag, latestTransition, point, finish, collapse };
};

describe('DetachedWindowDocking', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('only snaps a completed drag within the shared threshold and waits for the hidden frame', () => {
    const { win, screen, drag, point, latestTransition, finish } = createHarness();
    drag(EDGE_DOCK_THRESHOLD + 1);
    point(700, 260);
    expect(win.setBounds).not.toHaveBeenCalled();
    expect(screen.getCursorScreenPoint).not.toHaveBeenCalled();

    point(200, 260);
    drag(EDGE_DOCK_THRESHOLD);
    expect(win.setBounds).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 100, width: 520, height: 640 });
    point(700, 260);
    const leave = latestTransition();
    expect(leave).toMatchObject({ edge: 'left', hidden: true });
    expect(win.visible).toBe(true);

    finish({ ...leave, id: leave.id + 1 });
    expect(win.hide).not.toHaveBeenCalled();
    finish(leave);
    expect(win.hide).toHaveBeenCalledOnce();
    expect(win.visible).toBe(false);
    expect(win.setBounds).toHaveBeenCalledOnce();
  });

  it.each([
    { edge: 'left', x: -120, y: 100, endX: 0, endY: 740 },
    { edge: 'right', x: 800, y: 100, endX: 1200, endY: 740 },
    { edge: 'top', x: 200, y: -120, endX: 720, endY: 0 }
  ])('wakes stably at the $edge endpoint after dragging off-screen', ({ edge, x, y, endX, endY }) => {
    const { win, contents, drag, point, latestTransition, finish } = createHarness();
    drag(x, y);
    point(600, 800);
    expect(latestTransition()).toMatchObject({ edge, hidden: true });
    finish();

    point(endX, endY);
    expect(latestTransition()).toMatchObject({ edge, hidden: false });
    finish();
    vi.advanceTimersByTime(1000);
    expect(win.showInactive).toHaveBeenCalledOnce();
    expect(win.hide).toHaveBeenCalledOnce();
    expect(win.visible).toBe(true);
    expect(contents.send).toHaveBeenCalledTimes(2);
  });

  it('keeps the dock after DPI rounding and releases only beyond the tolerance from the settled bounds', () => {
    const { win, screen, contents, drag, point, latestTransition, finish } = createHarness();
    win.setBounds.mockImplementation(bounds => {
      win.bounds = { ...bounds, x: bounds.x - 1, y: bounds.y + 1, height: bounds.height - 1 };
    });
    drag(800);
    expect(win.setBounds).toHaveBeenCalledExactlyOnceWith({ x: 680, y: 100, width: 520, height: 640 });
    expect(win.getBounds()).toEqual({ x: 679, y: 101, width: 520, height: 639 });

    point(600, 800);
    expect(latestTransition()).toMatchObject({ edge: 'right', hidden: true });
    finish();
    point(1200, 100);
    expect(latestTransition()).toMatchObject({ edge: 'right', hidden: false });
    finish();

    win.bounds.x -= 2;
    screen.emit('display-metrics-changed');
    vi.advanceTimersByTime(1000);
    expect(contents.send).toHaveBeenCalledTimes(2);
    expect(win.pinned).toBe(true);

    win.bounds.x -= 1;
    point(1200, 100);
    expect(win.pinned).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not track a dock if the native snap misses its target beyond the tolerance', () => {
    const { win, contents, drag, point } = createHarness();
    win.setBounds.mockImplementation(bounds => {
      win.bounds = { ...bounds, width: bounds.width - 3 };
    });
    drag(800);
    point(600, 800);
    expect(win.setBounds).toHaveBeenCalledOnce();
    expect(contents.send).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reveals only at the projected edge and stays above ordinary windows without focusing', () => {
    const { win, collapse, point, latestTransition, finish } = createHarness();
    collapse();
    point(EDGE_DOCK_THRESHOLD + 1, 260);
    point(EDGE_DOCK_THRESHOLD, 99);
    expect(win.showInactive).not.toHaveBeenCalled();

    point(EDGE_DOCK_THRESHOLD, 260);
    expect(win.setAlwaysOnTop).toHaveBeenLastCalledWith(true);
    expect(win.setAlwaysOnTop.mock.invocationCallOrder[0]).toBeLessThan(win.showInactive.mock.invocationCallOrder[0]);
    expect(win.showInactive).toHaveBeenCalledOnce();
    expect(win.focus).not.toHaveBeenCalled();
    expect(latestTransition()).toMatchObject({ edge: 'left', hidden: false });
    finish();

    point(200, 260);
    vi.advanceTimersByTime(1000);
    expect(win.visible).toBe(true);
    expect(win.pinned).toBe(true);
    point(700, 260);
    finish();
    expect(win.visible).toBe(false);
    expect(win.setAlwaysOnTop).toHaveBeenLastCalledWith(false);
  });

  it.each([false, true])('pins during collapse or after hide (already hidden: %s)', alreadyHidden => {
    const { win, docking, tracked, drag, point, latestTransition, finish } = createHarness();
    drag(EDGE_DOCK_THRESHOLD);
    point(700, 260);
    const leave = latestTransition();
    if (alreadyHidden) finish(leave);

    docking.setPinned(tracked, true);
    expect(latestTransition()).toMatchObject({ edge: 'left', hidden: false });
    expect(win.visible).toBe(true);
    expect(win.pinned).toBe(true);
    expect(win.showInactive).toHaveBeenCalledTimes(alreadyHidden ? 1 : 0);
    finish(leave);
    expect(win.visible).toBe(true);
    finish();
    vi.advanceTimersByTime(1000);
    expect(win.visible).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    docking.setPinned(tracked, false);
    expect(latestTransition()).toMatchObject({ edge: 'left', hidden: true });
    finish();
    expect(win.visible).toBe(false);
    expect(win.pinned).toBe(false);
  });

  it('ignores a collapse acknowledgement superseded by an edge revisit', () => {
    const { win, drag, point, latestTransition, finish } = createHarness();
    drag(EDGE_DOCK_THRESHOLD);
    point(700, 260);
    const leave = latestTransition();
    point(EDGE_DOCK_THRESHOLD, 260);
    const reveal = latestTransition();

    expect(reveal).toMatchObject({ edge: 'left', hidden: false });
    expect(reveal.id).not.toBe(leave.id);
    finish(leave);
    expect(win.hide).not.toHaveBeenCalled();
    finish(reveal);
    expect(win.visible).toBe(true);
  });

  it('suspends on native drag and resize and restores the user layer when dragging off the edge', () => {
    const { win, contents, screen, collapse, point, finish, begin, end } = createHarness();
    collapse();
    point(EDGE_DOCK_THRESHOLD, 260);
    finish();
    expect(win.pinned).toBe(true);

    contents.send.mockClear();
    begin();
    win.emit('will-resize');
    win.bounds.width = 530;
    point(700, 260);
    vi.advanceTimersByTime(1000);
    expect(contents.send).not.toHaveBeenCalled();
    expect(win.visible).toBe(true);
    point(200, 260);
    end();

    begin();
    win.emit('will-move');
    win.bounds.x = EDGE_DOCK_THRESHOLD + 1;
    point(700, 260);
    vi.advanceTimersByTime(1000);
    expect(contents.send).not.toHaveBeenCalled();
    end();

    expect(win.pinned).toBe(false);
    expect(win.visible).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    for (const event of DISPLAY_EVENTS) expect(screen.listenerCount(event)).toBe(0);
  });

  it.each(['minimize', 'maximize', 'work-area maximize'] as const)('suspends collapse during %s', operation => {
    const { win, docking, tracked, contents, drag, point, latestTransition, finish } = createHarness();
    drag(EDGE_DOCK_THRESHOLD);
    point(700, 260);
    const leave = latestTransition();
    if (operation === 'work-area maximize') {
      docking.setMaximized(tracked, true);
    } else {
      if (operation === 'minimize') win.minimized = true;
      else win.maximized = true;
      win.emit(operation);
    }

    finish(leave);
    contents.send.mockClear();
    vi.advanceTimersByTime(1000);
    expect(win.hide).not.toHaveBeenCalled();
    expect(contents.send).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    if (operation === 'work-area maximize') {
      docking.setMaximized(tracked, false);
    } else {
      win.minimized = false;
      win.maximized = false;
      win.emit(operation === 'minimize' ? 'restore' : 'unmaximize');
    }
    point(700, 260);
    expect(latestTransition()).toMatchObject({ edge: 'left', hidden: true });
  });

  it('releases a hidden dock and shows it when a display attaches at that edge', () => {
    const { win, screen, collapse, latestTransition } = createHarness();
    collapse();
    for (const event of DISPLAY_EVENTS) expect(screen.listenerCount(event)).toBe(1);
    const neighbor = { x: -1200, y: 0, width: 1200, height: 900 };
    screen.displays.push({ id: 2, bounds: neighbor, workArea: neighbor });
    screen.emit('display-added');

    expect(win.visible).toBe(true);
    expect(win.showInactive).toHaveBeenCalledOnce();
    expect(latestTransition()).toMatchObject({ edge: null, hidden: false });
    expect(vi.getTimerCount()).toBe(0);
    for (const event of DISPLAY_EVENTS) expect(screen.listenerCount(event)).toBe(0);
  });

  it('recovers without hiding when the renderer fails to acknowledge collapse', () => {
    const { win, drag, point, latestTransition } = createHarness();
    drag(EDGE_DOCK_THRESHOLD);
    point(700, 260);
    vi.advanceTimersByTime(1000);
    expect(win.visible).toBe(true);
    expect(win.hide).not.toHaveBeenCalled();
    expect(latestTransition()).toMatchObject({ edge: null, hidden: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['close', 'dispose'])('releases timers and listeners on %s', method => {
    const { win, screen, contents, docking, tracked, hooks, drag, point } = createHarness();
    drag(EDGE_DOCK_THRESHOLD);
    point(700, 260);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    if (method === 'close') win.emit('closed');
    else docking.dispose();
    expect(docking.has(tracked)).toBe(false);
    expect(hooks.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(win.eventNames()).toEqual([]);
    expect(contents.eventNames()).toEqual([]);
    for (const event of DISPLAY_EVENTS) expect(screen.listenerCount(event)).toBe(0);
  });

  it('disabling docking releases any hidden dock and ignores future drags until re-enabled', () => {
    const { win, docking, collapse, drag, point, latestTransition } = createHarness();
    collapse();
    expect(win.visible).toBe(false);

    docking.setEnabled(false);
    expect(win.visible).toBe(true);
    expect(win.showInactive).toHaveBeenCalledOnce();
    expect(latestTransition()).toMatchObject({ edge: null, hidden: false });
    expect(vi.getTimerCount()).toBe(0);

    drag(EDGE_DOCK_THRESHOLD);
    point(700, 260);
    expect(vi.getTimerCount()).toBe(0);

    docking.setEnabled(true);
    point(700, 260);
    expect(latestTransition()).toMatchObject({ edge: 'left', hidden: true });
  });
});
