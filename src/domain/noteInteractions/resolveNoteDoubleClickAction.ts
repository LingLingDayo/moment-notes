import type { DoubleClickNoteAction } from './DoubleClickNoteActionRegistry';

/** 双击事件中的修饰键状态；只声明判定所需字段，避免领域层依赖 DOM 运行时 */
export interface NoteDoubleClickModifiers {
  ctrlKey?: boolean;
  metaKey?: boolean;
}

export interface NoteDoubleClickActionSettings {
  defaultAction: DoubleClickNoteAction;
  ctrlAction: DoubleClickNoteAction;
}

/**
 * Ctrl（macOS 上为 Command）+ 双击走独立的快捷动作，普通双击沿用默认动作。
 * 动作合法性由设置 Codec 保证，此处只负责分支选择。
 */
export const resolveNoteDoubleClickAction = (
  modifiers: NoteDoubleClickModifiers,
  settings: NoteDoubleClickActionSettings
): DoubleClickNoteAction =>
  modifiers.ctrlKey || modifiers.metaKey ? settings.ctrlAction : settings.defaultAction;
