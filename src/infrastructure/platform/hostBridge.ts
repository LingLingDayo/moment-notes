import { getExtFromMime } from '../../domain/assets/assetCodec';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../assets/imageProcessor';
import { desktopBridge } from '../desktop/desktopBridge';
import { assertUnreachablePlatform, getRuntimePlatform } from './platform';

export type SaveImageResult = 'success' | 'canceled' | 'fallback' | 'failed';

const IMAGE_EXT_PATTERN = /\.(png|jpe?g|webp|gif|svg|bmp|avif|ico)$/i;

/**
 * 跨宿主环境复制文本到系统剪贴板
 * - uTools 宿主下优先使用 window.utools.copyText
 * - 现代浏览器/Electron 渲染进程使用 navigator.clipboard.writeText
 * - 降级使用 document.execCommand('copy')
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  const platform = getRuntimePlatform();
  switch (platform) {
    case 'utools':
      if (window.utools?.copyText) {
        try {
          window.utools.copyText(text);
          return true;
        } catch (e) {
          console.warn('utools.copyText failed, falling back to navigator.clipboard:', e);
        }
      }
      break;
    case 'electron':
    case 'browser':
      break;
    default:
      assertUnreachablePlatform(platform);
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 降级使用 execCommand
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return success;
    } catch (err) {
      console.error('execCommand copy fallback failed:', err);
    }
  }

  return false;
}

/**
 * 跨宿主环境在系统默认浏览器中打开外部链接
 */
export function openExternalUrl(url: string): void {
  const platform = getRuntimePlatform();
  switch (platform) {
    case 'utools':
      if (window.utools?.shellOpenExternal) {
        window.utools.shellOpenExternal(url);
        return;
      }
      break;
    case 'electron':
    case 'browser':
      break;
    default:
      assertUnreachablePlatform(platform);
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function inferImageExtension(mime: string, url: string): string {
  const cleanMime = mime.split(';')[0]?.trim().toLowerCase() || '';
  if (cleanMime === 'image/avif') return 'avif';
  if (cleanMime === 'image/x-icon' || cleanMime === 'image/vnd.microsoft.icon') return 'ico';

  const fromMime = cleanMime ? getExtFromMime(cleanMime) : 'img';
  if (fromMime !== 'img') return fromMime;

  if (url.startsWith('http://') || url.startsWith('https://')) {
    try {
      const pathname = new URL(url).pathname;
      const match = IMAGE_EXT_PATTERN.exec(pathname);
      if (match) {
        const ext = match[1].toLowerCase();
        return ext === 'jpeg' ? 'jpg' : ext;
      }
    } catch {
      // 忽略无效 URL
    }
  }

  return 'png';
}

function formatTimestampFilename(ext: string, now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `moment-note-${datePart}-${timePart}.${ext}`;
}

function buildDefaultImageFilename(url: string, ext: string, now: Date = new Date()): string {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    try {
      const pathname = new URL(url).pathname;
      const rawName = decodeURIComponent(pathname.split('/').pop() || '');
      const withoutControlChars = Array.from(rawName)
        .filter(ch => ch.charCodeAt(0) >= 32)
        .join('');
      const sanitized = withoutControlChars.replace(/[\\/:*?"<>|]+/g, '').trim();
      if (sanitized && IMAGE_EXT_PATTERN.test(sanitized)) {
        return sanitized;
      }
    } catch {
      // 忽略无效 URL，回退时间戳文件名
    }
  }
  return formatTimestampFilename(ext, now);
}

async function resolveImageBinary(
  url: string
): Promise<{ bytes: Uint8Array; mime: string; ext: string } | null> {
  if (url.startsWith('data:')) {
    const commaIdx = url.indexOf(',');
    if (commaIdx === -1) return null;

    const meta = url.slice(5, commaIdx);
    const rawData = url.slice(commaIdx + 1);
    const isBase64 = /;base64/i.test(meta);
    const mime = meta.replace(/;base64/i, '').split(';')[0]?.trim().toLowerCase() || 'image/png';

    const bytes = isBase64
      ? base64ToUint8Array(rawData)
      : typeof TextEncoder !== 'undefined'
        ? new TextEncoder().encode(decodeURIComponent(rawData))
        : new Uint8Array();

    if (bytes.byteLength === 0) return null;
    const ext = inferImageExtension(mime, url);
    return { bytes, mime, ext };
  }

  if (typeof fetch !== 'function') return null;

  try {
    const response = await fetch(url);
    if (!response.ok) return null;

    const blob = await response.blob();
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.byteLength === 0) return null;

    const blobMime = blob.type?.split(';')[0]?.trim().toLowerCase() || '';
    const headerMime = response.headers?.get?.('content-type')?.split(';')[0]?.trim().toLowerCase() || '';
    let mime =
      (blobMime.startsWith('image/') ? blobMime : '') ||
      (headerMime.startsWith('image/') ? headerMime : '');

    const ext = inferImageExtension(mime, url);
    if (!mime) {
      mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
    }

    return { bytes, mime, ext };
  } catch (error) {
    console.error('resolveImageBinary fetch failed:', error);
    return null;
  }
}

/**
 * 跨宿主环境下载/保存图片到本地文件
 * - uTools：弹出保存框并通过 window.services.writeImageFile 写盘
 * - Electron：通过 desktopBridge 调用主进程保存框与二进制写盘
 * - 浏览器：降级为 Blob ObjectURL 触发下载
 */
export async function saveImageFromUrl(
  url: string,
  options?: { filename?: string }
): Promise<SaveImageResult> {
  if (!url) return 'failed';

  const payload = await resolveImageBinary(url);
  if (!payload) return 'failed';

  const filename = options?.filename || buildDefaultImageFilename(url, payload.ext);

  const platform = getRuntimePlatform();
  switch (platform) {
    case 'utools':
      if (typeof window !== 'undefined' && window.services?.writeImageFile && window.utools?.showSaveDialog) {
        try {
          const downloadsPath = window.utools.getPath('downloads');
          const separator = downloadsPath.endsWith('/') || downloadsPath.endsWith('\\') ? '' : '/';
          const defaultPath = `${downloadsPath}${separator}${filename}`;

          const savePath = window.utools.showSaveDialog({
            title: '保存图片',
            defaultPath,
            buttonLabel: '保存',
            filters: [
              { name: 'Image Files', extensions: [payload.ext] },
              { name: 'All Files', extensions: ['*'] }
            ]
          });

          if (!savePath) return 'canceled';

          const base64Url = `data:${payload.mime};base64,${uint8ArrayToBase64(payload.bytes)}`;
          const writtenPath = window.services.writeImageFile(base64Url, savePath);
          if (writtenPath) return 'success';
        } catch (error) {
          console.error('uTools saveImageFromUrl failed, falling back to browser download:', error);
        }
      }
      break;
    case 'electron': {
      const result = await desktopBridge.saveBinaryFile({
        data: payload.bytes,
        filename,
        filterName: 'Image Files',
        extensions: [payload.ext]
      });
      if (result !== 'failed') return result;
      break;
    }
    case 'browser':
      break;
    default:
      assertUnreachablePlatform(platform);
  }

  if (
    typeof document !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    try {
      const blob = new Blob([payload.bytes.slice().buffer], { type: payload.mime });
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objectUrl);
      return 'fallback';
    } catch (error) {
      console.error('Browser image download fallback failed:', error);
      return 'failed';
    }
  }

  return 'failed';
}
