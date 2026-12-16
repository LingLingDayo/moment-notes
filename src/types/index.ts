import type { ExcludedAppRule } from '../domain/desktop/ExcludedApp';
import type { GlobalTrigger } from '../domain/desktop/GlobalTrigger';
import type { GridColumns } from '../domain/settings/SettingDefinition';
import type { NoteHeaderActionsMode } from '../domain/settings/AppearanceSettings';
import type { DoubleClickNoteAction } from '../domain/noteInteractions/DoubleClickNoteActionRegistry';

export type { DoubleClickNoteAction } from '../domain/noteInteractions/DoubleClickNoteActionRegistry';

export interface Category {
  id: string;
  name: string;
  createdAt: number;
  parentId?: string;
}

export type NoteType = 'text' | 'markdown';
export type SearchTarget = 'all' | 'title' | 'content' | 'tag' | 'category';
export type SortMode = 'date' | 'title' | 'tag' | 'custom' | 'useCount';
export type SortOrder = 'asc' | 'desc';

export interface Note {
  id: string;
  categoryId: string; // 'all' or specific category id
  title?: string;
  content: string;
  type?: NoteType; // 'text' (default) or 'markdown'
  images?: string[]; // 便签图片列表 (支持 Base64、URL 或本地路径)
  color: string; // HSL color string or preset name
  isPinned: boolean; // 是否在所属分组内生效置顶
  createdAt: number;
  updatedAt: number;
  tags?: string[];
  isDeleted?: boolean;
  deletedAt?: number;
  lastUsedAt?: number;
  useCount?: number;
}

export interface NoteColorPreset {
  name: string;
  lightBg: string;
  darkBg: string;
  lightBorder: string;
  darkBorder: string;
  lightText: string;
  darkText: string;
  lightBtnHoverBg: string;
  lightBtnHoverColor: string;
  darkBtnHoverBg: string;
  darkBtnHoverColor: string;
}

export interface CategoryViewSetting {
  sortMode?: SortMode;
  sortOrder?: SortOrder;
  gridColumns?: GridColumns;
  customGridColumns?: number;
}

export interface AppSettings {
  theme?: 'dark' | 'light';
  backgroundMode?: 'video' | 'classic' | 'custom';
  backgroundPalette?: 'warm' | 'ocean' | 'blossom' | 'mint' | 'lavender';
  gradientOpacity?: number;
  backgroundImageId?: string;
  backgroundOpacity?: number;
  gridColumns?: GridColumns;
  customGridColumns?: number;
  minNoteWidth?: number;
  noteMaxHeight?: number;
  enabledActionBarButtons?: string[];
  dateFormat?: string;
  defaultNoteColor?: string;
  defaultNoteType?: NoteType;
  defaultEditMode?: 'inline' | 'fullscreen';
  enableImmersiveFullscreen?: boolean;
  markdownOutlineExpanded?: boolean;
  doubleClickNoteAction?: DoubleClickNoteAction;
  ctrlDoubleClickNoteAction?: DoubleClickNoteAction;
  superPanelDefaultCategory?: string;
  startPageMode?: 'last' | 'default';
  enableHoverAnimation?: boolean;
  noteHeaderActionsMode?: NoteHeaderActionsMode;
  enableAutoCopySelection?: boolean;
  showNoteCount?: boolean;
  prefixTagWithHash?: boolean;
  sortMode?: SortMode;
  sortOrder?: SortOrder;
  categoryIndependentToolbar?: boolean;
  skipDeleteConfirm?: boolean;
  categoryViewSettings?: Record<string, CategoryViewSetting>;
  shortcuts?: Array<{ id: string; currentKey: string }>;
  collapsedCategoryIds?: string[];
  /** 仅桌面应用（Electron）形态下导出和应用 */
  globalTrigger?: GlobalTrigger;
  /** 仅桌面应用（Electron）形态下导出和应用 */
  hideOnBlur?: boolean;
  /** 仅桌面应用（Electron）形态下导出和应用 */
  excludedApps?: ExcludedAppRule[];
  /** 仅桌面应用（Electron）形态下导出和应用 */
  detachedEdgeDocking?: boolean;
}

export interface BackupData {
  version: string;
  timestamp: number;
  categories: Category[];
  notes: Note[];
  settings?: AppSettings;
  assets?: Record<string, { mime: string; data: string }>;
}

export interface ExportOptions {
  categoryIds: string[];
  includeSettings: boolean;
  includeTrash: boolean;
}

export type ImportMode = 'merge' | 'overwrite';

export interface ImportOptions {
  mode: ImportMode;
  categoryIds: string[];
  importUncategorized: boolean;
  importSettings: boolean;
}
