'use strict';
/* Tùy chỉnh web: bảng sửa, ghi chú, menu chuột phải, kéo thả sắp xếp, tìm nhanh (Ctrl+K). Dùng chung biến với app.js. */

/* ---------- ghi chú trên màn hình chính ---------- */
let noteT = 0, notePending = null, noteFor = '';
function saveNote() {
  clearTimeout(noteT); const p = notePending; if (!p) return; notePending = null;
  shl.setNote(p.id, p.text).then(ok => { if (ok && noteFor === p.id) { $('noteState').textContent = 'đã lưu ✓'; setTimeout(() => { $('noteState').textContent = ''; }, 1600); } });
}
function renderNote() {
  const a = S.apps[cur], t = $('noteText'), box = $('note');
  if (noteFor !== a.id) { saveNote(); box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap'); $('noteState').textContent = ''; }
  noteFor = a.id; t.value = a.note || ''; t.placeholder = `Bấm để ghi chú cho ${a.name}…`;
}
$('noteText').addEventListener('input', e => { const a = S.apps.find(x => x.id === noteFor); if (!a) return; a.note = e.target.value; notePending = { id: a.id, text: a.note }; clearTimeout(noteT); noteT = setTimeout(saveNote, 600); });
$('noteText').addEventListener('blur', saveNote);
$('note').addEventListener('animationend', () => $('note').classList.remove('swap'));

/* ---------- bảng tùy chỉnh ---------- */
const BG_NAMES = { cosmic: 'Vũ trụ', violet: 'Tím mộng', aurora: 'Cực quang', sunset: 'Hoàng hôn', ocean: 'Đáy biển', city: 'Phố đêm', fox: 'Cáo đỏ' };
const FX_NAMES = { '': 'Mặc định', stars: '✦ Sao', petals: '❀ Cánh hoa', snow: '❄ Tuyết', rain: '☂ Mưa', fireflies: '✺ Đom đóm', bubbles: '○ Bong bóng', fireworks: '✹ Pháo hoa', none: 'Tắt' };
let ed = null, picking = 'bg';

/* cắt ảnh vừa khung rồi nén lại để lưu nhẹ */
async function shrink(file, w, h, type) {
  const bmp = await createImageBitmap(file), k = Math.max(w / bmp.width, h / bmp.height), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, (w - bmp.width * k) / 2, (h - bmp.height * k) / 2, bmp.width * k, bmp.height * k); bmp.close();
  return c.toDataURL(type, .9);
}
async function pickImage(file, what) {
  if (!ed || !file) return;
  try {
    if (file.size > 30e6) throw new Error('big');
    if (what === 'avatar') ed.avatar = await shrink(file, 384, 384, 'image/png');
    else { ed.upload = await shrink(file, 1120, 525, 'image/jpeg'); ed.bg = 'upload'; renderBgs(); }
    preview();
  } catch (e) { toast('Không đọc được ảnh này (dùng PNG, JPG hoặc WEBP dưới 30MB)', 4000); }
}
function preview() {
  const a = ed.app, name = (a && !a.custom ? a.name : $('eName').value.trim()) || 'Web mới';
  const col = S.swatches[ed.color] || (a ? [a.accent, a.accent2] : ['#8b3df0', '#f0609e']);
  const bg = ed.bg === 'upload' ? ed.upload : S.presets[ed.bg] || (a && !a.pick.bg ? a.bg : a && !a.custom ? ed.baseBg : S.presets.violet);
  $('ePrev').style.backgroundImage = bg ? `url("${bg}")` : 'none';
  const av = $('pvAv'), pic = ed.avatar === undefined ? a && a.icon : ed.avatar;
  av.style.setProperty('--c1', col[0]); av.style.setProperty('--c2', col[1]);
  av.style.backgroundImage = pic ? `url("${pic}")` : `linear-gradient(135deg,${col[0]},${col[1]})`; av.textContent = pic ? '' : name[0].toUpperCase();
  $('pvName').textContent = name; $('pvUrl').textContent = a && !a.custom ? a.url : $('eUrl').value.trim();
  $('eAvDel').hidden = !pic;
}
function choices(box, items, isOn, onPick) {
  box.textContent = '';
  items.forEach(it => { const b = el('button', '', it.text); b.type = 'button'; if (it.data) Object.assign(b.dataset, it.data); if (it.css) b.style.cssText = it.css; if (it.title) b.setAttribute('aria-label', it.title); b.classList.toggle('on', isOn(it.v)); b.onclick = () => { onPick(it.v); [...box.children].forEach(c => c.classList.toggle('on', c === b)); }; box.appendChild(b); });
}
function renderBgs() {
  const items = [{ v: '', text: 'Mặc định', data: { bg: '' } }].concat(Object.keys(S.presets).map(k => ({ v: k, text: BG_NAMES[k] || k, data: { bg: k }, css: `background-image:url("${S.presets[k]}")` })));
  items.push({ v: 'upload', text: ed.upload ? 'Ảnh của bạn' : '+ Ảnh từ máy', data: { bg: 'upload' }, css: ed.upload ? `background-image:url("${ed.upload}")` : '' });
  choices($('eBg'), items, v => v === ed.bg, v => {
    if (v === 'upload') { if (!ed.upload || ed.bg === 'upload') { picking = 'bg'; $('eFile').click(); return; } }
    ed.bg = v; preview(); setTimeout(renderBgs);
  });
}
function openEditor(id) {
  if (!S) return; const a = id ? S.apps.find(x => x.id === id) : null; closeAll(); saveNote();
  if (!a && S.apps.filter(x => x.custom).length >= S.maxCustom) { toast(`Tối đa ${S.maxCustom} web tự thêm`); return; }
  const p = a ? a.pick : { bg: '', fx: '', color: -1 };
  ed = { app: a, bg: p.bg, bg0: p.bg, fx: p.fx, color: p.color, avatar: undefined, upload: p.bg === 'upload' ? a.bg : '', baseBg: a && a.id === 'gamesh' ? S.presets.cosmic : S.presets.violet };
  const own = !a || a.custom; $('eOwn').hidden = !own; $('eDel').hidden = !(a && a.custom); $('eDel').textContent = 'Gỡ web';
  $('eTitle').textContent = a ? 'Tùy chỉnh' : 'Thêm web'; $('eName').value = a ? a.name : ''; $('eUrl').value = a ? a.url : ''; $('eNote').value = a ? a.note : '';
  renderBgs();
  choices($('eFx'), Object.keys(FX_NAMES).map(k => ({ v: k, text: FX_NAMES[k], data: { fx: k } })), v => v === ed.fx, v => { ed.fx = v; });
  choices($('eColor'), [{ v: -1, text: 'A', title: 'Màu mặc định', css: 'background:rgba(255,255,255,.14)' }].concat(S.swatches.map((c, i) => ({ v: i, text: '', title: 'Màu ' + (i + 1), css: `background:linear-gradient(135deg,${c[0]},${c[1]})` }))), v => v === ed.color, v => { ed.color = v; preview(); });
  preview(); document.querySelector('#editor .scroll').scrollTop = 0; $('editor').classList.add('on'); if (!a) setTimeout(() => $('eName').focus(), 120);
}
const closeEditor = () => $('editor').classList.remove('on');
async function saveEditor() {
  if (!ed || saveEditor.busy) return; saveEditor.busy = true;
  try {
    const data = { name: $('eName').value, url: $('eUrl').value, note: $('eNote').value, fx: ed.fx, color: ed.color, avatar: ed.avatar };
    if (ed.bg === 'upload') { if (ed.upload.startsWith('data:') && (ed.bg0 !== 'upload' || ed.upload !== ed.app.bg)) data.bg = ed.upload; } else if (ed.bg !== ed.bg0) data.bg = ed.bg;
    const r = await shl.saveApp(ed.app ? ed.app.id : null, data);
    if (r.error) { toast(r.error, 4000); return; }
    const added = !ed.app; closeEditor(); noteFor = ''; await reload(r.id); toast(added ? 'Đã thêm web 🎉' : 'Đã lưu');
  } finally { saveEditor.busy = false; }
}
$('btnEdit').onclick = () => openEditor(S.apps[cur].id); $('addApp').onclick = () => openEditor(null);
$('eClose').onclick = $('eCancel').onclick = closeEditor; $('editor').onclick = e => { if (e.target === $('editor')) closeEditor(); };
$('eSave').onclick = saveEditor;
$('eName').oninput = $('eUrl').oninput = preview;
$('eName').onkeydown = $('eUrl').onkeydown = e => { if (e.key === 'Enter') saveEditor(); };
$('eAv').onclick = () => { picking = 'avatar'; $('eFile').click(); };
$('eAvDel').onclick = () => { ed.avatar = null; preview(); };
$('eFile').onchange = e => { pickImage(e.target.files[0], picking); e.target.value = ''; };
$('eDel').onclick = async () => {
  if ($('eDel').textContent === 'Gỡ web') { $('eDel').textContent = 'Bấm lần nữa để gỡ'; return; }
  const id = ed.app.id; closeEditor(); await removeWeb(id);
};
async function removeWeb(id) { if (notePending && notePending.id === id) notePending = null; await shl.removeApp(id); noteFor = ''; await reload(); toast('Đã gỡ web'); }
/* kéo ảnh vào khung xem trước để làm nền */
document.addEventListener('dragover', e => { e.preventDefault(); $('ePrev').classList.toggle('over', !!e.target.closest('#ePrev') && e.dataTransfer.types.includes('Files')); });
document.addEventListener('drop', e => { e.preventDefault(); $('ePrev').classList.remove('over'); if ($('editor').classList.contains('on') && e.target.closest('#editor')) pickImage(e.dataTransfer.files[0], 'bg'); });

/* ---------- menu chuột phải trên icon ---------- */
const closeMenu = () => $('ctx').classList.remove('on');
async function applyOrder(ids) { const keep = S.apps[cur].id; await shl.setOrder(ids); await reload(keep); }
function move(id, d) { const ids = S.apps.map(a => a.id), i = ids.indexOf(id), j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; applyOrder(ids); }
$('apps').addEventListener('contextmenu', e => {
  const b = e.target.closest('button'); if (!b) return; e.preventDefault(); $('tip').classList.remove('on');
  const i = S.apps.findIndex(a => a.id === b.dataset.id), a = S.apps[i], m = $('ctx'); m.textContent = '';
  const item = (text, fn, cls, off) => { const x = el('button', cls, text); x.disabled = !!off; x.onclick = ev => { ev.stopPropagation(); fn(x); }; m.appendChild(x); };
  item('▶  Mở ' + a.name, () => { closeMenu(); select(i); play(); });
  item('✎  Tùy chỉnh', () => openEditor(a.id));
  item('↑  Đưa lên', () => { closeMenu(); move(a.id, -1); }, '', i === 0);
  item('↓  Đưa xuống', () => { closeMenu(); move(a.id, 1); }, '', i === S.apps.length - 1);
  item('⌫  Xoá dữ liệu & đăng xuất', async x => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Bấm lần nữa để xoá'; return; } closeMenu(); await shl.clearData(a.id); toast('Đã xoá dữ liệu của ' + a.name); }, 'dng');
  if (a.custom) item('✕  Gỡ web', x => { if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Bấm lần nữa để gỡ'; return; } closeMenu(); removeWeb(a.id); }, 'dng');
  const w = win.getBoundingClientRect(); m.style.left = e.clientX - w.left + 8 + 'px'; m.style.top = Math.min(e.clientY - w.top, 630 - m.offsetHeight - 10) + 'px'; m.classList.add('on');
});
document.addEventListener('click', e => { if (!e.target.closest('#ctx')) closeMenu(); });

/* ---------- kéo thả đổi thứ tự ---------- */
let dragId = '';
const clearOver = () => $('apps').querySelectorAll('button').forEach(b => b.classList.remove('over-t', 'over-b', 'drag'));
$('apps').addEventListener('dragstart', e => { const b = e.target.closest('button'); if (!b) return; dragId = b.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; $('tip').classList.remove('on'); closeMenu(); setTimeout(() => b.classList.add('drag')); });
$('apps').addEventListener('dragover', e => { const b = e.target.closest('button'); $('apps').querySelectorAll('button').forEach(x => x.classList.remove('over-t', 'over-b')); if (!b || !dragId || b.dataset.id === dragId) return; const r = b.getBoundingClientRect(); b.classList.add(e.clientY < r.top + r.height / 2 ? 'over-t' : 'over-b'); });
$('apps').addEventListener('drop', e => {
  const b = e.target.closest('button'); if (!b || !dragId || b.dataset.id === dragId) return;
  const ids = S.apps.map(a => a.id).filter(i => i !== dragId), r = b.getBoundingClientRect();
  ids.splice(ids.indexOf(b.dataset.id) + (e.clientY < r.top + r.height / 2 ? 0 : 1), 0, dragId); applyOrder(ids);
});
$('apps').addEventListener('dragend', () => { dragId = ''; clearOver(); });

/* ---------- tìm nhanh Ctrl+K ---------- */
let palItems = [], palAt = 0;
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
function commands() {
  const out = [];
  S.apps.forEach((a, i) => out.push({ text: 'Mở ' + a.name, hint: 'chơi / vào web', key: a.url, run: () => { select(i); play(); } }));
  S.apps.forEach(a => out.push({ text: 'Tùy chỉnh ' + a.name, hint: 'nền, màu, ghi chú', key: a.note || '', run: () => openEditor(a.id) }));
  out.push({ text: 'Thêm web mới', hint: '+', run: () => openEditor(null) }, { text: 'Cài đặt', hint: '', run: openSettings }, { text: 'Kiểm tra cập nhật', hint: '', run: () => $('btnUpdate').click() },
    { text: 'Mở thư mục ảnh chụp', hint: 'F2', run: () => shl.openShots() }, { text: 'Có gì mới', hint: '', run: () => $('news').classList.add('on') });
  return out;
}
function renderPalette() {
  const q = plain($('palIn').value.trim()), L = $('palList'); L.textContent = '';
  palItems = commands().filter(c => plain(c.text + ' ' + (c.key || '')).includes(q)); palAt = 0;
  palItems.forEach((c, i) => { const b = el('button', i ? '' : 'on', c.text); b.appendChild(el('span', '', c.hint)); b.onclick = () => runPal(i); b.onmousemove = () => mark(i); L.appendChild(b); });
  if (!palItems.length) L.appendChild(el('p', '', 'Không có kết quả'));
}
function mark(i) { palAt = i; [...$('palList').children].forEach((b, j) => b.classList.toggle('on', j === i)); }
function runPal(i) { const c = palItems[i]; if (!c) return; $('pal').classList.remove('on'); $('palIn').blur(); setTimeout(c.run); }
function openPalette() { $('palIn').value = ''; renderPalette(); $('pal').classList.add('on'); $('palIn').focus(); }
$('palIn').oninput = renderPalette;
$('palIn').onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!palItems.length) return; mark((palAt + (e.key === 'ArrowDown' ? 1 : -1) + palItems.length) % palItems.length); $('palList').children[palAt].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); runPal(palAt); }
};
$('pal').onclick = e => { if (e.target === $('pal')) $('pal').classList.remove('on'); };
