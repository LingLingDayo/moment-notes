import { computed, getCurrentInstance, onUnmounted, reactive, ref, watch } from 'vue';
import { useDesktopStore } from '@stores/desktopStore';
import { useUiStore } from '@stores/uiStore';
import { getOsPlatform, isMacOS } from '@utils/storage';
import {
  formatDefaultDisplayName,
  isProcessExcluded,
  normalizeProcessName,
  type ExcludedAppRule,
  type RunningAppInfo
} from '../../../domain/desktop/ExcludedApp';
import { desktopBridge } from '../../../infrastructure/desktop/desktopBridge';

const toRule = (app: Pick<RunningAppInfo, 'processName' | 'displayName' | 'executablePath'>): ExcludedAppRule => ({
  processName: app.processName,
  displayName: app.displayName || formatDefaultDisplayName(app.processName),
  ...(app.executablePath ? { executablePath: app.executablePath } : {})
});

/**
 * 桌面端「屏蔽应用名单」的编辑状态编排：
 * 提供运行中应用挑选、切窗口自动识别、选程序/快捷方式、手动输入 4 种添加方式。
 */
export function useExcludedAppsEditor() {
  const desktopStore = useDesktopStore();
  const uiStore = useUiStore();

  const excludedApps = computed(() => desktopStore.excludedApps);
  const triggerEnabled = computed(() => desktopStore.globalTrigger.enabled);
  const iconMap = reactive<Record<string, string>>({});

  // 运行中应用挑选面板
  const pickerOpen = ref(false);
  const pickerLoading = ref(false);
  const pickerSearch = ref('');
  const runningApps = ref<RunningAppInfo[]>([]);

  // 切窗口自动识别
  const isCapturing = ref(false);

  // 手动输入
  const manualInputOpen = ref(false);
  const manualInput = ref('');
  const manualError = ref('');

  const cacheIcons = (items: readonly { executablePath?: string; iconDataUrl?: string }[]) => {
    for (const item of items) {
      if (item.executablePath && item.iconDataUrl) {
        iconMap[item.executablePath] = item.iconDataUrl;
      }
    }
  };

  // 为已保存的规则按需补全图标
  watch(
    excludedApps,
    async rules => {
      const missingPaths = rules
        .map(r => r.executablePath)
        .filter((p): p is string => typeof p === 'string' && p.length > 0)
        .filter(p => !iconMap[p]);
      if (missingPaths.length === 0) return;

      const loaded = await desktopBridge.getAppIcons(missingPaths);
      for (const [exePath, dataUrl] of Object.entries(loaded)) {
        iconMap[exePath] = dataUrl;
      }
    },
    { immediate: true, deep: true }
  );

  const filteredRunningApps = computed(() => {
    const query = pickerSearch.value.trim().toLowerCase();
    if (!query) return runningApps.value;
    return runningApps.value.filter(
      app =>
        app.displayName.toLowerCase().includes(query) ||
        app.processName.toLowerCase().includes(query) ||
        app.windowTitle.toLowerCase().includes(query)
    );
  });

  const isExcluded = (processName: string): boolean =>
    isProcessExcluded(processName, excludedApps.value);

  const refreshRunningApps = async (): Promise<void> => {
    pickerLoading.value = true;
    try {
      const apps = await desktopBridge.listRunningApps();
      runningApps.value = apps;
      cacheIcons(apps);
    } finally {
      pickerLoading.value = false;
    }
  };

  const togglePicker = async (): Promise<void> => {
    pickerOpen.value = !pickerOpen.value;
    if (pickerOpen.value) {
      manualInputOpen.value = false;
      await refreshRunningApps();
    }
  };

  const closePicker = (): void => {
    pickerOpen.value = false;
  };

  const toggleRunningApp = async (app: RunningAppInfo): Promise<void> => {
    cacheIcons([app]);
    if (isExcluded(app.processName)) {
      await desktopStore.removeExcludedApp(app.processName);
      return;
    }
    const { added } = await desktopStore.addExcludedApps([toRule(app)]);
    if (added.length > 0) {
      uiStore.showToast(`已添加「${added[0].displayName}」到屏蔽名单`, 'success');
    }
  };

  const cancelCapture = (): void => {
    if (!isCapturing.value) return;
    isCapturing.value = false;
    desktopBridge.cancelCaptureForegroundApp();
  };

  const startCapture = async (): Promise<void> => {
    if (isCapturing.value) {
      cancelCapture();
      return;
    }
    pickerOpen.value = false;
    manualInputOpen.value = false;
    isCapturing.value = true;

    try {
      const result = await desktopBridge.captureNextForegroundApp();
      isCapturing.value = false;

      if (result.status === 'captured' && result.app) {
        cacheIcons([result.app]);
        const { added } = await desktopStore.addExcludedApps([toRule(result.app)]);
        if (added.length > 0) {
          uiStore.showToast(`已识别并添加「${result.app.displayName}」`, 'success');
        } else {
          uiStore.showToast(`「${result.app.displayName}」已在屏蔽名单中`, 'info');
        }
        return;
      }

      if (result.status === 'timeout') {
        uiStore.showToast(result.message || '等待切换窗口超时，已取消', 'info');
      } else if (result.status === 'unsupported' || result.status === 'failed') {
        uiStore.showToast(result.message || '切窗口识别失败', 'warning');
      }
    } catch {
      isCapturing.value = false;
      uiStore.showToast('切窗口识别失败', 'warning');
    }
  };

  const pickFromFiles = async (): Promise<void> => {
    const result = await desktopBridge.pickAppFiles();
    if (result.status === 'canceled') return;
    if (result.status === 'failed') {
      uiStore.showToast(result.message || '未能读取选中的程序', 'warning');
      return;
    }

    cacheIcons(result.apps);
    const { added, skippedCount } = await desktopStore.addExcludedApps(result.apps.map(toRule));
    if (added.length > 0 && skippedCount === 0) {
      uiStore.showToast(`已添加 ${added.length} 个应用到屏蔽名单`, 'success');
    } else if (added.length > 0) {
      uiStore.showToast(`已添加 ${added.length} 个应用，${skippedCount} 个已存在`, 'success');
    } else {
      uiStore.showToast('选中的应用已在屏蔽名单中', 'info');
    }
  };

  const toggleManualInput = (): void => {
    manualInputOpen.value = !manualInputOpen.value;
    manualError.value = '';
    if (manualInputOpen.value) {
      pickerOpen.value = false;
    }
  };

  const pickFilesTooltip = computed(() =>
    isMacOS()
      ? '直接选择应用程序目录中的 .app 软件'
      : '直接选择桌面快捷方式或安装目录里的程序'
  );

  const manualInputPlaceholder = computed(() =>
    isMacOS()
      ? '输入应用名或 Bundle ID（如 WeChat、com.tencent.xinWeChat）'
      : '输入程序名（如 WeChat、GenshinImpact.exe）或完整路径'
  );

  const submitManualInput = async (): Promise<void> => {
    const mac = isMacOS();
    const raw = manualInput.value.trim();
    if (!raw) {
      manualError.value = mac
        ? '请输入应用名称或 Bundle ID，例如 WeChat 或 com.tencent.xinWeChat'
        : '请输入程序名称，例如 WeChat 或 GenshinImpact.exe';
      return;
    }
    if (!mac && raw.toLowerCase().endsWith('.lnk')) {
      manualError.value = '快捷方式请使用上方的「选程序 / 快捷方式」按钮直接选择';
      return;
    }

    const processName = normalizeProcessName(raw, { platform: getOsPlatform() });
    if (!processName) {
      manualError.value = '程序名称格式无效，请检查是否包含非法字符';
      return;
    }

    const rule: ExcludedAppRule = {
      processName,
      displayName: formatDefaultDisplayName(processName)
    };
    const { added } = await desktopStore.addExcludedApps([rule]);
    manualInput.value = '';
    manualError.value = '';
    manualInputOpen.value = false;

    if (added.length > 0) {
      uiStore.showToast(`已添加 ${processName}`, 'success');
    } else {
      uiStore.showToast(`${processName} 已在屏蔽名单中`, 'info');
    }
  };

  const removeApp = async (processName: string): Promise<void> => {
    await desktopStore.removeExcludedApp(processName);
  };

  const clearAll = async (): Promise<void> => {
    await desktopStore.clearExcludedApps();
    uiStore.showToast('已清空屏蔽应用名单', 'info');
  };

  if (getCurrentInstance()) {
    onUnmounted(() => {
      cancelCapture();
    });
  }

  return {
    excludedApps,
    triggerEnabled,
    iconMap,
    pickerOpen,
    pickerLoading,
    pickerSearch,
    filteredRunningApps,
    isCapturing,
    manualInputOpen,
    manualInput,
    manualError,
    pickFilesTooltip,
    manualInputPlaceholder,
    isExcluded,
    togglePicker,
    closePicker,
    refreshRunningApps,
    toggleRunningApp,
    startCapture,
    cancelCapture,
    pickFromFiles,
    toggleManualInput,
    submitManualInput,
    removeApp,
    clearAll
  };
}
