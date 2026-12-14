import fs from 'node:fs';
import path from 'node:path';
import { type Plugin, type ViteDevServer } from 'vite';

export interface UtoolsPluginOptions {
  /**
   * utools 源码目录，默认 'utools'
   */
  srcDir?: string;
  /**
   * 输出目录，默认 'dist'
   */
  outDir?: string;
  /**
   * 本地开发端口，默认 4021
   */
  port?: number;
}

// 只发布可审阅的原始文件，缺少任一依赖时直接中止打包。
const PLUGIN_FILES = [
  'logo.png',
  'preload/package.json',
  'preload/services.js',
  'preload/fileExports.js',
  'preload/detachedNote.js',
  'preload/detachedNoteDockingProtocol.cjs',
  'preload/channels.json'
];

export function syncUtoolsAssets(srcDir: string, destDir: string, devUrl?: string) {
  fs.mkdirSync(path.join(destDir, 'preload'), { recursive: true });
  for (const file of PLUGIN_FILES) {
    fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
  }

  const config = JSON.parse(fs.readFileSync(path.join(srcDir, 'plugin.json'), 'utf8'));
  config.main = devUrl ?? 'index.html';
  if (devUrl) config.development = { main: devUrl };
  else delete config.development;
  fs.writeFileSync(path.join(destDir, 'plugin.json'), JSON.stringify(config, null, 2), 'utf8');

  // 子窗口须从插件内的相对路径启动，再携带便签路由跳转至开发服务。
  if (devUrl) {
    const devIndexHtml = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <title>拾光便签 (Dev)</title>
    <style>
      html, body {
        background: transparent !important;
        margin: 0;
        padding: 0;
        overflow: hidden;
      }
    </style>
    <script>
      (function() {
        var target = new URL('${devUrl}/');
        target.search = window.location.search;
        target.hash = window.location.hash;
        window.location.replace(target.toString());
      })();
    </script>
  </head>
  <body></body>
</html>
`;
    fs.writeFileSync(path.join(destDir, 'index.html'), devIndexHtml, 'utf-8');
  }
}

export function utoolsPlugin(options: UtoolsPluginOptions = {}): Plugin {
  const srcDir = path.resolve(options.srcDir || 'utools');
  const devUrl = 'http://127.0.0.1:' + (options.port || 4021);
  let outDir: string;

  return {
    name: 'vite-plugin-utools',
    apply: (_config, env) => env.mode !== 'web' && !process.env.VITEST,
    configResolved(config) {
      outDir = path.resolve(config.root, options.outDir ?? config.build.outDir);
    },
    configureServer(server: ViteDevServer) {
      syncUtoolsAssets(srcDir, outDir, devUrl);
      server.watcher.add(srcDir);
      server.middlewares.use((_req, _res, next) => {
        if (!hasDevAssets(outDir, devUrl)) syncUtoolsAssets(srcDir, outDir, devUrl);
        next();
      });
      console.log('[uTools] 开发模式已就绪，可导入', path.join(outDir, 'plugin.json'));
    },
    handleHotUpdate(ctx) {
      if (path.resolve(ctx.file).startsWith(srcDir + path.sep)) {
        syncUtoolsAssets(srcDir, outDir, devUrl);
        ctx.server.ws.send({ type: 'full-reload' });
        return [];
      }
    },
    writeBundle() {
      syncUtoolsAssets(srcDir, outDir);
    }
  };
}

function hasDevAssets(outDir: string, devUrl: string): boolean {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(outDir, 'plugin.json'), 'utf8'));
    return config.main === devUrl && config.development?.main === devUrl &&
      ['index.html', ...PLUGIN_FILES].every(file => fs.existsSync(path.join(outDir, file)));
  } catch {
    return false;
  }
}
