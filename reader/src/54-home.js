/* =====================================================================
   לשונית חדשה = דף הבית: היום (תאריך, מועדים, פרשה), תיבת חיפוש בכל הספרייה, הספרים האחרונים,
   הלימוד היומי (מלוח השנה של המנוע) וכפתור "דפדוף בספרייה" שפותח את הספרייה המורחבת.
   הספרייה המורחבת (#libx=1, גם בלחיצה כפולה על "ספרייה"): העיון לפי סדר הדורות
   (מה שהיה בראש דף הבית), וכל הספרייה בריבועים, תיקייה אחר תיקייה.
   ===================================================================== */
// e.g. יום ראשון, ג׳ בטבת תשפ״ז (the browser writes the numbers in digits; they are written in letters here)
function hebDateText(date){
  try {
    const parts = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(date);
    const get = t => (parts.find(x => x.type === t) || {}).value || '';
    const day = +new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric' }).format(date);
    const year = +new Intl.DateTimeFormat('en-u-ca-hebrew', { year: 'numeric' }).format(date).replace(/\D/g, '');
    const wd = new Intl.DateTimeFormat('he', { weekday: 'long' }).format(date);
    return `${wd}, ${heb(day)} ${get('month').replace(/^ב?/, 'ב')} ${heb(year % 1000)}`;
  } catch(e) { return ''; }
}
/* ---------- the home page ----------
   quiet and centred: the logo, the day (from the engine's calendar: the Hebrew and the civil date, the day's
   festivals and the week's portion), one large box that searches the whole library (the side panel's search),
   the books learnt last as small cards, the daily learning chosen in the calendar tool's settings
   (הגדרות ← כלים ← לוח שנה) in one row, and the way to the large library */
async function homeDay(){
  try { if (typeof calDays === 'function' && DESK) { const [d] = await calDays(calToday(), 1); return d || null; } } catch(e) {}
  return null;
}
function homeSearch(text){
  text = (text || '').trim(); if (!text) return;
  const q0 = SRCH.q || S.lastSearch || {};
  SRCH.q = Object.assign({ dist: 5, order: false, notes: false, cats: null }, q0, { mode: 'basic', terms: [{ text, pre: true, plene: true, suf: true }] });
  srchRun();
}
{
  const rh0 = renderHome;
  renderHome = function(msg){
    if (parseHash().libx) { renderLibX(); return; }
    markTree(); setTimeout(syncTab, 0);
    if (!LIB.ready) { rh0(msg); return; }
    const now = new Date();
    // the last books, each once
    const seen = new Set(), recent = [];
    for (const h of S.history || []) { if (!h.params || !LIB.byPath.get(h.params.p) || seen.has(h.params.p)) continue; seen.add(h.params.p); recent.push(h); if (recent.length >= 8) break; }
    $('#view').innerHTML = `<div class="hm2">
      <div class="hm2head">
        <img class="hm2logo" src="brand/eshkolot.webp" alt="@@APP_NAME@@">
        <div class="hm2day" id="hmDay"><b>${esc(hebDateText(now))}</b></div>
      </div>
      ${msg ? `<div class="notice">${esc(msg)}</div>` : ''}
      <form class="hm2q" id="hmQ" autocomplete="off">${ICON('search')}<input id="hmQi" placeholder="חיפוש בכל הספרייה" aria-label="חיפוש בכל הספרייה"><button type="submit" class="hm2go">חיפוש</button></form>
      <section class="hm2sec"><h3>המשך לימוד</h3>${recent.length ? `<div class="hm2rec">${recent.map((h, i) => `<button class="hm2book" data-h="${i}"><b>${esc(h.title)}</b><small>${esc(h.label || '')}</small><i>${esc(whenText(h.t))}</i></button>`).join('')}</div>` : `<div class="hm2none">הספרים שתפתחו יופיעו כאן</div>`}</section>
      <section class="hm2sec" id="hmLearnSec"><h3>לימוד יומי</h3><div class="hm2learn" id="hmDaily"></div></section>
      <div class="hm2foot"><button id="hmBrowse">${ICON('library')}<span>דפדוף בספרייה</span></button>${typeof calOpen === 'function' ? `<button id="hmCal">${ICON('calendar')}<span>לוח שנה</span></button>` : ''}</div>
    </div>`;
    $$('.hm2 [data-h]').forEach(x => x.onclick = ev => { const h = recent[+x.dataset.h]; (ev.ctrlKey || ev.metaKey) ? openInNewTab(h.params) : go(h.params); });
    $('#hmQ').onsubmit = ev => { ev.preventDefault(); homeSearch($('#hmQi').value); };
    $('#hmBrowse').onclick = () => go({ libx: 1 });
    if ($('#hmCal')) $('#hmCal').onclick = () => calOpen();
    homeDay().then(d => {
      const day = $('#hmDay'); if (!day) return;
      if (d) {
        const g = d.g ? `${d.g[2]} ב${CAL_GM[d.g[1] - 1]} ${d.g[0]}` : '';
        const marks = (d.items || []).map(x => x.t).concat(d.parasha ? ['פרשת ' + d.parasha] : d.week ? ['פרשת ' + d.week] : []);
        day.innerHTML = `<b>${esc(d.full || hebDateText(now))}</b>${g ? `<span>${esc(g)}</span>` : ''}${marks.length ? `<em>${marks.map(esc).join(' · ')}</em>` : ''}`;
      }
      const box = $('#hmDaily'); if (!box) return;
      const list = (d && d.learn) || [];
      if (!list.length) { $('#hmLearnSec').hidden = true; return; }
      box.innerHTML = list.map((l, i) => `<button class="hm2l" data-d="${i}" title="${esc(l.name + ": " + l.t)}"><small>${esc(l.name)}</small><b>${esc(l.t)}</b></button>`).join('');
      $$('[data-d]', box).forEach(x => x.onclick = ev => calOpenLearn(list[+x.dataset.d].open, ev, !(ev.ctrlKey || ev.metaKey)));
      hm2Fit();
    });
    hm2Fit();
    // the window's size changes: fit again
    if (!hm2Fit.ro) hm2Fit.ro = new ResizeObserver(() => hm2Fit());
    hm2Fit.ro.disconnect(); hm2Fit.ro.observe($('#main'));
  };
}
// the home page never scrolls: the cards of the last books that do not fit are left out, a row at a time (one
// row stays), then the logo, the civil date and the marks of the day
function hm2Fit(){
  const page = $('#view > .hm2'); if (!page) return;
  const hide = (els, on) => els.forEach(e => e.hidden = on);
  const books = $$('.hm2book', page), parts = $$('.hm2logo, .hm2day span, .hm2day em', page);
  hide(books, false); hide(parts, false);
  const over = () => page.scrollHeight > page.clientHeight + 1;
  if (!over()) return;
  const cols = Math.max(1, getComputedStyle($('.hm2rec', page) || page).gridTemplateColumns.split(' ').length);
  for (let n = books.length - cols; n >= cols && over(); n -= cols) hide(books.slice(n), true);
  for (const x of parts) { if (!over()) break; x.hidden = true; }
}

/* ---------- the large library ----------
   shelves (the owner's choice of direction, Dec 2026): every folder of the place at hand is a shelf — its name and
   number of books, and under it its own folders and books as small cards — so two levels are seen at once and the
   whole library is scrolled through; a click on a shelf's name or on a folder goes in, in the same form. A filter by
   a book's name or author, and the steps back up above. The library's own order and the user's (libKids). */
const LX = { key: '', more: new Set() };
const LX_SHELF = 12;   // books shown on a shelf before "עוד"
function renderLibX(){
  markTree(); setTimeout(syncTab, 0);
  const p = parseHash();
  if ((p.lk || '') !== LX.key) LX.more.clear();
  LX.key = p.lk || '';
  const cnt = new Map(), count = key => { if (!cnt.has(key)) { const k = libKids(key); cnt.set(key, k.files.length + k.dirs.reduce((a, d) => a + count(d.key), 0)); } return cnt.get(key); };
  const total = LIB.files.filter(f => f.supported).length;
  $('#view').innerHTML = `<div class="lx2">
    <div class="lx2head"><h2>הספרייה</h2><small>${total.toLocaleString()} ספרים</small>
      <label class="lx2q">${ICON('search')}<input id="lxq" placeholder="סינון לפי שם ספר או מחבר" autocomplete="off"></label></div>
    <div id="lxBody"></div></div>`;
  const dirCard = d => `<button class="lx2dir" data-k="${esc(d.key)}">${ICON('folder')}<span><b>${esc(d.label)}</b><small>${count(d.key).toLocaleString()} ספרים</small></span></button>`;
  const books = (files, key) => {
    const all = LX.more.has(key) || files.length <= LX_SHELF + 2, show = all ? files : files.slice(0, LX_SHELF);
    return show.map(lxBook).join('') + (all ? '' : `<button class="lx2more" data-more="${esc(key)}">עוד ${(files.length - show.length).toLocaleString()} ספרים</button>`);
  };
  const shelf = d => {
    const k = libKids(d.key);
    return `<section class="lx2shelf"><h3><button data-k="${esc(d.key)}">${esc(d.label)}</button><small>${count(d.key).toLocaleString()} ספרים</small><button class="lx2all" data-k="${esc(d.key)}">פתיחה${ICON('next')}</button></h3>
      <div class="lx2row">${k.dirs.map(dirCard).join('')}${books(k.files, d.key)}</div></section>`;
  };
  const draw = () => {
    const q = norm($('#lxq').value || '');
    const body = $('#lxBody');
    if (q) {
      const qt = q.split(' ');
      const hits = LIB.files.filter(f => f.supported && qt.every(t => norm(f.title + ' ' + f.name + ' ' + authorOf(f)).includes(t)));
      body.innerHTML = `<div class="lx2found">${hits.length ? `${hits.length > 400 ? 'נמצאו יותר מ־400 ספרים, מוצגים הראשונים' : `נמצאו ${hits.length.toLocaleString()} ספרים`}` : ''}</div><div class="lx2row">${hits.slice(0, 400).map(lxBook).join('') || '<div class="lxnone">לא נמצא ספר בשם הזה</div>'}</div>`;
    } else {
      const trail = []; const k = LX.key;
      if (k) { // the steps down to here, from the keys
        const parts = k.startsWith('cat:') ? (() => { const [c, sb] = k.slice(4).split('/'); return sb !== undefined ? ['cat:' + c, k] : [k]; })() : k.split('/').map((d, i, a) => a.slice(0, i + 1).join('/')).filter(x => x !== (typeof PACKS !== 'undefined' && PACKS.root));
        for (const x of parts) trail.push({ key: x, label: x.startsWith('cat:') ? (x.slice(4).split('/')[1] ?? x.slice(4)) || 'שונות' : x.split('/').pop() });
      }
      const kids = libKids(LX.key);
      body.innerHTML = (trail.length ? `<div class="lxtrail"><button data-k="">${ICON('library')}הספרייה</button>${trail.map(t => `<span class="crsep">${ICON('sep')}</span><button data-k="${esc(t.key)}">${esc(t.label)}</button>`).join('')}</div>` : '')
        + kids.dirs.map(shelf).join('')
        + (kids.files.length ? `<section class="lx2shelf"><h3><span>${kids.dirs.length ? 'ספרים' : esc(trail.length ? trail[trail.length - 1].label : 'ספרים')}</span><small>${kids.files.length.toLocaleString()} ספרים</small></h3><div class="lx2row">${books(kids.files, LX.key + '\u0001')}</div></section>` : '')
        + (!kids.dirs.length && !kids.files.length ? '<div class="lxnone">אין כאן ספרים</div>' : '');
    }
    $$('#lxBody [data-k]').forEach(a => a.onclick = () => go(a.dataset.k ? { libx: 1, lk: a.dataset.k } : { libx: 1 }));
    $$('#lxBody [data-p]').forEach(a => a.onclick = ev => openBook({ p: a.dataset.p }, ev));
    $$('#lxBody [data-more]').forEach(a => a.onclick = () => { LX.more.add(a.dataset.more); const y = $('#view').scrollTop; draw(); $('#view').scrollTop = y; });
  };
  $('#lxq').oninput = () => { clearTimeout(draw._t); draw._t = setTimeout(draw, 150); };
  draw();
}
function lxCount(key){ const k = libKids(key); return k.files.length + k.dirs.reduce((a, d) => a + lxCount(d.key), 0); }
function lxBook(f){
  const a = authorOf(f);
  return `<button class="lx2book" data-p="${esc(f.path)}" title="${esc(f.title + (a ? ' – ' + a : ''))}"><b>${esc(f.title)}</b>${a ? `<small>${esc(a)}</small>` : ''}</button>`;
}
{
  const st2 = syncTab;
  syncTab = function(){
    st2();
    const p = parseHash(), t = S.tabs && S.tabs[S.tabIdx];
    if (!t || p.p || p.search || p.guide) return;
    const want = p.fpv ? p.fpv.split(/[\\/]/).pop() : p.libx ? 'הספרייה' : p.sec ? 'הספרייה' : p.dups ? 'ספרים כפולים' : 'דף הבית';
    if (t.title !== want) { t.title = want; save(); drawTabs(); }
  };
}
