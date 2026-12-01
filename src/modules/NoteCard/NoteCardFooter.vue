<script lang="ts" setup>
import { ref, computed, watch } from 'vue';
import { Copy, Trash2, RotateCcw, Folder } from '@lucide/vue';
import { Note, NoteType } from '@type';
import { useStickyNotesStore } from '@stores/stickyNotes';
import { copyTextToClipboard } from '../../infrastructure/platform/hostBridge';
import { formatDate } from '@utils/date';
import { getContainerSelectedText } from '@utils/selection';
import NoteColorPickerPopover from './NoteColorPickerPopover.vue';
import NoteCategoryPickerPopover from './NoteCategoryPickerPopover.vue';
import NoteFormatPickerPopover from './NoteFormatPickerPopover.vue';
import NoteOutlinePopover from './NoteOutlinePopover.vue';
import { resolveFooterToolbarState } from './noteCardFooterToolbar';
import type { MarkdownOutlineItem } from '../../domain/markdown/markdownOutline';

const props = withDefaults(
  defineProps<{
    note: Note;
    isEditing: boolean;
    outlineItems?: MarkdownOutlineItem[];
    activeOutlineIndex?: number;
    isFullScreen?: boolean;
    isOutlineExpanded?: boolean;
  }>(),
  {
    outlineItems: () => [],
    activeOutlineIndex: -1,
    isFullScreen: false,
    isOutlineExpanded: false
  }
);

const emit = defineEmits<{
  (e: 'save-edit'): void;
  (e: 'cancel-edit'): void;
  (e: 'popover-state-change', isOpen: boolean): void;
  (e: 'select-outline', item: MarkdownOutlineItem): void;
  (e: 'toggle-fullscreen-outline'): void;
}>();

const store = useStickyNotesStore();

// 是否显示颜色选择面板
const showColorPicker = ref(false);
// 是否显示移动分类面板
const showFolderPicker = ref(false);
// 是否显示格式切换面板
const showFormatPicker = ref(false);
// 是否显示文档大纲面板
const showOutlinePicker = ref(false);

const closePopovers = () => {
  showColorPicker.value = false;
  showFolderPicker.value = false;
  showFormatPicker.value = false;
  showOutlinePicker.value = false;
};

const hasActivePopover = computed(() => {
  return (
    showColorPicker.value ||
    showFolderPicker.value ||
    showFormatPicker.value ||
    showOutlinePicker.value
  );
});

const closePopoversIfOpen = (): boolean => {
  if (!hasActivePopover.value) return false;
  closePopovers();
  return true;
};

const togglePopover = (target: 'color' | 'folder' | 'format' | 'outline') => {
  const nextColor = target === 'color' ? !showColorPicker.value : false;
  const nextFolder = target === 'folder' ? !showFolderPicker.value : false;
  const nextFormat = target === 'format' ? !showFormatPicker.value : false;
  const nextOutline = target === 'outline' ? !showOutlinePicker.value : false;
  showColorPicker.value = nextColor;
  showFolderPicker.value = nextFolder;
  showFormatPicker.value = nextFormat;
  showOutlinePicker.value = nextOutline;
};

const handleOutlineToggle = () => {
  if (props.isFullScreen) {
    closePopovers();
    emit('toggle-fullscreen-outline');
    return;
  }
  togglePopover('outline');
};

const toolbarState = computed(() =>
  resolveFooterToolbarState({
    isEditing: props.isEditing,
    isDeleted: props.note.isDeleted,
    currentCategoryId: store.currentCategoryId,
    hasOutline: props.note.type === 'markdown' && props.outlineItems.length > 0
  })
);

watch(hasActivePopover, (isOpen) => {
  emit('popover-state-change', isOpen);
});

watch(
  () => props.isEditing,
  () => {
    closePopovers();
  }
);

// 暴露 closePopovers 与 closePopoversIfOpen 方法给父组件调用
defineExpose({
  closePopovers,
  closePopoversIfOpen
});

// 格式化时间显示
const formattedTime = computed(() => {
  return formatDate(new Date(props.note.updatedAt), store.dateFormat || 'YYYY.MM.DD HH:mm');
});

// 获取原分组名称
const originalCategoryName = computed(() => {
  if (props.note.categoryId === 'uncategorized') {
    return '全部便签';
  }
  const cat = store.categories.find(c => c.id === props.note.categoryId);
  return cat ? cat.name : '全部便签';
});

// 复制便签内容逻辑 (支持划词选中复制与全量复制)
const copyNoteContent = async (e?: MouseEvent) => {
  try {
    let textToCopy = props.note.content;
    let isSelectedText = false;

    if (e && e.currentTarget) {
      const cardEl = (e.currentTarget as HTMLElement).closest('.note-card') as HTMLElement;
      const selectedText = getContainerSelectedText(cardEl);
      if (selectedText) {
        textToCopy = selectedText;
        isSelectedText = true;
      }
    }

    if (!textToCopy.trim()) {
      store.showToast('便签内容为空，无法复制', 'warning');
      return;
    }

    await copyTextToClipboard(textToCopy);
    store.showToast(isSelectedText ? '已复制选中内容' : '已复制便签内容', 'success');
    store.updateNoteLastUsed(props.note.id);
  } catch (err) {
    console.error('Failed to copy:', err);
    store.showToast('复制失败', 'error');
  }
};

// 更改颜色
const changeColor = (colorName: string) => {
  store.updateNote(props.note.id, { color: colorName }, false);
  showColorPicker.value = false;
};

// 移动分类
const moveCategory = (catId: string) => {
  store.updateNote(props.note.id, { categoryId: catId }, false);
  showFolderPicker.value = false;
  const cat = store.categories.find(c => c.id === catId);
  store.showToast(`已移至分类 "${cat?.name || '全部便签'}"`);
};

// 切换便签格式/类型
const changeNoteType = (type: NoteType) => {
  store.updateNote(props.note.id, { type }, false);
  showFormatPicker.value = false;
  store.showToast(type === 'markdown' ? '已切换为 Markdown 格式' : '已切换为纯文本格式');
};

// 删除便签
const deleteSelf = async () => {
  if (store.skipDeleteConfirm) {
    store.deleteNote(props.note.id);
    return;
  }
  const ok = await store.askConfirm(
    props.note.isDeleted ? '确认彻底删除' : '确认删除便签',
    props.note.isDeleted
      ? '确定要彻底删除这张便签吗？此操作不可逆，数据将永久丢失。'
      : '确定要删除这张便签吗？该便签将被移动到最近删除，随时可以恢复。'
  );
  if (ok) {
    store.deleteNote(props.note.id);
  }
};
</script>

<template>
  <!-- 卡片底部信息及悬浮工具栏 (浏览态 / 编辑态共用) -->
  <div
    :class="[
      isEditing ? 'edit-footer' : 'card-footer',
      { 'has-active-popover': hasActivePopover }
    ]"
    @click.stop
  >
    <div
      v-if="!isEditing"
      class="card-meta-info"
      :data-tooltip="`更新时间: ${formattedTime} · 总字数: ${note.content.length} 字`"
    >
      {{ formattedTime }} · {{ note.content.length }} 字
    </div>

    <!-- 垃圾箱中卡片的专属操作栏：永久显示 -->
    <div v-if="!isEditing && note.isDeleted" class="card-actions is-deleted-actions">
      <!-- 原分组 -->
      <button class="action-btn" :data-tooltip="`原分组: ${originalCategoryName}`">
        <Folder class="action-icon" />
      </button>

      <!-- 复制 -->
      <button class="action-btn" data-tooltip="复制内容" @click="copyNoteContent">
        <Copy class="action-icon" />
      </button>

      <!-- 恢复 -->
      <button class="action-btn" data-tooltip="恢复便签" @click="store.restoreNote(note.id)">
        <RotateCcw class="action-icon" />
      </button>

      <!-- 彻底删除 -->
      <button class="action-btn delete" data-tooltip="彻底删除" @click="deleteSelf">
        <Trash2 class="action-icon" />
      </button>
    </div>

    <!-- 正常卡片操作栏（编辑态下常驻显示在左下角，并按规则隐藏非编辑态操作） -->
    <div
      v-else
      class="card-actions"
      :class="{
        'is-editing-actions': isEditing,
        'has-active-popover': hasActivePopover
      }"
    >
      <!-- 分组 -->
      <button
        v-if="toolbarState.showCategoryBadge"
        class="action-btn"
        :data-tooltip="`分组: ${originalCategoryName}`"
      >
        <Folder class="action-icon" />
      </button>

      <!-- 换色调色盘 -->
      <NoteColorPickerPopover
        v-if="toolbarState.showColorPicker"
        v-model:is-open="showColorPicker"
        :current-color="note.color"
        :align="toolbarState.popoverAlign"
        @select-color="changeColor"
        @toggle="togglePopover('color')"
      />

      <!-- 移动分类 -->
      <NoteCategoryPickerPopover
        v-if="toolbarState.showCategoryPicker"
        v-model:is-open="showFolderPicker"
        :current-category-id="note.categoryId"
        :categories="store.orderedCategories"
        :align="toolbarState.popoverAlign"
        @select-category="moveCategory"
        @toggle="togglePopover('folder')"
      />

      <!-- 便签格式/切换按钮及其下拉小弹窗 -->
      <NoteFormatPickerPopover
        v-if="toolbarState.showFormatPicker"
        v-model:is-open="showFormatPicker"
        :note-type="note.type"
        :align="toolbarState.popoverAlign"
        @select-type="changeNoteType"
        @toggle="togglePopover('format')"
      />

      <!-- Markdown 文档大纲按钮 / 浮层 -->
      <NoteOutlinePopover
        v-if="toolbarState.showOutline"
        v-model:is-open="showOutlinePicker"
        :items="outlineItems"
        :active-index="activeOutlineIndex"
        :is-full-screen="isFullScreen"
        :is-outline-expanded="isOutlineExpanded"
        :align="toolbarState.popoverAlign"
        @toggle="handleOutlineToggle"
        @select="emit('select-outline', $event)"
      />

      <!-- 复制 -->
      <button
        v-if="toolbarState.showCopy"
        class="action-btn"
        data-tooltip="复制便签 (划词可复制局部)"
        @click="copyNoteContent"
      >
        <Copy class="action-icon" />
      </button>

      <!-- 删除便签 -->
      <button
        v-if="toolbarState.showDelete"
        class="action-btn delete"
        data-tooltip="删除便签"
        @click="deleteSelf"
      >
        <Trash2 class="action-icon" />
      </button>
    </div>

    <!-- 编辑态右下角的保存/取消按钮 -->
    <div v-if="isEditing" class="edit-actions">
      <button class="edit-btn cancel" @click="emit('cancel-edit')">
        取消
      </button>
      <button class="edit-btn save" @click="emit('save-edit')">
        保存
      </button>
    </div>
  </div>
</template>

<style lang="scss" scoped src="./NoteCardFooter.scss"></style>
