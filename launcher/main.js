'use strict';
/* SH Launcher — Electron. Mỗi app mở trong cửa sổ Electron RIÊNG (phiên đăng nhập tách biệt, không đụng tới trình duyệt khác). */
const { app, BrowserWindow, ipcMain, session, shell, dialog, net, Tray, Menu, Notification, nativeImage } = require('electron');
const path = require('path'); const fs = require('fs'); const os = require('os'); const { spawn, execFile } = require('child_process');
const store = require('./store'); const updater = require('./updater');
const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'apps.json'), 'utf8'));
const ICON = path.join(__dirname, 'ui', 'img', 'hy.png');
const REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SHLauncher';
const IS_WIN = process.platform === 'win32';
app.setAppUserModelId('com.psy.shlauncher');
const COLORS = [['#14b8a6', '#5eead4'], ['#f59e0b', '#fcd34d'], ['#ec4899', '#f9a8d4'], ['#22c55e', '#86efac']];
/* app mặc định + web người dùng tự thêm */
function apps() {
  return BASE.concat((store.get('custom') || []).map((c, i) => ({ id: c.id, name: c.name, url: c.url, custom: true, tag: 'Web của bạn', desc: c.url, bg: 'img/bg-shadow.webp', fx: 'stars',
    accent: COLORS[i % 4][0], accent2: COLORS[i % 4][1] })));
}
let tray = null, quitting = false; const since = new Map();
function addTime(id) {
  const t0 = since.get(id); if (!t0) return; const now = Date.now(); const st = store.get('stats') || {};
  const s = st[id] || { sec: 0, last: 0 }; s.sec += Math.round((now - t0) / 1000); s.last = now; st[id] = s; store.set('stats', st); since.set(id, now);
  if (main && !main.isDestroyed()) main.webContents.send('stats', st);
}
function showMain() { if (!main || main.isDestroyed()) return; closedByUser = false; if (main.isMinimized()) main.restore(); main.show(); main.focus(); }
function syncTray() {
  try {
    if (!store.get('tray')) { if (tray) { tray.destroy(); tray = null; } return; }
    if (!tray) { tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 })); tray.setToolTip('SH Launcher'); tray.on('click', showMain); }
    tray.setContextMenu(Menu.buildFromTemplate(apps().map(a => ({ label: 'Mở ' + a.name, click: () => launchApp(a.id) }))
      .concat([{ type: 'separator' }, { label: 'Mở SH Launcher', click: showMain }, { label: 'Thoát', click: () => { quitting = true; app.quit(); } }])));
  } catch (e) { log('tray: ' + e.message); }
}
const shotsDir = () => path.join(app.getPath('pictures'), 'SH Launcher');
async function capture(w, a) {
  try {
    const img = await w.webContents.capturePage(); fs.mkdirSync(shotsDir(), { recursive: true });
    const file = path.join(shotsDir(), a.name.replace(/[^\p{L}\p{N} _-]/gu, '') + ' ' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.png');
    fs.writeFileSync(file, img.toPNG()); flash(w, a, '📸 Đã lưu ảnh chụp');
    if (Notification.isSupported()) { const n = new Notification({ title: 'Đã lưu ảnh chụp', body: file, icon: ICON }); n.on('click', () => shell.showItemInFolder(file)); n.show(); }
  } catch (e) { log('shot: ' + e.message); }
}
function flash(w, a, text) { if (w.isDestroyed()) return; w.setTitle(a.name + ' — ' + text); setTimeout(() => { if (!w.isDestroyed()) w.setTitle(a.name); }, 2000); }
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
  main.on('close', e => { if (!quitting && (appWins.size || tray)) { e.preventDefault(); closedByUser = true; main.hide(); } });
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
    else if (k === 'F2') { capture(w, a); e.preventDefault(); }
    else if (i.control && !i.shift && k.toLowerCase() === 'm') { wc.setAudioMuted(!wc.isAudioMuted()); flash(w, a, wc.isAudioMuted() ? '🔇 Tắt tiếng' : '🔊 Bật tiếng'); e.preventDefault(); }
    else if (i.control && !i.shift && k.toLowerCase() === 't') { w.setAlwaysOnTop(!w.isAlwaysOnTop()); flash(w, a, w.isAlwaysOnTop() ? '📌 Ghim trên cùng' : 'Bỏ ghim'); e.preventDefault(); }
  });
  wc.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3 || /error\.html/.test(url)) return;
    w.loadFile(path.join(__dirname, 'ui', 'error.html'), { query: { name: a.name, url: a.url, desc: desc || '', code: String(code) } });
  });
  wc.on('page-title-updated', (e) => { e.preventDefault(); });
}
function launchApp(id) {
  const a = apps().find(x => x.id === id); if (!a) return false;
  const ex = appWins.get(id); if (ex && !ex.isDestroyed()) { if (ex.isMinimized()) ex.restore(); ex.focus(); return true; }
  const ses = session.fromPartition('persist:app-' + id); setupSession(ses);
  const b = store.get('bounds')[id] || {};
  const w = new BrowserWindow({ width: b.width || 1280, height: b.height || 800, x: b.x, y: b.y, minWidth: 720, minHeight: 480, title: a.name, icon: ICON, autoHideMenuBar: true, backgroundColor: '#0b0920', show: false,
    webPreferences: { partition: 'persist:app-' + id, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false } });
  w.removeMenu(); hookWindow(w, a); if (b.max) w.maximize();
  w.once('ready-to-show', () => w.show());
  const saveB = () => { if (w.isDestroyed() || w.isFullScreen()) return; const bb = store.get('bounds'); bb[id] = Object.assign(w.isMaximized() ? { max: true } : { max: false }, w.isMaximized() ? (bb[id] || {}) : w.getBounds()); store.set('bounds', bb); };
  w.on('close', saveB);
  w.on('closed', () => { addTime(id); since.delete(id); appWins.delete(id); broadcastRunning(); if (!appWins.size && closedByUser && !tray && main && !main.isDestroyed()) { main.destroy(); app.quit(); return; } if (!appWins.size && main && !main.isDestroyed() && !closedByUser && store.get('minimizeOnPlay')) { main.restore(); main.show(); } });
  appWins.set(id, w); since.set(id, Date.now()); w.loadURL(a.url); broadcastRunning();
  if (store.get('minimizeOnPlay') && main && !main.isDestroyed()) setTimeout(() => { if (main && !main.isDestroyed() && appWins.size) main.minimize(); }, 700);
  return true;
}

/* ---------------- IPC ---------------- */
ipcMain.handle('state', () => ({ apps: apps(), stats: store.get('stats') || {}, version: app.getVersion(), electron: process.versions.electron, settings: store.all(), running: [...appWins.keys()], upd: updater.get(), platform: process.platform, packaged: app.isPackaged }));
ipcMain.handle('play', (_e, id) => launchApp(String(id)));
ipcMain.on('win:min', e => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.minimize(); });
ipcMain.on('win:close', e => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.close(); });
ipcMain.handle('set', (_e, k, v) => {
  if (!['autoStart', 'autoUpdate', 'minimizeOnPlay', 'fx', 'tray'].includes(k)) return false; store.set(k, !!v); if (k === 'tray') syncTray();
  if (k === 'autoStart' && app.isPackaged) { try { app.setLoginItemSettings({ openAtLogin: !!v, path: process.execPath, args: ['--hidden'] }); } catch (e) { log('autostart: ' + e.message); } }
  return true;
});
ipcMain.handle('clear-data', async (_e, id) => { const a = apps().find(x => x.id === id); if (!a) return false; const w = appWins.get(id); if (w && !w.isDestroyed()) w.close(); const ses = session.fromPartition('persist:app-' + id); await ses.clearStorageData(); await ses.clearCache(); return true; });
ipcMain.handle('ping', async (_e, id) => {
  const a = apps().find(x => x.id === id); if (!a) return -1; const t = Date.now(); const c = new AbortController(); const to = setTimeout(() => c.abort(), 7000);
  try { await net.fetch(a.url, { method: 'HEAD', cache: 'no-store', signal: c.signal }); return Date.now() - t; } catch (e) { return -1; } finally { clearTimeout(to); }
});
ipcMain.handle('app:add', (_e, name, url) => {
  const n = String(name || '').trim().slice(0, 24); let u; try { u = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + String(url).trim()); } catch (e) { return false; }
  const list = store.get('custom') || []; if (!n || !/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || list.length >= 4) return false;
  list.push({ id: 'c' + Date.now(), name: n, url: u.href }); store.set('custom', list); syncTray(); return true;
});
ipcMain.handle('app:remove', async (_e, id) => {
  const list = store.get('custom') || []; if (!list.some(c => c.id === id)) return false;
  const w = appWins.get(id); if (w && !w.isDestroyed()) w.close();
  const ses = session.fromPartition('persist:app-' + id); await ses.clearStorageData(); await ses.clearCache();
  store.set('custom', list.filter(c => c.id !== id)); const st = store.get('stats') || {}; delete st[id]; store.set('stats', st); syncTray(); return true;
});
ipcMain.handle('open-shots', () => { fs.mkdirSync(shotsDir(), { recursive: true }); return shell.openPath(shotsDir()); });
ipcMain.handle('upd:check', () => updater.check());
ipcMain.handle('upd:install', () => { for (const w of appWins.values()) { try { w.destroy(); } catch (e) { } } quitting = true; const ok = updater.install(); if (!ok) quitting = false; if (!ok) log('install: không có bản đã tải'); return ok; });
ipcMain.handle('open-logs', () => shell.openPath(app.getPath('userData')));
ipcMain.handle('uninstall', () => uninstall());

/* ---------------- khởi động ---------------- */
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', () => { if (main && !main.isDestroyed()) { closedByUser = false; main.show(); if (main.isMinimized()) main.restore(); main.show(); main.focus(); } });
  app.whenReady().then(async () => {
    if (process.argv.includes('--uninstall')) { await uninstall(); return; }
    log('start v' + app.getVersion());
    createMain(); syncTray();
    setInterval(() => { for (const id of since.keys()) addTime(id); }, 60000);
    app.on('before-quit', () => { quitting = true; for (const id of since.keys()) addTime(id); });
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
  await wait(500); await snap('0-intro'); await wait(450); await snap('0b-cut'); await wait(650); await snap('0c-split');
  await wait(2200); await snap('1-news');
  await js(`document.getElementById('newsOk').click()`); await wait(1500);
  await js(`document.querySelector('#win').dispatchEvent(new MouseEvent('mousemove',{clientX:700,clientY:250,bubbles:true}))`); await wait(700); await snap('2-gamesh');
  await js(`document.querySelectorAll('#apps button')[1].click()`); await wait(330); await snap('3a-wipe'); await wait(1600); await snap('3-shadow');
  await js(`document.getElementById('btnSettings').click()`); await wait(900); await snap('4-settings');
  await js(`document.getElementById('closeSettings').click()`); await wait(600);
  await js(`document.getElementById('addApp').click();document.getElementById('nName').value='Beacons';document.getElementById('nUrl').value='beacons.ai/x';document.getElementById('addOk').click()`); await wait(1800); await snap('5-added');
  await js(`document.getElementById('play').click()`); await wait(900); await snap('6-launch');
  app.exit(0);
}
