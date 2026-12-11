/** 主进程与 preload 共用的 IPC 通道名 */
export const DESKTOP_CHANNELS = {
  /** invoke：推送窗口行为设置，返回触发器注册结果 */
  applySettings: 'desktop:apply-settings',
  /** send：录制快捷键期间暂停 / 恢复全局触发器 */
  setTriggerPaused: 'desktop:set-trigger-paused',
  /** send：在窗口重新获得焦点前挂起失焦隐藏 */
  suspendAutoHide: 'desktop:suspend-auto-hide',
  /** sendSync：弹出保存对话框并写入文本文件 */
  saveTextFile: 'desktop:save-text-file',
  /** invoke：弹出保存对话框并写入二进制文件 */
  saveBinaryFile: 'desktop:save-binary-file',
  /** invoke：列出当前运行且带可见窗口的应用 */
  listRunningApps: 'desktop:list-running-apps',
  /** invoke：选择程序（.exe）或快捷方式（.lnk） */
  pickAppFiles: 'desktop:pick-app-files',
  /** invoke：捕获下一次切换的前台应用 */
  captureNextForegroundApp: 'desktop:capture-next-foreground-app',
  /** send：取消正在进行的切窗口捕获 */
  cancelCaptureForegroundApp: 'desktop:cancel-capture-foreground-app',
  /** invoke：批量读取可执行文件图标 */
  getAppIcons: 'desktop:get-app-icons',
  /** invoke：把文本写入剪贴板并粘贴到上一个外部应用的光标处 */
  pasteTextAtCursor: 'desktop:paste-text-at-cursor',
  /** send：将当前独立便签窗口最小化到任务栏/程序坞 */
  minimizeDetachedWindow: 'desktop:detached-window-minimize',
  /** send：设置当前独立便签窗口是否始终置顶 */
  setDetachedWindowAlwaysOnTop: 'desktop:detached-window-always-on-top',
  setDetachedWindowMaximized: 'desktop:detached-window-maximized',
  detachedDockTransition: 'desktop:detached-dock-transition',
  finishDetachedDockTransition: 'desktop:detached-dock-transition-finished'
} as const;
