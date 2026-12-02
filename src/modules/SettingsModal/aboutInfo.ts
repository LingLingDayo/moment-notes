import type { SettingPlatform } from '../../domain/settings/SettingDefinition';
import { getRuntimePlatform } from '../../infrastructure/platform/platform';

export const GITHUB_REPO_SLUG = 'LingLingDayo/moment-notes';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_SLUG}`;
export const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const APP_LICENSE = 'MIT License';

export const RUNTIME_PLATFORM_LABELS: Record<SettingPlatform, string> = {
  utools: 'uTools 插件',
  electron: '桌面应用',
  browser: '网页预览'
};

export const RUNTIME_PLATFORM_TAGLINES: Record<SettingPlatform, string> = {
  utools: '随唤随记的轻量便签，顺手捕捉与整理每一刻灵感',
  electron: '清爽轻量的桌面便签，随手记录与整理每一刻灵感',
  browser: '清爽轻量的在线便签，随手记录与整理每一刻灵感'
};

/**
 * 获取当前运行形态对应的中文展示标签
 */
export function getRuntimePlatformLabel(platform: SettingPlatform = getRuntimePlatform()): string {
  return RUNTIME_PLATFORM_LABELS[platform];
}

/**
 * 获取当前运行形态对应的单形态产品副标题
 */
export function getAboutTagline(platform: SettingPlatform = getRuntimePlatform()): string {
  return RUNTIME_PLATFORM_TAGLINES[platform];
}

export type AboutLinkIconKey = 'github' | 'releases' | 'issues';

export interface AboutLinkItem {
  id: string;
  label: string;
  meta: string;
  url: string;
  tooltip: string;
  iconKey: AboutLinkIconKey;
}

export const ABOUT_LINKS: readonly AboutLinkItem[] = [
  {
    id: 'repo',
    label: '开源仓库',
    meta: GITHUB_REPO_SLUG,
    url: GITHUB_REPO_URL,
    tooltip: `前往 GitHub 开源仓库 (${GITHUB_REPO_SLUG})`,
    iconKey: 'github'
  },
  {
    id: 'releases',
    label: '更新日志',
    meta: 'Releases',
    url: GITHUB_RELEASES_URL,
    tooltip: '查看 GitHub 历史版本与更新日志',
    iconKey: 'releases'
  },
  {
    id: 'issues',
    label: '问题与建议',
    meta: 'Issues',
    url: GITHUB_ISSUES_URL,
    tooltip: '前往 GitHub 提交 Bug 反馈或功能建议',
    iconKey: 'issues'
  }
];
