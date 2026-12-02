import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Vitest 4.1 在 Windows 下要求进程 cwd 的盘符大小写与磁盘实际一致，否则 @vitest/runner
// 会被解析成两份 ESM 实例，所有测试文件在收集阶段报 reading 'config'。Git Bash 等终端
// 会传入小写盘符，因此规范化后再启动 CLI；非 Windows 路径不会命中该规则。
const normalizeDriveLetter = target => target.replace(/^[a-z]:/, drive => drive.toUpperCase());
const cwd = normalizeDriveLetter(projectRoot);
const vitestCli = normalizeDriveLetter(
  path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs')
);

const result = spawnSync(process.execPath, [vitestCli, 'run', ...process.argv.slice(2)], {
  cwd,
  env: process.env,
  stdio: 'inherit'
});

if (result.error) {
  console.error('启动 Vitest 失败:', result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
