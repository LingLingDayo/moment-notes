import { Menu, Tray, nativeImage } from 'electron';

export interface TrayOptions {
  iconPath: string;
  tooltip: string;
  onToggle: () => void;
  onShow: () => void;
  onQuit: () => void;
  platform?: typeof process.platform;
}

/** 托盘图标：单击切换主窗口，右键菜单提供显示和退出 */
export const createTray = (options: TrayOptions): Tray => {
  const isMac = (options.platform ?? process.platform) === 'darwin';
  const iconSize = isMac ? 18 : 32;
  const icon = nativeImage
    .createFromPath(options.iconPath)
    .resize({ width: iconSize, height: iconSize, quality: 'best' });
  const tray = new Tray(icon);
  const contextMenu = Menu.buildFromTemplate([
    { label: '显示主窗口', click: options.onShow },
    { type: 'separator' },
    { label: '退出', click: options.onQuit }
  ]);

  tray.setToolTip(options.tooltip);
  if (isMac) {
    // macOS 绑定 setContextMenu 会拦截左键单击，改为右键手动弹出菜单以保留单击切换窗口
    tray.on('click', options.onToggle);
    tray.on('right-click', () => tray.popUpContextMenu(contextMenu));
  } else {
    tray.setContextMenu(contextMenu);
    tray.on('click', options.onToggle);
  }

  return tray;
};
