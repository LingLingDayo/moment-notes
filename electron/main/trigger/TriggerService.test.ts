import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlobalTrigger } from '../../../src/domain/desktop/GlobalTrigger';
import type { TriggerBackendInstance } from './types';

const mockAcceleratorBackend: TriggerBackendInstance = {
  kind: 'accelerator',
  setPaused: vi.fn(),
  dispose: vi.fn()
};

const mockHookBackend: TriggerBackendInstance = {
  kind: 'hook',
  setPaused: vi.fn(),
  dispose: vi.fn()
};

vi.mock('./acceleratorBackend', () => ({
  createAcceleratorBackend: vi.fn(() => mockAcceleratorBackend)
}));

vi.mock('./hookBackend', () => ({
  createHookBackend: vi.fn(async () => mockHookBackend)
}));

import { TriggerService } from './TriggerService';

const ACCELERATOR_TRIGGER: GlobalTrigger = {
  enabled: true,
  modifiers: ['ctrl', 'alt'],
  input: { device: 'keyboard', code: 'KeyN' },
  gesture: 'press',
  holdMs: 500
};

const DOUBLE_CTRL_TRIGGER: GlobalTrigger = {
  enabled: true,
  modifiers: [],
  input: { device: 'keyboard', code: 'ControlLeft' },
  gesture: 'double',
  holdMs: 500
};

describe('TriggerService 多原因暂停管理', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('recording 与 excluded-app 两种暂停原因互不覆盖，全部解除后才恢复后端', async () => {
    const service = new TriggerService(vi.fn());
    const result = await service.apply(ACCELERATOR_TRIGGER);
    expect(result).toEqual({ ok: true, backend: 'accelerator' });
    expect(mockAcceleratorBackend.setPaused).toHaveBeenLastCalledWith(false);

    service.setPauseReason('excluded-app', true);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenCalledTimes(2);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenLastCalledWith(true);

    // 录制开始并结束时，excluded-app 仍处于激活状态，不能误恢复热键
    service.setPaused(true);
    service.setPaused(false);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenCalledTimes(2);

    // 切出屏蔽应用后才真正恢复
    service.setPauseReason('excluded-app', false);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenCalledTimes(3);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenLastCalledWith(false);
  });

  it('suppressHookBriefly 仅对 hook 后端生效并在到期后恢复，不影响 accelerator 与其他暂停原因', async () => {
    const service = new TriggerService(vi.fn());

    // accelerator 后端下不应触发 setPaused
    await service.apply(ACCELERATOR_TRIGGER);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenCalledTimes(1);
    service.suppressHookBriefly(150);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenCalledTimes(1);

    // 切到 hook 后端后，仍处于静默期应以 paused=true 初始化，到期后自动恢复
    await service.apply(DOUBLE_CTRL_TRIGGER);
    expect(mockHookBackend.setPaused).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(150);
    expect(mockHookBackend.setPaused).toHaveBeenLastCalledWith(false);

    // 与 excluded-app 叠加时，静默到期也不能误恢复
    service.setPauseReason('excluded-app', true);
    expect(mockHookBackend.setPaused).toHaveBeenLastCalledWith(true);
    service.suppressHookBriefly(100);
    vi.advanceTimersByTime(100);
    expect(mockHookBackend.setPaused).toHaveBeenLastCalledWith(true);

    service.setPauseReason('excluded-app', false);
    expect(mockHookBackend.setPaused).toHaveBeenLastCalledWith(false);
    service.dispose();
  });

  it('suppressTriggersBriefly 会暂停当前后端，到期后才恢复，且不覆盖其他暂停原因', async () => {
    const service = new TriggerService(vi.fn());
    await service.apply(ACCELERATOR_TRIGGER);

    service.suppressTriggersBriefly(500);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(500);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenLastCalledWith(false);

    service.setPauseReason('excluded-app', true);
    service.suppressTriggersBriefly(100);
    vi.advanceTimersByTime(100);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenLastCalledWith(true);
    service.setPauseReason('excluded-app', false);
    expect(mockAcceleratorBackend.setPaused).toHaveBeenLastCalledWith(false);
    service.dispose();
  });
});
