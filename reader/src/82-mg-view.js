/* =====================================================================
   תצוגת טקסטים מרובים: הספר, ומסביב לו (לצדו ומתחתיו) מה שנכתב על המקום שבו הקורא עומד –
   המפרשים שנבחרו, וההערות של הספר עצמו. כמו מקראות גדולות, בלי תיבות ובלי כפתורים:
   - S.mgPos: מסביב לטקסט (ברירת המחדל: לצדו לכל הגובה ומתחתיו), רק מתחת, או רק לצדו; הקווים בין
     החלקים נגררים (S.mgSplit גובה הטקסט, S.mgSideW רוחבו). כל מפרש: אוטומטי / לצד / מתחת (S.mgWhere).
   - "המקום הנוכחי" הוא הפסוק / הקטע שנלחץ, וכשגוללים את הספר – הקטע שבראש המסך (S.sync).
   - תרגומים (S.mgTr): טור לכל תרגום לצד הטקסט, פסוק מול פסוק. תרגום עם מקור (ספר אחד שבו שורת
     מקור ושורת "תרגום:", או ספר ותרגומו) – שני טורים, והמקור מוצג או מוסתר בכפתור (S.mgSrc).
   - המפרשים: מה שכל מפרש כתב על המקום הזה בלבד, כל מפרש שלם בטור הפנוי ביותר (S.mgcols בכל חלק),
     והערות המפרש עצמו מתחתיו. ההערות של הספר: הסימן בטקסט, וההערה עצמה כאן.
   - בחירת המפרשים: כפתור אחד – רשימה לפי תקופות, עם חיפוש, וליד כל מפרש כמה פעמים הוא מפרש
     את הפרק (מקישורי השורות, בלי לפתוח את הספרים). גם ספרים שקישורי השורות קושרים לספר הזה,
     אף שבספרייה הם במקום אחר (תרגום ותפסיר רס״ג על כל התורה).
   ===================================================================== */
Object.assign(ICONS, {
  open: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  vText: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 7.5h7M8.5 11h7M8.5 14.5h7"/>',
  vMg: '<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M6 7h12M6 10h12"/><path d="M3 13.5h18"/><path d="M12 13.5V21"/>',
  vDbl: '<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M12 3v18"/><path d="M14.5 7.5h4M14.5 11h4M5.5 7.5h4M5.5 11h4"/>',
  vOne: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8 7h8"/><path d="M9.5 10.5h5M9.5 13h5" opacity=".6"/><path d="M8 16.5h8"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9s1.2-6.4 3.8-9z"/>',
  move: '<path d="M12 3v18M3 12h18"/><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
});
if (S.mgSplit == null) S.mgSplit = 44;

const MG = { f: null, b: null, u: null, kids: [], maps: new Map(), cur: -1, token: 0, follow: true };
const MG_ERAS = ['נוסחים', 'תרגומים', 'ראשונים', 'אחרונים', 'מחברי זמננו'];
function mgEra(k){ if (k.role === 'version') return 'נוסחים'; if (k.role === 'trans' || k.group === 'תרגומים') return 'תרגומים'; return MG_ERAS.includes(k.group) ? k.group : 'עוד'; }

/* the book's own notes: <sup class="footnote-marker">א</sup><i class="footnote">…</i> */
function bookHasNotes(b){
  if (!b) return false;
  if (b.hasFn == null) { b.hasFn = false; for (const e of b.E) if (!e.h && e.html && e.html.includes('class="footnote"')) { b.hasFn = true; break; } }
  return b.hasFn;
}
function notesOf(html){
  const out = []; const re = /<sup class="footnote-marker">([\s\S]*?)<\/sup>\s*<i class="footnote">([\s\S]*?)<\/i>/g; let m;
  while ((m = re.exec(html || ''))) out.push({ mk: stripTags(m[1]).trim(), html: m[2] });
  return out;
}

/* ---------- which texts: the book's commentaries, and the books its line links tie to this book ---------- */
const mgLab = k => k.label || k.title;
// books that the line links join to this book's lines as commentaries or translations, though the library puts them elsewhere
// (one book on the whole Torah: תרגום ותפסיר רס״ג)
function mgLinked(f, b){
  if (!b || typeof otzLinksFor !== 'function') return [];
  const key = b.otzLines && b.otzLines.key;
  if (b.mgLinked && b.mgLinked.key === key) return b.mgLinked.list;
  const have = new Set(childMetas(f).map(k => k.id)); have.add(f.id);
  const names = new Set(childMetas(f).map(k => norm(mgLab(k))));
  const out = new Map();
  for (const e of b.E) { if (e.h) continue; for (const x of otzLinksFor(f, b, e)) if ((x.type === 'commentary' || x.type === 'targum') && !have.has(x.id) && !out.has(x.id)) { const k = LIB.files[x.id]; if (k && !names.has(norm(mgLab(k)))) { names.add(norm(mgLab(k))); out.set(x.id, k); } } }
  const list = [...out.values()];
  if (key) b.mgLinked = { key, list };
  return list;
}
function mgAll(f, b){ return commList(f).concat(mgLinked(f, b)); }
function mgSelKids(f, b){
  const out = selectedKids(f).slice();
  const want = new Set(S.sel[corpusOf(f)] || []);
  for (const k of mgLinked(f, b)) if (want.has(norm(mgLab(k)))) out.push(k);
  if (S.sortChrono !== false) out.sort((a, c) => chronoKey(a) - chronoKey(c));
  return out;
}
// a translation stands beside the text, verse against verse (S.mgTr); the commentaries go around it
const mgIsTr = k => mgEra(k) === 'תרגומים';
const mgTrSide = () => S.mgTr !== false;

/* ---------- a source and its translation ---------- */
// one book holding both: each passage a line of the source and a line "תרגום:" (תרגום ותפסיר רס״ג)
const MG_TR_RE = /^\s*(?:<[^>]+>\s*)?<small>\s*תרגום[^<]{0,12}<\/small>\s*/;
function mgBiling(c){
  if (!c) return false;
  if (c.biling == null) { let n = 0, t = 0; for (const e of c.E) { if (e.h) continue; if (++n > 400) break; if (MG_TR_RE.test(e.html)) t++; } c.biling = n > 0 && t >= n * 0.2; }
  return c.biling;
}
const mgSrcOn = k => (S.mgSrc || {})[norm(mgLab(k))] !== false;
function mgSrcToggle(k){ S.mgSrc = S.mgSrc || {}; const n = norm(mgLab(k)); if (S.mgSrc[n] === false) delete S.mgSrc[n]; else S.mgSrc[n] = false; save(); }
// a passage's lines: [source html, translation html] (a book of both, or a book and its translation apart)
function mgTwo(r, bls, tbls){
  const take = (c, list) => list.map(bl => bl.idx.filter(i => !c.E[i].h).map(i => c.E[i].html)).flat();
  if (r.tc) return [take(r.c, bls).map(h => render(h)).join('<br>'), take(r.tc, tbls || []).map(h => render(h)).join('<br>')];
  const s = [], t = [];
  for (const h of take(r.c, bls)) (MG_TR_RE.test(h) ? t : s).push(render(h.replace(MG_TR_RE, '')));
  return [s.join('<br>'), t.join('<br>')];
}
const mgIsTwo = r => !!r && !!r.c && (!!r.tc || mgBiling(r.c));
async function mgLoadKid(k, b, u){
  const c = await loadBook(k.id); const m = (await mapOntoReady(c, b)).get(u.val) || [];
  const r = { c, m };
  if (!mgBiling(c)) {
    // a book and its translation apart (…, תרגום): the one whose name says תרגום is the translation
    const p = typeof transOf === 'function' ? transOf(k) : null;
    if (p && p !== k && isTransName(p) && !isTransName(k)) { try { r.tc = await loadBook(p.id); r.tm = (await mapOntoReady(r.tc, b)).get(u.val) || []; } catch(e) {} }
  }
  return r;
}

/* ---------- drawing ---------- */
// where the commentaries go: around the text (beside it and below it), below it, or beside it
function mgLayout(){ const p = S.mgPos || 'around'; const w = $('#main') ? $('#main').clientWidth : 1200; return p === 'around' && w < 900 ? 'below' : p === 'side' && w < 640 ? 'below' : p; }
function mgFit(){
  const el = $('#mg2'); if (!el) return;
  const top = el.getBoundingClientRect().top - $('#main').getBoundingClientRect().top + $('#main').scrollTop;
  el.style.height = Math.max(340, $('#main').clientHeight - top - 10) + 'px';
}
window.addEventListener('resize', () => {
  const el = $('#mg2'); if (!el) return; mgFit();
  const L = mgLayout(); if (!el.classList.contains(L)) { el.classList.remove('below', 'side', 'around'); el.classList.add(L); }
  clearTimeout(MG.rsz); MG.rsz = setTimeout(mgComms, 150);
});
const mgClamp = (v, d) => Math.min(80, Math.max(15, +v || d));

async function mgRender(f, b, token){
  const content = $('#content'); const u = b.units[ST.unit];
  const kids = mgSelKids(f, b);
  const notes = bookHasNotes(b);
  Object.assign(MG, { f, b, u, kids, maps: new Map(), cur: -1, token, notes, cnt: null });
  const total = mgAll(f, b).length;
  content.innerHTML = `<div class="mg2 ${mgLayout()}" id="mg2" style="--split:${mgClamp(S.mgSplit, 44)};--sidew:${mgClamp(S.mgSideW, 58)}">
    <section class="mg2t"><div class="mg2tb base ${S.flow ? 'flow' : ''}" id="baseText"></div></section>
    <div class="mg2gut" id="mg2gut" title="גרירה משנה את הגודל"><i></i></div>
    <section class="mg2c"><div class="mg2ch"><span class="mg2cur" id="mg2cur"></span><span class="grow"></span>${total ? `<button class="mg2pick" id="mg2pick" data-popkeep title="בחירת המפרשים">${ICON('list')}<span>מפרשים</span><b>${kids.length}</b></button>` : ''}</div>
      <div class="mg2cb" id="mg2cb"></div></section>
    <div class="mg2gut v" id="mg2vgut" title="גרירה משנה את הרוחב"><i></i></div>
    <section class="mg2low"><div class="mg2cb" id="mg2cb2"></div></section></div>`;
  $('#main').scrollTop = 0;
  mgFit();
  mgDrawText();
  const base = $('#baseText');
  base.addEventListener('click', ev => {
    if (ev.target.closest('a.ref,.vtools,.noteic,.mgth,button')) return;
    const v = ev.target.closest('.mgr, .v'); if (!v) return;
    if (getSelection().toString()) return;
    mgSelect(+v.dataset.i, { user: true });
  }, true);
  base.addEventListener('scroll', mgOnScroll, { passive: true });
  mgGutter($('#mg2gut'), false); mgGutter($('#mg2vgut'), true);
  if ($('#mg2pick')) $('#mg2pick').onclick = e => { e.stopPropagation(); mgPicker(e.currentTarget); };
  // where to start: the place asked for, a search hit, or the top of the chapter
  let start = -1;
  if (ST.sel) { const v = $(`#baseText .v[data-k="${CSS.escape(ST.sel)}"]`); if (v) start = +v.dataset.i; }
  if (start < 0 && ST.line != null) { const v = $('#baseText .v.hit'); if (v) start = +v.dataset.i; }
  if (start < 0) { const v = $('#baseText .v'); if (v) start = +v.dataset.i; }
  mgSelect(start, { scroll: start >= 0 && (ST.sel || ST.line != null) });
  if (ST.hl) scrollToHit();
  // the texts of this chapter, each drawn as soon as it is ready; the translations beside the text first
  let done = 0;
  const order = kids.filter(k => mgTrSide() && mgIsTr(k)).concat(kids.filter(k => !(mgTrSide() && mgIsTr(k))));
  await pool(order, 4, async k => {
    try {
      const r = await mgLoadKid(k, b, u);
      if (token !== ST.loadingToken) return;
      MG.maps.set(k.id, r);
    } catch(e) { MG.maps.set(k.id, { c: null, m: [] }); }
    if (token !== ST.loadingToken) return;
    if (mgTrSide() && mgIsTr(k)) mgTextSoon(); else mgCommsSoon();
    setProg(5 + 95 * (++done) / kids.length);
  });
  setProg(0);
}

/* the text, and the translations beside it in columns, verse against verse */
function mgTextSoon(){ clearTimeout(MG.textT); MG.textT = setTimeout(() => { mgDrawText(); mgComms(); }, 60); }
function mgTrCols(){
  if (!mgTrSide()) return [];
  const cols = [];
  for (const k of MG.kids) {
    if (!mgIsTr(k)) continue;
    const r = MG.maps.get(k.id); if (!r || !r.c) continue;
    if (mgIsTwo(r)) { if (mgSrcOn(k)) cols.push({ k, r, part: 0, two: true }); cols.push({ k, r, part: 1, two: true }); }
    else cols.push({ k, r, part: -1 });
  }
  return cols;
}
function mgDrawText(){
  const { f, b, u } = MG; const t = $('#baseText'); if (!t || !b) return;
  // keep the place: the verse at the top stays at the top
  let anchor = null, off = 0;
  if (t.firstChild) { const r = t.getBoundingClientRect(); for (const v of $$('.v', t)) { const c = v.getBoundingClientRect(); if (c.bottom > r.top + 4) { anchor = v.dataset.i; off = c.top - r.top; break; } } }
  const cols = mgTrCols();
  const head = `<div class="unit-h">${esc(f.title)} ${esc(u.title || '')}</div>`;
  if (!cols.length) { t.classList.remove('grid'); t.innerHTML = head + renderBaseUnit(b, u); }
  else {
    // each block of a translation in the row of its verse (a whole chapter's block: the first row)
    const rowOf = new Map(); let first = -1;
    for (let i = u.start; i < u.end; i++) { const e = b.E[i]; if (e.h) continue; if (first < 0) first = i; const key = lineKey(b, e); if (key && !rowOf.has(key)) rowOf.set(key, i); }
    const cells = cols.map(col => {
      const at = new Map(); const add = (i, bl, which) => { if (!at.has(i)) at.set(i, [[], []]); at.get(i)[which].push(bl); };
      for (const bl of col.r.m) add(rowOf.has(bl.key) ? rowOf.get(bl.key) : first, bl, 0);
      if (col.r.tc) for (const bl of col.r.tm || []) add(rowOf.has(bl.key) ? rowOf.get(bl.key) : first, bl, 1);
      const out = new Map();
      for (const [i, [bls, tbls]] of at) out.set(i, col.part < 0 ? bls.map(bl => mgBlockHtml(col.r.c, bl)).join('<br>') : mgTwo(col.r, bls, tbls)[col.part]);
      return out;
    });
    const hd = col => {
      const k = col.k; const nm = col.part === 0 ? 'מקור' : col.part === 1 && col.two ? (mgSrcOn(k) ? 'תרגום' : '') : '';
      const tools = col.part !== 0 ? `<span class="mgct">${col.two ? `<button data-src="${k.id}" class="${mgSrcOn(k) ? 'on' : ''}" title="${mgSrcOn(k) ? 'הסתרת המקור' : 'הצגת המקור לצד התרגום'}">${ICON('globe')}</button>` : ''}<button data-rm="${k.id}" title="הסרת ${esc(mgLab(k))}">${ICON('close')}</button></span>` : '';
      return `<div class="mgh">${col.part === 1 && col.two && mgSrcOn(k) ? `<span class="mghs">${nm}</span>` : `<button class="mgcn" data-open="${k.id}" title="פתיחת ${esc(k.title || mgLab(k))}">${esc(mgLab(k))}</button>${nm ? `<span class="mghs">${nm}</span>` : ''}`}${tools}</div>`;
    };
    const rows = [];
    for (let i = u.start; i < u.end; i++) {
      const e = b.E[i];
      if (e.h) { if (i !== u.start) rows.push(`<div class="unit-h mgspan">${render(e.html)}</div>`); continue; }
      rows.push(`<div class="mgr" data-i="${i}"><div class="mgx0">${renderBaseUnit(b, { start: i, end: i + 1 })}</div>${cells.map((c, ci) => `<div class="mgx${cols[ci].part === 0 ? ' src' : ''}">${c.get(i) || ''}</div>`).join('')}</div>`);
    }
    t.classList.add('grid'); t.style.setProperty('--tc', cols.length);
    t.innerHTML = `<div class="mgth"><div class="mgh mgh0">${esc(f.title)} ${esc(u.title || '')}</div>${cols.map(hd).join('')}</div>${rows.join('')}`;
    $$('[data-open]', t).forEach(x => x.onclick = () => openChildAt(+x.dataset.open, b));
    $$('[data-rm]', t).forEach(x => x.onclick = () => mgToggle(LIB.files[+x.dataset.rm], false));
    $$('[data-src]', t).forEach(x => x.onclick = () => { mgSrcToggle(LIB.files[+x.dataset.src]); mgDrawText(); mgComms(); });
  }
  if (MG.cur >= 0) { $$(`#baseText [data-i="${MG.cur}"]`).forEach(x => x.classList.add('cur')); }
  if (anchor != null) { const v = $(`#baseText .v[data-i="${anchor}"]`); if (v) { MG.lock = performance.now(); t.scrollTop += v.getBoundingClientRect().top - t.getBoundingClientRect().top - off; } }
}

// a note's mark shows the note: the book's beside it, a commentary's under the commentary (before the page's own small window of the note)
window.addEventListener('click', ev => {
  const fm = ev.target.closest && ev.target.closest('#mg2 sup.footnote-marker'); if (!fm) return;
  const art = fm.closest('.mgc');
  if (art) { const n = $(`.mgn[data-mk="${CSS.escape(fm.textContent.trim())}"]`, art); if (!n) return; ev.stopPropagation(); ev.preventDefault(); mgFlash(n); return; }
  const v = fm.closest('.mg2t .v'); if (!v || !MG.notes) return;
  ev.stopPropagation(); ev.preventDefault();
  mgSelect(+v.dataset.i, { user: true }); mgFlashNote(fm.textContent.trim());
}, true);

/* the place the reader is at */
function mgSelect(i, o = {}){
  const b = MG.b; if (!b || !$('#mg2')) return;
  MG.cur = i;
  $$('#baseText .cur').forEach(x => x.classList.remove('cur'));
  const v = i >= 0 ? $(`#baseText .v[data-i="${i}"]`) : null;
  if (v) { v.classList.add('cur'); const r = v.closest('.mgr'); if (r) r.classList.add('cur'); }
  const e = b.E[i]; const key = e ? lineKey(b, e) : null;
  if (o.user || o.follow) {
    ST.sel = key;
    if (key) history.replaceState(null, '', '#' + Object.entries(place({ k: key })).filter(([a, x]) => x != null && x !== '').map(([a, x]) => a + '=' + encodeURIComponent(x)).join('&'));
  }
  if (o.user) MG.follow = false, setTimeout(() => MG.follow = true, 500);
  if (v && o.scroll) { const t = $('#baseText'); MG.lock = performance.now(); t.scrollTop += v.getBoundingClientRect().top - t.getBoundingClientRect().top - t.clientHeight * 0.25; }
  mgComms(); ['#mg2cb', '#mg2cb2'].forEach(s => $(s) && ($(s).scrollTop = 0));
}
// when the book is scrolled, the other texts follow the passage at the top
function mgOnScroll(){
  if (S.sync === false || MG.ticking) return;
  MG.ticking = true;
  requestAnimationFrame(() => {
    MG.ticking = false;
    if (!MG.follow || (MG.lock && performance.now() - MG.lock < 300)) return;
    const t = $('#baseText'); if (!t) return;
    const r = t.getBoundingClientRect(); const top = r.top + ($('.mgth', t) ? $('.mgth .mgh', t).offsetHeight : 0);
    const cur = $(`#baseText .v[data-i="${MG.cur}"]`);
    if (cur) { const c = (cur.closest('.mgx0') || cur).getBoundingClientRect(); if (c.bottom > top + 8 && c.top < r.bottom - 30) return; }
    for (const v of $$('#baseText .v')) { const c = (v.closest('.mgx0') || v).getBoundingClientRect(); if (c.bottom > top + 12) { if (+v.dataset.i !== MG.cur) mgSelect(+v.dataset.i, { follow: true }); return; } }
  });
}
// the lines between the parts: the text's height (S.mgSplit), and beside the text the width (S.mgSideW, around the text)
function mgGutter(g, vert){
  const box = $('#mg2'); if (!g) return;
  g.onpointerdown = e => {
    e.preventDefault(); g.setPointerCapture(e.pointerId); box.classList.add('drag');
    const r = box.getBoundingClientRect(); const side = vert || box.classList.contains('side'); const key = vert ? 'mgSideW' : 'mgSplit'; const prop = vert ? '--sidew' : '--split';
    g.onpointermove = ev => { const p = side ? (r.right - ev.clientX) / r.width : (ev.clientY - r.top) / r.height; S[key] = Math.round(Math.min(80, Math.max(15, p * 100))); box.style.setProperty(prop, S[key]); };
    g.onpointerup = () => { g.onpointermove = null; g.onpointerup = null; box.classList.remove('drag'); save(); mgComms(); };
  };
  g.ondblclick = () => { const key = vert ? 'mgSideW' : 'mgSplit', d = vert ? 58 : 44; S[key] = d; box.style.setProperty(vert ? '--sidew' : '--split', d); save(); mgComms(); };
}

/* what is written on the current place */
function mgCommsSoon(){ if (MG.soon) return; MG.soon = requestAnimationFrame(() => { MG.soon = 0; mgComms(); }); }
const mgWhere = k => (S.mgWhere || {})[norm(mgLab(k))] || '';
function mgComms(){
  const box = $('#mg2cb'); if (!box || !MG.b) return;
  const { f, b } = MG; const e = b.E[MG.cur];
  const key = e ? lineKey(b, e) : null;
  const isDaf = b.kind0 === 'daf';
  // around the text, with one commentary or none there is nothing to put below it: the text takes the whole height
  const around = $('#mg2').classList.contains('around') && !$('#mg2').classList.toggle('nolow', MG.kids.filter(k => !(mgTrSide() && mgIsTr(k))).length + (MG.notes ? 1 : 0) < 2);
  $('#mg2cur').textContent = e && key ? mgPlaceName(b, e) : '';
  const parts = [], none = [], wait = [];
  const fn = MG.notes && e ? notesOf(e.html) : [];
  if (fn.length) parts.push({ html: `<article class="mgc mgnotes"><h4><span class="mgcn">הערות</span></h4><div class="mgcb">${fn.map(n => `<div class="mgn" data-mk="${esc(n.mk)}"><b>${esc(n.mk)}</b> ${render(n.html)}</div>`).join('')}</div></article>` });
  const kids = MG.kids.filter(k => !(mgTrSide() && mgIsTr(k)));
  if (key) {
    const cov = covers5(key);
    for (const k of kids) {
      const r = MG.maps.get(k.id);
      if (!r) { wait.push(k); continue; }
      const mine = r.m.filter(cov);
      if (!mine.length) { none.push(k); continue; }
      const two = mgIsTwo(r), src = two && mgSrcOn(k);
      let body;
      if (two) { const tm = r.tc ? (r.tm || []).filter(cov) : null; const [s, t] = mgTwo(r, mine, tm); body = src ? `<div class="mgbi"><div class="src">${s}</div><div>${t}</div></div>` : t; }
      else { const multi = mine.length > 1; body = mine.map(bl => `<div class="cb" data-k="${esc(bl.key)}">${multi && bl.label ? `<span class="mgbl">${esc(bl.label)}</span>` : ''}${mgBlockHtml(r.c, bl)}</div>`).join(''); }
      // the commentary's own notes, under it
      const ns = mine.flatMap(bl => bl.idx.flatMap(i => notesOf(r.c.E[i].html)));
      const w = around ? mgWhere(k) : '';
      const tools = `${two ? `<button data-src="${k.id}" class="${src ? 'on' : ''}" title="${src ? 'הסתרת המקור' : 'הצגת המקור לצד התרגום'}">${ICON('globe')}</button>` : ''}${around ? `<button data-where="${k.id}" class="${w ? 'on' : ''}" title="מקום הפירוש: ${w === 'side' ? 'לצד הטקסט' : w === 'below' ? 'מתחת לטקסט' : 'אוטומטי'}" data-popkeep>${ICON('move')}</button>` : ''}<button data-rm="${k.id}" title="הסרת ${esc(mgLab(k))} מהמפרשים המוצגים">${ICON('close')}</button>`;
      parts.push({ where: w, html: `<article class="mgc${src ? ' two' : ''}" data-cid="${k.id}"><h4><button class="mgcn" data-open="${k.id}" data-k="${esc(mine[0].key)}" title="פתיחת ${esc(k.title || mgLab(k))} במקום הזה">${esc(mgLab(k))}</button><span class="mgct">${tools}</span></h4><div class="mgcb">${body}</div>${ns.length ? `<div class="mgcnotes">${ns.map(n => `<div class="mgn" data-mk="${esc(n.mk)}"><b>${esc(n.mk)}</b> ${render(n.html)}</div>`).join('')}</div>` : ''}</article>` });
    }
  } else wait.length = 0;
  let foot = '';
  if (wait.length) foot += `<div class="mg2more loading">טוען ${wait.length === 1 ? 'מפרש' : wait.length + ' מפרשים'}…</div>`;
  if (none.length && parts.length) foot += `<div class="mg2more">אין כאן פירוש של: ${none.map(k => esc(mgLab(k))).join(' · ')}</div>`;
  const nr = e && key && typeof refsFor === 'function' ? refsFor(f, b, e).length : 0;
  if (nr) foot += `<div class="mg2more"><button class="mg2lnk" id="mg2src">מצוטט ב־${nr} מקומות</button></div>`;
  let empty = '';
  if (!parts.length && !wait.length) {
    const trOnly = MG.kids.length && !kids.length;
    empty = !MG.kids.length && !fn.length
      ? (mgAll(f, b).length ? `<div class="mg2empty">לא נבחרו מפרשים<button class="mg2lnk" id="mg2pick2" data-popkeep>בחירת מפרשים</button></div>` : `<div class="mg2empty">${MG.notes ? 'אין הערות לקטע הזה' : 'אין כאן טקסטים נוספים'}</div>`)
      : trOnly ? `<div class="mg2empty">התרגומים מוצגים לצד הטקסט<button class="mg2lnk" id="mg2pick2" data-popkeep>בחירת מפרשים</button></div>`
      : `<div class="mg2empty">${key || fn.length ? 'אין פירוש ל' + (isDaf ? 'קטע' : b.depth >= 2 || b.kind0 ? 'מקום' : 'קטע') + ' הזה' : (MG.notes ? 'אין הערות לקטע הזה' : 'בחרו פסוק או קטע בטקסט')}</div>`;
    if (none.length && kids.length) empty += `<div class="mg2more">מוצגים: ${kids.map(k => esc(mgLab(k))).join(' · ')}</div>`;
  }
  const low = $('#mg2cb2');
  const [side, below] = mgDistribute(around ? [box, low] : [box], parts);
  box.innerHTML = (side || empty) + foot;
  if (low) low.innerHTML = around ? below || '' : '';
  for (const el of around ? [box, low] : [box]) {
    $$('[data-open]', el).forEach(x => x.onclick = () => openChildAt(+x.dataset.open, b));
    $$('[data-rm]', el).forEach(x => x.onclick = () => mgToggle(LIB.files[+x.dataset.rm], false));
    $$('[data-src]', el).forEach(x => x.onclick = () => { mgSrcToggle(LIB.files[+x.dataset.src]); mgComms(); });
    $$('[data-where]', el).forEach(x => x.onclick = ev => { ev.stopPropagation(); mgWherePick(x, LIB.files[+x.dataset.where]); });
  }
  if ($('#mg2src')) $('#mg2src').onclick = () => openSources(f, b, e);
  if ($('#mg2pick2')) $('#mg2pick2').onclick = ev => { ev.stopPropagation(); mgPicker($('#mg2pick') || ev.currentTarget); };
}
function mgWherePick(anchor, k){
  const w = mgWhere(k);
  const p = popAt(anchor, `<div class="mglook">${[['', 'אוטומטי', 'היכן שיש מקום'], ['side', 'לצד הטקסט', ''], ['below', 'מתחת לטקסט', '']].map(([v, t, d]) => `<label class="mglk"><input type="radio" name="mgw" value="${v}" ${w === v ? 'checked' : ''}> ${t}${d ? ` <small>${d}</small>` : ''}</label>`).join('')}</div>`, 'mglookpop');
  $$('input', p).forEach(c => c.onchange = () => { S.mgWhere = S.mgWhere || {}; const n = norm(mgLab(k)); if (c.value) S.mgWhere[n] = c.value; else delete S.mgWhere[n]; save(); closePops(); mgComms(); });
}
// a commentary's own heading of the place ("פסוק ד") is the place already named above
function mgBlockHtml(c, bl){ const idx = bl.idx.filter(i => !c.E[i].h); return blockHtml(c, idx.length ? Object.assign({}, bl, { idx }) : bl); }
// like the printed page: each commentary whole, in the column (beside the text or below it) that is least full so far
function mgDistribute(boxes, parts){
  if (!parts.length) return boxes.map(() => '');
  const regs = boxes.map((box, ri) => {
    const w = Math.max(200, box.clientWidth - 36), h = Math.max(120, box.clientHeight);
    const n = Math.max(1, Math.min(+S.mgcols || 3, 4, Math.floor(w / 270) || 1));
    return { ri, cols: Array.from({ length: n }, () => ({ len: 0, h: [], area: (w / n) * h })) };
  });
  const all = regs.flatMap(r => r.cols.map(c => Object.assign(c, { r })));
  const sz = p => stripTags(p.html).length + 200;
  // a commentary given its place goes there; the others where they fill the least
  for (const p of parts) {
    const want = p.where === 'side' ? 0 : p.where === 'below' && regs.length > 1 ? 1 : -1;
    const pool = want >= 0 ? all.filter(c => c.r.ri === want) : all;
    const c = pool.reduce((a, x) => (x.len + sz(p)) / x.area < (a.len + sz(p)) / a.area ? x : a);
    c.h.push(p.html); c.len += sz(p);
  }
  return regs.map(r => {
    const cols = r.cols.filter(c => c.h.length); if (!cols.length) return '';
    return `<div class="mgcols" style="--n:${cols.length}">${cols.map(c => `<div class="mgcol">${c.h.join('')}</div>`).join('')}</div>`;
  });
}
function mgPlaceName(b, e){
  if (b.kind0 === 'daf') return heb(e.ord);
  if (b.depth >= 1 && lineKey(b, e)) return (b.depth === 1 && TANAKH_N && MG.f && (TANAKH_N.has(norm(MG.f.name)) || TANAKH_N.has(norm(MG.f.title))) ? 'פסוק ' : '') + heb(e.ord);
  return '';
}
function mgFlashNote(mk){ const n = $(`#mg2 .mgnotes .mgn[data-mk="${CSS.escape(mk)}"]`); if (n) mgFlash(n); }
function mgFlash(n){
  n.scrollIntoView({ block: 'nearest' });
  n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash');
}

/* ---------- choosing the commentaries ---------- */
function mgToggle(k, on){
  const f = MG.f || LIB.files[ST.bookId]; const corp = corpusOf(f); const nl = norm(mgLab(k));
  const cur = S.sel[corp] || mgSelKids(f, MG.b).map(x => norm(mgLab(x)));
  S.sel[corp] = on ? (cur.includes(nl) ? cur : cur.concat([nl])) : cur.filter(x => x !== nl);
  save(); mgAfterPick();
}
function mgAfterPick(){
  clearTimeout(MG.pickT);
  MG.pickT = setTimeout(() => { if ($('#mg2') && ST.mode === 'mg') mgRefreshKids(); else rerender(); }, 200);
}
// a new choice: only the commentaries added are read, the rest stay as they are
async function mgRefreshKids(){
  const { f, b, u } = MG; if (!f) return;
  const token = ST.loadingToken;
  MG.kids = mgSelKids(f, b);
  const pk = $('#mg2pick b'); if (pk) pk.textContent = MG.kids.length;
  mgDrawText(); mgComms();
  await pool(MG.kids.filter(k => !MG.maps.has(k.id)), 4, async k => {
    try { const r = await mgLoadKid(k, b, u); if (token !== ST.loadingToken) return; MG.maps.set(k.id, r); }
    catch(e) { MG.maps.set(k.id, { c: null, m: [] }); }
    if (token !== ST.loadingToken) return;
    if (mgTrSide() && mgIsTr(k)) mgTextSoon(); else mgCommsSoon();
  });
}
// how often each commentary comments on this chapter: from the line links of the book, without opening the commentaries
function mgCounts(f, b, u){
  if (MG.cnt && MG.cnt.u === u) return MG.cnt.n;
  const n = new Map();
  if (typeof otzLinksFor === 'function') for (let i = u.start; i < u.end; i++) { const e = b.E[i]; if (e.h) continue; const seen = new Set(); for (const x of otzLinksFor(f, b, e)) if (!seen.has(x.id)) { seen.add(x.id); n.set(x.id, (n.get(x.id) || 0) + 1); } }
  for (const [id, r] of MG.maps) if (!n.has(id) && r.m.length) n.set(id, r.m.length);
  MG.cnt = { u, n: n.size ? n : null };
  return MG.cnt.n;
}
function mgPicker(anchor){
  const f = MG.f || LIB.files[ST.bookId]; const b = MG.b || CACHE.get(ST.bookId); if (!f || !b) return;
  const u = b.units[ST.unit]; const corp = corpusOf(f);
  const list = mgAll(f, b);
  const sel = () => new Set(mgSelKids(f, b).map(k => k.id));
  const cnt = mgCounts(f, b, u);
  const groups = MG_ERAS.concat(['עוד']).map(g => [g, list.filter(k => mgEra(k) === g)]).filter(([g, l]) => l.length);
  const row = k => { const c = cnt ? (cnt.get(k.id) || 0) : null; return `<label class="mgpr ${c === 0 ? 'zero' : ''}" data-n="${esc(norm(mgLab(k) + ' ' + (k.title || '')))}"><input type="checkbox" value="${k.id}"><span class="n">${esc(mgLab(k))}</span>${c != null ? `<span class="c" title="${c ? 'מפרש ' + c + ' פסוקים או קטעים בפרק הזה' : 'אין לו פירוש על הפרק הזה'}">${c || ''}</span>` : ''}</label>`; };
  const p = popAt(anchor, `<div class="mgp">
    ${list.length > 8 ? `<input type="search" class="mgps" placeholder="חיפוש מפרש" aria-label="חיפוש מפרש">` : ''}
    <div class="mgpq"><button data-q="def">ברירת המחדל</button><button data-q="here" ${cnt ? '' : 'hidden'}>כל המפרשים על הפרק</button><button data-q="none">ניקוי</button></div>
    <div class="mgpl">${groups.map(([g, l]) => `<div class="mgpg">${groups.length > 1 ? `<div class="mgpgh">${esc(g)}</div>` : ''}${l.map(row).join('')}</div>`).join('')}</div>
    ${cnt ? '<div class="mgpf">המספר: כמה פסוקים או קטעים בפרק הזה הוא מפרש</div>' : ''}
  </div>`, 'mgpop');
  const sync = () => { const s = sel(); $$('.mgpr input', p).forEach(c => { c.checked = s.has(+c.value); c.closest('.mgpr').classList.toggle('on', c.checked); }); };
  sync();
  $$('.mgpr input', p).forEach(c => c.onchange = () => { mgToggle(LIB.files[+c.value], c.checked); c.closest('.mgpr').classList.toggle('on', c.checked); });
  $$('[data-q]', p).forEach(bt => bt.onclick = () => {
    const q = bt.dataset.q;
    if (q === 'def') S.sel[corp] = defaultSel(f);
    else if (q === 'none') S.sel[corp] = [];
    else if (q === 'here') S.sel[corp] = list.filter(k => cnt && cnt.get(k.id)).map(k => norm(mgLab(k)));
    save(); sync(); mgAfterPick();
  });
  const s = $('.mgps', p);
  if (s) { s.oninput = () => { const q = norm(s.value.trim()); $$('.mgpr', p).forEach(r => r.hidden = !!q && !r.dataset.n.includes(q)); $$('.mgpg', p).forEach(g => g.hidden = !$$('.mgpr', g).some(r => !r.hidden)); }; setTimeout(() => s.focus(), 0); }
  p._place();
}
// the old chooser (34-clean-look.js) is this one now, wherever it is asked for
openCommChooser = function(anchor, f){ if ($('#mg2pick')) return mgPicker($('#mg2pick')); MG.f = f; MG.b = CACHE.get(f.id); MG.cnt = null; mgPicker(anchor); };
openCommPicker = function(f){ openCommChooser($('#mg2pick'), f); };

/* ---------- into the program ---------- */
{
  const rmg = renderMG;
  renderMG = async function(f, b, token){ if (ST.mode !== 'mg') return rmg(f, b, token); return mgRender(f, b, token); };
  const sk = selectKey;
  selectKey = function(k, user, scrollBase){
    if (!$('#mg2')) return sk(k, user, scrollBase);
    const v = $(`#baseText .v[data-k="${CSS.escape(k)}"]`); if (v) mgSelect(+v.dataset.i, { user, scroll: scrollBase });
  };
}

/* ---------- the book's buttons: the views, one menu of how the text looks, and ⋯ ---------- */
const MG_VIEWS = { plain: ['vText', 'טקסט בלבד'], mg: ['vMg', 'הטקסט ועליו המפרשים וההערות'], dbl: ['vDbl', 'מפרש אחד לצד הטקסט'], one: ['vOne', 'מפרש אחד בין הפסוקים'] };
{
  const rb = renderBar;
  renderBar = function(f, b, hasMG){
    rb(f, b, hasMG);
    const tools = $('#nvTools'); if (!tools) return;
    const kids = childMetas(f).length;
    // the views: text alone, the text with the other texts; one commentary beside it / between the verses only when there are commentaries
    const m5 = $('.modes5', tools);
    if (m5) {
      const views = hasMG ? (kids ? ['plain', 'mg', 'dbl', 'one'] : ['plain', 'mg']) : [];
      if (views.length < 2) m5.remove();
      else {
        m5.innerHTML = views.map(m => `<button data-m5="${m}" class="${ST.mode === m ? 'on' : ''}" title="${MG_VIEWS[m][1]}">${ICON(MG_VIEWS[m][0])}</button>`).join('');
        $$('[data-m5]', m5).forEach(x => x.onclick = () => { ST.mode = x.dataset.m5; S.mode[corpusOf(f)] = ST.mode; save(); go(place({ m: ST.mode })); });
      }
    }
    // niqqud, cantillation and notes: one small menu instead of three buttons
    const tg = ['bNik5', 'bTea5', 'bFn5'].map(id => $('#' + id, tools)).filter(Boolean);
    if (tg.length) {
      const bt = document.createElement('button'); bt.className = 'bt'; bt.id = 'bLook5'; bt.dataset.popkeep = ''; bt.title = 'ניקוד, טעמים והערות';
      bt.innerHTML = 'נִקּוּד <span class="car">▾</span>';
      tg[0].before(bt); tg.forEach(x => x.remove());
      const have = { nik: tg.some(x => x.id === 'bNik5'), tea: tg.some(x => x.id === 'bTea5'), fn: tg.some(x => x.id === 'bFn5') };
      bt.onclick = e => {
        e.stopPropagation();
        const row = (k, on, t) => `<label class="mglk"><input type="checkbox" data-lk="${k}" ${on ? 'checked' : ''}> ${t}</label>`;
        const p = popAt(bt, `<div class="mglook">${have.nik ? row('nikud', S.nikud, 'ניקוד') : ''}${have.tea ? row('teamim', S.teamim, 'טעמי המקרא') : ''}${have.fn ? row('fn', !S.fnHide, 'הערות') : ''}</div>`, 'mglookpop');
        $$('[data-lk]', p).forEach(c => c.onchange = () => {
          const k = c.dataset.lk;
          if (k === 'fn') { S.fnHide = !c.checked; save(); applySettings(); return; }
          S[k] = c.checked; save(); rerender();
        });
      };
    }
    // ⋯: the commentaries are chosen in the view itself now
    const more = $('#barMore');
    if (more) { ['bComms', 'bAll'].forEach(id => { const x = $('#' + id, more); if (x) x.remove(); }); $$('[data-mode="mgv"]', more).forEach(x => x.remove()); }
  };
}
