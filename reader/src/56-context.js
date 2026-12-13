/* =====================================================================
   תפריט ההקשר: קטן ומסודר, נפתח בלחיצה ימנית וגם מעצמו כשמסמנים כמה מילים.
   שלוש העתקות: טקסט בלבד, עם מקור (בתבנית שבהגדרות ← העתקה), ועם מידע ביבליוגרפי מלא;
   סימניה למקום; הזרחה בצבעים (נשמרת במחשב, לא בספר) ומחק.
   ===================================================================== */
Object.assign(ICONS, {
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  copySrc: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/><path d="M11 12h6M11 16h4"/>',
  quote: '<path d="M4 6h16M4 10h10M4 14h16M4 18h8"/>',
  marker: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  eraser: '<path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 19"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
  dict: '<path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6.5a2.5 2.5 0 0 0 0 5H19"/><path d="M9 7h6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
});
const HL_COLORS = [['#fde047', 'צהוב'], ['#86efac', 'ירוק'], ['#93c5fd', 'כחול'], ['#f9a8d4', 'ורוד'], ['#fdba74', 'כתום']];
if (!Array.isArray(S.hlHide)) S.hlHide = [];

async function clipWrite(text, toastMsg){
  try { await navigator.clipboard.writeText(text); toast(toastMsg); } catch(e) { toast('ההעתקה לא הצליחה'); }
}
const ctxCopy = si => clipWrite(selCopyText(si), 'הועתק');
const ctxCopySrc = si => clipWrite(citeJoin(selCopyText(si), selCite(si)), 'הועתק עם מקור');
function ctxCopyBib(si){
  const p = selPlace(si); if (!p) return ctxCopy(si);
  const box = si.cid != null ? LIB.files[si.cid] : null;
  let bib;
  if (box) { const c = CACHE.get(box.id); bib = bibString(box, c ? locusOf(box, c, 0) : ''); }
  else bib = bibString(p.f, locusOf(p.f, p.b, p.i1));
  return clipWrite(citeJoin(selCopyText(si), bib), 'הועתק עם מידע ביבליוגרפי');
}

/* ---------- highlighting, kept on this computer ---------- */
function hlKey(si){ return si.k || (si.i != null ? 'i' + si.i : null); }
function ctxMark(si, color){
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null; const k = hlKey(si); if (!f || !k) { toast('אפשר להזריח רק בתוך טקסט של ספר'); return; }
  addUserMark(f.path, k, { text: si.text, color }); window.getSelection().removeAllRanges(); rerender();
}
function ctxErase(si){
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null; const k = hlKey(si); if (!f || !k) return;
  const list = userMarks(f.path, k); const keep = list.filter(m => !m.text || !(m.text.includes(si.text) || si.text.includes(m.text)));
  if (keep.length === list.length) { toast('אין כאן הזרחה'); return; }
  S.notes[f.path][k] = keep; save(); window.getSelection().removeAllRanges(); rerender();
}
// highlights of lines that have no verse key (plain books) are kept by the line's number
{
  const du0 = decorateUser;
  decorateUser = function(f){
    du0(f);
    const marks = (S.notes || {})[f.path]; if (!marks) return;
    $$('#content [data-i]').forEach(v => {
      if (v.dataset.k) return;
      const list = marks['i' + v.dataset.i]; if (!list || !list.length || v.dataset.dec) return; v.dataset.dec = 1;
      for (const m of list) if (m.text) { const before = $$('mark', v).length; highlightIn(v, { text: m.text, opts: { ignoreMarks: true } }); $$('mark', v).slice(before).forEach(x => { x.className = 'uhl'; x.style.background = m.color; }); }
    });
  };
}

/* ---------- bookmarks of a place ---------- */
function ctxBookmark(si){
  const p = selPlace(si); if (!p) return;
  const e = p.b.E[p.i1]; const u = p.b.units[unitIndexOfEntry(p.b, p.i1)];
  const params = place({ u: unitIndexOfEntry(p.b, p.i1), k: e && lineKey(p.b, e) || null, l: e && e.raw != null && !lineKey(p.b, e) ? e.raw : null });
  const label = (u && u.title ? u.title : '') + (e && e.ord && lineKey(p.b, e) ? ':' + heb(e.ord) : '');
  S.bookmarks = S.bookmarks || []; S.bookmarks.unshift({ title: p.f.title, label, quote: si.text.slice(0, 80), params, t: Date.now() }); save();
  toast('נוספה סימניה'); if (typeof sideDraw === 'function') sideDraw();
}

/* ---------- the menu ---------- */
showCtx = function(x, y, si){
  const m = $('#ctx'); m.className = 'ctx2'; K5.lastSi = si;
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null;
  const tanakh = f && corpOfFile(f) === 'tanakh';
  const it = (a, ic, t, key) => `<button data-a="${a}">${ICON(ic)}<span>${t}</span>${key ? `<kbd>${key}</kbd>` : ''}</button>`;
  const cols = HL_COLORS.filter((c, i) => !S.hlHide.includes(i));
  m.innerHTML = it('copy', 'copy', 'העתקה', 'Ctrl+C') + it('copysrc', 'copySrc', 'העתקה עם מקור', 'Ctrl+Alt+C') + it('copybib', 'quote', 'העתקה עם מידע ביבליוגרפי')
    + '<hr>' + it('bm', 'bookmark', 'הוספת סימניה') + (hlKey(si) ? it('note', 'note', 'הערה אישית') : '') + it('clip', 'notebook', 'הוספה למחברת')
    + '<hr>' + it('search', 'search', 'חיפוש בספרייה') + it('searchbook', 'find', 'חיפוש בספר') + it('dict', 'dict', 'מילון') + (tanakh ? it('conc', 'list', 'קונקורדנציה') : '')
    + `<div class="ctxmore" hidden>${it('copyword', 'file', 'העתקה לוורד, עם העיצוב')}${it('parsrch', 'link', 'חיפוש מקבילות וציטוטים')}${it('gloss', 'dict', 'הוספה למילון האישי')}${it('speak', 'reading', 'הקראה')}${it('ja', 'text', 'באותיות ערביות')}</div>`
    + it('more', 'more', 'עוד')
    + (cols.length ? `<hr><div class="ctxhl"><span>${ICON('marker')}הזרחה</span>${cols.map(([c, n]) => `<i data-col="${c}" style="background:${c}" title="${n}"></i>`).join('')}<b data-a="erase" title="מחיקת ההזרחה">${ICON('eraser')}</b></div>` : '');
  m.style.display = 'flex';
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + 'px';
  m.style.top = Math.max(6, Math.min(y, innerHeight - h - 8)) + 'px';
  m.onclick = ev => {
    const col = ev.target.closest('[data-col]'), btn = ev.target.closest('[data-a]');
    if (!col && !btn) return;
    const a = btn && btn.dataset.a;
    if (a === 'more') { $('.ctxmore', m).hidden = !$('.ctxmore', m).hidden; btn.hidden = true; return; }
    m.style.display = 'none';
    if (col) return ctxMark(si, col.dataset.col);
    const ff = ST.bookId != null ? LIB.files[ST.bookId] : null;
    if (a === 'copy') ctxCopy(si);
    else if (a === 'copysrc') ctxCopySrc(si);
    else if (a === 'copybib') ctxCopyBib(si);
    else if (a === 'bm') ctxBookmark(si);
    else if (a === 'erase') ctxErase(si);
    else if (a === 'note' && ff) editNote(ff.path, hlKey(si), si.text);
    else if (a === 'clip') addClip(selCopyText(si), { cite: selCite(si), p: ff && ff.path, u: ST.unit, k: si.k });
    else if (a === 'search') { SRCH.q = { mode: 'basic', terms: si.text.split(/\s+/).slice(0, 8).map(w => ({ text: w, pre: true, plene: true, suf: false })), dist: 3, order: true, notes: false, cats: null }; SRCH.pendingRun = true; if (typeof srchRun === 'function') srchRun(); else go({ search: 1 }); }
    else if (a === 'searchbook' || a === 'conc') { openSearch(a === 'conc' ? 'tanakh' : 'family'); $('#sq').value = si.text; runSearch(); }
    else if (a === 'dict') openDict(si.text);
    else if (a === 'parsrch') { SRCH.q = { mode: 'par', par: si.text, terms: [], dist: 5, notes: false, cats: null }; SRCH.pendingRun = true; if (typeof srchRun === 'function') srchRun(); else go({ search: 1 }); }
    else if (a === 'gloss') addGloss(si.text.trim().split(/\s+/)[0]);
    else if (a === 'speak') speak(si.text);
    else if (a === 'ja') { showTip(document.body, `<div class="tt">באותיות ערביות</div><div dir="rtl" style="font-size:20px;font-family:'Traditional Arabic','Arabic Typesetting','Segoe UI',serif">${esc(ja2ar(si.text))}</div>`); $('#tip').style.left = '30%'; $('#tip').style.top = '120px'; }
    else if (a === 'copyword') ctxCopyWord(si);
  };
};
async function ctxCopyWord(si){
  const sel = window.getSelection(); const div = document.createElement('div'); if (sel.rangeCount) div.appendChild(sel.getRangeAt(0).cloneContents());
  div.querySelectorAll('i.footnote,sup.footnote-marker,.vtools,.noteic').forEach(x => x.remove());
  const cite = selCite(si);
  const html = `<div dir="rtl" style="font-family:David,'Times New Roman';font-size:14pt">${div.innerHTML} <span style="color:#555">${esc(citeWrap(cite))}</span></div>`;
  try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([citeJoin(selCopyText(si), cite)], { type: 'text/plain' }) })]); toast('הועתק, אפשר להדביק בוורד'); }
  catch(e) { clipWrite(citeJoin(selCopyText(si), cite), 'הועתק (כטקסט)'); }
}
// selecting a few words opens the menu by itself
document.addEventListener('mouseup', ev => {
  if (ev.button !== 0 || S.selMenu === false) return;
  if (ev.target.closest('#ctx,.okpop,#panel,input,textarea,select,button,#bar,#navrow,#side')) return;
  if (!ev.target.closest('#view')) return;
  clearTimeout(K5.selTimer);
  K5.selTimer = setTimeout(() => {
    const si = selInfo(); if (!si || si.text.length < 2) return;
    const sel = window.getSelection(); if (!sel.rangeCount) return;
    const r = sel.getRangeAt(0).getBoundingClientRect();
    showCtx(r.left + r.width / 2 - 110, r.bottom + 8, si);
    const m = $('#ctx'); if (r.bottom + m.offsetHeight + 12 > innerHeight) m.style.top = Math.max(6, r.top - m.offsetHeight - 8) + 'px';
  }, 30);
});
// Ctrl+C copies as the copy settings say; Ctrl+Alt+C copies with the source
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || !(e.code === 'KeyC')) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const si = selInfo(); if (!si || !window.getSelection().anchorNode || !window.getSelection().anchorNode.parentElement.closest('#view')) return;
  e.preventDefault(); $('#ctx').style.display = 'none';
  e.altKey ? ctxCopySrc(si) : ctxCopy(si);
}, true);


