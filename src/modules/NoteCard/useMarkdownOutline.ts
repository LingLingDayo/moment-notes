import { ref, watch, onBeforeUnmount, getCurrentInstance, type Ref, type ComputedRef } from 'vue';
import {
  resolveActiveOutlineIndex,
  resolveActiveOutlineIndexByOffset,
  type MarkdownOutlineItem
} from '../../domain/markdown/markdownOutline';

export interface UseMarkdownOutlineOptions {
  outlineItems: ComputedRef<MarkdownOutlineItem[]>;
  isEditing: ComputedRef<boolean>;
  viewScrollRef: Ref<HTMLElement | null>;
  editorScrollRef: Ref<HTMLElement | null>;
  textareaRef: Ref<HTMLTextAreaElement | null>;
  getHeadingElements: () => HTMLElement[];
  getHeadingElement: (index: number) => HTMLElement | null;
}

const OUTLINE_HIGHLIGHT_CLASS = 'is-outline-target';
const OUTLINE_HIGHLIGHT_DURATION_MS = 1200;
const MANUAL_SCROLL_LOCK_MS = 500;

function measureTextareaOffsetY(textarea: HTMLTextAreaElement, offset: number): number {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 0;

  const computed = window.getComputedStyle(textarea);
  const mirror = document.createElement('div');

  mirror.style.position = 'fixed';
  mirror.style.top = '-9999px';
  mirror.style.left = '-9999px';
  mirror.style.visibility = 'hidden';
  mirror.style.pointerEvents = 'none';
  mirror.style.boxSizing = computed.boxSizing;
  mirror.style.width = `${textarea.clientWidth}px`;
  mirror.style.paddingTop = computed.paddingTop;
  mirror.style.paddingRight = computed.paddingRight;
  mirror.style.paddingBottom = '0px';
  mirror.style.paddingLeft = computed.paddingLeft;
  mirror.style.borderTopWidth = computed.borderTopWidth;
  mirror.style.borderRightWidth = computed.borderRightWidth;
  mirror.style.borderBottomWidth = '0px';
  mirror.style.borderLeftWidth = computed.borderLeftWidth;
  mirror.style.borderStyle = computed.borderStyle;
  mirror.style.fontFamily = computed.fontFamily;
  mirror.style.fontSize = computed.fontSize;
  mirror.style.fontWeight = computed.fontWeight;
  mirror.style.fontStyle = computed.fontStyle;
  mirror.style.lineHeight = computed.lineHeight;
  mirror.style.letterSpacing = computed.letterSpacing;
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordBreak = computed.wordBreak;
  mirror.style.overflowWrap = computed.overflowWrap;

  const prefix = textarea.value.slice(0, Math.max(0, offset));
  mirror.textContent = prefix;
  const marker = document.createElement('span');
  marker.textContent = '\u200b';
  mirror.appendChild(marker);

  document.body.appendChild(mirror);
  try {
    const markerTop = marker.offsetTop;
    const paddingTop = Number.parseFloat(computed.paddingTop) || 0;
    return Math.max(0, markerTop - paddingTop);
  } finally {
    document.body.removeChild(mirror);
  }
}

export function useMarkdownOutline(options: UseMarkdownOutlineOptions) {
  const activeOutlineIndex = ref<number>(options.outlineItems.value.length > 0 ? 0 : -1);

  let scrollRafId: number | null = null;
  let highlightTimerId: ReturnType<typeof setTimeout> | null = null;
  let highlightedEl: HTMLElement | null = null;
  let manualScrollLockUntil = 0;

  const clearHighlight = () => {
    if (highlightTimerId !== null) {
      clearTimeout(highlightTimerId);
      highlightTimerId = null;
    }
    if (highlightedEl) {
      highlightedEl.classList.remove(OUTLINE_HIGHLIGHT_CLASS);
      highlightedEl = null;
    }
  };

  const applyHeadingHighlight = (el: HTMLElement) => {
    clearHighlight();
    highlightedEl = el;
    el.classList.add(OUTLINE_HIGHLIGHT_CLASS);
    highlightTimerId = setTimeout(() => {
      clearHighlight();
    }, OUTLINE_HIGHLIGHT_DURATION_MS);
  };

  const clampActiveIndex = () => {
    const items = options.outlineItems.value;
    if (items.length === 0) {
      activeOutlineIndex.value = -1;
      return;
    }
    if (activeOutlineIndex.value < 0 || activeOutlineIndex.value >= items.length) {
      activeOutlineIndex.value = 0;
    }
  };

  watch(options.outlineItems, clampActiveIndex, { immediate: true, flush: 'sync' });

  const syncViewActiveHeading = () => {
    const container = options.viewScrollRef.value;
    const items = options.outlineItems.value;
    if (!container || items.length === 0) return;

    const headingEls = options.getHeadingElements();
    if (headingEls.length === 0) return;

    const containerRect = container.getBoundingClientRect();
    const headingOffsets = headingEls.map(el => {
      const rect = el.getBoundingClientRect();
      return rect.top - containerRect.top + container.scrollTop;
    });

    const nextIndex = resolveActiveOutlineIndex(headingOffsets, container.scrollTop);
    if (nextIndex !== -1) {
      activeOutlineIndex.value = nextIndex;
    }
  };

  const handleViewScroll = () => {
    if (Date.now() < manualScrollLockUntil) return;
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      syncViewActiveHeading();
      return;
    }
    if (scrollRafId !== null) return;
    scrollRafId = window.requestAnimationFrame(() => {
      scrollRafId = null;
      syncViewActiveHeading();
    });
  };

  const syncEditorActiveHeading = () => {
    const items = options.outlineItems.value;
    if (items.length === 0) {
      activeOutlineIndex.value = -1;
      return;
    }
    const cursorOffset = options.textareaRef.value?.selectionStart ?? 0;
    activeOutlineIndex.value = resolveActiveOutlineIndexByOffset(items, cursorOffset);
  };

  const scrollToOutlineItem = (item: MarkdownOutlineItem) => {
    activeOutlineIndex.value = item.index;

    if (options.isEditing.value) {
      const textarea = options.textareaRef.value;
      if (!textarea) return;

      const targetY = measureTextareaOffsetY(textarea, item.offset);
      const scrollHost = options.editorScrollRef.value || textarea;
      const top = Math.max(0, targetY - 12);
      if (typeof scrollHost.scrollTo === 'function') {
        scrollHost.scrollTo({ top, behavior: 'smooth' });
      } else {
        scrollHost.scrollTop = top;
      }

      if (typeof textarea.focus === 'function') {
        textarea.focus({ preventScroll: true });
      }
      if (typeof textarea.setSelectionRange === 'function') {
        textarea.setSelectionRange(item.offset, item.offset);
      }
      return;
    }

    const container = options.viewScrollRef.value;
    const headingEl = options.getHeadingElement(item.index);
    if (!container || !headingEl) return;

    const containerRect = container.getBoundingClientRect();
    const headingRect = headingEl.getBoundingClientRect();
    const targetTop = Math.max(0, headingRect.top - containerRect.top + container.scrollTop - 10);

    manualScrollLockUntil = Date.now() + MANUAL_SCROLL_LOCK_MS;
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else {
      container.scrollTop = targetTop;
    }
    applyHeadingHighlight(headingEl);
  };

  const dispose = () => {
    clearHighlight();
    if (scrollRafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(scrollRafId);
      scrollRafId = null;
    }
  };

  if (getCurrentInstance()) {
    onBeforeUnmount(dispose);
  }

  return {
    activeOutlineIndex,
    handleViewScroll,
    syncViewActiveHeading,
    syncEditorActiveHeading,
    scrollToOutlineItem,
    dispose
  };
}
