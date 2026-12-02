import { describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { decodeSettingValue } from '../settings/SettingDefinition';
import {
  DOUBLE_CLICK_NOTE_ACTIONS,
  DOUBLE_CLICK_NOTE_ACTION_SETTING,
  CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING,
  executeDoubleClickNoteAction
} from './DoubleClickNoteActionRegistry';

describe('DoubleClickNoteActionRegistry', () => {
  it('应保证注册动作唯一且都能通过设置 Codec 校验', () => {
    const actionIds = DOUBLE_CLICK_NOTE_ACTIONS.map(action => action.id);

    expect(new Set(actionIds).size).toBe(actionIds.length);
    expect(actionIds).toContain(DOUBLE_CLICK_NOTE_ACTION_SETTING.defaultValue);

    actionIds.forEach(actionId => {
      expect(decodeSettingValue(DOUBLE_CLICK_NOTE_ACTION_SETTING, actionId)).toBe(actionId);
    });
    expect(decodeSettingValue(DOUBLE_CLICK_NOTE_ACTION_SETTING, 'invalid')).toBeUndefined();
  });

  it('应将动作交给对应策略执行', () => {
    const context = {
      copyAndPaste: vi.fn(),
      enterEdit: vi.fn(),
      openFullscreen: vi.fn(),
      deleteNote: vi.fn()
    };

    executeDoubleClickNoteAction('copyAndPaste', context);
    expect(context.copyAndPaste).toHaveBeenCalledOnce();

    executeDoubleClickNoteAction('edit', context);
    expect(context.enterEdit).toHaveBeenCalledOnce();

    executeDoubleClickNoteAction('fullscreen', context);
    expect(context.openFullscreen).toHaveBeenCalledOnce();

    executeDoubleClickNoteAction('delete', context);
    expect(context.deleteNote).toHaveBeenCalledOnce();

    vi.clearAllMocks();
    executeDoubleClickNoteAction('none', context);
    expect(context.copyAndPaste).not.toHaveBeenCalled();
    expect(context.enterEdit).not.toHaveBeenCalled();
    expect(context.openFullscreen).not.toHaveBeenCalled();
    expect(context.deleteNote).not.toHaveBeenCalled();
  });

  it('Ctrl+双击 设置应默认全屏查看并复用同一动作白名单', () => {
    expect(CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING.defaultValue).toBe('fullscreen');
    expect(CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING.key).toBe('ctrlDoubleClickNoteAction');
    expect(CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING.storageKey)
      .toBe('sticky_notes_ctrl_double_click_note_action');

    DOUBLE_CLICK_NOTE_ACTIONS.forEach(action => {
      expect(decodeSettingValue(CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING, action.id)).toBe(action.id);
    });
    expect(decodeSettingValue(CTRL_DOUBLE_CLICK_NOTE_ACTION_SETTING, 'invalid')).toBeUndefined();
  });

  it('「进入编辑」应注册为合法动作并由设置页派生为下拉选项', async () => {
    const editAction = DOUBLE_CLICK_NOTE_ACTIONS.find(action => action.id === 'edit');
    expect(editAction?.label).toBe('进入编辑');
    expect(decodeSettingValue(DOUBLE_CLICK_NOTE_ACTION_SETTING, 'edit')).toBe('edit');

    const settingsSource = await readFile(
      path.resolve('src/modules/SettingsModal/settingsConfig.ts'),
      'utf8'
    );
    expect(settingsSource).toContain('DOUBLE_CLICK_NOTE_ACTIONS.map');
  });
});
