'use strict';
const $ = id => document.getElementById(id); let S = null, cur = 0, layer = 0, running = [], upd = { state: 'idle' }, noneT = 0;
const win = $('win');
const toast = (m, ms = 3200) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); };

function renderApps() {
  const box = $('apps'); box.innerHTML = '';
  S.apps.forEach((a, i) => {
    const b = document.createElement('button'); b.title = a.name; b.setAttribute('aria-label', a.name); b.className = (i === cur ? 'on ' : '') + (running.includes(a.id) ? 'running' : '');
    if (a.icon) b.innerHTML = `<img src="${a.icon}" alt=""><i class="run"></i>`;
    else { const l = document.createElement('span'); l.className = 'ltr'; l.textContent = a.name[0].toUpperCase(); l.style.setProperty('--c1', a.accent); l.style.setProperty('--c2', a.accent2); b.append(l, Object.assign(document.createElement('i'), { className: 'run' })); } b.onclick = () => select(i); box.appendChild(b);
  });
}
function select(i, first) {
  cur = i; const a = S.apps[i]; win.style.setProperty('--a', a.accent); win.style.setProperty('--a2', a.accent2 || a.accent);
  const next = $(layer ? 'bgA' : 'bgB'), old = $(layer ? 'bgB' : 'bgA'); layer ^= 1;
  next.style.backgroundImage = `url(${a.bg})`; next.style.backgroundPosition = a.bgPos || 'center'; next.classList.add('on'); if (!first) old.classList.remove('on');
  const info = $('info'); const clone = info.cloneNode(true); info.replaceWith(clone);        // chạy lại hiệu ứng xuất hiện
  $('aTag').textContent = a.tag || ''; $('aName').textContent = a.name; $('aDesc').textContent = a.desc || ''; $('play').onclick = () => play(a.id);
  $('aName').classList.toggle('long', a.name.length > 8);
  $('hero').classList.toggle('on', !!a.hero); if (a.hero) $('heroImg').src = a.hero; $('credit').textContent = a.credit || '';
  $('btnFortune').onclick = fortune; $('btnShots').onclick = () => shl.openShots();
  FX.set(a.fx || 'stars', a.accent2); renderApps(); renderRun(); renderStat(); ping(a.id);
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
  const L = $('clearList'); L.innerHTML = ''; S.apps.forEach(a => { const r = document.createElement('div'); r.className = 'crow'; r.innerHTML = a.icon ? `<img src="${a.icon}" alt=""><span></span>` : '<span></span>'; r.querySelector('span').textContent = a.name;
    if (a.custom) { const x = document.createElement('button'); x.textContent = 'Gỡ web'; x.onclick = async () => { await shl.removeApp(a.id); await reload(0); openSettings(); }; r.appendChild(x); } const b = document.createElement('button'); b.textContent = 'Xoá & đăng xuất'; b.onclick = async () => { await shl.clearData(a.id); toast(`Đã xoá dữ liệu của ${a.name}`); }; r.appendChild(b); L.appendChild(r); });
  $('sTray').checked = !!s.tray; $('sFx').checked = !!s.fx; $('about').textContent = `SH Launcher v${S.version} · Electron ${S.electron}`; $('modal').classList.add('on');
}
$('btnSettings').onclick = openSettings; $('closeSettings').onclick = () => $('modal').classList.remove('on'); $('modal').onclick = e => { if (e.target === $('modal')) $('modal').classList.remove('on'); };
[['sTray', 'tray'], ['sFx', 'fx'], ['sAuto', 'autoStart'], ['sUpd', 'autoUpdate'], ['sMin', 'minimizeOnPlay']].forEach(([id, k]) => { $(id).onchange = async e => { S.settings[k] = e.target.checked; if (k === 'fx') FX.enable(e.target.checked); await shl.set(k, e.target.checked); }; });
$('sLogs').onclick = () => shl.openLogs(); $('sUninst').onclick = () => shl.uninstall();
$('wMin').onclick = () => shl.minimize(); $('wClose').onclick = () => shl.close();
document.addEventListener('keydown', e => {
  const open = [...document.querySelectorAll('#modal.on,.ov.on')];
  if (open.length) { if (e.key === 'Escape') open.forEach(o => o.classList.remove('on')); else if (e.key === 'Enter' && $('adder').classList.contains('on')) $('addOk').click(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') select((cur + 1) % S.apps.length); else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') select((cur - 1 + S.apps.length) % S.apps.length); else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') play(S.apps[cur].id); else if (+e.key >= 1 && +e.key <= S.apps.length) select(+e.key - 1);
});

/* ---------- giờ chơi, trạng thái web, đồng hồ ---------- */
function renderStat() {
  const st = (S.stats || {})[S.apps[cur].id]; if (!st) { $('stat').textContent = '⏱ Chưa mở lần nào'; return; }
  const h = Math.floor(st.sec / 3600), m = Math.floor(st.sec % 3600 / 60), d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(st.last).setHours(0, 0, 0, 0)) / 864e5);
  $('stat').textContent = `⏱ ${h ? h + ' giờ ' : ''}${m} phút · ${d <= 0 ? 'hôm nay' : d === 1 ? 'hôm qua' : d + ' ngày trước'}`;
}
async function ping(id) {
  const n = $('net'); n.className = ''; n.textContent = 'Đang kiểm tra…'; const ms = await shl.ping(id); if (S.apps[cur].id !== id) return;
  const el = $('net'); el.className = ms < 0 ? 'bad' : 'ok'; el.textContent = ms < 0 ? 'Không kết nối được' : `Online · ${ms} ms`;
}
function clock() {
  const d = new Date(), h = d.getHours(); $('cTime').textContent = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
  $('cHello').textContent = (h < 5 ? 'Khuya rồi, ngủ sớm nha 🌙' : h < 11 ? 'Chào buổi sáng ☀️' : h < 14 ? 'Chào buổi trưa 🍜' : h < 18 ? 'Chào buổi chiều ⛅' : 'Chào buổi tối ✨') + ' · ' + d.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' });
}
clock(); setInterval(clock, 5000); setInterval(() => { if (!document.hidden && S) ping(S.apps[cur].id); }, 60000);

/* ---------- bói vui: mỗi ngày một quẻ ---------- */
const RANKS = [['Đại cát', 5, 'Hôm nay quay gacha dễ ra đồ vàng. Thử vận may đi!'], ['Cát', 4, 'Vào trận là thắng, rủ bạn PvP thôi.'], ['Trung cát', 4, 'Hợp để cày cốt truyện và khám phá map.'], ['Tiểu cát', 3, 'Một ngày ổn áp. Nghe một bài nhạc rồi chơi tiếp.'], ['Bình', 3, 'Không có gì bất ngờ, thích hợp xem một tập anime.'], ['Hơi xui', 2, 'Giữ tide lại, đừng quay vội. Uống nước đã.'], ['Siêu cấp may mắn', 5, 'Vũ trụ đang đứng về phía bạn 🌌']];
const COLOR = ['đỏ', 'tím', 'xanh dương', 'hồng', 'vàng', 'trắng', 'đen'];
function fortune() {
  const d = new Date(), seed = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate(); let salt = +localStorage.getItem('salt') || 0;
  if (!salt) { salt = 1 + Math.floor(Math.random() * 1e5); localStorage.setItem('salt', salt); }
  const r = n => { const x = Math.sin(seed * 9.73 + salt * 0.371 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
  const f = RANKS[Math.floor(r(1) * RANKS.length)];
  $('fRank').textContent = f[0]; $('fStars').textContent = '★'.repeat(f[1]) + '☆'.repeat(5 - f[1]); $('fText').textContent = f[2];
  $('fLuck').textContent = `Số may mắn ${Math.floor(r(2) * 99) + 1} · Màu may mắn: ${COLOR[Math.floor(r(3) * COLOR.length)]}`; $('fortune').classList.add('on');
}
$('fortuneOk').onclick = () => $('fortune').classList.remove('on');

/* ---------- thêm web, có gì mới ---------- */
async function reload(i) { const fresh = await shl.state(); S = fresh; select(Math.min(i, S.apps.length - 1)); }
$('addApp').onclick = () => { $('nName').value = ''; $('nUrl').value = ''; $('adder').classList.add('on'); $('nName').focus(); };
$('addCancel').onclick = () => $('adder').classList.remove('on');
$('addOk').onclick = async () => { if (await shl.addApp($('nName').value, $('nUrl').value)) { $('adder').classList.remove('on'); await reload(99); toast('Đã thêm web'); } else toast('Cần tên và địa chỉ hợp lệ (tối đa 4 web tự thêm)'); };
$('sNews').onclick = () => { $('modal').classList.remove('on'); $('news').classList.add('on'); };
$('newsOk').onclick = () => { $('news').classList.remove('on'); localStorage.setItem('seen', S.version); };

/* ---------- hiệu ứng: sao băng / cánh hoa + chòm sao, nền lệch theo chuột ---------- */
const FX = (() => {
  const c = $('fx'), g = c.getContext('2d'); c.width = 1120; c.height = 525; let kind = 'stars', col = '#fff', on = true, P = [], raf = 0, shoot = null, last = 0;
  const R = (a, b) => a + Math.random() * (b - a);
  function seed() { P = Array.from({ length: kind === 'petals' ? 56 : 90 }, (_, i) => ({ x: R(0, 1120), y: R(0, 525), r: R(.6, 2.2), t: R(0, 6.3), vx: R(-9, 9), vy: R(-7, 7), petal: kind === 'petals' && i < 22 })); shoot = null; }
  function frame(now) {
    raf = requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000 || .016); if (now - last < 30) return; last = now; g.clearRect(0, 0, 1120, 525);
    if (kind === 'petals') {
      const dots = P.filter(p => !p.petal);
      for (const p of dots) { p.x = (p.x + p.vx * dt + 1120) % 1120; p.y = (p.y + p.vy * dt + 525) % 525; g.fillStyle = 'rgba(200,180,255,.8)'; g.fillRect(p.x - 1, p.y - 1, 2.4, 2.4); }
      g.lineWidth = 1; for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) { const d = Math.hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y); if (d < 120) { g.strokeStyle = `rgba(170,140,255,${.28 * (1 - d / 120)})`; g.beginPath(); g.moveTo(dots[i].x, dots[i].y); g.lineTo(dots[j].x, dots[j].y); g.stroke(); } }
      for (const p of P) if (p.petal) { p.t += dt * 2; p.y += (18 + p.r * 10) * dt; p.x += (Math.sin(p.t) * 22 + 10) * dt; if (p.y > 535) { p.y = -10; p.x = R(0, 1120); } g.save(); g.translate(p.x, p.y); g.rotate(p.t * .7); g.fillStyle = 'rgba(255,170,205,.85)'; g.beginPath(); g.ellipse(0, 0, 3 + p.r * 2, 1.5 + p.r, 0, 0, 7); g.fill(); g.restore(); }
    } else {
      for (const p of P) { p.t += dt * (1 + p.r); p.x = (p.x + p.vx * dt * .4 + 1120) % 1120; g.globalAlpha = .25 + .65 * Math.abs(Math.sin(p.t)); g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, p.r * .8, 0, 7); g.fill(); }
      g.globalAlpha = 1; if (!shoot && Math.random() < dt / 3) shoot = { x: R(300, 1100), y: R(10, 160), l: 1 };
      if (shoot) { const s = shoot; s.x -= 520 * dt; s.y += 230 * dt; s.l -= dt * 1.1; const gr = g.createLinearGradient(s.x, s.y, s.x + 110, s.y - 49); gr.addColorStop(0, `rgba(255,230,180,${Math.max(0, s.l)})`); gr.addColorStop(1, 'rgba(255,230,180,0)'); g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x + 110, s.y - 49); g.stroke(); if (s.l <= 0) shoot = null; }
    }
  }
  function run() { cancelAnimationFrame(raf); g.clearRect(0, 0, 1120, 525); if (on && !document.hidden) raf = requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', run);
  win.addEventListener('mousemove', e => { if (!on) return; const b = win.getBoundingClientRect(); win.style.setProperty('--px', ((e.clientX - b.left) / b.width - .5) * -9 + 'px'); win.style.setProperty('--py', ((e.clientY - b.top) / b.height - .5) * -7 + 'px'); });
  return { set(k, cl) { kind = k; col = cl; seed(); run(); }, enable(v) { on = v; win.classList.toggle('still', !v); if (!v) { win.style.removeProperty('--px'); win.style.removeProperty('--py'); } run(); } };
})();
document.addEventListener('contextmenu', e => e.preventDefault());

(async () => {
  S = await shl.state(); running = S.running || []; upd = S.upd || upd; $('ver').textContent = 'Version ' + S.version; FX.enable(S.settings.fx !== false);
  if (localStorage.getItem('seen') !== S.version) $('news').classList.add('on');
  select(0, true); renderUpd();
  shl.onUpdate(s => { upd = s; renderUpd(); if (s.state === 'ready') toast(`Có bản mới v${s.newVersion} — bấm “Cập nhật” ở thanh dưới`, 6000); });
  shl.onStats(st => { S.stats = st; renderStat(); });
  shl.onRunning(r => { running = r; renderRun(); });
})();
