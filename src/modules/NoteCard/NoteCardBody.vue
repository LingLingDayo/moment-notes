<script lang="ts" setup>
import { ref, watch, nextTick, computed, onMounted, onBeforeUnmount } from 'vue';
import { Note } from '@type';
import { useStickyNotesStore } from '@stores/stickyNotes';
import { useShortcutStore } from '@stores/shortcutStore';
import { copyTextToClipboard } from '../../infrastructure/platform/hostBridge';
import { useNoteTagMeasure } from '@utils/useNoteTagMeasure';
import { useNoteImageUpload } from '@utils/useNoteImageUpload';
import type { MarkdownOutlineItem } from '../../domain/markdown/markdownOutline';
import MarkdownRenderer from './MarkdownRenderer.vue';
import MarkdownOutlinePanel from './MarkdownOutlinePanel.vue';
import { fitEditorTextarea } from './noteEditorScroll';
import { useMarkdownOutline } from './useMarkdownOutline';

const OUTLINE_DOCK_MIN_WIDTH = 640;

const props = withDefaults(
  defineProps<{
    note: Note;
    isEditing: boolean;
    isFullScreen?: boolean;
    outlineItems?: MarkdownOutlineItem[];
    isOutlineDocked?: boolean;
    floatingOutlineOpen?: boolean;
  }>(),
  {
    isFullScreen: false,
    outlineItems: () => [],
    isOutlineDocked: false,
    floatingOutlineOpen: false
  }
);

const content = defineModel<string>('content', { default: '' });

const emit = defineEmits<{
  (e: 'cancel-edit'): void;
  (e: 'save-edit'): void;
  (e: 'toggle-outline-dock'): void;
  (e: 'update:floatingOutlineOpen', value: boolean): void;
  (e: 'active-outline-change', index: number): void;
  (e: 'can-dock-change', canDock: boolean): void;
}>();

const store = useStickyNotesStore();
const shortcutStore = useShortcutStore();

const cardBodyRef = ref<HTMLElement | null>(null);
const viewScrollRef = ref<HTMLElement | null>(null);
const editorScrollRef = ref<HTMLElement | null>(null);
const contentInputRef = ref<HTMLTextAreaElement | null>(null);
const markdownRendererRef = ref<InstanceType<typeof MarkdownRenderer> | null>(null);
const canDockOutline = ref(false);

let bodyResizeObserver: ResizeObserver | null = null;

const updateDockCapability = (width: number) => {
  const next = width >= OUTLINE_DOCK_MIN_WIDTH;
  if (canDockOutline.value !== next) {
    canDockOutline.value = next;
    emit('can-dock-change', next);
  }
};

const showFullscreenOutline = computed(() => {
  return props.isFullScreen && props.note.type === 'markdown' && props.outlineItems.length > 0;
});

const {
  activeOutlineIndex,
  handleViewScroll,
  syncEditorActiveHeading,
  scrollToOutlineItem
} = useMarkdownOutline({
  outlineItems: computed(() => props.outlineItems),
  isEditing: computed(() => props.isEditing),
  viewScrollRef,
  editorScrollRef,
  textareaRef: contentInputRef,
  getHeadingElements: () => markdownRendererRef.value?.getHeadingElements() ?? [],
  getHeadingElement: index => markdownRendererRef.value?.getHeadingElement(index) ?? null
});

watch(
  activeOutlineIndex,
  val => {
    emit('active-outline-change', val);
  },
  { immediate: true }
);

const handleKeyDown = (e: KeyboardEvent) => {
  const keyString = shortcutStore.getEventKeyString(e);
  if (!keyString) return;

  const matched = shortcutStore.shortcuts.find(s => s.currentKey === keyString);
  if (matched) {
    if (matched.id === 'saveEdit') {
      e.preventDefault();
      e.stopPropagation();
      emit('save-edit');
    } else if (matched.id === 'cancelEdit') {
      e.preventDefault();
      e.stopPropagation();
      emit('cancel-edit');
    }
  }
};

// 复制标签逻辑
const copyTag = async (tag: string) => {
  try {
    await copyTextToClipboard(tag);
    store.showToast(`已复制标签: ${tag}`, 'success');
  } catch (err) {
    console.error('Failed to copy tag:', err);
    store.showToast('复制失败', 'error');
  }
};

const adjustTextareaHeight = () => {
  if (contentInputRef.value && editorScrollRef.value) {
    fitEditorTextarea(contentInputRef.value, editorScrollRef.value);
  }
};

watch(editorScrollRef, (editor, _, onCleanup) => {
  if (!editor || typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(adjustTextareaHeight);
  observer.observe(editor);
  onCleanup(() => observer.disconnect());
});

const handleTextareaInput = () => {
  adjustTextareaHeight();
  syncEditorActiveHeading();
};

// 图片粘贴与拖拽上传 Hook
const {
  isDraggingOver,
  handlePaste,
  handleDragOver,
  handleDragLeave,
  handleDrop
} = useNoteImageUpload({
  content,
  textareaRef: contentInputRef,
  note: computed(() => props.note),
  showToast: (msg, type) => store.showToast(msg, type),
  setNoteType: type => store.updateNote(props.note.id, { type }),
  onContentChange: () => nextTick(adjustTextareaHeight)
});

// 提取的标签溢出测量 Hook
const {
  measureContainerRef,
  measureEllipsisRef,
  visibleTags,
  hasMore,
  allTagsText,
  calculateVisibleTags
} = useNoteTagMeasure(() => props.note);

// 监听编辑状态
watch(
  () => props.isEditing,
  async newVal => {
    if (newVal) {
      await nextTick();
      contentInputRef.value?.focus();
      adjustTextareaHeight();
      syncEditorActiveHeading();
    } else {
      // 退出编辑时强制重新计算一次
      calculateVisibleTags(true);
    }
  }
);

onMounted(() => {
  if (cardBodyRef.value) {
    updateDockCapability(cardBodyRef.value.clientWidth);
    if (typeof ResizeObserver !== 'undefined') {
      bodyResizeObserver = new ResizeObserver(entries => {
        for (const entry of entries) {
          updateDockCapability(entry.contentRect.width);
        }
      });
      bodyResizeObserver.observe(cardBodyRef.value);
    }
  }
});

onBeforeUnmount(() => {
  bodyResizeObserver?.disconnect();
  bodyResizeObserver = null;
});

defineExpose({
  scrollToOutlineItem
});
</script>

<template>
  <div
    ref="cardBodyRef"
    class="card-body"
    :class="{ 'is-view-mode': !isEditing, 'is-full-screen': isFullScreen }"
  >
    <div class="card-body-main">
      <div v-if="isEditing" ref="editorScrollRef" class="card-body-editor-scroll">
        <textarea
          ref="contentInputRef"
          v-model="content"
          :placeholder="note.type === 'markdown' ? '输入 Markdown 源码，支持粘贴/拖放图片...' : '写点什么...'"
          class="content-textarea"
          :class="{ 'is-full-screen': isFullScreen, 'is-dragging-over': isDraggingOver }"
          @keydown="handleKeyDown"
          @input="handleTextareaInput"
          @keyup="syncEditorActiveHeading"
          @click="syncEditorActiveHeading"
          @select="syncEditorActiveHeading"
          @paste="handlePaste"
          @dragover="handleDragOver"
          @dragleave="handleDragLeave"
          @drop="handleDrop"
        ></textarea>
      </div>
      <template v-else>
        <div ref="viewScrollRef" class="card-body-content" @scroll.passive="handleViewScroll">
          <!-- Markdown 类型便签渲染 -->
          <MarkdownRenderer
            v-if="note.type === 'markdown' && note.content"
            ref="markdownRendererRef"
            :content="note.content"
          />
          <!-- 默认纯文本便签渲染 -->
          <pre v-else class="card-content">{{
            note.content || (note.isDeleted ? '无内容' : '双击粘贴，点击右上角编辑...')
          }}</pre>
        </div>
        <!-- 便签标签展示 -->
        <div v-if="note.tags && note.tags.length > 0" class="note-tags-list">
          <span
            v-for="tag in visibleTags"
            :key="tag"
            class="note-tag-badge"
            :data-tooltip="tag"
            @click.stop="copyTag(tag)"
          >
            <span v-if="store.prefixTagWithHash" class="tag-prefix">#</span>
            <span class="tag-text">{{ tag }}</span>
          </span>
          <span v-if="hasMore" class="note-tag-badge more" :data-tooltip="allTagsText">···</span>
        </div>
        <!-- 隐藏的便签标签测量区域 -->
        <div
          v-if="note.tags && note.tags.length > 0"
          ref="measureContainerRef"
          class="note-tags-list-measure"
        >
          <span v-for="tag in note.tags" :key="'measure-' + tag" class="note-tag-badge">
            <span v-if="store.prefixTagWithHash" class="tag-prefix">#</span>
            <span class="tag-text">{{ tag }}</span>
          </span>
          <span ref="measureEllipsisRef" class="note-tag-badge more">···</span>
        </div>
      </template>
    </div>

    <MarkdownOutlinePanel
      v-if="showFullscreenOutline"
      :items="outlineItems"
      :active-index="activeOutlineIndex"
      :is-docked="isOutlineDocked"
      :can-dock="canDockOutline"
      :floating-open="floatingOutlineOpen"
      @select="scrollToOutlineItem"
      @toggle-dock="emit('toggle-outline-dock')"
      @update:floating-open="emit('update:floatingOutlineOpen', $event)"
    />
  </div>
</template>

<style lang="scss" scoped src="./NoteCardBody.scss"></style>
