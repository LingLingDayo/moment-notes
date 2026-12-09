export function normalizeTag(versionOrTag: string): string;
export function getCleanVersion(versionOrTag: string): string;
export function isValidSemverTag(tag: string): boolean;
export function updatePackageJsonVersion(rawText: string, version: string): string;
export function updatePackageLockVersion(rawText: string, version: string): string;
