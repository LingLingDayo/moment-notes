import { describe, expect, it, vi } from 'vitest';
import type { ExcludedAppRule } from '../../../src/domain/desktop/ExcludedApp';
import { TriggerExclusionController, type ForegroundWatcherPort, type TriggerPausePort } from './TriggerExclusionController';
import { isIgnorableSystemSnapshot, type ForegroundAppSnapshot } from './types';

const createMockHarness = () => {
  let current: ForegroundAppSnapshot | null = null;
  const listeners = new Set<(snapshot: ForegroundAppSnapshot) => void>();
  const owners = new Set<string>();

  const foregroundApps: ForegroundWatcherPort = {
    getCurrentApp: () => current,
    onForegroundChange: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    acquireWatcher: vi.fn((ownerId: string) => {
      owners.add(ownerId);
    }),
    releaseWatcher: vi.fn((ownerId: string) => {
      owners.delete(ownerId);
    })
  };

  const triggers: TriggerPausePort = {
    setPauseReason: vi.fn()
  };

  const emitForeground = (snapshot: ForegroundAppSnapshot) => {
    current = snapshot;
    for (const listener of listeners) listener(snapshot);
  };

  return { foregroundApps, triggers, emitForeground };
};

const rules: ExcludedAppRule[] = [
  { processName: 'yuanshen.exe', displayName: '原神' },
  { processName: 'wechat.exe', displayName: '微信' }
];

describe('TriggerExclusionController', () => {
  it('空名单或触发器停用时不启动前台监听', () => {
    const { foregroundApps, triggers } = createMockHarness();
    const controller = new TriggerExclusionController({
      foregroundApps,
      triggers,
      selfPid: 9999
    });

    controller.update({ triggerEnabled: true, excludedApps: [] });
    expect(foregroundApps.acquireWatcher).not.toHaveBeenCalled();
    expect(foregroundApps.releaseWatcher).toHaveBeenCalledWith('exclusion');
    expect(triggers.setPauseReason).toHaveBeenLastCalledWith('excluded-app', false);

    controller.update({ triggerEnabled: false, excludedApps: rules });
    expect(foregroundApps.acquireWatcher).not.toHaveBeenCalled();
    expect(controller.isCurrentlyExcluded()).toBe(false);
  });

  it('切入屏蔽应用时暂停触发器，切出后恢复（大小写不敏感）', () => {
    const { foregroundApps, triggers, emitForeground } = createMockHarness();
    const controller = new TriggerExclusionController({
      foregroundApps,
      triggers,
      selfPid: 9999
    });

    controller.update({ triggerEnabled: true, excludedApps: rules });
    expect(foregroundApps.acquireWatcher).toHaveBeenCalledWith('exclusion');

    emitForeground({
      pid: 1234,
      processName: 'YuanShen.EXE',
      displayName: '原神',
      windowTitle: '原神'
    });
    expect(controller.isCurrentlyExcluded()).toBe(true);
    expect(triggers.setPauseReason).toHaveBeenLastCalledWith('excluded-app', true);

    emitForeground({
      pid: 5678,
      processName: 'chrome.exe',
      displayName: 'Chrome',
      windowTitle: '新标签页'
    });
    expect(controller.isCurrentlyExcluded()).toBe(false);
    expect(triggers.setPauseReason).toHaveBeenLastCalledWith('excluded-app', false);
  });

  it('拾光便签自身窗口聚焦时强制不屏蔽', () => {
    const { foregroundApps, triggers, emitForeground } = createMockHarness();
    const controller = new TriggerExclusionController({
      foregroundApps,
      triggers,
      selfPid: 4242
    });

    controller.update({
      triggerEnabled: true,
      excludedApps: [{ processName: 'moment-notes.exe', displayName: '拾光便签' }]
    });

    emitForeground({
      pid: 4242,
      processName: 'moment-notes.exe',
      displayName: '拾光便签',
      windowTitle: '拾光便签'
    });
    expect(controller.isCurrentlyExcluded()).toBe(false);
    expect(triggers.setPauseReason).toHaveBeenLastCalledWith('excluded-app', false);
  });

  it('名单更新时基于当前前台窗口立即重算屏蔽状态', () => {
    const { foregroundApps, triggers, emitForeground } = createMockHarness();
    const controller = new TriggerExclusionController({
      foregroundApps,
      triggers,
      selfPid: 9999
    });

    emitForeground({
      pid: 2222,
      processName: 'WeChat.exe',
      displayName: '微信',
      windowTitle: '微信'
    });

    controller.update({ triggerEnabled: true, excludedApps: rules });
    expect(controller.isCurrentlyExcluded()).toBe(true);
    expect(triggers.setPauseReason).toHaveBeenLastCalledWith('excluded-app', true);

    controller.update({ triggerEnabled: true, excludedApps: [rules[0]] });
    expect(controller.isCurrentlyExcluded()).toBe(false);
    expect(triggers.setPauseReason).toHaveBeenLastCalledWith('excluded-app', false);

    controller.dispose();
    expect(foregroundApps.releaseWatcher).toHaveBeenCalledWith('exclusion');
  });

  it('macOS 手动输入 .app 名称时可通过 executablePath 命中前台应用快照', () => {
    const { foregroundApps, triggers, emitForeground } = createMockHarness();
    const controller = new TriggerExclusionController({
      foregroundApps,
      triggers,
      selfPid: 9999
    });

    controller.update({
      triggerEnabled: true,
      excludedApps: [{ processName: 'wechat.app', displayName: 'WeChat' }]
    });

    emitForeground({
      pid: 300,
      processName: 'com.tencent.xinwechat',
      displayName: '微信',
      windowTitle: '',
      executablePath: '/Applications/WeChat.app'
    });
    expect(controller.isCurrentlyExcluded()).toBe(true);

    controller.dispose();
  });
});

describe('isIgnorableSystemSnapshot', () => {
  it('过滤自身进程、桌面壳窗口类名与系统壳进程', () => {
    expect(
      isIgnorableSystemSnapshot(
        { pid: 100, processName: 'app.exe', displayName: 'App', windowTitle: 'App' },
        100
      )
    ).toBe(true);

    expect(
      isIgnorableSystemSnapshot(
        {
          pid: 200,
          processName: 'explorer.exe',
          displayName: '文件资源管理器',
          windowTitle: '',
          windowClass: 'Shell_TrayWnd'
        },
        100
      )
    ).toBe(true);

    expect(
      isIgnorableSystemSnapshot(
        {
          pid: 300,
          processName: 'StartMenuExperienceHost.exe',
          displayName: '开始菜单',
          windowTitle: '开始'
        },
        100
      )
    ).toBe(true);

    expect(
      isIgnorableSystemSnapshot(
        {
          pid: 400,
          processName: 'explorer.exe',
          displayName: '文件资源管理器',
          windowTitle: '文档',
          windowClass: 'CabinetWClass'
        },
        100
      )
    ).toBe(false);
  });
});
