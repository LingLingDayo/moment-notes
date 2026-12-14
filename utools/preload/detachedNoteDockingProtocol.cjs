// @ts-check
'use strict';

/** @param {unknown} id @returns {id is number} */
function isTransitionId(id) {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}

/** @param {unknown} payload */
function parseDetachedDockTransition(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const { id, edge, hidden } = /** @type {Record<string, unknown>} */ (payload);
  if (!isTransitionId(id) || typeof hidden !== 'boolean') return null;
  if (edge === 'left' || edge === 'right' || edge === 'top' || (edge === null && !hidden)) {
    return /** @type {const} */ ({ id, edge, hidden });
  }
  return null;
}

/** @param {unknown} payload */
function parseDetachedDockTransitionFinished(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const { noteId, id } = /** @type {Record<string, unknown>} */ (payload);
  return typeof noteId === 'string' && noteId && noteId.trim() === noteId && isTransitionId(id)
    ? { noteId, id }
    : null;
}

module.exports = { parseDetachedDockTransition, parseDetachedDockTransitionFinished };
