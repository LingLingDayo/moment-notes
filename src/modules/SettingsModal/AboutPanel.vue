<script setup lang="ts">
import { type Component, computed } from 'vue';
import {
  ArrowUpRight,
  Bug,
  FileText,
  FolderTree,
  SlidersHorizontal,
  Tag,
  Zap
} from '@lucide/vue';
import { openExternalUrl } from '../../infrastructure/platform/hostBridge';
import SettingWrapper from './controls/SettingWrapper.vue';
import type { SettingItem } from './settingsConfig';
import {
  ABOUT_HIGHLIGHTS,
  ABOUT_SECONDARY_LINKS,
  APP_LICENSE,
  GITHUB_REPO_SLUG,
  GITHUB_REPO_URL,
  getRuntimePlatformLabel,
  type AboutHighlightIconKey,
  type AboutLinkIconKey
} from './aboutInfo';

defineProps<{
  item: SettingItem;
}>();

const version = __APP_VERSION__;
const runtimeLabel = computed(() => getRuntimePlatformLabel());

const HIGHLIGHT_ICONS: Record<AboutHighlightIconKey, Component> = {
  trigger: Zap,
  markdown: FileText,
  category: FolderTree,
  workflow: SlidersHorizontal
};

const LINK_ICONS: Record<AboutLinkIconKey, Component> = {
  issues: Bug,
  releases: Tag
};

const handleOpenLink = (url: string) => {
  openExternalUrl(url);
};
</script>

<template>
  <SettingWrapper :item="item">
    <div class="about-wrapper">
      <!-- 顶部品牌卡片与 GitHub 开源仓库入口 -->
      <div class="about-hero">
        <div class="hero-identity">
          <img src="/logo.png" class="about-logo" alt="拾光便签 Logo" />
          <div class="about-info">
            <div class="app-title-row">
              <h5 class="app-name">
                拾光便签
              </h5>
              <span class="version-badge">v{{ version }}</span>
            </div>
            <p class="app-meta">
              MomentNotes · {{ runtimeLabel }}
            </p>
          </div>
        </div>

        <button
          type="button"
          class="github-btn"
          :data-tooltip="`前往 GitHub 开源仓库 (${GITHUB_REPO_SLUG})`"
          @click="handleOpenLink(GITHUB_REPO_URL)"
        >
          <svg class="github-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 1.27a11 11 0 00-3.48 21.46c.55.09.73-.28.73-.55v-1.84c-3.03.64-3.67-1.46-3.67-1.46-.5-1.26-1.21-1.6-1.21-1.6-.99-.68.07-.66.07-.66 1.09.08 1.67 1.12 1.67 1.12.97 1.66 2.54 1.18 3.16.9.1-.7.38-1.18.7-1.45-2.42-.28-4.96-1.21-4.96-5.4 0-1.19.42-2.16 1.13-2.92-.11-.28-.49-1.4.11-2.91 0 0 .92-.3 3 1.12a10.4 10.4 0 015.48 0c2.08-1.42 3-1.12 3-1.12.6 1.51.22 2.63.11 2.91.71.76 1.13 1.73 1.13 2.92 0 4.2-2.55 5.12-4.98 5.39.39.34.74 1.01.74 2.03v3.01c0 .27.19.65.74.55A11 11 0 0012 1.27z" />
          </svg>
          <span>GitHub</span>
          <ArrowUpRight class="external-arrow" />
        </button>
      </div>

      <!-- 产品简介 -->
      <p class="about-desc">
        拾光便签是一款兼具 <strong>uTools 插件</strong> 与 <strong>独立桌面应用</strong> 形态的轻量便签工具。围绕流畅微动效与自适应暗亮主题打造，覆盖 Markdown 大纲阅读、多级分类检索、自定义双击动作与独立置顶窗等高频场景，助您清爽高效地记录并复用每一份灵感。
      </p>

      <!-- 核心特性网格 -->
      <div class="about-highlights">
        <div v-for="highlight in ABOUT_HIGHLIGHTS" :key="highlight.id" class="highlight-card">
          <div class="highlight-header">
            <span class="highlight-icon-box">
              <component :is="HIGHLIGHT_ICONS[highlight.iconKey]" class="highlight-icon" />
            </span>
            <span class="highlight-title">{{ highlight.title }}</span>
          </div>
          <p class="highlight-desc">
            {{ highlight.desc }}
          </p>
        </div>
      </div>

      <!-- 底部辅助链接与协议 -->
      <div class="about-footer">
        <div class="footer-links">
          <button
            v-for="link in ABOUT_SECONDARY_LINKS"
            :key="link.id"
            type="button"
            class="footer-link-btn"
            :data-tooltip="link.tooltip"
            @click="handleOpenLink(link.url)"
          >
            <component :is="LINK_ICONS[link.iconKey]" class="footer-link-icon" />
            <span>{{ link.label }}</span>
            <ArrowUpRight class="external-arrow" />
          </button>
        </div>
        <span class="license-text">{{ APP_LICENSE }}</span>
      </div>
    </div>
  </SettingWrapper>
</template>

<style lang="scss" scoped>
.about-wrapper {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
}

.about-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: $radius-lg;
  background: linear-gradient(135deg, var(--accent-light) 0%, var(--item-hover-bg) 100%);
  border: 1px solid var(--input-border);
}

.hero-identity {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.about-logo {
  width: 44px;
  height: 44px;
  border-radius: $radius-md;
  box-shadow: var(--shadow-sm);
  flex-shrink: 0;
}

.about-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.app-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.app-name {
  font-family: var(--font-display);
  font-size: 15.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}

.version-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--accent-light);
  color: var(--accent-color);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.3;
}

.app-meta {
  font-size: 11.5px;
  color: var(--text-muted);
  @include text-ellipsis;
}

.github-btn {
  @include flex-center(row, 6px);

  height: 32px;
  padding: 0 11px;
  border-radius: $radius-md;
  background: var(--btn-bg);
  border: 1px solid var(--btn-border);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
  cursor: pointer;
  transition:
    background-color $transition-fast,
    border-color $transition-fast,
    color $transition-fast;

  &:hover {
    background: var(--btn-hover-bg);
    border-color: var(--btn-hover-border);
    color: var(--btn-hover-color);

    .external-arrow {
      transform: translate(1.5px, -1.5px);
    }
  }

  .github-icon {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }
}

.external-arrow {
  width: 12px;
  height: 12px;
  opacity: 0.72;
  transition: transform $transition-fast;
}

.about-desc {
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-secondary);

  strong {
    color: var(--text-primary);
    font-weight: 600;
  }
}

.about-highlights {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.highlight-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 12px;
  border-radius: $radius-md;
  background: var(--item-hover-bg);
  border: 1px solid var(--input-border);
}

.highlight-header {
  display: flex;
  align-items: center;
  gap: 7px;
}

.highlight-icon-box {
  @include flex-center;

  width: 22px;
  height: 22px;
  border-radius: $radius-sm;
  background: var(--accent-light);
  color: var(--accent-color);
  flex-shrink: 0;

  .highlight-icon {
    width: 13px;
    height: 13px;
  }
}

.highlight-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  @include text-ellipsis;
}

.highlight-desc {
  font-size: 11px;
  line-height: 1.45;
  color: var(--text-muted);
}

.about-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--divider-color);
}

.footer-links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.footer-link-btn {
  @include flex-center(row, 5px);

  height: 28px;
  padding: 0 10px;
  border-radius: $radius-sm;
  background: transparent;
  border: 1px solid var(--input-border);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color $transition-fast,
    border-color $transition-fast,
    color $transition-fast;

  &:hover {
    background: var(--btn-hover-bg);
    border-color: var(--btn-hover-border);
    color: var(--btn-hover-color);

    .external-arrow {
      transform: translate(1.5px, -1.5px);
    }
  }

  .footer-link-icon {
    width: 13px;
    height: 13px;
  }
}

.license-text {
  font-size: 11px;
  color: var(--text-muted);
}

@include respond-mobile {
  .about-hero {
    flex-direction: column;
    align-items: flex-start;
  }

  .about-highlights {
    grid-template-columns: 1fr;
  }
}
</style>
