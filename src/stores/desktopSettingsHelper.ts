import type { AppSettings } from '@type';
import {
  DETACHED_EDGE_DOCKING_SETTING,
  EXCLUDED_APPS_SETTING,
  GLOBAL_TRIGGER_SETTING,
  HIDE_ON_BLUR_SETTING
} from '../domain/desktop/DesktopSettings';
import { cloneExcludedApps, type ExcludedAppRule } from '../domain/desktop/ExcludedApp';
import { cloneGlobalTrigger, type GlobalTrigger } from '../domain/desktop/GlobalTrigger';
import { isSettingAvailableOn, type SettingPlatform } from '../domain/settings/SettingDefinition';
import { getRuntimePlatform } from '../infrastructure/platform/platform';
import { useDesktopStore } from './desktopStore';

/** 备份导入导出只依赖 desktopStore 的这一小部分，便于单独测试 */
export interface DesktopSettingsStore {
  globalTrigger: GlobalTrigger;
  hideOnBlur: boolean;
  detachedEdgeDocking: boolean;
  excludedApps: ExcludedAppRule[];
  setGlobalTrigger(value: unknown): unknown;
  setHideOnBlur(value: unknown): unknown;
  setDetachedEdgeDocking(value: unknown): unknown;
  setExcludedApps(value: unknown): unknown;
}

export interface DesktopSettingsContext {
  platform: SettingPlatform;
  resolveStore: () => DesktopSettingsStore;
}

const defaultContext = (): DesktopSettingsContext => ({
  platform: getRuntimePlatform(),
  resolveStore: useDesktopStore
});

const WINDOW_SETTING_BINDINGS = [
  { definition: HIDE_ON_BLUR_SETTING, action: 'setHideOnBlur', read: store => store.hideOnBlur },
  { definition: DETACHED_EDGE_DOCKING_SETTING, action: 'setDetachedEdgeDocking', read: store => store.detachedEdgeDocking },
  { definition: EXCLUDED_APPS_SETTING, action: 'setExcludedApps', read: store => cloneExcludedApps(store.excludedApps) },
  { definition: GLOBAL_TRIGGER_SETTING, action: 'setGlobalTrigger', read: store => cloneGlobalTrigger(store.globalTrigger) }
] as const satisfies readonly {
  definition: { key: keyof AppSettings; platforms?: readonly SettingPlatform[] };
  action: Extract<keyof DesktopSettingsStore, `set${string}`>;
  read(store: DesktopSettingsStore): AppSettings[keyof AppSettings];
}[];

type WindowSettingKey = typeof WINDOW_SETTING_BINDINGS[number]['definition']['key'];

export const isWindowSettingKey = (key: string): key is WindowSettingKey =>
  WINDOW_SETTING_BINDINGS.some(({ definition }) => definition.key === key);

/** 按每个设置的适用平台决定是否导出。 */
export const getDesktopSettings = (
  context: DesktopSettingsContext = defaultContext()
): Pick<AppSettings, WindowSettingKey> => {
  const bindings = WINDOW_SETTING_BINDINGS.filter(({ definition }) => isSettingAvailableOn(definition, context.platform));
  if (!bindings.length) return {};
  const store = context.resolveStore();
  return Object.fromEntries(bindings.map(({ definition, read }) => [definition.key, read(store)]));
};

/**
 * 仅恢复当前平台支持且备份确实包含的窗口设置。
 * 取值是否合法由 desktopStore 按设置定义校验，不合法的值会被丢弃。
 */
export const applyDesktopSettings = (
  settings: AppSettings,
  context: DesktopSettingsContext = defaultContext()
): void => {
  const bindings = WINDOW_SETTING_BINDINGS.filter(({ definition }) =>
    isSettingAvailableOn(definition, context.platform) && settings[definition.key] !== undefined
  );
  if (!bindings.length) return;
  const store = context.resolveStore();
  for (const { definition, action } of bindings) void store[action](settings[definition.key]);
};
