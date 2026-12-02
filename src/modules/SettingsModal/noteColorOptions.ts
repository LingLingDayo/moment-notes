import { COLOR_PRESETS } from '@stores/colorPresets';

/** 由颜色预设注册表派生，新增配色时无需再逐项维护设置界面的下拉选项 */
export const NOTE_COLOR_OPTIONS = [
  {
    label: '随机颜色',
    value: 'random',
    color: 'random',
    html: '<span style="font-weight: 500;">随机颜色</span>'
  },
  ...Object.entries(COLOR_PRESETS).map(([key, preset]) => ({
    label: preset.name,
    value: key,
    color: key,
    html: `<span style="font-weight: 500;">${preset.name}</span>`
  }))
];
