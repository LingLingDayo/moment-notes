import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveFooterToolbarState } from './noteCardFooterToolbar';

describe('NoteCardFooter 架构拆分与质量规范单测', () => {
  it('NoteCardFooter.vue 行数必须严格在 600 行以内，远离红线', async () => {
    const filePath = path.resolve('src/modules/NoteCard/NoteCardFooter.vue');
    const source = await readFile(filePath, 'utf8');
    const lineCount = source.split('\n').length;

    expect(lineCount).toBeLessThan(600);
    expect(lineCount).toBeLessThan(450); // 重构拆分后约 380 行
  });

  it('已拆分出的 3 个子组件均独立存在且体量精简', async () => {
    const popovers = [
      'NoteColorPickerPopover.vue',
      'NoteCategoryPickerPopover.vue',
      'NoteFormatPickerPopover.vue'
    ];

    for (const name of popovers) {
      const p = path.resolve('src/modules/NoteCard', name);
      const content = await readFile(p, 'utf8');
      const lines = content.split('\n').length;
      expect(lines).toBeLessThan(200);
      expect(lines).toBeGreaterThan(20);
    }
  });

  it('必须统一遵守 AGENTS.md 规范：禁止使用原生 title 属性，统一使用 data-tooltip', async () => {
    const files = [
      'src/modules/NoteCard/NoteCardFooter.vue',
      'src/modules/NoteCard/NoteColorPickerPopover.vue',
      'src/modules/NoteCard/NoteCategoryPickerPopover.vue',
      'src/modules/NoteCard/NoteFormatPickerPopover.vue',
      'src/modules/NoteCard/NoteOutlinePopover.vue',
      'src/modules/NoteCard/MarkdownOutlinePanel.vue',
      'src/modules/NoteCard/MarkdownOutlineList.vue'
    ];

    for (const file of files) {
      const source = await readFile(path.resolve(file), 'utf8');
      // 检查原生 HTML 标签中是否误用原生 title 属性
      const hasNativeTitle = /<(?:button|div|span|a|p|img|i|input)\s+[^>]*\btitle="[^"]*"/i.test(source);
      expect(hasNativeTitle).toBe(false);
      expect(source).toContain('data-tooltip=');
    }
  });

  it('resolveFooterToolbarState 在默认态与编辑态正确计算工具栏显隐与浮层对齐方向', () => {
    expect(
      resolveFooterToolbarState({
        isEditing: false,
        isDeleted: false,
        currentCategoryId: 'all'
      })
    ).toEqual({
      popoverAlign: 'right',
      showCategoryBadge: true,
      showColorPicker: true,
      showCategoryPicker: true,
      showFormatPicker: true,
      showOutline: false,
      showCopy: true,
      showDelete: true
    });

    expect(
      resolveFooterToolbarState({
        isEditing: false,
        isDeleted: false,
        currentCategoryId: 'all',
        hasOutline: true
      }).showOutline
    ).toBe(true);

    expect(
      resolveFooterToolbarState({
        isEditing: false,
        isDeleted: false,
        currentCategoryId: 'recent'
      }).showCategoryBadge
    ).toBe(true);

    expect(
      resolveFooterToolbarState({
        isEditing: false,
        isDeleted: false,
        currentCategoryId: 'work'
      })
    ).toEqual({
      popoverAlign: 'right',
      showCategoryBadge: false,
      showColorPicker: true,
      showCategoryPicker: true,
      showFormatPicker: true,
      showOutline: false,
      showCopy: true,
      showDelete: true
    });

    for (const categoryId of ['all', 'recent', 'work']) {
      expect(
        resolveFooterToolbarState({
          isEditing: true,
          isDeleted: false,
          currentCategoryId: categoryId,
          hasOutline: true
        })
      ).toEqual({
        popoverAlign: 'left',
        showCategoryBadge: false,
        showColorPicker: true,
        showCategoryPicker: true,
        showFormatPicker: true,
        showOutline: true,
        showCopy: false,
        showDelete: false
      });
    }

    expect(
      resolveFooterToolbarState({
        isEditing: false,
        isDeleted: true,
        currentCategoryId: 'trash',
        hasOutline: true
      })
    ).toEqual({
      popoverAlign: 'right',
      showCategoryBadge: false,
      showColorPicker: false,
      showCategoryPicker: false,
      showFormatPicker: false,
      showOutline: false,
      showCopy: true,
      showDelete: true
    });
  });

  it('NoteCardFooter、Popover 子组件与 NoteCard 正确接入编辑态左下角工具栏接线', async () => {
    const footerSource = await readFile(path.resolve('src/modules/NoteCard/NoteCardFooter.vue'), 'utf8');
    expect(footerSource).toContain('resolveFooterToolbarState');
    expect(footerSource).toContain(':align="toolbarState.popoverAlign"');

    const actionsIndex = footerSource.indexOf('class="card-actions"');
    const editActionsIndex = footerSource.indexOf('class="edit-actions"');
    expect(actionsIndex).toBeGreaterThan(-1);
    expect(editActionsIndex).toBeGreaterThan(actionsIndex);

    const popovers = [
      'NoteColorPickerPopover.vue',
      'NoteCategoryPickerPopover.vue',
      'NoteFormatPickerPopover.vue'
    ];
    for (const name of popovers) {
      const source = await readFile(path.resolve('src/modules/NoteCard', name), 'utf8');
      expect(source).toContain("align?: 'left' | 'right'");
      expect(source).toContain(':align="align"');
    }

    const noteCardSource = await readFile(path.resolve('src/modules/NoteCard/NoteCard.vue'), 'utf8');
    expect(noteCardSource).toContain('closePopoversIfOpen()');
  });
});
