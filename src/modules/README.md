# Modules 功能视图层规范

本目录按功能领域组织业务界面模块；通用开发约束（行数红线、Store 职责、宿主隔离、Tooltip 等）见 [`AGENTS.md`](../../AGENTS.md)，此处仅记录目录划分与模块内约定。

## 目录职责
- `NoteGrid.vue`：便签动态行高虚拟网格容器与列表布局渲染。
- `NoteCard/`：便签卡片主体（`NoteCard*.vue`）、Markdown 渲染与大纲（`MarkdownRenderer.vue`、`MarkdownOutline*.vue`）、交互辅助（双击选词、划词自动复制）及内联浮层（`*Popover.vue`）。
- `ActionBar/`：顶部工具栏、搜索区（`SearchSection.vue`）、排序浮层（`SortPopover.vue`）与列数切换（`GridColumnsPopover.vue`）。
- `CategorySidebar/`：左侧分类树、分类项菜单与新增分类入口。
- `SettingsModal/`：设置弹窗主容器、元数据配置（`settingsConfig.ts`）、统一读写 Hook（`useSettings.ts`）、控件渲染（`SettingControl.vue` / `controls/`）、数据与关于面板，以及桌面端专属配置子模块（`GlobalTriggerSetting/`、`ExcludedAppsSetting/`）。
- `DataModal/`：数据导入导出弹窗（`ImportModal.vue`、`ExportModal.vue`）及其子组件。

## 模块约定
1. **目录内聚**：功能模块专属的子组件（如 `NoteCard/*Popover.vue`）、样式、Composable 与局部单测就近存放在对应功能子目录下；仅在跨模块复用时才抽离至 `src/components/`。
2. **设置项接入落点**：在 `SettingsModal` 中新增设置项时，仅在 `settingsConfig.ts` 声明展示元数据，值读写由 `useSettings.ts` 统一委托给 `uiStore.setSetting`（桌面端专属配置子模块直接对接 `desktopStore`）。
