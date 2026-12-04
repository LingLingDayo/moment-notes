import { describe, expect, it } from 'vitest';
import { nextDockExposure } from './dockExposure';

describe('贴边便签收展状态', () => {
  it('移出即收起，仅边缘目标可反向展开', () => {
    const outside = { type: 'pointer', inside: false, atEdge: false } as const;
    const inside = { type: 'pointer', inside: true, atEdge: false } as const;
    const nearEdge = { ...inside, atEdge: true };
    expect(nextDockExposure('expanded', outside)).toBe('collapsing');
    expect(nextDockExposure('collapsing', inside)).toBe('collapsing');
    expect(nextDockExposure('collapsed', inside)).toBe('collapsed');
    expect(nextDockExposure('collapsed', nearEdge)).toBe('expanding');
    expect(nextDockExposure('collapsing', nearEdge)).toBe('expanding');
    expect(nextDockExposure('expanding', outside)).toBe('collapsing');
  });

  it('置顶展开不可见窗口，回执确认后才结束动画', () => {
    expect(nextDockExposure('collapsed', { type: 'pin' })).toBe('expanding');
    expect(nextDockExposure('collapsing', { type: 'pin' })).toBe('expanding');
    expect(nextDockExposure('expanding', { type: 'animation-finished' })).toBe('expanded');
    expect(nextDockExposure('collapsing', { type: 'animation-finished' })).toBe('collapsed');
    expect(nextDockExposure('collapsed', { type: 'reset' })).toBe('expanded');
  });
});
