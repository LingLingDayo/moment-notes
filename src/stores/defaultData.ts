import { Category, Note } from '@type';
import { assertUnreachablePlatform, RuntimePlatform } from '../domain/platform/RuntimePlatform';
import { getRuntimePlatform } from '../infrastructure/platform/platform';

function getWelcomeLead(platform: RuntimePlatform): string {
  switch (platform) {
    case 'utools':
      return '嗨喽！这是一个基于 uTools 平台开发的便签插件。在这里你可以分类整理你的日常工作备忘、常用快捷回复和奇思妙想！！';
    case 'electron':
    case 'browser':
      return '嗨喽！这是一个高颜值、高效率的便签工具。在这里你可以分类整理你的日常工作备忘、常用快捷回复与奇思妙想！';
    default:
      return assertUnreachablePlatform(platform);
  }
}

export const getDefaultCategories = (): Category[] => [
  { id: '1', name: '常用模版', createdAt: Date.now() },
  { id: '2', name: '工作备忘', createdAt: Date.now() - 1000 },
  { id: '3', name: '灵感想法', createdAt: Date.now() - 2000 }
];

export const getDefaultNotes = (platform: RuntimePlatform = getRuntimePlatform()): Note[] => [
  {
    id: 'n1',
    categoryId: 'uncategorized',
    title: '✨ 欢迎使用拾光便签',
    content:
      `${getWelcomeLead(platform)}
随时记录每一个灵感瞬间，用丰富的配色与流畅交互让随时记事变得轻松又优雅～赶快试试双击卡片快速复制粘贴，或按住 Ctrl 双击全屏查看吧！`,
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
      `1. 双击动作与划词复制：双击卡片即可自动复制并粘贴到当前输入位置，按住 Ctrl 双击全屏查看；浏览时选中文字也能自动复制。
2. 悬浮独立便签：可以将任意便签变成置顶悬浮小窗，拖到屏幕边缘会自动吸附收起，鼠标移上去再展开。
3. 多级分类与快速搜索：支持多层子分类、每个分类单独设置排列方式，还能用多个关键词快速搜出想要的便签。
4. 随时随地记录：支持设置键盘或鼠标一键呼出便签，也能屏蔽指定软件避免误触；在 uTools 里还支持超级面板划词保存。`,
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
1. 点击便签左上角按钮，可以将它打开为独立悬浮窗、全屏查看编辑，或固定在分组最前面。
2. 编辑时左下角可以直接切换分类、卡片颜色和 Markdown 格式，标签也支持拖动调整顺序。
3. 顶部工具栏可以切换浅色或深色外观、调整每行展示数量与排序，自定义排序下支持直接拖动卡片。
4. 支持按分类勾选导出和导入备份文件，图片和偏好设置也会一并保存。`,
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
      `以下快捷键都可以在设置里自由修改，Mac 上请把 Ctrl 换成 ⌘：
1. 保存编辑：编辑时按【Ctrl + Enter】直接保存并退出。
2. 取消编辑：编辑时按【Esc】放弃修改并退出。
3. 快速搜索：按【Ctrl + F】直接跳到搜索框，输入关键词就能筛选。
4. 极速新建：按【Ctrl + Alt + N】在当前分类下快速新建一张便签。
5. 其他常用操作：编辑标签时按【Enter】即可添加；按住【Ctrl + 双击】卡片默认全屏查看便签。`,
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
      `拾光便签支持 **Markdown** 图文排版、目录导航与本地图片粘贴！

### 常用功能示例：
- **列表与待办**：支持 \`- [x]\` 待办勾选框
- **目录导航**：自动识别多级标题生成目录，点一下就能跳到对应位置
- **引用块**：
  > 自适应浅色和深色主题，重点内容一目了然。
- **图片粘贴与大图查看**：支持直接**粘贴或拖入**本地图片，点击图片就能全屏放大、旋转、切换多图和保存！

![拾光便签](https://fastly.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/1f38f.png)`,
    color: 'pink',
    isPinned: false,
    createdAt: Date.now() - 4000,
    updatedAt: Date.now() - 4000,
    tags: ['示例', 'Markdown']
  }
];
