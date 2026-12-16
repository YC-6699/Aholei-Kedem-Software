/* =====================================================================
   לימוד יומי: דף יומי; מסלולי לימוד; מצב מצגת
   ===================================================================== */
function drawPathBar(){
  const el = $('#pathbar'); if (!el) return; const cp = S.curPath; const P = cp && (S.paths || {})[cp.n];
  if (!P || !P.length) { el.style.display = 'none'; return; }
  el.style.display = 'flex';
  el.innerHTML = `<b>מסלול: ${esc(cp.n)}</b> <button class="pbtn" id="pbPrev">‹ הקודם</button><span>${cp.i + 1} / ${P.length}: ${esc(P[cp.i].title || '')}</span><button class="pbtn" id="pbNext">הבא ›</button><button class="pbtn" id="pbX">✕ סגור</button>`;
  $('#pbPrev').onclick = () => { if (cp.i > 0) { cp.i--; save(); go(P[cp.i].params); drawPathBar(); } };
  $('#pbNext').onclick = () => { if (cp.i < P.length - 1) { cp.i++; save(); go(P[cp.i].params); drawPathBar(); } };
  $('#pbX').onclick = () => { S.curPath = null; save(); drawPathBar(); };
}
function togglePresent(){
  const on = !document.body.classList.contains('present'); document.body.classList.toggle('present', on);
  if (on) { document.documentElement.requestFullscreen?.().catch(() => {}); toast('מצב מצגת: ↑↓ פסוק, ←→ פרק, Esc ליציאה'); } else document.exitFullscreen?.().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('present'); });

