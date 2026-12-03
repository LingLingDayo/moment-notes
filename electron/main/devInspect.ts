import { app, BrowserWindow, Menu, type MenuItemConstructorOptions, type WebContents } from 'electron';

/**
 * 为指定 WebContents 挂载开发调试能力：
 * - 右键菜单提供「检查」（可编辑/选中文本时附带常用编辑项）
 * - 裸按 F12 切换开发者工具
 */
export const attachDevInspectToWebContents = (contents: WebContents): void => {
  contents.on('context-menu', (_event, params) => {
    if (contents.isDestroyed()) return;

    const template: MenuItemConstructorOptions[] = [];
    if (params.isEditable) {
      template.push(
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { type: 'separator' }
      );
    } else if (params.selectionText.trim().length > 0) {
      template.push(
        { role: 'copy', label: '复制' },
        { type: 'separator' }
      );
    }

    template.push({
      label: '检查',
      click: () => {
        if (contents.isDestroyed()) return;
        contents.inspectElement(params.x, params.y);
        if (contents.isDevToolsOpened()) {
          contents.devToolsWebContents?.focus();
        }
      }
    });

    const ownerWindow = BrowserWindow.fromWebContents(contents) ?? undefined;
    Menu.buildFromTemplate(template).popup({ window: ownerWindow });
  });

  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const isPlainF12 =
      input.key === 'F12' && !input.alt && !input.control && !input.meta && !input.shift;
    const isMacDevToolsShortcut =
      input.meta &&
      input.alt &&
      !input.control &&
      !input.shift &&
      input.key.toLowerCase() === 'i';
    if (!isPlainF12 && !isMacDevToolsShortcut) return;

    event.preventDefault();
    if (!contents.isDestroyed()) {
      contents.toggleDevTools();
    }
  });
};

/**
 * 监听应用内新创建的窗口 WebContents，统一挂载开发调试菜单与 F12 快捷键。
 * 跳过 devtools 等非窗口类型的 WebContents。
 */
export const installDevInspect = (): void => {
  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() !== 'window') return;
    attachDevInspectToWebContents(contents);
  });
};
