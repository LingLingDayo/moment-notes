import { onMounted, onUnmounted } from 'vue';
import type { DockEdge } from '../domain/window/edgeDocking';
import type { DetachedDockTransition } from '../infrastructure/desktop/DesktopApi';
import { desktopBridge } from '../infrastructure/desktop/desktopBridge';

const SLIDE_DURATION_MS = 165;
const SLIDE_EASING = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
const EDGE_OFFSET: Record<DockEdge, string> = {
  left: '-100% 0',
  right: '100% 0',
  top: '0 -100%'
};

export const useDetachedNoteDocking = (enabled: boolean): void => {
  if (!enabled) return;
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
    const from = getComputedStyle(body).translate;
    stop();
    body.style.opacity = '';
    if (!edge) {
      body.style.translate = '';
      return;
    }

    const target = hidden ? EDGE_OFFSET[edge] : 'none';
    body.style.translate = target;
    const finish = () => {
      if (activeId !== id) return;
      animation = undefined;
      if (hidden) body.style.opacity = '0';
      // 等完全透明的一帧先交给合成器，再让主进程隐藏原生窗口。
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          frame = undefined;
          desktopBridge.finishDetachedDockTransition(id);
        });
      });
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    animation = body.animate([{ translate: from }, { translate: target }], {
      duration: SLIDE_DURATION_MS,
      easing: SLIDE_EASING
    });
    void animation.finished.then(finish, () => undefined);
  };

  onMounted(() => { unsubscribe = desktopBridge.onDetachedDockTransition(slide); });
  onUnmounted(() => {
    unsubscribe?.();
    stop();
    document.body.style.translate = '';
    document.body.style.opacity = '';
  });
};
