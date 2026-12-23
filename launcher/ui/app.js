'use strict';
const $ = id => document.getElementById(id); let S = null, cur = 0, layer = 0, running = [], upd = { state: 'idle' }, noneT = 0;
const win = $('win');
const toast = (m, ms = 3200) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); };

function renderApps() {
  const box = $('apps'); box.innerHTML = '';
  S.apps.forEach((a, i) => {
    const b = document.createElement('button'); b.title = a.name; b.setAttribute('aria-label', a.name); b.className = (i === cur ? 'on ' : '') + (running.includes(a.id) ? 'running' : '');
    b.innerHTML = `<img src="${a.icon}" alt="${a.name}"><i class="run"></i>`; b.onclick = () => select(i); box.appendChild(b);
  });
}
function select(i, first) {
  cur = i; const a = S.apps[i]; win.style.setProperty('--a', a.accent); win.style.setProperty('--a2', a.accent2 || a.accent);
  const next = $(layer ? 'bgA' : 'bgB'), old = $(layer ? 'bgB' : 'bgA'); layer ^= 1;
  next.style.backgroundImage = `url(${a.bg})`; next.classList.add('on'); if (!first) old.classList.remove('on');
  const info = $('info'); const clone = info.cloneNode(true); info.replaceWith(clone);        // chạy lại hiệu ứng xuất hiện
  $('aTag').textContent = a.tag || ''; $('aName').textContent = a.name; $('aDesc').textContent = a.desc || ''; $('play').onclick = () => play(a.id);
  renderApps(); renderRun();
}
function renderRun() {
  const a = S.apps[cur], on = running.includes(a.id);
  $('play').querySelector('span').textContent = on ? 'Mở lại' : 'Play'; $('runInfo').textContent = on ? 'Đang chạy' : '';
  document.querySelectorAll('#apps button').forEach((b, i) => b.classList.toggle('running', running.includes(S.apps[i].id)));
}
async function play(id) { const ok = await shl.play(id); if (!ok) toast('Không mở được app'); }

/* ---------- cập nhật ---------- */
function renderUpd() {
  const b = $('btnUpdate'), t = $('updTxt'), pb = $('pbar'), pf = $('pfill'); b.classList.remove('go'); b.disabled = false; pb.classList.remove('on'); clearTimeout(noneT);
  switch (upd.state) {
    case 'checking': t.textContent = 'Đang kiểm tra…'; b.disabled = true; break;
    case 'downloading': t.textContent = `Đang tải v${upd.newVersion || ''} — ${upd.percent | 0}%`; b.disabled = true; pb.classList.add('on'); pf.style.width = (upd.percent | 0) + '%'; break;
    case 'ready': t.textContent = `Cập nhật v${upd.newVersion || ''} & khởi động lại`; b.classList.add('go'); break;
    case 'none': t.textContent = upd.message || 'Đã là bản mới nhất ✓'; noneT = setTimeout(() => { t.textContent = 'Check for update'; }, 5000); break;
    case 'error': t.textContent = upd.message || 'Lỗi cập nhật'; noneT = setTimeout(() => { t.textContent = 'Check for update'; }, 6000); break;
    case 'dev': case 'disabled': t.textContent = 'Check for update'; break;
    default: t.textContent = 'Check for update';
  }
}
$('btnUpdate').onclick = async () => {
  if (upd.state === 'ready') { toast('Đang mở bộ cài để cập nhật…'); await shl.installUpdate(); return; }
  if (upd.state === 'dev' || upd.state === 'disabled') { toast(upd.message || 'Cập nhật chưa sẵn sàng', 4500); return; }
  const r = await shl.checkUpdate(); if (r && r.state === 'none') { upd = r; renderUpd(); }
};

/* ---------- cài đặt ---------- */
function openSettings() {
  const s = S.settings; $('sAuto').checked = !!s.autoStart; $('sUpd').checked = !!s.autoUpdate; $('sMin').checked = !!s.minimizeOnPlay;
  const L = $('clearList'); L.innerHTML = ''; S.apps.forEach(a => { const r = document.createElement('div'); r.className = 'crow'; r.innerHTML = `<img src="${a.icon}" alt=""><span>${a.name}</span>`; const b = document.createElement('button'); b.textContent = 'Xoá & đăng xuất'; b.onclick = async () => { await shl.clearData(a.id); toast(`Đã xoá dữ liệu của ${a.name}`); }; r.appendChild(b); L.appendChild(r); });
  $('sRepo').value = S.repo || ''; $('about').textContent = `SH Launcher v${S.version} · Electron ${S.electron}`; $('modal').classList.add('on');
}
$('btnSettings').onclick = openSettings; $('closeSettings').onclick = () => $('modal').classList.remove('on'); $('modal').onclick = e => { if (e.target === $('modal')) $('modal').classList.remove('on'); };
[['sAuto', 'autoStart'], ['sUpd', 'autoUpdate'], ['sMin', 'minimizeOnPlay']].forEach(([id, k]) => { $(id).onchange = async e => { S.settings[k] = e.target.checked; await shl.set(k, e.target.checked); }; });
$('sRepoSave').onclick = async () => { const v = $('sRepo').value.trim(); if (await shl.setRepo(v)) { S = await shl.state(); upd = S.upd; renderUpd(); $('sRepo').value = S.repo; toast('Đã lưu nguồn cập nhật'); } else toast('Sai định dạng. Ví dụ: tencuaban/sh-launcher'); };
$('sLogs').onclick = () => shl.openLogs(); $('sUninst').onclick = () => shl.uninstall();
$('wMin').onclick = () => shl.minimize(); $('wClose').onclick = () => shl.close();
document.addEventListener('keydown', e => {
  if ($('modal').classList.contains('on')) { if (e.key === 'Escape') $('modal').classList.remove('on'); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') select((cur + 1) % S.apps.length); else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') select((cur - 1 + S.apps.length) % S.apps.length); else if (e.key === 'Enter') play(S.apps[cur].id);
});
document.addEventListener('contextmenu', e => e.preventDefault());

(async () => {
  S = await shl.state(); running = S.running || []; upd = S.upd || upd; $('ver').textContent = 'Version ' + S.version;
  select(0, true); renderUpd();
  shl.onUpdate(s => { upd = s; renderUpd(); if (s.state === 'ready') toast(`Có bản mới v${s.newVersion} — bấm “Cập nhật” ở thanh dưới`, 6000); });
  shl.onRunning(r => { running = r; renderRun(); });
})();
