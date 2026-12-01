<script lang="ts" setup>
import { computed, ref, watch, nextTick, onMounted } from 'vue';
import DOMPurify from 'dompurify';
import { openImagePreview } from '@utils/imageHandler';
import { isAssetUrl, extractAssetId } from '@utils/imageProcessing';
import { resolveAssetImagesInContainer } from '@utils/useAssetImages';
import { renderMarkdownCached, renderMarkdownHtml } from './markdownHelper';
import { openExternalUrl } from '../../infrastructure/platform/hostBridge';

const props = defineProps<{
  content: string;
}>();

const containerRef = ref<HTMLElement | null>(null);

// 采用占位透明 SVG，避免渲染原生破损图片图标 (保持 64x64 正方形规格)
const ASSET_IMAGE_PLACEHOLDER =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="64" height="64"%3E%3C/svg%3E';

// 解析并过滤 html（接入 LRU 缓存，避免重复 AST 解析与 DOMPurify 净化损耗）
const renderedHtml = computed(() => {
  if (!props.content) return '';
  return renderMarkdownCached(props.content, src => {
    const cleanedHtml = renderMarkdownHtml(src, {
      isAssetUrl,
      extractAssetId,
      assetPlaceholder: ASSET_IMAGE_PLACEHOLDER
    });
    return DOMPurify.sanitize(cleanedHtml, {
      ADD_ATTR: ['target', 'class', 'data-asset-id', 'data-outline-index']
    });
  });
});

const getHeadingElements = (): HTMLElement[] => {
  if (!containerRef.value) return [];
  return Array.from(containerRef.value.querySelectorAll<HTMLElement>('[data-outline-index]'));
};

const getHeadingElement = (index: number): HTMLElement | null => {
  if (!containerRef.value) return null;
  return containerRef.value.querySelector<HTMLElement>(`[data-outline-index="${index}"]`);
};

defineExpose({
  getHeadingElements,
  getHeadingElement
});

// 3. 异步解析容器内的本地图片
const resolveImages = async () => {
  await nextTick();
  if (containerRef.value) {
    await resolveAssetImagesInContainer(containerRef.value);
  }
};

onMounted(resolveImages);
watch(renderedHtml, resolveImages);

// 4. 处理容器点击（捕获图片点击进行放大预览，链接安全跳转等）
const handleContainerClick = (e: MouseEvent) => {
  const target = e.target as HTMLElement;
  if (!target) return;

  // 图片点击唤起大图预览
  if (target.tagName === 'IMG') {
    e.stopPropagation();
    const imgEl = target as HTMLImageElement;
    const src = imgEl.src;
    // 如果还在加载占位阶段则不唤起大图
    if (!src || src.startsWith('data:image/svg')) return;

    const container = containerRef.value;
    const imgElements = container ? Array.from(container.querySelectorAll('img')) : [];
    const imageList = imgElements
      .map(img => img.src)
      .filter(s => s && !s.startsWith('data:image/svg'));
    const index = imageList.indexOf(src);
    openImagePreview(src, imageList, index !== -1 ? index : 0);
  } else if (target.tagName === 'A') {
    // 外部链接在新窗口/浏览器中打开
    const href = (target as HTMLAnchorElement).getAttribute('href');
    if (href && (href.startsWith('http://') || href.startsWith('https://'))) {
      e.stopPropagation();
      e.preventDefault();
      openExternalUrl(href);
    }
  }
};
</script>

<template>
  <!-- eslint-disable vue/no-v-html -->
  <div
    ref="containerRef"
    class="markdown-body"
    @click="handleContainerClick"
    v-html="renderedHtml"
  ></div>
  <!-- eslint-enable vue/no-v-html -->
</template>

<style lang="scss">
.markdown-body {
  font-family: var(--font-sans);
  font-size: 13px;
  line-height: 1.6;
  color: inherit;
  word-break: break-word;
  overflow-wrap: break-word;
  max-width: 100%;

  p {
    margin-bottom: 0.5em;
    &:last-child {
      margin-bottom: 0;
    }
  }

  h1, h2, h3, h4, h5, h6 {
    font-weight: 700;
    line-height: 1.35;
    margin-top: 0.8em;
    margin-bottom: 0.4em;
    color: inherit;
    border-radius: 6px;
    transition: background-color 0.25s ease, box-shadow 0.25s ease;

    &:first-child {
      margin-top: 0;
    }

    &.is-outline-target {
      background: var(--accent-light);
      box-shadow: -6px 0 0 var(--accent-light), 6px 0 0 var(--accent-light);
    }
  }

  h1 { font-size: 1.3em; border-bottom: 1px dashed var(--popover-border); padding-bottom: 4px; }
  h2 { font-size: 1.15em; }
  h3 { font-size: 1.05em; }
  h4, h5, h6 { font-size: 1em; }

  ul, ol {
    padding-left: 1.4em;
    margin-bottom: 0.5em;
  }

  li {
    margin-bottom: 0.25em;

    input[type="checkbox"] {
      margin-right: 6px;
      vertical-align: middle;
    }
  }

  blockquote {
    margin: 0.5em 0;
    padding: 4px 10px;
    border-left: 3px solid var(--accent-color);
    background: rgba(0, 0, 0, 0.03);
    border-radius: 0 6px 6px 0;
    opacity: 0.9;

    .dark-theme & {
      background: rgba(255, 255, 255, 0.05);
    }
  }

  code {
    font-family: monospace, SFMono-Regular, Consolas;
    font-size: 0.88em;
    padding: 2px 5px;
    background: rgba(0, 0, 0, 0.06);
    border-radius: 4px;

    .dark-theme & {
      background: rgba(255, 255, 255, 0.12);
    }
  }

  pre {
    margin: 0.6em 0;
    padding: 8px 10px;
    background: rgba(0, 0, 0, 0.06);
    border-radius: 8px;
    overflow-x: auto;

    .dark-theme & {
      background: rgba(0, 0, 0, 0.25);
    }

    code {
      padding: 0;
      background: transparent;
      font-size: 12px;
    }
  }

  a {
    color: var(--accent-color);
    text-decoration: underline;
    cursor: pointer;

    &:hover {
      opacity: 0.85;
    }
  }

  img {
    width: 64px;
    height: 64px;
    aspect-ratio: 1 / 1;
    object-fit: cover;
    box-sizing: border-box;
    display: inline-block;
    vertical-align: middle;
    border-radius: 8px;
    margin: 4px 6px 4px 0;
    cursor: zoom-in;
    transition: opacity 0.2s ease, filter 0.2s ease;

    &:hover {
      opacity: 0.92;
      filter: brightness(1.03);
    }

    &.markdown-asset-img:not(.asset-img-loaded) {
      width: 64px;
      height: 64px;
      aspect-ratio: 1 / 1;
      background: rgba(0, 0, 0, 0.04);
      opacity: 0.6;
      border: 1px dashed var(--popover-border);

      .dark-theme & {
        background: rgba(255, 255, 255, 0.05);
      }
    }

    &.asset-img-failed {
      width: 64px;
      height: 64px;
      aspect-ratio: 1 / 1;
      border: 1px dashed var(--popover-border);
      opacity: 0.5;
      padding: 6px 10px;
    }
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 0.6em 0;
    font-size: 12px;

    th, td {
      padding: 4px 8px;
      border: 1px solid var(--popover-border);
      text-align: left;
    }

    th {
      background: rgba(0, 0, 0, 0.04);
      font-weight: 600;

      .dark-theme & {
        background: rgba(255, 255, 255, 0.06);
      }
    }
  }

  hr {
    border: none;
    border-top: 1px dashed var(--popover-border);
    margin: 0.8em 0;
  }
}
</style>
