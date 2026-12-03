import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyTextToClipboard, openExternalUrl, saveImageFromUrl } from './hostBridge';
import { getRuntimePlatform } from './platform';

describe('platform & hostBridge 基础设施测试', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getRuntimePlatform 应准确识别当前运行形态', () => {
    expect(getRuntimePlatform()).toBe('browser');

    vi.stubGlobal('window', { desktop: { platform: 'electron' } });
    expect(getRuntimePlatform()).toBe('electron');

    vi.stubGlobal('window', { utools: {} });
    expect(getRuntimePlatform()).toBe('utools');
  });

  it('copyTextToClipboard 降级使用 clipboard 或 execCommand', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    if (typeof navigator === 'undefined') {
      vi.stubGlobal('navigator', { clipboard: { writeText: writeTextMock } });
    } else {
      Object.assign(navigator, {
        clipboard: {
          writeText: writeTextMock
        }
      });
    }

    const success = await copyTextToClipboard('hello moment');
    expect(success).toBe(true);
    expect(writeTextMock).toHaveBeenCalledWith('hello moment');
  });

  it('openExternalUrl 在浏览器环境下调用 window.open', () => {
    const openMock = vi.fn();
    if (typeof window === 'undefined') {
      vi.stubGlobal('window', { open: openMock });
    } else {
      window.open = openMock;
    }

    openExternalUrl('https://example.com');
    expect(openMock).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
  });

  it('saveImageFromUrl 在空 URL 或 fetch 失败时返回 failed', async () => {
    expect(await saveImageFromUrl('')).toBe('failed');

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network error')));
    expect(await saveImageFromUrl('https://example.com/a.png')).toBe('failed');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('saveImageFromUrl 在浏览器环境降级下载 data URL 图片并返回 fallback', async () => {
    const clickMock = vi.fn();
    const anchorMock = { href: '', download: '', click: clickMock };
    const appendChildMock = vi.fn();
    const removeChildMock = vi.fn();

    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchorMock),
      body: {
        appendChild: appendChildMock,
        removeChild: removeChildMock
      }
    });
    const createObjectURLMock = vi.fn((_blob: Blob) => 'blob:mock-download');
    const revokeObjectURLMock = vi.fn();
    vi.stubGlobal('URL', {
      createObjectURL: createObjectURLMock,
      revokeObjectURL: revokeObjectURLMock
    });

    // 1x1 PNG base64
    const pngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const result = await saveImageFromUrl(pngDataUrl);

    expect(result).toBe('fallback');
    expect(createObjectURLMock).toHaveBeenCalledTimes(1);
    const createdBlob = createObjectURLMock.mock.calls[0][0] as Blob;
    expect(createdBlob.type).toBe('image/png');
    expect(anchorMock.download).toMatch(/^moment-note-\d{8}-\d{6}\.png$/);
    expect(clickMock).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-download');

    // URL 编码 SVG data URL
    const svgDataUrl = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3C%2Fsvg%3E';
    const svgResult = await saveImageFromUrl(svgDataUrl);
    expect(svgResult).toBe('fallback');
    expect(anchorMock.download).toMatch(/\.svg$/);
  });

  it('saveImageFromUrl 能通过 fetch 解析 blob URL 并推断扩展名', async () => {
    const anchorMock = { href: '', download: '', click: vi.fn() };
    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchorMock),
      body: { appendChild: vi.fn(), removeChild: vi.fn() }
    });
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:dl'),
      revokeObjectURL: vi.fn()
    });
    const mockBytes = new Uint8Array([82, 73, 70, 70]);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'image/webp' },
        blob: async () => new Blob([mockBytes], { type: 'image/webp' })
      })
    );

    const result = await saveImageFromUrl('blob:http://localhost:4021/test-img');
    expect(result).toBe('fallback');
    expect(anchorMock.download).toMatch(/\.webp$/);
  });

  it('saveImageFromUrl 在 Electron 环境下通过 window.desktop.saveBinaryFile 保存', async () => {
    const saveBinaryFileMock = vi.fn().mockResolvedValueOnce('success').mockResolvedValueOnce('canceled');
    vi.stubGlobal('window', {
      desktop: {
        platform: 'electron',
        saveBinaryFile: saveBinaryFileMock
      }
    });

    const pngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    expect(await saveImageFromUrl(pngDataUrl)).toBe('success');
    expect(saveBinaryFileMock).toHaveBeenCalledWith(
      expect.objectContaining({
        filterName: 'Image Files',
        extensions: ['png'],
        data: expect.any(Uint8Array)
      })
    );

    expect(await saveImageFromUrl(pngDataUrl)).toBe('canceled');
  });

  it('saveImageFromUrl 在 uTools 环境下调用 showSaveDialog 与 writeImageFile', async () => {
    const showSaveDialogMock = vi
      .fn()
      .mockReturnValueOnce('D:/Downloads/custom.png')
      .mockReturnValueOnce('');
    const writeImageFileMock = vi.fn().mockReturnValue('D:/Downloads/custom.png');

    vi.stubGlobal('window', {
      utools: {
        getPath: vi.fn(() => 'D:/Downloads'),
        showSaveDialog: showSaveDialogMock
      },
      services: {
        writeImageFile: writeImageFileMock
      }
    });

    const pngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    expect(await saveImageFromUrl(pngDataUrl)).toBe('success');
    expect(showSaveDialogMock).toHaveBeenCalledTimes(1);
    expect(writeImageFileMock).toHaveBeenCalledWith(
      expect.stringMatching(/^data:image\/png;base64,/),
      'D:/Downloads/custom.png'
    );

    expect(await saveImageFromUrl(pngDataUrl)).toBe('canceled');
  });
});
