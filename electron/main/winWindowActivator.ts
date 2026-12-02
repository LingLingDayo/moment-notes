import { Buffer } from 'node:buffer';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { BrowserWindow } from 'electron';
import { encodePowerShellCommand } from './foreground/winScripts';

const DEFAULT_REQUEST_TIMEOUT_MS = 1000;
const MAX_RESTART_ATTEMPTS = 3;
const PROCESS_KILL_GRACE_MS = 300;

export interface WindowActivatorPort {
  warmup?(): void;
  activate(win: BrowserWindow): Promise<boolean>;
  dispose(): void;
}

export type SpawnWorkerProcess = (
  command: string,
  args: readonly string[],
  options: { windowsHide: boolean; stdio: ['pipe', 'pipe', 'pipe'] }
) => ChildProcessWithoutNullStreams;

export interface WindowsWindowActivatorOptions {
  /** 阶段 2 兜底注入按键前回调，用于短暂静默全局输入钩子 */
  onBeforeKeyInject?: () => void;
  platform?: typeof process.platform;
  requestTimeoutMs?: number;
  spawnProcess?: SpawnWorkerProcess;
}

interface PendingRequest {
  resolve: (activated: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
}

const toPowerShellArgs = (script: string): string[] => [
  '-NoProfile',
  '-NonInteractive',
  '-WindowStyle',
  'Hidden',
  '-OutputFormat',
  'Text',
  '-EncodedCommand',
  encodePowerShellCommand(script)
];

/**
 * 将 Electron `win.getNativeWindowHandle()` 返回的 Buffer 解析为十进制 HWND 字符串。
 * 兼容 64 位（8 字节）与 32 位（4 字节）小端句柄。
 */
export const readNativeWindowHandle = (buffer: Buffer): string | null => {
  if (buffer.byteLength >= 8) {
    const handle = buffer.readBigUInt64LE(0);
    return handle === 0n ? null : handle.toString();
  }
  if (buffer.byteLength >= 4) {
    const handle = buffer.readUInt32LE(0);
    return handle === 0 ? null : String(handle);
  }
  return null;
};

const WIN32_ACTIVATOR_CSHARP = `
using System;
using System.Globalization;
using System.Runtime.InteropServices;

public static class WinWindowActivatorNative {
  private const int ASFW_ANY = -1;
  private const int SW_SHOW = 5;
  private const int SW_RESTORE = 9;
  private const int VK_MENU = 0x12;
  private const int VK_RMENU = 0xA5;
  private const uint INPUT_KEYBOARD = 1;
  private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
  private const uint KEYEVENTF_KEYUP = 0x0002;

  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT {
    public int dx;
    public int dy;
    public uint mouseData;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT {
    public ushort wVk;
    public ushort wScan;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct HARDWAREINPUT {
    public uint uMsg;
    public ushort wParamL;
    public ushort wParamH;
  }

  [StructLayout(LayoutKind.Explicit)]
  public struct InputUnion {
    [FieldOffset(0)] public MOUSEINPUT mi;
    [FieldOffset(0)] public KEYBDINPUT ki;
    [FieldOffset(0)] public HARDWAREINPUT hi;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT {
    public uint type;
    public InputUnion U;
  }

  [DllImport("user32.dll")]
  private static extern bool AllowSetForegroundWindow(int dwProcessId);

  [DllImport("user32.dll")]
  private static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll")]
  private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

  [DllImport("user32.dll")]
  private static extern bool BringWindowToTop(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  private static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);

  [DllImport("user32.dll")]
  private static extern short GetAsyncKeyState(int vKey);

  [DllImport("user32.dll", SetLastError = true)]
  private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  [DllImport("kernel32.dll")]
  private static extern uint GetCurrentThreadId();

  private static INPUT CreateAltKeyInput(uint flags) {
    INPUT input = new INPUT();
    input.type = INPUT_KEYBOARD;
    input.U.ki.wVk = (ushort)VK_MENU;
    input.U.ki.wScan = 0;
    input.U.ki.dwFlags = flags;
    input.U.ki.time = 0;
    input.U.ki.dwExtraInfo = IntPtr.Zero;
    return input;
  }

  public static bool ActivateWithoutInput(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero) return false;

    AllowSetForegroundWindow(ASFW_ANY);
    if (SetForegroundWindow(hWnd) && GetForegroundWindow() == hWnd) {
      return true;
    }

    IntPtr fg = GetForegroundWindow();
    uint fgPid = 0;
    uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out fgPid) : 0;
    uint targetPid = 0;
    uint targetThread = GetWindowThreadProcessId(hWnd, out targetPid);
    uint currentThread = GetCurrentThreadId();

    bool attachedFg = false;
    bool attachedTarget = false;
    try {
      if (fgThread != 0 && fgThread != currentThread) {
        attachedFg = AttachThreadInput(currentThread, fgThread, true);
      }
      if (targetThread != 0 && targetThread != currentThread && targetThread != fgThread) {
        attachedTarget = AttachThreadInput(currentThread, targetThread, true);
      }
      ShowWindow(hWnd, IsIconic(hWnd) ? SW_RESTORE : SW_SHOW);
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
    } finally {
      if (attachedTarget) AttachThreadInput(currentThread, targetThread, false);
      if (attachedFg) AttachThreadInput(currentThread, fgThread, false);
    }

    if (GetForegroundWindow() == hWnd) return true;

    SwitchToThisWindow(hWnd, true);
    return GetForegroundWindow() == hWnd;
  }

  public static bool ActivateWithFallbackInput(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero) return false;
    if (GetForegroundWindow() == hWnd) return true;

    bool altHeld = ((GetAsyncKeyState(VK_MENU) & 0x8000) != 0) || ((GetAsyncKeyState(VK_RMENU) & 0x8000) != 0);
    bool injected = false;
    int inputSize = Marshal.SizeOf(typeof(INPUT));

    try {
      if (!altHeld) {
        INPUT[] down = new INPUT[] { CreateAltKeyInput(KEYEVENTF_EXTENDEDKEY) };
        injected = SendInput(1, down, inputSize) == 1;
      }
      AllowSetForegroundWindow(ASFW_ANY);
      SetForegroundWindow(hWnd);
      BringWindowToTop(hWnd);
    } finally {
      if (injected) {
        INPUT[] up = new INPUT[] { CreateAltKeyInput(KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP) };
        SendInput(1, up, inputSize);
      }
    }

    return GetForegroundWindow() == hWnd;
  }

  public static void RunLoop() {
    string line;
    while ((line = Console.In.ReadLine()) != null) {
      string trimmed = line.Trim();
      if (trimmed.Length == 0) continue;

      string[] parts = trimmed.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
      if (parts.Length < 3) continue;

      string id = parts[0];
      string mode = parts[1];
      bool ok = false;

      try {
        ulong rawHandle = 0;
        if (ulong.TryParse(parts[2], NumberStyles.Integer, CultureInfo.InvariantCulture, out rawHandle) && rawHandle != 0) {
          IntPtr hWnd = new IntPtr(unchecked((long)rawHandle));
          if (mode == "A") {
            ok = ActivateWithoutInput(hWnd);
          } else if (mode == "F") {
            ok = ActivateWithFallbackInput(hWnd);
          }
        }
      } catch {
        ok = false;
      }

      Console.Out.WriteLine(id + " " + (ok ? "1" : "0"));
      Console.Out.Flush();
    }
  }
}
`;

/** 常驻窗口激活脚本（兼容 Windows PowerShell 5.1 / C# 5） */
export const createWindowActivatorScript = (): string => `
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
${WIN32_ACTIVATOR_CSHARP}
'@
[WinWindowActivatorNative]::RunLoop()
`;

/**
 * Windows 常驻原生窗口激活器：
 * 通过带请求 ID 的两阶段协议突破 Foreground Lockout，优先无侵入夺焦，仅在必要时短暂静默钩子并兜底。
 */
export class WindowsWindowActivator implements WindowActivatorPort {
  private readonly onBeforeKeyInject?: () => void;
  private readonly isWindows: boolean;
  private readonly requestTimeoutMs: number;
  private readonly spawnProcess: SpawnWorkerProcess;

  private worker: ChildProcessWithoutNullStreams | null = null;
  private stdoutBuffer = '';
  private nextRequestId = 1;
  private restartAttempts = 0;
  private disposed = false;
  private readonly pending = new Map<number, PendingRequest>();

  constructor(options: WindowsWindowActivatorOptions = {}) {
    this.onBeforeKeyInject = options.onBeforeKeyInject;
    this.isWindows = (options.platform ?? process.platform) === 'win32';
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.spawnProcess = options.spawnProcess ?? spawn;
  }

  warmup(): void {
    if (!this.isWindows || this.disposed) return;
    this.ensureWorkerRunning();
  }

  async activate(win: BrowserWindow): Promise<boolean> {
    if (!this.isWindows || this.disposed || win.isDestroyed()) return false;

    const hwnd = readNativeWindowHandle(win.getNativeWindowHandle());
    if (!hwnd) return false;

    const phaseOneOk = await this.sendCommand('A', hwnd);
    if (phaseOneOk) return true;

    if (this.disposed || win.isDestroyed() || !win.isVisible()) return false;
    if (win.isFocused()) return true;

    this.onBeforeKeyInject?.();
    return this.sendCommand('F', hwnd);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.flushPendingAsFalse();
    this.stopWorker();
  }

  private sendCommand(mode: 'A' | 'F', hwnd: string): Promise<boolean> {
    if (!this.isWindows || this.disposed) return Promise.resolve(false);
    const worker = this.ensureWorkerRunning();
    if (!worker || !worker.stdin.writable) return Promise.resolve(false);

    const id = this.nextRequestId++;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        if (!this.pending.delete(id)) return;
        resolve(false);
      }, this.requestTimeoutMs);

      this.pending.set(id, { resolve, timer });
      try {
        worker.stdin.write(`${id} ${mode} ${hwnd}\n`, 'utf8');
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

    const child = this.spawnProcess(
      'powershell.exe',
      toPowerShellArgs(createWindowActivatorScript()),
      {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      }
    );
    this.worker = child;
    this.stdoutBuffer = '';

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      this.stdoutBuffer += chunk;
      const lines = this.stdoutBuffer.split(/\r?\n/);
      this.stdoutBuffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        this.handleResponseLine(trimmed);
      }
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      const text = chunk.trim();
      if (text) console.warn('[windowActivator] stderr:', text);
    });

    child.once('exit', () => {
      if (this.worker !== child) return;
      this.worker = null;
      this.flushPendingAsFalse();
      if (!this.disposed) {
        this.restartAttempts += 1;
      }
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

  private flushPendingAsFalse(): void {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.resolve(false);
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
      // ignore
    }
    setTimeout(() => {
      if (!child.killed) {
        try {
          child.kill();
        } catch {
          // ignore
        }
      }
    }, PROCESS_KILL_GRACE_MS);
  }
}
