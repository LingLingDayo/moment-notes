import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildDetachedNoteWindowBrowserUrl,
  buildDetachedNoteWindowPath,
  buildDetachedNoteWindowUrl,
  computeDetachedNoteMaximizeToggle,
  createDetachedNoteWindowOptions,
  getDetachedNoteId,
  handleDetachedNoteReady,
  isDetachedNoteWindow,
  isWindows10ClientEdgeClip,
  isWindowsRuntime,
  minimizeDetachedNoteWindow,
  resolveWindowBoundsApplyOrder,
  subscribeDetachedNoteWindowEvents
} from './detachedNoteWindow';

describe('detachedNoteWindow', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('应从独立便签窗口参数中解析便签 ID', () => {
    expect(getDetachedNoteId('?view=detached-note&noteId=note-1')).toBe('note-1');
    expect(isDetachedNoteWindow('?view=detached-note&noteId=note-1')).toBe(true);
  });

  it('缺少视图标识或便签 ID 时不应识别为独立便签窗口', () => {
    expect(getDetachedNoteId('?noteId=note-1')).toBeNull();
    expect(getDetachedNoteId('?view=detached-note')).toBeNull();
    expect(isDetachedNoteWindow('?view=dashboard&noteId=note-1')).toBe(false);
  });

  it('应生成 uTools createBrowserWindow 可解析的相对 HTML 路径', () => {
    const path = buildDetachedNoteWindowPath('note id/中文');
    expect(path).toBe('index.html?view=detached-note&noteId=note+id%2F%E4%B8%AD%E6%96%87');
  });

  it('浏览器环境应复用当前服务器地址构建完整 URL', () => {
    const url = buildDetachedNoteWindowBrowserUrl(
      'note-2',
      'http://localhost:4021/current?foo=bar#hash'
    );

    expect(url).toBe('http://localhost:4021/current?view=detached-note&noteId=note-2');
  });

  it('buildDetachedNoteWindowUrl 应统一生成符合 uTools createBrowserWindow 规范的相对 HTML 路径', () => {
    const prodUrl = buildDetachedNoteWindowUrl('note-1', 'http://localhost:4021/', false);
    const devUrl = buildDetachedNoteWindowUrl('note-1', 'http://localhost:4021/', true);

    expect(prodUrl).toBe('index.html?view=detached-note&noteId=note-1');
    expect(devUrl).toBe('index.html?view=detached-note&noteId=note-1');
  });

  it('仅 Windows 10 无边框分层窗需要为右下客户区裁切预留 1px', () => {
    expect(isWindows10ClientEdgeClip('win32', '10.0.19045')).toBe(true);
    expect(isWindows10ClientEdgeClip('win32', '10.0.19041')).toBe(true);
    expect(isWindows10ClientEdgeClip('win32', '10.0.21996')).toBe(true);
    expect(isWindows10ClientEdgeClip('win32', '10.0.22000')).toBe(false);
    expect(isWindows10ClientEdgeClip('win32', '10.0.22621')).toBe(false);
    expect(isWindows10ClientEdgeClip('darwin', '10.0.19045')).toBe(false);
    expect(isWindows10ClientEdgeClip('linux', '10.0.19045')).toBe(false);
    expect(isWindows10ClientEdgeClip('win32', '10.0')).toBe(false);
    expect(isWindows10ClientEdgeClip('win32', '')).toBe(false);
  });

  it('应生成无边框可缩放配置，且关闭原生最大化以免系统黑边', () => {
    const options = createDetachedNoteWindowOptions({
      id: 'note-1',
      title: '测试便签',
      backgroundColor: '#fff6d1'
    });

    expect(options).toMatchObject({
      title: '测试便签',
      frame: false,
      transparent: true,
      hasShadow: false,
      roundedCorners: false,
      resizable: true,
      minimizable: true,
      maximizable: false,
      fullscreenable: false,
      closable: true,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: 'preload/services.js'
      }
    });
  });

  it('最大化切换应按显示器工作区铺满，并支持还原到原窗口尺寸', () => {
    const currentBounds = { x: 120, y: 80, width: 520, height: 640 };
    const workArea = { x: 0, y: 0, width: 1920, height: 1040 };

    const maximized = computeDetachedNoteMaximizeToggle({
      currentBounds,
      workArea,
      restoreBounds: null
    });

    expect(maximized).toEqual({
      maximized: true,
      nextBounds: workArea,
      nextRestoreBounds: currentBounds
    });

    const restored = computeDetachedNoteMaximizeToggle({
      currentBounds: workArea,
      workArea,
      restoreBounds: maximized.nextRestoreBounds
    });

    expect(restored).toEqual({
      maximized: false,
      nextBounds: currentBounds,
      nextRestoreBounds: null
    });
  });

  it('退出全屏缩小窗口时应先改尺寸再改位置，避免被系统夹到左上角', () => {
    expect(
      resolveWindowBoundsApplyOrder(
        { x: 0, y: 0, width: 1920, height: 1040 },
        { x: 360, y: 180, width: 520, height: 640 }
      )
    ).toBe('size-first');
  });

  it('进入全屏放大窗口时应先改位置再改尺寸', () => {
    expect(
      resolveWindowBoundsApplyOrder(
        { x: 360, y: 180, width: 520, height: 640 },
        { x: 0, y: 0, width: 1920, height: 1040 }
      )
    ).toBe('position-first');
  });

  it('uTools 窗口缺少实例事件时不应把打开成功当成失败', () => {
    expect(subscribeDetachedNoteWindowEvents({}, { closed: () => undefined })).toBe(false);
    expect(
      subscribeDetachedNoteWindowEvents(
        {
          on: () => {
            throw new Error('uTools BrowserWindow 不含实例事件');
          }
        },
        { closed: () => undefined }
      )
    ).toBe(false);
  });

  it('存在实例事件时应完成生命周期订阅', () => {
    const events: string[] = [];
    const subscribed = subscribeDetachedNoteWindowEvents(
      {
        on: (event: string, listener: (...args: unknown[]) => void) => {
          events.push(event);
          listener();
        }
      },
      {
        maximize: () => undefined,
        unmaximize: () => undefined,
        closed: () => undefined
      }
    );

    expect(subscribed).toBe(true);
    expect(events).toEqual(['maximize', 'unmaximize', 'closed']);
  });

  it('handleDetachedNoteReady 当窗口不存在或已销毁时不应抛出异常', () => {
    expect(() => handleDetachedNoteReady('non-existent-id')).not.toThrow();
  });

  it('createDetachedNoteWindowOptions 应允许窗口最小化到任务栏', () => {
    const options = createDetachedNoteWindowOptions({
      id: 'note-1',
      title: '测试便签',
      backgroundColor: '#ffffff'
    });
    expect(options.minimizable).toBe(true);
    expect(options.maximizable).toBe(false);
  });

  it('minimizeDetachedNoteWindow 当窗口不存在时应返回 false 且不抛出异常', () => {
    expect(minimizeDetachedNoteWindow('non-existent-id')).toBe(false);
  });

  it('macOS 下独立便签窗口应保留原生阴影和圆角，且跳过 Windows 置顶剥边', () => {
    const macOptions = createDetachedNoteWindowOptions(
      {
        id: 'note-mac',
        title: 'Mac 便签',
        backgroundColor: '#ffffff'
      },
      'darwin'
    );
    expect(macOptions.hasShadow).toBe(true);
    expect(macOptions.roundedCorners).toBe(true);

    expect(isWindowsRuntime('win32')).toBe(true);
    expect(isWindowsRuntime('darwin')).toBe(false);
    expect(isWindowsRuntime()).toBe(false);
  });

  it('无 window 的 Node 环境下即使 navigator 为 MacIntel 也不应误判为 macOS 窗口配置', () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgent: 'Macintosh' });
    const options = createDetachedNoteWindowOptions({
      id: 'note-node',
      title: 'Node 便签',
      backgroundColor: '#ffffff'
    });
    expect(options.hasShadow).toBe(false);
    expect(options.roundedCorners).toBe(false);
  });
});

