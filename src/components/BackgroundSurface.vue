<script lang="ts" setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import { useUiStore } from '../stores/uiStore';
import { getOrLoadAssetUrl } from '../utils/useAssetImages';

const uiStore = useUiStore();
const imageUrl = ref('');
let imageRequestId = 0;

watch(
  () => uiStore.backgroundImageId,
  async assetId => {
    const requestId = ++imageRequestId;
    imageUrl.value = '';
    if (!assetId) return;

    const url = await getOrLoadAssetUrl(assetId);
    if (requestId === imageRequestId) imageUrl.value = url ?? '';
  },
  { immediate: true }
);

onUnmounted(() => {
  imageRequestId++;
});

const backgroundStyle = computed(() => ({
  '--custom-background-image': uiStore.backgroundMode === 'custom' && imageUrl.value ? `url("${imageUrl.value}")` : 'none',
  '--custom-background-opacity': `${uiStore.backgroundOpacity}%`
}));
</script>

<template>
  <div
    class="app-background"
    :class="`background-mode-${uiStore.backgroundMode}`"
    :data-palette="uiStore.backgroundPalette"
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

  &::before {
    position: absolute;
    inset: 0;
    background-image: var(--custom-background-image, none);
    background-repeat: no-repeat;
    background-position: center;
    background-size: cover;
    content: '';
    opacity: var(--custom-background-opacity, 28%);
    transition: opacity 0.2s ease;
  }
}

.background-mode-video {
  --palette-base: #fffaf4;
  --palette-blue: rgba(204, 239, 255, 0.82);
  --palette-blush: rgba(255, 211, 216, 0.82);
  --palette-violet: rgba(207, 197, 255, 0.7);
  --palette-sun: rgba(255, 239, 193, 0.58);
  --palette-start: #fff8e9;
  --palette-center: #fffaf8;
  --palette-end: #edf6ff;
  background-color: var(--palette-base);
  background-image:
    radial-gradient(ellipse at 100% 0%, var(--palette-blue) 0%, transparent 55%),
    radial-gradient(ellipse at 0% 100%, var(--palette-blush) 0%, transparent 58%),
    radial-gradient(ellipse at 100% 100%, var(--palette-violet) 0%, transparent 56%),
    radial-gradient(ellipse at 0% 0%, var(--palette-sun) 0%, transparent 60%),
    linear-gradient(135deg, var(--palette-start) 0%, var(--palette-center) 52%, var(--palette-end) 100%);
}

:global(.dark-theme) .background-mode-video {
  --palette-base: #111a32;
  --palette-blue: rgba(48, 92, 133, 0.33);
  --palette-blush: rgba(102, 52, 87, 0.32);
  --palette-violet: rgba(77, 65, 137, 0.3);
  --palette-sun: rgba(104, 86, 42, 0.25);
  --palette-start: #111a32;
  --palette-center: #17182f;
  --palette-end: #0c1c35;
}

.background-mode-video[data-palette='ocean'] {
  --palette-base: #f2fbfa;
  --palette-blue: rgba(164, 224, 243, 0.82);
  --palette-blush: rgba(205, 238, 219, 0.8);
  --palette-violet: rgba(185, 215, 247, 0.68);
  --palette-sun: rgba(224, 243, 218, 0.5);
  --palette-start: #f4fbef;
  --palette-center: #f6fcfa;
  --palette-end: #eaf5ff;
}

.background-mode-video[data-palette='blossom'] {
  --palette-base: #fff8fa;
  --palette-blue: rgba(232, 206, 248, 0.73);
  --palette-blush: rgba(255, 185, 205, 0.82);
  --palette-violet: rgba(227, 194, 248, 0.68);
  --palette-sun: rgba(255, 222, 203, 0.58);
  --palette-start: #fff4e7;
  --palette-center: #fff8fa;
  --palette-end: #f6eeff;
}

.background-mode-video[data-palette='mint'] {
  --palette-base: #f6fcf6;
  --palette-blue: rgba(173, 231, 227, 0.77);
  --palette-blush: rgba(189, 233, 205, 0.82);
  --palette-violet: rgba(205, 231, 217, 0.69);
  --palette-sun: rgba(232, 237, 191, 0.56);
  --palette-start: #f5f9e8;
  --palette-center: #f8fcf7;
  --palette-end: #e9f7f5;
}

.background-mode-video[data-palette='lavender'] {
  --palette-base: #faf8ff;
  --palette-blue: rgba(185, 213, 250, 0.78);
  --palette-blush: rgba(236, 201, 231, 0.75);
  --palette-violet: rgba(192, 176, 247, 0.78);
  --palette-sun: rgba(224, 212, 255, 0.57);
  --palette-start: #f5f0ff;
  --palette-center: #faf8ff;
  --palette-end: #edf4ff;
}

:global(.dark-theme) .background-mode-video[data-palette='ocean'] {
  --palette-base: #102330;
  --palette-blue: rgba(37, 106, 134, 0.47);
  --palette-blush: rgba(48, 103, 79, 0.39);
  --palette-violet: rgba(43, 83, 122, 0.42);
  --palette-sun: rgba(91, 103, 47, 0.26);
  --palette-start: #152b2d;
  --palette-center: #12252d;
  --palette-end: #102136;
}

:global(.dark-theme) .background-mode-video[data-palette='blossom'] {
  --palette-base: #28192e;
  --palette-blue: rgba(97, 55, 116, 0.4);
  --palette-blush: rgba(139, 52, 86, 0.42);
  --palette-violet: rgba(100, 67, 133, 0.39);
  --palette-sun: rgba(133, 83, 49, 0.28);
  --palette-start: #30202d;
  --palette-center: #261a30;
  --palette-end: #241b38;
}

:global(.dark-theme) .background-mode-video[data-palette='mint'] {
  --palette-base: #142822;
  --palette-blue: rgba(36, 106, 105, 0.4);
  --palette-blush: rgba(49, 108, 74, 0.43);
  --palette-violet: rgba(53, 101, 81, 0.37);
  --palette-sun: rgba(111, 107, 45, 0.27);
  --palette-start: #202b22;
  --palette-center: #142822;
  --palette-end: #12282f;
}

:global(.dark-theme) .background-mode-video[data-palette='lavender'] {
  --palette-base: #1e1c37;
  --palette-blue: rgba(57, 78, 139, 0.43);
  --palette-blush: rgba(106, 57, 110, 0.39);
  --palette-violet: rgba(86, 62, 153, 0.47);
  --palette-sun: rgba(94, 76, 139, 0.31);
  --palette-start: #25203f;
  --palette-center: #201c37;
  --palette-end: #14243e;
}
</style>
