'use strict';
/* Tự cập nhật qua GitHub Releases (electron-updater).
   Phát hành bản mới: tăng "version" trong launcher/package.json → build → tạo Release trên GitHub, đính kèm
   SH-Launcher-Setup-<ver>.exe + latest.yml. Mọi launcher đã cài sẽ tự thấy bản mới, tải nền, bấm "Cập nhật" là xong
   (bộ cài riêng hiện ra, cài đè, mở lại launcher — KHÔNG phải chạy lại setup thủ công). */
const { app } = require('electron'); const fs = require('fs'); const path = require('path');
let cfg = { owner: '', repo: '' }; try { cfg = require('./update-config.json'); } catch (e) { }
let autoUpdater = null, send = () => { }, log = () => { }, started = false;
let st = { state: 'idle', version: app.getVersion(), percent: 0, message: '' };
const set = (o) => { st = Object.assign({}, st, { version: st.version }, o); send(st); };
const userCfg = () => path.join(app.getPath('userData'), 'update-config.json');   // repo nhập trong Cài đặt (ưu tiên hơn bản build)
function loadUser() { try { const j = JSON.parse(fs.readFileSync(userCfg(), 'utf8')); if (j.owner && j.repo) cfg = j; } catch (e) { } }
const repo = () => configured() ? cfg.owner + '/' + cfg.repo : '';
function setRepo(v) {
  const m = v.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '').match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(\.git)?$/);
  if (!m) return false;
  cfg = { owner: m[1], repo: m[2] }; try { fs.mkdirSync(path.dirname(userCfg()), { recursive: true }); fs.writeFileSync(userCfg(), JSON.stringify(cfg)); } catch (e) { return false; }
  if (autoUpdater) { autoUpdater.setFeedURL({ provider: 'github', owner: cfg.owner, repo: cfg.repo, releaseType: 'release' }); set({ state: 'idle', message: '' }); } else init(send, log);
  return true;
}
const configured = () => cfg.owner && cfg.repo && !/^YOUR_/i.test(cfg.owner);

function init(sendFn, logFn) {
  send = sendFn; log = logFn; loadUser();
  if (process.env.SHL_FAKE_UPDATE) { set({ state: 'idle' }); return; }
  if (!app.isPackaged) { set({ state: 'dev', message: 'Chế độ dev — không cập nhật' }); return; }
  if (!configured()) { set({ state: 'disabled', message: 'Chưa nhập GitHub repo (mở Cài đặt)' }); return; }
  try {
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.setFeedURL({ provider: 'github', owner: cfg.owner, repo: cfg.repo, releaseType: 'release' });
    autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = false; autoUpdater.autoRunAppAfterInstall = true;
    autoUpdater.disableDifferentialDownload = true; autoUpdater.allowPrerelease = false; autoUpdater.allowDowngrade = false;
    autoUpdater.logger = { info: m => log('[upd] ' + m), warn: m => log('[upd!] ' + m), error: m => log('[upd✗] ' + m), debug() { } };
    autoUpdater.on('checking-for-update', () => set({ state: 'checking', message: '' }));
    autoUpdater.on('update-available', i => set({ state: 'downloading', newVersion: i.version, percent: 0, message: '' }));
    autoUpdater.on('update-not-available', () => set({ state: 'none', message: '' }));
    autoUpdater.on('download-progress', p => set({ state: 'downloading', percent: Math.round(p.percent || 0), speed: p.bytesPerSecond | 0 }));
    autoUpdater.on('update-downloaded', i => set({ state: 'ready', newVersion: i.version, percent: 100 }));
    autoUpdater.on('error', e => { const m = String(e && e.message || e); log('[upd✗] ' + m); set(/404|No published versions|latest\.yml|Cannot find/i.test(m) ? { state: 'none', message: 'Chưa có bản phát hành nào' } : { state: 'error', message: 'Không kiểm tra được (kiểm tra mạng)' }); });
    started = true;
  } catch (e) { log('updater init: ' + e.message); set({ state: 'error', message: 'Lỗi bộ cập nhật' }); }
}
async function check() {
  if (process.env.SHL_FAKE_UPDATE) return fake();
  if (!started) return st;
  if (st.state === 'checking' || st.state === 'downloading' || st.state === 'ready') return st;
  try { await autoUpdater.checkForUpdates(); } catch (e) { log('check: ' + e.message); }
  return st;
}
function fake() { let p = 0; set({ state: 'checking' }); setTimeout(() => { set({ state: 'downloading', newVersion: '1.0.1', percent: 0 }); const t = setInterval(() => { p += 9; if (p >= 100) { clearInterval(t); set({ state: 'ready', newVersion: '1.0.1', percent: 100 }); } else set({ percent: p }); }, 250); }, 700); }
function install() { if (process.env.SHL_FAKE_UPDATE) return false; if (autoUpdater && st.state === 'ready') { autoUpdater.quitAndInstall(false, true); return true; } return false; }
module.exports = { init, check, install, get: () => st, configured, repo, setRepo };
