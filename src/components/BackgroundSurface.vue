<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { useUiStore } from '../stores/uiStore';
import { getOrLoadAssetUrl } from '../utils/useAssetImages';

const uiStore = useUiStore();
const imageUrl = ref('');

watch(
  () => uiStore.backgroundMode === 'custom' ? uiStore.backgroundImageId : '',
  async (assetId, _, onCleanup) => {
    imageUrl.value = '';
    if (!assetId) return;

    let cancelled = false;
    onCleanup(() => { cancelled = true; });
    const url = await getOrLoadAssetUrl(assetId);
    if (!cancelled) imageUrl.value = url ?? '';
  },
  { immediate: true }
);

const backgroundStyle = computed(() => {
  if (uiStore.backgroundMode === 'video') {
    return {
      backgroundImage: `var(--soft-gradient-${uiStore.backgroundPalette})`,
      opacity: uiStore.gradientOpacity / 100
    };
  }
  if (uiStore.backgroundMode === 'custom' && imageUrl.value) {
    return {
      '--custom-background-image': `url("${imageUrl.value}")`,
      '--image-opacity': uiStore.backgroundOpacity / 100
    };
  }
  return {};
});
</script>

<template>
  <div
    class="app-background"
    :class="{ 'background-mode-custom': uiStore.backgroundMode === 'custom' && imageUrl }"
    :style="backgroundStyle"
    aria-hidden="true"
  ></div>
</template>

<style lang="scss" scoped>
.app-background {
  position: absolute;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.background-mode-custom::before {
  position: absolute;
  inset: 0;
  content: '';
  background:
    linear-gradient(to bottom, rgba(248, 250, 252, 0.6), transparent 25%),
    linear-gradient(to right, rgba(248, 250, 252, 0.75) 12%, transparent 46%),
    var(--custom-background-image) center / cover no-repeat;
  opacity: var(--image-opacity);
  transition: opacity 0.2s ease;

  .dark-theme & {
    // 保留低透明度的细节，高透明度时限制亮部，并在工具栏和侧栏后方额外压暗。
    opacity: calc(var(--image-opacity) / (1 + 1.25 * var(--image-opacity)));
    background-image:
      linear-gradient(to bottom, rgba(9, 15, 30, 0.76), transparent 25%),
      linear-gradient(to right, rgba(9, 15, 30, 0.7) 12%, transparent 46%),
      var(--custom-background-image);
  }
}
</style>
