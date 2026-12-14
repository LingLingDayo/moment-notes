import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { syncUtoolsAssets } from './vitePluginUtools';

const srcDir = path.resolve('utools');

function createOutputDir() {
  fs.mkdirSync('.temp', { recursive: true });
  return fs.mkdtempSync(path.resolve('.temp/utools-assets-'));
}

describe('uTools 发行资源', () => {
  it('生产入口使用本地 HTML，打包原样保留 preload 及其所有本地依赖', () => {
    const output = createOutputDir();
    syncUtoolsAssets(srcDir, output);
    const manifest = JSON.parse(fs.readFileSync(path.join(output, 'plugin.json'), 'utf8'));
    expect(manifest.main).toBe('index.html');
    expect(manifest.development).toBeUndefined();
    expect(manifest.preload).toBe('preload/services.js');
    const files = new Set<string>([manifest.preload, 'preload/package.json']);
    for (const file of files) {
      const source = fs.readFileSync(path.join(srcDir, file), 'utf8');
      expect(fs.readFileSync(path.join(output, file), 'utf8')).toBe(source);
      if (file.endsWith('.json')) continue;
      expect(source).not.toMatch(/sourceMappingURL|__commonJS|__toESM/);
      expect(Math.max(...source.split('\n').map(line => line.length))).toBeLessThan(300);
      for (const [, dependency] of source.matchAll(/require\(['"]([^'"]+)['"]\)/g)) {
        if (dependency.startsWith('node:') || dependency === 'electron') continue;
        expect(dependency).toMatch(/^\.\/[\w-]+\.(c?js|json)$/);
        files.add(path.posix.join('preload', dependency));
      }
    }
    expect(fs.readdirSync(path.join(output, 'preload')).sort())
      .toEqual([...files].map(file => path.basename(file)).sort());
  });

  it('开发入口和子窗口跳转保留本地调试地址', () => {
    const output = createOutputDir();
    const url = 'http://127.0.0.1:4021';
    syncUtoolsAssets(srcDir, output, url);
    expect(JSON.parse(fs.readFileSync(path.join(output, 'plugin.json'), 'utf8')))
      .toMatchObject({ main: url, development: { main: url } });
    expect(fs.readFileSync(path.join(output, 'index.html'), 'utf8')).toContain(url);
  });

  it('资源缺失时终止打包', () => {
    expect(() => syncUtoolsAssets(createOutputDir(), createOutputDir())).toThrow();
  });
});
