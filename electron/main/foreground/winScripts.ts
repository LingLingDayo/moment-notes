import { Buffer } from 'node:buffer';

/** 把 PowerShell 脚本编码为 UTF-16LE Base64，供 `-EncodedCommand` 无损执行 */
export const encodePowerShellCommand = (script: string): string =>
  Buffer.from(script, 'utf16le').toString('base64');

const WIN32_COMMON_CSHARP = `
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class WinForegroundNative {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  public delegate void WinEventDelegate(
    IntPtr hWinEventHook, uint eventType, IntPtr hwnd,
    int idObject, int idChild, uint dwEventThread, uint dwmsEventTime
  );

  public const uint EVENT_SYSTEM_FOREGROUND = 0x0003;
  public const uint WINEVENT_OUTOFCONTEXT = 0x0000;
  public const uint WINEVENT_SKIPOWNPROCESS = 0x0002;
  public const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
  public const uint WM_QUIT = 0x0012;
  public const int GWL_EXSTYLE = -20;
  public const int WS_EX_TOOLWINDOW = 0x00000080;
  public const int WS_EX_APPWINDOW = 0x00040000;
  public const int DWMWA_CLOAKED = 14;

  [DllImport("user32.dll")]
  public static extern IntPtr SetWinEventHook(
    uint eventMin, uint eventMax, IntPtr hmodWinEventProc,
    WinEventDelegate lpfnWinEventProc, uint idProcess, uint idThread, uint dwFlags
  );

  [DllImport("user32.dll")]
  public static extern bool UnhookWinEvent(IntPtr hWinEventHook);

  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll")]
  public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  public static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  public static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

  [DllImport("user32.dll")]
  public static extern int GetWindowTextLength(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

  [DllImport("user32.dll")]
  public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

  [DllImport("dwmapi.dll")]
  public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool QueryFullProcessImageName(IntPtr hProcess, int dwFlags, StringBuilder lpExeName, ref int lpdwSize);

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool CloseHandle(IntPtr hObject);

  [DllImport("kernel32.dll")]
  public static extern uint GetCurrentThreadId();

  [DllImport("user32.dll")]
  public static extern bool PostThreadMessage(uint idThread, uint Msg, UIntPtr wParam, IntPtr lParam);

  [StructLayout(LayoutKind.Sequential)]
  public struct MSG {
    public IntPtr hwnd;
    public uint message;
    public UIntPtr wParam;
    public IntPtr lParam;
    public uint time;
    public int ptX;
    public int ptY;
  }

  [DllImport("user32.dll")]
  public static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

  [DllImport("user32.dll")]
  public static extern bool TranslateMessage(ref MSG lpMsg);

  [DllImport("user32.dll")]
  public static extern IntPtr DispatchMessage(ref MSG lpMsg);

  private static readonly Dictionary<string, string> DisplayCache = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
  private static WinEventDelegate _hookDelegate;
  private static uint _mainThreadId;

  public static string GetProcessPath(uint pid) {
    IntPtr hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    if (hProc != IntPtr.Zero) {
      try {
        int size = 1024;
        StringBuilder sb = new StringBuilder(size);
        if (QueryFullProcessImageName(hProc, 0, sb, ref size)) {
          return sb.ToString();
        }
      } finally {
        CloseHandle(hProc);
      }
    }
    return null;
  }

  public static uint ResolveRealPid(IntPtr hWnd) {
    uint pid = 0;
    GetWindowThreadProcessId(hWnd, out pid);
    if (pid == 0) return 0;
    string path = GetProcessPath(pid);
    if (path != null && path.EndsWith("\\\\ApplicationFrameHost.exe", StringComparison.OrdinalIgnoreCase)) {
      uint childPid = 0;
      EnumChildWindows(hWnd, (child, lParam) => {
        uint cPid = 0;
        GetWindowThreadProcessId(child, out cPid);
        if (cPid != 0 && cPid != pid) {
          childPid = cPid;
          return false;
        }
        return true;
      }, IntPtr.Zero);
      if (childPid != 0) return childPid;
    }
    return pid;
  }

  public static string GetWindowTitleText(IntPtr hWnd) {
    int len = GetWindowTextLength(hWnd);
    if (len <= 0) return "";
    StringBuilder sb = new StringBuilder(len + 1);
    GetWindowText(hWnd, sb, sb.Capacity);
    return sb.ToString().Trim();
  }

  public static string GetWindowClassText(IntPtr hWnd) {
    StringBuilder sb = new StringBuilder(256);
    int len = GetClassName(hWnd, sb, sb.Capacity);
    return len > 0 ? sb.ToString() : "";
  }

  public static string GetFriendlyDisplayName(string exePath, string processName) {
    if (!string.IsNullOrEmpty(exePath)) {
      string cached;
      if (DisplayCache.TryGetValue(exePath, out cached)) return cached;
      string resolved = null;
      if (File.Exists(exePath)) {
        try {
          FileVersionInfo info = FileVersionInfo.GetVersionInfo(exePath);
          if (!string.IsNullOrWhiteSpace(info.FileDescription)) resolved = info.FileDescription.Trim();
          else if (!string.IsNullOrWhiteSpace(info.ProductName)) resolved = info.ProductName.Trim();
        } catch {}
      }
      if (string.IsNullOrWhiteSpace(resolved)) {
        resolved = Path.GetFileNameWithoutExtension(processName);
      }
      DisplayCache[exePath] = resolved;
      return resolved;
    }
    return Path.GetFileNameWithoutExtension(processName);
  }

  public static string EscapeJson(string value) {
    if (string.IsNullOrEmpty(value)) return "";
    StringBuilder sb = new StringBuilder(value.Length + 8);
    for (int i = 0; i < value.Length; i++) {
      char c = value[i];
      switch (c) {
        case '\\\\': sb.Append("\\\\\\\\"); break;
        case '"': sb.Append("\\\\\\""); break;
        case '\\r': sb.Append("\\\\r"); break;
        case '\\n': sb.Append("\\\\n"); break;
        case '\\t': sb.Append("\\\\t"); break;
        default:
          if (c < 32) sb.AppendFormat("\\\\u{0:X4}", (int)c);
          else sb.Append(c);
          break;
      }
    }
    return sb.ToString();
  }

  public static string BuildSnapshotJson(IntPtr hWnd) {
    if (hWnd == IntPtr.Zero) return null;
    uint pid = ResolveRealPid(hWnd);
    if (pid == 0) return null;

    string exePath = GetProcessPath(pid);
    string processName = null;
    if (!string.IsNullOrEmpty(exePath)) {
      processName = Path.GetFileName(exePath);
    } else {
      try {
        processName = Process.GetProcessById((int)pid).ProcessName + ".exe";
      } catch {}
    }
    if (string.IsNullOrEmpty(processName)) return null;

    string displayName = GetFriendlyDisplayName(exePath, processName);
    string windowTitle = GetWindowTitleText(hWnd);
    string windowClass = GetWindowClassText(hWnd);

    return string.Format(
      "{{\\"pid\\":{0},\\"processName\\":\\"{1}\\",\\"displayName\\":\\"{2}\\",\\"windowTitle\\":\\"{3}\\",\\"windowClass\\":\\"{4}\\",\\"executablePath\\":\\"{5}\\"}}",
      pid,
      EscapeJson(processName),
      EscapeJson(displayName),
      EscapeJson(windowTitle),
      EscapeJson(windowClass),
      EscapeJson(exePath ?? "")
    );
  }

  private static void EmitWindow(IntPtr hWnd) {
    string json = BuildSnapshotJson(hWnd);
    if (json != null) {
      Console.Out.WriteLine(json);
      Console.Out.Flush();
    }
  }

  private static void OnWinEvent(
    IntPtr hWinEventHook, uint eventType, IntPtr hwnd,
    int idObject, int idChild, uint dwEventThread, uint dwmsEventTime
  ) {
    if (hwnd == IntPtr.Zero) hwnd = GetForegroundWindow();
    EmitWindow(hwnd);
  }

  public static void RunForegroundWatcher() {
    _mainThreadId = GetCurrentThreadId();
    _hookDelegate = new WinEventDelegate(OnWinEvent);

    IntPtr hook = SetWinEventHook(
      EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND,
      IntPtr.Zero, _hookDelegate, 0, 0,
      WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS
    );

    EmitWindow(GetForegroundWindow());

    Thread stdinThread = new Thread(() => {
      try {
        while (Console.In.ReadLine() != null) {}
      } catch {}
      PostThreadMessage(_mainThreadId, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
    });
    stdinThread.IsBackground = true;
    stdinThread.Start();

    MSG msg;
    while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {
      TranslateMessage(ref msg);
      DispatchMessage(ref msg);
    }

    if (hook != IntPtr.Zero) UnhookWinEvent(hook);
    GC.KeepAlive(_hookDelegate);
  }

  public static bool IsCloaked(IntPtr hWnd) {
    int cloaked = 0;
    int hr = DwmGetWindowAttribute(hWnd, DWMWA_CLOAKED, out cloaked, sizeof(int));
    return hr == 0 && cloaked != 0;
  }

  public static string ListVisibleAppsJson(int selfPid) {
    var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    var items = new List<string>();

    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      if (IsCloaked(hWnd)) return true;
      int exStyle = GetWindowLong(hWnd, GWL_EXSTYLE);
      if ((exStyle & WS_EX_TOOLWINDOW) != 0 && (exStyle & WS_EX_APPWINDOW) == 0) return true;
      if (GetWindowTitleText(hWnd).Length == 0) return true;

      uint pid = ResolveRealPid(hWnd);
      if (pid == 0 || pid == (uint)selfPid) return true;

      string exePath = GetProcessPath(pid);
      string processName = null;
      if (!string.IsNullOrEmpty(exePath)) {
        processName = Path.GetFileName(exePath);
      } else {
        try {
          processName = Process.GetProcessById((int)pid).ProcessName + ".exe";
        } catch {}
      }
      if (string.IsNullOrEmpty(processName)) return true;
      if (!seen.Add(processName)) return true;

      string json = BuildSnapshotJson(hWnd);
      if (json != null) items.Add(json);
      return true;
    }, IntPtr.Zero);

    return "[" + string.Join(",", items) + "]";
  }
}
`;

/** 常驻前台窗口监听脚本（通过 stdout 按行推送 JSON） */
export const createForegroundWatcherScript = (): string => `
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
${WIN32_COMMON_CSHARP}
'@
[WinForegroundNative]::RunForegroundWatcher()
`;

/** 一次性扫描所有可见桌面应用脚本 */
export const createListVisibleAppsScript = (selfPid: number): string => `
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
${WIN32_COMMON_CSHARP}
'@
[Console]::Out.WriteLine([WinForegroundNative]::ListVisibleAppsJson(${Math.trunc(selfPid)}))
`;

/** 批量读取可执行文件版本描述（通过 stdin 传入 UTF-8 JSON 字符串数组） */
export const createReadExeDescriptionsScript = (): string => `
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$raw = [Console]::In.ReadToEnd()
$paths = @()
if ($raw) {
  $parsed = $raw | ConvertFrom-Json
  if ($parsed -is [System.Collections.IEnumerable] -and -not ($parsed -is [string])) {
    $paths = @($parsed)
  } elseif ($parsed) {
    $paths = @($parsed)
  }
}
$result = @{}
foreach ($p in $paths) {
  if ($p -and (Test-Path -LiteralPath $p -PathType Leaf)) {
    try {
      $info = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($p)
      $name = if ($info.FileDescription -and $info.FileDescription.Trim()) {
        $info.FileDescription.Trim()
      } elseif ($info.ProductName -and $info.ProductName.Trim()) {
        $info.ProductName.Trim()
      } else {
        ''
      }
      if ($name) { $result[$p] = $name }
    } catch {}
  }
}
[Console]::Out.WriteLine(($result | ConvertTo-Json -Compress))
`;
