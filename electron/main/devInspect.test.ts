import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  KeyboardEvent as ElectronKeyboardEvent,
  MenuItem,
  MenuItemConstructorOptions,
  WebContents
} from 'electron';

const {
  appListeners,
  mockFromWebContents,
  mockBuildFromTemplate,
  mockPopup,
  capturedTemplates
} = vi.hoisted(() => {
  type Listener = (...args: unknown[]) => void;

  const hoistedAppListeners = new Map<string, Set<Listener>>();
  const hoistedMockPopup = vi.fn();
  const hoistedCapturedTemplates: MenuItemConstructorOptions[][] = [];
  const hoistedMockBuildFromTemplate = vi.fn((template: MenuItemConstructorOptions[]) => {
    hoistedCapturedTemplates.push(template);
    return { popup: hoistedMockPopup };
  });
  const hoistedMockFromWebContents = vi.fn();

  return {
    appListeners: hoistedAppListeners,
    mockFromWebContents: hoistedMockFromWebContents,
    mockBuildFromTemplate: hoistedMockBuildFromTemplate,
    mockPopup: hoistedMockPopup,
    capturedTemplates: hoistedCapturedTemplates
  };
});

vi.mock('electron', () => ({
  app: {
    on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
      const set = appListeners.get(event) ?? new Set();
      set.add(listener);
      appListeners.set(event, set);
    })
  },
  BrowserWindow: {
    fromWebContents: mockFromWebContents
  },
  Menu: {
    buildFromTemplate: mockBuildFromTemplate
  }
}));

import { attachDevInspectToWebContents, installDevInspect } from './devInspect';

type Listener = (...args: unknown[]) => void;

const createMockWebContents = (type: string = 'window') => {
  const listeners = new Map<string, Set<Listener>>();
  let destroyed = false;
  let devToolsOpened = false;
  const devToolsWebContents = { focus: vi.fn() };

  const contents = {
    getType: vi.fn(() => type),
    isDestroyed: vi.fn(() => destroyed),
    inspectElement: vi.fn(),
    isDevToolsOpened: vi.fn(() => devToolsOpened),
    toggleDevTools: vi.fn(),
    get devToolsWebContents() {
      return devToolsOpened ? devToolsWebContents : null;
    },
    on: vi.fn((event: string, listener: Listener) => {
      const set = listeners.get(event) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(event, set);
      return contents;
    }),
    emit(event: string, ...args: unknown[]) {
      const set = listeners.get(event);
      if (!set) return;
      for (const listener of Array.from(set)) {
        listener(...args);
      }
    },
    setDestroyed(value: boolean) {
      destroyed = value;
    },
    setDevToolsOpened(value: boolean) {
      devToolsOpened = value;
    },
    _devToolsWebContents: devToolsWebContents
  };

  return contents;
};

describe('devInspect 开发调试能力', () => {
  beforeEach(() => {
    appListeners.clear();
    capturedTemplates.length = 0;
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('installDevInspect 仅对 window 类型 webContents 挂载，忽略 devtools 等其他类型', () => {
    installDevInspect();
    const listeners = appListeners.get('web-contents-created');
    expect(listeners?.size).toBe(1);

    const windowContents = createMockWebContents('window');
    const devtoolsContents = createMockWebContents('devtools');
    for (const listener of listeners ?? []) {
      listener({}, windowContents);
      listener({}, devtoolsContents);
    }

    expect(windowContents.on).toHaveBeenCalledWith('context-menu', expect.any(Function));
    expect(windowContents.on).toHaveBeenCalledWith('before-input-event', expect.any(Function));
    expect(devtoolsContents.on).not.toHaveBeenCalled();
  });

  it('普通区域右键弹出仅含「检查」菜单，点击后定位元素并聚焦已打开的 DevTools', () => {
    const ownerWindow = { id: 1 };
    mockFromWebContents.mockReturnValue(ownerWindow);

    const contents = createMockWebContents('window');
    contents.setDevToolsOpened(true);
    attachDevInspectToWebContents(contents as unknown as WebContents);

    contents.emit('context-menu', {}, { x: 120, y: 240, isEditable: false, selectionText: '   ' });

    expect(mockBuildFromTemplate).toHaveBeenCalledTimes(1);
    expect(mockPopup).toHaveBeenCalledWith({ window: ownerWindow });
    const template = capturedTemplates[0];
    expect(template.map(item => item.label)).toEqual(['检查']);

    template[0].click?.({} as MenuItem, undefined, {} as ElectronKeyboardEvent);
    expect(contents.inspectElement).toHaveBeenCalledWith(120, 240);
    expect(contents._devToolsWebContents.focus).toHaveBeenCalledTimes(1);
  });

  it('选中文本区域右键包含「复制」、分隔线与「检查」', () => {
    mockFromWebContents.mockReturnValue(null);
    const contents = createMockWebContents('window');
    attachDevInspectToWebContents(contents as unknown as WebContents);

    contents.emit('context-menu', {}, { x: 10, y: 20, isEditable: false, selectionText: 'hello' });

    const template = capturedTemplates[0];
    expect(template.map(item => item.label ?? item.type)).toEqual(['复制', 'separator', '检查']);
    expect(template[0].role).toBe('copy');
  });

  it('可编辑区域右键包含「剪切」「复制」「粘贴」、分隔线与「检查」', () => {
    mockFromWebContents.mockReturnValue(null);
    const contents = createMockWebContents('window');
    attachDevInspectToWebContents(contents as unknown as WebContents);

    contents.emit('context-menu', {}, { x: 10, y: 20, isEditable: true, selectionText: '' });

    const template = capturedTemplates[0];
    expect(template.map(item => item.label ?? item.type)).toEqual([
      '剪切',
      '复制',
      '粘贴',
      'separator',
      '检查'
    ]);
    expect(template[0].role).toBe('cut');
    expect(template[1].role).toBe('copy');
    expect(template[2].role).toBe('paste');
  });

  it('裸按 F12 的 keyDown 触发 toggleDevTools 并阻止默认事件，其余情况不触发', () => {
    const contents = createMockWebContents('window');
    attachDevInspectToWebContents(contents as unknown as WebContents);

    const preventDefaultPlain = vi.fn();
    contents.emit(
      'before-input-event',
      { preventDefault: preventDefaultPlain },
      { type: 'keyDown', key: 'F12', alt: false, control: false, meta: false, shift: false }
    );
    expect(preventDefaultPlain).toHaveBeenCalledTimes(1);
    expect(contents.toggleDevTools).toHaveBeenCalledTimes(1);

    // keyUp 不触发
    const preventDefaultKeyUp = vi.fn();
    contents.emit(
      'before-input-event',
      { preventDefault: preventDefaultKeyUp },
      { type: 'keyUp', key: 'F12', alt: false, control: false, meta: false, shift: false }
    );

    // 带修饰键不触发
    const preventDefaultMod = vi.fn();
    contents.emit(
      'before-input-event',
      { preventDefault: preventDefaultMod },
      { type: 'keyDown', key: 'F12', alt: false, control: true, meta: false, shift: false }
    );

    // 其他按键不触发
    const preventDefaultOther = vi.fn();
    contents.emit(
      'before-input-event',
      { preventDefault: preventDefaultOther },
      { type: 'keyDown', key: 'F11', alt: false, control: false, meta: false, shift: false }
    );

    expect(preventDefaultKeyUp).not.toHaveBeenCalled();
    expect(preventDefaultMod).not.toHaveBeenCalled();
    expect(preventDefaultOther).not.toHaveBeenCalled();
    expect(contents.toggleDevTools).toHaveBeenCalledTimes(1);

    const preventDefaultMac = vi.fn();
    contents.emit(
      'before-input-event',
      { preventDefault: preventDefaultMac },
      { type: 'keyDown', key: 'i', alt: true, control: false, meta: true, shift: false }
    );
    expect(preventDefaultMac).toHaveBeenCalledTimes(1);
    expect(contents.toggleDevTools).toHaveBeenCalledTimes(2);
  });
});
