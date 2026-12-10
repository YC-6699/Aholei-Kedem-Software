/* =====================================================================
   המאגר הקבוע: התיקיות של ישי + תיקיית קליטה + אוצריא (תיקייה ומאגר db)
   הדפדפן מבקש אישור פעם אחת לכל מקום; אחר כך הכל נפתח לבד
   ===================================================================== */
const FIXED = [
  { key: 'mine1', label: 'מכון תורת הגאונים', name: 'מכון תורת הגאונים', path: 'C:\\Users\\ישי\\Documents\\מכון תורת הגאונים', kind: 'dir', mine: true, start: 'documents' },
  { key: 'mine2', label: 'ספרי גאונים וראשונים', name: 'ספרי גאונים וראשונים', path: 'C:\\Users\\ישי\\Documents\\ספרי גאונים וראשונים', kind: 'dir', mine: true, start: 'documents' },
  { key: 'mine3', label: 'תוכנת אהלי קדם (כולל תיקיית הקליטה "קבצים חדשים")', name: 'תוכנת אהלי קדם', path: 'C:\\Users\\ישי\\Documents\\תוכנת אהלי קדם', kind: 'dir', mine: true, start: 'documents', inbox: 'קבצים חדשים' },
  { key: 'otz', label: 'אוצריא – הספרייה הרשמית', name: 'otzaria_latest', alt: ['Otzaria', 'אוצריא'], path: 'C:\\Otzaria\\otzaria_latest', kind: 'dir', mine: false, otz: true },
  { key: 'otzdb', label: 'אוצריא – מאגר הספרים הלא־רשמי', name: 'otzarya-unofficial-books.db', path: 'C:\\Users\\ישי\\Desktop\\otzarya-unofficial-books.db', kind: 'file', mine: false, start: 'desktop', otz: true },
];
const FX = { handles: {}, inbox: null, inboxSig: null, timer: null };
const JUNK = /^(~\$|~WRL|\.)|\.tmp$|^install-log\.txt$|^desktop\.ini$/i;
async function fxLoad(){ FX.handles = (await IDB.get('fixed')) || {}; return FX.handles; }
async function fxSave(){ await IDB.set('fixed', FX.handles); }
async function fxPerm(h, ask){
  try { if ((await h.queryPermission({ mode: 'read' })) === 'granted') return true; if (!ask) return false; return (await h.requestPermission({ mode: 'read' })) === 'granted'; } catch(e) { return false; }
}
// the Otzaria handle may be C:\Otzaria, otzaria_latest or its "אוצריא" folder: find the books folder and the links folder
async function fxOtzDirs(h){
  let base = h;
  try { base = await h.getDirectoryHandle('otzaria_latest'); } catch(e) {}
  let books = null; try { books = await base.getDirectoryHandle('אוצריא'); } catch(e) {}
  if (!books && h.name === 'אוצריא') books = h;
  return { books: books || base, links: base };
}
async function fxRoots(){
  const roots = [];
  for (const s of FIXED) {
    const h = FX.handles[s.key]; if (!h) continue;
    if (s.kind === 'file') roots.push({ name: dbRootName(h.name), handle: h, mine: s.mine, key: s.key });
    else if (s.otz) { const d = await fxOtzDirs(h); roots.push({ name: d.books.name === 'אוצריא' ? 'אוצריא' : d.books.name, handle: d.books, mine: false, key: s.key, otzBase: d.links }); }
    else roots.push({ name: h.name, handle: h, mine: s.mine, key: s.key, inbox: s.inbox });
  }
  // extra folders the user added by hand stay in the library too
  for (const h of (await IDB.get('roots')) || []) {
    const nm = h.kind === 'file' ? dbRootName(h.name) : h.name;
    if (!roots.some(r => r.name === nm) && await fxPerm(h, false)) roots.push({ name: nm, handle: h, mine: true, extra: true });
  }
  return roots;
}
async function fxStart(){
  await fxLoad();
  const have = FIXED.filter(s => FX.handles[s.key]);
  const missing = FIXED.filter(s => !FX.handles[s.key]);
  if (!have.length) { fxSetup(); return; }
  const ok = []; for (const s of have) if (await fxPerm(FX.handles[s.key], false)) ok.push(s);
  if (ok.length < have.length) { fxWelcomeBack(have.filter(s => !ok.includes(s)), missing); return; }
  await fxOpenLibrary();
  if (missing.length) toast(`${missing.length} מקומות במאגר הקבוע עוד לא נבחרו (⚙ ספרייה ← המאגר הקבוע)`, 6000);
}
function fxWelcomeBack(need, missing){
  $('#view').innerHTML = `<div id="welcome"><div style="display:flex;gap:16px;align-items:center">${LOGO_IMG('72px')}<div><h1>אהלי קדם</h1><div style="color:var(--muted)">הספרייה הקבועה שלך</div></div></div>
   <p>הדפדפן מבקש אישור לקרוא את מקומות הספרייה. לחיצה אחת פותחת את כולם:</p>
   <ul>${need.map(s => `<li>${s.kind === 'file' ? '🗄' : '📁'} ${esc(s.label)}</li>`).join('')}</ul>
   <button class="big" id="fxOpen">📚 פתיחת הספרייה</button>
   <div class="notice" style="margin-top:14px">💡 בחלון האישור של הדפדפן בחרו <b>"אפשר בכל ביקור"</b> (Allow on every visit) אם האפשרות מופיעה – ואז התוכנה תיפתח מעכשיו ישר לספרייה, בלי לשאול.</div>
   ${missing.length ? `<p><a href="#" id="fxSet">⚙ השלמת הגדרת המאגר (${missing.length} מקומות עוד לא נבחרו)</a></p>` : ''}</div>`;
  $('#fxOpen').onclick = async () => {
    for (const s of need) await fxPerm(FX.handles[s.key], true);
    await fxOpenLibrary();
  };
  if ($('#fxSet')) $('#fxSet').onclick = e => { e.preventDefault(); fxSetup(); };
}
function fxSetup(){
  const rows = FIXED.map(s => { const h = FX.handles[s.key]; return `<tr><td>${s.kind === 'file' ? '🗄' : '📁'} <b>${esc(s.label)}</b><br><small><bdi dir="ltr">${esc(s.path)}</bdi></small> <a href="#" data-copy="${esc(s.path)}" title="העתקת הנתיב">📋</a></td><td>${h ? '✔ נבחר' : '—'}</td><td><button class="pbtn ${h ? '' : 'pri'}" data-fx="${s.key}">${h ? 'שינוי' : 'בחירה'}</button></td></tr>`; }).join('');
  $('#view').innerHTML = `<div id="welcome"><h1>הגדרת המאגר הקבוע</h1>
   <p>אלה המקומות שהתוכנה תציג תמיד. הדפדפן לא מרשה לדף לפתוח תיקייה לפי נתיב בלבד, ולכן צריך לבחור כל מקום <b>פעם אחת</b>. מעכשיו התוכנה זוכרת אותם, ודף הבית יציג את הספרייה ישירות.</p>
   <div class="notice">טיפ: לחצו 📋 ליד הנתיב, ובחלון הבחירה הדביקו אותו (Ctrl+V) בשורת הכתובת למעלה ולחצו Enter. התוכנה רק <b>קוראת</b> מהתיקיות – היא לא משנה, לא מוחקת ולא מזיזה שום קובץ.</div>
   <table class="links">${rows}</table>
   <div class="row" style="margin-top:12px"><button class="big" id="fxGo" ${FIXED.some(s => FX.handles[s.key]) ? '' : 'disabled'}>📚 פתיחת הספרייה</button></div></div>`;
  $$('[data-copy]').forEach(a => a.onclick = async e => { e.preventDefault(); try { await navigator.clipboard.writeText(a.dataset.copy); toast('הנתיב הועתק – הדביקו אותו בחלון הבחירה'); } catch(err) { prompt('העתיקו את הנתיב:', a.dataset.copy); } });
  $$('[data-fx]').forEach(b => b.onclick = () => fxPick(FIXED.find(s => s.key === b.dataset.fx)));
  $('#fxGo').onclick = () => fxOpenLibrary();
}
async function fxPick(s){
  let h;
  try {
    if (s.kind === 'file') [h] = await window.showOpenFilePicker({ id: 'ok-' + s.key, startIn: s.start || 'desktop', types: [{ description: 'מאגר ספרים של אוצריא', accept: { 'application/octet-stream': ['.db'] } }] });
    else h = await window.showDirectoryPicker({ id: 'ok-' + s.key, mode: 'read', startIn: s.start || 'documents' });
  } catch(e) { if (e.name !== 'AbortError') toast('הדפדפן לא איפשר את הבחירה: ' + e.message, 6000); return; }
  if (!h) return;
  const okName = h.name === s.name || (s.alt || []).includes(h.name);
  if (!okName && !confirm(`נבחר "${h.name}", אבל המקום המוגדר הוא "${s.name}".\nלהשתמש בבחירה בכל זאת?`)) return;
  if (s.kind === 'file') { try { toast('בודק את המאגר…'); await otzdbOpen(dbRootName(h.name), await h.getFile()); } catch(e) { toast('לא ניתן לפתוח את המאגר: ' + (e.message || e), 7000); return; } }
  FX.handles[s.key] = h; await fxSave();
  fxSetup();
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
// --- inbox: new files are picked up by themselves ---
async function fxInboxHandle(){
  const r = LIB.roots.find(x => x.inbox && x.handle); if (!r) return null;
  try { return { root: r, h: await r.handle.getDirectoryHandle(r.inbox) }; } catch(e) { return null; }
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
  fxInboxTick(); FX.timer = setInterval(fxInboxTick, 15000);
  window.addEventListener('focus', () => fxInboxTick());
}

