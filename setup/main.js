'use strict';
/* SH Launcher Setup — BỘ CÀI RIÊNG (giao diện theo ảnh phác thảo: nền P_SY + thanh tiến trình sọc đỏ).
   Cách hoạt động: bộ cài là một app Electron; chính bộ chạy của nó (Electron runtime) được chép sang thư mục cài đặt,
   thay app.asar bằng app.asar của launcher (nằm trong resources/payload). Không dùng trình cài mặc định của NSIS.
   Chế độ:  (không tham số) cài mới · --updated  (do bộ tự cập nhật gọi: cài đè + mở lại launcher) · /S  cài im lặng · /D=<thư mục>.    */
process.noAsar = true;                 // tắt xử lý .asar của fs để chép file .asar như file thường
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path'); const fs = require('fs'); const os = require('os'); const { execFile, spawn } = require('child_process');
const args = process.argv.slice(1);
const SILENT = args.some(a => /^\/S$/i.test(a)), UPDATE = args.includes('--updated'), FORCE = args.includes('--force-run');
const IS_WIN = process.platform === 'win32';
const REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SHLauncher';
const PAYLOAD = app.isPackaged ? path.join(process.resourcesPath, 'payload') : path.join(__dirname, 'payload');
const RUNTIME = path.dirname(process.execPath), EXE_SRC = path.basename(process.execPath);
const EXE_DST = 'SH Launcher.exe';
let meta = { version: '1.0.0' }; try { meta = JSON.parse(fs.readFileSync(path.join(PAYLOAD, 'meta.json'), 'utf8')); } catch (e) { }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (cmd, a) => new Promise(res => execFile(cmd, a, { windowsHide: true }, (e, out) => res(e ? null : String(out))));
let win = null, busy = false, lastP = { pct: 0, text: '' };
/* nhật ký để tìm lỗi: %TEMP%\SHLauncher-setup.log */
const LOG = path.join(os.tmpdir(), 'SHLauncher-setup.log');
const log = m => { try { fs.appendFileSync(LOG, new Date().toISOString() + ' ' + m + '\n'); } catch (e) { } };
log('--- start v' + meta.version + ' args=' + args.join(' ') + ' ' + os.release());
process.on('uncaughtException', e => { log('crash: ' + (e && e.stack || e)); try { require('electron').dialog.showErrorBox('SH Launcher Setup', String(e && e.message || e) + '\n\nLog: ' + LOG); } catch (_) { } app.exit(1); });
app.disableHardwareAcceleration();   // bộ cài không cần GPU; tránh cửa sổ không hiện trên card đồ hoạ cũ

function send(pct, text, extra) { lastP = Object.assign({ pct, text }, extra || {}); if (win && !win.isDestroyed()) win.webContents.send('progress', lastP); }
function defaultDir() { return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Programs', 'SH Launcher'); }
const stateFile = () => path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'SHLauncher', 'install.json');
async function targetDir() {
  const d = args.find(a => /^\/D=/i.test(a));
  if (d) { let p = d.slice(3).replace(/^"|"$/g, ''); // không cài thẳng vào thư mục đang có file khác (gỡ cài đặt sẽ xoá cả thư mục)
    try { if (fs.readdirSync(p).length && !fs.existsSync(path.join(p, EXE_DST))) p = path.join(p, 'SH Launcher'); } catch (e) { } return p; }
  if (process.env.SHL_DEST) return process.env.SHL_DEST;
  // vị trí đã cài lần trước (đọc từ file UTF-8 để tên người dùng có dấu không bị hỏng)
  try { const j = JSON.parse(fs.readFileSync(stateFile(), 'utf8')); if (j.dir && fs.existsSync(path.join(j.dir, EXE_DST))) return j.dir; } catch (e) { }
  return defaultDir();
}

/* liệt kê file cần chép (bỏ app.asar của chính bộ cài + payload) */
function walk(dir, rel, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name, low = r.toLowerCase();
    if (low === 'resources/app.asar' || low === 'resources/payload' || low === 'resources/app-update.yml') continue;
    if (e.isDirectory()) walk(path.join(dir, e.name), r, out); else if (e.isFile()) out.push({ rel: r, abs: path.join(dir, e.name), size: fs.statSync(path.join(dir, e.name)).size });
  }
  return out;
}
async function withRetry(fn, what) {            // file có thể đang bị launcher cũ khoá (khi cập nhật) → thử lại tối đa ~40 giây
  for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i < 80 && /EBUSY|EPERM|EACCES|ETXTBSY|EMFILE/.test(e.code || '')) { await sleep(500); continue; } e.message = (what || '') + ': ' + e.message; throw e; } }
}
function copyStream(src, dst, mode, onBytes) {
  return new Promise((res, rej) => {
    const rs = fs.createReadStream(src), ws = fs.createWriteStream(dst);
    rs.on('data', c => onBytes(c.length)); rs.on('error', rej); ws.on('error', rej); ws.on('finish', () => { try { fs.chmodSync(dst, mode); } catch (e) { } res(); }); rs.pipe(ws);
  });
}
async function copyFileP(f, dstRoot, destRel, onBytes) {
  const dst = path.join(dstRoot, destRel); fs.mkdirSync(path.dirname(dst), { recursive: true });
  const st = fs.statSync(f.abs);
  if (f.size < 4 * 1024 * 1024) { await withRetry(() => fs.promises.copyFile(f.abs, dst), destRel); onBytes(f.size); }
  else await withRetry(() => copyStream(f.abs, dst, st.mode, onBytes), destRel);
}

async function install() {
  const dest = await targetDir();
  send(1, UPDATE ? 'Đang chuẩn bị cập nhật…' : 'Đang chuẩn bị…');
  if (process.env.SHL_DEMO) { for (let p = 0; p <= 100; p += 2) { send(p, p < 100 ? 'Đang chép tệp…' : 'Hoàn tất'); await sleep(60); } return dest; }
  const files = walk(RUNTIME, '', []); if (!files.length) throw new Error('Không đọc được thành phần cài đặt');
  const payAsar = path.join(PAYLOAD, 'launcher.pak'); if (!fs.existsSync(payAsar)) throw new Error('Thiếu gói launcher (payload)');
  const extra = [{ rel: 'resources/app.asar', abs: payAsar, size: fs.statSync(payAsar).size }];
  const ymlSrc = path.join(PAYLOAD, 'app-update.yml'); if (fs.existsSync(ymlSrc)) extra.push({ rel: 'resources/app-update.yml', abs: ymlSrc, size: fs.statSync(ymlSrc).size });
  const all = files.concat(extra), total = all.reduce((s, f) => s + f.size, 0) || 1; let done = 0, lastT = 0;
  fs.mkdirSync(dest, { recursive: true });
  try { fs.rmSync(path.join(dest, 'resources', 'app.asar.unpacked'), { recursive: true, force: true }); } catch (e) { log('dọn file cũ: ' + e.message); }   // rác của bản 1.0.1/1.1.0
  const tick = n => { done += n; const t = Date.now(); if (t - lastT > 40) { lastT = t; send(Math.min(93, Math.floor(done / total * 93)), UPDATE ? 'Đang cập nhật tệp…' : 'Đang chép tệp…'); } };
  // chép app.asar mới SAU CÙNG nếu đang cập nhật (launcher cũ thoát hẳn rồi mới ghi)
  for (const f of files) await copyFileP(f, dest, f.rel === EXE_SRC ? EXE_DST : f.rel, tick);
  for (const f of extra) await copyFileP(f, dest, f.rel, tick);
  send(94, 'Đang tạo lối tắt…');
  if (IS_WIN && !process.env.SHL_NOREG) {
    const exe = path.join(dest, EXE_DST);
    const desk = path.join(app.getPath('desktop'), 'SH Launcher.lnk'), start = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'SH Launcher.lnk');
    for (const l of [desk, start]) { try { fs.mkdirSync(path.dirname(l), { recursive: true }); shell.writeShortcutLink(l, 'create', { target: exe, cwd: dest, icon: exe, iconIndex: 0, description: 'SH Launcher', appUserModelId: 'com.psy.shlauncher' }); } catch (e) { } }
    send(97, 'Đang đăng ký ứng dụng…');
    const add = (n, v, t = 'REG_SZ') => run('reg', ['add', REG_KEY, '/v', n, '/t', t, '/d', String(v), '/f']);
    await add('DisplayName', 'SH Launcher'); await add('DisplayVersion', meta.version); await add('Publisher', 'P_SY'); await add('InstallLocation', dest);
    await add('DisplayIcon', exe); await add('UninstallString', `"${exe}" --uninstall`); await add('NoModify', 1, 'REG_DWORD'); await add('NoRepair', 1, 'REG_DWORD');
    await add('EstimatedSize', Math.round(total / 1024), 'REG_DWORD');
  }
  if (!process.env.SHL_NOREG) { try { fs.mkdirSync(path.dirname(stateFile()), { recursive: true }); fs.writeFileSync(stateFile(), JSON.stringify({ dir: dest, version: meta.version })); } catch (e) { } }
  send(100, 'Hoàn tất');
  return dest;
}
function launch(dest) {
  if (process.env.SHL_NOLAUNCH) return;
  const env = Object.assign({}, process.env); delete env.ELECTRON_RUN_AS_NODE; for (const k of Object.keys(env)) if (/^PORTABLE_EXECUTABLE/i.test(k)) delete env[k];
  try { spawn(path.join(dest, EXE_DST), [], { detached: true, stdio: 'ignore', cwd: dest, env }).unref(); } catch (e) { }
}
async function go() {
  if (busy) return; busy = true;
  try {
    const dest = await install(); send(100, UPDATE ? 'Cập nhật xong — đang mở SH Launcher…' : 'Cài đặt xong — đang mở SH Launcher…', { done: true });
    if (!(SILENT && !FORCE) && !(UPDATE && !FORCE && !win)) launch(dest);
    await sleep(SILENT ? 0 : 1600); app.exit(0);
  } catch (e) { log('install error: ' + (e.stack || e)); busy = false; send(lastP.pct, 'Lỗi: ' + e.message, { error: true }); if (SILENT) app.exit(1); }
}

app.on('second-instance', () => { if (win && !win.isDestroyed()) { win.show(); win.focus(); } });
if (!app.requestSingleInstanceLock()) { log('một bộ cài khác đang chạy'); app.whenReady().then(() => { require('electron').dialog.showErrorBox('SH Launcher Setup', 'Bộ cài đang chạy rồi. Nếu không thấy cửa sổ, mở Task Manager, tắt "SH Launcher Setup" rồi chạy lại.'); app.exit(0); }); } else app.whenReady().then(async () => {
  log('ready');
  if (SILENT) { await go(); return; }
  win = new BrowserWindow({ width: 960, height: 540, useContentSize: true, frame: false, resizable: false, maximizable: false, minimizable: true, fullscreenable: false, show: false, center: true, backgroundColor: '#190608', title: 'SH Launcher Setup', icon: path.join(__dirname, 'ui', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.removeMenu(); win.loadFile(path.join(__dirname, 'ui', 'setup.html')); win.once('ready-to-show', () => { log('window shown'); win.show(); });
  setTimeout(() => { if (win && !win.isDestroyed() && !win.isVisible()) { log('ép hiện cửa sổ'); win.show(); } }, 3000);
  win.webContents.on('render-process-gone', (_e, d) => log('renderer gone: ' + d.reason));
  win.webContents.on('did-fail-load', (_e, c, d) => log('load fail: ' + c + ' ' + d));
  win.webContents.on('console-message', (e, ...a) => console.log('[page]', ...a.map(x => (x && x.message) || x))); win.webContents.on('preload-error', (e, p, err) => console.log('[preload-error]', err && err.message)); let started = false; const begin = () => { if (!started) { started = true; go(); } }; setTimeout(begin, 6000);   // giao diện lỗi vẫn cài tiếp
  win.webContents.on('did-finish-load', () => { win.webContents.send('init', { version: meta.version, update: UPDATE }); setTimeout(begin, 500); if (process.env.SHL_SHOT) shot(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
});
ipcMain.on('retry', () => go());
ipcMain.on('close', () => { if (!busy) app.exit(0); });
ipcMain.on('min', () => { if (win) win.minimize(); });
async function shot() { const out = process.env.SHL_SHOT; for (const ms of [1500, 1200]) { await sleep(ms); const t = await win.webContents.executeJavaScript("document.getElementById('pc').textContent+'|'+document.getElementById('st').textContent"); console.log('UI says', t); const img = await win.webContents.capturePage(); fs.writeFileSync(`${out}-${lastP.pct}.png`, img.toPNG()); } }
