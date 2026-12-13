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
const CITE_DEF = { pos: 'after', br: '()', name: 'full', word: false, gersh: false, sep: ', ', daf: 'dot' };
const COPY_DEF = { nik: true, tea: true, letters: true, tpunct: false, join: true, vnum: false };
S.cite = Object.assign({}, CITE_DEF, S.cite || {});
S.copyOpt = Object.assign({}, COPY_DEF, S.copyOpt || {});
if (!Array.isArray(S.hlHide)) S.hlHide = [];

/* ---------- the source of a place, in the chosen form ---------- */
const SHORT_NAMES = { 'בראשית': 'בר׳', 'שמות': 'שמ׳', 'ויקרא': 'ויק׳', 'במדבר': 'במ׳', 'דברים': 'דב׳', 'יהושע': 'יהו׳', 'שופטים': 'שופ׳', 'שמואל א': 'ש״א', 'שמואל ב': 'ש״ב', 'מלכים א': 'מ״א', 'מלכים ב': 'מ״ב', 'ישעיהו': 'יש׳', 'ירמיהו': 'יר׳', 'יחזקאל': 'יח׳', 'תהלים': 'תה׳', 'משלי': 'מש׳', 'איוב': 'איוב', 'שיר השירים': 'שה״ש', 'קהלת': 'קה׳', 'דברי הימים א': 'דה״א', 'דברי הימים ב': 'דה״ב', 'אורח חיים': 'או״ח', 'יורה דעה': 'יו״ד', 'אבן העזר': 'אה״ע', 'חושן משפט': 'חו״מ' };
function citeNum(n){ const h = heb(n); return S.cite.gersh ? h : h.replace(/[׳״]/g, ''); }
function citeLevel(word, n){ return (S.cite.word ? word + ' ' : '') + citeNum(n); }
// the second level of a line: the seif / halacha of a heading inside the unit, or else the line's own number
function citeSub(b, i){ const e = b.E[i]; if (!e) return null; if (b.depth >= 2 && e.addr && e.addr.length >= 2) return e.addr[1]; return e.ord || null; }
function citeText(f, b, i1, i2){
  const c = baseOfFile(f), t = f.target != null ? null : f;
  if (!t || !c) return citeOf(f, b, i1);
  const u = b.units[unitIndexOfEntry(b, i1)]; const n = u ? numOf(u) : null;
  const s1 = citeSub(b, i1), s2 = i2 != null && i2 !== i1 ? citeSub(b, i2) : null;
  const short = S.cite.name === 'short';
  const nm = x => short && SHORT_NAMES[x] ? SHORT_NAMES[x] : x;
  const range = (w, a, z) => citeLevel(w, a) + (z && z !== a ? '–' + citeNum(z) : '');
  const sep = S.cite.word ? ' ' : S.cite.sep;
  const two = (w1, a, w2) => (n != null ? citeLevel(w1, a) : (u && u.title) || '') + (s1 ? sep + range(w2, s1, s2) : '');
  const mas = () => (typeof masName === 'function' ? masName(t) : t.name);
  if (c === 'tanakh') return nm(t.name) + ' ' + two('פרק', n, 'פסוק');
  if (c === 'משנה') return (short ? 'מ׳ ' : 'משנה ') + mas() + ' ' + two('פרק', n, 'משנה');
  if (c === 'תוספתא') return (short ? 'תוספ׳ ' : 'תוספתא ') + mas() + ' ' + two('פרק', n, 'הלכה');
  if (c === 'ירושלמי') return (short ? 'ירו׳ ' : 'ירושלמי ') + mas() + ' ' + two('פרק', n, 'הלכה');
  if (c === 'בבלי') {
    if (n == null) return 'בבלי ' + mas() + ' ' + ((u && u.title) || '');
    const daf = Math.floor(n / 2), b2 = n % 2;
    const amud = S.cite.word ? `דף ${citeNum(daf)} עמוד ${b2 ? 'ב' : 'א'}` : S.cite.daf === 'amud' ? `${citeNum(daf)} ע״${b2 ? 'ב' : 'א'}` : citeNum(daf).replace(/[׳״]/g, '') + (b2 ? ':' : '.');
    return (short ? '' : 'בבלי ') + mas() + ' ' + amud;
  }
  const bk = baseBooks(c).find(x => x.f.id === t.id); const part = bk ? bk.nm : t.title;
  if (c === 'rambam') return (short ? 'רמב״ם ' + part.replace(/^הלכות\s+/, 'הל׳ ') : 'רמב״ם ' + part) + ' ' + two('פרק', n, 'הלכה');
  if (c === 'tur') return 'טור ' + nm(part) + ' ' + two('סימן', n, 'סעיף');
  if (c === 'sa') return (short ? 'שו״ע ' : 'שולחן ערוך ') + nm(part) + ' ' + two('סימן', n, 'סעיף');
  return citeOf(f, b, i1);
}
function citeWrap(s){ const br = S.cite.br; return br === '()' ? `(${s})` : br === '[]' ? `[${s}]` : s; }
function citeJoin(text, cite){
  if (S.cite.pos === 'none' || !cite) return text;
  if (S.cite.pos === 'before') return citeWrap(cite) + ' ' + text;
  return text + (S.cite.pos === 'below' ? '\n' : ' ') + citeWrap(cite);
}

/* ---------- the selected text, as it is copied ---------- */
function copyClean(t, inTalmud){
  if (!S.copyOpt.tea) t = t.replace(/[֑-ֽ֯]/g, '');
  if (!S.copyOpt.nik) t = t.replace(/[ְ-ׇּֿׁׂׅׄ]/g, '');
  if (!S.copyOpt.letters) t = t.replace(/\s?[([][א-ת]{1,2}[)\]](?=\s|$)/g, ' ').replace(/^\s?[([][א-ת]{1,2}[)\]]\s/, '');
  if (S.copyOpt.tpunct && inTalmud) t = t.replace(/[.,:;?!״"]/g, '');
  return t.replace(/[ \t]+/g, ' ').trim();
}
// the selection's lines: [{i, text}] (one entry when it is inside one line)
function selLines(){
  const sel = window.getSelection(); if (!sel || !sel.rangeCount) return [];
  const div = document.createElement('div'); div.appendChild(sel.getRangeAt(0).cloneContents());
  div.querySelectorAll('i.footnote,sup,.vtools,.noteic,.fnpane,.cited,.vc .who').forEach(x => x.remove());
  if (!S.copyOpt.letters) div.querySelectorAll('.vn').forEach(x => x.remove());
  const lines = [...div.querySelectorAll('[data-i]')].filter(x => !x.parentElement.closest('[data-i]'));
  if (!lines.length) return [{ i: null, text: div.textContent }];
  return lines.map(x => ({ i: +x.dataset.i, text: x.textContent }));
}
function selCopyText(si){
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null, b = f && CACHE.get(f.id);
  const c = f && baseOfFile(f), talmud = c === 'בבלי' || c === 'ירושלמי';
  let lines = selLines(); if (!lines.length) lines = [{ i: si.i, text: si.text }];
  const parts = lines.map(l => {
    let t = copyClean(l.text, talmud);
    if (c === 'tanakh') {
      t = t.replace(/^\([א-ת]{1,3}\)\s*/, '');   // a verse number written in the text itself
      if (S.copyOpt.vnum && b && l.i != null && b.E[l.i] && b.E[l.i].ord && lines.length > 1) t = `(${heb(b.E[l.i].ord).replace(/[׳״]/g, '')}) ` + t;
    }
    return t;
  }).filter(Boolean);
  return parts.join(S.copyOpt.join ? ' ' : '\n');
}
function selPlace(si){
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null, b = f && CACHE.get(f.id); if (!f || !b) return null;
  const lines = selLines().filter(l => l.i != null);
  let i1 = lines.length ? lines[0].i : si.i != null ? si.i : (si.k ? b.E.findIndex(x => !x.h && lineKey(b, x) === si.k) : b.units[ST.unit].start);
  if (i1 == null || i1 < 0) i1 = b.units[ST.unit].start;
  const i2 = lines.length > 1 ? lines[lines.length - 1].i : null;
  return { f, b, i1, i2 };
}
function selCite(si){
  const p = selPlace(si); if (!p) return '';
  const box = si.cid != null ? LIB.files[si.cid] : null;
  return (box ? box.label + ' על ' : '') + citeText(p.f, p.b, p.i1, p.i2);
}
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

/* ---------- the copy settings ---------- */
function setKeep(){ const b = $('#okSet .setbody'), y = b ? b.scrollTop : 0; setShow('copy'); if (b) b.scrollTop = y; }
{
  const ss2 = setSections;
  setSections = function(){
    const secs = ss2();
    const cs = (k, t, d, opts) => ({ kind: 'html', t, d, html: () => `<div class="setseg">${opts.map(([v, n]) => `<button data-cv="${v}" class="${String(S.cite[k]) === v ? 'on' : ''}">${n}</button>`).join('')}</div>`, wire: box => $$('[data-cv]', box).forEach(b => b.onclick = () => { S.cite[k] = b.dataset.cv === 'true' ? true : b.dataset.cv === 'false' ? false : b.dataset.cv; save(); setKeep(); }) });
    const co = (k, t, d) => ({ kind: 'html', t, d, html: () => `<button class="setsw ${S.copyOpt[k] ? 'on' : ''}" role="switch" aria-checked="${!!S.copyOpt[k]}"><i></i></button>`, wire: box => { const b = $('.setsw', box) || box; b.onclick = () => { S.copyOpt[k] = !S.copyOpt[k]; save(); setKeep(); }; } });
    const sample = () => {
      const ex = [['tanakh', 'בראשית', [2, 4], [5]], ['משנה', 'ברכות', [1, 1], [2]], ['בבלי', 'ברכות', [4], null], ['rambam', 'הלכות תשובה', [3, 4], null], ['sa', 'אורח חיים', [1, 2], null]];
      const one = ([c, nm, [a, z], v2]) => {
        const short = S.cite.name === 'short'; const N = citeNum, L = citeLevel; const sep = S.cite.word ? ' ' : S.cite.sep;
        if (c === 'tanakh') return (short && SHORT_NAMES[nm] ? SHORT_NAMES[nm] : nm) + ' ' + L('פרק', a) + sep + L('פסוק', z) + (v2 ? '–' + N(v2[0]) : '');
        if (c === 'משנה') return (short ? 'מ׳ ' : 'משנה ') + nm + ' ' + L('פרק', a) + sep + L('משנה', z);
        if (c === 'בבלי') return (short ? '' : 'בבלי ') + nm + ' ' + (S.cite.word ? `דף ${N(a)} עמוד א` : S.cite.daf === 'amud' ? `${N(a)} ע״א` : N(a).replace(/[׳״]/g, '') + '.');
        if (c === 'rambam') return 'רמב״ם ' + (short ? nm.replace(/^הלכות\s+/, 'הל׳ ') : nm) + ' ' + L('פרק', a) + sep + L('הלכה', z);
        return (short ? 'שו״ע ' + SHORT_NAMES[nm] : 'שולחן ערוך ' + nm) + ' ' + L('סימן', a) + sep + L('סעיף', z);
      };
      return `<div class="citeprev">${ex.map(x => `<div>${esc(citeJoin('…', one(x)).replace(/\n/g, ' ⏎ '))}</div>`).join('')}</div>`;
    };
    const copy = { id: 'copy', name: 'העתקה', icon: 'copy', groups: [
      { name: 'העתקה עם מקור', rows: [
        { kind: 'html', t: 'כך זה ייראה', d: '', html: sample },
        cs('pos', 'מקום המקור', '', [['after', 'אחרי הטקסט'], ['below', 'בשורה שמתחת'], ['before', 'לפני הטקסט'], ['none', 'בלי']]),
        cs('br', 'סוגריים', '', [['()', '( )'], ['[]', '[ ]'], ['', 'בלי']]),
        cs('name', 'שם הספר', 'למשל שמואל א או ש״א, שולחן ערוך אורח חיים או שו״ע או״ח', [['full', 'מלא'], ['short', 'מקוצר']]),
        cs('word', 'המילים פרק, פסוק, סימן, סעיף', '', [['false', 'בלי'], ['true', 'עם']]),
        cs('gersh', 'גרשיים במספרים', 'ט״ו או טו', [['true', 'עם'], ['false', 'בלי']]),
        cs('sep', 'בין פרק לפסוק', '', [[', ', 'פסיק'], [':', 'נקודתיים'], [' ', 'רווח']]),
        cs('daf', 'עמוד בתלמוד', 'דף ב עמוד א: ב.\u200F או ב ע״א', [['dot', 'ב.\u200F ב:\u200F'], ['amud', 'ב ע״א']]),
      ] },
      { name: 'הטקסט המועתק', rows: [
        co('nik', 'עם ניקוד', ''), co('tea', 'עם טעמים', ''),
        co('letters', 'עם אותיות הציון לפרשנים', 'כמו (א) בתוך הטקסט'),
        co('tpunct', 'בלי סימני פיסוק בתלמוד', ''),
        co('join', 'פסוקים ברצף', 'כמה פסוקים בפסקה אחת, ולא כל אחד בשורה'),
        co('vnum', 'עם מספרי הפסוקים', 'כשמעתיקים כמה פסוקים'),
      ] },
      { name: 'תפריט ההקשר', rows: [
        Object.assign(sw('selMenu', 'התפריט נפתח כשמסמנים טקסט', 'בלי לחיצה ימנית'), { on: () => S.selMenu !== false }),
        { kind: 'html', t: 'צבעי ההזרחה', d: 'לחיצה מסתירה או מחזירה צבע', html: () => `<div class="hlpick">${HL_COLORS.map(([c, n], i) => `<button data-hl="${i}" class="${S.hlHide.includes(i) ? 'off' : ''}" title="${n}"><i style="background:${c}"></i></button>`).join('')}</div>`, wire: box => $$('[data-hl]', box).forEach(b => b.onclick = () => { const i = +b.dataset.hl; S.hlHide = S.hlHide.includes(i) ? S.hlHide.filter(x => x !== i) : S.hlHide.concat([i]); save(); setKeep(); }) },
      ] },
    ] };
    const at = secs.findIndex(s => s.id === 'mg'); secs.splice(at >= 0 ? at + 1 : secs.length, 0, copy);
    return secs;
  };
}
