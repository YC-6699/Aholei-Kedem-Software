/* =====================================================================
   מקומות הספרייה: התיקיות שהמשתמש בחר + אוצריא (תיקייה ומאגר db), לא חובה.
   בוחרים פעם אחת (מסך "בחירת מקומות הספרייה"); אחר כך הכל נפתח לבד.
   שום נתיב אינו קבוע בתוכנה – כל מחשב והתיקיות שלו.
   ===================================================================== */
// Otzaria's places are optional. `guess` holds the installer's usual location; it is used only if it exists.
const FIXED = [
  { key: 'otz', label: 'אוצריא – תיקיית הספרייה', hint: 'התיקייה otzaria_latest (או התיקייה שמעליה)', name: 'otzaria_latest', alt: ['Otzaria', 'אוצריא'], guess: ['C:\\Otzaria\\otzaria_latest'], kind: 'dir', mine: false, otz: true },
  { key: 'otzdb', label: 'אוצריא – מאגר ספרים (‎.db‎)', hint: 'קובץ מאגר בפורמט של אוצריא', kind: 'file', mine: false, otz: true },
];
// a folder with this name inside one of the user's folders is an inbox: files copied into it are picked up by themselves
const INBOX_DIR = 'קבצים חדשים';
const FX = { handles: {}, dirs: [], inbox: null, inboxSig: null, timer: null };
const JUNK = /^(~\$|~WRL|\.)|\.tmp$|^install-log\.txt$|^desktop\.ini$/i;
// ---- where the choices are kept (in a browser: IndexedDB handles; the desktop program replaces these with plain paths)
async function fxLoad(){
  const saved = (await IDB.get('fixed')) || {};
  FX.dirs = ((await IDB.get('roots')) || []).filter(h => h && h.kind === 'directory');
  FX.handles = {};
  for (const k in saved) {
    if (FIXED.some(s => s.key === k)) FX.handles[k] = saved[k];
    else if (saved[k] && saved[k].kind === 'directory' && !FX.dirs.some(h => h.name === saved[k].name)) FX.dirs.push(saved[k]); // folders an older version kept under fixed names
  }
  return FX.handles;
}
async function fxSave(){ await IDB.set('fixed', FX.handles); await IDB.set('roots', FX.dirs); }
async function fxPerm(h, ask){
  try { if ((await h.queryPermission({ mode: 'read' })) === 'granted') return true; if (!ask) return false; return (await h.requestPermission({ mode: 'read' })) === 'granted'; } catch(e) { return false; }
}
async function fxPickDir(){
  try { return await window.showDirectoryPicker({ id: 'ohalei-kedem', mode: 'read', startIn: 'documents' }); }
  catch(e) { if (e.name !== 'AbortError') toast('הדפדפן לא איפשר את הבחירה: ' + e.message, 6000); return null; }
}
async function fxPickFixed(s){
  try {
    if (s.kind === 'file') { const [h] = await window.showOpenFilePicker({ id: 'ok-' + s.key, startIn: 'desktop', types: [{ description: 'מאגר ספרים של אוצריא', accept: { 'application/octet-stream': ['.db'] } }] }); return h; }
    return await window.showDirectoryPicker({ id: 'ok-' + s.key, mode: 'read' });
  } catch(e) { if (e.name !== 'AbortError') toast('הדפדפן לא איפשר את הבחירה: ' + e.message, 6000); return null; }
}
const fxWhere = h => (h && h.path) || (h && h.name) || '';
// ---- the user's folders
async function fxAddDir(){
  const h = await fxPickDir(); if (!h) return false;
  if (FX.dirs.some(d => fxWhere(d) === fxWhere(h))) { toast('התיקייה כבר בספרייה'); return false; }
  FX.dirs.push(h); await fxSave(); return true;
}
async function fxRemoveDir(i){ FX.dirs.splice(i, 1); await fxSave(); }
// the Otzaria handle may be the folder above otzaria_latest, otzaria_latest itself or its "אוצריא" folder: find the books folder and the links folder
async function fxOtzDirs(h){
  let base = h;
  try { base = await h.getDirectoryHandle('otzaria_latest'); } catch(e) {}
  let books = null; try { books = await base.getDirectoryHandle('אוצריא'); } catch(e) {}
  if (!books && h.name === 'אוצריא') books = h;
  return { books: books || base, links: base };
}
async function fxRoots(){
  const roots = [];
  // two folders with the same name (in different places) get different names in the library
  const uniq = n => { let x = n, i = 2; while (roots.some(r => r.name === x)) x = `${n} (${i++})`; return x; };
  for (const h of FX.dirs) roots.push({ name: uniq(h.name), handle: h, mine: true, extra: true, inbox: INBOX_DIR });
  for (const s of FIXED) {
    const h = FX.handles[s.key]; if (!h) continue;
    if (s.kind === 'file') roots.push({ name: uniq(dbRootName(h.name)), handle: h, mine: s.mine, key: s.key });
    else if (s.otz) { const d = await fxOtzDirs(h); roots.push({ name: uniq(d.books.name === 'אוצריא' ? 'אוצריא' : d.books.name), handle: d.books, mine: false, key: s.key, otzBase: d.links }); }
  }
  return roots;
}
function fxPlaces(){ return FX.dirs.concat(FIXED.map(s => FX.handles[s.key]).filter(Boolean)); }
function fxOpened(){} // the desktop program adds its own steps here
async function fxStart(){
  await fxLoad();
  const places = fxPlaces();
  if (!places.length) { fxSetup(); return; }
  const need = []; for (const h of places) if (!(await fxPerm(h, false))) need.push(h);
  if (need.length) { fxWelcomeBack(need); return; }
  await fxOpenLibrary(); fxOpened();
}
function fxWelcomeBack(need){
  $('#view').innerHTML = `<div id="welcome"><div style="display:flex;gap:16px;align-items:center">${LOGO_IMG('72px')}<div><h1>@@APP_NAME@@</h1><div style="color:var(--muted)">הספרייה שלך</div></div></div>
   <p>הדפדפן מבקש אישור לקרוא את מקומות הספרייה. לחיצה אחת פותחת את כולם:</p>
   <ul>${need.map(h => `<li>${h.kind === 'file' ? '' : ''} ${esc(h.name)}</li>`).join('')}</ul>
   <button class="big" id="fxOpen">פתיחת הספרייה</button>
   <div class="notice" style="margin-top:14px">בחלון האישור של הדפדפן בחרו <b>"אפשר בכל ביקור"</b> (Allow on every visit) אם האפשרות מופיעה – ואז התוכנה תיפתח מעכשיו ישר לספרייה, בלי לשאול.</div>
   <p><a href="#" id="fxSet">שינוי מקומות הספרייה</a></p></div>`;
  $('#fxOpen').onclick = async () => { for (const h of need) await fxPerm(h, true); await fxOpenLibrary(); fxOpened(); };
  $('#fxSet').onclick = e => { e.preventDefault(); fxSetup(); };
}
// the first screen of a new installation, and later "מקומות הספרייה": the user's folders and (optionally) Otzaria
function fxSetup(){
  const first = !LIB.ready;
  const dirRows = FX.dirs.map((h, i) => `<tr><td><b>${esc(h.name)}</b>${h.path ? `<br><small><bdi dir="ltr">${esc(h.path)}</bdi></small>` : ''}</td><td><button class="pbtn" data-fxrm="${i}">הסרה</button></td></tr>`).join('');
  const otzRows = FIXED.map(s => { const h = FX.handles[s.key]; return `<tr><td>${s.kind === 'file' ? '' : ''} <b>${esc(s.label)}</b><br><small>${h ? `<bdi dir="ltr">${esc(fxWhere(h))}</bdi>` : esc(s.hint)}</small></td><td>${h ? `<button class="pbtn" data-fx="${s.key}">שינוי</button> <button class="pbtn" data-fxoff="${s.key}">הסרה</button>` : `<button class="pbtn" data-fx="${s.key}">בחירה</button>`}</td></tr>`; }).join('');
  $('#view').innerHTML = `<div id="welcome"><div style="display:flex;gap:16px;align-items:center">${LOGO_IMG('72px')}<div><h1>${first ? 'ברוכים הבאים ל@@APP_NAME@@' : 'מקומות הספרייה'}</h1><div style="color:var(--muted)">בחירת התיקיות שבהן נמצאים הספרים שלך</div></div></div>
   <p>התוכנה מציגה את הספרים והמסמכים <b>מהמחשב שלך</b>: קובצי טקסט, Word ו־PDF. בחרו תיקייה אחת או יותר; אפשר להוסיף ולהסיר תיקיות בכל עת.</p>
   <div class="notice">התוכנה רק <b>קוראת</b> מהתיקיות – היא לא משנה, לא מוחקת ולא מזיזה שום קובץ.</div>
   <h3>התיקיות שלי</h3>
   <table class="links" id="fxDirs">${dirRows || '<tr><td style="color:var(--muted)">עוד לא נבחרה תיקייה</td></tr>'}</table>
   <div class="row"><button class="big ${FX.dirs.length ? 'sec' : ''}" id="fxAdd">הוספת תיקייה</button></div>
   <h3>ספריית אוצריא <small style="font-weight:normal;color:var(--muted)">(לא חובה)</small></h3>
   <p style="font-size:13px;color:var(--muted);margin:0 0 6px">מי שתוכנת אוצריא מותקנת אצלו יכול לצרף את הספרים שלה ואת הקישורים בין הספרים.</p>
   <table class="links">${otzRows}</table>
   <div class="row" style="margin-top:14px"><button class="big" id="fxGo" ${fxPlaces().length ? '' : 'disabled'}>פתיחת הספרייה</button></div></div>`;
  $('#fxAdd').onclick = async () => { if (await fxAddDir()) fxSetup(); };
  $$('[data-fxrm]').forEach(b => b.onclick = async () => { await fxRemoveDir(+b.dataset.fxrm); fxSetup(); });
  $$('[data-fx]').forEach(b => b.onclick = async () => { if (await fxPick(FIXED.find(s => s.key === b.dataset.fx))) fxSetup(); });
  $$('[data-fxoff]').forEach(b => b.onclick = async () => { FX.handles[b.dataset.fxoff] = null; await fxSave(); fxSetup(); });
  $('#fxGo').onclick = async () => { CACHE.clear(); await fxOpenLibrary(); fxOpened(); };
  fxSetupExtras();
}
function fxSetupExtras(){} // the desktop program adds its own buttons here
async function fxPick(s){
  const h = await fxPickFixed(s); if (!h) return;
  if (s.kind === 'file') { try { toast('בודק את המאגר…'); await otzdbOpen(dbRootName(h.name), await h.getFile()); } catch(e) { toast('לא ניתן לפתוח את המאגר: ' + (e.message || e), 7000); return; } }
  FX.handles[s.key] = h; await fxSave();
  return true;
}
async function fxOpenLibrary(){
  LIB.roots = await fxRoots();
  const ok = []; for (const r of LIB.roots) if (await fxPerm(r.handle, false)) ok.push(r);
  LIB.roots = ok;
  if (!LIB.roots.length) { fxSetup(); return; }
  if ((await addedFiles()).length && !LIB.roots.some(r => r.idb)) LIB.roots.push({ name: ADDED_ROOT, idb: true, mine: true });
  // Otzaria links (commentaries ↔ sources) are read once from the Otzaria folder
  const oz = LIB.roots.find(r => r.otzBase);
  // (in the desktop program the links come from the program itself: see otzLoadSaved there)
  if (oz && !(typeof DESK !== 'undefined' && DESK)) { await IDB.set('otzDir', oz.otzBase); const saved = await IDB.get('otzLinks'); if (!saved || !saved.pairs) setTimeout(async () => { try { await otzBuildFromFiles(await otzFilesFromHandle(oz.otzBase)); if (OTZ.ready) otzApply(); } catch(e) { console.warn('otz links', e); } }, 4000); }
  await scanLibrary(); afterScan(); fxStartInbox();
}
// the buttons of "תיקיות הספרייה" (add a folder, add an Otzaria db, remove) work on the same list
addRoot = async function(){ if (await fxAddDir()) { CACHE.clear(); await fxOpenLibrary(); } };
addDbRoot = async function(){ if (await fxPick(FIXED.find(s => s.key === 'otzdb'))) { CACHE.clear(); await fxOpenLibrary(); } };
async function removeRoot(r){
  if (!r) return;
  if (r.key) FX.handles[r.key] = null;
  else if (r.extra) { const i = FX.dirs.indexOf(r.handle); if (i >= 0) await fxRemoveDir(i); }
  else { LIB.roots = LIB.roots.filter(x => x !== r); CACHE.clear(); await scanLibrary(); afterScan(); return; } // a folder loaded for this session only
  await fxSave(); CACHE.clear(); await fxOpenLibrary();
}
// --- inbox: new files are picked up by themselves ---
async function fxInboxHandle(){
  for (const r of LIB.roots) {
    if (!r.inbox || !r.handle) continue;
    try { return { root: r, h: await r.handle.getDirectoryHandle(r.inbox) }; } catch(e) {}
  }
  return null;
}
async function fxInboxTick(force){
  if (FX.busy || !LIB.ready) return;
  const ib = FX.inbox || (FX.inbox = await fxInboxHandle()); if (!ib) return;
  FX.busy = true;
  try {
    const sig = (await folderSig(ib.h, ib.root.name + '/' + ib.root.inbox, [])).sort().join('\n');
    if (FX.inboxSig != null && sig !== FX.inboxSig) {
      const before = new Set(LIB.files.map(f => f.path));
      ib.root.raw = null; // re-read only this folder
      CACHE.clear(); await scanLibrary({ keepRaw: true }); afterScanQuiet();
      const added = LIB.files.filter(f => f.supported && !before.has(f.path));
      toast(added.length ? `נקלטו ${added.length} קבצים חדשים: ${added.slice(0, 3).map(f => f.title).join(', ')}${added.length > 3 ? '…' : ''}` : 'תיקיית הקליטה עודכנה', 6000);
      if (!INDEX.building) buildIndex(true);
      if (ST.bookId == null && location.hash.length < 2) renderHome();
    }
    FX.inboxSig = sig;
  } catch(e) { console.warn('inbox', e); FX.inbox = null; }
  FX.busy = false;
}
function fxStartInbox(){
  clearInterval(FX.timer); FX.inbox = null; FX.inboxSig = null;
  if (typeof isMainWin === 'function' && !isMainWin()) return; // the main window takes in the inbox's files
  fxInboxTick(); FX.timer = setInterval(fxInboxTick, 15000);
  if (!fxStartInbox.focus) { fxStartInbox.focus = true; window.addEventListener('focus', () => fxInboxTick()); }
}

