import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFileExports } from '../../../utools/preload/fileExports.js';

const downloads = path.resolve('Downloads');
const target = path.resolve('Documents', '我的便签.txt');

function setup() {
  const write = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => {});
  const showSaveDialog = vi.fn<Window['utools']['showSaveDialog']>().mockReturnValue(target);
  const host = { showSaveDialog, getPath: () => downloads };
  return { write, host, showSaveDialog, service: createFileExports(host) };
}

describe('uTools 导出授权', () => {
  afterEach(() => vi.restoreAllMocks());

  it('只写入本次对话框选中的路径，忽略页面附加的路径和替换的宿主函数', () => {
    const { service, host, showSaveDialog, write } = setup();
    const request = { content: '便签', filename: '建议.txt', filePath: path.resolve('其他.txt') };
    host.showSaveDialog = vi.fn(() => request.filePath);
    expect(service.saveTextWithDialog(request)).toBe('success');
    expect(showSaveDialog).toHaveBeenCalledWith(expect.objectContaining({
      defaultPath: path.join(downloads, '建议.txt')
    }));
    expect(write).toHaveBeenCalledWith(target, '便签', expect.any(Object));
    showSaveDialog.mockReturnValueOnce(undefined);
    expect(service.saveTextWithDialog(request)).toBe('canceled');
    expect(write).toHaveBeenCalledTimes(1);
  });

  it.each(['../a.txt', '..\\a.txt', '/a.txt', 'C:\\a.txt', 'a:x.txt', 'CON.txt', 'a\0.txt', 'a.exe'])(
    '拒绝路径或无效文件名 %s', filename => {
      const { service, showSaveDialog, write } = setup();
      expect(service.saveTextWithDialog({ content: '便签', filename })).toBe('failed');
      expect(showSaveDialog).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();
    }
  );

  it('拒绝异常的对话框结果、链接和写入错误', () => {
    const { service, showSaveDialog, write } = setup();
    const save = () => service.saveTextWithDialog({ filename: '便签.txt', content: '便签' });
    for (const invalid of ['a.txt', target + '.exe', target + '\0.txt', path.dirname(target) + '/../a.txt']) {
      showSaveDialog.mockReturnValueOnce(invalid);
      expect(save()).toBe('failed');
    }
    vi.spyOn(fs, 'lstatSync').mockReturnValueOnce({ isFile: () => false } as fs.Stats);
    expect(save()).toBe('failed');
    expect(write).not.toHaveBeenCalled();
    write.mockImplementationOnce(() => { throw new Error('写入失败'); });
    expect(save()).toBe('failed');
  });

  it('备份和图片使用相应格式，每次导出单独确认', () => {
    const { service, showSaveDialog, write } = setup();
    const backup = path.resolve('备份.json');
    const image = path.resolve('图片.png');
    showSaveDialog.mockReturnValueOnce(backup).mockReturnValueOnce(image);
    expect(service.saveTextWithDialog({ content: '{}', filename: '导出.json' })).toBe('success');
    const data = new Uint8Array([1, 2, 3]);
    expect(service.saveImageWithDialog({ data, filename: 'a.txt' })).toBe('failed');
    expect(service.saveImageWithDialog({ data: new Uint8Array(), filename: 'a.png' })).toBe('failed');
    expect(service.saveImageWithDialog({ data, filename: 'a.png' })).toBe('success');
    expect(showSaveDialog).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenCalledWith(backup, '{}', expect.any(Object));
    expect(write).toHaveBeenCalledWith(image, data, expect.any(Object));
  });
});
