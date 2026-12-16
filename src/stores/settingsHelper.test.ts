import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { AppSettings } from '@type';
import { DETACHED_EDGE_DOCKING_SETTING } from '../domain/desktop/DesktopSettings';
import { settingRepository } from '../infrastructure/storage/SettingRepository';
import { setDetachedNoteWindowEdgeDockingEnabled } from '../infrastructure/windows/detachedNoteWindow';
import { useDesktopStore } from './desktopStore';
import { applySettings, getCurrentSettings } from './settingsHelper';

vi.mock('../infrastructure/windows/detachedNoteWindow', () => ({
  setDetachedNoteWindowEdgeDockingEnabled: vi.fn()
}));

describe('settingsHelper', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    setActivePinia(undefined);
  });

  it('备份恢复保留自定义列数及对应模式', () => {
    const settings = getCurrentSettings({ gridColumns: 'custom', customGridColumns: 9 }, {}, { shortcuts: [] }, {});
    expect(settings).toMatchObject({ gridColumns: 'custom', customGridColumns: 9 });

    const setSetting = vi.fn();
    applySettings({ gridColumns: settings.gridColumns, customGridColumns: settings.customGridColumns },
      { setSetting }, {}, {}, {});
    expect(setSetting.mock.calls).toEqual([['gridColumns', 'custom'], ['customGridColumns', 9]]);
  });

  it('备份恢复保留渐变透明度，并忽略旧备份缺失值和越界值', () => {
    const settings = getCurrentSettings({ gradientOpacity: 35 }, {}, { shortcuts: [] }, {});
    expect(settings.gradientOpacity).toBe(35);
    const setSetting = vi.fn();
    applySettings({ gradientOpacity: settings.gradientOpacity }, { setSetting }, {}, {}, {});
    expect(setSetting).toHaveBeenCalledWith('gradientOpacity', 35);
    applySettings({}, { setSetting }, {}, {}, {});
    applySettings({ gradientOpacity: 101 }, { setSetting }, {}, {}, {});
    expect(setSetting).toHaveBeenCalledTimes(1);
  });

  it('导出和恢复便签左上角操作栏偏好，仅接受已注册的选项', () => {
    const settings = getCurrentSettings({ noteHeaderActionsMode: 'hover' }, {}, { shortcuts: [] }, {});
    expect(settings.noteHeaderActionsMode).toBe('hover');
    const setSetting = vi.fn();
    applySettings({ noteHeaderActionsMode: settings.noteHeaderActionsMode }, { setSetting }, {}, {}, {});
    expect(setSetting).toHaveBeenCalledWith('noteHeaderActionsMode', 'hover');

    setSetting.mockClear();
    applySettings({ noteHeaderActionsMode: 'never' } as unknown as AppSettings, { setSetting }, {}, {}, {});
    expect(setSetting).not.toHaveBeenCalled();
  });

  it('应通过设置 Codec 应用合法的双击动作', () => {
    const setDoubleClickNoteAction = vi.fn();

    applySettings(
      { doubleClickNoteAction: 'fullscreen' },
      { setDoubleClickNoteAction },
      {},
      {},
      {}
    );

    expect(setDoubleClickNoteAction).toHaveBeenCalledWith('fullscreen');
  });

  it('应忽略备份中的非法双击动作', () => {
    const setDoubleClickNoteAction = vi.fn();
    const settings = { doubleClickNoteAction: 'invalid' } as unknown as AppSettings;

    applySettings(settings, { setDoubleClickNoteAction }, {}, {}, {});

    expect(setDoubleClickNoteAction).not.toHaveBeenCalled();
  });

  it('应导出并应用 Ctrl+双击 快捷动作', () => {
    const settings = getCurrentSettings(
      { ctrlDoubleClickNoteAction: 'edit' },
      { sortMode: 'date', sortOrder: 'desc' },
      { shortcuts: [] },
      { collapsedCategoryIds: [] }
    );
    expect(settings.ctrlDoubleClickNoteAction).toBe('edit');

    const setCtrlDoubleClickNoteAction = vi.fn();
    applySettings(
      { ctrlDoubleClickNoteAction: 'delete' },
      { setCtrlDoubleClickNoteAction },
      {},
      {},
      {}
    );
    expect(setCtrlDoubleClickNoteAction).toHaveBeenCalledWith('delete');
  });

  it('应忽略备份中的非法 Ctrl+双击 动作', () => {
    const setCtrlDoubleClickNoteAction = vi.fn();
    const settings = { ctrlDoubleClickNoteAction: 'invalid' } as unknown as AppSettings;

    applySettings(settings, { setCtrlDoubleClickNoteAction }, {}, {}, {});

    expect(setCtrlDoubleClickNoteAction).not.toHaveBeenCalled();
  });

  it('应正确应用与导出 enableImmersiveFullscreen 设置', () => {
    const setEnableImmersiveFullscreen = vi.fn();

    applySettings(
      { enableImmersiveFullscreen: true },
      { setEnableImmersiveFullscreen },
      {},
      {},
      {}
    );

    expect(setEnableImmersiveFullscreen).toHaveBeenCalledWith(true);
  });

  it.each(['electron', 'utools'] as const)('%s 初始化、恢复备份时向对应宿主同步贴边开关', async platform => {
    setActivePinia(createPinia());
    const db = new Map([[DETACHED_EDGE_DOCKING_SETTING.storageKey, 'true']]);
    const applyWindowSettings = vi.fn(async () => ({ ok: true, backend: 'none' }));
    if (platform === 'electron') {
      vi.stubGlobal('window', { desktop: { platform, applyWindowSettings } });
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => db.get(key) ?? null,
        setItem: (key: string, value: string) => db.set(key, value)
      });
    } else {
      vi.stubGlobal('window', {
        utools: {
          dbStorage: {
            getItem: (key: string) => db.get(key) ?? null,
            setItem: (key: string, value: string) => db.set(key, value)
          }
        }
      });
    }

    const store = useDesktopStore();
    await store.init();
    const fallbackSetter = vi.fn();
    const args = [{ setSetting: fallbackSetter }, {}, { shortcuts: [] }, {}] as const;
    expect(getCurrentSettings(...args).detachedEdgeDocking).toBe(true);

    applySettings({ detachedEdgeDocking: false }, ...args);
    expect(store.detachedEdgeDocking).toBe(false);
    expect(getCurrentSettings(...args).detachedEdgeDocking).toBe(false);
    expect(settingRepository.get(DETACHED_EDGE_DOCKING_SETTING)).toBe(false);
    expect(fallbackSetter).not.toHaveBeenCalled();

    if (platform === 'electron') {
      expect(applyWindowSettings).toHaveBeenCalledTimes(2);
      expect(applyWindowSettings).toHaveBeenNthCalledWith(1, expect.objectContaining({ detachedEdgeDocking: true }));
      expect(applyWindowSettings).toHaveBeenNthCalledWith(2, expect.objectContaining({ detachedEdgeDocking: false }));
      expect(setDetachedNoteWindowEdgeDockingEnabled).not.toHaveBeenCalled();
    } else {
      expect(setDetachedNoteWindowEdgeDockingEnabled).toHaveBeenCalledTimes(2);
      expect(setDetachedNoteWindowEdgeDockingEnabled).toHaveBeenNthCalledWith(1, true);
      expect(setDetachedNoteWindowEdgeDockingEnabled).toHaveBeenNthCalledWith(2, false);
      expect(applyWindowSettings).not.toHaveBeenCalled();

      await store.init();
      expect(setDetachedNoteWindowEdgeDockingEnabled).toHaveBeenLastCalledWith(false);
    }
  });

  it('Browser 不应用也不导出贴边开关', () => {
    const setSetting = vi.fn();
    const args = [{ setSetting }, {}, { shortcuts: [] }, {}] as const;

    applySettings({ detachedEdgeDocking: false }, ...args);

    expect(setSetting).not.toHaveBeenCalled();
    expect(getCurrentSettings(...args)).not.toHaveProperty('detachedEdgeDocking');
    expect(setDetachedNoteWindowEdgeDockingEnabled).not.toHaveBeenCalled();
  });
});
