<script lang="ts" setup>
import { onUnmounted, ref, watch } from 'vue';
import { ImagePlus, RotateCcw, Trash2 } from '@lucide/vue';
import { BACKGROUND_MODE_SETTING } from '../../domain/settings/AppSettingRegistry';
import { imageAssetService } from '../../domain/assets/ImageAssetService';
import { getOrLoadAssetUrl } from '../../utils/useAssetImages';
import { useUiStore } from '../../stores/uiStore';
import SettingWrapper from './controls/SettingWrapper.vue';
import type { SettingItem } from './settingsConfig';

defineProps<{ item: SettingItem }>();
const uiStore = useUiStore();
const inputRef = ref<HTMLInputElement | null>(null);
const imageUrl = ref('');
const isUploading = ref(false);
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

const openFilePicker = () => inputRef.value?.click();

const applyBackgroundFile = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  const supportedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!supportedTypes.includes(file.type)) {
    uiStore.showToast('请选择 PNG、JPG 或 WebP 图片', 'warning');
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    uiStore.showToast('图片不能超过 20 MB', 'warning');
    return;
  }

  isUploading.value = true;
  try {
    if (typeof createImageBitmap !== 'function') throw new Error('当前环境不支持读取图片');
    const bitmap = await createImageBitmap(file);
    const hasDimensions = bitmap.width > 0 && bitmap.height > 0;
    bitmap.close();
    if (!hasDimensions) throw new Error('图片尺寸无效');

    const { assetId } = await imageAssetService.saveImageFile(file, { maxDimension: 2560, quality: 0.84 });
    uiStore.setBackgroundImageId(assetId);
    uiStore.setBackgroundMode('custom');
    uiStore.showToast('自定义背景已应用', 'success');
  } catch {
    uiStore.showToast('背景图片读取失败，请换一张图片重试', 'error');
  } finally {
    isUploading.value = false;
  }
};

const restoreDefaultBackground = () => {
  uiStore.setBackgroundMode(BACKGROUND_MODE_SETTING.defaultValue);
};

const removeBackgroundImage = () => {
  uiStore.setBackgroundImageId('');
  restoreDefaultBackground();
  uiStore.showToast('已移除自定义背景图片', 'success');
};
</script>

<template>
  <SettingWrapper :item="item">
    <div class="background-image-setting">
      <div class="background-preview" :class="{ 'is-empty': !imageUrl }">
        <img v-if="imageUrl" :src="imageUrl" alt="自定义背景预览" />
        <ImagePlus v-else class="empty-preview-icon" />
        <span v-if="!imageUrl">尚未选择图片</span>
      </div>
      <div class="background-actions">
        <input
          ref="inputRef"
          class="background-file-input"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          @change="applyBackgroundFile"
        />
        <button class="background-action primary" :disabled="isUploading" @click="openFilePicker">
          <ImagePlus class="action-icon" />
          <span>{{ isUploading ? '正在处理…' : imageUrl ? '更换图片' : '上传图片' }}</span>
        </button>
        <button class="background-action" @click="restoreDefaultBackground">
          <RotateCcw class="action-icon" />
          <span>恢复默认背景</span>
        </button>
        <button v-if="imageUrl" class="background-action danger" @click="removeBackgroundImage">
          <Trash2 class="action-icon" />
          <span>移除图片</span>
        </button>
      </div>
    </div>
  </SettingWrapper>
</template>

<style lang="scss" scoped>
.background-image-setting {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
}

.background-preview {
  display: flex;
  width: 150px;
  height: 82px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid var(--panel-border);
  border-radius: 10px;
  background: linear-gradient(135deg, #fff0d3, #e9f6ff 54%, #f0e5ff);
  color: var(--text-muted);
  font-size: 11px;
  gap: 6px;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &.is-empty {
    flex-direction: column;
  }
}

.empty-preview-icon {
  width: 20px;
  height: 20px;
}

.background-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.background-file-input {
  display: none;
}

.background-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--btn-border);
  border-radius: 8px;
  background: var(--btn-bg);
  color: var(--text-secondary);
  font-size: 11px;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;

  &:hover:not(:disabled) {
    border-color: var(--btn-hover-border);
    background: var(--btn-hover-bg);
    color: var(--text-primary);
  }

  &:disabled {
    cursor: wait;
    opacity: 0.65;
  }

  &.primary {
    border-color: transparent;
    background: var(--accent-color);
    color: #fff;

    &:hover:not(:disabled) {
      background: var(--accent-hover);
      color: #fff;
    }
  }

  &.danger:hover {
    color: var(--danger-color);
  }
}

.action-icon {
  width: 13px;
  height: 13px;
}

@media (max-width: 560px) {
  .background-image-setting {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>

