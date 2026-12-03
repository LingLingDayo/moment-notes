export type RuntimePlatform = 'utools' | 'electron' | 'browser';

export const RUNTIME_PLATFORMS: readonly RuntimePlatform[] = ['utools', 'electron', 'browser'] as const;

/**
 * 用于 switch (platform) 分支的编译期穷尽校验，防止新增端被静默遗漏。
 */
export function assertUnreachablePlatform(platform: never): never {
  throw new Error(`Unsupported runtime platform: ${String(platform)}`);
}

export interface PlatformCapabilities {
  /** 独立悬浮便签窗口是否展示原生置顶与最小化收起按钮 */
  readonly nativeDetachedWindowControls: boolean;
  /** 侧边栏顶部是否显示应用品牌 Logo 标题栏 */
  readonly sidebarBrandHeader: boolean;
  /** 版本升级前是否自动将历史数据写入预更新备份 */
  readonly preUpdateAutoBackup: boolean;
  /** 是否启用桌面客户端 Fluent 风格滚动条与渐变底色壳样式 */
  readonly fluentDesktopShell: boolean;
}

export const PLATFORM_CAPABILITIES: Record<RuntimePlatform, PlatformCapabilities> = {
  utools: {
    nativeDetachedWindowControls: true,
    sidebarBrandHeader: false,
    preUpdateAutoBackup: true,
    fluentDesktopShell: true
  },
  electron: {
    nativeDetachedWindowControls: true,
    sidebarBrandHeader: true,
    preUpdateAutoBackup: true,
    fluentDesktopShell: true
  },
  browser: {
    nativeDetachedWindowControls: false,
    sidebarBrandHeader: true,
    preUpdateAutoBackup: false,
    fluentDesktopShell: false
  }
};

export const getPlatformCapabilities = (platform: RuntimePlatform): PlatformCapabilities =>
  PLATFORM_CAPABILITIES[platform];
