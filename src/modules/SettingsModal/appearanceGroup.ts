import { markRaw } from 'vue';
import { useUiStore } from '@stores/uiStore';
import { Columns, Image, Moon, Palette, PanelsTopLeft, Sun } from '@lucide/vue';
import {
  BACKGROUND_PALETTE_SETTING,
  BACKGROUND_MODE_SETTING,
  BACKGROUND_OPACITY_SETTING,
  GRADIENT_OPACITY_SETTING,
  CUSTOM_GRID_COLUMNS_SETTING,
  CUSTOM_GRID_COLUMN_LIMITS,
  GRID_COLUMNS_SETTING,
  GRID_COLUMN_PRESETS,
  NOTE_HEADER_ACTIONS_MODE_SETTING
} from '../../domain/settings/AppSettingRegistry';
import type { SettingGroup } from './settingsConfig';
import BackgroundImageSetting from './BackgroundImageSetting.vue';
import { NOTE_COLOR_OPTIONS } from './noteColorOptions';

const OPACITY_SLIDER_PROPS = {
  min: 0,
  max: 100,
  step: 1,
  formatValue: (value: number) => `${value}%`
};

export const APPEARANCE_SETTINGS_GROUP: SettingGroup = {
  id: 'appearance',
  title: '外观设置',
  tabTitle: '外观设置',
  icon: markRaw(Palette),
  items: [
    {
      key: 'isDark',
      label: '界面主题',
      type: 'radio',
      desc: '切换浅色或深色模式。uTools 插件可选择跟随 uTools 的主题偏好。',
      default: false,
      options: [
        { label: '浅色模式', value: false, icon: markRaw(Sun) },
        { label: '深色模式', value: true, icon: markRaw(Moon) }
      ]
    },
    {
      key: BACKGROUND_MODE_SETTING.key,
      label: '页面背景',
      type: 'radio',
      desc: '选择简约底色或柔彩渐变，也可以上传自己的图片。',
      default: BACKGROUND_MODE_SETTING.defaultValue,
      options: [
        { label: '简约底色', value: 'classic', icon: markRaw(PanelsTopLeft) },
        { label: '柔彩渐变', value: 'video', icon: markRaw(Palette) },
        { label: '自定义图片', value: 'custom', icon: markRaw(Image) }
      ]
    },
    {
      key: BACKGROUND_PALETTE_SETTING.key,
      label: '渐变配色',
      type: 'radio',
      desc: '为柔彩渐变背景选择一组配色。',
      default: BACKGROUND_PALETTE_SETTING.defaultValue,
      options: [
        { label: '暖阳', value: 'warm', color: 'var(--soft-gradient-warm)' },
        { label: '海风', value: 'ocean', color: 'var(--soft-gradient-ocean)' },
        { label: '樱花', value: 'blossom', color: 'var(--soft-gradient-blossom)' },
        { label: '薄荷', value: 'mint', color: 'var(--soft-gradient-mint)' },
        { label: '薰衣草', value: 'lavender', color: 'var(--soft-gradient-lavender)' }
      ],
      visible: (store: any) => store.backgroundMode === 'video'
    },
    {
      key: GRADIENT_OPACITY_SETTING.key,
      label: '渐变透明度',
      type: 'slider',
      desc: '数值越低，渐变越淡。调至 0% 时只显示简约底色。',
      default: GRADIENT_OPACITY_SETTING.defaultValue,
      controlWidth: '280px',
      props: {
        ...OPACITY_SLIDER_PROPS,
        preview: value => useUiStore().previewGradientOpacity(value)
      },
      visible: store => store.backgroundMode === 'video'
    },
    {
      key: 'backgroundImage',
      label: '背景图片',
      type: 'component',
      desc: '支持 PNG、JPG 和 WebP，图片会居中铺满窗口，深色模式下自动调暗。',
      component: markRaw(BackgroundImageSetting),
      visible: (store: any) => store.backgroundMode === 'custom'
    },
    {
      key: BACKGROUND_OPACITY_SETTING.key,
      label: '背景图片透明度',
      type: 'slider',
      desc: '降低透明度，让图片更淡；透明度为 0% 时背景图片不可见。',
      default: BACKGROUND_OPACITY_SETTING.defaultValue,
      controlWidth: '280px',
      props: OPACITY_SLIDER_PROPS,
      visible: (store: any) => store.backgroundMode === 'custom'
    },
    {
      key: 'defaultNoteColor',
      label: '默认便签颜色',
      type: 'select',
      desc: '新建便签或从外部捕获时，默认的卡片背景色。',
      default: 'random',
      controlWidth: '240px',
      options: NOTE_COLOR_OPTIONS
    },
    {
      key: 'enabledActionBarButtons',
      label: '右上角功能按钮管理',
      type: 'multiselect',
      desc: '自定义操作栏中显示的按钮。',
      default: ['theme-toggle', 'sort-select', 'columns-select', 'clear-notes'],
      controlWidth: '320px',
      options: [
        { label: '切换主题', value: 'theme-toggle' },
        { label: '排序方式', value: 'sort-select' },
        { label: '列数设置', value: 'columns-select' },
        { label: '清空分类', value: 'clear-notes' }
      ]
    },
    {
      key: GRID_COLUMNS_SETTING.key,
      label: '便签展示列数',
      type: 'radio',
      desc: '选择便签卡片的排列列数；自适应会根据界面宽度自动调整。',
      default: GRID_COLUMNS_SETTING.defaultValue,
      options: [
        { label: '自适应', value: 'auto', icon: markRaw(Columns) },
        ...GRID_COLUMN_PRESETS.map(value => ({ label: `${value} 列`, value, icon: markRaw(Columns) })),
        { label: '自定义', value: 'custom' }
      ]
    },
    {
      key: CUSTOM_GRID_COLUMNS_SETTING.key,
      label: '自定义列数',
      type: 'slider',
      desc: `可选 ${CUSTOM_GRID_COLUMN_LIMITS.min}～${CUSTOM_GRID_COLUMN_LIMITS.max} 列。列数越多，卡片越窄。`,
      default: CUSTOM_GRID_COLUMNS_SETTING.defaultValue,
      controlWidth: '280px',
      props: {
        ...CUSTOM_GRID_COLUMN_LIMITS,
        step: 1,
        formatValue: (value: number) => `${value} 列`
      },
      visible: store => store.gridColumns === 'custom'
    },
    {
      key: 'minNoteWidth',
      label: '便签自适应最小宽度',
      type: 'slider',
      desc: '仅在“自适应”展示列数模式下生效。',
      default: 260,
      controlWidth: '280px',
      props: { min: 100, max: 1000, step: 5 },
      visible: (store: any) => store.gridColumns === 'auto'
    },
    {
      key: 'noteMaxHeight',
      label: '便签卡片最大高度',
      type: 'slider',
      desc: '卡片内容过长时会在便签内滚动。',
      default: 300,
      controlWidth: '280px',
      props: { min: 150, max: 600, step: 5 }
    },
    {
      key: NOTE_HEADER_ACTIONS_MODE_SETTING.key,
      label: '便签左上角操作栏',
      type: 'radio',
      desc: '控制便签左上角的置顶、独立窗口和全屏按钮何时显示。',
      default: NOTE_HEADER_ACTIONS_MODE_SETTING.defaultValue,
      options: [
        { label: '始终显示', value: 'always' },
        { label: '悬停时显示', value: 'hover' }
      ]
    },
    {
      key: 'enableHoverAnimation',
      label: '便签悬浮动画',
      type: 'switch',
      desc: '控制鼠标悬停时卡片上浮和阴影变化的动效。',
      default: true
    },
    {
      key: 'enableImmersiveFullscreen',
      label: '全屏便签铺满窗口',
      type: 'switch',
      desc: '全屏显示便签时移除弹窗边框与圆角，铺满应用窗口。',
      default: false
    },
    {
      key: 'categoryIndependentToolbar',
      label: '分类独立视图设置',
      type: 'switch',
      desc: '为每个分类单独保存排序方式、排序顺序和便签列数。',
      default: false
    },
    {
      key: 'showNoteCount',
      label: '显示分类便签数',
      type: 'switch',
      desc: '在左侧分类列表中显示每个分类的便签数量。',
      default: true
    },
    {
      key: 'prefixTagWithHash',
      label: '标签前显示 # 符号',
      type: 'switch',
      desc: '在便签卡片上为标签添加 # 前缀。',
      default: true
    }
  ]
};
