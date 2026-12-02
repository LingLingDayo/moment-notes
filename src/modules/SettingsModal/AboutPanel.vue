<script setup lang="ts">
import { type Component, computed } from 'vue';
import { ArrowUpRight, Bug, Tag } from '@lucide/vue';
import { openExternalUrl } from '../../infrastructure/platform/hostBridge';
import SettingWrapper from './controls/SettingWrapper.vue';
import type { SettingItem } from './settingsConfig';
import {
  ABOUT_LINKS,
  APP_LICENSE,
  getAboutTagline,
  getRuntimePlatformLabel,
  type AboutLinkIconKey
} from './aboutInfo';

defineProps<{
  item: SettingItem;
}>();

const version = __APP_VERSION__;
const runtimeLabel = computed(() => getRuntimePlatformLabel());
const tagline = computed(() => getAboutTagline());

const LINK_ICONS: Record<Exclude<AboutLinkIconKey, 'github'>, Component> = {
  releases: Tag,
  issues: Bug
};

const handleOpenLink = (url: string) => {
  openExternalUrl(url);
};
</script>

<template>
  <SettingWrapper :item="item">
    <div class="about-wrapper">
      <!-- 开放式品牌头 -->
      <div class="about-masthead">
        <img src="/logo.png" class="about-logo" alt="拾光便签 Logo" />
        <div class="masthead-body">
          <div class="brand-title-row">
            <h5 class="app-name">
              拾光便签
            </h5>
            <span class="version-badge">v{{ version }}</span>
          </div>
          <p class="brand-tagline">
            {{ tagline }}
          </p>
        </div>
      </div>

      <!-- 结构化外链列表 -->
      <div class="about-links-group">
        <button
          v-for="link in ABOUT_LINKS"
          :key="link.id"
          type="button"
          class="about-link-row"
          :data-tooltip="link.tooltip"
          @click="handleOpenLink(link.url)"
        >
          <span class="row-leading">
            <svg
              v-if="link.iconKey === 'github'"
              class="row-icon"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 1.27a11 11 0 00-3.48 21.46c.55.09.73-.28.73-.55v-1.84c-3.03.64-3.67-1.46-3.67-1.46-.5-1.26-1.21-1.6-1.21-1.6-.99-.68.07-.66.07-.66 1.09.08 1.67 1.12 1.67 1.12.97 1.66 2.54 1.18 3.16.9.1-.7.38-1.18.7-1.45-2.42-.28-4.96-1.21-4.96-5.4 0-1.19.42-2.16 1.13-2.92-.11-.28-.49-1.4.11-2.91 0 0 .92-.3 3 1.12a10.4 10.4 0 015.48 0c2.08-1.42 3-1.12 3-1.12.6 1.51.22 2.63.11 2.91.71.76 1.13 1.73 1.13 2.92 0 4.2-2.55 5.12-4.98 5.39.39.34.74 1.01.74 2.03v3.01c0 .27.19.65.74.55A11 11 0 0012 1.27z" />
            </svg>
            <component :is="LINK_ICONS[link.iconKey]" v-else class="row-icon" />
            <span class="row-label">{{ link.label }}</span>
          </span>

          <span class="row-trailing">
            <span class="row-meta">{{ link.meta }}</span>
            <ArrowUpRight class="external-arrow" />
          </span>
        </button>
      </div>

      <!-- 底部极简版权元信息行 -->
      <div class="about-colophon">
        <span class="colophon-meta">MomentNotes · {{ runtimeLabel }}</span>
        <span class="colophon-license">{{ APP_LICENSE }}</span>
      </div>
    </div>
  </SettingWrapper>
</template>

<style lang="scss" scoped>
.about-wrapper {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
  min-height: 316px;
}

.about-masthead {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 6px 2px 4px;
}

.about-logo {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  border: 1px solid var(--divider-color);
  box-shadow: var(--shadow-sm);
  flex-shrink: 0;
}

.masthead-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.brand-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.app-name {
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text-primary);
  line-height: 1.2;
}

.version-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

.brand-tagline {
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-secondary);
}

.about-links-group {
  display: flex;
  flex-direction: column;
  border-radius: $radius-lg;
  border: 1px solid var(--divider-color);
  overflow: hidden;
}

.about-link-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  height: 44px;
  padding: 0 14px;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--divider-color);
  color: var(--text-primary);
  cursor: pointer;
  transition: background-color $transition-fast;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: var(--item-hover-bg);

    .row-icon,
    .external-arrow {
      color: var(--accent-color);
      opacity: 1;
    }

    .external-arrow {
      transform: translate(1.5px, -1.5px);
    }
  }
}

.row-leading {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.row-icon {
  width: 15px;
  height: 15px;
  color: var(--text-muted);
  flex-shrink: 0;
  transition: color $transition-fast;
}

.row-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
}

.row-trailing {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.row-meta {
  font-size: 12px;
  color: var(--text-muted);
  @include text-ellipsis;
}

.external-arrow {
  width: 13px;
  height: 13px;
  color: var(--text-muted);
  opacity: 0.72;
  flex-shrink: 0;
  transition:
    transform $transition-fast,
    color $transition-fast,
    opacity $transition-fast;
}

.about-colophon {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  padding: 2px 2px 0;
  font-size: 11.5px;
  color: var(--text-muted);
}

@include respond-mobile {
  .about-wrapper {
    min-height: auto;
  }

  .row-meta {
    max-width: 140px;
  }
}
</style>
