import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  pasteWorkerPowerShellArgs,
  WindowsPasteInjector,
  writePasteWorkerScript
} from './winPasteInjector';

class MockWorkerProcess extends EventEmitter {
  readonly stdin = new PassThrough();
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  killed = false;

  kill = vi.fn(() => {
    this.killed = true;
    this.emit('exit', 0);
    return true;
  });
}

const replyWith = (worker: MockWorkerProcess, okByMode: Record<string, string>) => {
  worker.stdin.on('data', chunk => {
    const text = chunk.toString('utf8').trim();
    const [id, mode] = text.split(' ');
    worker.stdout.write(`${id} ${okByMode[mode] ?? '0'}\n`);
  });
};

describe('WindowsPasteInjector', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('非 Windows 平台不启动进程，粘贴直接失败', async () => {
    const spawnProcess = vi.fn();
    const injector = new WindowsPasteInjector({ platform: 'darwin', spawnProcess });

    await expect(injector.pasteToPreviousApp()).resolves.toBe(false);
    expect(spawnProcess).not.toHaveBeenCalled();
    injector.dispose();
  });

  it('先初始化自身进程号，再发送粘贴指令', async () => {
    const worker = new MockWorkerProcess();
    const commands: string[] = [];
    worker.stdin.on('data', chunk => {
      const text = chunk.toString('utf8').trim();
      commands.push(text);
      const [id] = text.split(' ');
      worker.stdout.write(`${id} 1\n`);
    });

    const injector = new WindowsPasteInjector({
      platform: 'win32',
      selfPid: 4242,
      spawnProcess: vi.fn(() => worker as unknown as ChildProcessWithoutNullStreams)
    });

    await expect(injector.pasteToPreviousApp()).resolves.toBe(true);
    expect(commands).toEqual(['1 I 4242', '2 P']);
    injector.dispose();
  });

  it('原生侧返回失败时不把粘贴当成成功', async () => {
    const worker = new MockWorkerProcess();
    replyWith(worker, { I: '1', P: '0' });
    const injector = new WindowsPasteInjector({
      platform: 'win32',
      spawnProcess: vi.fn(() => worker as unknown as ChildProcessWithoutNullStreams)
    });

    await expect(injector.pasteToPreviousApp()).resolves.toBe(false);
    injector.dispose();
  });

  it('初始化超时后允许下一次重试', async () => {
    const worker = new MockWorkerProcess();
    const injector = new WindowsPasteInjector({
      platform: 'win32',
      selfPid: 7,
      spawnProcess: vi.fn(() => worker as unknown as ChildProcessWithoutNullStreams)
    });

    const first = injector.pasteToPreviousApp();
    await vi.advanceTimersByTimeAsync(8000);
    await expect(first).resolves.toBe(false);

    worker.stdin.on('data', chunk => {
      const [id] = chunk.toString('utf8').trim().split(' ');
      worker.stdout.write(`${id} 1\n`);
    });

    await expect(injector.pasteToPreviousApp()).resolves.toBe(true);
    injector.dispose();
  });
});

describe('粘贴脚本编码', () => {
  it('以 UTF-8 BOM 写出，且交给 Add-Type 的源码保持纯 ASCII', () => {
    const scriptPath = writePasteWorkerScript();
    const bytes = fs.readFileSync(scriptPath);
    expect(Array.from(bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);

    const text = bytes.subarray(3).toString('utf8');
    const start = text.indexOf("Add-Type -TypeDefinition @'");
    const end = text.lastIndexOf("'@");
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const csharp = text.slice(start, end);
    const hasNonAscii = [...csharp].some(char => char.charCodeAt(0) > 127);
    expect(hasNonAscii).toBe(false);
  });
});

describe('粘贴脚本可被本机 PowerShell 加载', () => {
  it('编译原生辅助类后，stdin 结束即退出', async () => {
    if (process.platform !== 'win32') return;

    const scriptPath = writePasteWorkerScript();
    const child = spawn('powershell.exe', pasteWorkerPowerShellArgs(scriptPath), {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => {
      stderr += chunk;
    });
    child.stdin.end();

    const code = await new Promise<number | null>(resolve => {
      const timer = setTimeout(() => {
        child.kill();
        resolve(null);
      }, 15000);
      child.once('exit', exitCode => {
        clearTimeout(timer);
        resolve(exitCode);
      });
    });

    expect(stderr).not.toMatch(/COMPILER_ERRORS|SOURCE_CODE_ERROR|应输入|无法添加类型|找不到类型/);
    expect(code, stderr).toBe(0);
  }, 20000);
});
