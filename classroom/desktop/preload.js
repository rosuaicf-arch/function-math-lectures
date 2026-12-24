'use strict';
const { contextBridge, ipcRenderer: r } = require('electron');
contextBridge.exposeInMainWorld('desk', {
  load: () => r.sendSync('load'), flush: () => r.sendSync('flush'), theme: d => r.send('theme', d), save: t => r.send('save', t), showDir: () => r.send('showDir'),
  onError: f => r.on('error', (e, m) => f(m)),
  ...Object.fromEntries(['unlock', 'info', 'readBackup', 'setPassword', 'lock', 'openFolder', 'pdf', 'pdfDir', 'pdfOne'].map(n => [n, (...a) => r.invoke(n, ...a)]))
});
