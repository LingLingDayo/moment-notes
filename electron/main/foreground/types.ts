export interface ForegroundAppSnapshot {
  pid: number;
  processName: string;
  displayName: string;
  windowTitle: string;
  windowClass?: string;
  executablePath?: string;
}

const IGNORED_SYSTEM_CLASSES = new Set([
  'progman',
  'workerw',
  'shell_traywnd',
  'shell_secondarytraywnd',
  'multitaskingviewframe',
  'tasklistthumbnailwnd',
  'xamlexplorerhostislandwindow',
  'windows.ui.core.corewindow'
]);

const IGNORED_SYSTEM_PROCESSES = new Set([
  'shellexperiencehost.exe',
  'startmenuexperiencehost.exe',
  'searchhost.exe',
  'searchapp.exe',
  'textinputhost.exe',
  'lockapp.exe',
  'applicationframehost.exe',
  'com.apple.dock',
  'com.apple.systemuiserver',
  'com.apple.controlcenter',
  'com.apple.notificationcenterui',
  'com.apple.spotlight',
  'com.apple.loginwindow',
  'com.apple.windowmanager'
]);

/**
 * 过滤桌面背景、任务栏、Alt+Tab 切换视图、系统壳组件以及拾光便签自身，
 * 避免在“选择运行中应用”或“切窗口识别”时误捕获系统壳窗口。
 */
export const isIgnorableSystemSnapshot = (
  snapshot: ForegroundAppSnapshot,
  selfPid: number
): boolean => {
  if (snapshot.pid === selfPid) return true;

  const processName = snapshot.processName.trim().toLowerCase();
  if (!processName || IGNORED_SYSTEM_PROCESSES.has(processName)) return true;

  const windowClass = snapshot.windowClass?.trim().toLowerCase();
  if (windowClass && IGNORED_SYSTEM_CLASSES.has(windowClass)) return true;

  return false;
};
