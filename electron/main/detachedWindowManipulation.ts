import type { BrowserWindow, Rectangle } from 'electron';

const WM_ENTERSIZEMOVE = 0x0231;
const WM_EXITSIZEMOVE = 0x0232;

interface ManipulationCallbacks {
  start: () => void;
  end: (moved: boolean) => void;
}

export const supportsDetachedWindowManipulation = (platform: typeof process.platform): boolean =>
  platform === 'win32';

export const observeDetachedWindowManipulation = (
  win: BrowserWindow,
  callbacks: ManipulationCallbacks,
  platform = process.platform
): (() => void) => {
  if (!supportsDetachedWindowManipulation(platform)) return () => undefined;

  let initialBounds: Rectangle | undefined;
  let attemptedMove = false;
  let pendingEnd: ReturnType<typeof globalThis.setImmediate> | undefined;
  let disposed = false;

  const cancelPendingEnd = () => {
    if (pendingEnd !== undefined) globalThis.clearImmediate(pendingEnd);
    pendingEnd = undefined;
  };

  const onStart = () => {
    cancelPendingEnd();
    if (initialBounds || disposed) return;
    initialBounds = win.getBounds();
    callbacks.start();
  };
  const onWillMove = () => {
    if (initialBounds) attemptedMove = true;
  };
  const onEnd = () => {
    if (!initialBounds || pendingEnd !== undefined) return;
    // Electron 处理完原生退出消息后才会应用最终边界，此前不能调用 setBounds 吸附。
    pendingEnd = globalThis.setImmediate(() => {
      pendingEnd = undefined;
      const start = initialBounds;
      const moved = attemptedMove;
      initialBounds = undefined;
      attemptedMove = false;
      if (!start || disposed || win.isDestroyed()) return;

      const end = win.getBounds();
      callbacks.end(moved && (end.x !== start.x || end.y !== start.y));
    });
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelPendingEnd();
    initialBounds = undefined;
    win.off('will-move', onWillMove);
    win.off('closed', dispose);
    if (!win.isDestroyed()) {
      win.unhookWindowMessage(WM_ENTERSIZEMOVE);
      win.unhookWindowMessage(WM_EXITSIZEMOVE);
    }
  };

  // 对整个系统移动/缩放循环暂停收起；即使用户按住鼠标不动，也没有超时猜测。
  win.hookWindowMessage(WM_ENTERSIZEMOVE, onStart);
  win.hookWindowMessage(WM_EXITSIZEMOVE, onEnd);
  win.on('will-move', onWillMove);
  win.once('closed', dispose);
  return dispose;
};
