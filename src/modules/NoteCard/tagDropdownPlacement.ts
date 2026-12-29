export const TAG_DROPDOWN_MAX_HEIGHT = 156;
export const TAG_DROPDOWN_MIN_HEIGHT = 40;
export const TAG_DROPDOWN_GAP = 4;
export const TAG_DROPDOWN_VIEWPORT_PADDING = 8;

const CLIPPING_OVERFLOW_VALUES = new Set(['auto', 'scroll', 'overlay', 'hidden', 'clip']);

export type TagDropdownPlacement = 'bottom' | 'top';

export interface VerticalRect {
  top: number;
  bottom: number;
}

export interface TagDropdownLayout {
  placement: TagDropdownPlacement;
  maxHeight: number;
}

export const resolveTagDropdownLayout = (input: {
  triggerRect: VerticalRect;
  boundaryRect: VerticalRect;
  preferredHeight?: number;
  gap?: number;
  padding?: number;
}): TagDropdownLayout => {
  const preferredHeight = input.preferredHeight ?? TAG_DROPDOWN_MAX_HEIGHT;
  const gap = input.gap ?? TAG_DROPDOWN_GAP;
  const padding = input.padding ?? TAG_DROPDOWN_VIEWPORT_PADDING;

  const availableBelow = Math.max(0, input.boundaryRect.bottom - input.triggerRect.bottom - gap - padding);
  const availableAbove = Math.max(0, input.triggerRect.top - input.boundaryRect.top - gap - padding);

  // 仅在下方不足以容纳期望高度且上方更宽敞时翻转，避免小幅空间变化导致上下抖动
  const placement: TagDropdownPlacement =
    availableBelow < preferredHeight && availableAbove > availableBelow ? 'top' : 'bottom';
  const available = placement === 'top' ? availableAbove : availableBelow;
  const maxHeight = Math.min(
    TAG_DROPDOWN_MAX_HEIGHT,
    Math.max(TAG_DROPDOWN_MIN_HEIGHT, Math.floor(available))
  );

  return { placement, maxHeight };
};

export const resolveVerticalBoundaryRect = (element: HTMLElement): VerticalRect => {
  if (typeof window === 'undefined') {
    return { top: 0, bottom: 0 };
  }

  let top = 0;
  let bottom = window.innerHeight;
  if (typeof window.getComputedStyle !== 'function') {
    return { top, bottom };
  }

  let parent = element.parentElement;
  while (parent) {
    const { overflowY } = window.getComputedStyle(parent);
    if (CLIPPING_OVERFLOW_VALUES.has(overflowY)) {
      const rect = parent.getBoundingClientRect();
      top = Math.max(top, rect.top);
      bottom = Math.min(bottom, rect.bottom);
    }
    parent = parent.parentElement;
  }

  return { top, bottom };
};
