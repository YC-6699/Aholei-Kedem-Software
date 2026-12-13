/* =====================================================================
   לימוד יומי: דף יומי ותכנית אישית; מסלולי לימוד; מצב מצגת; הקראה
   ===================================================================== */
const DAF_SEQ = [['ברכות',2,64],['שבת',2,157],['ערובין',2,105],['פסחים',2,121],['שקלים',2,22],['יומא',2,88],['סוכה',2,56],['ביצה',2,40],['ראש השנה',2,35],['תענית',2,31],['מגילה',2,32],['מועד קטן',2,29],['חגיגה',2,27],['יבמות',2,122],['כתובות',2,112],['נדרים',2,91],['נזיר',2,66],['סוטה',2,49],['גיטין',2,90],['קידושין',2,82],['בבא קמא',2,119],['בבא מציעא',2,119],['בבא בתרא',2,176],['סנהדרין',2,113],['מכות',2,24],['שבועות',2,49],['עבודה זרה',2,76],['הוריות',2,14],['זבחים',2,120],['מנחות',2,110],['חולין',2,142],['בכורות',2,61],['ערכין',2,34],['תמורה',2,34],['כריתות',2,28],['מעילה',2,21],['קנים',22,25],['תמיד',26,33],['מדות',34,37],['נדה',2,73]];
function dafYomi(date){
  const start = Date.UTC(2020, 0, 5); const d = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  let n = Math.floor((d - start) / 864e5); const total = DAF_SEQ.reduce((a, [, s, e]) => a + e - s + 1, 0); n = ((n % total) + total) % total;
  for (const [t, s, e] of DAF_SEQ) { const len = e - s + 1; if (n < len) return { t, daf: s + n }; n -= len; }
  return null;
}
function openStudy(){
  const dy = dafYomi(new Date()); const plans = S.plans || [];
  const body = openPanel('לימוד יומי', `<h4>דף יומי – היום</h4><div class="row"><b>${dy ? `${dy.t} ${heb(dy.daf)}` : ''}</b> <button class="pbtn pri" id="dyGo">פתח</button></div>
   <h4>התכניות שלי</h4>${plans.map((p, i) => { const days = Math.floor((Date.now() - p.start) / 864e5); const u = p.from + days * p.per; return `<div class="res" data-pl="${i}"><span class="rt">${esc(p.title)}</span> – היום: ${p.per > 1 ? `יחידות ${u + 1}–${u + p.per}` : `יחידה ${u + 1}`} <button class="pbtn" data-plx="${i}" style="float:left">✕</button></div>`; }).join('') || '<div class="empty">אין תכניות</div>'}
   <div class="row"><button class="pbtn" id="plAdd">＋ תכנית לימוד לספר הפתוח</button></div>
   <h4>מסלולי לימוד</h4><div class="notice" style="font-size:12px">מסלול = רשימת מקומות לשיעור או למחקר, שעוברים עליה בכפתורים "הבא/הקודם".</div>${Object.keys(S.paths || {}).map(n => `<div class="res" data-path="${esc(n)}"><span class="rt">${esc(n)}</span> (${S.paths[n].length} מקומות)</div>`).join('') || '<div class="empty">אין מסלולים</div>'}
   <div class="row"><button class="pbtn" id="paAdd">＋ הוספת המקום הנוכחי למסלול</button></div>`);
  $('#dyGo').onclick = () => { const id = LIB.keyMap.get(norm('בבלי ' + dy.t)); if (id == null) { toast('מסכת ' + dy.t + ' לא נמצאה בספרייה'); return; } loadBook(id).then(b => go({ p: LIB.files[id].path, u: b.unitOfVal.get(String(dy.daf * 2)) ?? 0 })); };
  $('#plAdd').onclick = async () => { const f = ST.bookId != null && LIB.files[ST.bookId]; if (!f) { toast('פתחו קודם ספר'); return; } const pv = await okPrompt('כמה פרקים או דפים ליום?', '1', { title: 'תכנית לימוד' }); if (pv == null) return; const per = +pv || 1; S.plans = plans.concat([{ path: f.path, title: f.title, per, from: ST.unit, start: Date.now() }]); save(); openStudy(); };
  $$('[data-pl]', body).forEach(d => d.onclick = ev => { if (ev.target.dataset.plx) return; const p = plans[+d.dataset.pl]; const u = p.from + Math.floor((Date.now() - p.start) / 864e5) * p.per; go({ p: p.path, u }); });
  $$('[data-plx]', body).forEach(b => b.onclick = () => { plans.splice(+b.dataset.plx, 1); S.plans = plans; save(); openStudy(); });
  $('#paAdd').onclick = async () => { if (ST.bookId == null) { toast('פתחו קודם ספר'); return; } const names = Object.keys(S.paths || {}); const n = await okPrompt('שם המסלול' + (names.length ? ' (קיימים: ' + names.join(', ') + ')' : ''), names[0] || 'שיעור', { title: 'מסלול לימוד' }); if (!n) return; S.paths = S.paths || {}; (S.paths[n] = S.paths[n] || []).push({ params: place(), title: tabTitle(place()) }); S.curPath = { n, i: S.paths[n].length - 1 }; save(); toast('נוסף למסלול ' + n); drawPathBar(); };
  $$('[data-path]', body).forEach(d => d.onclick = () => { S.curPath = { n: d.dataset.path, i: 0 }; save(); go(S.paths[d.dataset.path][0].params); drawPathBar(); closePanel(); });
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
function speak(text){
  if (!window.speechSynthesis) { toast('הקראה אינה נתמכת בדפדפן זה'); return; }
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); const v = speechSynthesis.getVoices().find(v => /^he|iw/i.test(v.lang)); if (v) u.voice = v; u.lang = 'he-IL'; u.rate = S.speakRate || 0.9; speechSynthesis.speak(u);
  if (!v) toast('לא נמצא קול עברי במחשב – אפשר להתקין "עברית" בהגדרות הדיבור של Windows');
}

