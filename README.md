# 📌 拾光便签 (MomentNotes)

![预览图](./docs/images/pic1.png)

> **高颜值便签，可配置双击动作，支持 uTools 插件与独立桌面应用。**
>
> 拾光便签是一款基于 **Vue 3 + TypeScript + Vite + Pinia + Sass** 构建的高颜值、生产力工具型便签应用，共用一套源码同时支持 **uTools 便签插件** 与 **Electron 独立桌面应用**（兼容 Windows 与 macOS）。融入现代 **Glassmorphism** 风格与 **Fluent Design** 微动效交互，支持可配置双击动作、悬浮独立便签、Markdown 图文与大纲、超级面板文本捕获、多级分类与数据备份同步，助你清爽、高效地记录日常灵感与备忘。

---

## 🌈 核心特色

- 💻 **双形态运行 & 桌面端能力**：共用源码支持 uTools 插件与 Electron 独立桌面应用（Windows / macOS）；桌面端提供系统托盘常驻、自定义键鼠（含鼠标侧键、长按、双击）全局唤起、失焦自动隐藏及前台应用屏蔽名单。
- 🚀 **双击与快捷交互**：非编辑状态下双击卡片可配置为“复制内容并粘贴到光标处”“进入编辑”“全屏查看便签”“删除便签”或“不执行任何操作”（默认复制粘贴）；按住 `Ctrl`（macOS 为 `⌘`）双击支持独立配置第二套动作（默认全屏查看）；浏览模式下支持划词自动复制文本。
- 🪟 **悬浮独立便签**：支持将任意便签打开为无边框独立窗口，支持置顶悬浮、三边屏幕边缘自动吸附与收展（可在设置中开关控制）、最大化全屏切换、最小化收起到任务栏，并与主窗口实时双向同步。
- 📝 **Markdown、本地图片与大纲目录**：支持纯文本与 Markdown 格式自由切换；Markdown 便签支持粘贴与拖拽上传本地图片（支持随备份导入导出及无用图片自动清理）；内置 Markdown 大纲目录（自动解析标题层级、侧边栏/浮层导航与点击定位跳转）；内置图片查看器支持多图列表切换、缩放、平移、旋转与下载保存。
- ✏️ **高效编辑与标签管理**：支持卡片内联编辑与全屏编辑（支持全屏铺满整个窗口的无边框沉浸模式），编辑模式下左下角可直接切换分类、颜色与格式；便签置顶在当前所属分组内生效并支持组内拖拽排序；标签支持拖拽调整顺序、回车添加、退格删除上一标签及点击直接复制。
- 📂 **多级分类、检索与多维视图**：支持无限层级子分类、折叠与拖拽排序，配备“最近使用”高频分类与“最近删除”回收站；支持空格分隔多关键词及“标题/内容/标签”精准与模糊检索；支持按日期、标题首字母、标签、使用次数与自定义拖拽多维排序，并支持各分类独立配置视图偏好（排序与列数）；便签列表采用动态行高虚拟网格与渲染缓存，大数据量下保持流畅滚动。
- 🎨 **个性配色与偏好定制**：内置包括纯净白与随机配色在内的多款卡片主题色，支持浅色/深色模式自适应；支持自定义右上角功能按钮、卡片展示列数、最小宽度与最大高度、删除免确认、启动默认分类等丰富偏好设置。
- 💡 **超级面板与快捷键**：在 uTools 中深度集成超级面板，支持划词一键捕获文本极速生成卡片；支持自定义应用内快捷键（新建便签、聚焦搜索、保存编辑、取消编辑）。
- 🔄 **备份与数据同步**：支持按分类树选择性导入导出 JSON 备份（完整包含图片附件与系统偏好设置）及结构校验；uTools 环境下使用 `dbStorage` 支持跨设备云同步，桌面端与浏览器端支持本地持久化存储与安全写盘。

---

## 🔌 运行形态与平台适配

项目通过 `src/infrastructure/platform/`（`RuntimePlatform` 枚举与能力矩阵、`hostBridge`）、`src/utils/storage.ts` 与 `src/infrastructure/desktop/desktopBridge.ts` 统一适配 `utools`、`electron`、`browser` 三种运行形态：

- **数据持久化**：uTools 环境下使用 `dbStorage`（开启 uTools 数据同步后可跨设备同步）；Electron 桌面端持久化在系统用户数据目录（Windows 为 `%APPDATA%/moment-notes`，macOS 为 `~/Library/Application Support/moment-notes`，开发版使用 `moment-notes-dev` 隔离）；浏览器端使用 `localStorage` 作为本地存储。
- **系统主题贴合**：在 uTools 环境下读取平台主题偏好并实时同步，桌面端与浏览器端支持跟随系统偏好或手动切换浅色/深色模式。
- **宿主桥接与本地写盘**：剪贴板复制、光标粘贴、外部链接打开、独立窗口管理以及 JSON 备份导入导出等能力，统一通过 `hostBridge`、`desktopBridge` 与各自平台预加载服务安全调用。

---

## 🧭 架构概览

项目采用“功能模块 + Pinia Store + 领域规则 + 基础设施适配 + 桌面端主进程”的分层架构，各层目录内均配有详细的模块说明文档：

- **界面模块**：`src/modules/` 按 `NoteGrid.vue`、`ActionBar/`、`CategorySidebar/`、`NoteCard/`、`SettingsModal/` 和 `DataModal/` 拆分功能界面（详见 [src/modules/README.md](src/modules/README.md)）。
- **共享组件**：`src/components/` 放置跨模块复用的弹窗、Toast、Popover 和图片预览等公共组件（详见 [src/components/README.md](src/components/README.md)）。
- **状态层**：`src/stores/` 包含 `noteStore`、`categoryStore`、`uiStore`、`desktopStore`、`shortcutStore` 及跨 Store 协调层 `stickyNotes`（详见 [src/stores/README.md](src/stores/README.md)）。
- **领域层**：`src/domain/` 收口设置注册表、过滤排序管道、搜索索引、分类规则、Markdown 大纲、图片资产协议、桌面触发器与屏蔽规则、运行平台能力矩阵、独立便签贴边吸附状态机、双击动作注册表、命令与事件总线（详见 [src/domain/README.md](src/domain/README.md)）。
- **基础设施层**：`src/infrastructure/` 按 `platform/`、`storage/`（含 `AssetRepository`）、`assets/`、`desktop/`、`windows/` 分层隔离宿主与存储差异（详见 [src/infrastructure/README.md](src/infrastructure/README.md)）。
- **桌面端主进程**：`electron/` 包含主进程（`main/`）、沙箱预加载脚本（`preload/`）与共享 IPC 常量（`shared/`）（详见 [electron/README.md](electron/README.md) 与 [docs/electron.md](docs/electron.md)）。
- **设置扩展**：设置界面元数据位于 `src/modules/SettingsModal/settingsConfig.ts`；默认值、合法值、Codec、适用平台及持久化由 `SettingDefinition`、`SettingRepository` 与 `AppSettingRegistry` 驱动。

新增双击动作时，应优先修改 `src/domain/noteInteractions/DoubleClickNoteActionRegistry.ts` 并补充测试，避免在组件、启动加载和备份恢复流程中重复维护动作值。普通双击与 `Ctrl`（`⌘`）+ 双击共用同一动作注册表，仅默认值、存储 Key 与修饰键决策规则各自独立。

---

## 🛠️ 本地开发与调试

> 更多构建、调试与校验指令请参阅 [常用命令速查手册](docs/commands.md)。

### 1. 安装依赖
```bash
npm install
```

### 2. uTools / Web 开发调试
```bash
npm run dev
```
或运行 `npm run dev:utools`。启动后本地开发服务器地址为 `http://127.0.0.1:4021`（浏览器预览可访问 `http://localhost:4021/`），同时会原样同步 `utools/preload/` 下的 CommonJS 源码和本地依赖 并生成开发版 `dist/plugin.json`：
1. 呼出 `uTools`，搜索并进入 **开发者工具**。
2. 点击 **新建项目**，选择项目构建输出的 `dist/plugin.json`。
3. 保持本地 `npm run dev` 运行，在开发者工具中点击 **运行** 即可进行热更新调试。

### 3. Electron 独立桌面应用开发调试
```bash
npm run dev:electron
```
启动 Vite 开发服务器的同时，自动使用 `esbuild` 编译 `electron/main` 与 `electron/preload` 并拉起独立桌面窗口。开发环境支持右键检查元素与 `F12` 开关 DevTools，数据目录与正式版相互隔离。

### 4. 代码规范、测试与 Git 提交规范
为了确保代码质量与风格一致，本项目集成了 Husky、ESLint 和 commitlint。提交前请运行以下命令确保零错误通过：
```bash
npm run lint:nocache
npm run typecheck
npm test
```
`npm run lint` / `npm run lint:nocache` 会检查并自动修复 `src` 与 `electron` 下的 ESLint 问题；类型检查使用 `vue-tsc`；测试使用 Vitest。

**Git 提交信息**须遵循 [Conventional Commits](https://www.conventionalcommits.org/) 规范，格式为 `<type>(<scope>): <subject>`，例如：
- `feat(note): 新增便签多色主题选择`
- `fix(card): 修复置顶便签重排时的动画卡顿问题`

---

## 📦 打包与发布

- **uTools 插件打包**：
  ```bash
  npm run build
  ```
  或 `npm run build:utools`，执行类型检查与 Vite 构建，并将 `utools/plugin.json`、`utools/logo.png` 与未经编译或压缩的 `utools/preload/` 源码及本地依赖 输出至 `dist/`。在 `uTools 开发者工具` 中选择 `dist/` 目录打包生成 `.upx` 插件包即可。
- **Web 生产构建与部署**：
  ```bash
  npm run build:web
  ```
  生成纯净的 Web 生产产物至 `dist/`（不含 uTools 插件配置与 preload），可使用 `npm run deploy` 推送至 `gh-pages` 分支。
- **Electron 桌面应用构建与打包**：
  - `npm run build:electron`：构建渲染界面、主进程与 preload 代码产物至 `dist-electron/`。
  - `npm run pack:electron`：生成未压缩的免安装目录 `release/win-unpacked/`。
  - `npm run dist:electron`：生成 Windows 安装包（`setup.exe`）与便携版（`portable.exe`），打包配置见 [electron-builder.yml](electron-builder.yml)，注意事项见 [docs/commands.md](docs/commands.md) 与 [docs/electron.md](docs/electron.md)。

---

## 📂 项目结构

```text
moment-notes/
├── .github/             # GitHub 工作流配置
├── .utools/             # uTools 开发者配置
├── docs/                # 项目文档、命令手册、桌面端规范及预览图
├── electron/            # Electron 桌面端主进程、preload 与共享 IPC 常量
├── public/              # 公共静态资源
├── scripts/             # Vite 插件、Vitest 启动与部署构建脚本
├── utools/              # uTools 插件配置 (plugin.json)、图标与 preload 服务
├── src/
│   ├── components/      # 跨模块复用的公共 UI 组件
│   ├── domain/          # 领域规则：设置注册表、管道、大纲、平台、窗口状态机等
│   ├── infrastructure/  # 基础设施：平台桥接、存储仓储、图片处理与窗口通信
│   ├── modules/         # 按功能拆分的业务界面模块
│   ├── stores/          # Pinia Store 与跨 Store 协调 facade
│   ├── styles/          # 全局样式、SCSS 变量与 Mixins
│   ├── types/           # TypeScript 类型定义
│   ├── utils/           # 通用工具与组合式函数 (storage、虚拟网格、图片上传等)
│   ├── views/           # 页面级视图 (Dashboard)
│   ├── App.vue          # 应用入口与生命周期接入
│   └── main.ts          # Vue、Pinia 与全局 Tooltip 初始化
├── electron-builder.yml # Electron 打包配置
├── vite.config.ts       # Vite 与 Vitest 配置
└── tsconfig.json        # TypeScript 配置
```

---

## 🤝 参与贡献

如果你发现了 Bug 或者有更好的功能建议，欢迎提交 **Issue** 或发起 **Pull Request**！
在提 PR 前，请确保：
1. 代码已通过 `npm run lint:nocache`、`npm run typecheck` 和 `npm test`。
2. 遵循项目架构分层与单文件行数规范（单个源文件不超过 600 行），复杂交互合理拆分出子组件或 Composable 函数。

---

## 📄 开源协议

本项目采用 **MIT License** 开源协议。详情请参阅 [LICENSE](LICENSE) 文件。
