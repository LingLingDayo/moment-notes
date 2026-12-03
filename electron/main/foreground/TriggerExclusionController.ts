import { isProcessExcluded, type ExcludedAppRule } from '../../../src/domain/desktop/ExcludedApp';
import type { TriggerPauseReason } from '../trigger/TriggerService';
import type { ForegroundAppSnapshot } from './types';

export interface ForegroundWatcherPort {
  getCurrentApp(): ForegroundAppSnapshot | null;
  onForegroundChange(listener: (snapshot: ForegroundAppSnapshot) => void): () => void;
  acquireWatcher(ownerId: string): void;
  releaseWatcher(ownerId: string): void;
}

export interface TriggerPausePort {
  setPauseReason(reason: TriggerPauseReason, paused: boolean): void;
}

export interface TriggerExclusionControllerOptions {
  foregroundApps: ForegroundWatcherPort;
  triggers: TriggerPausePort;
  selfPid?: number;
}

const EXCLUSION_WATCHER_OWNER = 'exclusion';

/**
 * 协调「当前前台应用」与「全局触发器暂停状态」：
 * - 只有触发器启用且屏蔽名单非空时才启动前台监听
 * - 切到名单内的软件/游戏时暂停全局触发器（在系统快捷键模式下会动态释放热键以便按键透传）
 * - 切到拾光便签自身窗口时强制不屏蔽，确保随时可用快捷键收起
 */
export class TriggerExclusionController {
  private readonly foregroundApps: ForegroundWatcherPort;
  private readonly triggers: TriggerPausePort;
  private readonly selfPid: number;
  private readonly unsubscribe: () => void;

  private triggerEnabled = false;
  private excludedApps: ExcludedAppRule[] = [];
  private currentlyExcluded = false;

  constructor(options: TriggerExclusionControllerOptions) {
    this.foregroundApps = options.foregroundApps;
    this.triggers = options.triggers;
    this.selfPid = options.selfPid ?? process.pid;
    this.unsubscribe = this.foregroundApps.onForegroundChange(snapshot => {
      this.evaluateSnapshot(snapshot);
    });
  }

  update(params: { triggerEnabled: boolean; excludedApps: readonly ExcludedAppRule[] }): void {
    this.triggerEnabled = params.triggerEnabled;
    this.excludedApps = [...params.excludedApps];

    const shouldWatch = this.triggerEnabled && this.excludedApps.length > 0;
    if (shouldWatch) {
      this.foregroundApps.acquireWatcher(EXCLUSION_WATCHER_OWNER);
      this.evaluateSnapshot(this.foregroundApps.getCurrentApp());
    } else {
      this.foregroundApps.releaseWatcher(EXCLUSION_WATCHER_OWNER);
      this.setExcludedState(false);
    }
  }

  isCurrentlyExcluded(): boolean {
    return this.currentlyExcluded;
  }

  dispose(): void {
    this.unsubscribe();
    this.foregroundApps.releaseWatcher(EXCLUSION_WATCHER_OWNER);
    this.setExcludedState(false);
  }

  private evaluateSnapshot(snapshot: ForegroundAppSnapshot | null): void {
    if (!this.triggerEnabled || this.excludedApps.length === 0 || !snapshot) {
      this.setExcludedState(false);
      return;
    }

    // 防呆：便签窗口自己处于前台时永远不屏蔽，保证按键可以收起窗口
    if (snapshot.pid === this.selfPid) {
      this.setExcludedState(false);
      return;
    }

    const excluded =
      isProcessExcluded(snapshot.processName, this.excludedApps) ||
      (snapshot.executablePath
        ? isProcessExcluded(snapshot.executablePath, this.excludedApps)
        : false);
    this.setExcludedState(excluded);
  }

  private setExcludedState(excluded: boolean): void {
    this.currentlyExcluded = excluded;
    this.triggers.setPauseReason('excluded-app', excluded);
  }
}
