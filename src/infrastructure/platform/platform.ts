import {
  assertUnreachablePlatform,
  getPlatformCapabilities,
  type PlatformCapabilities,
  type RuntimePlatform
} from '../../domain/platform/RuntimePlatform';

export {
  assertUnreachablePlatform,
  getPlatformCapabilities,
  type PlatformCapabilities,
  type RuntimePlatform
};

export type OsPlatform = 'darwin' | 'win32' | 'linux' | 'unknown';

const matchOsPlatform = (raw: unknown): OsPlatform | null => {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  if (value === 'darwin' || value.includes('mac')) return 'darwin';
  if (value === 'win32' || value.includes('win')) return 'win32';
  if (value === 'linux' || value.includes('linux')) return 'linux';
  return null;
};

/**
 * 识别当前宿主操作系统。
 * 优先级：Electron preload > uTools preload runtime > uTools API > 浏览器 navigator > unknown
 */
export const getOsPlatform = (): OsPlatform => {
  if (typeof window !== 'undefined') {
    const electronOs = matchOsPlatform(window.desktop?.osPlatform);
    if (electronOs) return electronOs;

    const utoolsRuntimeOs = matchOsPlatform(window.services?.runtime?.platform);
    if (utoolsRuntimeOs) return utoolsRuntimeOs;

    const utools = window.utools as
      | (typeof window.utools & {
          isMacOS?: () => boolean;
          isWindows?: () => boolean;
          isLinux?: () => boolean;
        })
      | undefined;
    if (utools) {
      try {
        if (utools.isMacOS?.()) return 'darwin';
        if (utools.isWindows?.()) return 'win32';
        if (utools.isLinux?.()) return 'linux';
      } catch {
        // 忽略宿主 API 异常，继续回退到 navigator
      }
    }
  }

  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    const candidates = [nav.userAgentData?.platform, nav.platform, nav.userAgent];
    for (const candidate of candidates) {
      const matched = matchOsPlatform(candidate);
      if (matched) return matched;
    }
  }

  return 'unknown';
};

export const isMacOS = (): boolean => getOsPlatform() === 'darwin';

/**
 * 识别当前运行形态。
 * - utools：作为 uTools 插件运行（存在 window.utools）
 * - electron：作为独立桌面应用运行（preload 注入了 window.desktop）
 * - browser：普通浏览器，仅用于开发调试或网页版
 */
export const getRuntimePlatform = (): RuntimePlatform => {
  if (typeof window === 'undefined') return 'browser';
  if (typeof window.utools !== 'undefined') return 'utools';
  if (window.desktop?.platform === 'electron') return 'electron';
  return 'browser';
};

/**
 * 获取当前宿主操作系统的内核版本号。
 */
export const getOsRelease = (): string => {
  if (typeof window === 'undefined') return '';
  const platform = getRuntimePlatform();
  switch (platform) {
    case 'electron':
      return window.desktop?.osRelease ?? '';
    case 'utools':
      return window.services?.runtime?.osRelease ?? '';
    case 'browser':
      return '';
    default:
      return assertUnreachablePlatform(platform);
  }
};

export const getCurrentPlatformCapabilities = (): PlatformCapabilities =>
  getPlatformCapabilities(getRuntimePlatform());

export const isUTools = (): boolean => getRuntimePlatform() === 'utools';
export const isElectron = (): boolean => getRuntimePlatform() === 'electron';
export const isBrowser = (): boolean => getRuntimePlatform() === 'browser';
