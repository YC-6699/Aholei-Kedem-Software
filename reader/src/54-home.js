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

/* ---------- the large library ---------- */
const LX = { key: '' };
function renderLibX(){
  markTree(); setTimeout(syncTab, 0);
  const p = parseHash(); LX.key = p.lk || '';
  const n = homeCounts();
  // "by subject" is the old fixed list of subjects; with book packs the library's own sections (just below, in the
  // library's own names and order) are the subjects, so the old list is not shown beside them
  const packs = LIB.files.some(f => f.pack);
  const chrono = HOME_SECTIONS.filter(s => !s.topic && n[s.id]), topic = packs ? [] : HOME_SECTIONS.filter(s => s.topic && n[s.id]);
  const tile = s => `<button class="lxsec" data-sec="${s.id}"><b>${esc(s.name)}</b><small>${(n[s.id] || 0).toLocaleString()} ספרים</small></button>`;
  $('#view').innerHTML = `<div class="lx">
    <div class="lxhead"><h2>הספרייה</h2><label class="lxq">${ICON('search')}<input id="lxq" placeholder="סינון לפי שם ספר או מחבר" autocomplete="off"></label></div>
    <div id="lxBody"></div></div>`;
  const draw = () => {
    const q = norm($('#lxq').value || '');
    const body = $('#lxBody');
    if (q) {
      const qt = q.split(' ');
      const hits = LIB.files.filter(f => f.supported && qt.every(t => norm(f.title + ' ' + f.name + ' ' + authorOf(f)).includes(t))).slice(0, 400);
      body.innerHTML = `<div class="lxbooks">${hits.map(lxBook).join('') || '<div class="lxnone">לא נמצא</div>'}</div>`;
    } else {
      const trail = []; let k = LX.key;
      if (k) { // the steps down to here, from the keys
        const parts = k.startsWith('cat:') ? (() => { const [c, sb] = k.slice(4).split('/'); return sb !== undefined ? ['cat:' + c, k] : [k]; })() : k.split('/').map((d, i, a) => a.slice(0, i + 1).join('/')).filter(x => x !== (typeof PACKS !== 'undefined' && PACKS.root));
        for (const x of parts) trail.push({ key: x, label: x.startsWith('cat:') ? (x.slice(4).split('/')[1] ?? x.slice(4)) || 'שונות' : x.split('/').pop() });
      }
      const kids = libKids(LX.key);
      body.innerHTML = (LX.key ? '' : `${chrono.length ? `<h3 class="lxh">לפי סדר הדורות</h3><div class="lxsecs">${chrono.map(tile).join('')}</div>` : ''}${topic.length ? `<h3 class="lxh">לפי נושא</h3><div class="lxsecs">${topic.map(tile).join('')}</div>` : ''}<h3 class="lxh">כל הספרייה</h3>`)
        + (trail.length ? `<div class="lxtrail"><button data-k="">${ICON('library')}הספרייה</button>${trail.map(t => `<span class="crsep">${ICON('sep')}</span><button data-k="${esc(t.key)}">${esc(t.label)}</button>`).join('')}</div>` : '')
        + (kids.dirs.length ? `<div class="lxdirs">${kids.dirs.map(d => `<button class="lxdir" data-k="${esc(d.key)}">${ICON('folder')}<b>${esc(d.label)}</b><small>${lxCount(d.key).toLocaleString()} ספרים</small></button>`).join('')}</div>` : '')
        + (kids.files.length ? `<div class="lxbooks">${kids.files.map(lxBook).join('')}</div>` : '');
    }
    $$('#lxBody [data-sec]').forEach(a => a.onclick = () => { const id = a.dataset.sec; if (CHZ_SEC[id]) { BSP.corp = CHZ_SEC[id]; basePanel(); } else go({ sec: id }); });
    $$('#lxBody [data-k]').forEach(a => a.onclick = () => go(a.dataset.k ? { libx: 1, lk: a.dataset.k } : { libx: 1 }));
    $$('#lxBody [data-p]').forEach(a => a.onclick = ev => openBook({ p: a.dataset.p }, ev));
  };
  $('#lxq').oninput = () => { clearTimeout(draw._t); draw._t = setTimeout(draw, 150); };
  draw();
}
function lxCount(key){ const k = libKids(key); return k.files.length + k.dirs.reduce((a, d) => a + lxCount(d.key), 0); }
function lxBook(f){
  const a = authorOf(f);
  return `<button class="lxbook" data-p="${esc(f.path)}" title="${esc(f.title)}">${ICON('book')}<span><b>${esc(f.title)}</b>${a ? `<small>${esc(a)}</small>` : ''}</span></button>`;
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
