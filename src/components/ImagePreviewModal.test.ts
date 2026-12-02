import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

describe('ImagePreviewModal 组件契约与规范单测', () => {
  it('缩放百分比应为可点击按钮，位于缩小与放大按钮之间，并仅恢复缩放和位置', async () => {
    const modalPath = path.resolve('src/components/ImagePreviewModal.vue');
    const source = await readFile(modalPath, 'utf8');

    // 工具栏顺序：缩小 -> 缩放百分比按钮 -> 放大
    const zoomOutIdx = source.indexOf('data-tooltip="缩小"');
    const scaleBtnIdx = source.indexOf('class="scale-btn"');
    const zoomInIdx = source.indexOf('data-tooltip="放大"');
    expect(zoomOutIdx).toBeGreaterThan(-1);
    expect(scaleBtnIdx).toBeGreaterThan(zoomOutIdx);
    expect(zoomInIdx).toBeGreaterThan(scaleBtnIdx);

    // 缩放百分比使用 button 且绑定 handleResetZoomAndPosition，且不含常驻变色类
    const scaleBtnBlockMatch = source.match(/<button[\s\S]*?class="scale-btn"[\s\S]*?<\/button>/u);
    expect(scaleBtnBlockMatch).toBeTruthy();
    const scaleBtnBlock = scaleBtnBlockMatch ? scaleBtnBlockMatch[0] : '';
    expect(scaleBtnBlock).toContain('@click="handleResetZoomAndPosition"');
    expect(scaleBtnBlock).toContain('Math.round(zoomScale * 100)');
    expect(source).not.toContain('is-transformed');

    // handleResetZoomAndPosition 只重置缩放与位移，不重置旋转
    const resetZoomPosMatch = source.match(
      /const handleResetZoomAndPosition\s*=\s*\(\)\s*=>\s*\{([\s\S]*?)\};/u
    );
    expect(resetZoomPosMatch).toBeTruthy();
    const resetZoomPosBody = resetZoomPosMatch ? resetZoomPosMatch[1] : '';
    expect(resetZoomPosBody).toContain('zoomScale.value = 1');
    expect(resetZoomPosBody).toContain('translateX.value = 0');
    expect(resetZoomPosBody).toContain('translateY.value = 0');
    expect(resetZoomPosBody).not.toContain('rotation.value');
  });

  it('应包含下载按钮并通过桥接层 saveImageFromUrl 下载，不直连宿主 API 或使用原生 title', async () => {
    const modalPath = path.resolve('src/components/ImagePreviewModal.vue');
    const source = await readFile(modalPath, 'utf8');

    expect(source).toContain('saveImageFromUrl');
    expect(source).toContain('data-tooltip="下载图片"');
    expect(source).toContain('@click="handleDownload"');

    // 禁止直连宿主 API、<a> 下载及原生 title 属性，且关闭按钮不启用高斯模糊
    expect(source).not.toContain('window.utools');
    expect(source).not.toContain('window.desktop');
    expect(source).not.toContain('document.createElement');
    expect(source).not.toMatch(/\stitle=/u);
    expect(source).toContain('@include overlay-close-btn($blur: false)');

    // 单文件行数严禁超过 600 行
    const lineCount = source.split(/\r?\n/).length;
    expect(lineCount).toBeLessThan(600);
  });

  it('Toast 的 z-index 应高于大图预览控制层，确保下载提示可见', async () => {
    const variablesPath = path.resolve('src/styles/_variables.scss');
    const source = await readFile(variablesPath, 'utf8');

    const toastMatch = source.match(/\$z-index-toast:\s*(\d+)/u);
    const controlsMatch = source.match(/\$z-index-media-preview-controls:\s*(\d+)/u);
    expect(toastMatch).toBeTruthy();
    expect(controlsMatch).toBeTruthy();

    const toastZ = Number(toastMatch?.[1] ?? 0);
    const controlsZ = Number(controlsMatch?.[1] ?? 0);
    expect(toastZ).toBeGreaterThan(controlsZ);
  });
});
