import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DockBounds, DockDisplay, DockPoint } from '../../domain/window/edgeDocking';
import type { DetachedDockTransition } from '../desktop/DesktopApi';
import { DETACHED_NOTE_DOCK_TRANSITION_CHANNEL } from './detachedNoteDockingProtocol';
import { UtoolsDetachedWindowDocking } from './utoolsDetachedWindowDocking';

const NOTE_ID = 'note-1';
const SAMPLE_MS = 40;
const SETTLE_MS = 200;
const DISPLAY: DockDisplay = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1200, height: 900 },
  workArea: { x: 0, y: 0, width: 1200, height: 860 }
};

const createWindow = (visible = true) => {
  const win = {
    bounds: { x: 200, y: 100, width: 400, height: 420 },
    visible,
    top: false,
    destroyed: false,
    minimized: false,
    maximized: false,
    isDestroyed: () => win.destroyed,
    getBounds: vi.fn(() => ({ ...win.bounds })),
    isVisible: () => win.visible,
    isAlwaysOnTop: () => win.top,
    isMinimized: () => win.minimized,
    isMaximized: () => win.maximized,
    isFullScreen: () => false,
    setBounds: vi.fn((bounds: DockBounds) => { win.bounds = { ...bounds }; }),
    setPosition: vi.fn((x: number, y: number) => { win.bounds = { ...win.bounds, x, y }; }),
    hide: vi.fn(() => { win.visible = false; }),
    show: vi.fn(() => { win.visible = true; }),
    showInactive: vi.fn(() => { win.visible = true; }),
    moveTop: vi.fn(),
    setAlwaysOnTop: vi.fn((top: boolean) => { win.top = top; }),
    webContents: {
      send: vi.fn<(channel: string, transition: DetachedDockTransition) => void>(),
      setBackgroundThrottling: vi.fn()
    }
  };
  return win;
};

const createHarness = (visible = true, enabled = true) => {
  const win = createWindow(visible);
  const onDestroyed = vi.fn();
  let cursor: DockPoint = { x: 250, y: 260 };
  const displays = [DISPLAY];
  const screen = {
    getCursorScreenPoint: vi.fn(() => cursor),
    getDisplayMatching: vi.fn(() => DISPLAY),
    getAllDisplays: vi.fn(() => displays)
  };
  const docking = new UtoolsDetachedWindowDocking(() => screen);
  const track = () => docking.track(NOTE_ID, win as unknown as ReturnType<typeof utools.createBrowserWindow>, onDestroyed);
  track();
  if (enabled) docking.setEnabled(true);
  const advance = (ms = SAMPLE_MS) => vi.advanceTimersByTime(ms);
  const move = (bounds: Partial<DockBounds>) => {
    win.bounds = { ...win.bounds, ...bounds };
    advance();
  };
  const point = (x: number, y: number) => {
    cursor = { x, y };
    advance();
  };
  const lastTransition = () => {
    const [channel, transition] = win.webContents.send.mock.lastCall!;
    expect(channel).toBe(DETACHED_NOTE_DOCK_TRANSITION_CHANNEL);
    return transition;
  };
  const finish = (id = lastTransition().id) => docking.finishTransition(NOTE_ID, id);
  const settleLeft = () => {
    point(250, 260);
    move({ x: 8 });
    advance(SETTLE_MS);
  };
  const collapse = () => {
    settleLeft();
    point(650, 260);
    finish();
  };
  return { win, docking, track, screen, displays, onDestroyed, advance, move, point, lastTransition, finish, collapse, settleLeft };
};

describe('UtoolsDetachedWindowDocking', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('连续移动时保持展开，稳定 200ms 后才吸附；拖离边缘后恢复层级', () => {
    const { win, advance, move, point, finish, lastTransition } = createHarness();
    point(250, 260);
    move({ x: 8 });
    advance(SETTLE_MS - SAMPLE_MS);
    move({ y: 160 });
    advance(SETTLE_MS - SAMPLE_MS);
    expect(win.setBounds).not.toHaveBeenCalled();
    expect(win.webContents.send).not.toHaveBeenCalled();

    advance();
    expect(win.setBounds).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 160, width: 400, height: 420 });
    point(650, 260);
    finish();
    point(0, 260);
    finish();
    expect(win.top).toBe(true);

    move({ x: 170 });
    point(650, 260);
    advance(SETTLE_MS);
    expect(win.top).toBe(false);
    expect(win.visible).toBe(true);
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: false });
    expect(win.webContents.send).toHaveBeenCalledTimes(2);
  });

  it.each([
    { edge: 'left', moved: { x: -120 }, alignedX: 0, alignedY: 100, cursor: { x: 0, y: 520 } },
    { edge: 'right', moved: { x: 900 }, alignedX: 800, alignedY: 100, cursor: { x: 1200, y: 520 } },
    { edge: 'top', moved: { y: -120 }, alignedX: 200, alignedY: 0, cursor: { x: 600, y: 0 } }
  ])('沿 $edge 收起，边缘端点唤醒后稳定展开', ({ edge, moved, alignedX, alignedY, cursor }) => {
    const { win, docking, move, point, advance, lastTransition, finish } = createHarness();
    advance();
    move(moved);
    point(650, 790);
    advance(SETTLE_MS);
    expect(win.setBounds).toHaveBeenCalledExactlyOnceWith({ x: alignedX, y: alignedY, width: 400, height: 420 });
    const hide = lastTransition();
    expect(hide).toMatchObject({ edge, hidden: true });
    docking.finishTransition('wrong-note', hide.id);
    finish(hide.id + 1);
    expect(win.hide).not.toHaveBeenCalled();
    finish(hide.id);
    expect(win.hide).toHaveBeenCalledOnce();
    expect(win.visible).toBe(false);

    point(cursor.x, cursor.y);
    expect(lastTransition()).toMatchObject({ edge, hidden: false });
    expect(win.showInactive).toHaveBeenCalledOnce();
    expect(win.setAlwaysOnTop.mock.invocationCallOrder[0]).toBeLessThan(win.showInactive.mock.invocationCallOrder[0]);
    finish();
    advance(800);
    expect(win.visible).toBe(true);
    expect(win.webContents.send).toHaveBeenCalledTimes(2);
    point(650, 790);
    finish();
    expect(win.top).toBe(false);
  });

  it('窗口尺寸变动时取消待完成的收起，稳定后使用最新投影', () => {
    const { win, settleLeft, point, move, lastTransition, finish, advance } = createHarness();
    settleLeft();
    point(650, 260);
    const stale = lastTransition();
    move({ height: 500 });
    expect(lastTransition()).toMatchObject({ edge: null, hidden: false });
    advance(SETTLE_MS - SAMPLE_MS);
    finish(stale.id);
    expect(win.hide).not.toHaveBeenCalled();
    advance();
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: true });
    finish();
    point(0, 600);
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: false });
  });

  it('窗口刚被移出吸附边、尚未采样时收到收起确认也不会隐藏', () => {
    const { win, settleLeft, point, lastTransition, finish, advance } = createHarness();
    settleLeft();
    point(650, 260);
    const stale = lastTransition();
    win.bounds.x = 150;
    finish(stale.id);
    expect(win.hide).not.toHaveBeenCalled();
    expect(lastTransition()).toMatchObject({ edge: null, hidden: false });
    advance(SAMPLE_MS + SETTLE_MS);
    expect(win.visible).toBe(true);
    expect(win.webContents.send).toHaveBeenCalledTimes(2);
  });

  it('吸附后接受 2px 原生舍入，使用工作区边界唤醒', () => {
    const { win, move, point, advance, lastTransition, finish } = createHarness();
    win.setBounds.mockImplementation(bounds => { win.bounds = { ...bounds, x: bounds.x - 2 }; });
    point(900, 260);
    move({ x: 792 });
    advance(SETTLE_MS);
    expect(win.bounds.x).toBe(798);
    win.bounds.x = 799;
    point(650, 260);
    expect(lastTransition()).toMatchObject({ edge: 'right', hidden: true });
    finish();
    point(1200, 260);
    expect(lastTransition()).toMatchObject({ edge: 'right', hidden: false });
    expect(win.showInactive).toHaveBeenCalledOnce();
  });

  it.each([false, true])('置顶时恢复收展，取消置顶后允许收起（已隐藏：%s）', hidden => {
    const { win, docking, settleLeft, point, lastTransition, finish, advance } = createHarness();
    settleLeft();
    point(650, 260);
    const stale = lastTransition();
    if (hidden) finish(stale.id);
    docking.setPinned(NOTE_ID, true);
    expect(win.top).toBe(true);
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: false });
    finish(stale.id);
    finish();
    advance(1000);
    expect(win.visible).toBe(true);
    expect(win.showInactive).toHaveBeenCalledTimes(hidden ? 1 : 0);

    docking.setPinned(NOTE_ID, false);
    advance();
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: true });
    finish();
    expect(win.visible).toBe(false);
    expect(win.top).toBe(false);
  });

  it.each(['maximize', 'minimize'] as const)('程序改变窗口状态时挂起收起（%s）', action => {
    const { win, docking, settleLeft, point, lastTransition, finish, advance } = createHarness();
    settleLeft();
    point(650, 260);
    const stale = lastTransition();
    const restoredBounds = win.bounds;
    if (action === 'maximize') {
      win.bounds = DISPLAY.workArea;
      docking.setMaximized(NOTE_ID, true);
    } else {
      docking.prepareMinimize(NOTE_ID);
      win.minimized = true;
      win.visible = false;
    }
    expect(lastTransition()).toMatchObject({ edge: null, hidden: false });
    win.webContents.send.mockClear();
    finish(stale.id);
    advance(1000);
    expect(win.webContents.send).not.toHaveBeenCalled();
    expect(win.hide).not.toHaveBeenCalled();
    expect(win.show).not.toHaveBeenCalled();

    if (action === 'maximize') {
      win.bounds = restoredBounds;
      docking.setMaximized(NOTE_ID, false);
    } else {
      win.minimized = false;
      win.visible = true;
    }
    advance(SAMPLE_MS + SETTLE_MS);
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: true });
  });

  it('再次打开已隐藏的便签时回退到 show + moveTop，光标在父窗也先完成展开', () => {
    const { win, docking, collapse, finish, advance, lastTransition } = createHarness();
    vi.spyOn(win, 'showInactive').mockImplementation(() => { throw new Error('方法不可用'); });
    collapse();
    docking.revealForFocus(NOTE_ID);
    expect(win.show).toHaveBeenCalledOnce();
    expect(win.moveTop).toHaveBeenCalledOnce();
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: false });
    advance(300);
    finish();
    expect(win.visible).toBe(true);
    expect(win.webContents.send).toHaveBeenCalledTimes(2);
  });

  it('收到收起确认前窗口不隐藏，600ms 超时后恢复窗口', () => {
    const { win, settleLeft, point, advance, lastTransition, finish } = createHarness();
    settleLeft();
    point(650, 260);
    const stale = lastTransition();
    advance(600);
    expect(lastTransition()).toMatchObject({ edge: null, hidden: false });
    expect(win.visible).toBe(true);
    finish(stale.id);
    expect(win.hide).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
  });

  it.each([false, true])('关闭设置或插件退出后立即显示隐藏的窗口并停止轮询（退出：%s）', exit => {
    const { win, docking, collapse, advance, track, lastTransition, point } = createHarness();
    collapse();
    const hidden = lastTransition();
    if (exit) docking.dispose();
    else docking.setEnabled(false);
    expect(win.show).toHaveBeenCalledOnce();
    expect(win.visible).toBe(true);
    expect(lastTransition()).toMatchObject({ edge: null, hidden: false });
    expect(lastTransition().id).toBeGreaterThan(hidden.id);
    expect(vi.getTimerCount()).toBe(0);

    track();
    point(250, 260);
    docking.setEnabled(true);
    advance(SAMPLE_MS + SETTLE_MS);
    point(650, 260);
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: true });
    expect(lastTransition().id).toBeGreaterThan(hidden.id + 1);
  });

  it('尚未显示的窗口不触发收展，最后一个窗口销毁时释放状态和采样定时器', () => {
    const { win, point, advance, onDestroyed, docking, lastTransition } = createHarness(false);
    win.bounds.x = 8;
    advance(1000);
    expect(win.setBounds).not.toHaveBeenCalled();
    expect(win.webContents.send).not.toHaveBeenCalled();
    expect(win.webContents.setBackgroundThrottling).toHaveBeenCalledExactlyOnceWith(false);

    point(650, 260);
    win.visible = true;
    advance(SAMPLE_MS + SETTLE_MS);
    expect(lastTransition()).toMatchObject({ edge: 'left', hidden: true });
    expect(vi.getTimerCount()).toBe(2);
    win.destroyed = true;
    advance();
    expect(onDestroyed).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    docking.dispose();
  });

  it('接入相邻显示器后主动恢复隐藏窗口', () => {
    const { win, displays, collapse, advance, lastTransition } = createHarness();
    collapse();
    const bounds = { x: -1200, y: 0, width: 1200, height: 900 };
    displays.push({ id: 2, bounds, workArea: bounds });
    advance(400);
    expect(win.visible).toBe(true);
    expect(lastTransition()).toMatchObject({ edge: null, hidden: false });
  });

  it('禁用或无 DOM 时不采样；禁用不影响普通置顶操作', () => {
    const { win, docking, screen, advance } = createHarness(true, false);
    advance(1000);
    expect(screen.getCursorScreenPoint).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    docking.setPinned(NOTE_ID, true);
    expect(win.top).toBe(true);

    const withoutHost = new UtoolsDetachedWindowDocking();
    withoutHost.track(NOTE_ID, win as unknown as ReturnType<typeof utools.createBrowserWindow>, vi.fn());
    withoutHost.setEnabled(true);
    expect(vi.getTimerCount()).toBe(0);
    withoutHost.dispose();
  });
});
