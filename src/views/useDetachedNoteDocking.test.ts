import { afterEach, describe, expect, it, vi } from 'vitest';
import { onMounted, onUnmounted } from 'vue';
import type { DetachedDockTransition } from '../infrastructure/desktop/DesktopApi';
import { desktopBridge } from '../infrastructure/desktop/desktopBridge';
import type { RuntimePlatform } from '../infrastructure/platform/platform';
import { useDetachedNoteDocking } from './useDetachedNoteDocking';

vi.mock('vue', () => ({ onMounted: vi.fn(), onUnmounted: vi.fn() }));
vi.mock('../infrastructure/desktop/desktopBridge', () => ({
  desktopBridge: { onDetachedDockTransition: vi.fn(), finishDetachedDockTransition: vi.fn() }
}));

const setup = (reduceMotion = false, platform: RuntimePlatform = 'electron', noteId: string | null = 'note-1') => {
  const unsubscribe = vi.fn();
  vi.mocked(desktopBridge.onDetachedDockTransition).mockReturnValue(unsubscribe);
  const utoolsService = {
    onDockTransition: vi.fn<(listener: (event: DetachedDockTransition) => void) => () => void>(() => unsubscribe),
    finishDockTransition: vi.fn()
  };
  if (platform === 'utools') {
    vi.stubGlobal('window', { services: { detachedNote: utoolsService } });
  }
  const style = { transform: '', opacity: '' };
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
  const getTransform = vi.fn(() => 'none');
  vi.stubGlobal('getComputedStyle', () => ({ transform: getTransform() }));
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));

  useDetachedNoteDocking(platform, noteId);
  vi.mocked(onMounted).mock.lastCall?.[0]();
  const dispatch = (event: DetachedDockTransition) => {
    const subscribe = platform === 'utools' ? utoolsService.onDockTransition : vi.mocked(desktopBridge.onDetachedDockTransition);
    subscribe.mock.lastCall?.[0](event);
  };
  const unmount = () => { vi.mocked(onUnmounted).mock.lastCall?.[0](); };
  return { dispatch, unmount, unsubscribe, style, animate, animations, paint, getTransform, utoolsService };
};

const EXPANDED_TRANSFORM = 'translate3d(0, 0, 0)';

describe('独立悬浮便签渲染层收展', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each([
    ['left', 'translate3d(-100%, 0, 0)'],
    ['right', 'translate3d(100%, 0, 0)'],
    ['top', 'translate3d(0, -100%, 0)']
  ] as const)('沿 %s 双向滑动，提交透明末帧后才回执', async (edge, offset) => {
    const { dispatch, style, animate, animations, paint, getTransform } = setup();
    dispatch({ id: 1, edge, hidden: true });
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: EXPANDED_TRANSFORM }, { transform: offset }], expect.any(Object)
    );
    expect(style.transform).toBe(offset);
    expect(style.opacity).toBe('');
    animations[0]!.finish();
    await Promise.resolve();
    expect(style.opacity).toBe('0');
    paint();
    expect(desktopBridge.finishDetachedDockTransition).not.toHaveBeenCalled();
    paint();
    expect(desktopBridge.finishDetachedDockTransition).toHaveBeenCalledExactlyOnceWith(1);

    dispatch({ id: 2, edge, hidden: false });
    expect(style.opacity).toBe('');
    expect(style.transform).toBe(EXPANDED_TRANSFORM);
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: offset }, { transform: EXPANDED_TRANSFORM }], expect.objectContaining({ fill: 'backwards' })
    );
    expect(getTransform).not.toHaveBeenCalled();
  });

  it('透明末帧尚未回执时也从当前吸附边展开', async () => {
    const { dispatch, animate, animations, paint } = setup();
    dispatch({ id: 1, edge: 'right', hidden: true });
    animations[0]!.finish();
    await Promise.resolve();
    paint();
    dispatch({ id: 2, edge: 'top', hidden: false });
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: 'translate3d(0, -100%, 0)' }, { transform: EXPANDED_TRANSFORM }], expect.any(Object)
    );
    paint();
    expect(desktopBridge.finishDetachedDockTransition).not.toHaveBeenCalled();
  });

  it('反向滑动或卸载时取消旧动画和帧回执', async () => {
    const { dispatch, unmount, unsubscribe, style, animate, animations, paint, getTransform } = setup();
    const halfway = 'matrix(1, 0, 0, 1, 0, -120)';
    dispatch({ id: 1, edge: 'top', hidden: true });
    getTransform.mockReturnValue(halfway);
    dispatch({ id: 2, edge: 'top', hidden: false });
    expect(animations[0]!.cancel).toHaveBeenCalledOnce();
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: halfway }, { transform: EXPANDED_TRANSFORM }], expect.any(Object)
    );
    animations[1]!.finish();
    await Promise.resolve();
    paint();
    unmount();
    paint();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(style).toEqual({ transform: '', opacity: '' });
    expect(desktopBridge.finishDetachedDockTransition).not.toHaveBeenCalled();
  });

  it('尊重减少动效偏好，解除吸附时清除偏移和待发回执', () => {
    const { dispatch, style, animate, paint } = setup(true);
    dispatch({ id: 2, edge: 'left', hidden: true });
    expect(style).toEqual({ transform: 'translate3d(-100%, 0, 0)', opacity: '0' });
    dispatch({ id: 3, edge: 'left', hidden: false });
    expect(style).toEqual({ transform: EXPANDED_TRANSFORM, opacity: '' });
    dispatch({ id: 4, edge: null, hidden: false });
    dispatch({ id: 1, edge: 'right', hidden: true });
    paint();
    paint();
    expect(style).toEqual({ transform: '', opacity: '' });
    expect(animate).not.toHaveBeenCalled();
    expect(desktopBridge.finishDetachedDockTransition).not.toHaveBeenCalled();
  });

  it('uTools 使用同一动画，并在透明帧提交后回执便签 ID 和过渡序号', async () => {
    const { dispatch, style, animate, animations, paint, unmount, unsubscribe, utoolsService } = setup(false, 'utools');
    const offscreen = 'translate3d(100%, 0, 0)';
    dispatch({ id: 8, edge: 'right', hidden: true });
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: EXPANDED_TRANSFORM }, { transform: offscreen }], expect.any(Object)
    );
    animations[0]!.finish();
    await Promise.resolve();
    expect(style.opacity).toBe('0');
    paint();
    expect(utoolsService.finishDockTransition).not.toHaveBeenCalled();
    paint();
    expect(utoolsService.finishDockTransition).toHaveBeenCalledExactlyOnceWith('note-1', 8);

    dispatch({ id: 9, edge: 'right', hidden: false });
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: offscreen }, { transform: EXPANDED_TRANSFORM }], expect.any(Object)
    );
    expect(desktopBridge.onDetachedDockTransition).not.toHaveBeenCalled();
    expect(desktopBridge.finishDetachedDockTransition).not.toHaveBeenCalled();
    unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('uTools 缺少便签 ID 时不注册动画监听', () => {
    const { utoolsService } = setup(false, 'utools', null);
    expect(utoolsService.onDockTransition).not.toHaveBeenCalled();
  });

  it('浏览器端不注册渲染层动画监听', () => {
    setup(false, 'browser');
    expect(desktopBridge.onDetachedDockTransition).not.toHaveBeenCalled();
  });
});
