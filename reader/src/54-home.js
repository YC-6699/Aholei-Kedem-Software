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
// the home page never scrolls: what does not fit is left out — the logo, the civil date, the marks of the day,
// then the cards of the last books, a row at a time (one row stays)
function hm2Fit(){
  const page = $('#view > .hm2'); if (!page) return;
  const hide = (els, on) => els.forEach(e => e.hidden = on);
  const books = $$('.hm2book', page), parts = $$('.hm2logo, .hm2day span, .hm2day em', page);
  hide(books, false); hide(parts, false);
  const over = () => page.scrollHeight > page.clientHeight + 1;
  if (!over()) return;
  for (const x of parts) { if (!over()) break; x.hidden = true; }
  const cols = Math.max(1, getComputedStyle($('.hm2rec', page) || page).gridTemplateColumns.split(' ').length);
  for (let n = books.length - cols; n >= cols && over(); n -= cols) hide(books.slice(n), true);
}
document.fonts && document.fonts.ready.then(() => hm2Fit());

/* ---------- the large library ----------
   level after level (the owner's design, Dec 2026): a level's folders and books are squares that fill ONE screen
   together, whatever its size (smaller squares and letters on a small one; only a very full level scrolls); no
   numbers of books anywhere. A click on a square goes into it — the page zooms into that square and the next level
   grows out of it — and going up runs the other way, the level shrinking back into its square. The motion is the
   browser's own animation engine (Element.animate, on the compositor), never a loop of ours; it is left out where
   the system asks for less motion. The data are the library's own tree (libKids), in its own and the user's order. */
const LX = { key: '', shown: null, ro: null };
const LX_GAP = 12, LX_MIN_W = 150, LX_MIN_H = 58, LX_MAX_W = 340, LX_MAX_H = 170, LX_MS = 480;
// the keys from the top down to `key` (its own included): the steps of the path, and what "inside" means
function lxSteps(key){
  if (!key) return [];
  if (key.startsWith('cat:')) { const [c, sb] = key.slice(4).split('/'); return sb !== undefined ? ['cat:' + c, key] : [key]; }
  return key.split('/').map((d, i, a) => a.slice(0, i + 1).join('/')).filter(x => x !== (typeof PACKS !== 'undefined' && PACKS.root));
}
const lxLabel = x => x.startsWith('cat:') ? (x.slice(4).split('/')[1] ?? x.slice(4)) || 'שונות' : x.split('/').pop();
// the squares' size: as many columns as make the largest squares that still fit the screen together
function lxFit(n, W, H){
  let best = null;
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c);
    const w = Math.min(LX_MAX_W, (W - (c - 1) * LX_GAP) / c), h = Math.min(LX_MAX_H, (H - (r - 1) * LX_GAP) / r, w * 0.62);
    if (w < LX_MIN_W || h < LX_MIN_H) continue;
    const score = Math.min(w, h * 2.2);
    if (!best || score >= best.score - 0.5) best = { c, w, h, score };   // a tie: more columns, a wider page
  }
  if (best) return { c: best.c, w: Math.floor(best.w), h: Math.floor(best.h), scroll: false };
  const c = Math.max(1, Math.floor((W + LX_GAP) / (LX_MIN_W + 20 + LX_GAP)));
  return { c, w: Math.floor((W - (c - 1) * LX_GAP) / c), h: LX_MIN_H + 8, scroll: true };
}
function lxTile(x){
  return x.f
    ? `<button class="lx3t book" data-p="${esc(x.f.path)}" title="${esc(x.f.title + (x.a ? ' – ' + x.a : ''))}">${ICON('book')}<b>${esc(x.s || x.f.title)}</b>${x.a ? `<small>${esc(x.a)}</small>` : ''}</button>`
    : `<button class="lx3t dir" data-k="${esc(x.key)}">${ICON('folder')}<b>${esc(x.label)}</b></button>`;
}
function lxItems(key, q){
  if (q) {
    const qt = q.split(' ');
    return LIB.files.filter(f => f.supported && (typeof libShown !== 'function' || libShown(f)) && qt.every(t => norm(f.title + ' ' + f.name + ' ' + authorOf(f)).includes(t))).slice(0, 300).map(f => ({ f, a: authorOf(f) }));
  }
  const k = libKids(key), short = shortNames(k.files);   // the level's name stays above it: "תרגום אונקלוס על בראשית" → "בראשית"
  return k.dirs.map(d => ({ key: d.key, label: d.label })).concat(k.files.map(f => ({ f, a: authorOf(f), s: short.get(f) })));
}
// one level as an element of its own (two of them live side by side while the motion runs)
function lxLevel(items){
  const el = document.createElement('div');
  el.className = 'lx3lvl';
  el.innerHTML = items.length ? items.map(lxTile).join('') : '<div class="lxnone">אין כאן ספרים</div>';
  return el;
}
function lxLayout(lvl){
  const box = $('#lxStage'); if (!box || !lvl) return;
  const n = lvl.querySelectorAll('.lx3t').length || 1;
  const fit = lxFit(n, box.clientWidth, box.clientHeight);
  lvl.style.setProperty('--c', fit.c); lvl.style.setProperty('--w', fit.w + 'px'); lvl.style.setProperty('--h', fit.h + 'px');
  lvl.classList.toggle('scroll', fit.scroll);
}
function renderLibX(){
  markTree(); setTimeout(syncTab, 0);
  const prev = LX.shown, key = parseHash().lk || '';
  LX.key = key;
  let page = $('#view .lx3');
  if (!page) {
    $('#view').innerHTML = `<div class="lx3"><div class="lx3head"><nav class="lxtrail" id="lxTrail"></nav>
      <label class="lx2q">${ICON('search')}<input id="lxq" placeholder="סינון לפי שם ספר או מחבר" autocomplete="off"></label></div>
      <div class="lx3stage" id="lxStage"></div></div>`;
    page = $('#view .lx3');
    $('#lxq').oninput = () => { clearTimeout(lxShow._t); lxShow._t = setTimeout(() => lxShow(null), 150); };
    // a click on a square: into a folder, or open the book; the steps of the path go up
    page.addEventListener('click', ev => {
      const t = ev.target.closest('[data-k],[data-p]'); if (!t || !page.contains(t)) return;
      if (t.dataset.p) { openBook({ p: t.dataset.p }, ev); return; }
      if ($('#lxq').value) { $('#lxq').value = ''; }
      go(t.dataset.k ? { libx: 1, lk: t.dataset.k } : { libx: 1 });
    });
    if (LX.ro) LX.ro.disconnect();
    LX.ro = new ResizeObserver(() => lxLayout($('#lxStage > .lx3lvl:last-child')));
    LX.ro.observe($('#lxStage'));
  }
  const steps = lxSteps(key);
  $('#lxTrail').innerHTML = `<button data-k="">${ICON('library')}הספרייה</button>` + steps.map(x => `<span class="crsep">${ICON('sep')}</span><button data-k="${esc(x)}">${esc(lxLabel(x))}</button>`).join('');
  lxShow(prev === null || $('#lxq').value ? null : prev);
  LX.shown = key;
}
// draws the level of LX.key; `from` = the key shown before it, for the motion between them
function lxShow(from){
  const stage = $('#lxStage'); if (!stage) return;
  const q = norm($('#lxq').value || '');
  const old = stage.querySelector('.lx3lvl:last-child');
  const lvl = lxLevel(lxItems(LX.key, q));
  stage.querySelectorAll('.lx3lvl').forEach(x => { if (x !== old) x.remove(); });
  stage.appendChild(lvl); lxLayout(lvl);
  const quiet = !old || from == null || from === LX.key || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (quiet) { if (old) old.remove(); return; }
  const into = lxSteps(LX.key).includes(from) || from === '';   // going down: the new level is inside the old one
  const outof = !into && (lxSteps(from).includes(LX.key) || LX.key === '');
  // the square the motion runs through: in the outer level, the one on the path to the inner level
  const outer = into ? old : lvl, inner = into ? lvl : old, innerKey = into ? LX.key : from;
  const path = new Set(lxSteps(innerKey));
  const sq = [...outer.querySelectorAll('[data-k]')].find(t => path.has(t.dataset.k));
  const opt = { duration: LX_MS, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'both' };
  const done = () => { if (old.isConnected) old.remove(); lvl.style.zIndex = ''; };
  if (!sq || !(into || outof)) {
    old.animate([{ opacity: 1 }, { opacity: 0 }], { ...opt, duration: 200 }).onfinish = done;
    lvl.animate([{ opacity: 0 }, { opacity: 1 }], { ...opt, duration: 240 });
    return;
  }
  const S0 = stage.getBoundingClientRect(), r = sq.getBoundingClientRect();
  const ox = r.left + r.width / 2 - S0.left, oy = r.top + r.height / 2 - S0.top;
  const k = Math.max(S0.width / r.width, S0.height / r.height);
  // the inner level: as small as the square, at its place ↔ the whole screen
  const small = `translate(${ox - S0.width / 2}px, ${oy - S0.height / 2}px) scale(${1 / k})`;
  inner.style.zIndex = 2;
  const a = inner.animate(into
    ? [{ transform: small, opacity: 0, transformOrigin: '50% 50%' }, { transform: 'none', opacity: 1, transformOrigin: '50% 50%' }]
    : [{ transform: 'none', opacity: 1, transformOrigin: '50% 50%' }, { transform: small, opacity: 0, transformOrigin: '50% 50%' }], opt);
  outer.animate(into
    ? [{ transform: 'none', opacity: 1, transformOrigin: `${ox}px ${oy}px` }, { transform: `scale(${k})`, opacity: 0, transformOrigin: `${ox}px ${oy}px` }]
    : [{ transform: `scale(${k})`, opacity: 0, transformOrigin: `${ox}px ${oy}px` }, { transform: 'none', opacity: 1, transformOrigin: `${ox}px ${oy}px` }], opt);
  a.onfinish = done;
}
function lxCount(key){ const k = libKids(key); return k.files.length + k.dirs.reduce((a, d) => a + lxCount(d.key), 0); }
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
