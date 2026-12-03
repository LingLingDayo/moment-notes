import { describe, expect, it } from 'vitest';
import {
  assertUnreachablePlatform,
  getPlatformCapabilities,
  PLATFORM_CAPABILITIES,
  RUNTIME_PLATFORMS
} from './RuntimePlatform';

describe('RuntimePlatform', () => {
  it('RUNTIME_PLATFORMS 全部成员均应在能力矩阵中有完整定义', () => {
    expect(Object.keys(PLATFORM_CAPABILITIES).sort()).toEqual([...RUNTIME_PLATFORMS].sort());
    for (const platform of RUNTIME_PLATFORMS) {
      const caps = getPlatformCapabilities(platform);
      expect(typeof caps.nativeDetachedWindowControls).toBe('boolean');
      expect(typeof caps.sidebarBrandHeader).toBe('boolean');
      expect(typeof caps.preUpdateAutoBackup).toBe('boolean');
      expect(typeof caps.fluentDesktopShell).toBe('boolean');
    }
  });

  it('三端能力矩阵配置应符合预期边界', () => {
    expect(getPlatformCapabilities('utools')).toEqual({
      nativeDetachedWindowControls: true,
      sidebarBrandHeader: false,
      preUpdateAutoBackup: true,
      fluentDesktopShell: true
    });

    expect(getPlatformCapabilities('electron')).toEqual({
      nativeDetachedWindowControls: true,
      sidebarBrandHeader: true,
      preUpdateAutoBackup: true,
      fluentDesktopShell: true
    });

    expect(getPlatformCapabilities('browser')).toEqual({
      nativeDetachedWindowControls: false,
      sidebarBrandHeader: true,
      preUpdateAutoBackup: false,
      fluentDesktopShell: false
    });
  });

  it('assertUnreachablePlatform 遇到未知平台时应抛出明确错误', () => {
    expect(() => assertUnreachablePlatform('unknown' as never)).toThrow(
      'Unsupported runtime platform: unknown'
    );
  });
});
