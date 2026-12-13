/* =====================================================================
   הגרסה השולחנית (Tauri): גישה ישירה לתיקיות ולקבצים מהדיסק,
   בלי בחירת תיקייה ובלי בקשות אישור של הדפדפן
   ===================================================================== */
const DESK = (() => {
  const T = window.__TAURI_INTERNALS__;
  const dev = !T && /[?&]desk=1/.test(location.search); // test mode against the development server
  if (!T && !dev) return null;
  const call0 = T ? (cmd, args) => T.invoke('call', { cmd, args: args || {} })
    : async (cmd, args) => { const r = await fetch('/api/' + cmd, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'שגיאה'); return j; };
  // requests to the program: what the user just asked for goes first. Reading books in the background
  // (for the index) waits its turn and never takes all the window's connections, so a click is answered at once.
  const Q = { n: 0, q: [], last: 0 };
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { Q.last = performance.now(); }, { capture: true, passive: true });
  const fg = () => performance.now() - Q.last < 2500;
  const pump = () => { const max = fg() ? 1 : 3; while (Q.n < max && Q.q.length) { const [fn, res, rej] = Q.q.shift(); Q.n++; Promise.resolve().then(fn).then(res, rej).finally(() => { Q.n--; pump(); }); } };
  setInterval(() => { if (Q.q.length) pump(); }, 400);
  const sched = fn => fg() ? fn() : new Promise((res, rej) => { Q.q.push([fn, res, rej]); pump(); });
  const HEAVY = new Set(['otzdb_book', 'pack_book', 'fs_heads', 'text', 'otz_pairs', 'book_text']);
  const call = (cmd, args) => HEAVY.has(cmd) ? sched(() => call0(cmd, args)) : call0(cmd, args);
  // files that closed the program when they were read: not read again (the program keeps the list)
  const BAD = new Set();
  if (T) T.invoke('call', { cmd: 'bad_files', args: {} }).then(l => (l || []).forEach(x => BAD.add(x))).catch(() => {});
  const badErr = () => new Error('הקובץ הזה גרם בעבר לסגירת התוכנה, ולכן הוא לא נקרא');
  const readRange0 = T ? async (path, start, end) => { if (BAD.has(path)) throw badErr(); const r = await T.invoke('read_bytes', { path, start, end }); return r instanceof ArrayBuffer ? r : new Uint8Array(r).buffer; }
    : async (path, start, end) => { const r = await fetch('/file?path=' + encodeURIComponent(path), { headers: { Range: `bytes=${start}-${end > start ? end - 1 : ''}` } }); return end <= start ? new ArrayBuffer(0) : r.arrayBuffer(); };
  const readRange = (path, start, end) => sched(() => readRange0(path, start, end));
  const sepOf = p => (p.includes('\\') ? '\\' : '/');
  const join = (a, b) => a.replace(/[\\/]+$/, '') + sepOf(a) + b;
  const baseName = p => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop();
  // a file read on demand, part by part (big PDFs are never loaded whole)
  class DBlob {
    constructor(path, start, end, name, mtime){ this.path = path; this.start = start; this.end = end; this.size = end - start; this.name = name; this.lastModified = mtime; this.type = ''; }
    slice(a = 0, b = this.size){ const n = this.size; a = a < 0 ? Math.max(0, n + a) : Math.min(a, n); b = b < 0 ? Math.max(0, n + b) : Math.min(b, n); return new DBlob(this.path, this.start + a, this.start + Math.max(a, b), this.name, this.lastModified); }
    async arrayBuffer(){ return this.size ? readRange(this.path, this.start, this.end) : new ArrayBuffer(0); }
    async text(){ return new TextDecoder().decode(await this.arrayBuffer()); }
  }
  class DFileHandle {
    constructor(path, name, size, mtime){ this.kind = 'file'; this.path = path; this.name = name || baseName(path); this.size = size; this.mtime = mtime; }
    async getFile(){ if (this.size == null) { const s = await call('fs_stat', { path: this.path }); if (!s.exists) throw new DOMException('הקובץ לא נמצא', 'NotFoundError'); this.size = s.size; this.mtime = s.mtime; } return new DBlob(this.path, 0, this.size, this.name, this.mtime); }
    async queryPermission(){ return 'granted'; } async requestPermission(){ return 'granted'; }
  }
  class DDirHandle {
    constructor(path, name){ this.kind = 'directory'; this.path = path; this.name = name || baseName(path); }
    async *entries(){ const list = await call('fs_list', { path: this.path }); for (const e of list) yield [e.name, e.kind === 'directory' ? new DDirHandle(join(this.path, e.name), e.name) : new DFileHandle(join(this.path, e.name), e.name, e.size, e.mtime)]; }
    async getDirectoryHandle(n){ const p = join(this.path, n); const s = await call('fs_stat', { path: p }); if (!s.exists || s.kind !== 'directory') throw new DOMException('לא נמצא', 'NotFoundError'); return new DDirHandle(p, n); }
    async getFileHandle(n){ const p = join(this.path, n); const s = await call('fs_stat', { path: p }); if (!s.exists || s.kind !== 'file') throw new DOMException('לא נמצא', 'NotFoundError'); return new DFileHandle(p, n, s.size, s.mtime); }
    async queryPermission(){ return 'granted'; } async requestPermission(){ return 'granted'; }
  }
  const pick = async (dir, title, exts) => {
    if (T) return T.invoke('plugin:dialog|open', { options: dir ? { directory: true, multiple: false, title } : { directory: false, multiple: false, title, filters: [{ name: title, extensions: exts }] } });
    return prompt(title + ' – נתיב מלא:');
  };
  const saveAs = async (name) => T ? T.invoke('plugin:dialog|save', { options: { defaultPath: name } }) : prompt('שמירה בשם:', '/tmp/' + name);
  const store = { get: k => { try { return JSON.parse(localStorage.getItem('ok-desk-' + k)); } catch(e) { return null; } }, set: (k, v) => localStorage.setItem('ok-desk-' + k, JSON.stringify(v)) };
  return { T, dev, call, readRange, BAD, badErr, DDirHandle, DFileHandle, pick, saveAs, store, join, baseName };
})();

/** Whether this copy of the program is the main window. A work desk opened in another window runs its own copy
    of the page; the work in the background (pack updates, the library's index, the inbox, the update check) is
    done once, by the main window only, so two windows never do it twice or at the same time. */
function isMainWin(){ try { return !WIN.other; } catch(e) { return true; } }
if (DESK) {
  document.documentElement.classList.add('desk');
  // the library places are plain paths kept in the program's settings; nothing is asked twice
  const deskHandle = async p => { try { const st = await DESK.call('fs_stat', { path: p }); if (!st.exists) return null; return st.kind === 'file' ? new DESK.DFileHandle(p, null, st.size, st.mtime) : new DESK.DDirHandle(p); } catch(e) { return null; } };
  fxLoad = async function(){
    let saved = DESK.store.get('fixed') || {}, dirs = DESK.store.get('extra') || [];
    if (!DESK.store.get('places2')) {
      // once, after an upgrade: folders an older version kept under fixed names, or gave to the file search, stay in the library
      for (const k of Object.keys(saved)) if (!FIXED.some(s => s.key === k)) { if (saved[k] && !dirs.includes(saved[k])) dirs.push(saved[k]); delete saved[k]; }
      if (!dirs.length && !DESK.store.get('cleared')) { try { for (const r of (await DESK.call('settings', {})).roots || []) if (r.path && !dirs.includes(r.path)) dirs.push(r.path); } catch(e) {} }
      DESK.store.set('fixed', saved); DESK.store.set('extra', dirs); DESK.store.set('places2', true);
    }
    FX.dirs = []; FX.gone = [];
    for (const p of dirs) { const h = await deskHandle(p); if (h && h.kind === 'directory') FX.dirs.push(h); else FX.gone.push(p); }
    FX.handles = {};
    for (const s of FIXED) {
      // '' = removed by the user; nothing saved = look in the usual place
      const cands = s.key in saved ? (saved[s.key] ? [saved[s.key]] : []) : (DESK.store.get('cleared') ? [] : s.guess || []);
      for (const p of cands) { const h = await deskHandle(p); if (h && (h.kind === 'file') === (s.kind === 'file')) { FX.handles[s.key] = h; break; } }
      if (s.key in saved && !saved[s.key]) FX.handles[s.key] = null;
    }
    return FX.handles;
  };
  fxSave = async function(){
    const o = {}; for (const s of FIXED) if (s.key in FX.handles) o[s.key] = FX.handles[s.key] ? FX.handles[s.key].path : '';
    DESK.store.set('fixed', o);
    // a folder that is not reachable right now (a disconnected drive) is kept
    DESK.store.set('extra', FX.dirs.map(h => h.path).concat(FX.gone || []));
    if (fxPlaces().length) DESK.store.set('cleared', false);
  };
  fxPerm = async function(){ return true; };
  fxPickDir = async function(){ const p = await DESK.pick(true, 'בחירת תיקיית ספרים'); return p ? deskHandle(p) : null; };
  fxPickFixed = async function(s){ const p = await DESK.pick(s.kind === 'dir', 'בחירת ' + s.label, ['db', 'sqlite', 'sqlite3']); return p ? deskHandle(p) : null; };
  const addDir0 = fxAddDir;
  fxAddDir = async function(){
    const n = FX.dirs.length; if (!(await addDir0())) return false;
    deskSearchRoot(FX.dirs[n].path, true); return true;
  };
  const rmDir0 = fxRemoveDir;
  fxRemoveDir = async function(i){ const p = FX.dirs[i] && FX.dirs[i].path; await rmDir0(i); if (p) deskSearchRoot(p, false); };
  fxOpened = function(){
    if (FX.gone && FX.gone.length) toast(`לא נמצאו: ${FX.gone.map(DESK.baseName).join(', ')} (הגדרות ← תיקיות הספרייה)`, 7000);
    if (isMainWin()) { deskSyncSearchRoots(); deskCrashNotice(); }
  };
  fxSetupExtras = function(){
    const w = $('#welcome'); if (!w) return;
    if (FX.gone && FX.gone.length && !$('#welcome.lb')) $('#fxDirs').insertAdjacentHTML('beforeend', FX.gone.map((p, i) => `<tr><td style="color:var(--muted)"><b>${esc(DESK.baseName(p))}</b> – לא נמצאה כרגע<br><small><bdi dir="ltr">${esc(p)}</bdi></small></td><td><button class="pbtn" data-fxgone="${i}">הסרה</button></td></tr>`).join(''));
    $$('[data-fxgone]').forEach(b => b.onclick = async () => { FX.gone.splice(+b.dataset.fxgone, 1); await fxSave(); fxSetup(); });
    // after "מחיקת האינדקס והספרים מהתוכנה": one click brings the places back
    if (DESK.store.get('cleared') && !fxPlaces().length) {
      w.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:10px"><button class="big sec" id="fxRestore">↺ החזרת מקומות הספרייה הקודמים</button></div>`);
      $('#fxRestore').onclick = async () => { DESK.store.set('cleared', false); DESK.store.set('fixed', DESK.store.get('fixedBak') || {}); DESK.store.set('extra', DESK.store.get('extraBak') || []); await fxLoad(); fxSetup(); };
    }
  };
  // Otzaria databases are read by the app itself (SQLite + zstd), not in the page
  otzdbOpen = async function(name, file){
    const path = file.path;
    const sig = file.size + '|' + file.lastModified;
    const cur = OTZDB.get(name);
    if (cur && cur.sig === sig) return cur;
    const info = await DESK.call('otzdb_open', { path });
    const c = { sig, info, w: { terminate(){} }, call: (op, a) => op !== 'book' ? Promise.resolve(null) : DESK.BAD.has('otzdb#' + a.id) ? Promise.reject(DESK.badErr()) : DESK.call('otzdb_book', { path, id: a.id, lines: a.lines }) };
    OTZDB.set(name, c);
    return c;
  };
  // saving files (exports, backups) through a "save as" window
  downloadBlob = async function(content, name){
    const p = await DESK.saveAs(name); if (!p) return;
    const text = typeof content === 'string' ? content : await new Blob([content]).text();
    try { await DESK.call('save_text', { path: p, text }); toast('נשמר: ' + p); } catch(e) { toast('השמירה נכשלה: ' + (e.message || e), 6000); }
  };
}

// if the program was closed in the middle of reading a file, say which file (it is skipped from now on)
async function deskCrashNotice(){
  try {
    const c = await DESK.call('last_crash', {});
    if (!c || !c.items) return;
    console.warn('last crash', JSON.stringify(c));
    const nameOf = it => {
      const f = String(it.item).split('\t');
      const key = f.length > 1 ? f[1] : f[0];
      if (/^otzdb#/.test(key)) return `ספר ממאגר אוצריא (מס' ${key.slice(6)})`;
      if (/^pack#/.test(key)) return `ספר מחבילת הספרים ${DESK.baseName(key.slice(5).replace(/#\d+$/, ''))}`;
      return `"${DESK.baseName(key)}"`;
    };
    let msg;
    if (!c.items.length) msg = 'בפעם הקודמת התוכנה נסגרה באופן לא תקין, בלי שנרשמה סיבה. אם זה קורה שוב, ספרו מתי בדיוק.';
    else {
      const it = c.items.find(x => x.worker !== 'panic') || c.items[0];
      const one = c.items.filter(x => x.worker !== 'panic').length <= 1;
      if (it.worker === 'panic') msg = 'בפעם הקודמת התוכנה נסגרה בגלל תקלה פנימית: ' + String(it.item).replace(/^\[\d+\]\s*/, '').slice(0, 300);
      else if (it.worker === 'otz') msg = `בפעם הקודמת התוכנה נסגרה בזמן קריאת קובץ הקישורים של אוצריא ${nameOf(it)}. הוא לא ייקרא שוב.`;
      else if (it.worker === 'ipc') msg = `בפעם הקודמת התוכנה נסגרה בזמן קריאת ${nameOf(it)}. הקובץ לא ייקרא שוב, כדי שזה לא יחזור.`;
      else msg = one ? `בפעם הקודמת התוכנה נסגרה בזמן קריאת הקובץ ${nameOf(it)} לחיפוש. הוא לא ייקרא שוב (אלא אם ישתנה).`
        : `בפעם הקודמת התוכנה נסגרה בזמן קריאת ${c.items.length} קבצים יחד לחיפוש. הם ייקראו שוב אחד־אחד, וקובץ שיגרום לסגירה ידולג.`;
    }
    deskNotice(msg);
  } catch(e) {}
}
// a notice that stays until it is closed (a toast can be missed)
function deskNotice(msg){
  const d = document.createElement('div');
  d.setAttribute('role', 'alert');
  d.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:99999;max-width:720px;background:#fff8e1;color:#4a3b00;border:1px solid #e0b84a;border-radius:8px;padding:10px 40px 10px 14px;box-shadow:0 4px 18px rgba(0,0,0,.18);font-size:15px;line-height:1.5;direction:rtl';
  d.textContent = '' + msg;
  const x = document.createElement('button'); x.textContent = '✕'; x.title = 'סגירה';
  x.style.cssText = 'position:absolute;top:6px;right:8px;border:0;background:none;font-size:16px;cursor:pointer;color:inherit';
  x.onclick = () => d.remove(); d.appendChild(x); document.body.appendChild(d);
}
/** the real path of a library file on the disk (desktop only) */
function deskPathOf(f){
  if (!DESK || !f) return null;
  const r = LIB.roots.find(x => f.path === x.name || f.path.startsWith(x.name + '/'));
  if (!r || !r.handle || !r.handle.path || r.handle.kind === 'file') return null;
  return f.path.slice(r.name.length).split('/').filter(Boolean).reduce((a, s) => DESK.join(a, s), r.handle.path);
}
async function deskOpen(f, how){
  const p = deskPathOf(f); if (!p) { toast('הקובץ הזה בא ממאגר אוצריא, אין לו קובץ נפרד בדיסק'); return; }
  try { await DESK.call(how, { path: p }); } catch(e) { toast(String(e.message || e), 6000); }
}
// the full-text search window (Word, PDF and every other file in the folders)
async function deskSearchWindow(){
  if (DESK.T) { try { await DESK.T.invoke('open_search'); } catch(e) { toast(String(e)); } }
  else window.open('search.html', 'oksearch');
}
// the search engine looks in the same folders as the library, unless chosen otherwise there
async function deskSyncSearchRoots(){
  try {
    const st = await DESK.call('settings', {});
    if (st.roots && st.roots.length) return;
    st.roots = FX.dirs.map(h => ({ path: h.path, name: h.name }));
    if (st.roots.length) await DESK.call('save_settings', { settings: st });
  } catch(e) { console.warn('search roots', e); }
}
// a folder added to (or removed from) the library is added to (removed from) the file search too
async function deskSearchRoot(path, on){
  try {
    const st = await DESK.call('settings', {});
    const has = (st.roots || []).some(r => r.path === path);
    if (on === has) return;
    st.roots = on ? (st.roots || []).concat([{ path, name: DESK.baseName(path) }]) : st.roots.filter(r => r.path !== path);
    await DESK.call('save_settings', { settings: st });
  } catch(e) { console.warn('search root', e); }
}
if (DESK) {
  (function(){
    const b = document.createElement('button'); b.className = 'tb'; b.id = 'bFileSearch'; b.title = 'חיפוש מלא בכל קובצי Word ו־PDF שבתיקיות'; b.textContent = 'חיפוש בקבצים';
    b.onclick = deskSearchWindow; const s = $('#bSearch'); if (s) s.parentNode.insertBefore(b, s.nextSibling);
    // every file in the folder tree opens: books in the reader, the rest with their own program
    $('#tree').addEventListener('click', e => {
      const fl = e.target.closest('[data-file]'); if (!fl) return;
      const f = LIB.files[+fl.dataset.file];
      if (f && !f.supported && !f.synKey) { e.stopImmediatePropagation(); deskOpen(f, 'open'); }
    }, true);
    // buttons for the original file, in every book's toolbar
    const add = () => {
      const bar = $('#bar'); if (!bar || document.getElementById('bOrig')) return; // (the book's menu may have moved it out of the bar)
      const f = ST.bookId != null ? LIB.files[ST.bookId] : null; if (!f || !deskPathOf(f)) return;
      bar.insertAdjacentHTML('beforeend', `<button class="bt" id="bOrig" title="פתיחת הקובץ המקורי בתוכנה שלו (Word, PDF…)">קובץ מקורי</button><button class="bt" id="bReveal" title="פתיחת התיקייה, עם הקובץ מסומן">מיקום</button>`);
      $('#bOrig').onclick = () => deskOpen(f, f.ext === 'docx' || f.ext === 'doc' || f.ext === 'rtf' ? 'open_word' : 'open');
      $('#bReveal').onclick = () => deskOpen(f, 'reveal');
    };
    new MutationObserver(add).observe(document.body, { childList: true, subtree: true });
  })();
}
// a file chosen in the search window opens here, in the reader (or in its own program if the reader can't show it)
if (DESK) window.__deskOpenPath = async function(diskPath){
  const norm = p => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const d = norm(diskPath);
  for (const r of LIB.roots) {
    if (!r.handle || !r.handle.path || r.handle.kind === 'file') continue;
    const base = norm(r.handle.path);
    if (!d.startsWith(base + '/')) continue;
    const libPath = r.name + diskPath.replace(/\\/g, '/').slice(base.length);
    const f = LIB.byPath.get(libPath);
    if (f && f.supported) { ST.hl = null; go({ p: f.path }); return; }
  }
  try { await DESK.call('open', { path: diskPath }); } catch(e) { toast(String(e.message || e), 6000); }
};
// a whole folder is listed in one call, and the beginnings of the text files (for their titles) in a few calls;
// a file that is only in the cloud or does not answer is skipped instead of stopping the loading
if (DESK) {
  const walk0 = walkHandle;
  walkHandle = async function(dir, prefix, out){
    if (!(dir instanceof DESK.DDirHandle)) return walk0(dir, prefix, out);
    $('#libstat').textContent = `סורק את ${prefix}…`;
    const list = await DESK.call('fs_walk', { path: dir.path });
    const cache = (await IDB.get('titles')) || {};
    const need = [];
    for (const e of list) {
      const p = prefix + '/' + e.p;
      const name = e.p.split('/').pop();
      if (e.p.split('/').some(s => s.startsWith('.'))) continue;
      const sep = dir.path.includes('\\') ? '\\' : '/';
      const disk = dir.path.replace(/[\\/]+$/, '') + sep + e.p.split('/').join(sep);
      const rec = { path: p, name, cloud: e.cloud, getFile: async () => { const b = await new DESK.DFileHandle(disk, name, e.size, e.mtime).getFile(); b.cloud = e.cloud; if (rec.head !== undefined) b.head = rec.head; return b; } };
      out.push(rec);
      if (/\.txt$/i.test(name) && cache[p + '|' + e.size + '|' + e.mtime] === undefined) { if (e.cloud) rec.head = null; else need.push([rec, disk]); }
    }
    for (let i = 0; i < need.length; i += 400) {
      $('#libstat').textContent = `קורא כותרות ${prefix}: ${i}/${need.length}…`;
      const part = need.slice(i, i + 400);
      let heads = [];
      try { heads = await DESK.call('fs_heads', { paths: part.map(x => x[1]), n: 1500 }); } catch(err) { console.warn('heads', err); }
      part.forEach((x, k) => { x[0].head = heads[k] == null ? null : heads[k]; });
    }
  };
  const readTitle0 = readTitle;
  readTitle = async function(file){
    if (file && file.head !== undefined) { const m = (file.head || '').match(/<h1[^>]*>([\s\S]*?)<\/h1>/i); return m ? stripTags(m[1]).trim() : ''; }
    if (file && file.cloud) return '';
    // anything else: give it 6 seconds at most
    return Promise.race([readTitle0(file), new Promise(r => setTimeout(() => r(''), 6000))]);
  };
}
// Otzaria links (desktop): the program keeps them in its own small database (built once, in the
// background). The window gets only a short summary – which book links to which – and the full
// line links only of the books that are opened. Receiving all the links at once froze the window.
if (DESK) {
  IDB.del('kv', 'otzLinks'); // a full copy saved by an older version is too big to read back
  const OTZD = { asked: new Set(), names: null, namesN: -1 };
  const otzDirPath = async () => {
    const r = LIB.roots.find(x => x.otzBase && x.otzBase.path);
    if (r) return r.otzBase.path;
    const d = await IDB.get('otzDir'); return d && d.path ? d.path : null;
  };
  DESK.otzDir = otzDirPath;
  // names of the books in the library, to fetch only links that can be shown
  const libNames = () => {
    if (OTZD.names && OTZD.namesN === LIB.files.length) return OTZD.names;
    const s = new Set(); for (const f of LIB.files) if (f.supported) { s.add(norm(f.name)); s.add(norm(f.title)); }
    OTZD.names = s; OTZD.namesN = LIB.files.length; return s;
  };
  const E32 = new Int32Array(0), E8 = new Uint8Array(0);
  async function otzSummary(path){
    const slow = setTimeout(() => toast('קורא את קישורי אוצריא (בפעם הראשונה זה לוקח כמה דקות; אפשר להמשיך לעבוד)', 8000), 3000);
    let r; try { r = await DESK.call('otz_summary', { path }); } finally { clearTimeout(slow); }
    OTZ.pairs = new Array(r.pairs.length);
    for (let i = 0; i < r.pairs.length; i++) {
      const [src, tgt, n, comm, targ, daf] = r.pairs[i];
      OTZ.pairs[i] = { src, tgt, n, comm, targ, daf, part: true, l1: E32, l2: E32, ty: E8, he: [] };
    }
    OTZ.stat = { files: r.files, links: r.links, t: r.built || Date.now() };
    OTZD.asked.clear();
    otzIndexPairs();
    return r;
  }
  // the full links of every pair that touches this book (as commentary or as base text)
  async function otzEnsure(meta){
    if (!OTZ.ready || S.otzOff || !meta) return;
    if (BOOKENG.otzLines) return; // the engine finds the lines itself (48-map-engine.js)
    const names = libNames(), want = [];
    for (const nm of new Set([norm(meta.name), norm(meta.title)])) {
      for (const p of OTZ.byTgt.get(nm) || []) if (p.part && names.has(p.ns)) want.push(p);
      const m = OTZ.bySrc.get(nm); if (m) for (const p of m.values()) if (p.part && names.has(p.nt)) want.push(p);
    }
    const todo = [...new Set(want)].filter(p => !OTZD.asked.has(p));
    if (!todo.length) return;
    todo.forEach(p => OTZD.asked.add(p));
    const path = await otzDirPath(); if (!path) return;
    for (let i = 0; i < todo.length; i += 40) {
      const part = todo.slice(i, i + 40);
      let res; try { res = await DESK.call('otz_pairs', { path, keys: part.map(p => [p.src, p.tgt]) }); } catch(e) { part.forEach(p => OTZD.asked.delete(p)); console.warn('otz pairs', e); return; }
      res.forEach((x, j) => { const p = part[j]; p.l1 = Int32Array.from(x.l1); p.l2 = Int32Array.from(x.l2); p.ty = Uint8Array.from(x.ty); p.he = x.he; p.part = false; });
      await sleep(0);
    }
    OTZ.valid.clear(); for (const b of CACHE.values()) b.mapCache && b.mapCache.clear();
  }
  otzLoadSaved = async function(){
    const path = await otzDirPath(); if (!path || S.otzOff) return;
    try { await otzSummary(path); } catch(e) { console.warn('otz summary', e); return; }
    if (ST.bookId != null) await otzEnsure(LIB.files[ST.bookId]);
  };
  otzFilesFromHandle0 = async function(dir){ return Object.assign([], { deskDir: dir.path }); };
  otzPick = async function(){
    const p = await DESK.pick(true, 'תיקיית הקישורים של אוצריא'); if (!p) return;
    await IDB.set('otzDir', { path: p });
    await otzBuildFromFiles({ deskDir: p }); openOtzPanel();
  };
  otzRefresh = async function(){
    const p = await otzDirPath(); if (!p) return otzPick();
    await otzBuildFromFiles({ deskDir: p }); openOtzPanel();
  };
  otzBuildFromFiles = async function(list){
    if ($('#otzStat')) $('#otzStat').textContent = 'קורא את קישורי אוצריא…';
    let r; try { r = await otzSummary(list.deskDir); } catch(e) { toast('קריאת קישורי אוצריא נכשלה: ' + (e.message || e), 6000); return false; }
    if (!r.files) { toast('לא נמצאו קובצי ‎_links.json בתיקייה שנבחרה'); return false; }
    if (ST.bookId != null) await otzEnsure(LIB.files[ST.bookId]);
    otzApply();
    toast(`נטענו ${r.links.toLocaleString()} קישורים של אוצריא`, 4000);
    return true;
  };
  // pairs known only by their summary: counts instead of the full lists
  otzAugment = function(){
    if (!OTZ.ready || S.otzOff) return;
    let added = 0;
    for (const p of OTZ.pairs) {
      const cnt = p.part ? p.n : p.ty.length; if (cnt < 3) continue;
      let comm = 0, targ = 0;
      if (p.part) { comm = p.comm; targ = p.targ; } else for (let j = 0; j < cnt; j++) { const t = p.ty[j]; if (t === 0 || t === 2 || t === 3) comm++; else if (t === 1) targ++; }
      if ((comm + targ) / cnt < 0.6) continue;
      const srcs = otzFilesNamed(p.ns); const src = srcs[0]; if (!src || src.role === 'version' || (S.overrides || {})[src.path] !== undefined) continue;
      const tgt = otzPickTarget(p); if (!tgt || tgt === src || tgt.target === src.id || src.target === tgt.id) continue;
      if (src.target != null) { const old = LIB.files[src.target]; old.children = old.children.filter(x => x !== src.id); }
      src.target = tgt.id; src.role = targ > comm ? 'trans' : 'comm'; src.otz = true;
      let lab = src.title.replace(new RegExp('\\s+על\\s+' + tgt.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '').replace(new RegExp('\\s+על\\s+' + tgt.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '');
      src.label = lab || src.title; src.group = src.group && src.group !== 'פירושים' ? src.group : 'קישורי אוצריא';
      tgt.children.push(src.id); added++;
    }
    OTZ.added = added;
  };
  // finding a book by name, once per pass over the library (not 51,000 files for every pair)
  const named0 = otzFilesNamed; let namedIdx = null, namedN = -1;
  otzFilesNamed = function(nm){
    if (!namedIdx || namedN !== LIB.files.length) {
      namedIdx = new Map(); namedN = LIB.files.length;
      for (const f of LIB.files) if (f.supported) for (const k of new Set([norm(f.name), norm(f.title)])) { if (!namedIdx.has(k)) namedIdx.set(k, []); namedIdx.get(k).push(f); }
    }
    const out = (namedIdx.get(nm) || []).slice();
    return out.sort((a, b) => (/אוצריא|otzaria/i.test(b.path) ? 1 : 0) - (/אוצריא|otzaria/i.test(a.path) ? 1 : 0) || (a.name.length - b.name.length));
  };
  const pick0 = otzPickTarget;
  otzPickTarget = function(p){
    if (!p.part) return pick0(p);
    const c = otzFilesNamed(p.nt); if (c.length <= 1) return c[0] || null;
    if (p.daf) { const t = c.find(f => /בבלי|תלמוד/.test(f.path)); if (t) return t; }
    return c[0];
  };
  // a book is shown only after its Otzaria links are here
  const load0 = loadBook;
  loadBook = async function(id){
    const b = await load0(id);
    try { await otzEnsure(LIB.files[id]); } catch(e) { console.warn('otz ensure', e); }
    return b;
  };
}


