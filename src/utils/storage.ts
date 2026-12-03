import { desktopBridge } from '../infrastructure/desktop/desktopBridge';
import { isUTools } from '../infrastructure/platform/platform';

export {
  isUTools,
  getRuntimePlatform,
  isElectron,
  isBrowser,
  getOsPlatform,
  isMacOS
} from '../infrastructure/platform/platform';
export { copyTextToClipboard, openExternalUrl, saveImageFromUrl, type SaveImageResult } from '../infrastructure/platform/hostBridge';

const memoryFallback = new Map<string, string>();

/**
 * 封装通用存储，在 uTools 下使用 dbStorage，在浏览器下使用 localStorage，在纯 Node 单元测试下使用内存 Map 兜底
 */
export const storage = {
  getItem(key: string): string | null {
    if (isUTools()) {
      try {
        const val = window.utools.dbStorage.getItem(key);
        if (val === null || val === undefined) return null;
        if (typeof val === 'object') {
          return JSON.stringify(val);
        }
        return val;
      } catch (e) {
        console.error('uTools dbStorage.getItem error, falling back to localStorage:', e);
      }
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
    return memoryFallback.get(key) ?? null;
  },

  setItem(key: string, value: string): void {
    if (isUTools()) {
      try {
        window.utools.dbStorage.setItem(key, value);
        return;
      } catch (e) {
        console.error('uTools dbStorage.setItem error, falling back to localStorage:', e);
      }
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return;
    }
    memoryFallback.set(key, value);
  },

  removeItem(key: string): void {
    if (isUTools()) {
      try {
        window.utools.dbStorage.removeItem(key);
        return;
      } catch (e) {
        console.error('uTools dbStorage.removeItem error, falling back to localStorage:', e);
      }
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
      return;
    }
    memoryFallback.delete(key);
  }
};

/**
 * 粘贴文本到鼠标光标处
 * 如果在 uTools 环境，自动隐藏插件窗口并粘贴
 * 如果在浏览器环境，写入剪切板并提示
 */
export const pasteTextToCursor = async (text: string): Promise<boolean> => {
  if (isUTools()) {
    try {
      if (window.utools.getWindowType() === 'detach') {
        window.utools.copyText(text);
        window.utools.outPlugin();
        setTimeout(() => {
          if (window.utools.isMacOS()) {
            window.utools.simulateKeyboardTap('v', 'command');
          } else {
            window.utools.simulateKeyboardTap('v', 'control');
          }
        }, 60);
      } else {
        window.utools.hideMainWindowPasteText(text);
      }
      return true;
    } catch (e) {
      console.error('uTools paste text failed:', e);
    }
  }

  // 浏览器降级处理：复制到剪贴板
  try {
    await navigator.clipboard.writeText(text);
    return false; // 返回 false 表示只复制了，没能实现自动粘贴
  } catch (e) {
    console.error('Clipboard copy failed:', e);
    // 最后的极简降级方案：创建临时 textarea 复制
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
    } catch (err) {
      console.error('execCommand copy failed:', err);
    }
    document.body.removeChild(textarea);
    return false;
  }
};

/**
 * 保存文本内容为本地文件
 * 优先在 uTools 下通过 window.services 写入下载文件夹
 * 浏览器环境降级为 Blob 触发文件下载
 * @returns {'success' | 'canceled' | 'fallback'} 保存状态
 */
export const downloadOrWriteFile = (
  content: string,
  filename: string,
  mimeType: string = 'text/plain'
): 'success' | 'canceled' | 'fallback' => {
  if (isUTools()) {
    if (typeof window !== 'undefined' && window.services?.writeTextFile) {
      try {
        const downloadsPath = window.utools.getPath('downloads');
        const separator = downloadsPath.endsWith('/') || downloadsPath.endsWith('\\') ? '' : '/';
        const defaultPath = `${downloadsPath}${separator}${filename}`;

        const extension = filename.split('.').pop() || 'txt';
        const savePath = window.utools.showSaveDialog({
          title: '选择保存路径',
          defaultPath: defaultPath,
          buttonLabel: '保存',
          filters: mimeType.includes('json')
            ? [
                { name: 'JSON Backup Files', extensions: [extension] },
                { name: 'All Files', extensions: ['*'] }
              ]
            : [
                { name: 'Text Files', extensions: [extension] },
                { name: 'All Files', extensions: ['*'] }
              ]
        });

        if (savePath) {
          window.services.writeTextFile(content, savePath);
          return 'success';
        } else {
          return 'canceled';
        }
      } catch (e) {
        console.error(
          'uTools showSaveDialog or writeTextFile failed, falling back to download:',
          e
        );
      }
    }
  }

  // 桌面应用形态：由主进程弹出保存对话框并写盘；失败时继续走下面的降级下载
  if (desktopBridge.isAvailable()) {
    const result = desktopBridge.saveTextFile({
      content,
      filename,
      filterName: mimeType.includes('json') ? 'JSON Backup Files' : 'Text Files',
      extensions: [filename.split('.').pop() || 'txt']
    });
    if (result !== 'failed') return result;
  }

  // 浏览器环境降级下载
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return 'fallback';
  } catch (e) {
    console.error('Browser download fallback failed:', e);
    return 'fallback';
  }
};
