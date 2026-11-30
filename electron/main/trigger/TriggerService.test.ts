import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GLOBAL_TRIGGER } from '../../../src/domain/desktop/GlobalTrigger';
import type { TriggerBackendInstance } from './types';

const mockBackend: TriggerBackendInstance = {
  kind: 'accelerator',
  setPaused: vi.fn(),
  dispose: vi.fn()
};

vi.mock('./acceleratorBackend', () => ({
  createAcceleratorBackend: vi.fn(() => mockBackend)
}));

vi.mock('./hookBackend', () => ({
  createHookBackend: vi.fn(async () => mockBackend)
}));

import { TriggerService } from './TriggerService';

describe('TriggerService 多原因暂停管理', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('recording 与 excluded-app 两种暂停原因互不覆盖，全部解除后才恢复后端', async () => {
    const service = new TriggerService(vi.fn());
    const result = await service.apply(DEFAULT_GLOBAL_TRIGGER);
    expect(result).toEqual({ ok: true, backend: 'accelerator' });
    expect(mockBackend.setPaused).toHaveBeenLastCalledWith(false);

    service.setPauseReason('excluded-app', true);
    expect(mockBackend.setPaused).toHaveBeenCalledTimes(2);
    expect(mockBackend.setPaused).toHaveBeenLastCalledWith(true);

    // 录制开始并结束时，excluded-app 仍处于激活状态，不能误恢复热键
    service.setPaused(true);
    service.setPaused(false);
    expect(mockBackend.setPaused).toHaveBeenCalledTimes(2);

    // 切出屏蔽应用后才真正恢复
    service.setPauseReason('excluded-app', false);
    expect(mockBackend.setPaused).toHaveBeenCalledTimes(3);
    expect(mockBackend.setPaused).toHaveBeenLastCalledWith(false);
  });
});
