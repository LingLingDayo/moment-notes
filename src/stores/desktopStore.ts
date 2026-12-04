import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  DETACHED_EDGE_DOCKING_SETTING,
  EXCLUDED_APPS_SETTING,
  GLOBAL_TRIGGER_SETTING,
  HIDE_ON_BLUR_SETTING,
  type TriggerRegistrationResult
} from '../domain/desktop/DesktopSettings';
import {
  cloneExcludedApps,
  mergeExcludedApps,
  removeExcludedApp as removeExcludedAppFromList,
  type ExcludedAppRule
} from '../domain/desktop/ExcludedApp';
import { cloneGlobalTrigger, getDefaultGlobalTrigger, type GlobalTrigger } from '../domain/desktop/GlobalTrigger';
import { decodeSettingValue, isSettingAvailableOn } from '../domain/settings/SettingDefinition';
import { desktopBridge } from '../infrastructure/desktop/desktopBridge';
import { getRuntimePlatform, isMacOS } from '../infrastructure/platform/platform';
import { settingRepository } from '../infrastructure/storage/SettingRepository';
import { setDetachedNoteWindowEdgeDockingEnabled } from '../infrastructure/windows/detachedNoteWindow';
import { storage } from '../utils/storage';

/**
 * 窗口行为设置：独立便签贴边在 uTools 和 Electron 上生效，其余设置由 Electron 主进程处理。
 * 合法性与适用平台由领域层定义，这里保存状态并同步给对应宿主。
 */
export const useDesktopStore = defineStore('desktopStore', () => {
  const globalTrigger = ref<GlobalTrigger>(cloneGlobalTrigger(GLOBAL_TRIGGER_SETTING.defaultValue));
  const hideOnBlur = ref<boolean>(HIDE_ON_BLUR_SETTING.defaultValue);
  const detachedEdgeDocking = ref<boolean>(DETACHED_EDGE_DOCKING_SETTING.defaultValue);
  const excludedApps = ref<ExcludedAppRule[]>(cloneExcludedApps(EXCLUDED_APPS_SETTING.defaultValue));
  /** 主进程最近一次注册快捷键的结果；尚未同步过时为 null */
  const registration = ref<TriggerRegistrationResult | null>(null);
  const isSyncing = ref(false);

  let initialized = false;
  let syncToken = 0;

  const isActive = (): boolean =>
    initialized && getRuntimePlatform() === 'electron' && desktopBridge.isAvailable();

  /** 把当前桌面端设置推给主进程。连续调用时只采纳最后一次的结果。 */
  const syncToMainProcess = async (): Promise<TriggerRegistrationResult | null> => {
    if (!isActive()) return null;
    const token = ++syncToken;
    isSyncing.value = true;
    const result = await desktopBridge.applyWindowSettings({
      globalTrigger: globalTrigger.value,
      hideOnBlur: hideOnBlur.value,
      excludedApps: excludedApps.value,
      detachedEdgeDocking: detachedEdgeDocking.value
    });
    if (token !== syncToken) return registration.value;
    registration.value = result;
    isSyncing.value = false;
    return result;
  };

  const resolveDefaultTrigger = (): GlobalTrigger => getDefaultGlobalTrigger(isMacOS());

  /** 只应在主窗口调用：主进程不接受独立便签窗口推送的窗口设置 */
  const init = async (): Promise<void> => {
    const platform = getRuntimePlatform();
    if (!isSettingAvailableOn(DETACHED_EDGE_DOCKING_SETTING, platform)) return;
    if (initialized) {
      if (platform === 'utools') setDetachedNoteWindowEdgeDockingEnabled(detachedEdgeDocking.value);
      return;
    }
    if (platform === 'electron' && !desktopBridge.isAvailable()) return;
    initialized = true;
    detachedEdgeDocking.value = settingRepository.get(DETACHED_EDGE_DOCKING_SETTING);
    if (platform === 'utools') {
      setDetachedNoteWindowEdgeDockingEnabled(detachedEdgeDocking.value);
      return;
    }
    const hasStoredTrigger = storage.getItem(GLOBAL_TRIGGER_SETTING.storageKey) !== null;
    globalTrigger.value = cloneGlobalTrigger(
      hasStoredTrigger
        ? settingRepository.get(GLOBAL_TRIGGER_SETTING)
        : resolveDefaultTrigger()
    );
    hideOnBlur.value = settingRepository.get(HIDE_ON_BLUR_SETTING);
    excludedApps.value = cloneExcludedApps(settingRepository.get(EXCLUDED_APPS_SETTING));
    await syncToMainProcess();
  };

  /**
   * 保存并应用快捷键。
   * 配置本身不合法时不保存，返回 null；合法则保存，并返回主进程的注册结果
   * （可能因为被其他程序占用而失败，此时界面应提示用户换一组）。
   */
  const setGlobalTrigger = async (value: unknown): Promise<TriggerRegistrationResult | null> => {
    if (!isActive()) return null;
    const trigger = decodeSettingValue(GLOBAL_TRIGGER_SETTING, value);
    if (!trigger) return null;
    globalTrigger.value = cloneGlobalTrigger(settingRepository.set(GLOBAL_TRIGGER_SETTING, trigger));
    return syncToMainProcess();
  };

  const resetGlobalTrigger = (): Promise<TriggerRegistrationResult | null> =>
    setGlobalTrigger(resolveDefaultTrigger());

  const setHideOnBlur = async (value: unknown): Promise<void> => {
    if (!isActive()) return;
    const enabled = decodeSettingValue(HIDE_ON_BLUR_SETTING, value);
    if (enabled === undefined) return;
    hideOnBlur.value = settingRepository.set(HIDE_ON_BLUR_SETTING, enabled);
    await syncToMainProcess();
  };

  const setDetachedEdgeDocking = async (value: unknown): Promise<void> => {
    const platform = getRuntimePlatform();
    if (!initialized || !isSettingAvailableOn(DETACHED_EDGE_DOCKING_SETTING, platform)) return;
    const enabled = decodeSettingValue(DETACHED_EDGE_DOCKING_SETTING, value);
    if (enabled === undefined) return;
    detachedEdgeDocking.value = settingRepository.set(DETACHED_EDGE_DOCKING_SETTING, enabled);
    if (platform === 'utools') {
      setDetachedNoteWindowEdgeDockingEnabled(detachedEdgeDocking.value);
      return;
    }
    await syncToMainProcess();
  };

  const setExcludedApps = async (value: unknown): Promise<void> => {
    if (!isActive()) return;
    const parsed = decodeSettingValue(EXCLUDED_APPS_SETTING, value);
    if (parsed === undefined) return;
    excludedApps.value = cloneExcludedApps(settingRepository.set(EXCLUDED_APPS_SETTING, parsed));
    await syncToMainProcess();
  };

  const addExcludedApps = async (
    rules: readonly ExcludedAppRule[]
  ): Promise<{ added: ExcludedAppRule[]; skippedCount: number }> => {
    const merged = mergeExcludedApps(excludedApps.value, rules);
    if (!isActive()) {
      return { added: [], skippedCount: rules.length };
    }
    excludedApps.value = cloneExcludedApps(settingRepository.set(EXCLUDED_APPS_SETTING, merged.next));
    await syncToMainProcess();
    return { added: merged.added, skippedCount: merged.skippedCount };
  };

  const removeExcludedApp = async (processName: string): Promise<void> => {
    if (!isActive()) return;
    const next = removeExcludedAppFromList(excludedApps.value, processName);
    excludedApps.value = cloneExcludedApps(settingRepository.set(EXCLUDED_APPS_SETTING, next));
    await syncToMainProcess();
  };

  const clearExcludedApps = async (): Promise<void> => {
    await setExcludedApps([]);
  };

  /** 录制快捷键期间暂停全局监听，否则按到当前快捷键会把窗口收起来 */
  const setTriggerPaused = (paused: boolean): void => {
    if (isActive()) desktopBridge.setTriggerPaused(paused);
  };

  /** 即将打开系统对话框（如文件选择）时调用，避免失焦隐藏把窗口收走 */
  const suspendAutoHideUntilFocus = (): void => {
    if (isActive()) desktopBridge.suspendAutoHideUntilFocus();
  };

  return {
    globalTrigger,
    hideOnBlur,
    detachedEdgeDocking,
    excludedApps,
    registration,
    isSyncing,
    init,
    setGlobalTrigger,
    resetGlobalTrigger,
    setHideOnBlur,
    setDetachedEdgeDocking,
    setExcludedApps,
    addExcludedApps,
    removeExcludedApp,
    clearExcludedApps,
    setTriggerPaused,
    suspendAutoHideUntilFocus
  };
});
