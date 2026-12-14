// @ts-check
'use strict';

const os = require('node:os');
const { createFileExports } = require('./fileExports.js');
const detachedNote = require('./detachedNote.js');

window.services = {
  runtime: {
    platform: process.platform,
    osRelease: typeof process.getSystemVersion === 'function' ? process.getSystemVersion() : os.release()
  },
  ...createFileExports(window.utools),
  detachedNote
};
