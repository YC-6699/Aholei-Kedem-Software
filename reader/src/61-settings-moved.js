/* =====================================================================
   כל ההגדרות של התוכנה נמצאות ב"הגדרות" (החלטה יסודית של בעל התוכנה).
   כפתור הגדרות במקום אחר בתוכנה רק פותח את המקום של אותה הגדרה כאן:
   - מאגרים (גלגל השיניים שבחלונית הספרייה)         → ספרייה ← מאגרים
   - קישורים בין ספרים, קישורים ידניים (כלים)          → ספרייה ← קישורים בין ספרים
   - מקומות הספרייה (כשהספרייה פתוחה)                 → ספרייה ← מקומות הספרייה
   - הגדרות חיפוש הקבצים (גלגל השיניים שבחלונית)       → חיפוש בקבצים
   - "בחירה גם לפי פסוק" של ספרי יסוד                   → ספרייה ← ספרי יסוד
   - קיצורי המקלדת (המקש ?)                            → קיצורי מקשים
   ===================================================================== */

SET_REDRAW.add('parAlign'); SET_REDRAW.add('jaArabic');

/** Shows a place in the settings: drawn again if it is the one shown now. */
function setOpenAt(path){
  const p = Array.isArray(path) ? path : [path];
  const same = document.body.classList.contains('set-open') && SETW.cur === p[0] && !SETW.q && SETW.path.join('/') === p.slice(1).join('/');
  if (same) setRedraw(); else openSettings(p);
}

/* ---------- the windows that held settings now open their place here ---------- */
const openCatManager0 = openCatManager;
openCatManager = () => setOpenAt(['lib', 'cats']);
openOtzPanel = () => setOpenAt(['lib', 'links']);
const openLinks0 = openLinks;
openLinks = () => setOpenAt(['lib', 'links', 'manual']);
const openHelpTable = openHelp;   // the shortcuts table itself (39-settings.js shows it in קיצורי מקשים)
openHelp = () => setOpenAt('keys');

/** Draws an old window's content inside a settings row instead of a side panel. */
function setInBox(box, draw){
  const op = openPanel, cp = closePanel;
  openPanel = (t, html) => { box.innerHTML = html; return box; };
  closePanel = () => {};
  try { draw(); } finally { openPanel = op; closePanel = cp; }
}

/* ---------- מאגרים: the library's top sections — their order, and which are shown ----------
   The sections are what the library list shows at its top: the packs' own sections (in the order the
   library's owner set) and the sections of the user's folders. S.topSec = { order: [names], hide: [names] }
   (an empty order = the library's own order). Applied to the list in the side panel, the expanded
   library and the breadcrumb (libKids), and to the panel's tree (drawCatTree). */
if (!S.topSec || typeof S.topSec !== 'object') {
  // the older manager hid sections of the user's folders in S.cats: those stay hidden, now here
  S.topSec = { order: [], hide: (S.cats || []).filter(c => c.hidden).map(c => c.name) };
  if (S.cats) S.cats.forEach(c => { delete c.hidden; });
}
const topSecOn = () => S.topSec && ((S.topSec.order || []).length || (S.topSec.hide || []).length);
const topSecSort = list => {   // list: [{ label, … }] in the library's own order
  const ord = S.topSec.order || [], hide = new Set(S.topSec.hide || []);
  const pos = l => { const i = ord.indexOf(l); return i < 0 ? ord.length + 1 : i; };
  return list.map((x, i) => ({ x, i })).filter(({ x }) => !hide.has(x.label)).sort((a, b) => pos(a.x.label) - pos(b.x.label) || a.i - b.i).map(({ x }) => x);
};
let libKidsAll = null;   // the sections before hiding and ordering (for the editor)
{
  const lk = libKids;
  libKidsAll = () => { const k = lk(null); return k.dirs; };
  libKids = function(key){
    const r = lk(key);
    if (key || !topSecOn() || (S.treeMode || 'cat') !== 'cat') return r;
    return { dirs: topSecSort(r.dirs), files: r.files };
  };
  const dct = drawCatTree;
  drawCatTree = function(){
    const r = dct.apply(this, arguments);
    if (!topSecOn()) return r;
    // the tree's top rows: each section row with the open part after it
    const tree = $('#tree'); if (!tree) return r;
    const groups = []; let cur = null;
    for (const el of [...tree.children]) {
      if (el.classList.contains('tn') && el.classList.contains('cat')) { cur = { label: (el.firstChild && el.firstChild.textContent || '').trim(), els: [el] }; groups.push(cur); }
      else if (cur) cur.els.push(el);
      else groups.push({ label: null, els: [el] });
    }
    const named = groups.filter(g => g.label != null), lead = groups.filter(g => g.label == null);
    const sorted = topSecSort(named);
    tree.replaceChildren(...lead.flatMap(g => g.els), ...sorted.flatMap(g => g.els));
    return r;
  };
}
function catEditorHtml(){
  if (typeof LIB === 'undefined' || !LIB.ready) return '<span class="setmuted">ממתין לספרייה</span>';
  const all = libKidsAll(), ord = S.topSec.order || [], hide = new Set(S.topSec.hide || []);
  const pos = l => { const i = ord.indexOf(l); return i < 0 ? ord.length + 1 : i; };
  const list = all.map((x, i) => ({ x, i })).sort((a, b) => pos(a.x.label) - pos(b.x.label) || a.i - b.i).map(({ x }) => x);
  const mv = (i) => `<button class="bomv" data-cu="${i}" ${i ? '' : 'disabled'} title="למעלה">${ICON('chev', 'up')}</button><button class="bomv" data-cd="${i}" ${i < list.length - 1 ? '' : 'disabled'} title="למטה">${ICON('chev')}</button>`;
  return `<div class="ctxed" data-n="${list.length}">${list.map((d, i) => { const off = hide.has(d.label); let n = 0; try { n = lxCount(d.key); } catch(e) {}
    return `<div class="ctxe ${off ? 'off' : ''}" data-lab="${esc(d.label)}"><button class="setsw ${off ? '' : 'on'}" data-cv="${i}" role="switch" aria-checked="${!off}" aria-label="הצגת ${esc(d.label)}"><i></i></button><span class="nm">${esc(d.label)} <small>${n.toLocaleString()} ספרים</small></span>${mv(i)}</div>`; }).join('') || '<div class="setmuted">אין מאגרים בספרייה</div>'}</div>`;
}
function catEditorWire(box){
  const labs = $$('[data-lab]', box).map(x => x.dataset.lab);
  const commit = () => { save(); if (LIB.ready) drawTree(); try { if (typeof sideDraw === 'function') sideDraw(); } catch(e) {} setRedraw(); };
  $$('[data-cv]', box).forEach(b => b.onclick = () => { const l = labs[+b.dataset.cv], h = new Set(S.topSec.hide || []); h.has(l) ? h.delete(l) : h.add(l); S.topSec.hide = [...h]; commit(); });
  const mv = (i, d) => { const o = labs.slice(), j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; S.topSec.order = o; commit(); };
  $$('[data-cu]', box).forEach(b => b.onclick = () => mv(+b.dataset.cu, -1));
  $$('[data-cd]', box).forEach(b => b.onclick = () => mv(+b.dataset.cd, 1));
}

/* ---------- חיפוש בקבצים: the engine's settings of the files search ---------- */
const FSET = { st: null, stats: null, ocr: null };
async function fsetLoad(){
  try {
    const [st, stats, ocr] = await Promise.all([DESK.call('settings', {}), DESK.call('stats', {}).catch(() => null), DESK.call('ocr_available', {}).catch(() => ({}))]);
    FSET.st = st; FSET.stats = stats || { by_root: [] }; FSET.ocr = ocr || {};
  } catch(e) { FSET.st = null; }
}
async function fsetSave(redraw = true){
  FSET.st = await DESK.call('save_settings', { settings: FSET.st });
  try { localStorage.setItem('ok-files-rev', String(Date.now())); } catch(e) {}   // the files search page reads its settings again
  if (redraw) setRedraw();
}
function filesFrame(){ const fr = document.querySelector('#spFiles iframe'); return fr && fr.contentWindow; }
function filesSection(){
  const need = () => { if (!FSET.st) { fsetLoad().then(() => { if (FSET.st && SETW.cur === 'files') setRedraw(); }); return true; } return false; };
  const fs = () => FSET.st || {};
  const per = root => ((FSET.stats && FSET.stats.by_root) || []).filter(x => x.root === root).reduce((a, x) => a + x.n, 0);
  const scanned = () => ((FSET.stats && FSET.stats.by_root) || []).filter(x => x.status === 'scanned').reduce((a, x) => a + x.n, 0);
  const eng = (k, t, d, opt = {}) => Object.assign(sw('fs_' + k, t, d), { get: () => !!fs()[k], set: v => { if (FSET.st) { FSET.st[k] = v; fsetSave(false); } } }, opt);
  return { id: 'files', name: 'חיפוש בקבצים', icon: 'folderSearch', groups: [
    { name: 'תיקיות לחיפוש', note: 'התיקיות שקובצי ה־Word, ה־PDF והטקסט שבהן נכנסים לחיפוש בקבצים. התוכנה רק קוראת את הקבצים: היא לא משנה, לא מוחקת ולא מזיזה אותם.', rows: [
      Object.assign(htm('', '', () => {
        if (need()) return '<span class="setmuted">טוען…</span>';
        const roots = fs().roots || [];
        return `<div class="ctxed">${roots.map((r, i) => `<div class="ctxe"><span class="nm">${ICON('folder')}<span><b>${esc(r.name || DESK.baseName(r.path))}</b><br><small><bdi dir="ltr">${esc(r.path)}</bdi> · ${per(r.path).toLocaleString()} קבצים</small></span></span><button class="setbtn" data-frm="${i}">הסרה</button></div>`).join('') || '<div class="setmuted">עוד לא נבחרו תיקיות</div>'}</div>
          <div class="ctxadd"><button class="setbtn pri" id="fsAdd">הוספת תיקייה</button></div>`;
      }, box => {
        if (!$('#fsAdd', box)) return;
        $('#fsAdd', box).onclick = async () => {
          const p = await DESK.pick(true, 'בחירת תיקייה לחיפוש'); if (!p) return;
          if ((FSET.st.roots || []).some(r => r.path === p)) { toast('התיקייה כבר ברשימה'); return; }
          FSET.st.roots = (FSET.st.roots || []).concat([{ path: p, name: '' }]); await fsetSave(); toast('התיקייה נוספה – האינדוקס מתחיל ברקע');
        };
        $$('[data-frm]', box).forEach(b => b.onclick = async () => {
          const r = FSET.st.roots[+b.dataset.frm];
          if (!(await okConfirm(`להסיר את "${r.name || DESK.baseName(r.path)}" מהחיפוש?\nהקבצים במחשב לא יימחקו.`, { ok: 'הסרה', danger: true }))) return;
          FSET.st.roots = FSET.st.roots.filter(x => x !== r); await fsetSave();
        });
      }), { wideRow: true }),
    ] },
    { name: 'האינדקס', rows: [
      eng('watch', 'מעקב אחרי שינויים בתיקיות', 'קובץ חדש או שהשתנה נכנס לחיפוש מעצמו'),
      act('סריקה עכשיו', 'בדיקת כל התיקיות, וקליטה של מה שנוסף או השתנה', 'סריקה', () => { DESK.call('scan', {}); toast('הסריקה התחילה'); }),
      act('בנייה מחדש מאפס', 'כשהחיפוש מחזיר תוצאות לא נכונות. עלול לקחת זמן', 'בנייה', async () => { if (!(await okConfirm('לבנות את האינדקס מחדש מאפס?\nזה עלול לקחת זמן.', { ok: 'בנייה' }))) return; await DESK.call('rebuild', {}); toast('הבנייה מחדש התחילה'); }),
    ] },
    { name: 'חיפוש ותצוגה', rows: [
      eng('prefixes', 'חיפוש כולל תחיליות', 'ברירת המחדל: מוצא את המילה גם עם ו, ה, ב, כ, ל, מ, ש בתחילתה'),
      Object.assign(rng('fs_font', 'גודל הטקסט בתוצאות ובתצוגה המקדימה', '', 12, 22), {
        get: () => (fs().ui && fs().ui.fontSize) || 15,
        set: v => { if (!FSET.st) return; FSET.st.ui = Object.assign({}, FSET.st.ui || {}, { fontSize: +v }); fsetSave(false); },
      }),
    ] },
    { name: 'זיהוי טקסט בקבצים סרוקים (OCR)', note: 'קובץ PDF סרוק (תמונה בלי טקסט) אפשר לקרוא אבל לא לחפש בו. זיהוי הטקסט נעשה ברכיב של Windows, לאט (כמה שניות לעמוד), ברקע.', rows: [
      eng('ocr', 'זיהוי טקסט בקבצים סרוקים', 'כבוי כברירת מחדל', { after: () => setRedraw() }),
      htm('מצב', '', () => {
        if (!FSET.st) return '';
        const o = FSET.ocr || {};
        return `<span class="setmuted">${o.engine ? (o.hebrew ? 'רכיב זיהוי הטקסט בעברית של Windows מותקן.' : 'צריך להוסיף ל־Windows את השפה עברית: הגדרות ← זמן ושפה ← שפה ← הוספת שפה ← עברית.') : 'זמין בגרסת Windows של התוכנה.'} ${scanned().toLocaleString()} קבצים סרוקים באינדקס.</span>`;
      }),
      act('זיהוי טקסט בקבצים הסרוקים', 'מתחיל עכשיו, בחלונית החיפוש בקבצים', 'התחלה', () => {
        const o = FSET.ocr || {};
        if (!fs().ocr) { toast('יש להפעיל קודם את זיהוי הטקסט'); return; }
        if (!o.hebrew) { toast('רכיב זיהוי הטקסט בעברית אינו מותקן'); return; }
        setClose(); S.side = 'search'; S.srchMode = 'files'; save(); frameApply(); srchPaneShow();
        const go = (n = 0) => { const w = filesFrame(); if (w && w.__okRunOcr) w.__okRunOcr(); else if (n < 40) setTimeout(() => go(n + 1), 250); };
        go();
      }),
    ] },
  ] };
}

/* ---------- the settings, with the places above ---------- */
{
  const ss4 = setSections;
  setSections = function(){
    const secs = ss4();
    const lib = secs.find(s => s.id === 'lib');
    if (lib) {
      const books = lib.groups[0];
      // מקומות הספרייה: the screen itself, inside the settings (on the first start it is the welcome screen)
      const pi = books.rows.findIndex(r => r.t === 'מקומות הספרייה');
      const places = page('places', 'מקומות הספרייה', 'הספריות להורדה, ספרייה שקיבלתם, מפתח ספרייה והתיקיות שלך', () => [
        { name: '', rows: [{ kind: 'html', t: '', d: '', wideRow: true, html: () => '<div id="fxHost" class="fxhost"><span class="setmuted">טוען…</span></div>', wire: () => { fxSetup(); } }] },
      ], { val: () => { const n = (typeof PACKS !== 'undefined' ? PACKS.list.length : 0) + (typeof FX !== 'undefined' ? FX.dirs.length : 0); return n ? n + ' מקומות' : ''; }, kw: 'ספרייה הורדה חבילה תיקייה מפתח אוצריא' });
      if (pi >= 0) books.rows[pi] = places; else books.rows.unshift(places);
      // the base texts' page moves to the order of the library, with the choice down to a verse
      const bi = books.rows.findIndex(r => r.kind === 'page' && r.id === 'base');
      const base = bi >= 0 ? books.rows.splice(bi, 1)[0] : null;
      if (base) {
        const g0 = base.groups;
        base.groups = () => (typeof g0 === 'function' ? g0() : g0).concat([{ name: 'בחירת מקום', rows: [
          sw('chzVerse', 'בחירה גם לפי פסוק, משנה או סעיף', 'אחרי בחירת הפרק מוצג גם מספר הפסוק (או המשנה, הסעיף, ההלכה), ולא רק הפרק'),
          sw('chzRambam', 'במשנה תורה: בחירה גם לפי הלכה', 'אחרי בחירת הפרק מוצג גם מספר ההלכה'),
        ] }]);
        base.kw = (base.kw || '') + ' פסוק הלכה סעיף בחירה';
      }
      const order = { name: 'סידור הספרייה', rows: [
        page('cats', 'מאגרים', 'המאגרים שבראש רשימת הספרייה: הסדר שלהם, ואילו מוצגים', () => [
          { name: '', note: 'הסדר הרגיל הוא של הספרייה עצמה. ספרים מהתיקיות שלך נכנסים לבד למאגר המתאים; שיוך של ספר או תיקייה למאגר אחר: בלחיצה ימנית עליהם ברשימת הספרייה. הקבצים במחשב לא זזים.', rows: [
            { kind: 'html', t: '', d: '', wideRow: true, html: catEditorHtml, wire: catEditorWire },
          ] },
        ], { val: () => { if (typeof LIB === 'undefined' || !LIB.ready) return ''; const n = libKidsAll().length, h = (S.topSec.hide || []).length; return (n - Math.min(h, n)) + ' מתוך ' + n + ' מוצגים'; }, kw: 'מאגר קטגוריה סדר הסתרה', reset: () => { S.topSec = { order: [], hide: [] }; save(); if (LIB.ready) drawTree(); } }),
        ...(base ? [base] : []),
        page('links', 'קישורים בין ספרים', 'מפרשים, תרגומים ומהדורות: הקישורים של אוצריא, וקישורים שקבעתם בעצמכם', () => [
          { name: 'הקישורים של אוצריא', note: 'הקישורים מחברים פירוש לשורה המדויקת שהוא מפרש, ומראים אילו ספרים מצטטים שורה ("מצוטט ב…"). בספרים של חבילות הספרים הם כבר מוכנים, ואין צורך לעשות דבר.', rows: [
            htm('ספריית אוצריא שמותקנת במחשב', 'בוחרים את התיקייה links של אוצריא, או את התיקייה שמעליה, והתוכנה תמצא אותה בעצמה', () => {
              const st = OTZ.stat;
              return `<span class="setmuted">${st ? `${st.files.toLocaleString()} קבצים · ${st.links.toLocaleString()} קישורים · ${OTZ.pairs.length.toLocaleString()} זוגות ספרים` : 'לא נבחרה תיקייה'}</span>`;
            }),
            act('בחירת תיקיית הקישורים', '', 'בחירה', () => otzPick()),
            ...(OTZ.stat ? [act('עדכון מהתיקייה', 'קריאה מחדש של הקישורים מהתיקייה שנבחרה', 'עדכון', () => otzRefresh())] : []),
            Object.assign(sw('otzOff', 'השבתת הקישורים של אוצריא', 'הקישורים לא יוצגו ולא ישמשו לחיבור מפרשים'), { after: () => { if (typeof otzApply === 'function') otzApply(); } }),
          ] },
          { name: 'קישורים שקבעתם', rows: [
            page('manual', 'קישורים ידניים', 'לקשר ספר לספר אחר, לבטל קישור, או לשנות את השם שמופיע בטור', () => [
              { name: '', rows: [{ kind: 'html', t: '', d: '', wideRow: true, html: () => '<div id="lnkHost" class="sethost"></div>', wire: box => { if (LIB.ready) setInBox($('#lnkHost', box), () => openLinks0()); else $('#lnkHost', box).innerHTML = '<span class="setmuted">ממתין לספרייה</span>'; } }] },
            ], { val: () => { const n = Object.keys(S.overrides || {}).length; return n ? n + ' קישורים' : ''; }, kw: 'קישור פירוש תרגום נוסח טור' }),
          ] },
        ], { kw: 'אוצריא קישורים השבתה תיקייה links' }),
      ] };
      lib.groups.splice(1, 0, order);
      // the search in the books: its results' look (the button above the results changes the same setting)
      const idx = lib.groups.find(g => g.name === 'אינדקס החיפוש');
      if (idx) { idx.name = 'חיפוש בספרים'; idx.rows.unshift(Object.assign(sw('kwic', 'התוצאות בשורות (קונקורדנציה)', 'כל תוצאה בשורה אחת, המילה באמצע. אפשר להחליף גם בכפתור שמעל התוצאות'), { after: () => { try { drawSearchResults(); } catch(e) {} } })); }
      const ai = secs.indexOf(lib);
      if (typeof filesOK === 'function' ? filesOK() : (typeof DESK !== 'undefined' && DESK)) secs.splice(ai + 1, 0, filesSection());
    }
    // the parallel view of a source and its translation (its row of buttons changes the same settings)
    const read = secs.find(s => s.id === 'read');
    if (read) read.groups.push({ name: 'מקור ותרגום', rows: [
      Object.assign(sw('parAlign', 'יישור פסקה מול פסקה', 'בתצוגה המקבילה של מקור ותרגום'), { on: () => S.parAlign !== false, get: () => S.parAlign !== false }),
      sw('jaArabic', 'ערבית־יהודית באותיות ערביות', 'בתצוגה המקבילה, ובכל מקום שמוצג בו טקסט בערבית־יהודית'),
    ] });
    return secs;
  };
}

/* ---------- מקומות הספרייה inside the settings ---------- */
// fxSetup (43-pack-setup.js) draws into the settings while they show the page, and into the main view on the first start
function fxHostEl(){
  const h = document.getElementById('fxHost');
  if (h && document.body.classList.contains('set-open')) return h;
  return (typeof LIB !== 'undefined' && LIB.ready) ? null : $('#view');
}
{
  const fx0 = fxSetup;
  fxSetup = function(){
    if (typeof LIB !== 'undefined' && LIB.ready && !(document.getElementById('fxHost') && document.body.classList.contains('set-open'))) { setOpenAt(['lib', 'places']); return Promise.resolve(); }
    const r = fx0.apply(this, arguments);
    // inside the settings the library is open already: the button takes in what was changed here
    Promise.resolve(r).then(() => { const g = document.querySelector('#fxHost #fxGo'); if (g) g.textContent = 'עדכון הספרייה לפי השינויים'; });
    return r;
  };
}
/** Draws the places again after something changed there, only where they are shown (never opens the settings by itself). */
function fxRedraw(){ if (fxHostEl() && (document.getElementById('fxHost') || $('#welcome'))) return fxSetup(); }

{
  const st = document.createElement('style');
  st.textContent = `.fxhost{width:100%}
#fxHost #welcome.lb{max-width:none;margin:0;padding:0;min-height:0;background:none;border:0;box-shadow:none}
#fxHost #welcome .lbhead{display:none!important}
.sethost{width:100%}
.sethost h4{margin:4px 0 8px}
.sethost .row{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
.bspset{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:1px solid var(--line);background:var(--paper);color:var(--muted);border-radius:8px;cursor:pointer;padding:0}
.bspset:hover{color:var(--ink);border-color:var(--muted)}
.bspset .ic{width:16px;height:16px}`;
  document.head.appendChild(st);
}
