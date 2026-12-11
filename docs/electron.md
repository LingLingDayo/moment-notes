# Electron 桌面应用适配规范

本文档定义了 **拾光便签 (moment-notes)** 在 Electron 独立桌面应用形态下的架构边界、进程通信、数据持久化及全局触发器规范，供开发与 AI Agent 在涉及桌面端功能时查阅遵循。

---

## 1. 目录与构建
- **源码位置**：`electron/main`（主进程：窗口、托盘、IPC、全局触发器、前台应用监听、独立便签贴边吸附）、`electron/preload`（沙箱 preload）、`electron/shared`（两者共用的常量）。
- **构建方式**：只有 `--mode electron` 时才启用 [vitePluginElectron.ts](../scripts/vitePluginElectron.ts)，其余模式的产物不受影响。打包配置在根目录的 [electron-builder.yml](../electron-builder.yml)。
- **领域代码共用**：触发器的类型、校验、匹配状态机及屏蔽应用规则位于 `src/domain/desktop`，独立便签路由与屏幕边缘吸附/收展状态机位于 `src/domain/window`，主进程与界面共用同一份领域代码，禁止在 `electron/` 里另写一套规则。

---

## 2. 进程边界
- **最小接口**：渲染进程开启 `sandbox` 与 `contextIsolation`，preload 只通过 `window.desktop` 暴露 [DesktopApi.ts](../src/infrastructure/desktop/DesktopApi.ts) 定义的接口；新增能力时先扩展这份类型，再分别实现 preload 与主进程的处理。
- **界面侧调用**：界面代码不直接访问 `window.desktop`，统一经 [desktopBridge.ts](../src/infrastructure/desktop/desktopBridge.ts) 调用。
- **不信任输入**：主进程收到渲染进程传来的设置后必须用领域层的解析函数重新校验，不能直接使用。

---

## 3. 设置与数据
- **设置归属**：主进程不保存设置。桌面专属设置（`globalTrigger`、`hideOnBlur`、`excludedApps`）及双端共享的独立便签贴边开关（`detachedEdgeDocking`）由渲染侧 `desktopStore` / `uiStore` 经 `settingRepository`（底层走 `storage` 适配器）持久化，并在初始化和变更时推给主进程。
- **数据位置**：便签数据沿用 `storage` 适配器的 `localStorage` 分支，保存在系统用户数据目录：Windows 为 `%APPDATA%/moment-notes`，macOS 为 `~/Library/Application Support/moment-notes`（开发版均为 `moment-notes-dev`）。
- **文件导出**：导出文本或备份时通过 `desktopBridge` 调用主进程的保存对话框与写盘，不使用 `<a>` 标签下载。

---

## 4. 全局触发器与窗口行为
- **两套后端**：纯键盘组合键且触发方式为"按下"时使用 Electron 的 `globalShortcut`（按键会被拦截）；涉及鼠标按键、长按或双击时使用 `uiohook-napi`（只监听不拦截，按键仍会传给当前程序）。全局钩子只在需要时启动。
- **前台应用监听与屏蔽名单**：通过 `ForegroundAppService` 与 `TriggerExclusionController` 在 Windows / macOS 上识别当前前台应用与运行中程序（macOS 依赖辅助功能权限校验），命中屏蔽应用名单时自动暂停全局唤起触发。
- **独立便签贴边吸附与收展**：通过 `detachedWindowDocking.ts` 与 `detachedWindowManipulation.ts` 复用 `src/domain/window` 规则，实现多屏自由边（左/右/上）吸附、移开自动收起、悬停展开、置顶联动以及最大化/最小化切换，并受 `detachedEdgeDocking` 设置开关控制。
- **失焦隐藏**：打开系统文件对话框等会让窗口短暂失焦的操作之前，必须先调用 `suspendAutoHideUntilFocus`，否则窗口会在对话框弹出时被自动收起。
- **唤起聚焦穿透**：通过全局触发器唤起主窗口时，若受 Windows 前台焦点锁定未同步聚焦，主进程会经由常驻原生激活器（`winWindowActivator.ts`）先尝试无侵入跨线程夺焦，必要时短暂静默全局钩子后兜底激活，并同步聚焦渲染视图。
- **双击粘贴到光标**：Electron 下双击「复制并粘贴」由 `cursorPaste/` 完成。主进程先把文本写入系统剪贴板，再切回双击前的外部前台窗口并发送 Ctrl/Command+V，成功后隐藏发起窗口。注入按键期间会短暂放开全局唤起热键，避免快捷键把自己的粘贴吃掉。macOS 需要辅助功能权限；模拟失败时退回为仅复制。
- **跨平台与开发期调试**：托盘、菜单与窗口激活逻辑兼顾 Windows 与 macOS；正式版配置精简菜单（macOS 保留标准编辑/隐藏菜单项），开发环境通过 `devInspect.ts` 支持右键检查元素与 `F12` 开关 DevTools。
