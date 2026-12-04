import type { DetachedDockTransition } from '../desktop/DesktopApi';
import { desktopBridge } from '../desktop/desktopBridge';
import type { RuntimePlatform } from '../platform/platform';

interface DetachedNoteDockingBridge {
  subscribe: (listener: (transition: DetachedDockTransition) => void) => () => void;
  finish: (id: number) => void;
}

export const resolveDetachedNoteDockingBridge = (
  platform: RuntimePlatform,
  noteId: string | null
): DetachedNoteDockingBridge | null => {
  if (platform === 'electron') {
    return {
      subscribe: desktopBridge.onDetachedDockTransition,
      finish: desktopBridge.finishDetachedDockTransition
    };
  }
  if (platform !== 'utools' || !noteId || typeof window === 'undefined') return null;

  const service = window.services?.detachedNote;
  if (!service?.onDockTransition || !service.finishDockTransition) return null;
  return {
    subscribe: listener => service.onDockTransition(listener),
    finish: id => service.finishDockTransition(noteId, id)
  };
};
