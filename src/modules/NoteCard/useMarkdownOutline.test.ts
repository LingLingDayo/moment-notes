import { describe, it, expect, vi } from 'vitest';
import { computed, ref } from 'vue';
import { extractMarkdownOutline } from '../../domain/markdown/markdownOutline';
import { useMarkdownOutline } from './useMarkdownOutline';

describe('useMarkdownOutline 定位与同步 Hook', () => {
  it('在无 DOM 的 Node 单测环境下初始化与清理不报错且无异常状态', () => {
    const content = ref('# 标题一\n\n正文\n\n## 标题二');
    const outlineItems = computed(() => extractMarkdownOutline(content.value));
    const isEditing = computed(() => false);

    const outline = useMarkdownOutline({
      outlineItems,
      isEditing,
      viewScrollRef: ref(null),
      editorScrollRef: ref(null),
      textareaRef: ref(null),
      getHeadingElements: () => [],
      getHeadingElement: () => null
    });

    expect(outline.activeOutlineIndex.value).toBe(0);

    content.value = '';
    expect(outline.activeOutlineIndex.value).toBe(-1);

    outline.dispose();
  });

  it('编辑态下 syncEditorActiveHeading 与 scrollToOutlineItem 正确更新激活索引与选区', () => {
    const src = '前言\n# 第一章\n正文\n## 第二节\n结尾';
    const outlineItems = computed(() => extractMarkdownOutline(src));
    const isEditing = computed(() => true);
    const focusMock = vi.fn();
    const setSelectionRangeMock = vi.fn();
    const scrollToMock = vi.fn();

    const fakeTextarea = {
      value: src,
      selectionStart: outlineItems.value[1].offset + 2,
      clientWidth: 400,
      scrollTop: 0,
      focus: focusMock,
      setSelectionRange: setSelectionRangeMock
    } as unknown as HTMLTextAreaElement;

    const fakeScrollHost = {
      scrollTop: 0,
      scrollTo: scrollToMock
    } as unknown as HTMLElement;

    const outline = useMarkdownOutline({
      outlineItems,
      isEditing,
      viewScrollRef: ref(null),
      editorScrollRef: ref(fakeScrollHost),
      textareaRef: ref(fakeTextarea),
      getHeadingElements: () => [],
      getHeadingElement: () => null
    });

    outline.syncEditorActiveHeading();
    expect(outline.activeOutlineIndex.value).toBe(1);

    outline.scrollToOutlineItem(outlineItems.value[0]);
    expect(outline.activeOutlineIndex.value).toBe(0);
    expect(scrollToMock).toHaveBeenCalledTimes(1);
    expect(focusMock).toHaveBeenCalledWith({ preventScroll: true });
    expect(setSelectionRangeMock).toHaveBeenCalledWith(
      outlineItems.value[0].offset,
      outlineItems.value[0].offset
    );

    outline.dispose();
  });

  it('浏览态下 scrollToOutlineItem 触发平滑滚动并高亮目标标题元素', () => {
    const outlineItems = computed(() => extractMarkdownOutline('# 标题一\n\n## 标题二'));
    const isEditing = computed(() => false);
    const scrollToMock = vi.fn();

    const fakeContainer = {
      scrollTop: 20,
      getBoundingClientRect: () => ({ top: 100 }),
      scrollTo: scrollToMock
    } as unknown as HTMLElement;

    const classSet = new Set<string>();
    const fakeHeadingEl = {
      getBoundingClientRect: () => ({ top: 340 }),
      classList: {
        add: (cls: string) => classSet.add(cls),
        remove: (cls: string) => classSet.delete(cls)
      }
    } as unknown as HTMLElement;

    const outline = useMarkdownOutline({
      outlineItems,
      isEditing,
      viewScrollRef: ref(fakeContainer),
      editorScrollRef: ref(null),
      textareaRef: ref(null),
      getHeadingElements: () => [fakeHeadingEl],
      getHeadingElement: (index) => (index === 1 ? fakeHeadingEl : null)
    });

    outline.scrollToOutlineItem(outlineItems.value[1]);

    expect(outline.activeOutlineIndex.value).toBe(1);
    expect(scrollToMock).toHaveBeenCalledWith({ top: 250, behavior: 'smooth' });
    expect(classSet.has('is-outline-target')).toBe(true);

    outline.dispose();
    expect(classSet.has('is-outline-target')).toBe(false);
  });
});
