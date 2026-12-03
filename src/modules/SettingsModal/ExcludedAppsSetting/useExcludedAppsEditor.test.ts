import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useDesktopStore } from '@stores/desktopStore';
import { useUiStore } from '@stores/uiStore';
import { desktopBridge } from '../../../infrastructure/desktop/desktopBridge';
import { useExcludedAppsEditor } from './useExcludedAppsEditor';

describe('useExcludedAppsEditor', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.restoreAllMocks();
    (globalThis as any).window = {
      desktop: {
        platform: 'electron',
        applyWindowSettings: vi.fn(async () => ({ ok: true, backend: 'accelerator' as const })),
        setTriggerPaused: vi.fn(),
        suspendAutoHideUntilFocus: vi.fn(),
        saveTextFile: vi.fn(() => 'success' as const),
        listRunningApps: vi.fn(async () => [
          {
            processName: 'wechat.exe',
            displayName: '微信',
            windowTitle: '微信',
            executablePath: 'C:\\WeChat\\WeChat.exe',
            iconDataUrl: 'data:image/png;base64,wechat'
          }
        ]),
        pickAppFiles: vi.fn(async () => ({
          status: 'selected' as const,
          apps: [
            {
              processName: 'yuanshen.exe',
              displayName: '原神',
              windowTitle: '',
              executablePath: 'D:\\Game\\YuanShen.exe'
            }
          ]
        })),
        captureNextForegroundApp: vi.fn(async () => ({
          status: 'captured' as const,
          app: {
            processName: 'code.exe',
            displayName: 'Visual Studio Code',
            windowTitle: 'moment-notes'
          }
        })),
        cancelCaptureForegroundApp: vi.fn(),
        getAppIcons: vi.fn(async () => ({}))
      }
    };
  });

  it('手动输入校验 .lnk 引导与程序名规范化添加', async () => {
    const desktopStore = useDesktopStore();
    await desktopStore.init();

    const editor = useExcludedAppsEditor();
    editor.toggleManualInput();
    expect(editor.manualInputOpen.value).toBe(true);

    editor.manualInput.value = 'WeChat.lnk';
    await editor.submitManualInput();
    expect(editor.manualError.value).toContain('快捷方式');

    editor.manualInput.value = 'Steam';
    await editor.submitManualInput();
    expect(editor.manualError.value).toBe('');
    expect(editor.manualInputOpen.value).toBe(false);
    expect(desktopStore.excludedApps).toEqual([{ processName: 'steam.exe', displayName: 'steam' }]);
  });

  it('挑选运行中应用支持一键切换添加与移除', async () => {
    const desktopStore = useDesktopStore();
    await desktopStore.init();

    const editor = useExcludedAppsEditor();
    await editor.togglePicker();
    expect(editor.pickerOpen.value).toBe(true);
    expect(editor.filteredRunningApps.value).toHaveLength(1);

    const target = editor.filteredRunningApps.value[0];
    await editor.toggleRunningApp(target);
    expect(editor.isExcluded('wechat.exe')).toBe(true);
    expect(editor.iconMap['C:\\WeChat\\WeChat.exe']).toBe('data:image/png;base64,wechat');

    await editor.toggleRunningApp(target);
    expect(editor.isExcluded('wechat.exe')).toBe(false);
  });

  it('切窗口识别与选择文件添加正确更新名单与提示', async () => {
    const desktopStore = useDesktopStore();
    const uiStore = useUiStore();
    await desktopStore.init();

    const editor = useExcludedAppsEditor();
    await editor.startCapture();
    expect(editor.isCapturing.value).toBe(false);
    expect(editor.isExcluded('code.exe')).toBe(true);
    expect(uiStore.toastMessage).toContain('Visual Studio Code');

    await editor.pickFromFiles();
    expect(editor.isExcluded('yuanshen.exe')).toBe(true);
    expect(uiStore.toastMessage).toContain('已添加 1 个应用');

    const cancelSpy = vi.spyOn(desktopBridge, 'cancelCaptureForegroundApp');
    editor.isCapturing.value = true;
    editor.cancelCapture();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(editor.isCapturing.value).toBe(false);
  });

  it('macOS 环境下手动输入裸名称应补全 .app，并支持 Bundle ID 与平台文案', async () => {
    (globalThis as any).window.desktop.osPlatform = 'darwin';

    const desktopStore = useDesktopStore();
    await desktopStore.init();

    const editor = useExcludedAppsEditor();
    expect(editor.pickFilesTooltip.value).toContain('.app');
    expect(editor.manualInputPlaceholder.value).toContain('Bundle ID');

    editor.manualInput.value = 'Safari';
    await editor.submitManualInput();
    expect(desktopStore.excludedApps).toContainEqual({
      processName: 'safari.app',
      displayName: 'safari'
    });

    editor.manualInput.value = 'com.tencent.xinWeChat';
    await editor.submitManualInput();
    expect(desktopStore.excludedApps).toContainEqual({
      processName: 'com.tencent.xinwechat',
      displayName: 'com.tencent.xinwechat'
    });
  });
});
