/** 当前 osascript 进程是否已获得辅助功能权限。不弹系统授权框。 */
export const createMacAccessibilityTrustedScript = (): string => `
ObjC.import('ApplicationServices');
$.AXIsProcessTrusted() ? '1' : '0';
`.trim();

/** 向当前前台应用发送 Command+V。调用前需先把目标应用带到前台。 */
export const createMacPasteKeystrokeScript = (): string => `
Application('System Events').keystroke('v', { using: 'command down' });
'1';
`.trim();
