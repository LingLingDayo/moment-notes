import { describe, expect, it } from 'vitest';
import { parseDetachedDockTransition, parseDetachedDockTransitionFinished } from '../../../utools/preload/detachedNoteDockingProtocol.cjs';

describe('uTools 便签收展消息', () => {
  it.each(['left', 'right', 'top', null])('允许有效的 %s 方向和解除偏移指令', edge => {
    const transition = { id: 1, edge, hidden: edge !== null };
    expect(parseDetachedDockTransition(transition)).toEqual(transition);
  });

  it('拒绝无效方向、无效序号和不相容的置空指令', () => {
    expect(parseDetachedDockTransition({ id: 1, edge: 'bottom', hidden: true })).toBeNull();
    expect(parseDetachedDockTransition({ id: 1, edge: null, hidden: true })).toBeNull();
    expect(parseDetachedDockTransition({ id: '1', edge: 'left', hidden: true })).toBeNull();
    expect(parseDetachedDockTransition({ id: 1, edge: 'left', hidden: 0 })).toBeNull();
  });

  it('只接收有效便签 ID 及正整数序号的回执', () => {
    expect(parseDetachedDockTransitionFinished({ noteId: 'note-1', id: 42 })).toEqual({ noteId: 'note-1', id: 42 });
    expect(parseDetachedDockTransitionFinished({ noteId: ' ', id: 42 })).toBeNull();
    expect(parseDetachedDockTransitionFinished({ noteId: 'note-1', id: 0 })).toBeNull();
    expect(parseDetachedDockTransitionFinished({ noteId: 'note-1', id: Infinity })).toBeNull();
  });
});
