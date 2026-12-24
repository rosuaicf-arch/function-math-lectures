'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu, screen } = require('electron');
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
  const flush = () => { clearTimeout(timer); timer = null; try { store.finish(); return true; } catch (e) { win?.webContents.send('error', '저장하지 못했습니다. 디스크 공간을 확인하세요. ' + e.message); return false; } };
  const pdf = () => win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true });
  const h = (n, f) => ipcMain.handle(n, async (e, ...a) => { try { return await f(...a); } catch (x) { return x.message; } });
  ipcMain.on('load', e => { flush(); e.returnValue = store.load(); });
  ipcMain.on('save', (e, t) => { store.save(t); timer ??= setTimeout(() => { timer = null; store.flushAsync().catch(e => win?.webContents.send('error', '저장하지 못했습니다. 디스크 공간을 확인하세요. ' + e.message)); }, 300); });
  ipcMain.on('flush', e => { e.returnValue = flush(); });
  ipcMain.on('theme', (e, d) => { win.setTitleBarOverlay?.({ color: d ? '#151A26' : '#F5F5F3', symbolColor: d ? '#E8EBF2' : '#18223A', height: 37 }); win.setBackgroundColor(d ? '#151A26' : '#F5F5F3'); });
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
    const wf = path.join(store.dir, 'window.json'); let ws = {}; try { ws = JSON.parse(fs.readFileSync(wf, 'utf8')); } catch { /* 처음 실행 */ }
    const vis = ws.b && screen.getAllDisplays().some(d => { const a = d.workArea; return ws.b.x < a.x + a.width - 80 && ws.b.x + ws.b.width > a.x + 80 && ws.b.y >= a.y - 10 && ws.b.y < a.y + a.height - 80; });
    win = new BrowserWindow({ width: 1360, height: 880, ...(vis ? ws.b : {}), minWidth: 420, minHeight: 560, show: false, backgroundColor: '#F5F5F3', title: '우리 반 학급관리 PRO', titleBarStyle: 'hidden', titleBarOverlay: { color: '#F5F5F3', symbolColor: '#18223A', height: 37 },
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
    if (ws.max) win.maximize();
    win.once('ready-to-show', () => win.show());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.on('before-input-event', (e, i) => { if (i.type !== 'keyDown' || !i.control) return; const z = win.webContents; if (i.key === '=' || i.key === '+') z.setZoomLevel(Math.min(3, z.getZoomLevel() + .5)); else if (i.key === '-') z.setZoomLevel(Math.max(-2, z.getZoomLevel() - .5)); else if (i.key === '0') z.setZoomLevel(0); });
    win.on('close', () => { try { fs.writeFileSync(wf, JSON.stringify({ b: win.getNormalBounds(), max: win.isMaximized() })); } catch { /* 창 크기는 못 남겨도 된다 */ } });
    win.on('close', e => { if (!flush() && dialog.showMessageBoxSync(win, { type: 'warning', message: '마지막 기록을 저장하지 못했습니다. 그래도 닫을까요?', buttons: ['돌아가기', '닫기'], cancelId: 0 }) === 0) e.preventDefault(); });
    win.on('session-end', flush);
    win.loadFile(path.join(__dirname, 'app', 'index.html'));
    if (SELF) win.webContents.once('did-finish-load', async () => { // 배포 전 자가 점검
      const L = [`start ${Date.now() - process.getCreationTime() | 0}ms`], js = s => win.webContents.executeJavaScript(s), log = path.join(store.dir, 'selftest.log');
      try {
        await js(`document.querySelector('[data-a=tour]')?.click()`);
        for (const p of ['today', 'att', 'ev', 'hw', 'note', 'stu', 'rep', 'life', 'tool', 'set']) L.push(p + ' ' + await js(`(()=>{document.querySelector('#nav [data-v=${p}]').click();return document.querySelector('#main').innerText.length>40?'OK':'FAIL'})()`));
        L.push('font ' + await js(`document.fonts.load('16px "Pretendard Variable"').then(f=>f.length?'OK':'FAIL')`));
        L.push('network ' + await js(`fetch('https://example.com').then(()=>'FAIL',()=>'OK')`));
        // 실제로 화면이 바뀔 때까지 걸리는 시간. 저장이 도는 동안의 가장 긴 멈춤도 함께 잰다.
        L.push('speed ' + await js(`(async()=>{const o=[],q=s=>document.querySelector(s),fr=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r)));for(const p of ['today','att','ev','hw','note','stu','rep']){const t=performance.now();q('#nav [data-v='+p+']').click();await fr();o.push(p+' '+Math.round(performance.now()-t))}q('#nav [data-v=hw]').click();await fr();let m=0,l=performance.now(),run=true;const loop=()=>{const n=performance.now();m=Math.max(m,n-l);l=n;if(run)requestAnimationFrame(loop)};loop();const c=[];for(let i=0;i<20;i++){const t=performance.now();document.querySelectorAll('[data-a=hwset]')[i].click();await fr();c.push(performance.now()-t);await new Promise(r=>setTimeout(r,90))}run=false;c.sort((a,b)=>a-b);return o.join(', ')+' | click '+Math.round(c[10])+' max '+Math.round(c[19])+' | longest frame '+Math.round(m)})()`));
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
  app.on('will-quit', () => { try { store?.finish(); } catch { /* 닫을 때 이미 알렸다 */ } });
  app.on('window-all-closed', () => app.quit());
}
