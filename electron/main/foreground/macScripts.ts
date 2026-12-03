/**
 * macOS 前台应用枚举、应用切换监听与 .app Bundle 元信息读取的 JXA（osascript -l JavaScript）脚本。
 * 基于 AppKit.NSWorkspace / NSBundle，无需辅助功能或自动化权限。
 */

/** 枚举当前可见的常规桌面应用（activationPolicy === Regular） */
export const createMacListVisibleAppsScript = (selfPid: number): string => `
ObjC.import('AppKit');
var workspace = $.NSWorkspace.sharedWorkspace;
var apps = workspace.runningApplications;
var count = apps.count;
var results = [];
for (var i = 0; i < count; i++) {
  var app = apps.objectAtIndex(i);
  if (app.activationPolicy !== $.NSApplicationActivationPolicyRegular) continue;
  var pid = Number(app.processIdentifier);
  if (pid === ${selfPid}) continue;
  var bundleUrl = app.bundleURL;
  var executablePath = bundleUrl ? ObjC.unwrap(bundleUrl.path) : '';
  var bundleId = app.bundleIdentifier ? ObjC.unwrap(app.bundleIdentifier) : '';
  var localizedName = app.localizedName ? ObjC.unwrap(app.localizedName) : '';
  var fallbackName = executablePath ? executablePath.split('/').pop() : '';
  var processName = bundleId || fallbackName;
  if (!processName) continue;
  results.push({
    pid: pid,
    processName: processName,
    displayName: localizedName || processName,
    windowTitle: '',
    executablePath: executablePath
  });
}
JSON.stringify(results);
`.trim();

/** 持续监听 macOS 前台应用切换，每次切换以单行 JSON 输出到 stdout */
export const createMacForegroundWatcherScript = (): string => `
ObjC.import('Foundation');
ObjC.import('AppKit');

var stdoutHandle = $.NSFileHandle.fileHandleWithStandardOutput;
function emitSnapshot(app) {
  if (!app || app.isNil()) return;
  var pid = Number(app.processIdentifier);
  var bundleUrl = app.bundleURL;
  var executablePath = bundleUrl ? ObjC.unwrap(bundleUrl.path) : '';
  var bundleId = app.bundleIdentifier ? ObjC.unwrap(app.bundleIdentifier) : '';
  var localizedName = app.localizedName ? ObjC.unwrap(app.localizedName) : '';
  var fallbackName = executablePath ? executablePath.split('/').pop() : '';
  var processName = bundleId || fallbackName;
  if (!processName) return;
  var line = JSON.stringify({
    pid: pid,
    processName: processName,
    displayName: localizedName || processName,
    windowTitle: '',
    executablePath: executablePath
  }) + '\\n';
  var nsStr = $.NSString.stringWithString(line);
  var data = nsStr.dataUsingEncoding($.NSUTF8StringEncoding);
  stdoutHandle.writeData(data);
}

var workspace = $.NSWorkspace.sharedWorkspace;
emitSnapshot(workspace.frontmostApplication);

ObjC.registerSubclass({
  name: 'MomentNotesAppObserver',
  methods: {
    'onAppActivate:': {
      types: ['void', ['id']],
      implementation: function(notification) {
        var userInfo = notification.userInfo;
        if (!userInfo || userInfo.isNil()) return;
        var app = userInfo.objectForKey($.NSWorkspaceApplicationKey);
        emitSnapshot(app);
      }
    }
  }
});

var observer = $.MomentNotesAppObserver.alloc.init;
workspace.notificationCenter.addObserverSelectorNameObject(
  observer,
  'onAppActivate:',
  $.NSWorkspaceDidActivateApplicationNotification,
  $()
);

$.NSRunLoop.currentRunLoop.run;
`.trim();

/** 批量读取选中的 .app Bundle 的 bundleIdentifier 与本地化展示名 */
export const createMacInspectAppBundlesScript = (paths: readonly string[]): string => {
  const encodedPaths = JSON.stringify(paths);
  return `
ObjC.import('Foundation');
var paths = ${encodedPaths};
var result = {};
for (var i = 0; i < paths.length; i++) {
  var p = paths[i];
  var bundle = $.NSBundle.bundleWithPath(p);
  if (!bundle || bundle.isNil()) continue;
  var bundleId = bundle.bundleIdentifier ? ObjC.unwrap(bundle.bundleIdentifier) : '';
  var info = bundle.localizedInfoDictionary;
  if (!info || info.isNil()) info = bundle.infoDictionary;
  var displayName = '';
  if (info && !info.isNil()) {
    var dn = info.objectForKey('CFBundleDisplayName') || info.objectForKey('CFBundleName');
    if (dn && !dn.isNil()) displayName = ObjC.unwrap(dn);
  }
  result[p] = {
    bundleId: bundleId,
    displayName: displayName
  };
}
JSON.stringify(result);
`.trim();
};
