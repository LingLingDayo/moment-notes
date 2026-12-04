export const DETACHED_NOTE_VIEW = 'detached-note';

export const readDetachedNoteId = (search: string): string | null => {
  const params = new URLSearchParams(search);
  if (params.get('view') !== DETACHED_NOTE_VIEW) return null;
  return params.get('noteId')?.trim() || null;
};
