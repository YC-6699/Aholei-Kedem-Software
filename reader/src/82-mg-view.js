/* =====================================================================
   תצוגת טקסטים מרובים: הספר, ולצדו (או מתחתיו) מה שנכתב על המקום שבו הקורא עומד –
   המפרשים שנבחרו, וההערות של הספר עצמו. כמו מקראות גדולות, בלי תיבות ובלי כפתורים:
   - שני חלקים, והקו שביניהם נגרר (S.mgSplit); מתחת או לצד הטקסט (S.mgPos).
   - "המקום הנוכחי" הוא הפסוק / הקטע שנלחץ, וכשגוללים את הספר – הקטע שבראש המסך (S.sync).
   - בחלק השני: מה שכל מפרש כתב על המקום הזה בלבד, בטורים כמו בדף (S.mgcols),
     וההערות של הקטע (הסימן בטקסט, וההערה עצמה כאן).
   - בחירת המפרשים: כפתור אחד בראש החלק השני – רשימה לפי תקופות, עם חיפוש, וליד כל מפרש
     כמה פעמים הוא מפרש את הפרק (מקישורי השורות, בלי לפתוח את הספרים).
   ===================================================================== */
Object.assign(ICONS, {
  open: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  vText: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 7.5h7M8.5 11h7M8.5 14.5h7"/>',
  vMg: '<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M6 7h12M6 10h12"/><path d="M3 13.5h18"/><path d="M12 13.5V21"/>',
  vDbl: '<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M12 3v18"/><path d="M14.5 7.5h4M14.5 11h4M5.5 7.5h4M5.5 11h4"/>',
  vOne: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8 7h8"/><path d="M9.5 10.5h5M9.5 13h5" opacity=".6"/><path d="M8 16.5h8"/>',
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

/* ---------- drawing ---------- */
function mgFit(){
  const el = $('#mg2'); if (!el) return;
  const top = el.getBoundingClientRect().top - $('#main').getBoundingClientRect().top + $('#main').scrollTop;
  el.style.height = Math.max(340, $('#main').clientHeight - top - 10) + 'px';
}
window.addEventListener('resize', () => { if (!$('#mg2')) return; mgFit(); clearTimeout(MG.rsz); MG.rsz = setTimeout(mgComms, 150); });

async function mgRender(f, b, token){
  const content = $('#content'); const u = b.units[ST.unit];
  const kids = selectedKids(f);
  const notes = bookHasNotes(b);
  Object.assign(MG, { f, b, u, kids, maps: new Map(), cur: -1, token, notes, cnt: null });
  const total = commList(f).length;
  content.innerHTML = `<div class="mg2 ${S.mgPos === 'side' ? 'side' : 'below'}" id="mg2" style="--split:${Math.min(80, Math.max(15, +S.mgSplit || 44))}">
    <section class="mg2t"><div class="mg2tb base ${S.flow ? 'flow' : ''}" id="baseText"><div class="unit-h">${esc(f.title)} ${esc(u.title || '')}</div>${renderBaseUnit(b, u)}</div></section>
    <div class="mg2gut" id="mg2gut" title="גרירה משנה את הגודל"><i></i></div>
    <section class="mg2c"><div class="mg2ch"><span class="mg2cur" id="mg2cur"></span><span class="grow"></span>${total ? `<button class="mg2pick" id="mg2pick" data-popkeep title="בחירת המפרשים">${ICON('list')}<span>מפרשים</span><b>${kids.length}</b></button>` : ''}</div>
      <div class="mg2cb" id="mg2cb"></div></section></div>`;
  $('#main').scrollTop = 0;
  mgFit();
  const base = $('#baseText');
  base.addEventListener('click', ev => {
    if (ev.target.closest('a.ref,.vtools,.noteic')) return;
    const v = ev.target.closest('.v'); if (!v) return;
    if (getSelection().toString()) return;
    mgSelect(+v.dataset.i, { user: true });
  }, true);
  base.addEventListener('scroll', mgOnScroll, { passive: true });
  mgGutter();
  if ($('#mg2pick')) $('#mg2pick').onclick = e => { e.stopPropagation(); mgPicker(e.currentTarget); };
  // where to start: the place asked for, a search hit, or the top of the chapter
  let start = -1;
  if (ST.sel) { const v = $(`#baseText .v[data-k="${CSS.escape(ST.sel)}"]`); if (v) start = +v.dataset.i; }
  if (start < 0 && ST.line != null) { const v = $('#baseText .v.hit'); if (v) start = +v.dataset.i; }
  if (start < 0) { const v = $('#baseText .v'); if (v) start = +v.dataset.i; }
  mgSelect(start, { scroll: start >= 0 && (ST.sel || ST.line != null) });
  if (ST.hl) scrollToHit();
  // the commentaries of this chapter, each drawn as soon as it is ready
  let done = 0;
  await pool(kids, 4, async k => {
    try {
      const c = await loadBook(k.id);
      const m = (await mapOntoReady(c, b)).get(u.val) || [];
      if (token !== ST.loadingToken) return;
      MG.maps.set(k.id, { c, m }); mgCommsSoon();
    } catch(e) { MG.maps.set(k.id, { c: null, m: [] }); }
    setProg(5 + 95 * (++done) / kids.length);
  });
  setProg(0);
}

// a note's mark in the book shows the note beside it (before the page's own small window of the note)
window.addEventListener('click', ev => {
  const fm = ev.target.closest && ev.target.closest('#mg2 .mg2t sup.footnote-marker'); if (!fm || !MG.notes) return;
  const v = fm.closest('.v'); if (!v) return;
  ev.stopPropagation(); ev.preventDefault();
  mgSelect(+v.dataset.i, { user: true }); mgFlashNote(fm.textContent.trim());
}, true);

/* the place the reader is at */
function mgSelect(i, o = {}){
  const b = MG.b; if (!b || !$('#mg2')) return;
  MG.cur = i;
  $$('#baseText .v.cur').forEach(x => x.classList.remove('cur'));
  const v = i >= 0 ? $(`#baseText .v[data-i="${i}"]`) : null;
  if (v) v.classList.add('cur');
  const e = b.E[i]; const key = e ? lineKey(b, e) : null;
  if (o.user || o.follow) {
    ST.sel = key;
    if (key) history.replaceState(null, '', '#' + Object.entries(place({ k: key })).filter(([a, x]) => x != null && x !== '').map(([a, x]) => a + '=' + encodeURIComponent(x)).join('&'));
  }
  if (o.user) MG.follow = false, setTimeout(() => MG.follow = true, 500);
  if (v && o.scroll) { const t = $('#baseText'); MG.lock = performance.now(); t.scrollTop = v.offsetTop - t.offsetTop - t.clientHeight * 0.25; }
  mgComms(); $('#mg2cb') && ($('#mg2cb').scrollTop = 0);
}
// when the book is scrolled, the other texts follow the passage at the top
function mgOnScroll(){
  if (S.sync === false || MG.ticking) return;
  MG.ticking = true;
  requestAnimationFrame(() => {
    MG.ticking = false;
    if (!MG.follow || (MG.lock && performance.now() - MG.lock < 300)) return;
    const t = $('#baseText'); if (!t) return;
    const r = t.getBoundingClientRect();
    const cur = $(`#baseText .v[data-i="${MG.cur}"]`);
    if (cur) { const c = cur.getBoundingClientRect(); if (c.bottom > r.top + 8 && c.top < r.bottom - 30) return; }
    for (const v of $$('#baseText .v')) { const c = v.getBoundingClientRect(); if (c.bottom > r.top + 12) { if (+v.dataset.i !== MG.cur) mgSelect(+v.dataset.i, { follow: true }); return; } }
  });
}
function mgGutter(){
  const g = $('#mg2gut'), box = $('#mg2'); if (!g) return;
  g.onpointerdown = e => {
    e.preventDefault(); g.setPointerCapture(e.pointerId); box.classList.add('drag');
    const r = box.getBoundingClientRect(); const side = box.classList.contains('side');
    const mv = ev => { const p = side ? (r.right - ev.clientX) / r.width : (ev.clientY - r.top) / r.height; S.mgSplit = Math.round(Math.min(80, Math.max(15, p * 100))); box.style.setProperty('--split', S.mgSplit); };
    const up = () => { g.onpointermove = null; g.onpointerup = null; box.classList.remove('drag'); save(); };
    g.onpointermove = mv; g.onpointerup = up;
  };
  g.ondblclick = () => { S.mgSplit = 44; box.style.setProperty('--split', 44); save(); };
}

/* what is written on the current place */
function mgCommsSoon(){ if (MG.soon) return; MG.soon = requestAnimationFrame(() => { MG.soon = 0; mgComms(); }); }
function mgComms(){
  const box = $('#mg2cb'); if (!box || !MG.b) return;
  const { f, b, kids } = MG; const e = b.E[MG.cur];
  const key = e ? lineKey(b, e) : null;
  const isDaf = b.kind0 === 'daf';
  $('#mg2cur').textContent = e ? (key ? (isDaf ? 'קטע ' : (b.depth >= 2 ? '' : '')) + mgPlaceName(b, e) : '') : '';
  const parts = [], none = [], wait = [];
  const fn = MG.notes && e ? notesOf(e.html) : [];
  if (fn.length) parts.push(`<article class="mgc mgnotes"><h4><span class="mgcn">הערות</span></h4><div class="mgcb">${fn.map(n => `<div class="mgn" data-mk="${esc(n.mk)}"><b>${esc(n.mk)}</b> ${render(n.html)}</div>`).join('')}</div></article>`);
  if (key) {
    const cov = covers5(key);
    for (const k of kids) {
      const r = MG.maps.get(k.id);
      if (!r) { wait.push(k); continue; }
      const mine = r.m.filter(cov);
      if (!mine.length) { none.push(k); continue; }
      const multi = mine.length > 1;
      parts.push(`<article class="mgc" data-cid="${k.id}"><h4><button class="mgcn" data-open="${k.id}" data-k="${esc(mine[0].key)}" title="פתיחת ${esc(k.title || k.label)} במקום הזה">${esc(k.label)}</button><span class="mgct"><button data-rm="${k.id}" title="הסרת ${esc(k.label)} מהמפרשים המוצגים">${ICON('close')}</button></span></h4><div class="mgcb">${mine.map(bl => `<div class="cb" data-k="${esc(bl.key)}">${multi && bl.label ? `<span class="mgbl">${esc(bl.label)}</span>` : ''}${mgBlockHtml(r.c, bl)}</div>`).join('')}</div></article>`);
    }
  } else wait.length = 0;
  let foot = '';
  if (wait.length) foot += `<div class="mg2more loading">טוען ${wait.length === 1 ? 'מפרש' : wait.length + ' מפרשים'}…</div>`;
  if (none.length && parts.length) foot += `<div class="mg2more">אין כאן פירוש של: ${none.map(k => esc(k.label)).join(' · ')}</div>`;
  const nr = e && key && typeof refsFor === 'function' ? refsFor(f, b, e).length : 0;
  if (nr) foot += `<div class="mg2more"><button class="mg2lnk" id="mg2src">מצוטט ב־${nr} מקומות</button></div>`;
  let html = parts.join('');
  if (!html && !wait.length) {
    html = !kids.length && !fn.length
      ? (commList(f).length ? `<div class="mg2empty">לא נבחרו מפרשים<button class="mg2lnk" id="mg2pick2" data-popkeep>בחירת מפרשים</button></div>` : `<div class="mg2empty">${MG.notes ? 'אין הערות לקטע הזה' : 'אין כאן טקסטים נוספים'}</div>`)
      : `<div class="mg2empty">${key || fn.length ? 'אין פירוש ל' + (isDaf ? 'קטע' : b.depth >= 2 || b.kind0 ? 'מקום' : 'קטע') + ' הזה' : (MG.notes ? 'אין הערות לקטע הזה' : 'בחרו פסוק או קטע בטקסט')}</div>`;
    if (none.length && kids.length) html += `<div class="mg2more">מוצגים: ${kids.map(k => esc(k.label)).join(' · ')}</div>`;
  }
  box.innerHTML = mgColumns(box, parts, html) + foot;
  $$('[data-open]', box).forEach(x => x.onclick = () => openChildAt(+x.dataset.open, b));
  $$('[data-rm]', box).forEach(x => x.onclick = () => mgToggle(LIB.files[+x.dataset.rm], false));
  if ($('#mg2src')) $('#mg2src').onclick = () => openSources(f, b, e);
  if ($('#mg2pick2')) $('#mg2pick2').onclick = ev => { ev.stopPropagation(); mgPicker($('#mg2pick') || ev.currentTarget); };
}
// a commentary's own heading of the place ("פסוק ד") is the place already named above
function mgBlockHtml(c, bl){ const idx = bl.idx.filter(i => !c.E[i].h); return blockHtml(c, idx.length ? Object.assign({}, bl, { idx }) : bl); }
// like the printed page: each commentary whole, in the column that is shortest so far (by the length of its text)
function mgColumns(box, parts, html){
  if (!parts.length) return html;
  const n = Math.max(1, Math.min(+S.mgcols || 3, 4, parts.length, Math.floor((box.clientWidth - 36) / 270) || 1));
  if (n === 1) return `<div class="mgcols" style="--n:1"><div class="mgcol">${parts.join('')}</div></div>`;
  const cols = Array.from({ length: n }, () => ({ len: 0, h: [] }));
  for (const p of parts) { const c = cols.reduce((a, x) => x.len < a.len ? x : a); c.h.push(p); c.len += stripTags(p).length + 200; }
  return `<div class="mgcols" style="--n:${n}">${cols.map(c => `<div class="mgcol">${c.h.join('')}</div>`).join('')}</div>`;
}
function mgPlaceName(b, e){
  if (b.kind0 === 'daf') return heb(e.ord);
  if (b.depth >= 1 && lineKey(b, e)) return (b.depth === 1 && TANAKH_N && MG.f && (TANAKH_N.has(norm(MG.f.name)) || TANAKH_N.has(norm(MG.f.title))) ? 'פסוק ' : '') + heb(e.ord);
  return '';
}
function mgFlashNote(mk){
  const n = $(`#mg2cb .mgn[data-mk="${CSS.escape(mk)}"]`); if (!n) return;
  const box = $('#mg2cb'); box.scrollTop = n.offsetTop - box.offsetTop - 8;
  n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash');
}

/* ---------- choosing the commentaries ---------- */
function mgToggle(k, on){
  const f = MG.f || LIB.files[ST.bookId]; const corp = corpusOf(f); const nl = norm(k.label);
  const cur = S.sel[corp] || selectedKids(f).map(x => norm(x.label));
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
  MG.kids = selectedKids(f);
  const pk = $('#mg2pick b'); if (pk) pk.textContent = MG.kids.length;
  mgComms();
  await pool(MG.kids.filter(k => !MG.maps.has(k.id)), 4, async k => {
    try { const c = await loadBook(k.id); const m = (await mapOntoReady(c, b)).get(u.val) || []; if (token !== ST.loadingToken) return; MG.maps.set(k.id, { c, m }); }
    catch(e) { MG.maps.set(k.id, { c: null, m: [] }); }
    mgCommsSoon();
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
  const list = commList(f);
  const sel = () => new Set(selectedKids(f).map(k => k.id));
  const cnt = mgCounts(f, b, u);
  const groups = MG_ERAS.concat(['עוד']).map(g => [g, list.filter(k => mgEra(k) === g)]).filter(([g, l]) => l.length);
  const row = k => { const c = cnt ? (cnt.get(k.id) || 0) : null; return `<label class="mgpr ${c === 0 ? 'zero' : ''}" data-n="${esc(norm(k.label + ' ' + (k.title || '')))}"><input type="checkbox" value="${k.id}"><span class="n">${esc(k.label)}</span>${c != null ? `<span class="c" title="${c ? 'מפרש ' + c + ' פסוקים או קטעים בפרק הזה' : 'אין לו פירוש על הפרק הזה'}">${c || ''}</span>` : ''}</label>`; };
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
    else if (q === 'here') S.sel[corp] = list.filter(k => cnt && cnt.get(k.id)).map(k => norm(k.label));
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
