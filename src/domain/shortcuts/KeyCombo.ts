export interface KeyCombo {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  key: string;
  rawString: string;
}

const CODE_TO_KEY_MAP: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Escape: 'Escape',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: '\'',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`'
};

/** 从物理键码（KeyboardEvent.code）提取规范键名，解决 macOS Option+字母产生死键或特殊字符的问题 */
export function normalizeKeyFromCode(code?: string): string {
  if (!code) return '';
  const letterMatch = /^Key([A-Z])$/.exec(code);
  if (letterMatch) return letterMatch[1];

  const digitMatch = /^Digit(\d)$/.exec(code);
  if (digitMatch) return digitMatch[1];

  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code;

  return CODE_TO_KEY_MAP[code] ?? '';
}

/**
 * 规范化按键名称
 */
export function normalizeKey(key: string): string {
  if (!key) return '';
  const lower = key.toLowerCase();
  if (['control', 'shift', 'alt', 'meta'].includes(lower)) {
    return '';
  }
  if (lower === ' ' || lower === 'space') return 'Space';
  if (lower === 'arrowleft' || lower === 'left') return 'Left';
  if (lower === 'arrowright' || lower === 'right') return 'Right';
  if (lower === 'arrowup' || lower === 'up') return 'Up';
  if (lower === 'arrowdown' || lower === 'down') return 'Down';
  if (lower === 'enter') return 'Enter';
  if (lower === 'escape' || lower === 'esc') return 'Escape';
  if (lower === 'tab') return 'Tab';
  if (lower === 'backspace') return 'Backspace';
  if (lower === 'delete') return 'Delete';
  if (key.length === 1) return key.toUpperCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/**
 * 从 KeyboardEvent 中提取规范化的按键组合对象及字符串
 */
export function parseKeyboardEvent(e: KeyboardEvent): KeyCombo | null {
  const rawKey = e.key ?? '';
  const isModifierOnly = ['control', 'shift', 'alt', 'meta'].includes(rawKey.toLowerCase());
  if (isModifierOnly) {
    return null;
  }

  const shouldPreferCode =
    Boolean(e.altKey) ||
    rawKey === 'Dead' ||
    rawKey === 'Process' ||
    (rawKey.length === 1 && rawKey.charCodeAt(0) > 127);

  const fromCode = shouldPreferCode ? normalizeKeyFromCode(e.code) : '';
  const primaryKey = fromCode || normalizeKey(rawKey);
  if (!primaryKey) {
    return null;
  }

  const ctrl = Boolean(e.ctrlKey || e.metaKey);
  const alt = Boolean(e.altKey);
  const shift = Boolean(e.shiftKey);
  const meta = Boolean(e.metaKey);

  const parts: string[] = [];
  if (ctrl) parts.push('Ctrl');
  if (alt) parts.push('Alt');
  if (shift) parts.push('Shift');
  parts.push(primaryKey);

  const rawString = parts.join('+');

  return {
    ctrl,
    alt,
    shift,
    meta,
    key: primaryKey,
    rawString
  };
}

/**
 * 将任意快捷键字符串 (如 "ctrl+alt+n" 或 "Shift+Ctrl+N") 规范化为统一格式 (如 "Ctrl+Alt+Shift+N")
 */
export function normalizeKeyComboString(str: string): string {
  if (!str || !str.trim()) return '';
  const tokens = str.split('+').map(t => t.trim()).filter(Boolean);

  let hasCtrl = false;
  let hasAlt = false;
  let hasShift = false;
  let mainKey = '';

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === 'ctrl' || lower === 'control' || lower === 'meta' || lower === 'cmd') {
      hasCtrl = true;
    } else if (lower === 'alt') {
      hasAlt = true;
    } else if (lower === 'shift') {
      hasShift = true;
    } else {
      mainKey = normalizeKey(token);
    }
  }

  if (!mainKey) return '';

  const parts: string[] = [];
  if (hasCtrl) parts.push('Ctrl');
  if (hasAlt) parts.push('Alt');
  if (hasShift) parts.push('Shift');
  parts.push(mainKey);

  return parts.join('+');
}

const MAC_DISPLAY_MODIFIERS: Record<string, string> = {
  Ctrl: '⌘',
  Alt: '⌥',
  Shift: '⇧'
};

/** 按操作系统格式化快捷键展示文本（macOS 使用 ⌘ / ⌥ / ⇧，其余系统原样展示） */
export function formatKeyComboForDisplay(combo: string, isMac = false): string {
  if (!combo || !isMac) return combo;
  return combo
    .split('+')
    .map(token => MAC_DISPLAY_MODIFIERS[token] ?? token)
    .join('+');
}
