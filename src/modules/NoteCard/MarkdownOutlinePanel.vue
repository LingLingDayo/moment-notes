<script lang="ts" setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { PanelRightClose, PanelRightOpen, X } from '@lucide/vue';
import type { MarkdownOutlineItem } from '../../domain/markdown/markdownOutline';
import MarkdownOutlineList from './MarkdownOutlineList.vue';

const props = defineProps<{
  items: MarkdownOutlineItem[];
  activeIndex: number;
  isDocked: boolean;
  canDock: boolean;
  floatingOpen: boolean;
}>();

const emit = defineEmits<{
  (e: 'select', item: MarkdownOutlineItem): void;
  (e: 'toggle-dock'): void;
  (e: 'update:floatingOpen', value: boolean): void;
}>();

const railWrapperRef = ref<HTMLElement | null>(null);
const isHoverOpen = ref(false);
let hoverCloseTimer: ReturnType<typeof setTimeout> | null = null;

const showDocked = computed(() => props.isDocked && props.canDock);
const isFloatingVisible = computed(() => !showDocked.value && (props.floatingOpen || isHoverOpen.value));

const clearHoverTimer = () => {
  if (hoverCloseTimer !== null) {
    clearTimeout(hoverCloseTimer);
    hoverCloseTimer = null;
  }
};

const handleMouseEnter = () => {
  if (showDocked.value) return;
  clearHoverTimer();
  isHoverOpen.value = true;
};

const handleMouseLeave = () => {
  clearHoverTimer();
  hoverCloseTimer = setTimeout(() => {
    isHoverOpen.value = false;
  }, 160);
};

const handleSelectItem = (item: MarkdownOutlineItem) => {
  emit('select', item);
  if (!showDocked.value) {
    isHoverOpen.value = false;
    emit('update:floatingOpen', false);
  }
};

const closeFloating = () => {
  clearHoverTimer();
  isHoverOpen.value = false;
  emit('update:floatingOpen', false);
};

const handleDocumentClick = (e: MouseEvent) => {
  if (!props.floatingOpen || showDocked.value) return;
  const target = e.target as Node | null;
  if (railWrapperRef.value && target && !railWrapperRef.value.contains(target)) {
    emit('update:floatingOpen', false);
  }
};

watch(showDocked, docked => {
  if (docked) {
    closeFloating();
  }
});

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener('click', handleDocumentClick, true);
  }
});

onBeforeUnmount(() => {
  clearHoverTimer();
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', handleDocumentClick, true);
  }
});

const getRailBarWidth = (indentLevel: number): string => {
  const widths = [16, 12, 9, 7];
  return `${widths[Math.min(Math.max(indentLevel, 0), widths.length - 1)]}px`;
};
</script>

<template>
  <aside
    v-if="showDocked"
    class="markdown-outline-sidebar"
    aria-label="文档大纲"
    @click.stop
    @dblclick.stop
  >
    <div class="outline-panel-header">
      <div class="outline-header-title">
        <span>大纲</span>
        <span class="outline-count">{{ items.length }}</span>
      </div>
      <button
        type="button"
        class="outline-header-btn"
        aria-label="收起大纲"
        data-tooltip="收起大纲"
        @click.stop="emit('toggle-dock')"
      >
        <PanelRightClose class="outline-header-icon" />
      </button>
    </div>

    <MarkdownOutlineList
      class="outline-panel-body"
      :items="items"
      :active-index="activeIndex"
      @select="handleSelectItem"
    />
  </aside>

  <div
    v-else
    ref="railWrapperRef"
    class="markdown-outline-rail-wrapper"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
    @click.stop
    @dblclick.stop
  >
    <div class="markdown-outline-rail" aria-label="文档大纲导轨">
      <button
        v-for="item in items"
        :key="`rail-${item.index}-${item.line}`"
        type="button"
        class="rail-tick-btn"
        :class="{ active: item.index === activeIndex }"
        :aria-label="item.text"
        @mousedown.prevent
        @click.stop="handleSelectItem(item)"
      >
        <span
          class="rail-tick-bar"
          :style="{ width: getRailBarWidth(item.indentLevel) }"
        ></span>
      </button>
    </div>

    <Transition name="outline-float-fade">
      <div
        v-if="isFloatingVisible"
        class="markdown-outline-floating"
        role="region"
        aria-label="文档大纲浮层"
        @mouseenter="handleMouseEnter"
        @mouseleave="handleMouseLeave"
      >
        <div class="outline-panel-header">
          <div class="outline-header-title">
            <span>大纲</span>
            <span class="outline-count">{{ items.length }}</span>
          </div>
          <div class="outline-header-actions">
            <button
              v-if="canDock"
              type="button"
              class="outline-header-btn"
              aria-label="固定展开大纲"
              data-tooltip="固定展开大纲"
              @click.stop="emit('toggle-dock')"
            >
              <PanelRightOpen class="outline-header-icon" />
            </button>
            <button
              v-else-if="floatingOpen"
              type="button"
              class="outline-header-btn"
              aria-label="关闭大纲"
              data-tooltip="关闭大纲"
              @click.stop="closeFloating"
            >
              <X class="outline-header-icon" />
            </button>
          </div>
        </div>

        <MarkdownOutlineList
          class="outline-panel-body"
          :items="items"
          :active-index="activeIndex"
          @select="handleSelectItem"
        />
      </div>
    </Transition>
  </div>
</template>

<style lang="scss" scoped>
@use '@styles/variables' as *;

.markdown-outline-sidebar {
  width: 216px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--card-border);
  padding-left: 12px;
  margin-left: 12px;
  min-height: 0;

  .dark-theme & {
    border-left-color: var(--card-border-dark);
  }
}

.outline-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 2px 8px 4px;
  flex-shrink: 0;
}

.outline-header-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
  user-select: none;
}

.outline-count {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--text-muted);
}

.outline-header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.outline-header-btn {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  background: transparent;
  transition:
    background-color $transition-fast,
    color $transition-fast;

  &:hover {
    background: var(--card-btn-hover-bg);
    color: var(--card-btn-hover-color);
  }

  .outline-header-icon {
    width: 14px;
    height: 14px;
  }
}

.outline-panel-body {
  flex: 1;
}

.markdown-outline-rail-wrapper {
  position: relative;
  width: 24px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: 4px;
  min-height: 0;
}

.markdown-outline-rail {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 5px;
  width: 100%;
  max-height: 100%;
  padding: 8px 2px;
  overflow-y: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.rail-tick-btn {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  padding: 2px 0;
  background: transparent;
  cursor: pointer;

  &:hover .rail-tick-bar {
    opacity: 0.75;
    transform: scaleX(1.1);
  }

  &.active .rail-tick-bar {
    opacity: 1;
    background: var(--accent-color);
    height: 2.5px;
  }
}

.rail-tick-bar {
  display: block;
  height: 2px;
  border-radius: 2px;
  background: currentColor;
  opacity: 0.28;
  transform-origin: right center;
  transition:
    opacity $transition-fast,
    transform $transition-fast,
    background-color $transition-fast;
}

.markdown-outline-floating {
  position: absolute;
  top: 0;
  right: calc(100% + 6px);
  width: 224px;
  max-height: min(420px, 100%);
  display: flex;
  flex-direction: column;
  padding: 10px;
  border-radius: 12px;
  background: var(--popover-bg);
  border: 1px solid var(--popover-border);
  box-shadow: var(--popover-shadow);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  z-index: $z-index-popover;
}

.outline-float-fade-enter-active,
.outline-float-fade-leave-active {
  transition:
    opacity 0.16s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);
}

.outline-float-fade-enter-from,
.outline-float-fade-leave-to {
  opacity: 0;
  transform: translateX(8px) scale(0.97);
}
</style>
