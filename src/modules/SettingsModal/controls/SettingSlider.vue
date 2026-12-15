<script lang="ts" setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import SettingWrapper from './SettingWrapper.vue';
import type { SettingItem, SliderProps } from '../settingsConfig';

const props = defineProps<{
  modelValue: number;
  item: SettingItem;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', val: number): void;
}>();

const itemProps = computed(() => (props.item.props as SliderProps) || {});
const min = computed(() => (itemProps.value.min !== undefined ? itemProps.value.min : 0));
const max = computed(() => (itemProps.value.max !== undefined ? itemProps.value.max : 100));
const step = computed(() => (itemProps.value.step !== undefined ? itemProps.value.step : 1));

const localValue = ref<number>(props.modelValue);
const displayValue = computed(() =>
  typeof itemProps.value.formatValue === 'function'
    ? itemProps.value.formatValue(localValue.value)
    : String(localValue.value)
);
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => props.modelValue,
  (newVal) => {
    if (debounceTimer === null) {
      localValue.value = newVal;
    }
  }
);

const commitPending = () => {
  if (debounceTimer === null) return;
  clearTimeout(debounceTimer);
  debounceTimer = null;
  emit('update:modelValue', localValue.value);
};

const updateValue = (value: number) => {
  localValue.value = value;
  if (debounceTimer !== null) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(commitPending, 300);
  itemProps.value.preview?.(value);
};

const handleInput = (e: Event) => {
  const input = e.target as HTMLInputElement;
  updateValue(Number(input.value));
};

const handleWheel = (e: WheelEvent) => {
  const input = e.target as HTMLInputElement;
  if (document.activeElement !== input) return;

  const currentVal = Number(localValue.value);
  const direction = e.deltaY < 0 ? 1 : -1;
  const stepVal = step.value;
  let newVal = currentVal + direction * stepVal;

  if (newVal < min.value) newVal = min.value;
  if (newVal > max.value) newVal = max.value;

  updateValue(newVal);
};

onBeforeUnmount(commitPending);
</script>

<template>
  <SettingWrapper :item="item">
    <template #default="{ defaultTooltip }">
      <div class="setting-slider-container">
        <input
          type="range"
          :value="localValue"
          :min="min"
          :max="max"
          :step="step"
          class="setting-range-input"
          :data-tooltip="defaultTooltip"
          @input="handleInput"
          @change="commitPending"
          @wheel.prevent="handleWheel"
        />
        <span class="setting-slider-value">{{ displayValue }}</span>
      </div>
    </template>
  </SettingWrapper>
</template>

<style lang="scss" scoped>
.setting-slider-container {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.setting-range-input {
  flex: 1;
  -webkit-appearance: none;
  appearance: none;
  height: 6px;
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.06);
  outline: none;
  transition: background 0.2s ease;
  margin: 0;
  padding: 0;

  .dark-theme & {
    background: rgba(255, 255, 255, 0.22);
  }

  &:hover {
    background: rgba(0, 0, 0, 0.08);

    .dark-theme & {
      background: rgba(255, 255, 255, 0.25);
    }
  }

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--accent-color, #6366f1);
    cursor: pointer;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
    transition: transform 0.1s ease, background-color 0.2s ease;
    border: 2px solid var(--popover-bg, #fff);

    &:hover {
      transform: scale(1.15);
      background: var(--accent-hover, #4f46e5);
    }
  }

  &::-moz-range-thumb {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--accent-color, #6366f1);
    cursor: pointer;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
    transition: transform 0.1s ease, background-color 0.2s ease;
    border: 2px solid var(--popover-bg, #fff);

    &:hover {
      transform: scale(1.15);
      background: var(--accent-hover, #4f46e5);
    }
  }

  &:focus {
    &::-webkit-slider-thumb {
      box-shadow: 0 0 0 4px var(--accent-light, rgba(99, 102, 241, 0.2));
    }
    &::-moz-range-thumb {
      box-shadow: 0 0 0 4px var(--accent-light, rgba(99, 102, 241, 0.2));
    }
  }
}

.setting-slider-value {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  min-width: 44px;
  white-space: nowrap;
  text-align: right;
  font-family: monospace;
}
</style>
