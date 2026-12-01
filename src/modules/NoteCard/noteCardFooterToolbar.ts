export type PopoverAlign = 'left' | 'right';

export interface FooterToolbarOptions {
  isEditing: boolean;
  isDeleted?: boolean;
  currentCategoryId: string;
  hasOutline?: boolean;
}

export interface FooterToolbarState {
  popoverAlign: PopoverAlign;
  showCategoryBadge: boolean;
  showColorPicker: boolean;
  showCategoryPicker: boolean;
  showFormatPicker: boolean;
  showOutline: boolean;
  showCopy: boolean;
  showDelete: boolean;
}

/**
 * 解析便签底部工具栏在不同状态下的按钮可见性与浮层对齐方向
 */
export function resolveFooterToolbarState(options: FooterToolbarOptions): FooterToolbarState {
  const isDeleted = Boolean(options.isDeleted);
  const isAllOrRecent = options.currentCategoryId === 'all' || options.currentCategoryId === 'recent';

  return {
    popoverAlign: options.isEditing ? 'left' : 'right',
    showCategoryBadge: !options.isEditing && !isDeleted && isAllOrRecent,
    showColorPicker: !isDeleted,
    showCategoryPicker: !isDeleted,
    showFormatPicker: !isDeleted,
    showOutline: !isDeleted && Boolean(options.hasOutline),
    showCopy: !options.isEditing,
    showDelete: !options.isEditing
  };
}
