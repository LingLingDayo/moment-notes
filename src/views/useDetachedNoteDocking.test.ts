import { afterEach, describe, expect, it, vi } from 'vitest';
import { onMounted, onUnmounted } from 'vue';
import type { DetachedDockTransition } from '../infrastructure/desktop/DesktopApi';
import { desktopBridge } from '../infrastructure/desktop/desktopBridge';
import { useDetachedNoteDocking } from './useDetachedNoteDocking';

vi.mock('vue', () => ({ onMounted: vi.fn(), onUnmounted: vi.fn() }));
vi.mock('../infrastructure/desktop/desktopBridge', () => ({
  desktopBridge: { onDetachedDockTransition: vi.fn(), finishDetachedDockTransition: vi.fn() }
}));

const setup = (reduceMotion = false, enabled = true) => {
  const unsubscribe = vi.fn();
  vi.mocked(desktopBridge.onDetachedDockTransition).mockReturnValue(unsubscribe);
  const style = { translate: '', opacity: '' };
  const animations: Array<{ finish: () => void; cancel: () => void }> = [];
  const animate = vi.fn(() => {
    let finish!: () => void;
    let reject!: () => void;
    const finished = new Promise<void>((resolve, fail) => {
      finish = resolve;
      reject = fail;
    });
    const cancel = vi.fn(reject);
    animations.push({ finish, cancel });
    return { finished, cancel };
  });
  let nextFrame = 0;
  const frames = new Map<number, () => void>();
  const paint = () => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach(callback => callback());
  };
  vi.stubGlobal('document', { body: { style, animate } });
  vi.stubGlobal('matchMedia', () => ({ matches: reduceMotion }));
  vi.stubGlobal('getComputedStyle', () => ({ translate: style.translate || 'none' }));
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));

  useDetachedNoteDocking(enabled);
  vi.mocked(onMounted).mock.lastCall?.[0]();
  const dispatch = (event: DetachedDockTransition) => {
    vi.mocked(desktopBridge.onDetachedDockTransition).mock.lastCall?.[0](event);
  };
  const unmount = () => { vi.mocked(onUnmounted).mock.lastCall?.[0](); };
  return { dispatch, unmount, unsubscribe, style, animate, animations, paint };
};

describe('独立悬浮便签渲染层收展', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('滑出结束并提交透明帧后回执，展开从偏移帧开始', async () => {
    const { dispatch, style, animate, animations, paint } = setup();
    dispatch({ id: 1, edge: 'right', hidden: true });
    expect(style.translate).toBe('100% 0');
    expect(style.opacity).toBe('');
    animations[0]!.finish();
    await Promise.resolve();
    expect(style.opacity).toBe('0');
    paint();
    expect(desktopBridge.finishDetachedDockTransition).not.toHaveBeenCalled();
    paint();
    expect(desktopBridge.finishDetachedDockTransition).toHaveBeenCalledExactlyOnceWith(1);

    dispatch({ id: 2, edge: 'right', hidden: false });
    expect(style.opacity).toBe('');
    expect(animate).toHaveBeenLastCalledWith(
      [{ translate: '100% 0' }, { translate: 'none' }], expect.any(Object)
    );
  });

  it('反向滑动或卸载时取消旧动画和帧回执', async () => {
    const { dispatch, unmount, unsubscribe, style, animations, paint } = setup();
    dispatch({ id: 1, edge: 'top', hidden: true });
    dispatch({ id: 2, edge: 'top', hidden: false });
    expect(animations[0]!.cancel).toHaveBeenCalledOnce();
    animations[1]!.finish();
    await Promise.resolve();
    paint();
    unmount();
    paint();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(style).toEqual({ translate: '', opacity: '' });
    expect(desktopBridge.finishDetachedDockTransition).not.toHaveBeenCalled();
  });

  it('尊重减少动效偏好，解除吸附时清除偏移和待发回执', () => {
    const { dispatch, style, animate, paint } = setup(true);
    dispatch({ id: 2, edge: 'left', hidden: true });
    expect(style).toEqual({ translate: '-100% 0', opacity: '0' });
    dispatch({ id: 3, edge: null, hidden: false });
    dispatch({ id: 1, edge: 'right', hidden: true });
    paint();
    paint();
    expect(style).toEqual({ translate: '', opacity: '' });
    expect(animate).not.toHaveBeenCalled();
    expect(desktopBridge.finishDetachedDockTransition).not.toHaveBeenCalled();
  });

  it('非桌面端不注册渲染层动画监听', () => {
    setup(false, false);
    expect(desktopBridge.onDetachedDockTransition).not.toHaveBeenCalled();
  });
});
