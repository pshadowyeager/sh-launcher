'use strict';
const $ = id => document.getElementById(id); const win = $('win');
let S = null, cur = -1, layer = 0, running = [], upd = { state: 'idle' }, noneT = 0, busyLaunch = false;
const still = () => win.classList.contains('still');
const toast = (m, ms = 3000) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/* ---------- thanh app ---------- */
function renderApps() {
  const box = $('apps'); box.querySelectorAll('button').forEach(b => b.remove());
  S.apps.forEach((a, i) => {
    const b = el('button'); b.dataset.tip = a.name; b.setAttribute('aria-label', a.name);
    if (a.icon) { const im = el('img'); im.src = a.icon; im.alt = ''; im.draggable = false; b.appendChild(im); }
    else { const l = el('span', 'ltr', a.name[0].toUpperCase()); l.style.setProperty('--c1', a.accent); l.style.setProperty('--c2', a.accent2); b.appendChild(l); }
    b.appendChild(el('i', 'run')); b.dataset.id = a.id; b.draggable = true; b.style.setProperty('--n', i); b.onclick = () => select(i); box.appendChild(b);
  });
  markApps();
}
function markApps() {
  const list = [...$('apps').querySelectorAll('button')];
  list.forEach((b, i) => { b.classList.toggle('on', i === cur); b.classList.toggle('running', running.includes(S.apps[i].id)); });
  const b = list[cur]; if (b) { $('pill').style.transform = `translateY(${b.offsetTop + 10}px)`; b.scrollIntoView({ block: 'nearest' }); }
}
function paint(a, first) {
  const next = $(layer ? 'bgA' : 'bgB'), old = $(layer ? 'bgB' : 'bgA'); layer ^= 1;
  next.firstElementChild.style.backgroundImage = `url("${a.bg}")`; next.style.setProperty('--pos', a.bgPos || 'center'); next.classList.add('on'); if (!first) old.classList.remove('on');
  $('aTag').textContent = a.tag || ''; $('aDesc').textContent = a.desc || ''; $('credit').textContent = a.credit || '';
  const h = $('aName'); h.textContent = ''; h.setAttribute('aria-label', a.name); h.classList.toggle('long', a.name.length > 8);
  [...a.name].forEach((ch, i) => { const s = el('span', '', ch); s.style.setProperty('--i', i); h.appendChild(s); });
  const info = $('info'); info.classList.remove('in-anim'); void info.offsetWidth; info.classList.add('in-anim');
  const hero = $('hero'); hero.classList.remove('on'); if (a.hero) { $('heroImg').src = a.hero; void hero.offsetWidth; hero.classList.add('on'); }
  FX.set(a.fx || 'stars'); renderRun(); renderStat(); renderNote(); ping(a.id);
}
let swapT = 0;
function select(i, first) {
  if (i === cur) return; cur = i; const a = S.apps[i];
  win.style.setProperty('--a', a.accent); win.style.setProperty('--a2', a.accent2 || a.accent); FX.tint(a.accent2 || a.accent); markApps();
  const br = document.querySelector('.brand'); br.classList.remove('flash'); void br.offsetWidth; br.classList.add('flash');
  clearTimeout(swapT);
  if (first || still()) { paint(a, first); return; }
  const w = $('wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); swapT = setTimeout(() => paint(a), 260);
}
function renderRun() {
  const on = running.includes(S.apps[cur].id);
  $('play').querySelector('span').textContent = on ? 'Mở lại' : 'Play'; $('runInfo').textContent = on ? '● Đang chạy' : ''; markApps();
}

/* ---------- Play: cổng mở từ nút bấm ---------- */
async function play() {
  if (busyLaunch) return; const a = S.apps[cur]; busyLaunch = true;
  try {
    if (!still() && !running.includes(a.id)) {
      const L = $('launch'), b = $('play').getBoundingClientRect(), r = win.getBoundingClientRect();
      L.style.setProperty('--x', b.left - r.left + b.width / 2 + 'px'); L.style.setProperty('--y', b.top - r.top + b.height / 2 + 'px');
      $('lName').textContent = 'Đang mở ' + a.name; L.classList.add('on'); await new Promise(res => setTimeout(res, 620));
      if (!await shl.play(a.id)) toast('Không mở được app'); setTimeout(() => L.classList.remove('on'), 800);
    } else if (!await shl.play(a.id)) toast('Không mở được app');
  } finally { setTimeout(() => { busyLaunch = false; }, 700); }
}
const pb = $('play');
pb.addEventListener('click', e => { const r = pb.getBoundingClientRect(), s = el('i', 'rip'); s.style.left = (e.clientX ? e.clientX - r.left : r.width / 2) + 'px'; s.style.top = (e.clientY ? e.clientY - r.top : r.height / 2) + 'px'; pb.appendChild(s); setTimeout(() => s.remove(), 650); play(); });
pb.addEventListener('mousemove', e => { if (still()) return; const r = pb.getBoundingClientRect(); pb.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .09}px,${(e.clientY - r.top - r.height / 2) * .2}px) scale(1.04)`; });
pb.addEventListener('mouseleave', () => { pb.style.transform = ''; });

/* ---------- chú thích nổi ---------- */
document.addEventListener('mouseover', e => {
  const t = e.target.closest('[data-tip]'), tip = $('tip'); if (!t) { tip.classList.remove('on'); return; }
  const r = t.getBoundingClientRect(), w = win.getBoundingClientRect(); tip.textContent = t.dataset.tip; const side = t.closest('#side');
  tip.style.left = (side ? r.right - w.left + 14 : Math.min(r.left - w.left, 1120 - tip.offsetWidth - 10)) + 'px';
  tip.style.top = (side ? r.top - w.top + r.height / 2 - 14 : r.top - w.top - 36) + 'px'; tip.classList.add('on');
});

/* ---------- cập nhật ---------- */
function renderUpd() {
  const b = $('btnUpdate'), t = $('updTxt'), bar = $('pbar'); b.classList.remove('go', 'busy'); b.disabled = false; bar.classList.remove('on'); clearTimeout(noneT);
  const back = ms => { noneT = setTimeout(() => { t.textContent = 'Check for update'; }, ms); };
  switch (upd.state) {
    case 'checking': t.textContent = 'Đang kiểm tra…'; b.disabled = true; b.classList.add('busy'); break;
    case 'downloading': t.textContent = `Đang tải v${upd.newVersion || ''} — ${upd.percent | 0}%`; b.disabled = true; b.classList.add('busy'); bar.classList.add('on'); $('pfill').style.width = (upd.percent | 0) + '%'; break;
    case 'ready': t.textContent = `Cập nhật v${upd.newVersion || ''} & khởi động lại`; b.classList.add('go'); break;
    case 'none': t.textContent = upd.message || 'Đã là bản mới nhất ✓'; back(5000); break;
    case 'error': t.textContent = upd.message || 'Lỗi cập nhật'; back(6000); break;
    default: t.textContent = 'Check for update';
  }
}
$('btnUpdate').onclick = async () => {
  if (upd.state === 'ready') { toast('Đang mở bộ cài để cập nhật…'); await shl.installUpdate(); return; }
  if (upd.state === 'dev' || upd.state === 'disabled') { toast(upd.message || 'Cập nhật chưa sẵn sàng', 4500); return; }
  const r = await shl.checkUpdate(); if (r && r.state === 'none') { upd = r; renderUpd(); }
};

/* ---------- cài đặt ---------- */
const closeSettings = () => $('modal').classList.remove('on');
function openSettings() {
  const s = S.settings; $('sAuto').checked = !!s.autoStart; $('sUpd').checked = !!s.autoUpdate; $('sMin').checked = !!s.minimizeOnPlay; $('sTray').checked = !!s.tray; $('sFx').checked = !!s.fx;
  const L = $('clearList'); L.textContent = '';
  S.apps.forEach(a => {
    const r = el('div', 'crow'); if (a.icon) { const im = el('img'); im.src = a.icon; im.alt = ''; r.appendChild(im); } r.appendChild(el('span', '', a.name));
    const ed = el('button', '', 'Sửa'); ed.onclick = () => { closeSettings(); openEditor(a.id); }; r.appendChild(ed);
    const b = el('button', '', 'Xoá & đăng xuất'); b.onclick = async () => { await shl.clearData(a.id); toast(`Đã xoá dữ liệu của ${a.name}`); }; r.appendChild(b); L.appendChild(r);
  });
  $('about').textContent = `v${S.version} · Electron ${S.electron}`; $('modal').classList.add('on');
}
$('btnSettings').onclick = openSettings; $('closeSettings').onclick = closeSettings; $('modal').onclick = e => { if (e.target === $('modal')) closeSettings(); };
[['sTray', 'tray'], ['sFx', 'fx'], ['sAuto', 'autoStart'], ['sUpd', 'autoUpdate'], ['sMin', 'minimizeOnPlay']].forEach(([id, k]) => { $(id).onchange = async e => { S.settings[k] = e.target.checked; if (k === 'fx') FX.enable(e.target.checked); await shl.set(k, e.target.checked); }; });
$('sLogs').onclick = () => shl.openLogs(); $('sUninst').onclick = () => shl.uninstall(); $('btnShots').onclick = () => shl.openShots();
$('btnReload').onclick = () => ping(S.apps[cur].id);
$('wMin').onclick = () => shl.minimize();
$('wClose').onclick = () => { if (still()) return shl.close(); win.classList.add('bye'); setTimeout(() => { shl.close(); setTimeout(() => win.classList.remove('bye'), 300); }, 180); };

/* ---------- nạp lại danh sách, có gì mới ---------- */
async function reload(id) { S = await shl.state(); const n = S.apps.findIndex(a => a.id === id); cur = -1; renderApps(); select(Math.max(0, n)); }
$('sNews').onclick = () => { closeSettings(); $('news').classList.add('on'); };
$('newsOk').onclick = () => { $('news').classList.remove('on'); localStorage.setItem('seen', S.version); };

/* ---------- phím, lăn chuột ---------- */
const overlayOpen = () => !!document.querySelector('#modal.on,#editor.on,.ov.on');
const closeAll = () => { document.querySelectorAll('#modal.on,#editor.on,.ov.on').forEach(o => o.classList.remove('on')); closeMenu(); };
const step = d => select((cur + d + S.apps.length) % S.apps.length);
document.addEventListener('keydown', e => {
  if (!S) return; const typing = e.target.closest && e.target.closest('input[type=text],input:not([type]),textarea');
  if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); const was = $('pal').classList.contains('on'); closeAll(); if (!was) openPalette(); return; }
  if (e.key === 'Escape') { if (typing && !overlayOpen()) e.target.blur(); closeAll(); return; }
  if (overlayOpen() || typing) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') step(-1); else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') play(); else if (e.key.toLowerCase() === 'e' && !e.ctrlKey) { e.preventDefault(); openEditor(S.apps[cur].id); } else if (+e.key >= 1 && +e.key <= S.apps.length) select(+e.key - 1);
});
let wheelT = 0;
document.addEventListener('wheel', e => { if (!S || overlayOpen() || e.target.closest('#note,#apps') || Math.abs(e.deltaY) < 20 || Date.now() - wheelT < 650) return; wheelT = Date.now(); step(e.deltaY > 0 ? 1 : -1); }, { passive: true });
document.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- giờ chơi, trạng thái web, đồng hồ ---------- */
let countRaf = 0;
function renderStat() {
  cancelAnimationFrame(countRaf); const st = (S.stats || {})[S.apps[cur].id], out = $('stat'); if (!st) { out.textContent = 'Chưa mở lần nào'; return; }
  const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(st.last).setHours(0, 0, 0, 0)) / 864e5), when = d <= 0 ? 'hôm nay' : d === 1 ? 'hôm qua' : d + ' ngày trước';
  const total = Math.floor(st.sec / 60), t0 = performance.now();
  const tick = now => { const k = still() ? 1 : Math.min(1, (now - t0) / 700), m = Math.round(total * (1 - (1 - k) ** 3)); out.textContent = `Đã chơi ${m >= 60 ? Math.floor(m / 60) + ' giờ ' : ''}${m % 60} phút · ${when}`; if (k < 1) countRaf = requestAnimationFrame(tick); };
  tick(t0);
}
async function ping(id) {
  const n = $('net'), t = n.querySelector('em'); n.className = 'chip wait'; t.textContent = 'Đang kiểm tra…';
  const ms = await shl.ping(id); if (S.apps[cur].id !== id) return;
  n.className = 'chip ' + (ms < 0 ? 'bad' : 'ok'); t.textContent = ms < 0 ? 'Không kết nối được' : `Online · ${ms} ms`;
}
function clock() {
  const d = new Date(), h = d.getHours(), s = String(h).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), box = $('cTime');
  [...s].forEach((ch, i) => { let c = box.children[i]; if (!c) { c = el('span', ch === ':' ? 'colon' : ''); box.appendChild(c); } if (c.textContent !== ch) { c.textContent = ch; if (ch !== ':') { c.classList.remove('new'); void c.offsetWidth; c.classList.add('new'); } } });
  const hello = (h < 5 ? 'Khuya rồi, ngủ sớm nha' : h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối') + ' · ' + d.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' });
  if ($('cHello').textContent !== hello) $('cHello').textContent = hello;
}
clock(); setInterval(clock, 1000); setInterval(() => { if (!document.hidden && S) ping(S.apps[cur].id); }, 60000);

/* ---------- hiệu ứng: hạt sáng, sao băng, cánh hoa, pháo hoa…, vệt chuột, nền lệch theo chuột ----------
   Đỡ tốn máy: tối đa khoảng 60–90 hình/giây, chỉ ghi vào giao diện khi giá trị thật sự đổi, ngừng vẽ khi mất focus hoặc bị bảng che. */
const FX = (() => {
  const c = $('fx'), g = c.getContext('2d'), W = 1120, H = 525, dpr = Math.min(1.5, window.devicePixelRatio || 1); c.width = W * dpr; c.height = H * dpr; g.scale(dpr, dpr);
  const layers = [$('bgA'), $('bgB')], hero = $('hero'), tilt = $('tilt'), glow = $('glow');
  const HUES = ['#ffd166', '#ff6b8b', '#7cf2c9', '#8fd0ff', '#d6a2ff', '#ffffff'];
  let kind = 'stars', on = true, P = [], trail = [], shoots = [], rockets = [], bursts = [], raf = 0, last = 0, wait = 0, color = '#fff', idle = false, hold = false;
  let mx = -999, my = -999, sx = 0, sy = 0, px = 0, py = 0, gx = 0, gy = 0, qx = 0, qy = 0;
  const R = (a, b) => a + Math.random() * (b - a), hue = () => HUES[Math.random() * HUES.length | 0];
  const COUNT = { petals: 64, snow: 130, rain: 150, fireflies: 46, bubbles: 40, fireworks: 70, none: 0 };
  const seed = () => { P = Array.from({ length: COUNT[kind] ?? 110 }, (_, i) => ({ x: R(0, W), y: R(0, H), r: R(.6, 2.2), t: R(0, 6.3), vx: R(-9, 9), vy: R(-7, 7), petal: kind === 'petals' && i < 26, mote: kind === 'stars' && i < 28 })); shoots = []; rockets = []; bursts = []; wait = .15; };
  function spark(x, y, n, sp) { for (let i = 0; i < n; i++) { const a = R(0, 6.3), v = R(.2, 1) * sp; trail.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, r: R(1, 2.6) }); } if (trail.length > 160) trail.splice(0, trail.length - 160); }
  function boom(x, y, col) {
    const v0 = R(170, 270);
    bursts.push({ col: col || hue(), l: 1, p: Array.from({ length: 56 }, (_, i) => { const a = i / 56 * 6.283 + R(-.07, .07), v = v0 * (i % 3 ? 1 : .55) * R(.85, 1.1); return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v }; }) });
    if (bursts.length > 7) bursts.shift();
  }
  const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); };
  const links = [[], [], [], [], []];                                          // gom các đường nối cùng độ mờ để vẽ một lần
  function shift() {                                                           // nền, avatar nghiêng nhẹ theo chuột
    const t = `${px.toFixed(2)}px ${py.toFixed(2)}px`; for (const l of layers) l.style.translate = t;
    hero.style.translate = `${(-px * 1.8).toFixed(2)}px ${(-py * 1.8).toFixed(2)}px`; tilt.style.transform = `rotateY(${(-px * 1.7).toFixed(2)}deg) rotateX(${(py * 1.7).toFixed(2)}deg)`;
  }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (now - last < 10.5) return;         // màn hình 120–240Hz không cần vẽ hết mọi khung
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; g.clearRect(0, 0, W, H);
    const k = 1 - Math.pow(.002, dt), inside = mx >= 0;                        // trượt mượt, không phụ thuộc tốc độ khung hình
    sx += ((inside ? (mx / W - .5) * -12 : 0) - sx) * k; sy += ((inside ? (my / H - .5) * -9 : 0) - sy) * k;
    if (Math.abs(sx - px) > .06 || Math.abs(sy - py) > .06) { px = sx; py = sy; shift(); }
    if (inside) { gx += (mx - gx) * k; gy += (my - gy) * k; if (Math.abs(gx - qx) > .3 || Math.abs(gy - qy) > .3) { qx = gx; qy = gy; glow.style.transform = `translate3d(${gx.toFixed(1)}px,${gy.toFixed(1)}px,0)`; } }
    if (kind === 'petals') {
      const dots = P.filter(p => !p.petal);
      g.fillStyle = 'rgba(205,188,255,.85)'; for (const p of dots) { p.x = (p.x + p.vx * dt + W) % W; p.y = (p.y + p.vy * dt + H) % H; dot(p.x, p.y, 1.3); }
      const line = (a, x, y, max, al) => { const d = Math.hypot(a.x - x, a.y - y); if (d < max) links[Math.min(4, al * (1 - d / max) / .14 | 0)].push(a.x, a.y, x, y); };
      for (let i = 0; i < dots.length; i++) { for (let j = i + 1; j < dots.length; j++) line(dots[i], dots[j].x, dots[j].y, 120, .3); if (inside) line(dots[i], mx, my, 170, .7); }
      g.lineWidth = 1; links.forEach((L, n) => { if (!L.length) return; g.strokeStyle = `rgba(180,150,255,${(n + .5) * .14})`; g.beginPath(); for (let i = 0; i < L.length; i += 4) { g.moveTo(L[i], L[i + 1]); g.lineTo(L[i + 2], L[i + 3]); } g.stroke(); L.length = 0; });
      g.fillStyle = 'rgba(255,172,208,.88)';
      for (const p of P) if (p.petal) { p.t += dt * 2; p.y += (18 + p.r * 11) * dt; p.x += (Math.sin(p.t) * 24 + 11) * dt; if (p.y > H + 10) { p.y = -10; p.x = R(-60, W); } if (p.x > W + 10) p.x = -10; g.save(); g.translate(p.x, p.y); g.rotate(p.t * .7); g.scale(1, .45 + .55 * Math.abs(Math.cos(p.t * .8))); g.beginPath(); g.ellipse(0, 0, 3 + p.r * 2.2, 2 + p.r, 0, 0, 6.29); g.fill(); g.restore(); }
    } else if (kind === 'snow') {
      g.fillStyle = '#fff'; for (const p of P) { p.t += dt; p.y += (14 + p.r * 22) * dt; p.x += (Math.sin(p.t + p.r * 3) * 14 + (inside ? (W / 2 - mx) / W * 30 : 6)) * dt; if (p.y > H + 4) { p.y = -4; p.x = R(0, W); } p.x = (p.x + W) % W; g.globalAlpha = .35 + p.r * .28; dot(p.x, p.y, p.r * 1.35); } g.globalAlpha = 1;
    } else if (kind === 'rain') {
      g.strokeStyle = 'rgba(180,215,255,.42)'; g.lineWidth = 1.2; g.beginPath(); for (const p of P) { const v = 380 + p.r * 220; p.y += v * dt; p.x -= v * .18 * dt; if (p.y > H) { if (p.r > 1.7 && on) spark(p.x, H - 3, 1, 30); p.y = -20; p.x = R(0, W + 100); } g.moveTo(p.x, p.y); g.lineTo(p.x + 2.4 + p.r, p.y - 11 - p.r * 6); } g.stroke();
    } else if (kind === 'fireflies') {
      for (const p of P) { p.t += dt * (.6 + p.r * .5); p.vx = Math.max(-22, Math.min(22, p.vx + R(-30, 30) * dt)); p.vy = Math.max(-18, Math.min(18, p.vy + R(-26, 26) * dt)); p.x = (p.x + p.vx * dt + W) % W; p.y = (p.y + p.vy * dt + H) % H; const a = Math.max(0, Math.sin(p.t * 1.7)); g.fillStyle = '#e8ff8a'; g.globalAlpha = a * .18; dot(p.x, p.y, p.r * 6); g.globalAlpha = .25 + a * .75; dot(p.x, p.y, p.r); } g.globalAlpha = 1;
    } else if (kind === 'bubbles') {
      g.strokeStyle = '#cfefff'; g.lineWidth = 1.3; for (const p of P) { p.t += dt * 1.6; p.y -= (16 + p.r * 18) * dt; p.x += Math.sin(p.t) * 14 * dt; const r = p.r * p.r * 2.4 + 2; if (p.y < -r) { p.y = H + r; p.x = R(0, W); } if (inside && Math.hypot(p.x - mx, p.y - my) < r + 6) { spark(p.x, p.y, 7, 60); p.y = H + 20; p.x = R(0, W); } g.globalAlpha = .45; g.beginPath(); g.arc(p.x, p.y, r, 0, 6.29); g.stroke(); g.globalAlpha = .7; g.fillStyle = '#fff'; dot(p.x - r * .35, p.y - r * .35, r * .18); } g.globalAlpha = 1;
    } else if (kind === 'fireworks') {
      g.fillStyle = '#fff'; for (const p of P) { p.t += dt * p.r; g.globalAlpha = .12 + .45 * Math.abs(Math.sin(p.t)); dot(p.x, p.y * .75, p.r * .6); } g.globalAlpha = 1;
      wait -= dt; if (wait <= 0) { rockets.push({ x: R(380, 1060), y: H + 12, to: R(70, 230), col: hue() }); wait = R(.55, 1.25); }
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineWidth = 2.4;
      for (const r of rockets) { r.y -= Math.max(130, (r.y - r.to) * 2.3) * dt; g.strokeStyle = r.col; g.beginPath(); g.moveTo(r.x, r.y); g.lineTo(r.x, r.y + 16); g.stroke(); if (r.y <= r.to + 6) { r.done = true; boom(r.x, r.y, r.col); } }
      rockets = rockets.filter(r => !r.done);
      const drag = Math.pow(.25, dt);
      for (const b of bursts) { b.l -= dt * .6; if (b.l <= 0) continue; g.strokeStyle = b.col; g.globalAlpha = Math.min(1, b.l * 1.5); g.lineWidth = 1.2 + b.l * 2.2; g.beginPath(); for (const p of b.p) { p.vx *= drag; p.vy = p.vy * drag + 60 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .09, p.y - p.vy * .09); } g.stroke(); }
      bursts = bursts.filter(b => b.l > 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    } else if (kind === 'stars') {
      for (const p of P) {
        p.t += dt * (.8 + p.r);
        if (p.mote) { p.y -= (8 + p.r * 9) * dt; p.x += Math.sin(p.t) * 8 * dt; if (p.y < -12) { p.y = H + 12; p.x = R(0, W); } g.globalAlpha = .16 + .12 * Math.sin(p.t); g.fillStyle = '#9ccaff'; dot(p.x, p.y, p.r * 4); g.globalAlpha = .9; g.fillStyle = '#fff'; dot(p.x, p.y, p.r * .7); }
        else { p.x = (p.x + p.vx * dt * .4 + W) % W; g.globalAlpha = .2 + .75 * Math.abs(Math.sin(p.t)); g.fillStyle = '#fff'; dot(p.x, p.y, p.r * .75); }
      }
      g.globalAlpha = 1; if (shoots.length < 3 && Math.random() < dt / 1.8) shoots.push({ x: R(300, 1200), y: R(0, 190), l: 1, v: R(420, 680) });
      for (const s of shoots) { s.x -= s.v * dt; s.y += s.v * .44 * dt; s.l -= dt; const gr = g.createLinearGradient(s.x, s.y, s.x + 130, s.y - 57); gr.addColorStop(0, `rgba(255,232,185,${Math.max(0, s.l)})`); gr.addColorStop(1, 'rgba(255,232,185,0)'); g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x + 130, s.y - 57); g.stroke(); }
      shoots = shoots.filter(s => s.l > 0);
    }
    if (!trail.length) return;
    g.globalCompositeOperation = 'lighter'; g.fillStyle = color;
    for (const p of trail) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt; p.l -= dt * 1.5; if (p.l > 0) { g.globalAlpha = p.l; dot(p.x, p.y, p.r * p.l + .3); } }
    trail = trail.filter(p => p.l > 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  const stopped = () => idle || hold;
  function run() { cancelAnimationFrame(raf); if (!stopped()) g.clearRect(0, 0, W, H); last = performance.now(); if (on && !document.hidden && !stopped()) raf = requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', run);
  window.addEventListener('blur', () => { idle = true; run(); }); window.addEventListener('focus', () => { idle = false; run(); });   // đang chơi thì ngừng vẽ cho đỡ tốn máy
  const at = e => { const b = win.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  win.addEventListener('mousemove', e => { if (!on) return; const [x, y] = at(e); if (y < H && x > 92) { if (Math.hypot(x - mx, y - my) > 6) spark(x, y, 1, 26); mx = x; my = y; glow.style.opacity = 1; } else { mx = -999; glow.style.opacity = 0; } });
  win.addEventListener('mouseleave', () => { mx = -999; glow.style.opacity = 0; });
  win.addEventListener('mousedown', e => {
    if (!on) return; const [x, y] = at(e); spark(x, y, 16, 150);
    if (kind === 'fireworks' && e.button === 0 && x > 92 && y < H && !e.target.closest('button,input,textarea,#note')) boom(x, y);      // bấm vào nền để bắn thêm
  });
  return {
    set(k) { kind = k; seed(); run(); },
    tint(v) { color = v; },
    pause(v) { if (hold !== v) { hold = v; run(); } },
    enable(v) { on = v; win.classList.toggle('still', !v); if (!v) { sx = sy = px = py = 0; for (const e of [...layers, hero]) e.style.translate = ''; tilt.style.transform = ''; } run(); },
  };
})();

/* ---------- đỡ tốn máy + hiện lại cho mượt ---------- */
/* có bảng đang mở thì dừng mọi chuyển động phía sau, khỏi phải làm mờ lại từng khung hình */
const covers = [...document.querySelectorAll('#modal,#editor,.ov')];
const watcher = new MutationObserver(() => { const d = covers.some(o => o.classList.contains('on')); win.classList.toggle('dim', d); FX.pause(d); });
covers.forEach(o => watcher.observe(o, { attributes: true, attributeFilter: ['class'] }));
/* đang có web chạy mà launcher không được chọn: cho đứng yên để nhường máy cho web/game */
const syncIdle = () => win.classList.toggle('idle', running.length > 0 && !document.hasFocus());
window.addEventListener('blur', syncIdle); window.addEventListener('focus', syncIdle);
/* từ taskbar hiện lại */
let wasHidden = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { wasHidden = true; $('launch').classList.remove('on'); return; }
  if (!wasHidden || !S || still()) return; wasHidden = false;
  win.classList.remove('back'); void win.offsetWidth; win.classList.add('back'); setTimeout(() => win.classList.remove('back'), 900);
  const info = $('info'); info.classList.remove('in-anim'); void info.offsetWidth; info.classList.add('in-anim');
  $('apps').querySelectorAll('button').forEach(b => { b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; });
});

/* ---------- khởi động ---------- */
function endIntro() { const i = $('intro'); if (!i || i.classList.contains('open')) return; i.classList.add('open'); if (S && cur >= 0) { const info = $('info'); info.classList.remove('in-anim'); void info.offsetWidth; info.classList.add('in-anim'); } setTimeout(() => i.remove(), 800); }
$('intro').onclick = endIntro; $('logo').onclick = () => { $('news').classList.add('on'); };
document.addEventListener('DOMContentLoaded', async () => {   // đợi custom.js nạp xong
  S = await shl.state(); running = S.running || []; upd = S.upd || upd; $('ver').textContent = 'Version ' + S.version; FX.enable(S.settings.fx !== false);
  renderApps(); select(0, true); renderUpd();
  if (still()) $('intro').remove(); else setTimeout(endIntro, 1350);
  if (localStorage.getItem('seen') !== S.version) setTimeout(() => $('news').classList.add('on'), still() ? 0 : 1800);
  shl.onUpdate(s => { upd = s; renderUpd(); if (s.state === 'ready') toast(`Có bản mới v${s.newVersion} — bấm “Cập nhật” ở thanh dưới`, 6000); });
  shl.onStats(st => { S.stats = st; renderStat(); });
  shl.onRunning(r => { running = r; renderRun(); syncIdle(); });
});
