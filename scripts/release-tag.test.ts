import { describe, expect, it } from 'vitest';
import {
  getCleanVersion,
  isValidSemverTag,
  normalizeTag,
  updatePackageJsonVersion,
  updatePackageLockVersion,
} from './release-tag.js';

describe('release-tag helpers', () => {
  it('normalizeTag 应该规范化版本号与 Git Tag 引用', () => {
    expect(normalizeTag('1.7.0')).toBe('v1.7.0');
    expect(normalizeTag('v1.7.0')).toBe('v1.7.0');
    expect(normalizeTag('refs/tags/v1.7.0')).toBe('v1.7.0');
    expect(normalizeTag('  1.7.0-beta.1  ')).toBe('v1.7.0-beta.1');
    expect(normalizeTag('')).toBe('');
  });

  it('getCleanVersion 应该剥离前导 v 并保留预发布标识', () => {
    expect(getCleanVersion('v1.7.0')).toBe('1.7.0');
    expect(getCleanVersion('1.7.0')).toBe('1.7.0');
    expect(getCleanVersion('refs/tags/v1.7.0-rc.1')).toBe('1.7.0-rc.1');
  });

  it('isValidSemverTag 应该正确校验语义化版本标签', () => {
    expect(isValidSemverTag('v1.7.0')).toBe(true);
    expect(isValidSemverTag('v1.7.0-beta.1')).toBe(true);
    expect(isValidSemverTag('v1.7.0+build.1')).toBe(true);
    expect(isValidSemverTag('1.7.0')).toBe(false);
    expect(isValidSemverTag('v1.7')).toBe(false);
    expect(isValidSemverTag('v1.7.0 beta')).toBe(false);
  });

  it('updatePackageJsonVersion 应该仅更新 version 并保留原文件换行风格', () => {
    const rawLf = '{\n  "name": "moment-notes",\n  "version": "1.6.0"\n}\n';
    const updatedLf = updatePackageJsonVersion(rawLf, '1.7.0');
    expect(updatedLf).toBe('{\n  "name": "moment-notes",\n  "version": "1.7.0"\n}\n');

    const rawCrlf = '{\r\n  "name": "moment-notes",\r\n  "version": "1.6.0"\r\n}\r\n';
    const updatedCrlf = updatePackageJsonVersion(rawCrlf, '1.7.0');
    expect(updatedCrlf).toBe('{\r\n  "name": "moment-notes",\r\n  "version": "1.7.0"\r\n}\r\n');
  });

  it('updatePackageLockVersion 应该同步顶层与 packages[""] 的版本号', () => {
    const rawLock = JSON.stringify(
      {
        name: 'moment-notes',
        version: '1.6.0',
        lockfileVersion: 3,
        packages: {
          '': {
            name: 'moment-notes',
            version: '1.6.0',
          },
        },
      },
      null,
      2
    ) + '\n';

    const updated = JSON.parse(updatePackageLockVersion(rawLock, '1.7.0'));
    expect(updated.version).toBe('1.7.0');
    expect(updated.packages[''].version).toBe('1.7.0');
  });
});
