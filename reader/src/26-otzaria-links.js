/* =====================================================================
   קישורי אוצריא: קריאת תיקיית links של אוצריא, אינדקס, קישור פירושים
   ===================================================================== */
const OTZ = { ready: false, pairs: [], bySrc: new Map(), byTgt: new Map(), stat: null, valid: new Map() };
const OTZ_TYPES = ['commentary', 'targum', 'source', 'footnotes', 'reference', 'other'];
const OTZ_TYPE_HE = { commentary: 'פירוש', targum: 'תרגום', source: 'מקור', footnotes: 'הערות', reference: 'הפניה', other: 'קישור' };
function otzIndexPairs(){
  OTZ.bySrc = new Map(); OTZ.byTgt = new Map();
  for (const p of OTZ.pairs) {
    p.ns = norm(p.src); p.nt = norm(p.tgt);
    if (!OTZ.bySrc.has(p.ns)) OTZ.bySrc.set(p.ns, new Map()); OTZ.bySrc.get(p.ns).set(p.nt, p);
    if (!OTZ.byTgt.has(p.nt)) OTZ.byTgt.set(p.nt, []); OTZ.byTgt.get(p.nt).push(p);
  }
  OTZ.ready = OTZ.pairs.length > 0; OTZ.valid.clear();
}
let otzLoadSaved; // set in 33-desktop.js
let otzBuildFromFiles; // set in 33-desktop.js
async function otzFilesFromHandle(dir){
  // accept the links folder itself, or the Otzaria folder above it
  for (const name of ['links', 'otzaria_latest']) { try { const sub = await dir.getDirectoryHandle(name); if (name === 'links') return otzFilesFromHandle0(sub); dir = sub; const l = await dir.getDirectoryHandle('links'); return otzFilesFromHandle0(l); } catch(e) {} }
  return otzFilesFromHandle0(dir);
}
let otzFilesFromHandle0; // set in 33-desktop.js
let otzPick; // set in 33-desktop.js
let otzRefresh; // set in 33-desktop.js

/* --- matching Otzaria book names to library files --- */
function otzFilesNamed(nm){
  const out = []; for (const f of LIB.files) if (f.supported && (norm(f.name) === nm || norm(f.title) === nm)) out.push(f);
  // books that came from Otzaria itself first
  return out.sort((a, b) => (/אוצריא|otzaria/i.test(b.path) ? 1 : 0) - (/אוצריא|otzaria/i.test(a.path) ? 1 : 0) || (a.name.length - b.name.length));
}
function otzPickTarget(p){
  const c = otzFilesNamed(p.nt); if (c.length <= 1) return c[0] || null;
  const daf = p.he.slice(0, 20).some(h => /\s[א-ת]{1,3}[.:](\s|,|$)/.test(h));
  if (daf) { const t = c.find(f => /בבלי|תלמוד/.test(f.path)); if (t) return t; }
  return c[0];
}
/* --- 1. link Otzaria commentaries to their base books --- */
function otzApply(){
  if (!OTZ.ready || !LIB.ready) return;
  for (const b of CACHE.values()) b.mapCache.clear();
  buildLinks(); buildTree(); if (typeof updateLibStat === 'function') updateLibStat(); if (ST.bookId != null && typeof rerender === 'function') rerender();
}
/** Otzaria's commentaries on their books: the engine matched them (lib_links; 45-library-engine.js) */
function otzAugment(){}
const _buildLinks0 = buildLinks;
buildLinks = function(){ _buildLinks0(); try { otzAugment(); } catch(e) { console.warn('otzAugment', e); } };

/* --- 2. a commentary on its base text by the Otzaria line links: in the engine (bookmap.rs; 48-map-engine.js) --- */

/* --- 3. "cited in" / related links of one line --- */
/** Otzaria's links of one line: the engine gives them for the whole book (otz_lines; 48-map-engine.js) */
function otzLinksFor(f, b, e){ return []; }
const _refsFor0 = refsFor;
refsFor = function(f, b, e){
  const base = _refsFor0(f, b, e); if (!OTZ.ready || S.otzOff) return base;
  const seen = new Set(base.map(([id, raw]) => id + ':' + raw)); const add = [];
  for (const x of otzLinksFor(f, b, e)) { const k = x.id + ':' + x.raw; if (!seen.has(k)) { seen.add(k); add.push([x.id, x.raw]); } }
  return add.length ? base.concat(add) : base;
};

/* --- panel --- */
let openOtzPanel; // set in 61-settings-moved.js

/* ---------------- start ---------------- */
function afterScan(){ otzLoadSaved().then(() => { if (OTZ.ready) otzApply(); }); refsRefresh(); buildSynIndex(); loadIndex().then(() => { if ((INDEX.ready || S.autoIndex) && INDEX.stale) buildIndex(true); }); startWatch(); if (location.hash.length > 1) route(); else startPlace(); }
// where the program opens (the owner's report, Dec 2026: a home tab reopened as the last book read): the open tab's own place,
// or with S.startAt === 'home' one home tab, the other tabs closed — only at the start of the main window (a desk window keeps its tabs)
function startPlace(){
  if (!startPlace.done && S.startAt === 'home' && !/[?&]ws=/.test(location.search)) { S.tabs = [{ params: {} }]; S.tabIdx = 0; save(); }
  startPlace.done = true;
  const t = S.tabs && S.tabs[S.tabIdx];
  if (t && t.params) { if (Object.keys(t.params).length) go(t.params, false); else renderHome(); return; }
  if (S.lastPlace) go(S.lastPlace, false); else renderHome();
}
async function start(){
  applySettings();
  if (LOGO_SRC) $('#logoImg').innerHTML = LOGO_IMG('36px');
  drawTabs(); drawRail(); drawPathBar(); await loadMeta();
  if (!window.__OK_TEST) { await fxStart(); return; } // the fixed library (setup once, then opens by itself)
  const hasAdded = (await addedFiles()).length > 0;
  const addIdb = () => { if (hasAdded && !LIB.roots.some(r => r.idb)) LIB.roots.push({ name: ADDED_ROOT, idb: true }); };
  const handles = (await IDB.get('roots')) || [];
  if (handles.length) {
    const ok = [];
    for (const h of handles) { try { if ((await h.queryPermission({ mode: 'read' })) === 'granted') ok.push(h); } catch(e){} }
    if (ok.length === handles.length) { LIB.roots = handles.map(h => ({ name: h.kind === 'file' ? dbRootName(h.name) : h.name, handle: h })); addIdb(); await scanLibrary(); afterScan(); return; }
    $('#view').innerHTML = `<div id="welcome"><h1>@@APP_NAME@@</h1><p>ברוכים השבים. הדפדפן מבקש אישור מחדש לקרוא את תיקיות הספרים:</p><p>${handles.map(h => (h.kind === 'file' ? '' : '') + esc(h.name)).join('<br>')}</p><button class="big" id="reperm">פתח את הספרייה</button> <button class="big sec" id="newroot">בחירת תיקייה אחרת</button></div>`;
    $('#reperm').onclick = async () => { const got = []; for (const h of handles) { try { if ((await h.requestPermission({ mode: 'read' })) === 'granted') got.push(h); } catch(e){} } if (!got.length) { toast('לא ניתנה הרשאה'); return; } LIB.roots = got.map(h => ({ name: h.kind === 'file' ? dbRootName(h.name) : h.name, handle: h })); addIdb(); await scanLibrary(); afterScan(); };
    $('#newroot').onclick = async () => { await IDB.set('roots', []); LIB.roots = []; addRoot(); };
    return;
  }
  $('#view').innerHTML = `<div id="welcome"><h1>@@APP_NAME@@</h1>
    <p>ברוכים הבאים! התוכנה מציגה את הספרים <b>מהמחשב שלך</b>, בלי אינטרנט: מקראות גדולות, מפרשי המשנה והגמרא, קישורים בין מקומות, חיפוש וסימניות.</p>
    <p>כדי להתחיל, בחרו את התיקייה הראשית של הספרים (למשל <b>ספרים אישיים לאוצריא</b>). אפשר להוסיף עוד תיקיות אחר כך.</p>
    <button class="big" id="pick">בחירת תיקיית הספרים</button> <button class="big sec" id="pickdb">פתיחת מאגר אוצריא (‎.db‎)</button>
    <p style="font-size:13px;color:var(--muted)">הכי טוב לפתוח את הקובץ ב־Microsoft Edge או ב־Google Chrome – שם התוכנה זוכרת את התיקייה בין הפעלות. בדפדפנים אחרים תתבקשו לבחור את התיקייה בכל פתיחה. שום דבר לא נשלח החוצה; הכל נקרא ישירות מהדיסק.</p></div>`;
  $('#pick').onclick = addRoot; $('#pickdb').onclick = addDbRoot;
  if (hasAdded) { addIdb(); await scanLibrary(); afterScan(); }
}

