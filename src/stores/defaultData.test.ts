import { describe, expect, it } from 'vitest';
import { getDefaultNotes } from './defaultData';

describe('defaultData platform adaptation', () => {
  it('uTools 平台下 n1 应介绍为基于 uTools 平台开发的便签插件', () => {
    const notes = getDefaultNotes('utools');
    const welcome = notes.find(note => note.id === 'n1');
    expect(welcome).toBeDefined();
    expect(welcome?.content).toContain('基于 uTools 平台开发的便签插件');
  });

  it('Electron 与浏览器平台下 n1 应介绍为便签工具，且不包含 uTools 或桌面应用字样', () => {
    for (const platform of ['electron', 'browser'] as const) {
      const notes = getDefaultNotes(platform);
      const welcome = notes.find(note => note.id === 'n1');
      expect(welcome).toBeDefined();
      expect(welcome?.content).toContain('便签工具');
      expect(welcome?.content).not.toContain('uTools');
      expect(welcome?.content).not.toContain('桌面应用');
    }
  });
});
