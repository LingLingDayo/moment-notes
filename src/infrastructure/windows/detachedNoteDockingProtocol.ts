import type { DetachedDockTransition } from '../desktop/DesktopApi';

export const DETACHED_NOTE_DOCK_TRANSITION_CHANNEL = 'moment-notes:detached-note-dock-transition';
export const DETACHED_NOTE_DOCK_TRANSITION_FINISHED_CHANNEL = 'moment-notes:detached-note-dock-transition-finished';

export interface DetachedDockTransitionFinished {
  noteId: string;
  id: number;
}

const isTransitionId = (id: unknown): id is number =>
  typeof id === 'number' && Number.isSafeInteger(id) && id > 0;

export const parseDetachedDockTransition = (payload: unknown): DetachedDockTransition | null => {
  if (!payload || typeof payload !== 'object') return null;
  const { id, edge, hidden } = payload as Record<string, unknown>;
  if (!isTransitionId(id) || typeof hidden !== 'boolean') return null;
  if (edge === 'left' || edge === 'right' || edge === 'top' || (edge === null && !hidden)) {
    return { id, edge, hidden };
  }
  return null;
};

export const parseDetachedDockTransitionFinished = (payload: unknown): DetachedDockTransitionFinished | null => {
  if (!payload || typeof payload !== 'object') return null;
  const { noteId, id } = payload as Record<string, unknown>;
  return typeof noteId === 'string' && noteId.trim() && isTransitionId(id) ? { noteId, id } : null;
};
