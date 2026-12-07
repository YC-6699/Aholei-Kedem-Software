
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

/* =====================================================================
   דף הבית: עיון לפי סדר הדורות
   ===================================================================== */
const HOME_SECTIONS = [
  { id: 'mikra', name: 'מקרא', icon: '📜', desc: 'תורה, נביאים וכתובים' },
  { id: 'targum', name: 'תרגומים', icon: '🔤', desc: 'אונקלוס, יונתן ותפסירים' },
  { id: 'bayit2', name: 'ספרות בית שני', icon: '🏛', desc: 'חיצוניים, קומראן, פילון ויוספוס' },
  { id: 'mishna', name: 'משנה ותוספתא', icon: '📘', desc: 'התנאים' },
  { id: 'midrashH', name: 'מדרשי הלכה', icon: '📗', desc: 'מכילתא, ספרא, ספרי' },
  { id: 'talmud', name: 'תלמודים', icon: '📚', desc: 'בבלי וירושלמי' },
  { id: 'midrash', name: 'מדרשי אגדה', icon: '📙', desc: 'רבות, תנחומא וילקוטים' },
  { id: 'geonim', name: 'גאונים', icon: '🕎', desc: 'ספרות הגאונים ובית מדרשם' },
  { id: 'rishonim', name: 'ראשונים', icon: '🖋', desc: 'עד דור הגירוש' },
  { id: 'acharonim', name: 'אחרונים', icon: '📖', desc: 'מדור הגירוש ואילך' },
  { id: 'modern', name: 'מחברי זמננו ומחקר', icon: '🔬', desc: 'מהדורות, מחקרים ומאמרים' },
  { topic: true, id: 'machon', name: 'מכון תורת הגאונים', icon: '🏛', desc: 'התיקייה כפי שהיא' },
  { topic: true, id: 'parshanut', name: 'פרשנות המקרא', icon: '✒' },
  { topic: true, id: 'shas', name: 'מפרשי התלמוד', icon: '✒' },
  { topic: true, id: 'halacha', name: 'הלכה ושו״ת', icon: '⚖' },
  { topic: true, id: 'machshava', name: 'מחשבה ומוסר', icon: '💡' },
  { topic: true, id: 'kabbala', name: 'קבלה וחסידות', icon: '✡' },
  { topic: true, id: 'tefila', name: 'תפילה ופיוט', icon: '🎼' },
  { topic: true, id: 'milonim', name: 'מילונים ודקדוק', icon: '🔠' },
  { topic: true, id: 'teudot', name: 'תעודות ואיגרות', icon: '✉' },
  { topic: true, id: 'yafa', name: 'ספרות יפה ושירה', icon: '🌿' },
  { topic: true, id: 'klali', name: 'כללי', icon: '🗂' },
];
const CAT2SEC = { 'מקרא': 'mikra', 'תרגומים': 'targum', 'בית שני': 'bayit2', 'משנה': 'mishna', 'תוספתא': 'mishna', 'מדרשי הלכה': 'midrashH', 'תלמוד בבלי': 'talmud', 'תלמוד ירושלמי': 'talmud', 'מדרשי אגדה': 'midrash', 'ספרות הגאונים': 'geonim', 'ספרות מחקר': 'modern', 'מכון תורת הגאונים': 'machon' };
const CAT2TOPIC = { 'מפרשי המקרא': 'parshanut', 'מפרשי התלמוד': 'shas', 'הלכה': 'halacha', 'שו״ת': 'halacha', 'מחשבה ומוסר': 'machshava', 'קבלה וחסידות': 'kabbala', 'תפילה ופיוט': 'tefila', 'מילונים ודקדוק': 'milonim', 'תעודות, איגרות והיסטוריה': 'teudot', 'ספרות יפה ושירה': 'yafa', 'ערבית־יהודית': 'geonim', 'כללי': 'klali' };
const ERA2SEC = { 'גאונים': 'geonim', 'ראשונים': 'rishonim', 'אחרונים': 'acharonim', 'מחברי זמננו': 'modern', 'מדרשים': 'midrash', 'תרגומים': 'targum' };
function homeSectionOf(f){
  if (f._sec) return f._sec;
  const c = categoryOf(f);
  if (CAT2SEC[c]) return (f._sec = CAT2SEC[c]);
  const d = dateInfo(f); const era = d && d.y1 != null ? eraOf(d, f) : (f.role === 'trans' ? 'תרגומים' : null);
  if (era && ERA2SEC[era]) return (f._sec = ERA2SEC[era]);
  return (f._sec = CAT2TOPIC[c] || 'klali');
}
function homeCounts(){
  const n = {}; for (const f of LIB.files) if (f.supported) { const s = homeSectionOf(f); n[s] = (n[s] || 0) + 1; }
  return n;
}
function homeTilesHtml(){
  const n = homeCounts();
  const tile = s => `<a class="htile" href="#sec=${s.id}"><span class="hti">${s.icon}</span><span class="htn">${esc(s.name)}</span><span class="htc">${(n[s.id] || 0).toLocaleString()} ספרים</span>${s.desc ? `<span class="htd">${esc(s.desc)}</span>` : ''}</a>`;
  const chrono = HOME_SECTIONS.filter(s => !s.topic && n[s.id]), topic = HOME_SECTIONS.filter(s => s.topic && n[s.id]);
  return `<h3>עיון לפי סדר הדורות</h3><div class="htiles chrono">${chrono.map((s, i) => tile(s) + (i < chrono.length - 1 ? '<span class="harrow" aria-hidden="true">←</span>' : '')).join('')}</div>
    ${topic.length ? `<h3>לפי נושא</h3><div class="htiles">${topic.map(tile).join('')}</div>` : ''}`;
}
function renderSection(id){
  const s = HOME_SECTIONS.find(x => x.id === id); if (!s) { renderHome(); return; }
  const list = LIB.files.filter(f => f.supported && homeSectionOf(f) === id);
  const groupOf = id === 'machon' ? (f => f.dirs.slice(1).join(' › ') || 'מכון תורת הגאונים') : categoryOf;
  const byCat = new Map(); for (const f of list) { const c = groupOf(f); if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(f); }
  const order = catOrder().map(c => c.name);
  const cats = [...byCat.keys()].sort((a, b) => id === 'machon' ? a.localeCompare(b, 'he') : order.indexOf(a) - order.indexOf(b));
  const draw = q => {
    const nq = norm(q || '');
    $('#secBody').innerHTML = cats.map(c => {
      const fs = byCat.get(c).filter(f => !nq || norm(f.title + ' ' + f.name + ' ' + authorOf(f) + ' ' + f.dirs.join(' ')).includes(nq)).sort((a, b) => chronoKey(a) - chronoKey(b) || a.title.localeCompare(b.title, 'he'));
      if (!fs.length) return '';
      return `<section class="lpcat"><h3>${esc(c)} <small>(${fs.length.toLocaleString()})</small></h3><div class="seclist">${fs.slice(0, 600).map(f => `<a href="#p=${encodeURIComponent(f.path)}" class="secb" title="${esc(f.path)}">${f.mine ? '' : '<small class="srcb" title="מאוצריא">א</small> '}${esc(f.title)} ${f.role !== 'version' && authorOf(f) ? `<small>· ${esc(authorOf(f))}</small>` : ''} ${dateBadge(f)}</a>`).join('')}${fs.length > 600 ? `<div class="empty">ועוד ${fs.length - 600} – צמצמו בעזרת הסינון</div>` : ''}</div></section>`;
    }).join('') || '<div class="empty">אין ספרים</div>';
  };
  $('#view').innerHTML = `<div class="libpage"><div class="lphead"><h2>${s.icon} ${esc(s.name)}</h2><input id="secq" class="sbig" placeholder="סינון לפי שם, מחבר או תיקייה…" style="min-width:300px"><a href="#" id="secHome">← לדף הבית</a></div><div id="secBody"></div></div>`;
  draw('');
  $('#secq').oninput = e => draw(e.target.value);
  $('#secHome').onclick = e => { e.preventDefault(); go({}); };
}
(function(){
  const st = document.createElement('style');
  st.textContent = `.htiles{display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;margin:6px 0 14px}
.htile{display:flex;flex-direction:column;gap:2px;min-width:132px;max-width:170px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink);text-decoration:none;box-shadow:0 1px 2px rgba(0,0,0,.05)}
.htile:hover{border-color:var(--gold);box-shadow:0 3px 10px rgba(0,0,0,.1)}
.hti{font-size:22px}.htn{font-family:var(--font);font-size:19px;font-weight:bold;color:var(--accent)}.htc{font-size:12px;color:var(--accent2)}.htd{font-size:11px;color:var(--muted)}
.harrow{align-self:center;color:var(--gold);font-size:18px}
.seclist{columns:3 260px;column-gap:24px}.secb{display:block;padding:3px 0;break-inside:avoid;color:var(--ink);text-decoration:none}.secb:hover{color:var(--accent)}
.srcb{display:inline-block;width:16px;height:16px;border-radius:50%;background:var(--line);color:var(--muted);text-align:center;line-height:16px;font-size:10px}
.dupg{border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:8px 0;background:var(--paper)}
.dupg .di{display:flex;gap:8px;align-items:baseline;padding:2px 0}.dupg .di small{color:var(--muted)}
.dupg .keep{color:var(--accent2);font-weight:bold}`;
  document.head.appendChild(st);
})();

/* =====================================================================
   ניקוי כפולים – רק בתוך התוכנה. שום קובץ במחשב לא משתנה.
   עדיפות: קבצים של ישי > אוצריא (תיקייה) > מאגר אוצריא; טקסט > PDF
   ===================================================================== */
const DUP = { running: false, stop: false, groups: [] };
const DUP_NOISE = new Set(['טקסט', 'מתוקן', 'מתוקנת', 'סופי', 'סופית', 'העתקה', 'עותק', 'חדש', 'חדשה', 'קובץ', 'גרסה', 'גירסה', 'copy', 'final', 'new', 'docx', 'pdf', 'txt']);
function dupTitleToks(f){
  const t = String(f.title || f.name).replace(/\(([^)]*)\)|\[([^\]]*)\]/g, ' ');
  const toks = norm(t).split(' ').filter(w => w && !DUP_NOISE.has(w));
  return toks.map(w => w.length > 3 && /^[ולבה]/.test(w) ? w.slice(1) : w).map(w => w.length > 2 ? w[0] + w.slice(1).replace(/[וי]/g, '') : w);
}
function dupRank(f){ // lower is better
  const src = f.mine ? 0 : (f.db ? 2 : 1);
  const txt = f.ext === 'pdf' ? 1 : 0;
  return [src, txt, -(f.size || 0)];
}
const rankCmp = (a, b) => { const x = dupRank(a), y = dupRank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return a.path.localeCompare(b.path); };
function dupShingles(text){
  const words = stripTags(text).split(/[^א-תa-zA-Z0-9]+/).filter(w => w.length > 1).slice(0, 60000).map(w => looseW(normW(w)));
  const set = new Set();
  for (let i = 0; i + 3 <= words.length; i++) { const h = fnv(words[i] + ' ' + words[i + 1] + ' ' + words[i + 2], 2166136261); if ((h & 7) === 0) set.add(h); }
  return { set, n: words.length };
}
function dupSim(a, b){ if (!a.set.size || !b.set.size) return 0; let k = 0; const [s, l] = a.set.size < b.set.size ? [a.set, b.set] : [b.set, a.set]; for (const h of s) if (l.has(h)) k++; return k / s.size; }
async function dupHash(f){ // quick fingerprint of identical files: start + end
  const file = await f.getFile(); const a = await file.slice(0, 262144).arrayBuffer(); const b = await file.slice(Math.max(0, file.size - 65536)).arrayBuffer();
  const buf = new Uint8Array(a.byteLength + b.byteLength); buf.set(new Uint8Array(a)); buf.set(new Uint8Array(b), a.byteLength);
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', buf)); return file.size + ':' + [...d].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function dupFind(onProg){
  // the scan works on everything, including files that are hidden now
  const all = (LIB.allFiles || LIB.files).filter(f => f.supported);
  const parent = new Map(); const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const unite = (a, b, why) => { for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); reasons.set(a.path + '\u0001' + b.path, why); };
  const reasons = new Map();
  // 1) identical files (same size and same fingerprint)
  const bySize = new Map(); for (const f of all) if (!f.db && f.size > 1024) { if (!bySize.has(f.size)) bySize.set(f.size, []); bySize.get(f.size).push(f); }
  let k = 0; const same = [...bySize.values()].filter(a => a.length > 1);
  for (const arr of same) {
    if (DUP.stop) break;
    const byH = new Map(); for (const f of arr) { try { const h = await dupHash(f); if (!byH.has(h)) byH.set(h, []); byH.get(h).push(f); } catch(e) {} }
    for (const g of byH.values()) for (let i = 1; i < g.length; i++) unite(g[0], g[i], { kind: 'same', sim: 1 });
    onProg(`בודק קבצים זהים… ${++k}/${same.length}`); await maybeYield();
  }
  // 2) similar titles, confirmed by comparing the text
  const toks = new Map(); const df = new Map();
  for (const f of all) { const t = [...new Set(dupTitleToks(f))]; toks.set(f, t); for (const w of t) df.set(w, (df.get(w) || 0) + 1); }
  const inv = new Map(); for (const f of all) for (const w of toks.get(f)) if (w.length > 1 && df.get(w) <= 400) { if (!inv.has(w)) inv.set(w, []); inv.get(w).push(f); }
  const pairs = new Map();
  for (const f of all) {
    const tf = toks.get(f); if (!tf.length) continue;
    const cnt = new Map(); for (const w of tf) for (const g of inv.get(w) || []) if (g !== f && g.path > f.path) cnt.set(g, (cnt.get(g) || 0) + 1);
    for (const [g, c] of cnt) { const tg = toks.get(g); const jac = c / (new Set([...tf, ...tg]).size); if (jac >= 0.75 && !((f.role === 'comm' || f.role === 'trans') && f.target === g.id) && !((g.role === 'comm' || g.role === 'trans') && g.target === f.id)) pairs.set(f.path + '\u0001' + g.path, [f, g, jac]); }
  }
  // PDFs are compared only if their text was already extracted (by the index); otherwise the title decides and the group is left for review
  const SH = new Map(); const sh = async f => { if (SH.has(f.path)) return SH.get(f.path); let r = null; try { if (f.ext !== 'pdf') r = dupShingles(await getBookText(f)); else { const rec = await IDB.getFrom('conv', f.path); if (rec && rec.ck === CONV_VER + '|' + f.size + '|' + f.mtime) r = dupShingles(rec.t); } } catch(e) {} SH.set(f.path, r); if (SH.size > 400) SH.delete(SH.keys().next().value); return r; };
  k = 0; const pl = [...pairs.values()];
  for (const [f, g, jac] of pl) {
    if (DUP.stop) break;
    if (++k % 5 === 0) { onProg(`משווה טקסטים של ספרים בעלי שם דומה… ${k}/${pl.length}`); await maybeYield(); }
    if (parent.has(f) && parent.has(g) && find(f) === find(g)) continue;
    const [a, b] = [await sh(f), await sh(g)];
    if (a && b && a.n > 50 && b.n > 50) { const s = dupSim(a, b); if (s >= 0.5) unite(f, g, { kind: 'text', sim: s }); }
    else unite(f, g, { kind: 'title', sim: jac });
  }
  // groups
  const groups = new Map(); for (const f of parent.keys()) { const r = find(f); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(f); }
  const out = [];
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    items.sort(rankCmp);
    const keep = items[0]; let kind = 'same', sim = 1;
    for (const it of items) for (const o of items) { const r = reasons.get(it.path + '\u0001' + o.path); if (r) { if (r.kind === 'title') kind = 'title'; else if (r.kind === 'text' && kind !== 'title') kind = 'text'; sim = Math.min(sim, r.sim); } }
    // checked by default: identical files, or similar texts where the copy to hide is not one of Yishai's own files.
    // An Otzaria book that Otzaria's commentaries are linked to line by line is not checked: hiding it would move those links onto a text with other line numbers
    const linked = f => !f.mine && ((OTZ.ready && (OTZ.byTgt.has(norm(f.name)) || OTZ.bySrc.has(norm(f.name)))) || LIB.files.some(x => x.target === f.id && x.target != null && !x.mine && (x.role === 'comm' || x.role === 'trans')));
    const hide = items.slice(1).filter(f => kind === 'same' || (kind === 'text' && !f.mine && !linked(f)));
    out.push({ items, keep, kind, sim, hide: new Set(hide.map(f => f.path)), linked: new Set(items.filter(linked).map(f => f.path)) });
  }
  out.sort((a, b) => (a.kind === 'title') - (b.kind === 'title') || b.items.length - a.items.length);
  return out;
}
function renderDups(){
  const hidden = S.dupHidden || {};
  const nh = Object.keys(hidden).length;
  $('#view').innerHTML = `<div class="libpage"><div class="lphead"><h2>🧹 ניקוי כפולים</h2></div>
   <div class="notice">הכלי מסתיר <b>מתוך התוכנה בלבד</b> ספרים שמופיעים פעמיים. <b>שום קובץ במחשב לא נמחק, לא זז ולא משתנה</b>, ואפשר להחזיר כל הסתרה בלחיצה.<br>
   כשיש שני עותקים, נשאר זה שלך ומוסתר זה של אוצריא; בין שני עותקים שלך – נשאר קובץ הטקסט/וורד, ואחריו הגדול יותר. עותקים שלך שאינם זהים לגמרי, וספרים שדומים רק בשמם, <b>לא מסומנים מראש</b> – תחליטו עליהם.</div>
   <div class="row"><button class="pbtn pri" id="dupRun">${DUP.running ? 'עצור' : '🔍 חיפוש כפולים'}</button>${nh ? `<button class="pbtn" id="dupShowH">הספרים המוסתרים (${nh})</button><button class="pbtn" id="dupClearAll">החזרת כל המוסתרים</button>` : ''}</div>
   <div id="dupStat" class="sstat"></div><div id="dupBody"></div></div>`;
  $('#dupRun').onclick = async () => {
    if (DUP.running) { DUP.stop = true; return; }
    DUP.running = true; DUP.stop = false; $('#dupRun').textContent = 'עצור'; SLICE.t = performance.now();
    const t0 = performance.now();
    try { DUP.groups = await dupFind(m => { if ($('#dupStat')) $('#dupStat').textContent = m; }); } catch(e) { console.warn(e); toast('שגיאה בחיפוש הכפולים: ' + e.message); }
    DUP.running = false; if ($('#dupRun')) $('#dupRun').textContent = '🔍 חיפוש כפולים';
    if ($('#dupStat')) $('#dupStat').textContent = `נמצאו ${DUP.groups.length.toLocaleString()} קבוצות של ספרים כפולים · ${((performance.now() - t0) / 1000).toFixed(1)} שנ׳${DUP.stop ? ' · נעצר' : ''}`;
    dupDraw();
  };
  if ($('#dupShowH')) $('#dupShowH').onclick = () => dupDrawHidden();
  if ($('#dupClearAll')) $('#dupClearAll').onclick = async () => { if (!confirm('להחזיר לספרייה את כל הספרים שהוסתרו?')) return; S.dupHidden = {}; save(); await dupApply(); renderDups(); };
  if (DUP.groups.length) dupDraw();
}
const dupSrc = f => f.mine ? 'שלך' : f.db ? 'מאגר אוצריא' : 'אוצריא';
function dupDraw(){
  const label = g => g.kind === 'same' ? 'קבצים זהים' : g.kind === 'text' ? `טקסט דומה (${Math.round(g.sim * 100)}%)` : 'שם דומה בלבד – לבדוק';
  $('#dupBody').innerHTML = (DUP.groups.length ? `<div class="row"><button class="pbtn pri" id="dupApply">הסתרת המסומנים מהתוכנה</button><button class="pbtn" id="dupNone">ביטול כל הסימונים</button></div>` : '') +
    DUP.groups.slice(0, 1500).map((g, gi) => `<div class="dupg"><div><b>${esc(g.keep.title)}</b> <small>· ${label(g)}</small></div>${g.items.map(f => `<label class="di">${f === g.keep ? '<span class="keep" title="העותק שיישאר">✔ נשאר</span>' : `<input type="checkbox" data-g="${gi}" data-p="${esc(f.path)}" ${g.hide.has(f.path) ? 'checked' : ''}> להסתיר`} <span>${esc(f.title)}</span> <small>(${dupSrc(f)} · ${esc(f.ext)} · ${esc(f.path)})</small>${g.linked && g.linked.has(f.path) && f !== g.keep ? ' <small title="פירושים של אוצריא מקושרים לספר הזה שורה־שורה; אם תסתירו אותו, הקישורים יעברו לעותק שלך וייתכן שלא יתאימו">⚠ מקושר לפירושים</small>' : ''} <a href="#p=${encodeURIComponent(f.path)}" target="_self">פתיחה</a></label>`).join('')}</div>`).join('');
  $$('[data-g]').forEach(c => c.onchange = () => { const g = DUP.groups[+c.dataset.g]; c.checked ? g.hide.add(c.dataset.p) : g.hide.delete(c.dataset.p); });
  if ($('#dupNone')) $('#dupNone').onclick = () => { for (const g of DUP.groups) g.hide.clear(); dupDraw(); };
  if ($('#dupApply')) $('#dupApply').onclick = async () => {
    S.dupHidden = S.dupHidden || {}; let n = 0;
    for (const g of DUP.groups) for (const p of g.hide) { S.dupHidden[p] = g.keep.path; n++; }
    save(); await dupApply(); toast(`הוסתרו ${n.toLocaleString()} ספרים מהתוכנה (הקבצים במחשב לא השתנו)`, 6000); DUP.groups = []; renderDups();
  };
}
function dupDrawHidden(){
  const h = S.dupHidden || {};
  $('#dupBody').innerHTML = `<h3>ספרים מוסתרים</h3>` + Object.entries(h).map(([p, k]) => `<div class="dupg"><div class="di"><button class="pbtn" data-un="${esc(p)}">החזרה</button> <span>${esc(p)}</span> <small>← הוסתר לטובת ${esc(k)}</small></div></div>`).join('');
  $$('[data-un]').forEach(b => b.onclick = async () => { delete S.dupHidden[b.dataset.un]; save(); await dupApply(); dupDrawHidden(); });
}
async function dupApply(){ CACHE.clear(); await scanLibrary({ keepRaw: true }); afterScanQuiet(); QK.idx = null; }
