const $=i=>document.getElementById(i);
setup.onInit(d=>{$('vr').textContent='Version '+d.version; if(d.update)$('st').textContent='Đang cập nhật SH Launcher…'});
setup.onProgress(p=>{ $('fl').style.width=Math.max(2,p.pct)+'%'; $('pc').textContent=Math.round(p.pct)+'%'; const s=$('st'); s.textContent=p.text||''; s.classList.toggle('err',!!p.error);
  $('fl').classList.toggle('ok',!!p.done); $('fl').classList.toggle('bad',!!p.error); $('rt').classList.toggle('on',!!p.error); });
$('again').onclick=()=>{$('rt').classList.remove('on');setup.retry()}; $('cl').onclick=()=>setup.close(); $('x').onclick=()=>setup.close(); $('m').onclick=()=>setup.minimize();
