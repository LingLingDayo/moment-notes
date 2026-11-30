/**
 * 全局唤起快捷键「屏蔽应用名单」领域模型。
 * 当列表中的应用处于前台活动窗口时，自动暂停全局唤起快捷键，避免与游戏或专业软件的快捷键冲突。
 */

export const EXCLUDED_APPS_MAX_COUNT = 200;

export interface ExcludedAppRule {
  /** 规范化后的进程可执行文件名（小写，例如 "wechat.exe"、"genshinimpact.exe"） */
  processName: string;
  /** 面向普通用户的友好展示名称（例如 "微信"、"原神"） */
  displayName: string;
  /** 可选的可执行文件绝对路径，用于按需读取应用图标 */
  executablePath?: string;
}

export interface RunningAppInfo {
  processName: string;
  displayName: string;
  windowTitle: string;
  executablePath?: string;
  iconDataUrl?: string;
}

export interface CaptureNextAppResult {
  status: 'captured' | 'canceled' | 'timeout' | 'unsupported' | 'failed';
  app?: RunningAppInfo;
  message?: string;
}

export interface PickAppFilesResult {
  status: 'selected' | 'canceled' | 'failed';
  apps: RunningAppInfo[];
  message?: string;
}

// eslint-disable-next-line no-control-regex
const INVALID_FILENAME_CHARS = /[<>:"|?*\u0000-\u001f]/;

/**
 * 把用户输入的程序名或完整路径规范化为统一的小写 `.exe` 进程名。
 * 拒绝空值、非法文件名字符以及 `.lnk` 快捷方式后缀（快捷方式需先在桌面端解析目标路径）。
 */
export const normalizeProcessName = (raw: string): string | null => {
  if (typeof raw !== 'string') return null;

  let trimmed = raw.trim();
  if (!trimmed) return null;

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed) return null;

  // 兼容 Windows 反斜杠与正斜杠路径，提取最后一段文件名
  const segments = trimmed.split(/[\\/]+/).filter(Boolean);
  const basename = segments[segments.length - 1]?.trim();
  if (!basename) return null;

  if (INVALID_FILENAME_CHARS.test(basename)) return null;

  const lower = basename.toLowerCase();
  if (lower.endsWith('.lnk')) return null;

  if (lower === '.exe') return null;

  return lower.endsWith('.exe') ? lower : `${lower}.exe`;
};

/** 去掉末尾 `.exe`（不区分大小写）作为兜底展示名 */
export const formatDefaultDisplayName = (processName: string): string =>
  processName.replace(/\.exe$/i, '');

const normalizeOptionalPath = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

/** 解析单条屏蔽应用规则；不合法返回 undefined */
export const parseExcludedAppRule = (value: unknown): ExcludedAppRule | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  if (typeof raw.processName !== 'string') return undefined;

  const processName = normalizeProcessName(raw.processName);
  if (!processName) return undefined;

  const rawDisplay = typeof raw.displayName === 'string' ? raw.displayName.trim() : '';
  const displayName = rawDisplay || formatDefaultDisplayName(processName);
  const executablePath = normalizeOptionalPath(raw.executablePath);

  return executablePath
    ? { processName, displayName, executablePath }
    : { processName, displayName };
};

/** 解析屏蔽应用列表（兼容 JSON 字符串与数组）；结构非法返回 undefined */
export const parseExcludedApps = (value: unknown): ExcludedAppRule[] | undefined => {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(raw)) return undefined;

  const seen = new Set<string>();
  const result: ExcludedAppRule[] = [];

  for (const item of raw) {
    const parsed = parseExcludedAppRule(item);
    if (!parsed || seen.has(parsed.processName)) continue;
    seen.add(parsed.processName);
    result.push(parsed);
    if (result.length >= EXCLUDED_APPS_MAX_COUNT) break;
  }

  return result;
};

/** 判断指定进程名是否命中屏蔽列表 */
export const isProcessExcluded = (
  processName: string | null | undefined,
  rules: readonly ExcludedAppRule[]
): boolean => {
  if (!processName || rules.length === 0) return false;
  const normalized = normalizeProcessName(processName);
  if (!normalized) return false;
  return rules.some(rule => rule.processName === normalized);
};

const isBareProcessDisplay = (rule: ExcludedAppRule): boolean =>
  rule.displayName.toLowerCase() === formatDefaultDisplayName(rule.processName).toLowerCase() ||
  rule.displayName.toLowerCase() === rule.processName.toLowerCase();

/**
 * 合并新加入的屏蔽应用到现有列表：
 * - 按 `processName` 去重
 * - 已存在时若原条目缺 `executablePath` 或仅是裸进程名，则温和补全元信息
 * - 新条目追加至末尾，受 `EXCLUDED_APPS_MAX_COUNT` 上限约束
 */
export const mergeExcludedApps = (
  current: readonly ExcludedAppRule[],
  incoming: readonly ExcludedAppRule[]
): { next: ExcludedAppRule[]; added: ExcludedAppRule[]; skippedCount: number } => {
  const next = cloneExcludedApps(current);
  const indexByProcess = new Map<string, number>();
  next.forEach((rule, index) => indexByProcess.set(rule.processName, index));

  const added: ExcludedAppRule[] = [];
  let skippedCount = 0;

  for (const rawItem of incoming) {
    const item = parseExcludedAppRule(rawItem);
    if (!item) {
      skippedCount += 1;
      continue;
    }

    const existingIndex = indexByProcess.get(item.processName);
    if (existingIndex !== undefined) {
      const existing = next[existingIndex];
      const patched: ExcludedAppRule = { ...existing };
      if (!patched.executablePath && item.executablePath) {
        patched.executablePath = item.executablePath;
      }
      if (isBareProcessDisplay(patched) && !isBareProcessDisplay(item)) {
        patched.displayName = item.displayName;
      }
      next[existingIndex] = patched;
      skippedCount += 1;
      continue;
    }

    if (next.length >= EXCLUDED_APPS_MAX_COUNT) {
      skippedCount += 1;
      continue;
    }

    indexByProcess.set(item.processName, next.length);
    next.push(item);
    added.push(item);
  }

  return { next, added, skippedCount };
};

/** 从列表中移除指定进程名对应的规则 */
export const removeExcludedApp = (
  current: readonly ExcludedAppRule[],
  processName: string
): ExcludedAppRule[] => {
  const normalized = normalizeProcessName(processName);
  if (!normalized) return cloneExcludedApps(current);
  return current
    .filter(rule => rule.processName !== normalized)
    .map(rule => ({ ...rule }));
};

export const cloneExcludedApps = (rules: readonly ExcludedAppRule[]): ExcludedAppRule[] =>
  rules.map(rule => ({ ...rule }));

export const isSameExcludedApps = (
  a: readonly ExcludedAppRule[],
  b: readonly ExcludedAppRule[]
): boolean => {
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const other = b[index];
    return (
      item.processName === other.processName &&
      item.displayName === other.displayName &&
      item.executablePath === other.executablePath
    );
  });
};
