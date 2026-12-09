# 版本发布指南

本文档说明 **拾光便签 (moment-notes)** 的版本发布前校验、Git Tag 触发方式、GitHub Actions 草稿发版流水线，以及 uTools 插件包的打包说明。常用命令总览请参阅 [commands.md](commands.md)。

---

## 发版前校验

```bash
# 1. 类型检查（前端 + 主进程 + 构建脚本）
npm run typecheck
npx tsc -p tsconfig.node.json --noEmit

# 2. 代码规范校验（不自动修改）
npx eslint src electron --no-cache

# 3. 运行全部单元测试
npm test
```

---

## 版本发布流程

推送形如 `v*` 的 Git Tag（或在 GitHub Actions 页面通过 `workflow_dispatch` 手动触发并指定 `tag_name`），即可触发 [`.github/workflows/release.yml`](../.github/workflows/release.yml) 自动构建并生成 **草稿（Draft）** GitHub Release。

### 1. 更新 `CHANGELOG.md`

发版前请在 [`CHANGELOG.md`](../CHANGELOG.md) 顶部添加对应版本条目（推荐遵循 `## [x.y.z] - YYYY-MM-DD` 格式）：

```markdown
## [1.7.0] - 2026-12-07

✨ Features
feat: 新增功能描述

🔧 Fixes
fix: 修复问题描述
```

### 2. 打 Tag 并触发工作流

#### 方式一：使用发布辅助脚本（推荐）

```bash
# 1. 发版前演练检查（校验 CHANGELOG、Git 状态与版本号，不产生实际改动）
node scripts/release-tag.js v1.7.0 --dry-run

# 2. 为当前 package.json 版本创建本地 Tag
npm run release:tag

# 3. 升级版本号（自动同步 package.json / package-lock.json 并提交），打 Tag 后推送触发 CI
node scripts/release-tag.js v1.7.0 --push
```

> [!NOTE]
> `release-tag.js` 支持 `--dry-run`（演练）、`--push`（自动推送当前分支与 Tag 至 `origin`）和 `--force`（跳过工作区脏状态或 CHANGELOG 缺失检查）。在 Windows PowerShell 中若通过 `npm run release:tag` 传入 `--dry-run` / `--push` 等参数，请使用 `npm run release:tag --% v1.7.0 --dry-run` 或直接执行 `node scripts/release-tag.js`，避免 PowerShell 吞掉 `--` 导致标志未透传给脚本。

#### 方式二：手动 Git 打 Tag

确保 `package.json` 中的 `version` 与目标 Tag（去掉前导 `v`）完全一致，否则 CI 的版本一致性校验会阻断执行：

```bash
git commit -am "chore(release): 升级版本号至 v1.7.0"
git tag -a v1.7.0 -m "Release v1.7.0"
git push origin main
git push origin v1.7.0
```

---

## GitHub Actions 草稿发版工作流

[`.github/workflows/release.yml`](../.github/workflows/release.yml) 在 `windows-latest` 上按序执行：

1. **版本一致性校验**：校验 `v*` 语义化 Tag 与 `package.json` 的 `version` 完全一致，并识别 `-alpha` / `-beta` / `-rc` 预发布标记。
2. **环境与缓存**：配置 Node.js 24，缓存 Electron 与 `electron-builder` 二进制下载目录，执行 `npm ci`。
3. **质量门禁**：依次运行 `npm run typecheck`、`npx tsc -p tsconfig.node.json --noEmit`、`npx eslint src electron --no-cache` 与 `npm test`。
4. **提取发布日志**：执行 `node scripts/extract-changelog.js CHANGELOG.md RELEASE_NOTES.md <tag>` 生成当次 Release 说明。
5. **构建桌面端产物**：设置 `CSC_IDENTITY_AUTO_DISCOVERY=false` 执行 `npm run build:electron` 与 `npx electron-builder --win --publish never`，生成：
   - `moment-notes-<version>-setup.exe`（NSIS 安装包）
   - `moment-notes-<version>-portable.exe`（便携版）
6. **构建 uTools 插件产物**：执行 `npm run build:utools` 输出至 `dist/`，校验关键文件齐全后打包为 `moment-notes-utools-<version>.zip`。
7. **生成校验清单**：计算全部产物哈希并输出 UTF-8 无 BOM 的 `checksums-sha256.txt`。
8. **创建草稿 Release**：通过 `softprops/action-gh-release@v2` 以 `draft: true` 创建草稿 Release 并上传全部产物。

> [!IMPORTANT]
> 工作流结束后不会直接公开对外发布，请在 GitHub 仓库的 **Releases** 页面核对草稿内容与附件无误后，手动点击 **Publish release** 正式发布。

---

## uTools 插件包 (`.upxs`) 说明

- **默认随草稿发版附带 ZIP 产物（推荐）**：uTools v5+ 官方插件安装包格式 `.upxs` 为加密且绑定开发者身份的格式，uTools 官方未提供无头 CI 命令行打包工具。因此默认流水线将 `npm run build:utools` 的纯净产物打包为 `moment-notes-utools-<version>.zip`（零外部密钥、100% 稳定），下载解压后可直接在 uTools 开发者工具中载入或一键导出 `.upxs` 提交审核。
- **可选社区自动化方案评估**：社区存在第三方工具 `farfarfun-action/utools-devtools` 可在 CI 中直接封装 `.upxs`，但需从官方导出包中提取并在 GitHub Secrets 中托管开发者隐私凭据（`UTOOLS_MID`、`UTOOLS_UID`、`UTOOLS_CELLPHONE`）以及配置 `pluginId`；且该工具属于非官方社区技术预览实现，存在随 uTools 客户端升级失效或凭据管理风险，暂未默认接入。
