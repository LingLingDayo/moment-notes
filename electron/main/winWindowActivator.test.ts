import { Buffer } from 'node:buffer';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { BrowserWindow } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readNativeWindowHandle, WindowsWindowActivator } from './winWindowActivator';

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

const createMockWindow = (handleValue = 0x123456n, options?: { focused?: boolean; visible?: boolean }) => {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(handleValue, 0);
  return {
    getNativeWindowHandle: () => buf,
    isDestroyed: () => false,
    isFocused: () => options?.focused ?? false,
    isVisible: () => options?.visible ?? true
  } as unknown as BrowserWindow;
};

describe('readNativeWindowHandle', () => {
  it('兼容 64 位与 32 位小端句柄并过滤 0 与短 Buffer', () => {
    const buf64 = Buffer.alloc(8);
    buf64.writeBigUInt64LE(0x00007ff812345678n, 0);
    expect(readNativeWindowHandle(buf64)).toBe(0x00007ff812345678n.toString());

    const buf32 = Buffer.alloc(4);
    buf32.writeUInt32LE(0x10203040, 0);
    expect(readNativeWindowHandle(buf32)).toBe(String(0x10203040));

    expect(readNativeWindowHandle(Buffer.alloc(8))).toBeNull();
    expect(readNativeWindowHandle(Buffer.alloc(4))).toBeNull();
    expect(readNativeWindowHandle(Buffer.alloc(2))).toBeNull();
  });
});

describe('WindowsWindowActivator', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('阶段 1 成功时直接返回 true 且不触发按键注入前回调', async () => {
    const worker = new MockWorkerProcess();
    const writes: string[] = [];
    worker.stdin.on('data', chunk => {
      const text = chunk.toString('utf8');
      writes.push(text.trim());
      const id = text.trim().split(' ')[0];
      worker.stdout.write(`${id} 1\n`);
    });

    const onBeforeKeyInject = vi.fn();
    const activator = new WindowsWindowActivator({
      platform: 'win32',
      onBeforeKeyInject,
      spawnProcess: vi.fn(() => worker as unknown as ChildProcessWithoutNullStreams)
    });

    const ok = await activator.activate(createMockWindow(12345n));
    expect(ok).toBe(true);
    expect(writes).toEqual(['1 A 12345']);
    expect(onBeforeKeyInject).not.toHaveBeenCalled();

    activator.dispose();
  });

  it('阶段 1 失败时回调 onBeforeKeyInject 并发送阶段 2 兜底指令', async () => {
    const worker = new MockWorkerProcess();
    const writes: string[] = [];
    worker.stdin.on('data', chunk => {
      const text = chunk.toString('utf8').trim();
      writes.push(text);
      const [id, mode] = text.split(' ');
      worker.stdout.write(`${id} ${mode === 'F' ? '1' : '0'}\n`);
    });

    const onBeforeKeyInject = vi.fn();
    const activator = new WindowsWindowActivator({
      platform: 'win32',
      onBeforeKeyInject,
      spawnProcess: vi.fn(() => worker as unknown as ChildProcessWithoutNullStreams)
    });

    const ok = await activator.activate(createMockWindow(67890n));
    expect(ok).toBe(true);
    expect(writes).toEqual(['1 A 67890', '2 F 67890']);
    expect(onBeforeKeyInject).toHaveBeenCalledTimes(1);

    activator.dispose();
  });

  it('请求超时返回 false，且迟到响应不会污染后续请求', async () => {
    const worker = new MockWorkerProcess();
    let respondToWrites = false;
    worker.stdin.on('data', chunk => {
      if (!respondToWrites) return;
      const lines = chunk.toString('utf8').trim().split(/\r?\n/);
      for (const line of lines) {
        const id = line.trim().split(' ')[0];
        if (id) worker.stdout.write(`${id} 1\n`);
      }
    });

    const activator = new WindowsWindowActivator({
      platform: 'win32',
      requestTimeoutMs: 50,
      spawnProcess: vi.fn(() => worker as unknown as ChildProcessWithoutNullStreams)
    });

    const firstPromise = activator.activate(createMockWindow(111n));
    await vi.advanceTimersByTimeAsync(50);
    // 阶段 1 超时后会进入阶段 2，再次推进超时
    await vi.advanceTimersByTimeAsync(50);
    expect(await firstPromise).toBe(false);

    // 迟到的旧 ID 响应应被忽略
    worker.stdout.write('1 1\n2 1\n');

    respondToWrites = true;
    expect(await activator.activate(createMockWindow(222n))).toBe(true);

    activator.dispose();
  });

  it('非 win32 平台直接降级返回 false 且不启动子进程', async () => {
    const spawnProcess = vi.fn();
    const activator = new WindowsWindowActivator({
      platform: 'darwin',
      spawnProcess
    });

    activator.warmup();
    expect(await activator.activate(createMockWindow(100n))).toBe(false);
    expect(spawnProcess).not.toHaveBeenCalled();

    activator.dispose();
  });

  it('dispose 会清理挂起请求并终止子进程', async () => {
    const worker = new MockWorkerProcess();
    const activator = new WindowsWindowActivator({
      platform: 'win32',
      spawnProcess: vi.fn(() => worker as unknown as ChildProcessWithoutNullStreams)
    });

    const pendingPromise = activator.activate(createMockWindow(999n));
    activator.dispose();

    expect(await pendingPromise).toBe(false);
    await vi.advanceTimersByTimeAsync(300);
    expect(worker.kill).toHaveBeenCalledTimes(1);
  });
});
