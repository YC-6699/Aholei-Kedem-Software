
/* =====================================================================
   הגרסה השולחנית (Tauri): גישה ישירה לתיקיות ולקבצים מהדיסק,
   בלי בחירת תיקייה ובלי בקשות אישור של הדפדפן
   ===================================================================== */
const DESK = (() => {
  const T = window.__TAURI_INTERNALS__;
  const dev = !T && /[?&]desk=1/.test(location.search); // test mode against the development server
  if (!T && !dev) return null;
  const call = T ? (cmd, args) => T.invoke('call', { cmd, args: args || {} })
    : async (cmd, args) => { const r = await fetch('/api/' + cmd, { method: 'POST', body: JSON.stringify(args || {}) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'שגיאה'); return j; };
  const readRange = T ? async (path, start, end) => { const r = await T.invoke('read_bytes', { path, start, end }); return r instanceof ArrayBuffer ? r : new Uint8Array(r).buffer; }
    : async (path, start, end) => { const r = await fetch('/file?path=' + encodeURIComponent(path), { headers: { Range: `bytes=${start}-${end > start ? end - 1 : ''}` } }); return end <= start ? new ArrayBuffer(0) : r.arrayBuffer(); };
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
  return { T, dev, call, readRange, DDirHandle, DFileHandle, pick, saveAs, store, join, baseName };
})();

if (DESK) {
  document.documentElement.classList.add('desk');
  // the fixed places come straight from the disk; a place is chosen by hand only if it moved
  fxLoad = async function(){
    const saved = DESK.store.get('fixed') || {};
    FX.handles = {};
    for (const s of FIXED) {
      const p = saved[s.key] || s.path;
      try { const st = await DESK.call('fs_stat', { path: p }); if (st.exists) FX.handles[s.key] = st.kind === 'file' ? new DESK.DFileHandle(p, null, st.size, st.mtime) : new DESK.DDirHandle(p); } catch(e) {}
    }
    return FX.handles;
  };
  fxSave = async function(){ const o = {}; for (const k in FX.handles) o[k] = FX.handles[k].path; DESK.store.set('fixed', o); };
  fxPerm = async function(){ return true; };
  fxPick = async function(s){
    const p = await DESK.pick(s.kind === 'dir', 'בחירת ' + s.label, ['db']);
    if (!p) return;
    const st = await DESK.call('fs_stat', { path: p });
    FX.handles[s.key] = st.kind === 'file' ? new DESK.DFileHandle(p, null, st.size, st.mtime) : new DESK.DDirHandle(p);
    await fxSave(); fxSetup();
  };
  const fxRoots0 = fxRoots;
  fxRoots = async function(){
    const roots = [];
    for (const s of FIXED) {
      const h = FX.handles[s.key]; if (!h) continue;
      if (s.kind === 'file') roots.push({ name: dbRootName(h.name), handle: h, mine: s.mine, key: s.key });
      else if (s.otz) { const d = await fxOtzDirs(h); roots.push({ name: d.books.name === 'אוצריא' ? 'אוצריא' : d.books.name, handle: d.books, mine: false, key: s.key, otzBase: d.links }); }
      else roots.push({ name: h.name, handle: h, mine: s.mine, key: s.key, inbox: s.inbox });
    }
    for (const p of DESK.store.get('extra') || []) { const h = new DESK.DDirHandle(p); if (!roots.some(r => r.name === h.name)) roots.push({ name: h.name, handle: h, mine: true, extra: true }); }
    return roots;
  };
  fxStart = async function(){
    await fxLoad();
    if (!Object.keys(FX.handles).length) { fxSetup(); return; }
    await fxOpenLibrary();
    const missing = FIXED.filter(s => !FX.handles[s.key]);
    if (missing.length) toast(`לא נמצאו: ${missing.map(s => s.label).join(', ')} (⚙ ספרייה ← המאגר הקבוע)`, 7000);
    deskSyncSearchRoots();
  };
  // more folders, added by hand
  addRoot = async function(){
    const p = await DESK.pick(true, 'בחירת תיקיית ספרים'); if (!p) return;
    const ex = DESK.store.get('extra') || []; if (!ex.includes(p)) ex.push(p); DESK.store.set('extra', ex);
    const h = new DESK.DDirHandle(p);
    if (!LIB.roots.some(r => r.name === h.name)) LIB.roots.push({ name: h.name, handle: h, mine: true, extra: true });
    await scanLibrary(); afterScan();
  };
  addDbRoot = async function(){
    const p = await DESK.pick(false, 'מאגר ספרים של אוצריא', ['db', 'sqlite', 'sqlite3']); if (!p) return;
    FX.handles.otzdb = new DESK.DFileHandle(p); await fxSave(); await fxOpenLibrary();
  };
  // Otzaria databases are read by the app itself (SQLite + zstd), not in the page
  otzdbOpen = async function(name, file){
    const path = file.path;
    const sig = file.size + '|' + file.lastModified;
    const cur = OTZDB.get(name);
    if (cur && cur.sig === sig) return cur;
    const info = await DESK.call('otzdb_open', { path });
    const c = { sig, info, w: { terminate(){} }, call: (op, a) => op === 'book' ? DESK.call('otzdb_book', { path, id: a.id, lines: a.lines }) : Promise.resolve(null) };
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
    st.roots = FIXED.filter(s => s.mine && FX.handles[s.key] && FX.handles[s.key].kind === 'directory').map(s => ({ path: FX.handles[s.key].path, name: s.name }));
    if (st.roots.length) await DESK.call('save_settings', { settings: st });
  } catch(e) { console.warn('search roots', e); }
}
if (DESK) {
  (function(){
    const b = document.createElement('button'); b.className = 'tb'; b.id = 'bFileSearch'; b.title = 'חיפוש מלא בכל קובצי Word ו־PDF שבתיקיות'; b.textContent = '🔎 חיפוש בקבצים';
    b.onclick = deskSearchWindow; const s = $('#bSearch'); if (s) s.parentNode.insertBefore(b, s.nextSibling);
    // every file in the folder tree opens: books in the reader, the rest with their own program
    $('#tree').addEventListener('click', e => {
      const fl = e.target.closest('[data-file]'); if (!fl) return;
      const f = LIB.files[+fl.dataset.file];
      if (f && !f.supported && !f.synKey) { e.stopImmediatePropagation(); deskOpen(f, 'open'); }
    }, true);
    // buttons for the original file, in every book's toolbar
    const add = () => {
      const bar = $('#bar'); if (!bar || bar.querySelector('#bOrig')) return;
      const f = ST.bookId != null ? LIB.files[ST.bookId] : null; if (!f || !deskPathOf(f)) return;
      bar.insertAdjacentHTML('beforeend', `<button class="bt" id="bOrig" title="פתיחת הקובץ המקורי בתוכנה שלו (Word, PDF…)">📂 קובץ מקורי</button><button class="bt" id="bReveal" title="פתיחת התיקייה, עם הקובץ מסומן">📁 מיקום</button>`);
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
// Otzaria links: the program reads the whole links folder itself (in parallel), the window stays free
if (DESK) {
  const ofh0 = otzFilesFromHandle0;
  otzFilesFromHandle0 = async function(dir){ return dir instanceof DESK.DDirHandle ? Object.assign([], { deskDir: dir.path }) : ofh0(dir); };
  const obf0 = otzBuildFromFiles;
  otzBuildFromFiles = async function(list){
    if (!list || !list.deskDir) return obf0(list);
    if ($('#otzStat')) $('#otzStat').textContent = 'קורא את קישורי אוצריא…';
    let r;
    try { r = await DESK.call('otz_links', { path: list.deskDir }); } catch(e) { toast('קריאת קישורי אוצריא נכשלה: ' + (e.message || e), 6000); return false; }
    if (!r.files) { toast('לא נמצאו קובצי ‎_links.json בתיקייה שנבחרה'); return false; }
    OTZ.pairs = [];
    for (let i = 0; i < r.pairs.length; i++) {
      const p = r.pairs[i];
      OTZ.pairs.push({ src: p.src, tgt: p.tgt, l1: Int32Array.from(p.l1), l2: Int32Array.from(p.l2), ty: Uint8Array.from(p.ty), he: p.he });
      if (i % 2000 === 0) await sleep(0);
    }
    OTZ.stat = { files: r.files, links: r.links, t: Date.now() };
    await sleep(0); otzIndexPairs(); await sleep(0);
    try { await IDB.set('otzLinks', { pairs: OTZ.pairs, stat: OTZ.stat }); } catch(e) { console.warn('otz save', e); }
    otzApply();
    toast(`נטענו ${r.links.toLocaleString()} קישורים של אוצריא`, 4000);
    return true;
  };
}
