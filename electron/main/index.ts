import path from 'node:path';
import { app, globalShortcut, Menu, screen, type Tray } from 'electron';
import { CursorPasteService } from './cursorPaste/CursorPasteService';
import { DetachedWindowDocking } from './detachedWindowDocking';
import { ForegroundAppService } from './foreground/ForegroundAppService';
import { TriggerExclusionController } from './foreground/TriggerExclusionController';
import { registerIpc } from './ipc';
import { MainWindowController } from './mainWindow';
import { createTray } from './tray';
import { TriggerService } from './trigger/TriggerService';
import { WindowsWindowActivator } from './winWindowActivator';
import { installWindowOpenPolicy } from './windowOpenPolicy';
import { installDevInspect } from './devInspect';

const APP_TITLE = '拾光便签';

const devUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;
const isDev = Boolean(devUrl);

// 开发版和正式版的数据目录分开，互不影响，也可以同时运行。
// 必须在申请单实例锁之前设置：锁是按数据目录区分的。
app.setPath('userData', path.join(app.getPath('appData'), isDev ? 'moment-notes-dev' : 'moment-notes'));
if (process.platform === 'win32') {
  app.setAppUserModelId('com.moment-notes.app');
}

const rendererDir = path.join(__dirname, 'renderer');
const preloadPath = path.join(__dirname, 'preload.cjs');
const iconPath = isDev
  ? path.join(app.getAppPath(), 'public', 'logo.png')
  : path.join(rendererDir, 'logo.png');

const foregroundApps = new ForegroundAppService();
let exclusionController: TriggerExclusionController;
let mainWindow: MainWindowController;
const triggers = new TriggerService(gestureStartedAt => {
  if (exclusionController.isCurrentlyExcluded()) return;
  mainWindow.toggle(gestureStartedAt);
});
const windowActivator = new WindowsWindowActivator({
  onBeforeKeyInject: () => triggers.suppressHookBriefly(150)
});
mainWindow = new MainWindowController({
  title: APP_TITLE,
  iconPath,
  preloadPath,
  devUrl,
  indexHtmlPath: path.join(rendererDir, 'index.html'),
  windowActivator
});
const cursorPaste = new CursorPasteService({
  onBeforeInject: () => triggers.suppressTriggersBriefly(500),
  isMainWindow: win => mainWindow.getWindow() === win,
  hideMainWindow: () => mainWindow.hide()
});
exclusionController = new TriggerExclusionController({
  foregroundApps,
  triggers,
  selfPid: process.pid
});

// 托盘对象必须有长期引用，否则被回收后图标会消失
let tray: Tray | null = null;

const bootstrap = async () => {
  await app.whenReady();
  const detachedDocking = new DetachedWindowDocking(screen);
  installWindowOpenPolicy({
    iconPath, preloadPath, devUrl, rendererDir,
    onDetachedWindow: win => detachedDocking.track(win)
  });
  const unregisterDetachedIpc = registerIpc({
    mainWindow,
    triggers,
    foregroundApps,
    exclusionController,
    detachedDocking,
    cursorPaste
  });
  if (isDev) {
    installDevInspect();
  }

  app.on('second-instance', () => mainWindow.show());
  app.on('activate', () => mainWindow.show());
  // 常驻托盘，关闭所有窗口时不退出应用
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => mainWindow.prepareQuit());
  app.on('will-quit', () => {
    // 全局钩子与前台监听子进程不停掉的话进程无法正常退出
    windowActivator.dispose();
    cursorPaste.dispose();
    unregisterDetachedIpc();
    detachedDocking.dispose();
    exclusionController.dispose();
    foregroundApps.dispose();
    triggers.dispose();
    globalShortcut.unregisterAll();
    tray?.destroy();
    tray = null;
  });
  // 窗口显示前就开始跟踪外部前台窗口，双击时才能回到刚才的光标
  cursorPaste.warmup();

  // 正式版不需要默认菜单（及其刷新、开发者工具等快捷键）；macOS 的复制粘贴依赖菜单，构建精简菜单
  if (!isDev) {
    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          {
            label: APP_TITLE,
            submenu: [
              { role: 'hide', label: `隐藏 ${APP_TITLE}` },
              { role: 'hideOthers', label: '隐藏其他' },
              { role: 'unhide', label: '全部显示' },
              { type: 'separator' },
              { role: 'quit', label: `退出 ${APP_TITLE}` }
            ]
          },
          {
            label: '编辑',
            submenu: [
              { role: 'undo', label: '撤销' },
              { role: 'redo', label: '重做' },
              { type: 'separator' },
              { role: 'cut', label: '剪切' },
              { role: 'copy', label: '复制' },
              { role: 'paste', label: '粘贴' },
              { role: 'selectAll', label: '全选' }
            ]
          },
          {
            label: '窗口',
            submenu: [
              { role: 'minimize', label: '最小化' },
              { role: 'close', label: '关闭窗口' }
            ]
          }
        ])
      );
    } else {
      Menu.setApplicationMenu(null);
    }
  }

  mainWindow.create();
  tray = createTray({
    iconPath,
    tooltip: APP_TITLE,
    onToggle: () => mainWindow.toggle(),
    onShow: () => mainWindow.show(),
    onQuit: () => app.quit()
  });
};

if (app.requestSingleInstanceLock()) {
  bootstrap().catch(error => {
    console.error('[main] 启动失败:', error);
    app.quit();
  });
} else {
  // 已经有一个实例在运行：它会收到 second-instance 并显示主窗口
  app.quit();
}
