'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require('electron');
const fs = require('fs'), path = require('path');
const { Store } = require('./store');
app.setName('ClassroomPro');
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND'); // 어떤 주소도 찾지 않는다
app.commandLine.appendSwitch('no-proxy-server');
for (const x of ['disable-component-update', 'disable-sync', 'disable-background-networking', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(x);
if (process.env.CLASSROOM_DATA) app.setPath('userData', process.env.CLASSROOM_DATA);
if (!app.requestSingleInstanceLock()) app.quit();
else {
  const SELF = process.argv.includes('--selftest');
  let win, store, timer, pdfDir;
  const safe = n => String(n).replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  const flush = () => { clearTimeout(timer); timer = null; try { store.flush(); return true; } catch (e) { win?.webContents.send('error', '저장하지 못했습니다. 디스크 공간을 확인하세요. ' + e.message); return false; } };
  const pdf = () => win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
  const h = (n, f) => ipcMain.handle(n, async (e, ...a) => { try { return await f(...a); } catch (x) { return x.message; } });
  ipcMain.on('load', e => { flush(); e.returnValue = store.load(); });
  ipcMain.on('hasLock', e => { e.returnValue = !!store.k; });
  ipcMain.on('save', (e, t) => { store.save(t); timer ??= setTimeout(flush, 400); });
  ipcMain.handle('unlock', (e, p) => store.unlock(p));
  ipcMain.handle('info', () => ({ backups: store.days(), locked: !!store.k }));
  ipcMain.handle('readBackup', (e, d) => { try { return store.backup(d); } catch { return null; } });
  h('setPassword', (o, p) => store.setPassword(o, p));
  h('lock', () => { if (flush()) win.reload(); });
  h('openFolder', () => { flush(); shell.openPath(store.dir); });
  h('pdf', async n => { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), safe(n)), filters: [{ name: 'PDF', extensions: ['pdf'] }] }); if (r.canceled) return false; fs.writeFileSync(r.filePath, await pdf()); shell.showItemInFolder(r.filePath); return true; });
  ipcMain.handle('pdfDir', async () => { const r = await dialog.showOpenDialog(win, { title: '학생별 PDF를 저장할 폴더', properties: ['openDirectory', 'createDirectory'], defaultPath: app.getPath('documents') }); pdfDir = r.canceled ? null : r.filePaths[0]; return !!pdfDir; });
  h('pdfOne', async n => { if (!pdfDir) return false; fs.writeFileSync(path.join(pdfDir, safe(n)), await pdf()); return true; });
  ipcMain.on('showDir', () => pdfDir && shell.openPath(pdfDir));
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    store = new Store(app.getPath('userData'));
    Menu.setApplicationMenu(null);
    // 이 프로그램은 인터넷에 접속하지 않는다
    session.defaultSession.setSpellCheckerLanguages([]);
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|data|blob|devtools):/.test(d.url) }));
    session.defaultSession.setPermissionRequestHandler((w, p, cb) => cb(p === 'clipboard-sanitized-write'));
    win = new BrowserWindow({ width: 1360, height: 880, minWidth: 420, minHeight: 560, show: false, backgroundColor: '#F5F5F3', title: '우리 반 학급관리 PRO', titleBarStyle: 'hidden', titleBarOverlay: { color: '#F5F5F3', symbolColor: '#18223A', height: 37 },
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
    win.once('ready-to-show', () => win.show());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.on('before-input-event', (e, i) => { if (i.type !== 'keyDown' || !i.control) return; const z = win.webContents; if (i.key === '=' || i.key === '+') z.setZoomLevel(Math.min(3, z.getZoomLevel() + .5)); else if (i.key === '-') z.setZoomLevel(Math.max(-2, z.getZoomLevel() - .5)); else if (i.key === '0') z.setZoomLevel(0); });
    win.on('close', e => { if (!flush() && dialog.showMessageBoxSync(win, { type: 'warning', message: '마지막 기록을 저장하지 못했습니다. 그래도 닫을까요?', buttons: ['돌아가기', '닫기'], cancelId: 0 }) === 0) e.preventDefault(); });
    win.on('session-end', flush);
    win.loadFile(path.join(__dirname, 'app', 'index.html'));
    if (SELF) win.webContents.once('did-finish-load', async () => { // 배포 전 자가 점검
      const L = [], js = s => win.webContents.executeJavaScript(s), log = path.join(store.dir, 'selftest.log');
      try {
        await js(`document.querySelector('[data-a=tour]')?.click()`);
        for (const p of ['today', 'att', 'ev', 'hw', 'note', 'stu', 'rep', 'life', 'tool', 'set']) L.push(p + ' ' + await js(`(()=>{document.querySelector('#nav [data-v=${p}]').click();return document.querySelector('#main').innerText.length>40?'OK':'FAIL'})()`));
        L.push('font ' + await js(`document.fonts.load('16px "Pretendard Variable"').then(f=>f.length?'OK':'FAIL')`));
        L.push('network ' + await js(`fetch('https://example.com').then(()=>'FAIL',()=>'OK')`));
        await js(`document.querySelector('#nav [data-v=today]').click()`); await new Promise(r => setTimeout(r, 1200));
        fs.writeFileSync(path.join(store.dir, 'selftest.png'), (await win.webContents.capturePage()).toPNG());
        await js(`document.querySelector('#nav [data-v=rep]').click();window.print=()=>{};window.confirm=()=>true;document.querySelector('[data-a=printall]').click()`);
        const b = await pdf(); fs.writeFileSync(path.join(store.dir, 'selftest.pdf'), b); L.push('pdf ' + (b.length > 20000 ? 'OK' : 'FAIL'));
        flush(); L.push('save ' + (fs.existsSync(store.file) && store.days().length ? 'OK' : 'FAIL'));
        L.push('lock ' + (store.setPassword('', 'test1234') === true && store.load().locked && store.unlock('nope') === null && !!store.unlock('test1234') ? 'OK' : 'FAIL'));
      } catch (e) { L.push('FAIL ' + e.stack); }
      fs.writeFileSync(log, L.join('\n')); app.exit(L.some(x => x.includes('FAIL')) ? 1 : 0);
    });
  });
  app.on('window-all-closed', () => app.quit());
}
