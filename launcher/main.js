'use strict';
/* SH Launcher — Electron. Mỗi app mở trong cửa sổ Electron RIÊNG (phiên đăng nhập tách biệt, không đụng tới trình duyệt khác). */
const { app, BrowserWindow, ipcMain, session, shell, dialog, net, Tray, Menu, Notification, nativeImage } = require('electron');
const path = require('path'); const fs = require('fs'); const os = require('os'); const { pathToFileURL } = require('url'); const { spawn, execFile } = require('child_process');
const store = require('./store'); const updater = require('./updater');
const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'apps.json'), 'utf8'));
const ICON = path.join(__dirname, 'ui', 'img', 'hy.png');
const REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SHLauncher';
const IS_WIN = process.platform === 'win32';
app.setAppUserModelId('com.psy.shlauncher');
const COLORS = [['#14b8a6', '#5eead4'], ['#f59e0b', '#fcd34d'], ['#ec4899', '#f9a8d4'], ['#22c55e', '#86efac']];
/* app mặc định + web người dùng tự thêm, kèm phần tùy chỉnh (nền, avatar, ghi chú, màu, hiệu ứng) */
const PRESETS = { cosmic: 'img/bg-gamesh.webp', violet: 'img/bg-shadow.webp', aurora: 'img/wp-aurora.webp', sunset: 'img/wp-sunset.webp', ocean: 'img/wp-ocean.webp', city: 'img/wp-city.webp', fox: 'img/wp-fox.webp' };
const SWATCHES = [['#4f7dff', '#8fd0ff'], ['#8b3df0', '#f0609e'], ['#14b8a6', '#5eead4'], ['#f59e0b', '#fcd34d'], ['#ec4899', '#f9a8d4'], ['#22c55e', '#86efac'], ['#ef4444', '#fca5a5'], ['#64748b', '#cbd5e1']];
const FXS = ['stars', 'petals', 'snow', 'rain', 'fireflies', 'bubbles', 'fireworks', 'none'];
const MAX_CUSTOM = 8;
const media = (id, kind) => path.join(app.getPath('userData'), 'media', id + (kind === 'bg' ? '-bg.jpg' : '-av.png'));
function dataUrl(file) { try { const b = fs.readFileSync(file); return 'data:image/' + (b[0] === 0x89 ? 'png' : 'jpeg') + ';base64,' + b.toString('base64'); } catch (e) { return ''; } }
function writeMedia(id, kind, url) {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(url)); if (!m || m[2].length > 4e6) return false;
  const f = media(id, kind); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(m[2], 'base64')); return true;
}
const dropMedia = (id, kind) => { try { fs.unlinkSync(media(id, kind)); } catch (e) { } };
/* withMedia: chỉ đọc ảnh từ đĩa khi giao diện cần */
function apps(withMedia) {
  const custom = store.get('custom') || [], looks = store.get('looks') || {};
  const list = BASE.map(a => Object.assign({}, a, { look: looks[a.id] || {} }))
    .concat(custom.map((c, i) => ({ id: c.id, name: c.name, url: c.url, custom: true, tag: 'Web của bạn', desc: c.url, bg: PRESETS.violet, fx: 'stars', accent: SWATCHES[(i + 2) % 6][0], accent2: SWATCHES[(i + 2) % 6][1], look: c })))
    .map(a => {
      const k = a.look, out = Object.assign({}, a, { note: k.note || '', pick: { bg: k.bg || '', fx: k.fx || '', color: Number.isInteger(k.color) ? k.color : -1 } }); delete out.look;
      if (SWATCHES[k.color]) [out.accent, out.accent2] = SWATCHES[k.color];
      if (k.fx) out.fx = k.fx;
      const own = k.bg === 'upload' ? (withMedia ? dataUrl(media(a.id, 'bg')) : '') : PRESETS[k.bg];
      if (own) { out.bg = own; delete out.bgPos; delete out.credit; if (k.bg === 'cosmic') { out.bgPos = '0% 50%'; out.credit = BASE[0].credit; } }
      if (a.custom && withMedia) { const av = dataUrl(media(a.id, 'av')); if (av) { out.icon = av; out.hero = av; out.avatar = true; } }
      return out;
    });
  const order = store.get('order') || [], at = a => { const i = order.indexOf(a.id); return i < 0 ? 999 : i; };
  return list.sort((x, y) => at(x) - at(y));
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
  const wc = w.webContents, waiting = () => /\/loading\.html/.test(wc.getURL());
  wc.setWindowOpenHandler(({ url }) => /^https?:/i.test(url) ? { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: ICON, width: 1000, height: 720 } } : { action: 'deny' });
  wc.on('will-navigate', (e, url) => { if (!/^(https?:|file:)/i.test(url)) e.preventDefault(); });
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return; const k = i.key;
    if (k === 'F11') { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); }
    else if (k === 'F5' || (i.control && !i.shift && k.toLowerCase() === 'r')) { if (waiting()) wc.loadURL(a.url); else wc.reload(); e.preventDefault(); }
    else if (i.control && i.shift && k.toLowerCase() === 'r') { if (waiting()) wc.loadURL(a.url); else wc.reloadIgnoringCache(); e.preventDefault(); }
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
/* Thu launcher xuống taskbar. Chỉ gọi SAU khi cửa sổ web đã hiện và được focus: thu sớm hơn thì màn hình bị trống,
   và Windows có thể đẩy cửa sổ web ra phía sau các chương trình khác. */
function tuck(w) {
  setTimeout(() => {
    if (!store.get('minimizeOnPlay') || !main || main.isDestroyed() || !main.isVisible() || main.isMinimized() || w.isDestroyed()) return;
    main.minimize();
  }, 220);
}
function launchApp(id) {
  const a = apps().find(x => x.id === id); if (!a) return false;
  const ex = appWins.get(id); if (ex && !ex.isDestroyed()) { if (ex.isMinimized()) ex.restore(); ex.show(); ex.focus(); tuck(ex); return true; }
  const ses = session.fromPartition('persist:app-' + id); setupSession(ses);
  const b = store.get('bounds')[id] || {};
  const w = new BrowserWindow({ width: b.width || 1280, height: b.height || 800, x: b.x, y: b.y, minWidth: 720, minHeight: 480, title: a.name, icon: a.custom && fs.existsSync(media(id, 'av')) ? nativeImage.createFromPath(media(id, 'av')) : ICON, autoHideMenuBar: true, backgroundColor: '#0b0920', show: false,
    webPreferences: { partition: 'persist:app-' + id, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false } });
  w.removeMenu(); hookWindow(w, a); if (b.max) w.maximize();
  const saveB = () => { if (w.isDestroyed() || w.isFullScreen()) return; const bb = store.get('bounds'); bb[id] = Object.assign(w.isMaximized() ? { max: true } : { max: false }, w.isMaximized() ? (bb[id] || {}) : w.getBounds()); store.set('bounds', bb); };
  w.on('close', saveB);
  w.on('closed', () => { addTime(id); since.delete(id); appWins.delete(id); broadcastRunning(); if (!appWins.size && closedByUser && !tray && main && !main.isDestroyed()) { main.destroy(); app.quit(); return; } if (!appWins.size && main && !main.isDestroyed() && !closedByUser && store.get('minimizeOnPlay')) { main.restore(); main.show(); main.focus(); } });
  appWins.set(id, w); since.set(id, Date.now()); broadcastRunning();
  // hiện màn chờ ngay, rồi mới tải trang web
  let started = false; const wc = w.webContents;
  const start = () => { if (started || w.isDestroyed()) return; started = true; w.show(); w.focus(); tuck(w); wc.loadURL(a.url).catch(() => { }); };
  const forget = () => { if (/\/loading\.html/.test(wc.getURL())) return; wc.navigationHistory.clear(); wc.removeListener('did-finish-load', forget); };
  wc.on('did-finish-load', forget);      // Alt+← không quay về màn chờ
  w.once('ready-to-show', start); setTimeout(start, 1200);
  const av = media(id, 'av'), icon = a.custom ? (fs.existsSync(av) ? pathToFileURL(av).href : '') : a.icon;
  w.loadFile(path.join(__dirname, 'ui', 'loading.html'), { query: { name: a.name, icon: icon || '', c1: a.accent, c2: a.accent2 || a.accent } }).catch(() => { });
  return true;
}

/* ---------------- IPC ---------------- */
ipcMain.handle('state', () => ({ apps: apps(true), presets: PRESETS, swatches: SWATCHES, maxCustom: MAX_CUSTOM, stats: store.get('stats') || {}, version: app.getVersion(), electron: process.versions.electron, settings: store.all(), running: [...appWins.keys()], upd: updater.get(), platform: process.platform, packaged: app.isPackaged }));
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
/* thêm / sửa web. data.avatar: undefined = giữ, null = bỏ, data URL = ảnh mới. data.bg: undefined = giữ, '' = mặc định, khoá nền dựng sẵn, hoặc data URL */
ipcMain.handle('app:save', (_e, id, data) => {
  try {
    const d = data || {}, list = store.get('custom') || [], looks = store.get('looks') || {}; const builtin = BASE.some(a => a.id === id);
    let rec = builtin ? (looks[id] || {}) : list.find(c => c.id === id); const isNew = !id;
    if (!builtin) {
      if (!isNew && !rec) return { error: 'Không tìm thấy web này' };
      const n = String(d.name || '').trim().slice(0, 24); if (!n) return { error: 'Nhập tên cho web đã nha' };
      const raw = String(d.url || '').trim(); let u; try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch (e) { u = null; }
      if (!u || !/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return { error: 'Địa chỉ web chưa đúng (vd: beacons.ai/ten)' };
      if (isNew) { if (list.length >= MAX_CUSTOM) return { error: `Tối đa ${MAX_CUSTOM} web tự thêm` }; rec = { id: 'c' + Date.now() }; list.push(rec); id = rec.id; }
      rec.name = n; rec.url = u.href;
      if (d.avatar === null) dropMedia(id, 'av'); else if (d.avatar && !writeMedia(id, 'av', d.avatar)) return { error: 'Ảnh avatar không dùng được' };
    }
    rec.note = String(d.note || '').slice(0, 500);
    rec.fx = FXS.includes(d.fx) ? d.fx : '';
    rec.color = SWATCHES[d.color] ? d.color : -1;
    if (d.bg !== undefined) {
      if (String(d.bg).startsWith('data:')) { if (!writeMedia(id, 'bg', d.bg)) return { error: 'Ảnh nền không dùng được' }; rec.bg = 'upload'; }
      else { rec.bg = PRESETS[d.bg] ? d.bg : ''; dropMedia(id, 'bg'); }
    }
    if (builtin) { looks[id] = rec; store.set('looks', looks); } else store.set('custom', list);
    syncTray(); return { id };
  } catch (e) { log('save: ' + e.message); return { error: 'Không lưu được: ' + e.message }; }
});
ipcMain.handle('app:note', (_e, id, text) => {
  const note = String(text || '').slice(0, 500);
  if (BASE.some(a => a.id === id)) { const looks = store.get('looks') || {}; looks[id] = Object.assign(looks[id] || {}, { note }); store.set('looks', looks); return true; }
  const list = store.get('custom') || [], c = list.find(x => x.id === id); if (!c) return false; c.note = note; store.set('custom', list); return true;
});
ipcMain.handle('app:order', (_e, ids) => { const known = apps().map(a => a.id); store.set('order', (Array.isArray(ids) ? ids : []).filter(i => known.includes(i))); syncTray(); return true; });
ipcMain.handle('app:remove', async (_e, id) => {
  const list = store.get('custom') || []; if (!list.some(c => c.id === id)) return false;
  const w = appWins.get(id); if (w && !w.isDestroyed()) w.close();
  const ses = session.fromPartition('persist:app-' + id); await ses.clearStorageData(); await ses.clearCache();
  store.set('custom', list.filter(c => c.id !== id)); dropMedia(id, 'bg'); dropMedia(id, 'av'); const st = store.get('stats') || {}; delete st[id]; store.set('stats', st); syncTray(); return true;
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
  await js(`document.getElementById('addApp').click()`); await wait(900); await snap('5-new');
  await js(`(async()=>{const c=document.createElement('canvas');c.width=c.height=300;const g=c.getContext('2d');g.fillStyle='#0ea5e9';g.fillRect(0,0,300,300);g.fillStyle='#fff';g.beginPath();g.arc(150,150,80,0,7);g.fill();const f=new File([await new Promise(r=>c.toBlob(r))],'a.png',{type:'image/png'});await pickImage(f,'avatar');
    document.getElementById('eName').value='Beacons';document.getElementById('eUrl').value='beacons.ai/x';document.getElementById('eNote').value='Nhớ cập nhật link mỗi tuần.';document.querySelector('#eBg [data-bg=aurora]').click();document.querySelector('#eFx [data-fx=snow]').click()})()`); await wait(700); await snap('6-editor');
  await js(`document.getElementById('eSave').click()`); await wait(2200); await snap('7-added');
  await js(`(async()=>{const c=document.createElement('canvas');c.width=1600;c.height=900;const g=c.getContext('2d');g.fillStyle='#134e4a';g.fillRect(0,0,1600,900);g.fillStyle='#f59e0b';g.fillRect(900,150,500,500);document.getElementById('btnEdit').click();await pickImage(new File([await new Promise(r=>c.toBlob(r))],'b.png',{type:'image/png'}),'bg');document.getElementById('eSave').click()})()`); await wait(2200); await snap('8-upload');
  await js(`const n=document.getElementById('noteText');n.focus();n.value='Ghi chú sửa trực tiếp 123';n.dispatchEvent(new Event('input'));n.blur()`);
  await js(`document.querySelectorAll('#apps button')[0].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:60,clientY:130}))`); await wait(500); await snap('9-menu');
  await js(`document.body.click();document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}))`); await wait(700); await snap('10-palette');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));document.querySelectorAll('#apps button')[1].click()`); await wait(1800); await snap('11-shadow');
  await js(`document.getElementById('play').click()`); await wait(900); await snap('12-launch');
  app.exit(0);
}
