import path from 'node:path';
import { shell } from 'electron';
import {
  formatDefaultDisplayName,
  normalizeProcessName,
  type PickAppFilesResult,
  type RunningAppInfo
} from '../../../src/domain/desktop/ExcludedApp';
import { createReadExeDescriptionsScript } from './winScripts';

export interface WindowsResolveHelpers {
  execPowerShell: (script: string, stdinInput?: string) => Promise<string>;
  getAppIcons: (paths: readonly string[]) => Promise<Record<string, string>>;
}

const readExeDescriptions = async (
  paths: readonly string[],
  execPowerShell: WindowsResolveHelpers['execPowerShell']
): Promise<Record<string, string>> => {
  const unique = Array.from(new Set(paths)).filter(Boolean);
  if (unique.length === 0) return {};

  try {
    const stdout = await execPowerShell(
      createReadExeDescriptionsScript(),
      JSON.stringify(unique)
    );
    if (!stdout) return {};
    const parsed = JSON.parse(stdout) as Record<string, unknown>;
    const result: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'string' && val.trim()) result[key] = val.trim();
    }
    return result;
  } catch {
    return {};
  }
};

/** 解析用户挑选的 Windows `.exe` 或 `.lnk` 快捷方式 */
export const resolveWindowsPickedFiles = async (
  filePaths: readonly string[],
  helpers: WindowsResolveHelpers
): Promise<PickAppFilesResult> => {
  const candidates: Array<{ processName: string; executablePath: string; preferredName?: string }> = [];
  const exePathsForDescription: string[] = [];

  for (const filePath of filePaths) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.lnk') {
      try {
        const shortcut = shell.readShortcutLink(filePath);
        const target = shortcut.target?.trim();
        if (!target || !target.toLowerCase().endsWith('.exe')) continue;
        const processName = normalizeProcessName(target);
        if (!processName) continue;
        candidates.push({
          processName,
          executablePath: target,
          preferredName: path.basename(filePath, '.lnk').trim()
        });
        exePathsForDescription.push(target);
      } catch {
        // 损坏或无权限读取的快捷方式静默跳过
      }
    } else if (ext === '.exe') {
      const processName = normalizeProcessName(filePath);
      if (!processName) continue;
      candidates.push({ processName, executablePath: filePath });
      exePathsForDescription.push(filePath);
    }
  }

  if (candidates.length === 0) {
    return { status: 'failed', apps: [], message: '未找到有效的 .exe 应用程序目标' };
  }

  const [descriptions, icons] = await Promise.all([
    readExeDescriptions(exePathsForDescription, helpers.execPowerShell),
    helpers.getAppIcons(exePathsForDescription)
  ]);

  const seen = new Set<string>();
  const apps: RunningAppInfo[] = [];

  for (const item of candidates) {
    if (seen.has(item.processName)) continue;
    seen.add(item.processName);
    const displayName =
      item.preferredName ||
      descriptions[item.executablePath] ||
      formatDefaultDisplayName(item.processName);
    apps.push({
      processName: item.processName,
      displayName,
      windowTitle: '',
      executablePath: item.executablePath,
      ...(icons[item.executablePath] ? { iconDataUrl: icons[item.executablePath] } : {})
    });
  }

  return { status: 'selected', apps };
};
