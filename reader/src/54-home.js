/* =====================================================================
   לשונית חדשה = דף הבית: הספרים האחרונים, והלימוד היומי (דף יומי, משנה יומית, תהלים),
   וכפתור "דפדוף בספרייה" שפותח את הספרייה המורחבת.
   הספרייה המורחבת (#libx=1, גם בלחיצה כפולה על "ספרייה"): העיון לפי סדר הדורות
   (מה שהיה בראש דף הבית), וכל הספרייה בריבועים, תיקייה אחר תיקייה.
   ===================================================================== */
// the mishnayot of every chapter, in the order of the Mishna (for the daily two mishnayot)
const MISHNA_CH = [['ברכות',[5,8,6,7,5,8,5,8,5]],['פאה',[6,8,8,11,8,11,8,9]],['דמאי',[4,5,6,7,11,12,8]],['כלאים',[9,11,7,9,8,9,8,6,10]],['שביעית',[8,10,10,10,9,6,7,11,9,9]],['תרומות',[10,6,9,13,9,6,7,12,7,12,10]],['מעשרות',[8,8,10,6,8]],['מעשר שני',[7,10,13,12,15]],['חלה',[9,8,10,11]],['ערלה',[9,17,9]],['בכורים',[11,11,12,5]],['שבת',[11,7,6,2,4,10,4,7,7,6,6,6,7,4,3,8,8,3,6,5,3,6,5,5]],['ערובין',[10,6,9,11,9,10,11,11,4,15]],['פסחים',[7,8,8,9,10,6,13,8,11,9]],['שקלים',[7,5,4,9,6,6,7,8]],['יומא',[8,7,11,6,7,8,5,9]],['סוכה',[11,9,15,10,8]],['ביצה',[10,10,8,7,7]],['ראש השנה',[9,9,8,9]],['תענית',[7,10,9,8]],['מגילה',[11,6,6,10]],['מועד קטן',[10,5,9]],['חגיגה',[8,7,8]],['יבמות',[4,10,10,13,6,6,6,6,6,9,7,6,13,9,10,7]],['כתובות',[10,10,9,12,9,7,10,8,9,6,6,4,11]],['נדרים',[4,5,11,8,6,10,9,7,10,8,12]],['נזיר',[7,10,7,7,7,11,4,2,5]],['סוטה',[9,6,8,5,5,4,8,7,15]],['גיטין',[6,7,8,9,9,7,9,10,10]],['קידושין',[10,10,13,14]],['בבא קמא',[4,6,11,9,7,6,7,7,12,10]],['בבא מציעא',[8,11,12,12,11,8,11,9,13,6]],['בבא בתרא',[6,14,8,9,11,8,4,8,10,8]],['סנהדרין',[6,5,8,5,5,6,11,7,6,6,6]],['מכות',[10,8,16]],['שבועות',[7,5,11,13,5,7,8,6]],['עדיות',[14,10,12,12,7,3,9,7]],['עבודה זרה',[9,7,10,12,12]],['אבות',[18,16,18,22,23,11]],['הוריות',[5,7,8]],['זבחים',[4,5,6,6,8,7,6,12,7,8,8,6,8,10]],['מנחות',[4,5,7,5,9,7,6,7,9,9,9,5,11]],['חולין',[7,10,7,7,5,7,6,6,8,4,2,5]],['בכורות',[7,9,4,10,6,12,7,10,8]],['ערכין',[4,6,5,4,6,5,5,7,8]],['תמורה',[6,3,5,4,6,5,6]],['כריתות',[7,6,10,3,8,9]],['מעילה',[4,9,8,6,5,6]],['תמיד',[4,5,9,3,6,3,4]],['מדות',[9,6,8,7,4]],['קנים',[4,5,6]],['כלים',[9,8,8,4,11,4,6,11,8,8,9,8,8,8,6,8,17,9,10,7,3,10,5,17,9,9,12,10,8,4]],['אהלות',[8,7,7,3,7,7,6,6,16,7,9,8,6,7,10,5,5,10]],['נגעים',[6,5,8,11,5,8,5,10,3,10,12,7,12,13]],['פרה',[4,5,11,4,9,5,12,11,9,6,9,11]],['טהרות',[9,8,8,13,9,10,9,9,9,8]],['מקואות',[8,10,4,5,6,11,7,5,7,8]],['נדה',[7,7,7,7,9,14,5,4,11,8]],['מכשירין',[6,11,8,10,11,8]],['זבים',[6,4,3,7,12]],['טבול יום',[5,8,6,7]],['ידים',[5,4,5,8]],['עוקצין',[6,10,12]]];
// two mishnayot a day; the cycle that began on 25 December 2021 (13 December 2026 = נגעים ח, ד–ה)
function mishnaYomit(date){
  if (!mishnaYomit.seq) { const s = []; for (const [t, cs] of MISHNA_CH) cs.forEach((n, c) => { for (let m = 1; m <= n; m++) s.push([t, c + 1, m]); }); mishnaYomit.seq = s; }
  const seq = mishnaYomit.seq, days = seq.length / 2;
  const d = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2021, 11, 25)) / 864e5);
  const i = (((d % days) + days) % days) * 2;
  return [seq[i], seq[i + 1]];
}
// Psalms by the day of the Hebrew month (a month of 29 days ends with the portions of the 29th and the 30th)
const TEHILLIM_MONTH = [[1,9],[10,17],[18,22],[23,28],[29,34],[35,38],[39,43],[44,48],[49,54],[55,59],[60,65],[66,68],[69,71],[72,76],[77,78],[79,82],[83,87],[88,89],[90,96],[97,103],[104,105],[106,107],[108,112],[113,118],[119,119,1,96],[119,119,97,176],[120,134],[135,139],[140,144],[145,150]];
function hebDay(date){
  try { return +new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric' }).format(date); } catch(e) { return null; }
}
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
function tehillimYomi(date){
  const d = hebDay(date); if (!d) return null;
  const next = new Date(date.getTime() + 864e5);
  const last29 = d === 29 && hebDay(next) === 1;
  const a = TEHILLIM_MONTH[d - 1]; if (!a) return null;
  if (last29) return { from: 140, to: 150 };
  return a.length > 2 ? { from: a[0], to: a[1], v1: a[2], v2: a[3] } : { from: a[0], to: a[1] };
}

/* ---------- the daily learning, as places in the library ---------- */
async function dailyItems(){
  const now = new Date(), out = [];
  const find = (c, nm) => (baseBooks(c).find(x => norm(x.nm) === norm(nm)) || {}).f || null;
  const dy = dafYomi(now);
  if (dy) out.push({ name: 'דף יומי', what: `${dy.t} ${heb(dy.daf).replace(/[׳״]/g, '')}`, f: find('בבלי', dy.t), at: async (f, b) => ({ u: b.unitOfVal && b.unitOfVal.get(String(dy.daf * 2)) != null ? b.unitOfVal.get(String(dy.daf * 2)) : b.units.findIndex(u => +u.val === dy.daf * 2) }) });
  const [m1, m2] = mishnaYomit(now);
  if (m1) {
    const same = m2 && m2[0] === m1[0];
    const what = `${m1[0]} ${heb(m1[1])}, ${heb(m1[2])}` + (m2 ? (same ? (m2[1] === m1[1] ? `–${heb(m2[2])}` : ` – ${heb(m2[1])}, ${heb(m2[2])}`) : ` · ${m2[0]} ${heb(m2[1])}, ${heb(m2[2])}`) : '');
    out.push({ name: 'משנה יומית', what: what.replace(/[׳״]/g, ''), f: find('משנה', m1[0]), at: async (f, b) => { const u = b.units.findIndex(x => +x.val === m1[1]); const e = u >= 0 ? unitLineIdx(b, b.units[u]).map(i => b.E[i]).find(e => e.ord === m1[2]) : null; return { u: Math.max(0, u), k: e ? lineKey(b, e) : null }; } });
  }
  const th = tehillimYomi(now);
  if (th) out.push({ name: 'תהלים', what: (th.from === th.to ? `פרק ${heb(th.from)}` : `פרקים ${heb(th.from)}–${heb(th.to)}`).replace(/[׳״]/g, '') + (th.v1 ? ` (פסוקים ${th.v1}–${th.v2})` : ''), f: find('tanakh', 'תהלים'), at: async (f, b) => { const u = b.units.findIndex(x => +x.val === th.from); let k = null; if (th.v1 > 1 && u >= 0) { const e = unitLineIdx(b, b.units[u]).map(i => b.E[i]).find(e => e.ord === th.v1); if (e) k = lineKey(b, e); } return { u: Math.max(0, u), k }; } });
  return out;
}
async function dailyOpen(it, ev){
  if (!it.f) { toast('הספר לא נמצא בספרייה'); return; }
  const b = await loadBook(it.f.id); const at = await it.at(it.f, b);
  const prm = { p: it.f.path, u: at.u >= 0 ? at.u : 0 }; if (at.k) prm.k = at.k;
  (ev && (ev.ctrlKey || ev.metaKey)) ? openInNewTab(prm) : go(prm);
}

/* ---------- the home page ---------- */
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
    $('#view').innerHTML = `<div class="hm">
      <div class="hmtop"><span class="hmdate">${esc(hebDateText(now))}</span></div>
      ${msg ? `<div class="notice">${esc(msg)}</div>` : ''}
      <div class="hmcols">
        <section class="hmcard"><h3>${ICON('history')}ספרים אחרונים</h3>${recent.length ? `<div class="hmrec">${recent.map((h, i) => `<button class="hmrow" data-h="${i}"><span class="hmt"><b>${esc(h.title)}</b><small>${esc(h.label || '')}</small></span><span class="hmw">${esc(whenText(h.t))}</span></button>`).join('')}</div>` : `<div class="hmnone">הספרים שתפתחו יופיעו כאן</div>`}</section>
        <section class="hmcard"><h3>${ICON('calendar')}לימוד יומי</h3><div class="hmrec" id="hmDaily"><div class="hmnone">…</div></div></section>
      </div>
      <button class="hmbrowse" id="hmBrowse">${ICON('library')}<span>דפדוף בספרייה</span></button>
    </div>`;
    $$('.hm [data-h]').forEach(x => x.onclick = ev => { const h = recent[+x.dataset.h]; (ev.ctrlKey || ev.metaKey) ? openInNewTab(h.params) : go(h.params); });
    $('#hmBrowse').onclick = () => go({ libx: 1 });
    dailyItems().then(list => {
      const box = $('#hmDaily'); if (!box) return;
      box.innerHTML = list.map((it, i) => `<button class="hmrow ${it.f ? '' : 'off'}" data-d="${i}" ${it.f ? '' : 'title="הספר לא נמצא בספרייה"'}><span class="hmt"><b>${esc(it.name)}</b><small>${esc(it.what)}</small></span>${it.f ? ICON('next', 'hmgo') : ''}</button>`).join('');
      $$('[data-d]', box).forEach(x => x.onclick = ev => dailyOpen(list[+x.dataset.d], ev));
    });
  };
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
