import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  resolveTagDropdownLayout,
  resolveVerticalBoundaryRect,
  TAG_DROPDOWN_MAX_HEIGHT,
  TAG_DROPDOWN_MIN_HEIGHT
} from './tagDropdownPlacement';

describe('tagDropdownPlacement', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('下方空间充足时默认向下展开并保持最大高度', () => {
    const layout = resolveTagDropdownLayout({
      triggerRect: { top: 120, bottom: 142 },
      boundaryRect: { top: 0, bottom: 800 }
    });

    expect(layout).toEqual({
      placement: 'bottom',
      maxHeight: TAG_DROPDOWN_MAX_HEIGHT
    });
  });

  it('悬浮便签或全屏便签贴近底部时自动向上展开', () => {
    const layout = resolveTagDropdownLayout({
      triggerRect: { top: 560, bottom: 582 },
      boundaryRect: { top: 0, bottom: 640 }
    });

    expect(layout).toEqual({
      placement: 'top',
      maxHeight: TAG_DROPDOWN_MAX_HEIGHT
    });
  });

  it('上下空间都不足时选择更大一侧并限制最大高度', () => {
    expect(
      resolveTagDropdownLayout({
        triggerRect: { top: 122, bottom: 144 },
        boundaryRect: { top: 0, bottom: 220 }
      })
    ).toEqual({
      placement: 'top',
      maxHeight: 110
    });

    expect(
      resolveTagDropdownLayout({
        triggerRect: { top: 62, bottom: 84 },
        boundaryRect: { top: 0, bottom: 200 }
      })
    ).toEqual({
      placement: 'bottom',
      maxHeight: 104
    });
  });

  it('可用空间极小时保留最小可滚动高度', () => {
    expect(
      resolveTagDropdownLayout({
        triggerRect: { top: 18, bottom: 40 },
        boundaryRect: { top: 0, bottom: 60 }
      })
    ).toEqual({
      placement: 'bottom',
      maxHeight: TAG_DROPDOWN_MIN_HEIGHT
    });
  });

  it('无 DOM 的 Node 环境下安全返回零高度边界', () => {
    const dummy = {} as HTMLElement;
    expect(resolveVerticalBoundaryRect(dummy)).toEqual({ top: 0, bottom: 0 });
  });

  it('与包含 overflow-y: auto / overlay / hidden 的祖先边界求交集', () => {
    const outer = {
      parentElement: null,
      getBoundingClientRect: () => ({ top: 40, bottom: 700 })
    };
    const scroller = {
      parentElement: outer,
      getBoundingClientRect: () => ({ top: 80, bottom: 620 })
    };
    const visible = {
      parentElement: scroller,
      getBoundingClientRect: () => ({ top: 0, bottom: 900 })
    };
    const trigger = {
      parentElement: visible
    } as unknown as HTMLElement;

    const styles = new Map<unknown, { overflowY: string }>([
      [visible, { overflowY: 'visible' }],
      [scroller, { overflowY: 'overlay' }],
      [outer, { overflowY: 'hidden' }]
    ]);

    vi.stubGlobal('window', {
      innerHeight: 650,
      getComputedStyle: (el: unknown) => styles.get(el) ?? { overflowY: 'visible' }
    });

    expect(resolveVerticalBoundaryRect(trigger)).toEqual({ top: 80, bottom: 620 });
  });
});
