import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  checkAndAutoBackupPreUpdate,
  exportSelectedBackup,
  exportSingleNoteAsTxt,
  importSelectedBackup
} from './stickyNotesHelpers';
import { Category, Note, AppSettings, BackupData } from '@type';
import { imageAssetService } from '../domain/assets/ImageAssetService';

describe('stickyNotesHelpers Data Export & Import', () => {
  const mockCategories: Category[] = [
    { id: 'cat-1', name: '工作', createdAt: 1000 },
    { id: 'cat-2', name: '生活', createdAt: 2000 }
  ];

  const mockNotes: Note[] = [
    {
      id: 'note-1',
      categoryId: 'cat-1',
      title: '工作事项1',
      content: '完成报告',
      color: '#ffffff',
      isPinned: false,
      createdAt: 1000,
      updatedAt: 1000
    },
    {
      id: 'note-2',
      categoryId: 'cat-2',
      title: '买菜',
      content: '买水果',
      color: '#ffffff',
      isPinned: false,
      createdAt: 2000,
      updatedAt: 2000
    },
    {
      id: 'note-3',
      categoryId: 'all',
      title: '未分类灵感',
      content: '无分类笔记',
      color: '#ffffff',
      isPinned: false,
      createdAt: 3000,
      updatedAt: 3000
    }
  ];

  const mockSettings: AppSettings = {
    theme: 'dark',
    gridColumns: 3
  };

  it('uTools 文本和备份导出由 preload 选择路径，失败时不提示下载成功', async () => {
    const saveTextWithDialog = vi.fn().mockReturnValueOnce('canceled').mockReturnValueOnce('failed');
    vi.stubGlobal('window', { utools: {}, services: { saveTextWithDialog } });
    const showToast = vi.fn();
    try {
      exportSingleNoteAsTxt(mockNotes[0], showToast);
      expect(saveTextWithDialog).toHaveBeenCalledWith({
        filename: '工作事项1.txt', content: expect.stringContaining('完成报告')
      });
      expect(showToast).toHaveBeenLastCalledWith('已取消导出', 'info');
      await exportSelectedBackup(mockCategories, mockNotes, mockSettings, {
        categoryIds: ['cat-1'], includeSettings: true, includeTrash: false
      }, showToast);
      expect(saveTextWithDialog).toHaveBeenLastCalledWith({
        filename: expect.stringMatching(/\.json$/), content: expect.stringContaining('工作事项1')
      });
      expect(showToast).toHaveBeenLastCalledWith(expect.stringContaining('导出失败'), 'error');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('exportSelectedBackup 应仅筛选选中的分类与便签', async () => {
    const showToast = vi.fn();
    await exportSelectedBackup(
      mockCategories,
      mockNotes,
      mockSettings,
      {
        categoryIds: ['cat-1'],
        includeSettings: true,
        includeTrash: false
      },
      showToast
    );

    expect(showToast).toHaveBeenCalled();
  });

  it('导出包含设置时会携带自定义背景图片资产', async () => {
    const exportAssets = vi.spyOn(imageAssetService, 'exportAssetsForNotes').mockResolvedValue({
      wallpaper: { mime: 'image/webp', data: 'aGVsbG8=' }
    });
    let backupJson = '';
    const saveTextWithDialog = vi.fn((options: { content: string }) => {
      backupJson = options.content;
      return 'success';
    });
    vi.stubGlobal('window', { utools: {}, services: { saveTextWithDialog } });

    try {
      await exportSelectedBackup(
        mockCategories,
        mockNotes,
        { ...mockSettings, backgroundMode: 'custom', backgroundImageId: 'wallpaper' },
        { categoryIds: ['cat-1'], includeSettings: true, includeTrash: false },
        vi.fn()
      );

      const backup = JSON.parse(backupJson) as BackupData;
      expect(exportAssets).toHaveBeenCalledWith([mockNotes[0]], ['wallpaper']);
      expect(backup.settings?.backgroundImageId).toBe('wallpaper');
      expect(backup.assets?.wallpaper).toEqual({ mime: 'image/webp', data: 'aGVsbG8=' });
    } finally {
      exportAssets.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('importSelectedBackup 增量合并模式 (merge)', async () => {
    const categoriesRef = { value: [...mockCategories] };
    const notesRef = { value: [mockNotes[0]] };
    const categoryOrderRef = { value: ['all', 'cat-1', 'cat-2'] };
    const showToast = vi.fn();

    const backup: BackupData = {
      version: '1.0.0',
      timestamp: Date.now(),
      categories: [{ id: 'cat-3', name: '学习', createdAt: 3000 }],
      notes: [
        {
          id: 'note-4',
          categoryId: 'cat-3',
          title: '读书',
          content: '看书',
          color: '#ffffff',
          isPinned: false,
          createdAt: 4000,
          updatedAt: 4000
        }
      ]
    };

    const success = await importSelectedBackup(
      backup,
      {
        mode: 'merge',
        categoryIds: ['cat-3'],
        importUncategorized: false,
        importSettings: false
      },
      categoriesRef,
      notesRef,
      categoryOrderRef,
      vi.fn(),
      vi.fn(),
      vi.fn(),
      showToast
    );

    expect(success).toBe(true);
    expect(categoriesRef.value.length).toBe(3); // cat-1, cat-2, cat-3
    expect(notesRef.value.length).toBe(2); // note-1, note-4
  });

  it('importSelectedBackup 覆盖已有模式并同时导入所选便签与背景图片 assets', async () => {
    const categoriesRef = { value: [...mockCategories] };
    const notesRef = { value: [...mockNotes] };
    const categoryOrderRef = { value: ['all', 'cat-1', 'cat-2'] };
    const showToast = vi.fn();

    const backup: BackupData = {
      version: '1.0.0',
      timestamp: Date.now(),
      categories: [{ id: 'cat-new', name: '全新分类', createdAt: 5000 }],
      notes: [
        {
          id: 'note-new',
          categoryId: 'cat-new',
          title: '全新便签',
          content: '替换后的内容: ![图](asset://test_asset_id.png)',
          color: '#ffffff',
          isPinned: false,
          createdAt: 5000,
          updatedAt: 5000
        }
      ],
      settings: { backgroundMode: 'custom', backgroundImageId: 'background_asset_id' },
      assets: {
        test_asset_id: {
          mime: 'image/png',
          data: 'iVBORw0KGgo='
        },
        background_asset_id: {
          mime: 'image/webp',
          data: 'aGVsbG8='
        },
        unused_asset_id: {
          mime: 'image/png',
          data: 'aGVsbG8='
        }
      }
    };
    const importAssets = vi.spyOn(imageAssetService, 'importAssets').mockResolvedValue(2);
    const applySettings = vi.fn();

    try {
      const success = await importSelectedBackup(
        backup,
        {
          mode: 'overwrite',
          categoryIds: ['cat-new'],
          importUncategorized: false,
          importSettings: true
        },
        categoriesRef,
        notesRef,
        categoryOrderRef,
        vi.fn(),
        vi.fn(),
        vi.fn(),
        showToast,
        applySettings
      );

      expect(success).toBe(true);
      expect(categoriesRef.value).toEqual([
        { id: 'cat-new', name: '全新分类', createdAt: 5000, parentId: undefined }
      ]);
      expect(notesRef.value.length).toBe(1);
      expect(notesRef.value[0].id).toBe('note-new');
      expect(importAssets).toHaveBeenCalledWith({
        test_asset_id: { mime: 'image/png', data: 'iVBORw0KGgo=' },
        background_asset_id: { mime: 'image/webp', data: 'aGVsbG8=' }
      });
      expect(applySettings).toHaveBeenCalledWith(backup.settings);
    } finally {
      importAssets.mockRestore();
    }
  });

  describe('checkAndAutoBackupPreUpdate', () => {
    const originalLocalStorage = (globalThis as { localStorage?: unknown }).localStorage;

    afterEach(() => {
      if (originalLocalStorage === undefined) {
        delete (globalThis as { localStorage?: unknown }).localStorage;
      } else {
        (globalThis as { localStorage?: unknown }).localStorage = originalLocalStorage;
      }
      vi.unstubAllGlobals();
    });

    it('uTools 与 Electron 版本变更时均应写入更新前备份，browser 不写入', () => {
      const storeMap = new Map<string, string>();
      (globalThis as { localStorage?: unknown }).localStorage = {
        getItem: (key: string) => storeMap.get(key) ?? null,
        setItem: (key: string, value: string) => storeMap.set(key, value),
        removeItem: (key: string) => storeMap.delete(key)
      };

      storeMap.set('sticky_notes_app_version', '0.9.0');
      checkAndAutoBackupPreUpdate(mockCategories, mockNotes, mockSettings, 'browser');
      expect(storeMap.has('sticky_notes_pre_update_backup')).toBe(false);

      checkAndAutoBackupPreUpdate(mockCategories, mockNotes, mockSettings, 'electron');
      expect(storeMap.has('sticky_notes_pre_update_backup')).toBe(true);
      const electronBackup = JSON.parse(storeMap.get('sticky_notes_pre_update_backup')!);
      expect(electronBackup.version).toBe('0.9.0');
      expect(storeMap.get('sticky_notes_app_version')).toBe(__APP_VERSION__);

      storeMap.clear();
      storeMap.set('sticky_notes_app_version', '0.8.0');
      checkAndAutoBackupPreUpdate(mockCategories, mockNotes, mockSettings, 'utools');
      expect(storeMap.has('sticky_notes_pre_update_backup')).toBe(true);
    });
  });
});
