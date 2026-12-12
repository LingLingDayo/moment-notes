/**
 * Windows 光标粘贴的常驻脚本（PowerShell 5.1 / C# 5）。
 * 后台记住最近一个外部前台窗口；收到粘贴指令后切回该窗口并发送 Ctrl+V。
 * 模拟按键只发快捷键，文本本身走系统剪贴板，因此能保留换行和任意字符。
 * 交给 Add-Type 的 C# 必须保持纯 ASCII：Windows PowerShell 5.1 读取 -File
 * 时若按系统 ANSI（简体中文为 GBK）解码，多字节字符会吞掉后面的换行和括号。
 */
const WIN_PASTE_CSHARP = `
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class WinCursorPasteNative {
  private const int SW_RESTORE = 9;
  private const int GWL_EXSTYLE = -20;
  private const int WS_EX_TOOLWINDOW = 0x00000080;
  private const int WS_EX_APPWINDOW = 0x00040000;
  private const int WS_EX_NOACTIVATE = 0x08000000;
  private const int DWMWA_CLOAKED = 14;
  private const uint GW_HWNDNEXT = 2;
  private const uint GW_OWNER = 4;
  private const int ASFW_ANY = -1;
  private const int SW_SHOW = 5;
  private const int VK_MENU = 0x12;
  private const int VK_RMENU = 0xA5;
  private const ushort VK_CONTROL = 0x11;
  private const ushort VK_V = 0x56;
  private const uint INPUT_KEYBOARD = 1;
  private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
  private const uint KEYEVENTF_KEYUP = 0x0002;
  private const int FOCUS_SETTLE_MS = 50;
  private const int PASTE_SETTLE_MS = 30;
  private const int FALLBACK_WALK_LIMIT = 200;

  private static readonly object Sync = new object();
  private static uint selfPid;
  private static IntPtr lastExternal = IntPtr.Zero;
  private static int trackerStarted;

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
  private static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  private static extern IntPtr GetTopWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

  [DllImport("user32.dll")]
  private static extern bool IsWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  private static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool BringWindowToTop(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool AllowSetForegroundWindow(int dwProcessId);

  [DllImport("user32.dll")]
  private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

  [DllImport("user32.dll")]
  private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll")]
  private static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowTextLength(IntPtr hWnd);

  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
  private static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);

  [DllImport("user32.dll")]
  private static extern short GetAsyncKeyState(int vKey);

  [DllImport("user32.dll", SetLastError = true)]
  private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  [DllImport("kernel32.dll")]
  private static extern uint GetCurrentThreadId();

  [DllImport("dwmapi.dll")]
  private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

  public static void Init(uint pid) {
    selfPid = pid;
    if (Interlocked.CompareExchange(ref trackerStarted, 1, 0) != 0) return;
    Thread thread = new Thread(TrackForeground);
    thread.IsBackground = true;
    thread.Start();
  }

  public static bool PasteToLastExternal() {
    if (selfPid == 0) return false;
    IntPtr target;
    lock (Sync) {
      target = lastExternal;
    }
    if (!IsUsableExternalWindow(target)) {
      target = FindFallbackTarget();
    }
    if (target == IntPtr.Zero) return false;
    if (!IsForeground(target)) {
      ActivateWithoutInput(target);
    }
    if (!IsForeground(target)) {
      ActivateWithFallbackInput(target);
    }
    Thread.Sleep(FOCUS_SETTLE_MS);
    if (!IsForeground(target)) return false;
    if (!SendCtrlV()) return false;
    // Caller hides the notes window after this returns; wait so the target can finish WM_PASTE.
    Thread.Sleep(PASTE_SETTLE_MS);
    return true;
  }

  public static void RunLoop() {
    string line;
    while ((line = Console.In.ReadLine()) != null) {
      string trimmed = line.Trim();
      if (trimmed.Length == 0) continue;
      string[] parts = trimmed.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
      if (parts.Length < 2) continue;

      string id = parts[0];
      string mode = parts[1];
      bool ok = false;
      try {
        if (mode == "I" && parts.Length >= 3) {
          uint pid = 0;
          if (uint.TryParse(parts[2], out pid) && pid != 0) {
            Init(pid);
            ok = true;
          }
        } else if (mode == "P") {
          ok = PasteToLastExternal();
        }
      } catch {
        ok = false;
      }

      Console.Out.WriteLine(id + " " + (ok ? "1" : "0"));
      Console.Out.Flush();
    }
  }

  private static void TrackForeground() {
    IntPtr previous = IntPtr.Zero;
    while (true) {
      try {
        IntPtr foreground = GetForegroundWindow();
        if (foreground != previous) {
          previous = foreground;
          if (IsUsableExternalWindow(foreground)) {
            lock (Sync) {
              lastExternal = foreground;
            }
          }
        }
      } catch {
        // One failed sample must not stop tracking later foreground changes.
      }
      Thread.Sleep(30);
    }
  }

  private static bool IsForeground(IntPtr hwnd) {
    return hwnd != IntPtr.Zero && GetForegroundWindow() == hwnd;
  }

  private static bool IsUsableExternalWindow(IntPtr hwnd) {
    if (hwnd == IntPtr.Zero || !IsWindow(hwnd) || !IsWindowVisible(hwnd)) return false;
    uint pid = 0;
    GetWindowThreadProcessId(hwnd, out pid);
    if (pid == 0 || pid == selfPid) return false;
    if (IsCloaked(hwnd) || IsShellOrDesktop(hwnd)) return false;
    uint exStyle = 0;
    if (!TryGetExStyle(hwnd, out exStyle)) return false;
    bool tool = (exStyle & WS_EX_TOOLWINDOW) != 0;
    bool appWindow = (exStyle & WS_EX_APPWINDOW) != 0;
    if (tool && !appWindow) return false;
    if ((exStyle & WS_EX_NOACTIVATE) != 0) return false;
    return true;
  }

  private static IntPtr FindFallbackTarget() {
    IntPtr hwnd = GetTopWindow(IntPtr.Zero);
    int walked = 0;
    while (hwnd != IntPtr.Zero && walked < FALLBACK_WALK_LIMIT) {
      walked++;
      if (IsUsableExternalWindow(hwnd) && GetWindow(hwnd, GW_OWNER) == IntPtr.Zero && GetWindowTextLength(hwnd) > 0) {
        return hwnd;
      }
      hwnd = GetWindow(hwnd, GW_HWNDNEXT);
    }
    return IntPtr.Zero;
  }

  private static bool IsCloaked(IntPtr hwnd) {
    try {
      int cloaked = 0;
      int hr = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out cloaked, sizeof(int));
      return hr == 0 && cloaked != 0;
    } catch {
      return false;
    }
  }

  private static bool IsShellOrDesktop(IntPtr hwnd) {
    StringBuilder builder = new StringBuilder(256);
    if (GetClassName(hwnd, builder, builder.Capacity) == 0) return false;
    string name = builder.ToString();
    return name == "Progman"
      || name == "WorkerW"
      || name == "Shell_TrayWnd"
      || name == "Shell_SecondaryTrayWnd";
  }

  private static bool TryGetExStyle(IntPtr hwnd, out uint exStyle) {
    exStyle = unchecked((uint)GetWindowLongPtr(hwnd, GWL_EXSTYLE).ToInt64());
    return true;
  }

  private static bool ActivateWithoutInput(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero) return false;
    AllowSetForegroundWindow(ASFW_ANY);
    if (IsIconic(hWnd)) ShowWindow(hWnd, SW_RESTORE);
    if (SetForegroundWindow(hWnd) && IsForeground(hWnd)) return true;

    IntPtr foreground = GetForegroundWindow();
    uint foregroundPid = 0;
    uint foregroundThread = foreground != IntPtr.Zero ? GetWindowThreadProcessId(foreground, out foregroundPid) : 0;
    uint targetPid = 0;
    uint targetThread = GetWindowThreadProcessId(hWnd, out targetPid);
    uint currentThread = GetCurrentThreadId();
    bool attachedForeground = false;
    bool attachedTarget = false;
    try {
      if (foregroundThread != 0 && foregroundThread != currentThread) {
        attachedForeground = AttachThreadInput(currentThread, foregroundThread, true);
      }
      if (targetThread != 0 && targetThread != currentThread && targetThread != foregroundThread) {
        attachedTarget = AttachThreadInput(currentThread, targetThread, true);
      }
      ShowWindow(hWnd, IsIconic(hWnd) ? SW_RESTORE : SW_SHOW);
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
    } finally {
      if (attachedTarget) AttachThreadInput(currentThread, targetThread, false);
      if (attachedForeground) AttachThreadInput(currentThread, foregroundThread, false);
    }

    if (IsForeground(hWnd)) return true;
    SwitchToThisWindow(hWnd, true);
    return IsForeground(hWnd);
  }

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

  private static bool ActivateWithFallbackInput(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero) return false;
    if (IsForeground(hWnd)) return true;

    bool altHeld = ((GetAsyncKeyState(VK_MENU) & 0x8000) != 0) || ((GetAsyncKeyState(VK_RMENU) & 0x8000) != 0);
    bool injected = false;
    int inputSize = Marshal.SizeOf(typeof(INPUT));
    try {
      if (!altHeld) {
        INPUT[] down = new INPUT[] { CreateAltKeyInput(KEYEVENTF_EXTENDEDKEY) };
        injected = SendInput(1, down, inputSize) == 1;
      }
      AllowSetForegroundWindow(ASFW_ANY);
      if (IsIconic(hWnd)) ShowWindow(hWnd, SW_RESTORE);
      SetForegroundWindow(hWnd);
      BringWindowToTop(hWnd);
    } finally {
      if (injected) {
        INPUT[] up = new INPUT[] { CreateAltKeyInput(KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP) };
        SendInput(1, up, inputSize);
      }
    }
    return IsForeground(hWnd);
  }

  private static INPUT CreateKeyInput(ushort virtualKey, uint flags) {
    INPUT input = new INPUT();
    input.type = INPUT_KEYBOARD;
    input.U.ki.wVk = virtualKey;
    input.U.ki.wScan = 0;
    input.U.ki.dwFlags = flags;
    input.U.ki.time = 0;
    input.U.ki.dwExtraInfo = IntPtr.Zero;
    return input;
  }

  private static bool SendCtrlV() {
    int inputSize = Marshal.SizeOf(typeof(INPUT));
    INPUT[] inputs = new INPUT[4];
    inputs[0] = CreateKeyInput(VK_CONTROL, 0);
    inputs[1] = CreateKeyInput(VK_V, 0);
    inputs[2] = CreateKeyInput(VK_V, KEYEVENTF_KEYUP);
    inputs[3] = CreateKeyInput(VK_CONTROL, KEYEVENTF_KEYUP);
    return SendInput(4, inputs, inputSize) == 4;
  }
}
`;

/** 常驻粘贴脚本：先编译原生辅助类，再按行读取指令 */
export const createPasteWorkerScript = (): string => `
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
${WIN_PASTE_CSHARP}
'@
[WinCursorPasteNative]::RunLoop()
`;
