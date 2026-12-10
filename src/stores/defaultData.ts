import { Category, Note } from '@type';

export const getDefaultCategories = (): Category[] => [
  { id: '1', name: '常用模版', createdAt: Date.now() },
  { id: '2', name: '工作备忘', createdAt: Date.now() - 1000 },
  { id: '3', name: '灵感想法', createdAt: Date.now() - 2000 }
];

export const getDefaultNotes = (): Note[] => [
  {
    id: 'n1',
    categoryId: 'uncategorized',
    title: '✨ 欢迎使用拾光便签',
    content:
      `嗨喽！这是一个同时支持 uTools 插件与独立桌面应用的质感便签工具。在这里你可以分类整理日常备忘、常用快捷回复与奇思妙想！
随时记录每一个灵感瞬间，用丰富的配色与流畅交互让记事变得轻松又优雅～赶快试试双击卡片（默认复制并粘贴到光标处），或按住 Ctrl 双击全屏查看吧！`,
    color: 'yellow',
    isPinned: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    tags: ['欢迎', '指南']
  },
  {
    id: 'n2',
    categoryId: '1',
    title: '🌈 核心特色功能',
    content:
      `1. 双形态与全局唤起：支持 uTools 插件（超级面板一键捕获文本）与独立桌面应用（系统托盘、自定义键鼠全局唤起及应用屏蔽名单）。
2. 双击动作与划词复制：双击默认复制并粘贴到光标处，Ctrl + 双击默认全屏查看（可在设置页定制）；浏览时划词即可自动复制。
3. 悬浮独立便签：支持分离为置顶悬浮窗，靠近屏幕边缘自动吸附收展，并与主窗口实时双向同步。
4. 多级分类与智能检索：支持无限子分类、分类独立视图偏好、多关键词检索与组内置顶拖拽排序。`,
    color: 'blue',
    isPinned: false,
    createdAt: Date.now() - 1000,
    updatedAt: Date.now() - 1000,
    tags: ['特色', '效率']
  },
  {
    id: 'n3',
    categoryId: '1',
    title: '🎯 快捷操作指南',
    content:
      `支持丰富的个性化与高效管理操作：
1. 点击便签左上角按钮可分离为独立窗口、全屏查看编辑（支持无边框铺满模式）或分组内置顶。
2. 编辑模式下左下角可直接切换分类、卡片配色（含纯净白与随机配色）及纯文本 / Markdown 格式，标签支持拖拽调序。
3. 顶部操作栏支持切换浅色/深色主题、调整列数与排序，「自定义排序」下支持拖拽重排卡片。
4. 支持按分类树选择性导入导出 JSON 备份（完整包含图片附件与系统偏好设置）。`,
    color: 'green',
    isPinned: false,
    createdAt: Date.now() - 2000,
    updatedAt: Date.now() - 2000,
    tags: ['操作', '快速开始']
  },
  {
    id: 'n4',
    categoryId: '2',
    title: '⌨️ 快捷键指南',
    content:
      `以下应用内快捷键均可在设置页自由修改（macOS 下 Ctrl 对应 ⌘）：
1. 保存编辑：编辑内容或标签时，按【Ctrl + Enter】直接保存并退出。
2. 取消编辑：编辑标题、内容或标签时，按【Esc】取消修改并退出。
3. 快速搜索：按【Ctrl + F】自动聚焦顶部搜索框，输入关键字即时过滤。
4. 极速新建：按【Ctrl + Alt + N】在当前分类下快速创建空白便签。
5. 更多快捷操作：编辑标签时按【Enter】添加、【Backspace】删除上一标签；按住【Ctrl + 双击】卡片可执行第二套快捷动作；桌面端还可在设置页自定义全局唤起键鼠组合。`,
    color: 'purple',
    isPinned: false,
    createdAt: Date.now() - 3000,
    updatedAt: Date.now() - 3000,
    tags: ['快捷键', '效率']
  },
  {
    id: 'n5',
    categoryId: '3',
    title: '📝 Markdown 与图文演示',
    type: 'markdown',
    content:
      `拾光便签支持原生的 **Markdown** 渲染、大纲目录与本地图片上传！

### 常用功能示例：
- **列表与任务**：支持 \`- [x]\` 任务复选框
- **大纲目录导航**：解析标题层级，支持侧边栏/浮层目录点击跳转
- **引用块**：
  > 支持浅色/深色主题自适应引用样式。
- **本地图片与大图预览**：支持直接**粘贴或拖拽**上传本地图片（可随备份导出）；点击图片即可唤起查看器（支持缩放、旋转、多图切换与下载）！

![拾光便签](https://fastly.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/1f38f.png)`,
    color: 'pink',
    isPinned: false,
    createdAt: Date.now() - 4000,
    updatedAt: Date.now() - 4000,
    tags: ['示例', 'Markdown']
  }
];
