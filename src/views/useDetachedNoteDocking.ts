import { onMounted, onUnmounted } from 'vue';
import type { DockEdge } from '../domain/window/edgeDocking';
import type { DetachedDockTransition } from '../infrastructure/desktop/DesktopApi';
import type { RuntimePlatform } from '../infrastructure/platform/platform';
import { resolveDetachedNoteDockingBridge } from '../infrastructure/windows/detachedNoteDockingBridge';

const SLIDE_DURATION_MS = 165;
const SLIDE_EASING = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
const EXPANDED_TRANSFORM = 'translate3d(0, 0, 0)';
const EDGE_TRANSFORM: Record<DockEdge, string> = {
  left: 'translate3d(-100%, 0, 0)',
  right: 'translate3d(100%, 0, 0)',
  top: 'translate3d(0, -100%, 0)'
};

export const useDetachedNoteDocking = (platform: RuntimePlatform, noteId: string | null): void => {
  const bridge = resolveDetachedNoteDockingBridge(platform, noteId);
  if (!bridge) return;
  let animation: Animation | undefined;
  let frame: number | undefined;
  let activeId = 0;
  let unsubscribe: (() => void) | undefined;

  const stop = () => {
    animation?.cancel();
    animation = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  };

  const slide = ({ id, edge, hidden }: DetachedDockTransition) => {
    if (id <= activeId) return;
    activeId = id;
    // 图片预览和全局提示挂载在 body，必须与便签一起移出视口。
    const body = document.body;
    if (!edge) {
      stop();
      body.style.transform = '';
      body.style.opacity = '';
      return;
    }

    const edgeTransform = EDGE_TRANSFORM[edge];
    const defaultStart = hidden ? EXPANDED_TRANSFORM : edgeTransform;
    // 仅动画中途折返时读取当前帧；完全隐藏后从当前吸附边重新入场。
    const from = animation && body.style.opacity !== '0' ? getComputedStyle(body).transform : defaultStart;
    stop();
    const target = hidden ? edgeTransform : EXPANDED_TRANSFORM;
    body.style.transform = target;
    body.style.opacity = '';
    const finish = () => {
      if (activeId !== id) return;
      animation = undefined;
      if (hidden) body.style.opacity = '0';
      // 等完全透明的一帧先交给合成器，再让主进程隐藏原生窗口。
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          frame = undefined;
          bridge.finish(id);
        });
      });
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    animation = body.animate([{ transform: from }, { transform: target }], {
      duration: SLIDE_DURATION_MS,
      easing: SLIDE_EASING,
      fill: 'backwards'
    });
    void animation.finished.then(finish, () => undefined);
  };

  onMounted(() => { unsubscribe = bridge.subscribe(slide); });
  onUnmounted(() => {
    unsubscribe?.();
    activeId++;
    stop();
    document.body.style.transform = '';
    document.body.style.opacity = '';
  });
};
