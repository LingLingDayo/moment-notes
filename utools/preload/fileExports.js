// @ts-check
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { types } = require('node:util');

const TEXT_EXTENSIONS = ['txt', 'json'];
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif', 'ico'];

/** @param {string} filename */
function isSafeFilename(filename) {
  return typeof filename === 'string' && filename.length > 0 &&
    !/[\\/:*?"<>|]/.test(filename) && !Array.from(filename).some(char => char.charCodeAt(0) < 32) &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9]) *\./i.test(filename);
}

/** @param {string} target @param {string} extension */
function isValidSelection(target, extension) {
  if (typeof target !== 'string' || !path.isAbsolute(target) || target.includes('\0')) return false;
  if (target.split(/[\\/]/).some(part => part === '..' || part === '.')) return false;
  if (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(target)) return false;
  const name = path.basename(target);
  return isSafeFilename(name) && path.extname(name).toLowerCase() === '.' + extension;
}

/**
 * 在页面脚本运行前固定宿主方法，渲染层仅能建议文件名，不能提供授权路径。
 * @param {Pick<UToolsApi, 'getPath' | 'showSaveDialog'>} host
 * @returns {Pick<Window['services'], 'saveTextWithDialog' | 'saveImageWithDialog'>}
 */
function createFileExports(host) {
  const showSaveDialog = host?.showSaveDialog?.bind(host);
  const getPath = host?.getPath?.bind(host);

  /**
   * @param {string} filename
   * @param {string | Uint8Array} data
   * @returns {'success' | 'canceled' | 'failed'}
   */
  function save(filename, data) {
    if (!showSaveDialog || !getPath || !isSafeFilename(filename)) return 'failed';
    const extension = path.extname(filename).slice(1).toLowerCase();
    const isText = typeof data === 'string';
    if (!(isText ? TEXT_EXTENSIONS : IMAGE_EXTENSIONS).includes(extension)) return 'failed';

    try {
      const selectedPath = showSaveDialog({
        title: isText ? '选择保存路径' : '保存图片',
        buttonLabel: '保存',
        defaultPath: path.join(getPath('downloads'), filename),
        filters: [{ name: isText ? (extension === 'json' ? 'JSON 备份' : '文本文件') : '图片', extensions: [extension] }]
      });
      if (selectedPath === undefined || selectedPath === '') return 'canceled';
      if (!isValidSelection(selectedPath, extension)) return 'failed';

      // 新文件独占创建。覆盖时只允许用户明确选择的普通文件，不跟随文件链接。
      const existing = fs.lstatSync(selectedPath, { throwIfNoEntry: false });
      if (existing && (!existing.isFile() || existing.nlink !== 1)) return 'failed';
      fs.writeFileSync(selectedPath, data, { flag: existing ? 'w' : 'wx' });
      return 'success';
    } catch {
      return 'failed';
    }
  }

  return {
    saveTextWithDialog(options) {
      const { filename, content } = options ?? {};
      return typeof content === 'string' ? save(filename, content) : 'failed';
    },
    saveImageWithDialog(options) {
      const { filename, data } = options ?? {};
      return types.isUint8Array(data) && data.byteLength > 0 ? save(filename, data) : 'failed';
    }
  };
}

module.exports = { createFileExports };
