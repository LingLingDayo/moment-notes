import type { SettingPlatform } from '../../domain/settings/SettingDefinition';
import { getRuntimePlatform } from '../../infrastructure/platform/platform';

export const GITHUB_REPO_SLUG = 'LingLingDayo/moment-notes';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_SLUG}`;
export const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const APP_LICENSE = 'MIT License';

export const RUNTIME_PLATFORM_LABELS: Record<SettingPlatform, string> = {
  utools: 'uTools 插件',
  electron: '独立桌面应用',
  browser: '网页预览'
};

/**
 * 获取当前运行形态对应的中文展示标签
 */
export function getRuntimePlatformLabel(platform: SettingPlatform = getRuntimePlatform()): string {
  return RUNTIME_PLATFORM_LABELS[platform];
}

export type AboutHighlightIconKey = 'trigger' | 'markdown' | 'category' | 'workflow';

export interface AboutHighlightItem {
  id: string;
  title: string;
  desc: string;
  iconKey: AboutHighlightIconKey;
}

export const ABOUT_HIGHLIGHTS: readonly AboutHighlightItem[] = [
  {
    id: 'trigger',
    title: '双形态高效唤起',
    desc: '支持 uTools 超级面板捕获，及桌面端全局热键与前台应用屏蔽',
    iconKey: 'trigger'
  },
  {
    id: 'markdown',
    title: 'Markdown 与大纲',
    desc: '纯文本与 Markdown 自由切换，内置大纲导航与图片全屏预览',
    iconKey: 'markdown'
  },
  {
    id: 'category',
    title: '多级分类与快搜',
    desc: '无限层级树形分组、分组独立置顶，支持多维关键词快速检索',
    iconKey: 'category'
  },
  {
    id: 'workflow',
    title: '灵活交互与备份',
    desc: '自定义双击卡片动作、无边框独立置顶窗与 JSON 选择性备份',
    iconKey: 'workflow'
  }
];

export type AboutLinkIconKey = 'issues' | 'releases';

export interface AboutSecondaryLink {
  id: string;
  label: string;
  url: string;
  tooltip: string;
  iconKey: AboutLinkIconKey;
}

export const ABOUT_SECONDARY_LINKS: readonly AboutSecondaryLink[] = [
  {
    id: 'issues',
    label: '问题反馈',
    url: GITHUB_ISSUES_URL,
    tooltip: '前往 GitHub 提交 Bug 反馈或功能建议',
    iconKey: 'issues'
  },
  {
    id: 'releases',
    label: '版本发布',
    url: GITHUB_RELEASES_URL,
    tooltip: '查看 GitHub 历史版本与更新日志',
    iconKey: 'releases'
  }
];
