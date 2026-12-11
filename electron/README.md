# Electron 桌面端主进程与 Preload 规范

本目录承载独立桌面应用形态下的主进程、沙箱预加载脚本及 IPC 通信常量，负责窗口生命周期、系统托盘、全局触发器、前台应用监听与原生文件读写。

## 目录职责
- `main/`：主进程入口（`index.ts` 单实例锁、数据目录隔离、托盘与菜单编排）、主窗口控制器（`mainWindow.ts` 显隐与失焦自动隐藏）、独立便签贴边吸附与原生拖动检测（`detachedWindowDocking.ts`、`detachedWindowManipulation.ts`）、IPC 处理与校验（`ipc.ts`）、系统托盘（`tray.ts`）、窗口打开与导航白名单（`windowOpenPolicy.ts`）、Windows 唤起夺焦激活器（`winWindowActivator.ts`）、双击粘贴到外部光标（`cursorPaste/`）及开发期调试增强（`devInspect.ts`）。
- `main/trigger/`：全局触发器调度（`TriggerService.ts`）、系统快捷键后端（`acceleratorBackend.ts`）、`uiohook-napi` 全局钩子后端（`hookBackend.ts`）、键位映射与防重入守卫。
- `main/foreground/`：跨平台（Windows / macOS）前台应用监听、运行中应用枚举、图标读取、切窗口捕获（`ForegroundAppService.ts`）与屏蔽应用联动控制（`TriggerExclusionController.ts`）。
- `preload/`：沙箱预加载脚本（`index.ts`），通过 `contextBridge` 仅向 `window.desktop` 暴露最小能力集。
- `shared/`：主进程与 preload 共用的 IPC 通道名常量（`channels.ts`）。

## 核心约束
1. **进程隔离与 IPC 契约**：所有窗口必须保持 `sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`。新增 IPC 能力时须先扩展 `src/infrastructure/desktop/DesktopApi.ts` 与 `electron/shared/channels.ts`，再分别在 `preload/index.ts` 与 `main/ipc.ts` 实现；主进程严禁信任渲染进程入参，窗口级操作必须校验发送方（`isFromMainWindow`）并用领域解析函数重新校验。
2. **复用领域规则与设置归属**：触发器校验、屏蔽应用匹配与独立便签边缘吸附等规则统一复用 `src/domain/desktop/*` 与 `src/domain/window/*`，严禁在 `electron/` 中另写一套业务规则；主进程不持久化用户设置，由渲染侧 `desktopStore` / `uiStore` 统一落盘并在初始化与变更时下发。
3. **窗口安全与失焦防护**：新窗口创建与页面跳转统一由 `windowOpenPolicy.ts` 管控（仅放行应用自身地址开独立便签窗，其余 `http(s)` 交由系统浏览器打开）；弹出系统文件/程序对话框等会导致短暂失焦的操作前，必须先调用 `mainWindow.suspendAutoHideUntilFocus()`。
4. **跨平台适配与资源释放**：托盘、窗口唤起、菜单及前台监听须兼顾 Windows 与 macOS 差异（优先通过可注入 `platform` 参数实现以便单测）；全局钩子、前台监听子进程、原生激活器等常驻资源须按需启停，并在 `will-quit` 中完整 `dispose()`，防止进程无法退出。
5. **单测同步与延伸文档**：核心服务与控制器须配套同目录 `*.test.ts` 单元测试；构建链路、打包配置等完整桌面端适配说明见 [`docs/electron.md`](../docs/electron.md)。
