/* =====================================================================
   לימוד יומי: דף יומי; מסלולי לימוד; מצב מצגת
   ===================================================================== */
const DAF_SEQ = [['ברכות',2,64],['שבת',2,157],['ערובין',2,105],['פסחים',2,121],['שקלים',2,22],['יומא',2,88],['סוכה',2,56],['ביצה',2,40],['ראש השנה',2,35],['תענית',2,31],['מגילה',2,32],['מועד קטן',2,29],['חגיגה',2,27],['יבמות',2,122],['כתובות',2,112],['נדרים',2,91],['נזיר',2,66],['סוטה',2,49],['גיטין',2,90],['קידושין',2,82],['בבא קמא',2,119],['בבא מציעא',2,119],['בבא בתרא',2,176],['סנהדרין',2,113],['מכות',2,24],['שבועות',2,49],['עבודה זרה',2,76],['הוריות',2,14],['זבחים',2,120],['מנחות',2,110],['חולין',2,142],['בכורות',2,61],['ערכין',2,34],['תמורה',2,34],['כריתות',2,28],['מעילה',2,21],['קנים',22,25],['תמיד',26,33],['מדות',34,37],['נדה',2,73]];
function dafYomi(date){
  const start = Date.UTC(2020, 0, 5); const d = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  let n = Math.floor((d - start) / 864e5); const total = DAF_SEQ.reduce((a, [, s, e]) => a + e - s + 1, 0); n = ((n % total) + total) % total;
  for (const [t, s, e] of DAF_SEQ) { const len = e - s + 1; if (n < len) return { t, daf: s + n }; n -= len; }
  return null;
}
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

