import { afterEach, describe, expect, it } from 'vitest';
import { getOsPlatform, isMacOS } from './platform';

const originalWindow = (globalThis as { window?: unknown }).window;
const originalNavigator = (globalThis as { navigator?: unknown }).navigator;

const setGlobalProp = (key: 'window' | 'navigator', value: unknown) => {
  if (value === undefined) {
    delete (globalThis as Record<string, unknown>)[key];
  } else {
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true
    });
  }
};

describe('platform OS detection', () => {
  afterEach(() => {
    setGlobalProp('window', originalWindow);
    setGlobalProp('navigator', originalNavigator);
  });

  it('无 DOM 环境下应安全返回 unknown', () => {
    setGlobalProp('window', undefined);
    setGlobalProp('navigator', undefined);
    expect(getOsPlatform()).toBe('unknown');
    expect(isMacOS()).toBe(false);
  });

  it('优先识别 Electron preload 注入的 osPlatform', () => {
    setGlobalProp('window', {
      desktop: { platform: 'electron', osPlatform: 'darwin' }
    });
    setGlobalProp('navigator', { platform: 'Win32' });
    expect(getOsPlatform()).toBe('darwin');
    expect(isMacOS()).toBe(true);
  });

  it('uTools 下优先读取 window.services.runtime.platform，并兼容 utools.isMacOS', () => {
    setGlobalProp('window', {
      services: { runtime: { platform: 'darwin', osRelease: '24.0.0' } }
    });
    expect(getOsPlatform()).toBe('darwin');
    expect(isMacOS()).toBe(true);

    setGlobalProp('window', {
      utools: {
        isMacOS: () => true,
        isWindows: () => false,
        isLinux: () => false
      }
    });
    expect(getOsPlatform()).toBe('darwin');
    expect(isMacOS()).toBe(true);
  });

  it('浏览器环境下应兼容 userAgentData、navigator.platform 与 userAgent', () => {
    setGlobalProp('window', {});
    setGlobalProp('navigator', {
      userAgentData: { platform: 'macOS' },
      platform: 'Win32',
      userAgent: 'Mozilla/5.0'
    });
    expect(getOsPlatform()).toBe('darwin');
    expect(isMacOS()).toBe(true);

    setGlobalProp('navigator', {
      platform: 'MacIntel',
      userAgent: 'Mozilla/5.0'
    });
    expect(getOsPlatform()).toBe('darwin');

    setGlobalProp('navigator', {
      platform: 'Win32',
      userAgent: 'Windows NT 10.0'
    });
    expect(getOsPlatform()).toBe('win32');
    expect(isMacOS()).toBe(false);

    setGlobalProp('navigator', {
      platform: '',
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64)'
    });
    expect(getOsPlatform()).toBe('linux');
  });
});
