'use strict';
/* SH Launcher — Electron. Mỗi app mở trong cửa sổ Electron RIÊNG (phiên đăng nhập tách biệt, không đụng tới trình duyệt khác). */
const { app, BrowserWindow, ipcMain, session, shell, dialog } = require('electron');
const path = require('path'); const fs = require('fs'); const os = require('os'); const { spawn, execFile } = require('child_process');
const store = require('./store'); const updater = require('./updater');
const APPS = JSON.parse(fs.readFileSync(path.join(__dirname, 'apps.json'), 'utf8'));
const ICON = path.join(__dirname, 'ui', 'img', 'hy.png');
const REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SHLauncher';
const IS_WIN = process.platform === 'win32';
app.setAppUserModelId('com.psy.shlauncher');
let main = null, closedByUser = false; const appWins = new Map();

const logf = () => path.join(app.getPath('userData'), 'launcher.log');
function log(m) { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.appendFileSync(logf(), new Date().toISOString() + ' ' + m + '\n'); } catch (e) { } }

/* ---------------- gỡ cài đặt (--uninstall hoặc nút trong Cài đặt) ---------------- */
async function uninstall() {
  if (!IS_WIN) { dialog.showMessageBox({ message: 'Gỡ cài đặt chỉ dành cho Windows.' }); return; }
  const r = await dialog.showMessageBox(main && !main.isDestroyed() ? main : null, { type: 'question', title: 'SH Launcher', buttons: ['Gỡ cài đặt', 'Huỷ'], defaultId: 1, cancelId: 1, noLink: true,
    message: 'Gỡ cài đặt SH Launcher?', detail: 'Launcher sẽ bị xoá khỏi máy này. Các app web của bạn không bị ảnh hưởng.', checkboxLabel: 'Xoá cả dữ liệu đăng nhập đã lưu trong launcher', checkboxChecked: false });
  if (r.response !== 0) { if (process.argv.includes('--uninstall')) app.quit(); return; }
  const dir = path.dirname(process.execPath); const del = [dir]; if (r.checkboxChecked) del.push(app.getPath('userData'));
  try { app.setLoginItemSettings({ openAtLogin: false }); } catch (e) { }
  for (const p of [path.join(app.getPath('desktop'), 'SH Launcher.lnk'), path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'SH Launcher.lnk')]) { try { fs.unlinkSync(p); } catch (e) { } }
  execFile('reg', ['delete', REG_KEY, '/f'], () => { });
  const cmd = 'ping 127.0.0.1 -n 4 >nul & ' + del.map(d => `rmdir /s /q "${d}"`).join(' & ');
  spawn('cmd.exe', ['/d', '/s', '/c', `"${cmd}"`], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true, cwd: os.tmpdir() }).unref();
  app.exit(0);
}

/* ---------------- cửa sổ launcher ---------------- */
function broadcastRunning() { if (main && !main.isDestroyed()) main.webContents.send('running', [...appWins.keys()]); }
function createMain() {
  main = new BrowserWindow({ width: 1120, height: 630, useContentSize: true, frame: false, resizable: false, maximizable: false, fullscreenable: false, show: false, backgroundColor: '#190608', title: 'SH Launcher', icon: ICON,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
  main.removeMenu(); main.loadFile(path.join(__dirname, 'ui', 'index.html'));
  main.once('ready-to-show', () => { if (process.argv.includes('--hidden')) { main.showInactive(); main.minimize(); } else main.show(); });
  setTimeout(() => { if (main && !main.isDestroyed() && !main.isVisible() && !closedByUser && !process.argv.includes('--hidden')) main.show(); }, 3000);
  // đóng launcher khi app đang mở: chỉ ẩn launcher, không tắt game
  main.on('close', e => { if (appWins.size) { e.preventDefault(); closedByUser = true; main.hide(); } });
  main.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  main.webContents.on('will-navigate', e => e.preventDefault());
  main.on('closed', () => { main = null; for (const w of appWins.values()) { try { w.destroy(); } catch (e) { } } app.quit(); });
}

/* ---------------- mở app trong cửa sổ riêng ---------------- */
function setupSession(ses) {
  if (ses.__shl) return; ses.__shl = 1;
  ses.setUserAgent(ses.getUserAgent().replace(/\sElectron\/\S+/i, '').replace(/\s(sh-launcher|SH\sLauncher)\/\S+/i, ''));
  const OK = new Set(['fullscreen', 'pointerLock', 'keyboardLock', 'clipboard-sanitized-write', 'clipboard-read', 'media', 'notifications', 'window-management', 'speaker-selection']);
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(OK.has(perm)));
  ses.setPermissionCheckHandler((wc, perm) => OK.has(perm));
}
function hookWindow(w, a) {
  const wc = w.webContents;
  wc.setWindowOpenHandler(({ url }) => /^https?:/i.test(url) ? { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: ICON, width: 1000, height: 720 } } : { action: 'deny' });
  wc.on('will-navigate', (e, url) => { if (!/^(https?:|file:)/i.test(url)) e.preventDefault(); });
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return; const k = i.key;
    if (k === 'F11') { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); }
    else if (k === 'F5' || (i.control && !i.shift && k.toLowerCase() === 'r')) { wc.reload(); e.preventDefault(); }
    else if (i.control && i.shift && k.toLowerCase() === 'r') { wc.reloadIgnoringCache(); e.preventDefault(); }
    else if (i.alt && k === 'ArrowLeft' && wc.canGoBack()) { wc.goBack(); e.preventDefault(); }
    else if (i.control && (k === '=' || k === '+')) { wc.setZoomLevel(wc.getZoomLevel() + .5); e.preventDefault(); }
    else if (i.control && k === '-') { wc.setZoomLevel(wc.getZoomLevel() - .5); e.preventDefault(); }
    else if (i.control && k === '0') { wc.setZoomLevel(0); e.preventDefault(); }
  });
  wc.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3 || /error\.html/.test(url)) return;
    w.loadFile(path.join(__dirname, 'ui', 'error.html'), { query: { name: a.name, url: a.url, desc: desc || '', code: String(code) } });
  });
  wc.on('page-title-updated', (e) => { e.preventDefault(); });
}
function launchApp(id) {
  const a = APPS.find(x => x.id === id); if (!a) return false;
  const ex = appWins.get(id); if (ex && !ex.isDestroyed()) { if (ex.isMinimized()) ex.restore(); ex.focus(); return true; }
  const ses = session.fromPartition('persist:app-' + id); setupSession(ses);
  const b = store.get('bounds')[id] || {};
  const w = new BrowserWindow({ width: b.width || 1280, height: b.height || 800, x: b.x, y: b.y, minWidth: 720, minHeight: 480, title: a.name, icon: ICON, autoHideMenuBar: true, backgroundColor: '#0b0920', show: false,
    webPreferences: { partition: 'persist:app-' + id, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false } });
  w.removeMenu(); hookWindow(w, a); if (b.max) w.maximize();
  w.once('ready-to-show', () => w.show());
  const saveB = () => { if (w.isDestroyed() || w.isFullScreen()) return; const bb = store.get('bounds'); bb[id] = Object.assign(w.isMaximized() ? { max: true } : { max: false }, w.isMaximized() ? (bb[id] || {}) : w.getBounds()); store.set('bounds', bb); };
  w.on('close', saveB);
  w.on('closed', () => { appWins.delete(id); broadcastRunning(); if (!appWins.size && closedByUser && main && !main.isDestroyed()) { main.destroy(); app.quit(); return; } if (!appWins.size && main && !main.isDestroyed() && store.get('minimizeOnPlay')) { main.restore(); main.show(); } });
  appWins.set(id, w); w.loadURL(a.url); broadcastRunning();
  if (store.get('minimizeOnPlay') && main && !main.isDestroyed()) setTimeout(() => { if (main && !main.isDestroyed() && appWins.size) main.minimize(); }, 700);
  return true;
}

/* ---------------- IPC ---------------- */
ipcMain.handle('state', () => ({ apps: APPS, version: app.getVersion(), electron: process.versions.electron, settings: store.all(), running: [...appWins.keys()], upd: updater.get(), repo: updater.repo(), platform: process.platform, packaged: app.isPackaged }));
ipcMain.handle('play', (_e, id) => launchApp(String(id)));
ipcMain.on('win:min', e => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.minimize(); });
ipcMain.on('win:close', e => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.close(); });
ipcMain.handle('set', (_e, k, v) => {
  if (!['autoStart', 'autoUpdate', 'minimizeOnPlay'].includes(k)) return false; store.set(k, !!v);
  if (k === 'autoStart' && app.isPackaged) { try { app.setLoginItemSettings({ openAtLogin: !!v, path: process.execPath, args: ['--hidden'] }); } catch (e) { log('autostart: ' + e.message); } }
  return true;
});
ipcMain.handle('clear-data', async (_e, id) => { const a = APPS.find(x => x.id === id); if (!a) return false; const w = appWins.get(id); if (w && !w.isDestroyed()) w.close(); const ses = session.fromPartition('persist:app-' + id); await ses.clearStorageData(); await ses.clearCache(); return true; });
ipcMain.handle('upd:repo', (_e, v) => updater.setRepo(String(v || '')));
ipcMain.handle('upd:check', () => updater.check());
ipcMain.handle('upd:install', () => { for (const w of appWins.values()) { try { w.destroy(); } catch (e) { } } const ok = updater.install(); if (!ok) log('install: không có bản đã tải'); return ok; });
ipcMain.handle('open-logs', () => shell.openPath(app.getPath('userData')));
ipcMain.handle('uninstall', () => uninstall());

/* ---------------- khởi động ---------------- */
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', () => { if (main && !main.isDestroyed()) { closedByUser = false; if (main.isMinimized()) main.restore(); main.show(); main.focus(); } });
  app.whenReady().then(async () => {
    if (process.argv.includes('--uninstall')) { await uninstall(); return; }
    log('start v' + app.getVersion());
    createMain();
    updater.init(s => { if (main && !main.isDestroyed()) main.webContents.send('upd', s); }, log);
    setTimeout(() => { if (store.get('autoUpdate')) updater.check(); }, 4000);
    setInterval(() => { if (store.get('autoUpdate')) updater.check(); }, 30 * 60 * 1000);
    if (process.env.SHL_SHOT) shot();
  });
  app.on('window-all-closed', () => app.quit());
}

/* ---------------- chụp ảnh giao diện để kiểm thử (chỉ khi đặt SHL_SHOT) ---------------- */
async function shot() {
  const out = process.env.SHL_SHOT; const wait = ms => new Promise(r => setTimeout(r, ms));
  const snap = async n => { const img = await main.webContents.capturePage(); fs.writeFileSync(`${out}-${n}.png`, img.toPNG()); };
  const js = c => main.webContents.executeJavaScript(c);
  await wait(1500); await snap('1-gamesh');
  await js(`document.querySelectorAll('#apps button')[1].click()`); await wait(900); await snap('2-psy');
  await js(`document.getElementById('btnSettings').click()`); await wait(500); await snap('3-settings');
  await js(`document.getElementById('closeSettings').click()`); await wait(300);
  await js(`document.getElementById('btnUpdate').click()`); await wait(2300); await snap('4-updating');
  await wait(2500); await snap('5-ready');
  app.exit(0);
}
