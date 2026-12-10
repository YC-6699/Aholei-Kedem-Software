import sys
src=open(sys.argv[1],encoding="utf-8").read()
def rep(old,new,count=1):
    global src
    n=src.count(old)
    assert n==count, (n,old[:120])
    src=src.replace(old,new)

# ---- P1: IndexedDB store for converted texts
rep("""  async open(){ if (this.db) return this.db;""","""  cdb: null,
  // index + converted texts live in a separate database, so the older version of the program keeps working unchanged
  async open(st){ if (st && CACHE_STORES.has(st)) return this.openC(); return this.open0(); },
  async openC(){ if (this.cdb) return this.cdb; this.cdb = await new Promise((res, rej) => { const r = indexedDB.open('ohalei-kedem-cache', 1); r.onupgradeneeded = () => { const d = r.result; for (const st of CACHE_STORES) if (!d.objectStoreNames.contains(st)) d.createObjectStore(st); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); return this.cdb; },
  async open0(){ if (this.db) return this.db;""")
rep("""  async put(st, k, v){ try { const db = await this.open();""","""  async put(st, k, v){ try { const db = await this.open(st);""")
rep("""  async del(st, k){ try { const db = await this.open();""","""  async del(st, k){ try { const db = await this.open(st);""")
rep("""  async clear(st){ try { const db = await this.open();""","""  async clear(st){ try { const db = await this.open(st);""")
rep("const IDB = {","const CACHE_STORES = new Set(['idx', 'bloom', 'conv']);\nconst IDB = {")
rep("""  async set(k, v){ return this.put('kv', k, v); },""","""  async set(k, v){ return this.put('kv', k, v); },
  async getFrom(st, k){ try { const db = await this.open(st); return await new Promise((res) => { const r = db.transaction(st).objectStore(st).get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); }); } catch(e){ return undefined; } },
  async keys(st){ try { const db = await this.open(st); return await new Promise((res) => { const r = db.transaction(st).objectStore(st).getAllKeys(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }); } catch(e){ return []; } },""")

# yield helper: lets the screen respond during long jobs
rep("const sleep = ms => new Promise(r => setTimeout(r, ms));","""const sleep = ms => new Promise(r => setTimeout(r, ms));
const yieldUI = () => (window.scheduler && typeof scheduler.yield === 'function') ? scheduler.yield() : new Promise(r => setTimeout(r, 0));
const SLICE = { t: 0 };
async function maybeYield(ms = 30){ const now = performance.now(); if (now - SLICE.t > ms) { await yieldUI(); SLICE.t = performance.now(); } }""")

# ---- P2: persistent conversion cache
rep("""  const ck = meta.path + '|' + file.size + '|' + file.lastModified;
  if (CONV.has(ck)) return CONV.get(ck);
  let t;
  try { t = quick != null ? plainTxtToText(quick, meta) : await anyToText(file, meta); }
  catch(e) { console.warn(e); t = `<h1>${esc(meta.name)}</h1>\\nלא ניתן היה לקרוא את הקובץ: ${esc(e.message || e)}`; }
  CONV.set(ck, t); if (CONV.size > 30) CONV.delete(CONV.keys().next().value);
  return t;""","""  const ck = meta.path + '|' + file.size + '|' + file.lastModified;
  if (CONV.has(ck)) return CONV.get(ck);
  // converted Word/PDF/ODT/JSON texts are kept on disk (IndexedDB), so each file is converted only once
  const pck = CONV_VER + '|' + file.size + '|' + file.lastModified;
  if (quick == null) { const rec = await IDB.getFrom('conv', meta.path); if (rec && rec.ck === pck && typeof rec.t === 'string') { CONV.set(ck, rec.t); if (CONV.size > 30) CONV.delete(CONV.keys().next().value); return rec.t; } }
  let t, ok = true;
  try { t = quick != null ? plainTxtToText(quick, meta) : await anyToText(file, meta); }
  catch(e) { ok = false; console.warn(e); t = `<h1>${esc(meta.name)}</h1>\\nלא ניתן היה לקרוא את הקובץ: ${esc(e.message || e)}`; }
  CONV.set(ck, t); if (CONV.size > 30) CONV.delete(CONV.keys().next().value);
  if (ok && quick == null) IDB.put('conv', meta.path, { ck: pck, t });
  return t;""")
rep("const CONV = new Map();","const CONV = new Map();\nconst CONV_VER = 1; // raise when a converter changes, to refresh the stored texts")

# ---- P3: memoised word matcher (same answers, computed once per distinct word)
rep("""  return { test: w => res.some(r => r(w)), alts };
}""","""  const memo = new Map();
  return { test: w => { let r = memo.get(w); if (r === undefined) { r = res.some(f => f(w)); if (memo.size < 300000) memo.set(w, r); } return r; }, alts };
}""")

# ---- P4: corpus search – cached normalisation, read-ahead, time slicing, throttled redraw
rep("""  const parBig = isPar ? new Set(parWords.slice(0, -1).map((w, i) => looseW(w) + ' ' + looseW(parWords[i + 1]))) : null;
  for (const f of list) {
    if (SRCH.stop || total >= MAX) break;
    done++;
    if (done % 8 === 0) { $('#sStat').textContent = `נסרקו ${done.toLocaleString()} מתוך ${list.length.toLocaleString()} ספרים · ${total.toLocaleString()} תוצאות${skipped ? ` · האינדקס דילג על ${skipped.toLocaleString()} ספרים` : ''}`; drawSearchResults(true); await sleep(0); }
    let text; try { text = await getBookText(f); } catch(e) { continue; }
    const lines = text.split(/\\r?\\n/); const head = {};
    for (let i = 0; i < lines.length && total < MAX; i++) {""","""  const parBig = isPar ? new Set(parWords.slice(0, -1).map((w, i) => looseW(w) + ' ' + looseW(parWords[i + 1]))) : null;
  const NWC = new Map(); const nwOf = w => { let r = NWC.get(w); if (r === undefined) { r = normW(w); if (NWC.size < 400000) NWC.set(w, r); } return r; };
  const readText = f => f ? getBookText(f).catch(() => null) : null;
  let nextP = readText(list[0]), lastDraw = performance.now(); SLICE.t = performance.now();
  for (let fi = 0; fi < list.length; fi++) {
    const f = list[fi];
    if (SRCH.stop || total >= MAX) break;
    done++;
    if (performance.now() - lastDraw > 500) { lastDraw = performance.now(); if ($('#sStat')) $('#sStat').textContent = `נסרקו ${done.toLocaleString()} מתוך ${list.length.toLocaleString()} ספרים · ${total.toLocaleString()} תוצאות${skipped ? ` · האינדקס דילג על ${skipped.toLocaleString()} ספרים` : ''}`; drawSearchResults(true); }
    const text = await nextP; nextP = readText(list[fi + 1]); // read the next book while this one is searched
    if (text == null) continue;
    const lines = text.split(/\\r?\\n/); const head = {};
    for (let i = 0; i < lines.length && total < MAX; i++) {
      if ((i & 31) === 0) { await maybeYield(); if (SRCH.stop) break; }""")
rep("""      const words = plain.split(/[^֐-׿a-zA-Z0-9"'׳״]+/).filter(Boolean); const nw = words.map(normW);""","""      const words = plain.split(/[^֐-׿a-zA-Z0-9"'׳״]+/).filter(Boolean); const nw = words.map(nwOf);""")

# ---- P5: index building – each distinct word expanded once, read-ahead, time slicing
rep("""  const words = new Set(); const refs = [];
  const add = w => words.add(w);
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]; if (!L || /^\\s*<h1/i.test(L)) continue;
    const plain = stripTags(L);
    for (const w of idxWords(plain)) wordVariants(w, add);""","""  const words = new Set(); const refs = []; const seen = new Set();
  const add = w => words.add(w);
  for (let i = 0; i < lines.length; i++) {
    if ((i & 63) === 0) await maybeYield();
    const L = lines[i]; if (!L || /^\\s*<h1/i.test(L)) continue;
    const plain = stripTags(L);
    for (const w of idxWords(plain)) if (!seen.has(w)) { seen.add(w); wordVariants(w, add); }""")
rep("""async function indexBook(f){
  const text = await getBookText(f);""","""async function indexBook(f, pre){
  const text = pre != null ? await pre : await getBookText(f);""")
rep("""  const t0 = performance.now(); let done = 0;
  for (const f of list) {
    if (INDEX.stop) break;
    try { const rec = await indexBook(f); await IDB.put('idx', f.path, rec); } catch(e) { console.warn('index', f.path, e); }
    done++;
    if (done % 5 === 0 || done === list.length) {""","""  const t0 = performance.now(); let done = 0, lastDraw = 0; SLICE.t = performance.now();
  const readText = f => f ? getBookText(f).catch(e => { throw e; }) : null;
  let nextP = list[0] ? readText(list[0]) : null; if (nextP) nextP.catch(() => {});
  for (let fi = 0; fi < list.length; fi++) {
    const f = list[fi];
    if (INDEX.stop) break;
    const cur = nextP; nextP = list[fi + 1] ? readText(list[fi + 1]) : null; if (nextP) nextP.catch(() => {});
    try { const rec = await indexBook(f, cur); IDB.put('idx', f.path, rec); } catch(e) { console.warn('index', f.path, e); }
    done++;
    if (performance.now() - lastDraw > 400 || done === list.length) { lastDraw = performance.now();""")
rep("""  // remove entries of files that no longer exist
  const exist = new Set(LIB.files.map(f => f.path));
  for (const p of have.keys()) if (!exist.has(p)) await IDB.del('idx', p);""","""  // remove entries of files that no longer exist
  const exist = new Set(LIB.files.map(f => f.path));
  for (const p of have.keys()) if (!exist.has(p)) await IDB.del('idx', p);
  for (const p of await IDB.keys('conv')) if (!exist.has(p)) await IDB.del('conv', p);""")
open(sys.argv[2],"w",encoding="utf-8").write(src)
print("ok")
src=open(sys.argv[2],encoding="utf-8").read()
rep("""    if (filesDone % 10 === 0) { $('#sstat').textContent = `נסרקו ${filesDone}/${list.length} ספרים · ${count} תוצאות`; await sleep(0); }
    let text; try { text = await getBookText(bk); } catch(e) { continue; }
    const lines = text.split(/\\r?\\n/); let head = '', head3 = '';
    const frag = [];
    for (let i = 0; i < lines.length && count < MAX; i++) {""","""    if (filesDone % 10 === 0 && $('#sstat')) $('#sstat').textContent = `נסרקו ${filesDone}/${list.length} ספרים · ${count} תוצאות`;
    await maybeYield();
    let text; try { text = await getBookText(bk); } catch(e) { continue; }
    const lines = text.split(/\\r?\\n/); let head = '', head3 = '';
    const frag = [];
    for (let i = 0; i < lines.length && count < MAX; i++) {
      if ((i & 63) === 0) await maybeYield();""")
open(sys.argv[2],"w",encoding="utf-8").write(src)
print("ok2")
src=open(sys.argv[2],encoding="utf-8").read()
# ---- P6: line prefilter – a cheap regex rules out lines that cannot contain a term, before any word-by-word work
rep("""  const memo = new Map();
  return { test: w =>""","""  const memo = new Map();
  // superset pattern on the normalised line: the stem letters in order, allowing ו/י between them (מלא/חסר)
  const pat = s => s ? s[0] + s.slice(1).split('').map(c => '[וי]*' + c).join('') : null;
  let lineRe = null;
  if (!alts.some(a => /[*?]/.test(a))) {
    const ps = [];
    for (const a of alts) { ps.push(pat(looseW(a)), pat(a)); if (t.suf && /[הת]$/.test(a) && a.length > 1) ps.push(pat(a.slice(0, -1))); }
    const uniq = [...new Set(ps.filter(Boolean))];
    if (uniq.length) lineRe = new RegExp(uniq.join('|'));
  }
  return { lineRe, test: w =>""")
rep("""      if (!plain.trim()) continue;
      const words = plain.split(/[^֐-׿a-zA-Z0-9"'׳״]+/).filter(Boolean); const nw = words.map(nwOf);""","""      if (!plain.trim()) continue;
      if (!isPar) { const nl = normLine(plain); if (!terms.every(t => !t.lineRe || t.lineRe.test(nl))) continue; }
      const words = plain.split(/[^֐-׿a-zA-Z0-9"'׳״]+/).filter(Boolean); const nw = words.map(nwOf);""")
rep("""function normW(w){""","""const NORM_LINE_RE = /[֑-ׇ"'׳״`ךםןףץ]/g;
function normLine(s){ return s.replace(NORM_LINE_RE, c => c === '־' ? ' ' : (FINAL[c] || '')); } // char-by-char, like normW
function normW(w){""")
open(sys.argv[2],"w",encoding="utf-8").write(src)
print("ok3")
src=open(sys.argv[2],encoding="utf-8").read()
# ---- P7: bloom filters live in their own store and load in the background, so startup reads only the small "cited in" data
rep("const INDEX = { ready: false, blooms: new Map(), refs: new Map(), building: false, stop: false, stale: 0 };",
    "const INDEX = { ready: false, blooms: new Map(), have: new Set(), bloomsP: null, refs: new Map(), building: false, stop: false, stale: 0 };")
rep("""  try { const db = await IDB.open(); await new Promise(res => { const tx = db.transaction('idx');""","""  try { const db = await IDB.open('idx'); await new Promise(res => { const tx = db.transaction('idx');""")
rep("""    try { const rec = await indexBook(f, cur); IDB.put('idx', f.path, rec); } catch(e) { console.warn('index', f.path, e); }""",
    """    try { const rec = await indexBook(f, cur); IDB.put('bloom', f.path, { m: rec.m, bits: rec.bits }); IDB.put('idx', f.path, { v: rec.v, ck: rec.ck, refs: rec.refs }); } catch(e) { console.warn('index', f.path, e); }""")
rep("""  for (const p of have.keys()) if (!exist.has(p)) await IDB.del('idx', p);""",
    """  for (const p of have.keys()) if (!exist.has(p)) { await IDB.del('idx', p); await IDB.del('bloom', p); }""")
rep("""  $('#lsIdxRe').onclick = async () => { if (INDEX.building) return; await IDB.clear('idx'); buildIndex(false);""",
    """  $('#lsIdxRe').onclick = async () => { if (INDEX.building) return; await IDB.clear('idx'); await IDB.clear('bloom'); buildIndex(false);""")
rep("""  INDEX.blooms = new Map(); INDEX.refs = new Map(); INDEX.stale = 0;
  let n = 0;
  try {
    const db = await IDB.open();
    await new Promise(res => { const rq = db.transaction('idx').objectStore('idx').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(); const f = LIB.byPath.get(c.key); const v = c.value; if (f && v.ck === ckOf(f) && v.v === 2) { INDEX.blooms.set(f.path, { m: v.m, bits: v.bits }); n++; for""",
    """  INDEX.blooms = new Map(); INDEX.have = new Set(); INDEX.bloomsP = null; INDEX.refs = new Map(); INDEX.stale = 0;
  let n = 0;
  await importOldIndex();
  try {
    const db = await IDB.open('idx');
    await new Promise(res => { const rq = db.transaction('idx').objectStore('idx').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(); const f = LIB.byPath.get(c.key); const v = c.value; if (f && v.ck === ckOf(f) && v.v === 2) { INDEX.have.add(f.path); n++; for""")
rep("""  INDEX.ready = n > 0;
  INDEX.stale = LIB.files.filter(f => f.supported && !INDEX.blooms.has(f.path)).length;
  updateLibStat();""","""  INDEX.ready = n > 0;
  INDEX.stale = LIB.files.filter(f => f.supported && !INDEX.have.has(f.path)).length;
  updateLibStat();
  if (INDEX.ready) setTimeout(ensureBlooms, 1500); // search filters load quietly after the library is on screen
}
// first run of this version: copy an index built by the older version (the old copy is left as is)
async function importOldIndex(){
  if (INDEX.imported) return; INDEX.imported = true;
  try {
    const cdb = await IDB.open('idx');
    const cnt = await new Promise(res => { const r = cdb.transaction('idx').objectStore('idx').count(); r.onsuccess = () => res(r.result); r.onerror = () => res(1); });
    if (cnt > 0) return;
    const db = await IDB.open0(); if (!db.objectStoreNames.contains('idx')) return;
    const recs = await new Promise(res => { const out = []; const rq = db.transaction('idx').objectStore('idx').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(out); const v = c.value; if (v && v.v === 2 && v.bits) out.push([c.key, v]); c.continue(); }; rq.onerror = () => res(out); });
    if (!recs.length) return;
    $('#libstat').textContent = 'מעביר את האינדקס הקיים לתבנית החדשה (פעם אחת)…';
    await new Promise(res => { const tx = cdb.transaction(['idx', 'bloom'], 'readwrite'); for (const [k, v] of recs) { tx.objectStore('bloom').put({ m: v.m, bits: v.bits }, k); tx.objectStore('idx').put({ v: v.v, ck: v.ck, refs: v.refs }, k); } tx.oncomplete = res; tx.onerror = res; tx.onabort = res; });
  } catch(e) { console.warn('index import', e); }
}
function ensureBlooms(){
  if (INDEX.bloomsP) return INDEX.bloomsP;
  INDEX.bloomsP = (async () => {
    try {
      const db = await IDB.open('bloom');
      await new Promise(res => { const rq = db.transaction('bloom').objectStore('bloom').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(); if (INDEX.have.has(c.key) && !INDEX.blooms.has(c.key)) INDEX.blooms.set(c.key, c.value); c.continue(); }; rq.onerror = res; });
    } catch(e) {}
  })();
  return INDEX.bloomsP;""")
# searches wait for the filters (normally already loaded in the background)
rep("""  let skipped = 0;
  if (INDEX.ready) {
    if (isPar)""","""  let skipped = 0;
  if (INDEX.ready) {
    if (!INDEX.bloomsP && $('#sStat')) $('#sStat').textContent = 'טוען את האינדקס…';
    await ensureBlooms();
    if (isPar)""")
rep("""  if (useIdx) {
    const qw = idxWords(q);""","""  if (useIdx) {
    await ensureBlooms();
    const qw = idxWords(q);""")
open(sys.argv[2],"w",encoding="utf-8").write(src)
print("ok4")
src=open(sys.argv[2],encoding="utf-8").read()
# ---- P8: Otzaria databases as library roots + quick open
rep("""      if (r.idb) { for (const x of await addedFiles())""","""      if (r.handle && r.handle.kind === 'file' || r.dbFile) await dbRootEntries(r, raw);
      else if (r.idb) { for (const x of await addedFiles())""")
rep("""    if (rec.supported) {
      try {
        const file = await f.getFile();""","""    if (rec.supported && f.db) { rec.size = f.size; rec.mtime = f.mtime; rec.title = f.title; rec.db = true; if (f.author) rec._author = f.author; }
    else if (rec.supported) {
      try {
        const file = await f.getFile();""")
rep("""    if (ok.length === handles.length) { LIB.roots = handles.map(h => ({ name: h.name, handle: h }));""","""    if (ok.length === handles.length) { LIB.roots = handles.map(h => ({ name: h.kind === 'file' ? dbRootName(h.name) : h.name, handle: h }));""")
rep("""LIB.roots = got.map(h => ({ name: h.name, handle: h }));""","""LIB.roots = got.map(h => ({ name: h.kind === 'file' ? dbRootName(h.name) : h.name, handle: h }));""")
rep("""<p>${handles.map(h => '📁 ' + esc(h.name)).join('<br>')}</p>""","""<p>${handles.map(h => (h.kind === 'file' ? '🗄 ' : '📁 ') + esc(h.name)).join('<br>')}</p>""")
rep("""    <button class="big" id="pick">📁 בחירת תיקיית הספרים</button>""","""    <button class="big" id="pick">📁 בחירת תיקיית הספרים</button> <button class="big sec" id="pickdb">🗄 פתיחת מאגר אוצריא (‎.db‎)</button>""")
rep("""  $('#pick').onclick = addRoot;""","""  $('#pick').onclick = addRoot; $('#pickdb').onclick = addDbRoot;""")
rep("""    ${LIB.roots.map((r, i) => `<div class="res">📁 ${esc(r.name)} ${r.handle ? '' : '<small>(נטענה באופן זמני)</small>'}""","""    ${LIB.roots.map((r, i) => `<div class="res">${r.handle && r.handle.kind === 'file' || r.dbFile ? '🗄' : '📁'} ${esc(r.name)} ${r.handle ? '' : '<small>(נטענה באופן זמני)</small>'}""")
rep("""<div class="row"><button class="pbtn pri" id="lsAdd">➕ הוספת תיקייה</button>""","""<div class="row"><button class="pbtn pri" id="lsAdd">➕ הוספת תיקייה</button><button class="pbtn" id="lsAddDb">🗄 הוספת מאגר אוצריא (‎.db‎)</button>""")
rep("""    ${LIB.roots.filter(r => r.handle).map(r => `<label class="chk"><input type="checkbox" data-watch""","""    ${LIB.roots.filter(r => r.handle && r.handle.kind !== 'file').map(r => `<label class="chk"><input type="checkbox" data-watch""")
rep("""   <tr><td><b>/</b></td><td>מעבר לתיבת "מעבר למקום"</td></tr>""","""   <tr><td><b>Ctrl+K</b></td><td>פתיחה מהירה: ספר, מקום, אחרונים וסימניות</td></tr>
   <tr><td><b>/</b></td><td>מעבר לתיבת "מעבר למקום"</td></tr>""")
rep("""  $('#lsAdd').onclick = addRoot;""","""  $('#lsAdd').onclick = addRoot; $('#lsAddDb').onclick = () => { closePanel(); addDbRoot(); };""")
NEW=open(__import__("os").path.join(__import__("os").path.dirname(__file__), "newcode.js"),encoding="utf-8").read()
rep("""// test hook: load a list of File objects as a library root""", NEW + """
(function(){ const b = document.createElement('button'); b.className = 'tb'; b.id = 'bQuick'; b.title = 'פתיחה מהירה (Ctrl+K)'; b.textContent = '⚡'; b.setAttribute('aria-label', 'פתיחה מהירה'); b.onclick = qkOpen; const s = $('#bSearch'); if (s) s.parentNode.insertBefore(b, s); })();
// test hook: load a list of File objects as a library root""")
open(sys.argv[2],"w",encoding="utf-8").write(src)
print("ok5")
src=open(sys.argv[2],encoding="utf-8").read()
# ---- P9: fixed library, chronological home, inbox, duplicates, big/scanned PDFs
rep("""async function scanLibrary(){
  setProg(2); $('#libstat').textContent = 'סורק את התיקיות…';
  const raw = [];
  for (const r of LIB.roots) {
    try {
      if (r.handle && r.handle.kind === 'file' || r.dbFile) await dbRootEntries(r, raw);
      else if (r.idb) { for (const x of await addedFiles()) raw.push({ path: x.key, name: x.name, getFile: async () => new File([x.blob], x.name, { lastModified: x.t }) }); }
      else if (r.handle) await walkHandle(r.handle, r.name, raw);
      else for (const f of r.files) raw.push({ path: r.name + '/' + f.webkitRelativePath.split('/').slice(1).join('/'), name: f.name, getFile: async () => f });
    } catch(e) { console.warn('scan failed', r.name, e); toast('לא ניתן לקרוא את התיקייה ' + r.name); }
  }""","""async function scanLibrary(opts = {}){
  setProg(2); $('#libstat').textContent = 'סורק את התיקיות…';
  const raw = [];
  for (const r of LIB.roots) {
    if (opts.keepRaw && r.raw) { raw.push(...r.raw); continue; } // unchanged folders are not walked again
    const part = [];
    try {
      if (r.handle && r.handle.kind === 'file' || r.dbFile) await dbRootEntries(r, part);
      else if (r.idb) { for (const x of await addedFiles()) part.push({ path: x.key, name: x.name, getFile: async () => new File([x.blob], x.name, { lastModified: x.t }) }); }
      else if (r.handle) await walkHandle(r.handle, r.name, part);
      else for (const f of r.files) part.push({ path: r.name + '/' + f.webkitRelativePath.split('/').slice(1).join('/'), name: f.name, getFile: async () => f });
    } catch(e) { console.warn('scan failed', r.name, e); toast('לא ניתן לקרוא את התיקייה ' + r.name); }
    for (const x of part) x.mine = r.mine !== false;
    r.raw = part; raw.push(...part);
  }""")
rep("""  for (const f of raw) {
    i++;
    if (i % 50 === 0) { setProg(2 + 90 * i / raw.length); $('#libstat').textContent = `קורא כותרות ${i}/${raw.length}…`; await sleep(0); }""","""  for (const f of raw) {
    i++;
    if (i % 50 === 0) { setProg(2 + 90 * i / raw.length); $('#libstat').textContent = `קורא כותרות ${i}/${raw.length}…`; await maybeYield(); }
    if (JUNK.test(f.name)) continue; // Word lock files (~$…), temp files, install logs""")
rep("""    const rec = { path: f.path, name: f.name.replace(/\\.[^.]+$/, ''), ext, dirs: parts.slice(0, -1), getFile: f.getFile, supported: SUPPORTED.test(f.name), title: '' };""",
    """    const rec = { path: f.path, name: f.name.replace(/\\.[^.]+$/, ''), ext, dirs: parts.slice(0, -1), getFile: f.getFile, supported: SUPPORTED.test(f.name), title: '', mine: f.mine !== false };""")
rep("""  files.sort((a, b) => a.path.localeCompare(b.path, 'he'));
  files.forEach((f, idx) => f.id = idx);
  LIB.files = files; LIB.byPath = new Map(files.map(f => [f.path, f]));""","""  files.sort((a, b) => a.path.localeCompare(b.path, 'he'));
  // books hidden by the duplicates tool stay on disk, they are only left out of the program
  const hid = S.dupHidden || {}; LIB.allFiles = files;
  const shown = files.filter(f => !hid[f.path]);
  shown.forEach((f, idx) => f.id = idx);
  LIB.files = shown; LIB.byPath = new Map(shown.map(f => [f.path, f]));""")
rep("""  drawTabs(); drawRail(); drawPathBar(); await loadMeta();""","""  drawTabs(); drawRail(); drawPathBar(); await loadMeta();
  if (!window.__OK_TEST) { await fxStart(); return; } // the fixed library (setup once, then opens by itself)""")
rep("""  if (p.find) { ST.bookId = null; markTree(); renderFind(); syncTab(); markRail(); return; }""","""  if (p.find) { ST.bookId = null; markTree(); renderFind(); syncTab(); markRail(); return; }
  if (p.sec) { ST.bookId = null; markTree(); renderSection(p.sec); syncTab(); markRail(); return; }
  if (p.dups) { ST.bookId = null; markTree(); renderDups(); syncTab(); markRail(); return; }""")
rep("""    <h3>התחלה מהירה</h3>""","""    ${LIB.ready ? homeTilesHtml() : ''}
    <h3>התחלה מהירה</h3>""")
rep("""<div class="row"><button class="pbtn pri" id="lsAdd">➕ הוספת תיקייה</button>""","""<div class="row"><button class="pbtn pri" id="lsFixed">⚙ המאגר הקבוע</button><button class="pbtn" id="lsDups">🧹 ניקוי כפולים</button></div>
    <div class="row"><button class="pbtn" id="lsAdd">➕ הוספת תיקייה נוספת</button>""")
rep("""  $('#lsAdd').onclick = addRoot;""","""  $('#lsAdd').onclick = addRoot; $('#lsFixed').onclick = () => { closePanel(); fxSetup(); }; $('#lsDups').onclick = () => { closePanel(); go({ dups: 1 }); };""")
# PDFs: real background worker, huge files read in parts, scanned files detected early
rep("""async function ensurePdfJs(){
  if (window.pdfjsLib) return window.pdfjsLib;
  for (const id of ['pdfjs-worker', 'pdfjs-main']) { const s = document.createElement('script'); s.textContent = $('#' + id).textContent; document.head.appendChild(s); }
  return window.pdfjsLib;
}""","""async function ensurePdfJs(){
  if (window.pdfjsLib) return window.pdfjsLib;
  const s = document.createElement('script'); s.textContent = $('#pdfjs-main').textContent; document.head.appendChild(s);
  const lib = window.pdfjsLib;
  try { // PDF work runs in a background worker (a file:// page must hand PDF.js a ready worker)
    const url = URL.createObjectURL(new Blob([$('#pdfjs-worker').textContent], { type: 'text/javascript' }));
    lib.GlobalWorkerOptions.workerSrc = url; lib.GlobalWorkerOptions.workerPort = new Worker(url);
  }
  catch(e) { const w = document.createElement('script'); w.textContent = $('#pdfjs-worker').textContent; document.head.appendChild(w); }
  return lib;
}""")
rep("""  const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const out = [`<h1>${esc(meta.name)}</h1>`]; let chars = 0;
  for (let pn = 1; pn <= pdf.numPages; pn++) {
    const page = await pdf.getPage(pn); const tc = await page.getTextContent();""","""  const base = { isEvalSupported: false, disableFontFace: true, useSystemFonts: false };
  let task;
  if (file.size > 48 * 1048576 && lib.PDFDataRangeTransport) { // big files: read only the parts that are needed, never the whole file at once
    const first = new Uint8Array(await file.slice(0, 1048576).arrayBuffer());
    const tr = new lib.PDFDataRangeTransport(file.size, first);
    tr.requestDataRange = (b, e) => { file.slice(b, e).arrayBuffer().then(buf => tr.onDataRange(b, new Uint8Array(buf))); };
    task = lib.getDocument(Object.assign({ range: tr, length: file.size, rangeChunkSize: 1048576, disableAutoFetch: true, disableStream: true }, base));
  } else task = lib.getDocument(Object.assign({ data: new Uint8Array(await file.arrayBuffer()) }, base));
  const pdf = await task.promise;
  const out = [`<h1>${esc(meta.name)}</h1>`]; let chars = 0;
  for (let pn = 1; pn <= pdf.numPages; pn++) {
    if (pn > 8 && chars < 20) { out.push(`<h2>עמוד ${heb(pn)}</h2>`); break; } // a scan of images: no text layer to read
    await maybeYield();
    const page = await pdf.getPage(pn); const tc = await page.getTextContent();""")
rep("""  if (chars < 20) out.push('בקובץ ה־PDF הזה אין שכבת טקסט (כנראה סריקה של תמונות), ולכן אי אפשר להציג אותו כטקסט.');
  return out.join('\\n');""","""  try { pdf.destroy(); } catch(e) {}
  if (chars < 20) out.push('בקובץ ה־PDF הזה אין שכבת טקסט (כנראה סריקה של תמונות), ולכן אי אפשר להציג אותו כטקסט או לחפש בו. אפשר לפתוח את הקובץ המקורי במחשב.');
  return out.join('\\n');""")
NEW2=open(__import__("os").path.join(__import__("os").path.dirname(__file__), "newcode2.js"),encoding="utf-8").read()
rep("""// test hook: load a list of File objects as a library root""", NEW2 + """
// test hook: load a list of File objects as a library root""")
open(sys.argv[2],"w",encoding="utf-8").write(src)
print("ok6")
src=open(sys.argv[2],encoding="utf-8").read()
# ---- P10: categories in the order of the Al HaTorah library; the institute folder stays as it is
a=src.index("const CAT_DEFAULT = ["); b=src.index("function catOrder(){")
src=src[:a]+r"""const CAT_DEFAULT = ['מכון תורת הגאונים','מקרא','מפרשי המקרא','תרגומים','משנה','תוספתא','מדרשי הלכה','תלמוד בבלי','תלמוד ירושלמי','מפרשי התלמוד','מדרשי אגדה','ספרות הגאונים','הלכה','שו״ת','מחשבה ומוסר','קבלה וחסידות','תפילה ופיוט','בית שני','ערבית־יהודית','מילונים ודקדוק','תעודות, איגרות והיסטוריה','ספרות יפה ושירה','ספרות מחקר','כללי'];
const CAT_RULES = [
  [/ערבית[ ־-]?יהודית|Peirush HaMishnah|פיהמ"?ש|מקור הערבי/, 'ערבית־יהודית'],
  [/מחקר|מחקרים|מבואות|מאמרים|אסופת מאמרים|עיון וחקר|הוראות שימוש|כתבי עת/, 'ספרות מחקר'],
  [/גאונים|(^|\s)גאון(?!\S)|ספרות הגאונים|אוצר הגאונים|תורת הגאונים/, 'ספרות הגאונים'],
  [/מילון|מילונים|דקדוק|^ערוך|הערוך|ערוך השלם|שרשים|השרשים|מחברת|אנציקלופדי|לקסיקון|מסורה|ספרות עזר/, 'מילונים ודקדוק'],
  [/^תרגום|תרגומים|דתרגום|פשיטתא|אונקלוס|השבעים|השומרוני|תפסיר/, 'תרגומים'],
  [/מפרשי הש״ס|מפרשי הש"ס|מפרשי התלמוד|תלמוד\/(בבלי|ירושלמי)\/(ראשונים|אחרונים|מחברי)|^ריף$|ראשונים על התלמוד|אחרונים על התלמוד/, 'מפרשי התלמוד'],
  [/תלמוד ירושלמי|^ירושלמי$|^ירושלמי /, 'תלמוד ירושלמי'],
  [/תלמוד בבלי|^בבלי$|^בבלי |מסכתות קטנות|^תלמוד$|תלמודים/, 'תלמוד בבלי'],
  [/מפרשי המקרא|פרשני על|מפרשי התנ|תנך\/(ראשונים|אחרונים|מחברי זמננו)|תנ״ך\/(ראשונים|אחרונים)/, 'מפרשי המקרא'],
  [/^תנ״ך$|^תנך$|^תנ"ך$|^תורה$|^נביאים$|^כתובים$|^מקרא$|^חמשה חומשי תורה$/, 'מקרא'],
  [/תוספתא/, 'תוספתא'],
  [/^משנה$|משנה ותוספתא|^משניות|^משנה (?!תורה)/, 'משנה'],
  [/מדרשי הלכה|מכילתא|(^| )ספרא( |$)|^ספרי( |$)/, 'מדרשי הלכה'],
  [/מדרש|מדרשים|אגדה|ילקוט/, 'מדרשי אגדה'],
  [/שאלות ותשובות|^שות$|שו"ת|שו״ת|תשובות/, 'שו״ת'],
  [/הלכה|רמב״ם, טור|רמב"ם|משנה תורה|שולחן ערוך|ספרי מצוות|^טור|פוסקים/, 'הלכה'],
  [/קבלה|זהר|זוהר|חסידות|בעל הסולם/, 'קבלה וחסידות'],
  [/מחשבה|מחשבת ישראל|מוסר|פילוסופיה/, 'מחשבה ומוסר'],
  [/תפילה|סידור|סדר התפילה|פיוט|הגדה|שירת ספרד/, 'תפילה ופיוט'],
  [/בית שני|קומראן|פילון|יוספוס|יוסף בן מתתיהו|ספרים חיצונים|מגילות מדבר|מגילות קומראן|מגילות ים המלח/, 'בית שני'],
  [/איגרות|אגרות|תעודות|שטרות|אפיגרפיה|היסטוריה|זכרונות|מכתבים/, 'תעודות, איגרות והיסטוריה'],
  [/ספרות יפה|שירה|פרוזה|מחזות|משלים|בן־יהודה|פרויקט בן/, 'ספרות יפה ושירה'],
];
"""+src[b:]
rep("""function catOrder(){ const list = (S.cats && S.cats.length) ? S.cats.slice() : CAT_DEFAULT.map(n => ({ name: n })); for (const n of CAT_DEFAULT) if (!list.some(c => c.name === n)) list.push({ name: n }); return list; }""",
    """function catOrder(){ const list = (S.cats && S.cats.length) ? S.cats.slice() : CAT_DEFAULT.map(n => ({ name: n })); for (const n of CAT_DEFAULT) if (!list.some(c => c.name === n)) list.push({ name: n }); for (const n of Object.values(S.catMap || {})) if (!list.some(c => c.name === n)) list.push({ name: n }); return list; }""")
rep("""  if (f._cat) return f._cat;
  const rules = S.catMap || {};""","""  if (f._cat) return f._cat;
  if (f.dirs[0] === MACHON) return (f._cat = MACHON); // the institute folder keeps its own order
  const rules = S.catMap || {};""")
rep("""  if (f.coll && TANAKH_N.has(norm(f.name)) && f.role == null) return (f._cat = 'תנ״ך');""","""  if (f.coll && TANAKH_N.has(norm(f.name)) && f.role == null) return (f._cat = 'מקרא');""")
rep("""  if (TANAKH_N.has(norm(f.name)) && f.role == null) return (f._cat = 'תנ״ך');""","""  if (TANAKH_N.has(norm(f.name)) && f.role == null) return (f._cat = 'מקרא');""")
a=src.index("function drawCatTree(){"); b=src.index("/* =====================================================================\n   מנוע חיפוש מתקדם")
src=src[:a]+src[b:]
NEW3=open(__import__("os").path.join(__import__("os").path.dirname(__file__), "newcode3.js"),encoding="utf-8").read()
rep("""// test hook: load a list of File objects as a library root""", NEW3 + """
// test hook: load a list of File objects as a library root""")
rep("title: '', mine: f.mine !== false };","title: '', mine: f.mine !== false, cloud: !!f.cloud };")
rep("const readText = f => f ? getBookText(f).catch(e => { throw e; }) : null;","const readText = f => !f ? null : (typeof DESK !== 'undefined' && DESK) ? (f.cloud ? Promise.reject(new Error('online-only file')) : Promise.race([getBookText(f), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 30000))])) : getBookText(f);")
rep("const n = f.children.length + f.versions.length;","const n = (f.children || []).length + (f.versions || []).length;")
NEW4=open(__import__("os").path.join(__import__("os").path.dirname(__file__), "newcode4.js"),encoding="utf-8").read()
k=src.rindex("\nstart();")
NEW5=open(__import__("os").path.join(__import__("os").path.dirname(__file__), "newcode5.js"),encoding="utf-8").read()
src=src[:k]+"\n"+NEW4+"\n"+NEW5+src[k:]
rep("ST.mode = p.m || S.mode[corpusOf(f)] || 'mgv';", "ST.mode = p.m || S.mode[corpusOf(f)] || 'mg';")
# ---- P11: PDF document view inside the reader; the user's clicks come before background work
NEW6=open(__import__("os").path.join(__import__("os").path.dirname(__file__), "newcode6.js"),encoding="utf-8").read()
k=src.rindex("\nstart();")
src=src[:k]+"\n"+NEW6+src[k:]
rep("ST.mode = p.m || S.mode[corpusOf(f)] || 'mg';\n  await showBook();", """ST.mode = p.m || (f.ext === 'pdf' ? (S.pdfMode || 'pdf') : null) || S.mode[corpusOf(f)] || 'mg';
  if (ST.mode === 'pdf' && f.ext !== 'pdf') ST.mode = S.mode[corpusOf(f)] || 'mg';
  ST.pg = p.pg != null ? +p.pg : null;
  await showBook();""")
rep("""async function route(){
  const p = parseHash();
  if (!LIB.ready) return;""", """async function route(){
  const p = parseHash();
  if (!LIB.ready) return;
  pdfTeardown();""")
rep("function place(extra = {}){ const f = LIB.files[ST.bookId]; return Object.assign({ p: f.path, u: ST.unit, m: ST.mode !== 'mgv' ? ST.mode : null, k: ST.sel }, extra); }",
    "function place(extra = {}){ const f = LIB.files[ST.bookId]; return Object.assign({ p: f.path, u: ST.unit, m: ST.mode !== 'mgv' ? ST.mode : null, k: ST.sel, pg: ST.mode === 'pdf' && ST.pg ? ST.pg : null }, extra); }")
rep("""  const f = LIB.files[ST.bookId];
  markTree(f);
  $('#view').innerHTML = `<div id="content"><div class="loading">טוען את ${esc(f.title)}…</div></div>`;""", """  const f = LIB.files[ST.bookId];
  markTree(f);
  if (ST.mode === 'pdf' && f.ext === 'pdf') { await renderPdfView(f, token); return; } // the original document, page by page
  $('#view').innerHTML = `<div id="content"><div class="loading">טוען את ${esc(f.title)}…</div></div>`;""")
rep("function stepUnit(d){ const b = CACHE.get(ST.bookId);", "function stepUnit(d){ if (ST.mode === 'pdf' && $('.pdfv')) { pdfGoPage(PDFV.cur + d); return; } const b = CACHE.get(ST.bookId);")
rep("const zoom = d => { S.fs =", "const zoom = d => { if (ST.mode === 'pdf' && $('.pdfv')) { pdfZoomStep(d > 0 ? 1 : -1); return; } S.fs =")
# PDF.js: private background workers (closing one document no longer stops the shared worker of the others)
rep("""    lib.GlobalWorkerOptions.workerSrc = url; lib.GlobalWorkerOptions.workerPort = new Worker(url);
  }""", """    lib.GlobalWorkerOptions.workerSrc = url; lib.GlobalWorkerOptions.workerPort = new Worker(url);
    PDFW.url = url;
  }""")
rep("""async function pdfToText(file, meta){
  const lib = await ensurePdfJs(); if (!lib) throw new Error('רכיב ה־PDF לא נטען');
  const base = { isEvalSupported: false, disableFontFace: true, useSystemFonts: false };""", """const PDFW = { url: null };
function pdfWorker(kind){
  const lib = window.pdfjsLib; if (!lib || !PDFW.url || !lib.PDFWorker) return undefined;
  if (!PDFW[kind] || PDFW[kind].destroyed) { try { PDFW[kind] = new lib.PDFWorker({ port: new Worker(PDFW.url) }); } catch(e) { return undefined; } }
  return PDFW[kind];
}
const PDF_GATE = { n: 0, q: [] }; // at most two PDFs are converted at a time
async function pdfToText(file, meta){
  if (PDF_GATE.n >= 2) await new Promise(r => PDF_GATE.q.push(r));
  PDF_GATE.n++;
  try { return await pdfToText0(file, meta); } finally { PDF_GATE.n--; const nx = PDF_GATE.q.shift(); if (nx) nx(); }
}
async function pdfToText0(file, meta){
  const lib = await ensurePdfJs(); if (!lib) throw new Error('רכיב ה־PDF לא נטען');
  const base = { isEvalSupported: false, disableFontFace: true, useSystemFonts: false };
  const pw = pdfWorker('text'); if (pw) base.worker = pw;""")
# background index building waits while the user is working
rep("""    const f = list[fi];
    if (INDEX.stop) break;
    const cur = nextP;""", """    const f = list[fi];
    if (INDEX.stop) break;
    await bgPause();
    const cur = nextP;""")
open(sys.argv[2],"w",encoding="utf-8").write(src)
print("ok8")
