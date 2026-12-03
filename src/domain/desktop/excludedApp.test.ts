import { describe, expect, it } from 'vitest';
import {
  EXCLUDED_APPS_MAX_COUNT,
  cloneExcludedApps,
  formatDefaultDisplayName,
  isProcessExcluded,
  isSameExcludedApps,
  mergeExcludedApps,
  normalizeProcessName,
  parseExcludedAppRule,
  parseExcludedApps,
  removeExcludedApp,
  type ExcludedAppRule
} from './ExcludedApp';
import { EXCLUDED_APPS_SETTING } from './DesktopSettings';
import { decodeSettingValue, isSettingAvailableOn } from '../settings/SettingDefinition';

describe('ExcludedApp 领域模型', () => {
  describe('normalizeProcessName', () => {
    it('规范化程序名、自动补全 .exe 并统一转小写', () => {
      expect(normalizeProcessName('WeChat')).toBe('wechat.exe');
      expect(normalizeProcessName('  GenshinImpact.EXE  ')).toBe('genshinimpact.exe');
      expect(normalizeProcessName('"Code.exe"')).toBe('code.exe');
      expect(normalizeProcessName("'League of Legends'")).toBe('league of legends.exe');
    });

    it('支持从 Windows 或 POSIX 路径提取程序名', () => {
      expect(normalizeProcessName('C:\\Program Files\\Tencent\\WeChat\\WeChat.exe')).toBe('wechat.exe');
      expect(normalizeProcessName('D:/Games/StarRail/StarRail.exe')).toBe('starrail.exe');
    });

    it('拒绝空值、非法字符与 .lnk 快捷方式', () => {
      expect(normalizeProcessName('')).toBeNull();
      expect(normalizeProcessName('   ')).toBeNull();
      expect(normalizeProcessName('.exe')).toBeNull();
      expect(normalizeProcessName('WeChat.lnk')).toBeNull();
      expect(normalizeProcessName('C:\\Users\\Demo\\Desktop\\微信.LNK')).toBeNull();
      expect(normalizeProcessName('bad*name.exe')).toBeNull();
      expect(normalizeProcessName('bad?name')).toBeNull();
    });

    it('支持 macOS .app 路径、Bundle ID 与 darwin 裸名规范化', () => {
      expect(normalizeProcessName('/Applications/WeChat.app')).toBe('wechat.app');
      expect(normalizeProcessName('/Applications/WeChat.app/Contents/MacOS/WeChat')).toBe('wechat.app');
      expect(normalizeProcessName('.app')).toBeNull();
      expect(normalizeProcessName('com.tencent.xinWeChat')).toBe('com.tencent.xinwechat');
      expect(normalizeProcessName('WeChat', { platform: 'darwin' })).toBe('wechat.app');
      expect(formatDefaultDisplayName('wechat.app')).toBe('wechat');
    });
  });

  describe('parseExcludedAppRule 与 parseExcludedApps', () => {
    it('解析单条规则并回退友好显示名', () => {
      expect(parseExcludedAppRule({ processName: 'WeChat', displayName: '微信' })).toEqual({
        processName: 'wechat.exe',
        displayName: '微信'
      });
      expect(parseExcludedAppRule({ processName: 'YuanShen.exe', displayName: '  ' })).toEqual({
        processName: 'yuanshen.exe',
        displayName: formatDefaultDisplayName('yuanshen.exe')
      });
      expect(
        parseExcludedAppRule({
          processName: 'Code.exe',
          displayName: 'Visual Studio Code',
          executablePath: '  C:\\Program Files\\Microsoft VS Code\\Code.exe  '
        })
      ).toEqual({
        processName: 'code.exe',
        displayName: 'Visual Studio Code',
        executablePath: 'C:\\Program Files\\Microsoft VS Code\\Code.exe'
      });
      expect(parseExcludedAppRule({ processName: 'foo.lnk', displayName: '快捷方式' })).toBeUndefined();
    });

    it('支持 JSON 字符串与数组、按进程名去重并限制最大数量', () => {
      const json = JSON.stringify([
        { processName: 'WeChat.exe', displayName: '微信' },
        { processName: 'wechat', displayName: '重复微信' },
        { processName: 'invalid.lnk', displayName: '无效' },
        { processName: 'Code.exe', displayName: 'VS Code' }
      ]);

      expect(parseExcludedApps(json)).toEqual([
        { processName: 'wechat.exe', displayName: '微信' },
        { processName: 'code.exe', displayName: 'VS Code' }
      ]);

      expect(parseExcludedApps('not-json')).toBeUndefined();
      expect(parseExcludedApps({ processName: 'code.exe' })).toBeUndefined();

      const oversized = Array.from({ length: EXCLUDED_APPS_MAX_COUNT + 25 }, (_, i) => ({
        processName: `app${i}.exe`,
        displayName: `App ${i}`
      }));
      expect(parseExcludedApps(oversized)).toHaveLength(EXCLUDED_APPS_MAX_COUNT);
    });
  });

  describe('isProcessExcluded、mergeExcludedApps 与 removeExcludedApp', () => {
    const baseRules: ExcludedAppRule[] = [
      { processName: 'wechat.exe', displayName: 'wechat' },
      { processName: 'yuanshen.exe', displayName: '原神', executablePath: 'D:\\Game\\YuanShen.exe' }
    ];

    it('忽略大小写精确比对进程名', () => {
      expect(isProcessExcluded('YuanShen.EXE', baseRules)).toBe(true);
      expect(isProcessExcluded('WeChat', baseRules)).toBe(true);
      expect(isProcessExcluded('notepad.exe', baseRules)).toBe(false);
      expect(isProcessExcluded(null, baseRules)).toBe(false);
      expect(isProcessExcluded('yuanshen.exe', [])).toBe(false);
    });

    it('合并时去重，并在原条目仅有裸进程名或缺少路径时温和补全', () => {
      const { next, added, skippedCount } = mergeExcludedApps(baseRules, [
        {
          processName: 'WeChat.exe',
          displayName: '微信',
          executablePath: 'C:\\Program Files\\Tencent\\WeChat\\WeChat.exe'
        },
        { processName: 'Code.exe', displayName: 'VS Code' },
        { processName: 'invalid.lnk', displayName: '坏数据' }
      ]);

      expect(added).toEqual([{ processName: 'code.exe', displayName: 'VS Code' }]);
      expect(skippedCount).toBe(2);
      expect(next).toEqual([
        {
          processName: 'wechat.exe',
          displayName: '微信',
          executablePath: 'C:\\Program Files\\Tencent\\WeChat\\WeChat.exe'
        },
        { processName: 'yuanshen.exe', displayName: '原神', executablePath: 'D:\\Game\\YuanShen.exe' },
        { processName: 'code.exe', displayName: 'VS Code' }
      ]);
    });

    it('移除指定进程名并支持克隆与相等判定', () => {
      const removed = removeExcludedApp(baseRules, 'WECHAT.EXE');
      expect(removed).toEqual([
        { processName: 'yuanshen.exe', displayName: '原神', executablePath: 'D:\\Game\\YuanShen.exe' }
      ]);

      const cloned = cloneExcludedApps(baseRules);
      expect(isSameExcludedApps(cloned, baseRules)).toBe(true);
      expect(cloned[0]).not.toBe(baseRules[0]);
      expect(isSameExcludedApps(removed, baseRules)).toBe(false);
    });
  });

  describe('EXCLUDED_APPS_SETTING 注册表定义', () => {
    it('仅在 electron 平台可用且正确编解码', () => {
      expect(isSettingAvailableOn(EXCLUDED_APPS_SETTING, 'electron')).toBe(true);
      expect(isSettingAvailableOn(EXCLUDED_APPS_SETTING, 'utools')).toBe(false);
      expect(isSettingAvailableOn(EXCLUDED_APPS_SETTING, 'browser')).toBe(false);

      const raw = [{ processName: 'Steam.exe', displayName: 'Steam' }];
      const encoded = EXCLUDED_APPS_SETTING.codec.encode(raw);
      expect(decodeSettingValue(EXCLUDED_APPS_SETTING, encoded)).toEqual([
        { processName: 'steam.exe', displayName: 'Steam' }
      ]);
      expect(decodeSettingValue(EXCLUDED_APPS_SETTING, raw)).toEqual([
        { processName: 'steam.exe', displayName: 'Steam' }
      ]);
      expect(decodeSettingValue(EXCLUDED_APPS_SETTING, 'bad')).toBeUndefined();
    });
  });
});
