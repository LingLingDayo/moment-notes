import {
  TRIGGER_MODIFIERS,
  TRIGGER_MOUSE_BUTTONS,
  sortTriggerModifiers,
  type GlobalTrigger,
  type TriggerInput,
  type TriggerModifier
} from './GlobalTrigger';
import { getTriggerKeyInfo } from './triggerKeys';

export interface TriggerFormatOptions {
  isMac?: boolean;
}

const MAC_MODIFIER_LABELS: Partial<Record<TriggerModifier, string>> = {
  alt: 'Option',
  meta: 'Cmd'
};

export const getTriggerModifierLabel = (
  modifier: TriggerModifier,
  options?: TriggerFormatOptions
): string => {
  if (options?.isMac) {
    const macLabel = MAC_MODIFIER_LABELS[modifier];
    if (macLabel) return macLabel;
  }
  return TRIGGER_MODIFIERS.find(item => item.id === modifier)?.label ?? modifier;
};

export const getTriggerInputLabel = (
  input: TriggerInput,
  options?: TriggerFormatOptions
): string => {
  if (input.device === 'mouse') {
    return TRIGGER_MOUSE_BUTTONS.find(item => item.id === input.button)?.label ?? input.button;
  }
  const info = getTriggerKeyInfo(input.code);
  if (options?.isMac && info?.modifier) {
    return MAC_MODIFIER_LABELS[info.modifier] ?? info.label;
  }
  return info?.label ?? input.code;
};

/** 组合里每个按键的名称，修饰键在前、主键在后，例如 `['Ctrl', '鼠标中键']` */
export const getTriggerComboParts = (
  trigger: GlobalTrigger,
  options?: TriggerFormatOptions
): string[] => [
  ...sortTriggerModifiers(trigger.modifiers).map(modifier => getTriggerModifierLabel(modifier, options)),
  getTriggerInputLabel(trigger.input, options)
];

/**
 * 将毫秒格式化为秒文案，最多保留 2 位小数。
 * 默认去掉末尾多余的 0（例如 `500 -> '0.5s'`、`1000 -> '1s'`）；`fixed: true` 时固定保留两位小数（例如 `0.50s`、`1.00s`）。
 */
export const formatTriggerSeconds = (ms: number, options?: { fixed?: boolean }): string => {
  const seconds = Math.round(ms / 10) / 100 || 0;
  return `${options?.fixed ? seconds.toFixed(2) : seconds}s`;
};

/** 触发方式的补充说明；"按下"是默认方式，不需要说明，返回空字符串 */
export const getTriggerGestureNote = (trigger: GlobalTrigger): string => {
  if (trigger.gesture === 'hold') return `长按 ${formatTriggerSeconds(trigger.holdMs)}`;
  if (trigger.gesture === 'double') return '双击';
  return '';
};

/** 生成可读文案，例如 `Ctrl + 鼠标中键（长按 0.5s）` */
export const formatGlobalTrigger = (
  trigger: GlobalTrigger,
  options?: TriggerFormatOptions
): string => {
  const combo = getTriggerComboParts(trigger, options).join(' + ');
  const note = getTriggerGestureNote(trigger);
  return note ? `${combo}（${note}）` : combo;
};
