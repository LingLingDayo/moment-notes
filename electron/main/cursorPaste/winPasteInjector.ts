import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPasteWorkerScript } from './winPasteScript';

const DEFAULT_REQUEST_TIMEOUT_MS = 2000;
const INIT_TIMEOUT_MS = 8000;
const MAX_RESTART_ATTEMPTS = 3;
const PROCESS_KILL_GRACE_MS = 300;

export type SpawnWorkerProcess = (
  command: string,
  args: readonly string[],
  options: { windowsHide: boolean; stdio: ['pipe', 'pipe', 'pipe'] }
) => ChildProcessWithoutNullStreams;

export interface WindowsPasteInjectorOptions {
  platform?: typeof process.platform;
  selfPid?: number;
  requestTimeoutMs?: number;
  spawnProcess?: SpawnWorkerProcess;
}

interface PendingRequest {
  resolve: (ok: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
}

const PASTE_WORKER_SCRIPT_NAME = 'moment-notes-cursor-paste.ps1';

/**
 * 脚本体积超过 Windows 命令行长度，不能再用 -EncodedCommand。
 * 写到临时目录后用 -File 启动；ExecutionPolicy 只作用于这次进程，不改系统策略。
 * 带 UTF-8 BOM：否则 PowerShell 5.1 会按系统 ANSI 代码页读取脚本。
 */
export const writePasteWorkerScript = (): string => {
  const scriptPath = path.join(os.tmpdir(), PASTE_WORKER_SCRIPT_NAME);
  fs.writeFileSync(scriptPath, `\uFEFF${createPasteWorkerScript()}`, 'utf8');
  return scriptPath;
};

export const pasteWorkerPowerShellArgs = (scriptPath: string): string[] => [
  '-NoProfile',
  '-NonInteractive',
  '-WindowStyle',
  'Hidden',
  '-ExecutionPolicy',
  'Bypass',
  '-File',
  scriptPath
];

/**
 * Windows 粘贴注入器。
 * 常驻一个 PowerShell 进程跟踪外部前台窗口，避免每次双击都重新编译原生代码。
 */
export class WindowsPasteInjector {
  private readonly isWindows: boolean;
  private readonly selfPid: number;
  private readonly requestTimeoutMs: number;
  private readonly spawnProcess: SpawnWorkerProcess;

  private worker: ChildProcessWithoutNullStreams | null = null;
  private stdoutBuffer = '';
  private nextRequestId = 1;
  private restartAttempts = 0;
  private disposed = false;
  private ready = false;
  private initPromise: Promise<boolean> | null = null;
  private readonly pending = new Map<number, PendingRequest>();

  constructor(options: WindowsPasteInjectorOptions = {}) {
    this.isWindows = (options.platform ?? process.platform) === 'win32';
    this.selfPid = options.selfPid ?? process.pid;
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.spawnProcess = options.spawnProcess ?? spawn;
  }

  warmup(): void {
    if (!this.isWindows || this.disposed) return;
    void this.initialize();
  }

  async pasteToPreviousApp(): Promise<boolean> {
    if (!this.isWindows || this.disposed) return false;
    const ready = await this.initialize();
    if (!ready || this.disposed) return false;
    return this.sendCommand('P', '', this.requestTimeoutMs);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ready = false;
    this.initPromise = null;
    this.flushPending(false);
    this.stopWorker();
  }

  private initialize(): Promise<boolean> {
    if (!this.isWindows || this.disposed) return Promise.resolve(false);
    if (this.ready) return Promise.resolve(true);
    if (this.initPromise) return this.initPromise;

    const pending = this.sendCommand('I', String(this.selfPid), INIT_TIMEOUT_MS);
    this.initPromise = pending.then(ok => {
      this.ready = ok;
      if (!ok) this.initPromise = null;
      return ok;
    });
    return this.initPromise;
  }

  private sendCommand(mode: 'I' | 'P', arg: string, timeoutMs: number): Promise<boolean> {
    if (!this.isWindows || this.disposed) return Promise.resolve(false);
    const worker = this.ensureWorkerRunning();
    if (!worker || !worker.stdin.writable) return Promise.resolve(false);

    const id = this.nextRequestId++;
    const payload = arg ? `${id} ${mode} ${arg}` : `${id} ${mode}`;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        if (!this.pending.delete(id)) return;
        resolve(false);
      }, timeoutMs);

      this.pending.set(id, { resolve, timer });
      try {
        worker.stdin.write(`${payload}\n`, 'utf8');
      } catch {
        this.pending.delete(id);
        clearTimeout(timer);
        resolve(false);
      }
    });
  }

  private ensureWorkerRunning(): ChildProcessWithoutNullStreams | null {
    if (this.worker) return this.worker;
    if (this.disposed || this.restartAttempts >= MAX_RESTART_ATTEMPTS) return null;

    const child = this.spawnProcess('powershell.exe', pasteWorkerPowerShellArgs(writePasteWorkerScript()), {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    this.worker = child;
    this.stdoutBuffer = '';
    this.ready = false;
    this.initPromise = null;

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      this.stdoutBuffer += chunk;
      const lines = this.stdoutBuffer.split(/\r?\n/);
      this.stdoutBuffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) this.handleResponseLine(trimmed);
      }
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      const text = chunk.trim();
      if (text) console.warn('[cursorPaste] stderr:', text);
    });

    child.once('exit', () => {
      if (this.worker !== child) return;
      this.worker = null;
      this.ready = false;
      this.initPromise = null;
      this.flushPending(false);
      if (!this.disposed) this.restartAttempts += 1;
    });

    return child;
  }

  private handleResponseLine(line: string): void {
    const spaceIdx = line.indexOf(' ');
    if (spaceIdx <= 0) return;
    const id = Number(line.slice(0, spaceIdx));
    if (!Number.isInteger(id)) return;

    const entry = this.pending.get(id);
    if (!entry) return;
    this.pending.delete(id);
    clearTimeout(entry.timer);
    this.restartAttempts = 0;
    entry.resolve(line.slice(spaceIdx + 1).trim() === '1');
  }

  private flushPending(result: boolean): void {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.resolve(result);
    }
    this.pending.clear();
  }

  private stopWorker(): void {
    const child = this.worker;
    this.worker = null;
    if (!child) return;

    try {
      child.stdin.end();
    } catch {
      // 进程可能已经退出
    }
    setTimeout(() => {
      if (!child.killed) {
        try {
          child.kill();
        } catch {
          // 进程可能已经退出
        }
      }
    }, PROCESS_KILL_GRACE_MS);
  }
}
