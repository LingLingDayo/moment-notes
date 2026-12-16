<script lang="ts" setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { Note } from '@type';
import { useStickyNotesStore, COLOR_PRESETS } from '@stores/stickyNotes';
import { useShortcutStore } from '@stores/shortcutStore';
import { useUiStore } from '@stores/uiStore';
import NoteCardHeader from './NoteCardHeader.vue';
import NoteCardBody from './NoteCardBody.vue';
import NoteCardTagEditor from './NoteCardTagEditor.vue';
import NoteCardFooter from './NoteCardFooter.vue';
import { createSelectionAutoCopy } from './selectionAutoCopy';
import { createDoubleClickSelectionGuard } from './doubleClickSelection';
import { executeDoubleClickNoteAction } from '../../domain/noteInteractions/DoubleClickNoteActionRegistry';
import { resolveNoteDoubleClickAction } from '../../domain/noteInteractions/resolveNoteDoubleClickAction';
import { resolveDoubleClickPasteText } from '../../domain/noteInteractions/resolveDoubleClickPasteText';
import {
  extractMarkdownOutline,
  type MarkdownOutlineItem
} from '../../domain/markdown/markdownOutline';
import {
  canPinNoteInCategory,
  isNotePinnedInCategory
} from '../../domain/notes/noteAlgorithms';

const props = withDefaults(
  defineProps<{
    note: Note;
    isFullScreen?: boolean;
    isImmersiveFullScreen?: boolean;
  }>(),
  {
    isFullScreen: false,
    isImmersiveFullScreen: false
  }
);

const store = useStickyNotesStore();
const shortcutStore = useShortcutStore();
const uiStore = useUiStore();

// 是否处于编辑模式
const isEditing = ref(false);
const editTitle = ref(props.note.title || '');
const editContent = ref(props.note.content);
const editTags = ref<string[]>([]);

// 子组件 Ref 引用
const cardRef = ref<HTMLElement | null>(null);
const bodyRef = ref<InstanceType<typeof NoteCardBody> | null>(null);
const tagEditorRef = ref<InstanceType<typeof NoteCardTagEditor> | null>(null);
const footerRef = ref<InstanceType<typeof NoteCardFooter> | null>(null);

// Markdown 大纲状态
const activeOutlineIndex = ref(-1);
const canDockOutline = ref(false);
const floatingOutlineOpen = ref(false);

const outlineItems = computed<MarkdownOutlineItem[]>(() => {
  if (props.note.type !== 'markdown') return [];
  const source = isEditing.value ? editContent.value : props.note.content;
  return extractMarkdownOutline(source);
});

const isFullscreenOutlineExpanded = computed(() => {
  return canDockOutline.value ? uiStore.markdownOutlineExpanded : floatingOutlineOpen.value;
});

const handleToggleOutlineDock = () => {
  uiStore.setMarkdownOutlineExpanded(!uiStore.markdownOutlineExpanded);
};

const handleToggleFullscreenOutline = () => {
  if (canDockOutline.value) {
    handleToggleOutlineDock();
  } else {
    floatingOutlineOpen.value = !floatingOutlineOpen.value;
  }
};

const handleSelectOutline = (item: MarkdownOutlineItem) => {
  bodyRef.value?.scrollToOutlineItem(item);
};

// 是否有处于激活状态的下拉面板 (如颜色选择、分类移动等)
const hasActivePopover = ref(false);
const handlePopoverStateChange = (isOpen: boolean) => {
  hasActivePopover.value = isOpen;
};

// 获取当前便签颜色的样式配置
const colorStyle = computed(() => {
  const preset = COLOR_PRESETS[props.note.color] || COLOR_PRESETS.yellow;
  return {
    '--card-bg': preset.lightBg,
    '--card-border': preset.lightBorder,
    '--card-text': preset.lightText,
    '--card-bg-dark': preset.darkBg,
    '--card-border-dark': preset.darkBorder,
    '--card-text-dark': preset.darkText,
    '--card-btn-hover-bg': preset.lightBtnHoverBg,
    '--card-btn-hover-color': preset.lightBtnHoverColor,
    '--card-btn-hover-bg-dark': preset.darkBtnHoverBg,
    '--card-btn-hover-color-dark': preset.darkBtnHoverColor
  };
});

// 进入编辑模式
const enterEditMode = () => {
  // 与卡片上的编辑按钮保持一致，回收站便签不允许进入编辑
  if (props.note.isDeleted) return;

  if (!props.isFullScreen && store.defaultEditMode === 'fullscreen') {
    store.editingNoteId = props.note.id;
    store.openedFullscreenForEditNoteId = props.note.id;
    store.openNotePreview(props.note.id);
    return;
  }
  isEditing.value = true;
  editTitle.value = props.note.title || '';
  editContent.value = props.note.content;
  editTags.value = props.note.tags ? [...props.note.tags] : [];
  if (store.editingNoteId === props.note.id) {
    store.editingNoteId = null;
  }
};

// 保存编辑
const saveEdit = () => {
  if (!store.allNotes.some(n => n.id === props.note.id)) {
    isEditing.value = false;
    return;
  }

  tagEditorRef.value?.addTag();

  const titleChanged = editTitle.value.trim() !== (props.note.title || '').trim();
  const contentChanged = editContent.value !== props.note.content;
  const originalTags = props.note.tags || [];
  const tagsChanged =
    editTags.value.length !== originalTags.length ||
    !editTags.value.every((t, i) => t === originalTags[i]);

  if (titleChanged || contentChanged || tagsChanged) {
    store.updateNote(props.note.id, {
      title: editTitle.value.trim(),
      content: editContent.value,
      tags: [...editTags.value]
    });
  } else {
    store.markNoteAsSaved?.(props.note.id);
  }

  isEditing.value = false;

  if (store.openedFullscreenForEditNoteId === props.note.id) {
    store.closeNotePreview();
  }
};

// 取消编辑
const cancelEdit = () => {
  const isNew = store.isNewlyCreatedNote?.(props.note.id);
  isEditing.value = false;
  editTitle.value = props.note.title || '';
  editContent.value = props.note.content;
  editTags.value = [];

  if (store.openedFullscreenForEditNoteId === props.note.id) {
    store.closeNotePreview();
  }

  if (isNew) {
    store.discardNewNote?.(props.note.id);
  }
};

// 切换全屏显示/收起 (若处于编辑状态则先保存当前编辑)
const handleTogglePreview = () => {
  const wasOpenedForEdit = store.openedFullscreenForEditNoteId === props.note.id;
  if (isEditing.value) {
    saveEdit();
  }
  if (!wasOpenedForEdit) {
    store.toggleNotePreview(props.note.id);
  }
};

const selectionAutoCopy = createSelectionAutoCopy({
  getContainer: () => cardRef.value,
  isEnabled: () => store.enableAutoCopySelection && !isEditing.value && !props.note.isDeleted,
  onCopied: () => store.updateNoteLastUsed(props.note.id)
});

const handleSelectionChange = selectionAutoCopy.handleSelectionChange;

const doubleClickSelection = createDoubleClickSelectionGuard({
  getContainer: () => cardRef.value,
  canBlockNativeSelection: () => !isEditing.value
});

const handleCardMousedown = doubleClickSelection.handleMousedown;

const handleDoubleClick = (event: MouseEvent) => {
  if (isEditing.value) return;

  const textToPaste = resolveDoubleClickPasteText(
    doubleClickSelection.consumeSelectionBeforeGesture(),
    props.note.content
  );

  const action = resolveNoteDoubleClickAction(event, {
    defaultAction: uiStore.doubleClickNoteAction,
    ctrlAction: uiStore.ctrlDoubleClickNoteAction
  });

  executeDoubleClickNoteAction(action, {
    copyAndPaste: () => {
      // 撤销可能挂起的划词复制并清除残留选区，保证剪贴板最终是本次要粘贴的文本
      selectionAutoCopy.suppressDoubleClickSelection();
      return store.handlePasteNote(textToPaste, props.note.id);
    },
    enterEdit: enterEditMode,
    openFullscreen: handleTogglePreview,
    deleteNote: () => store.deleteNote(props.note.id)
  });
};

const canPinInCurrentCategory = computed(() =>
  canPinNoteInCategory(props.note, store.currentCategoryId)
);

const isPinnedInCurrentCategory = computed(() =>
  isNotePinnedInCategory(props.note, store.currentCategoryId)
);

// 切换置顶（仅在当前便签所属分组内生效）
const togglePin = () => {
  if (!canPinInCurrentCategory.value) return;
  const nextPinned = !isPinnedInCurrentCategory.value;
  store.updateNote(
    props.note.id,
    {
      isPinned: nextPinned
    },
    false
  );
  store.showToast(nextPinned ? '便签已置顶' : '取消置顶');
};

// 拖拽相关事件
const isDragTriggered = ref(false);

const handleGlobalMouseUp = () => {
  isDragTriggered.value = false;
};

const handleHandleMouseEnter = () => {
  if (
    store.sortMode !== 'custom' ||
    isEditing.value ||
    props.note.isDeleted ||
    store.currentCategoryId === 'recent'
  ) return;
  isDragTriggered.value = true;
};

const handleHandleMouseLeave = () => {
  if (store.draggedNoteId === props.note.id) return;
  isDragTriggered.value = false;
};

const handleDragStart = (e: DragEvent) => {
  if (store.sortMode !== 'custom' || isEditing.value || props.note.isDeleted || !isDragTriggered.value) {
    e.preventDefault();
    return;
  }
  store.draggedNoteId = props.note.id;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', props.note.id);
  }
};

const handleDragOver = (e: DragEvent) => {
  if (store.sortMode !== 'custom') return;
  const draggedId = store.draggedNoteId;
  if (!draggedId || draggedId === props.note.id) return;
  if (e.clientX === 0 && e.clientY === 0) return;

  const dragIndex = store.filteredNotes.findIndex(n => n.id === draggedId);
  const hoverIndex = store.filteredNotes.findIndex(n => n.id === props.note.id);
  if (dragIndex === -1 || hoverIndex === -1) return;

  if (!cardRef.value) return;
  const targetRect = cardRef.value.getBoundingClientRect();

  const draggedElement = document.querySelector('.note-card.dragging');
  if (!draggedElement) return;
  const draggedRect = draggedElement.getBoundingClientRect();

  const isSameRow = Math.abs(draggedRect.top - targetRect.top) < 20;

  let shouldSwap = false;
  if (isSameRow) {
    if (dragIndex < hoverIndex) {
      shouldSwap = e.clientX > targetRect.left + targetRect.width / 2;
    } else {
      shouldSwap = e.clientX < targetRect.left + targetRect.width / 2;
    }
  } else {
    if (dragIndex < hoverIndex) {
      shouldSwap = e.clientY > targetRect.top + targetRect.height / 2;
    } else {
      shouldSwap = e.clientY < targetRect.top + targetRect.height / 2;
    }
  }

  if (shouldSwap) {
    store.moveNote(draggedId, props.note.id);
  }
};

const handleDragEnd = () => {
  store.draggedNoteId = null;
  isDragTriggered.value = false;
};

const handleDrop = (e: DragEvent) => {
  e.preventDefault();
  store.draggedNoteId = null;
  isDragTriggered.value = false;
};

// 鼠标移出卡片时，自动关闭已打开的选择面板
const handleMouseLeave = () => {
  footerRef.value?.closePopovers();
};

// 点击卡片其他区域时，马上收起已打开的选择面板
const handleCardClick = (event: MouseEvent) => {
  const target = event.target as HTMLElement;
  if (target && !target.closest('.base-popover-wrapper') && !target.closest('.action-popover-wrapper')) {
    footerRef.value?.closePopovers();
  }
};

let mousedownTarget: Node | null = null;

const handleMousedown = (event: MouseEvent) => {
  mousedownTarget = event.target as Node;
};

const handleClickOutside = (event: MouseEvent) => {
  if (!isEditing.value || !cardRef.value) return;

  const clickTarget = event.target as Node;
  const isMousedownInside = cardRef.value.contains(mousedownTarget);
  const isClickInside = cardRef.value.contains(clickTarget);

  if (!isMousedownInside && !isClickInside) {
    saveEdit();
  }
};

const handleEditingKeydown = (e: KeyboardEvent) => {
  if (!isEditing.value || shortcutStore.isRecording) return;

  const keyString = shortcutStore.getEventKeyString(e);
  if (!keyString) return;

  const matched = shortcutStore.shortcuts.find(s => s.currentKey === keyString);
  if (!matched) return;

  if (matched.id === 'saveEdit') {
    e.preventDefault();
    e.stopPropagation();
    saveEdit();
  } else if (matched.id === 'cancelEdit') {
    e.preventDefault();
    e.stopPropagation();
    if (!footerRef.value?.closePopoversIfOpen() && !tagEditorRef.value?.closeDropdownIfOpen()) {
      if (floatingOutlineOpen.value) {
        floatingOutlineOpen.value = false;
      } else {
        cancelEdit();
      }
    }
  }
};

watch(isEditing, editing => {
  if (editing) {
    nextTick(() => {
      document.addEventListener('mousedown', handleMousedown, true);
      document.addEventListener('click', handleClickOutside, true);
      document.addEventListener('keydown', handleEditingKeydown);
    });
  } else {
    document.removeEventListener('mousedown', handleMousedown, true);
    document.removeEventListener('click', handleClickOutside, true);
    document.removeEventListener('keydown', handleEditingKeydown);
    mousedownTarget = null;
  }
});

onBeforeUnmount(() => {
  selectionAutoCopy.dispose();
  if (isEditing.value) {
    saveEdit();
  }
  document.removeEventListener('mousedown', handleMousedown, true);
  document.removeEventListener('click', handleClickOutside, true);
  document.removeEventListener('keydown', handleEditingKeydown);
  window.removeEventListener('mouseup', handleGlobalMouseUp);
  document.removeEventListener('selectionchange', handleSelectionChange);
});

const cardMaxHeightStyle = computed(() => {
  return {
    '--card-max-height': `${store.noteMaxHeight}px`
  };
});

onMounted(() => {
  window.addEventListener('mouseup', handleGlobalMouseUp);
  document.addEventListener('selectionchange', handleSelectionChange);
  if (store.editingNoteId === props.note.id) {
    enterEditMode();
  }
});
</script>

<template>
  <div
    ref="cardRef"
    class="note-card"
    :class="{
      pinned: isPinnedInCurrentCategory,
      editing: isEditing,
      dragging: store.draggedNoteId === note.id,
      'is-in-trash': note.isDeleted,
      'has-active-popover': hasActivePopover,
      'show-header-actions-on-hover': uiStore.noteHeaderActionsMode === 'hover',
      'enable-hover-anim': store.enableHoverAnimation && !isFullScreen,
      'is-full-screen': isFullScreen,
      'is-immersive-full-screen': isFullScreen && isImmersiveFullScreen
    }"
    :style="[colorStyle, cardMaxHeightStyle]"
    :draggable="store.sortMode === 'custom' && !isEditing && !note.isDeleted && isDragTriggered"
    @dblclick="handleDoubleClick"
    @mousedown.capture="handleCardMousedown"
    @dragstart="handleDragStart"
    @dragover.prevent="handleDragOver"
    @dragend="handleDragEnd"
    @drop="handleDrop"
    @mouseleave="handleMouseLeave"
    @click.capture="handleCardClick"
  >
    <!-- 拖拽手柄区域 -->
    <div
      v-if="store.sortMode === 'custom' && !isEditing && !note.isDeleted && !isFullScreen"
      class="note-drag-handle"
      data-tooltip="按住拖动调整位置"
      @mouseenter="handleHandleMouseEnter"
      @mouseleave="handleHandleMouseLeave"
      @dblclick.stop
    ></div>

    <NoteCardHeader
      v-model:title="editTitle"
      :note="note"
      :is-editing="isEditing"
      :is-full-screen="isFullScreen"
      :is-immersive-full-screen="isFullScreen && isImmersiveFullScreen"
      :can-pin="canPinInCurrentCategory"
      :is-pinned="isPinnedInCurrentCategory"
      @toggle-pin="togglePin"
      @enter-edit="enterEditMode"
      @save-edit="saveEdit"
      @cancel-edit="cancelEdit"
      @toggle-preview="handleTogglePreview"
    />

    <NoteCardBody
      ref="bodyRef"
      v-model:content="editContent"
      v-model:floating-outline-open="floatingOutlineOpen"
      :note="note"
      :is-editing="isEditing"
      :is-full-screen="isFullScreen"
      :outline-items="outlineItems"
      :is-outline-docked="uiStore.markdownOutlineExpanded"
      @cancel-edit="cancelEdit"
      @save-edit="saveEdit"
      @toggle-outline-dock="handleToggleOutlineDock"
      @active-outline-change="activeOutlineIndex = $event"
      @can-dock-change="canDockOutline = $event"
    />

    <NoteCardTagEditor
      v-if="isEditing"
      ref="tagEditorRef"
      v-model:tags="editTags"
      @save-edit="saveEdit"
      @cancel-edit="cancelEdit"
    />

    <NoteCardFooter
      ref="footerRef"
      :note="note"
      :is-editing="isEditing"
      :outline-items="outlineItems"
      :active-outline-index="activeOutlineIndex"
      :is-full-screen="isFullScreen"
      :is-outline-expanded="isFullscreenOutlineExpanded"
      @save-edit="saveEdit"
      @cancel-edit="cancelEdit"
      @popover-state-change="handlePopoverStateChange"
      @select-outline="handleSelectOutline"
      @toggle-fullscreen-outline="handleToggleFullscreenOutline"
    />
  </div>
</template>

<style lang="scss" scoped src="./NoteCard.scss"></style>
