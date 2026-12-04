import { EventEmitter } from 'node:events';
import type { BrowserWindow } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeDetachedWindowManipulation, supportsDetachedWindowManipulation } from './detachedWindowManipulation';

const WM_ENTERSIZEMOVE = 0x0231;
const WM_EXITSIZEMOVE = 0x0232;

const createWindow = (platform: typeof process.platform = 'win32') => {
  const win = Object.assign(new EventEmitter(), {
    destroyed: false,
    bounds: { x: 30, y: 30, width: 520, height: 640 },
    isDestroyed: () => win.destroyed,
    getBounds: () => ({ ...win.bounds }),
    hookWindowMessage: vi.fn((message: number, listener: () => void) => hooks.set(message, listener)),
    unhookWindowMessage: vi.fn((message: number) => hooks.delete(message))
  });
  const hooks = new Map<number, () => void>();
  const start = vi.fn();
  const end = vi.fn();
  const dispose = observeDetachedWindowManipulation(win as unknown as BrowserWindow, { start, end }, platform);
  return {
    win,
    start,
    end,
    dispose,
    enter: () => hooks.get(WM_ENTERSIZEMOVE)?.(),
    exit: () => hooks.get(WM_EXITSIZEMOVE)?.()
  };
};

describe('observeDetachedWindowManipulation', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for the native exit message and then reads the final position', () => {
    const { win, start, end, enter, exit } = createWindow();
    enter();
    expect(start).toHaveBeenCalledOnce();
    win.emit('will-move');
    win.bounds.x = 40;
    vi.advanceTimersByTime(600);
    expect(end).not.toHaveBeenCalled();

    exit();
    expect(end).not.toHaveBeenCalled();
    win.bounds.x = 48;
    vi.runAllTimers();
    expect(end).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('does not report a move when resize changes the window origin', () => {
    const { win, start, end, enter, exit } = createWindow();
    enter();
    win.emit('will-resize');
    win.bounds.x = 0;
    win.bounds.width = 550;
    exit();
    vi.runAllTimers();

    expect(start).toHaveBeenCalledOnce();
    expect(end).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('ignores programmatic moves and does not report a cancelled drag', () => {
    const { win, start, end, enter, exit } = createWindow();
    win.bounds.x = 20;
    win.emit('move');
    win.emit('moved');
    expect(start).not.toHaveBeenCalled();

    enter();
    win.emit('will-move');
    win.bounds.x = 10;
    win.bounds.x = 20;
    exit();
    vi.runAllTimers();
    expect(end).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('cancels the queued exit and unhooks messages on disposal', () => {
    const { win, dispose, end, enter, exit } = createWindow();
    enter();
    exit();
    dispose();
    dispose();
    vi.runAllTimers();

    expect(end).not.toHaveBeenCalled();
    expect(win.unhookWindowMessage.mock.calls).toEqual([[WM_ENTERSIZEMOVE], [WM_EXITSIZEMOVE]]);
    expect(win.listenerCount('will-move')).toBe(0);
    expect(win.listenerCount('closed')).toBe(0);
  });

  it('automatically clears pending work on native close', () => {
    const { win, end, enter, exit } = createWindow();
    enter();
    exit();
    win.destroyed = true;
    win.emit('closed');
    vi.runAllTimers();

    expect(end).not.toHaveBeenCalled();
    expect(win.listenerCount('will-move')).toBe(0);
    expect(win.unhookWindowMessage).not.toHaveBeenCalled();
  });

  it.each(['darwin', 'linux'] as const)('leaves window manipulation unchanged on %s', platform => {
    const { win, dispose } = createWindow(platform);
    expect(supportsDetachedWindowManipulation(platform)).toBe(false);
    expect(win.hookWindowMessage).not.toHaveBeenCalled();
    expect(win.listenerCount('will-move')).toBe(0);
    dispose();
  });
});
