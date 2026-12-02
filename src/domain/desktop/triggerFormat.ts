import {
  TRIGGER_MODIFIERS,
  TRIGGER_MOUSE_BUTTONS,
  sortTriggerModifiers,
  type GlobalTrigger,
  type TriggerInput,
  type TriggerModifier
} from './GlobalTrigger';
import { getTriggerKeyInfo } from './triggerKeys';

export const getTriggerModifierLabel = (modifier: TriggerModifier): string =>
  TRIGGER_MODIFIERS.find(item => item.id === modifier)?.label ?? modifier;

export const getTriggerInputLabel = (input: TriggerInput): string => {
  if (input.device === 'mouse') {
    return TRIGGER_MOUSE_BUTTONS.find(item => item.id === input.button)?.label ?? input.button;
  }
  return getTriggerKeyInfo(input.code)?.label ?? input.code;
};

/** 组合里每个按键的名称，修饰键在前、主键在后，例如 `['Ctrl', '鼠标中键']` */
export const getTriggerComboParts = (trigger: GlobalTrigger): string[] => [
  ...sortTriggerModifiers(trigger.modifiers).map(getTriggerModifierLabel),
  getTriggerInputLabel(trigger.input)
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
export const formatGlobalTrigger = (trigger: GlobalTrigger): string => {
  const combo = getTriggerComboParts(trigger).join(' + ');
  const note = getTriggerGestureNote(trigger);
  return note ? `${combo}（${note}）` : combo;
};
