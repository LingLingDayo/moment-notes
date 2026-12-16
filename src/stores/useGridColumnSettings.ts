import { ref } from 'vue';
import type { CategoryViewSetting } from '@type';
import { CUSTOM_GRID_COLUMNS_SETTING, GRID_COLUMNS_SETTING, decodeSettingValue } from '../domain/settings/AppSettingRegistry';
import { settingRepository } from '../infrastructure/storage/SettingRepository';

export function useGridColumnSettings(
  updateCategory: (categoryId: string, patch: CategoryViewSetting) => void
) {
  const gridColumns = ref(settingRepository.get(GRID_COLUMNS_SETTING));
  const customGridColumns = ref(settingRepository.get(CUSTOM_GRID_COLUMNS_SETTING));

  const setGridColumns = (value: unknown, categoryId?: string) => {
    gridColumns.value = settingRepository.set(GRID_COLUMNS_SETTING, value);
    if (!categoryId) return;

    // 启用自定义时一并记下当前列数，避免其他分类的改动影响它。
    const patch = gridColumns.value === 'custom'
      ? { gridColumns: gridColumns.value, customGridColumns: customGridColumns.value }
      : { gridColumns: gridColumns.value };
    updateCategory(categoryId, patch);
  };

  const setCustomGridColumns = (value: unknown, categoryId?: string) => {
    const columns = decodeSettingValue(CUSTOM_GRID_COLUMNS_SETTING, value);
    if (columns === undefined) return;

    customGridColumns.value = settingRepository.set(CUSTOM_GRID_COLUMNS_SETTING, columns);
    if (categoryId) updateCategory(categoryId, { customGridColumns: columns });
  };

  const applyCategoryGridSettings = (settings?: CategoryViewSetting) => {
    gridColumns.value = decodeSettingValue(GRID_COLUMNS_SETTING, settings?.gridColumns)
      ?? settingRepository.get(GRID_COLUMNS_SETTING);
    customGridColumns.value = decodeSettingValue(CUSTOM_GRID_COLUMNS_SETTING, settings?.customGridColumns)
      ?? settingRepository.get(CUSTOM_GRID_COLUMNS_SETTING);
  };

  return { gridColumns, customGridColumns, setGridColumns, setCustomGridColumns, applyCategoryGridSettings };
}
