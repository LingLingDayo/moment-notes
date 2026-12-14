import channels from '../../../utools/preload/channels.json';

export const { DETACHED_NOTE_DOCK_TRANSITION_CHANNEL } = channels;

export interface DetachedDockTransitionFinished {
  noteId: string;
  id: number;
}
