/* =====================================================================
   אינדקס: חיפוש מהיר + "מצוטט ב…" (קישורים הפוכים)
   ===================================================================== */
const INDEX = { ready: false, blooms: new Map(), have: new Set(), bloomsP: null, refs: new Map(), building: false, stop: false, stale: 0 };
function fnv(s, seed){ let h = seed >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const PFX = /^[והבכלמש]/;
function idxWords(plain){
  return stripAllMarks(plain).replace(/["'׳״`]/g, '').split(/[^א-ת]+/).filter(w => w.length >= 2);
}
function wordVariants(w, add){
  w = w.replace(/[ךםןףץ]/g, c => FINAL[c]);
  const vs = [w]; let x = w; for (let i = 0; i < 3 && x.length > 2 && PFX.test(x); i++) { x = x.slice(1); vs.push(x); }
  for (const v of vs) { add(v); const l = looseW(v); add('L:' + l); for (const sf of ['ים','ות','ה','ת','ו','י','ם','ן','נו','הם','יו','יה','ין','א']) if (v.length > sf.length + 1 && v.endsWith(sf)) add('L:' + looseW(v.slice(0, -sf.length))); }
}
function makeBloom(words){
  const m = Math.min(1 << 23, Math.max(1024, 1 << Math.ceil(Math.log2(words.size * 10 + 1))));
  const bits = new Uint8Array(m >> 3);
  for (const w of words) { const h1 = fnv(w, 2166136261), h2 = fnv(w, 33554467) | 1; for (let k = 0; k < 4; k++) { const p = (h1 + Math.imul(k, h2)) >>> 0 & (m - 1); bits[p >> 3] |= 1 << (p & 7); } }
  return { m, bits };
}
function bloomHas(bl, w){ const h1 = fnv(w, 2166136261), h2 = fnv(w, 33554467) | 1; for (let k = 0; k < 4; k++) { const p = (h1 + Math.imul(k, h2)) >>> 0 & (bl.m - 1); if (!(bl.bits[p >> 3] & (1 << (p & 7)))) return false; } return true; }
const REF_SCAN = /\(([^()\d]{2,40}?)\s+([א-ת][א-ת׳״'"]{0,5})(?:\s*[:,]\s*|\s+)([א-ת][א-ת׳״'"]{0,5})(?:\s*[-–][^)]{0,12})?\)|\(([^()\d]{2,40}?)\s+([א-ת][א-ת׳״'"]{0,5})\s*([.:])\)/g;
function ckOf(f){ return f.size + '|' + f.mtime; }
async function indexBook(f, pre){
  const text = pre != null ? await pre : await getBookText(f);
  const lines = text.split(/\r?\n/);
  const words = new Set(); const refs = []; const seen = new Set();
  const add = w => words.add(w);
  for (let i = 0; i < lines.length; i++) {
    if ((i & 63) === 0) await maybeYield();
    const L = lines[i]; if (!L || /^\s*<h1/i.test(L)) continue;
    const plain = stripTags(L);
    for (const w of idxWords(plain)) if (!seen.has(w)) { seen.add(w); wordVariants(w, add); }
    if (plain.indexOf('(') >= 0) { REF_SCAN.lastIndex = 0; let m; const pl = stripAllMarks(plain); while ((m = REF_SCAN.exec(pl))) refs.push(m[1] ? [m[1], m[2], m[3], '', i] : [m[4], m[5], '', m[6], i]); }
  }
  const bl = makeBloom(words);
  return { v: 2, ck: ckOf(f), m: bl.m, bits: bl.bits, refs };
}
async function buildIndex(onlyStale = true){
  if (INDEX.building) { INDEX.stop = true; return; }
  INDEX.building = true; INDEX.stop = false;
  const have = new Map();
  try { const db = await IDB.open('idx'); await new Promise(res => { const tx = db.transaction('idx'); const st = tx.objectStore('idx'); const rq = st.openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { have.set(c.key, c.value.ck + '|' + (c.value.v || 1)); c.continue(); } else res(); }; rq.onerror = res; }); } catch(e) {}
  const list = LIB.files.filter(f => f.supported && (!onlyStale || have.get(f.path) !== ckOf(f) + '|2'));
  const t0 = performance.now(); let done = 0, lastDraw = 0; SLICE.t = performance.now();
  const readText = f => !f ? null : (typeof DESK !== 'undefined' && DESK) ? (f.cloud ? Promise.reject(new Error('online-only file')) : Promise.race([getBookText(f), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 30000))])) : getBookText(f);
  let nextP = list[0] ? readText(list[0]) : null; if (nextP) nextP.catch(() => {});
  for (let fi = 0; fi < list.length; fi++) {
    const f = list[fi];
    if (INDEX.stop) break;
    await bgPause();
    const cur = nextP; nextP = list[fi + 1] ? readText(list[fi + 1]) : null; if (nextP) nextP.catch(() => {});
    try { const rec = await indexBook(f, cur); IDB.put('bloom', f.path, { m: rec.m, bits: rec.bits }); IDB.put('idx', f.path, { v: rec.v, ck: rec.ck, refs: rec.refs }); } catch(e) { console.warn('index', f.path, e); }
    done++;
    if (performance.now() - lastDraw > 400 || done === list.length) { lastDraw = performance.now();
      const el = (performance.now() - t0) / 1000, left = el / done * (list.length - done);
      $('#libstat').innerHTML = `בונה אינדקס ${done}/${list.length} · נותרו כ־${Math.ceil(left / 60)} דק׳ <a href="#" id="idxStop">עצור</a>`;
      const st = $('#idxStop'); if (st) st.onclick = ev => { ev.preventDefault(); INDEX.stop = true; };
      if ($('#idxProg')) $('#idxProg').textContent = `${done}/${list.length}`;
      await sleep(0);
    }
  }
  // remove entries of files that no longer exist
  const exist = new Set(LIB.files.map(f => f.path));
  for (const p of have.keys()) if (!exist.has(p)) { await IDB.del('idx', p); await IDB.del('bloom', p); }
  for (const p of await IDB.keys('conv')) if (!exist.has(p)) await IDB.del('conv', p);
  INDEX.building = false;
  await loadIndex();
  toast(INDEX.stop ? 'בניית האינדקס נעצרה (אפשר להמשיך מאוחר יותר)' : 'האינדקס מוכן');
}
async function loadIndex(){
  INDEX.blooms = new Map(); INDEX.have = new Set(); INDEX.bloomsP = null; INDEX.refs = new Map(); INDEX.stale = 0;
  let n = 0;
  await importOldIndex();
  try {
    const db = await IDB.open('idx');
    await new Promise(res => { const rq = db.transaction('idx').objectStore('idx').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(); const f = LIB.byPath.get(c.key); const v = c.value; if (f && v.ck === ckOf(f) && v.v === 2) { INDEX.have.add(f.path); n++; for (const r of v.refs || []) { const t = resolveRefCached(r); if (t) { if (!INDEX.refs.has(t)) INDEX.refs.set(t, []); INDEX.refs.get(t).push([f.id, r[4]]); } } } c.continue(); }; rq.onerror = res; });
  } catch(e) {}
  INDEX.ready = n > 0;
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
  return INDEX.bloomsP;
}
const REFC = new Map();
function resolveRefCached(r){
  const ck = r[0] + '|' + r[1] + '|' + r[2] + '|' + r[3];
  if (REFC.has(ck)) return REFC.get(ck);
  const x = r[3] ? resolveRefText(r[0], r[1], null, r[3]) : resolveRefText(r[0], r[1], r[2]);
  const key = x ? LIB.files[x.id].path + '|' + x.u + '|' + (x.v || '') : null;
  REFC.set(ck, key); return key;
}
function refsFor(f, b, e){
  if (!INDEX.ready || !e || !e.addr || !e.addr.length) return [];
  if (b.kind0 === 'daf') return INDEX.refs.get(f.path + '|' + e.addr[0] + '|') || [];
  const v = b.depth === 1 ? e.ord : e.addr[1];
  return INDEX.refs.get(f.path + '|' + e.addr[0] + '|' + v) || [];
}
async function openSources(f, b, e){
  const list = refsFor(f, b, e);
  const u = b.units[ST.unit];
  const body = openPanel(`מצוטט ב־${list.length} מקומות – ${f.title} ${u.title || ''}:${heb(e.ord)}`, `<div class="vcpanel"><div class="row"><input id="srcf" placeholder="סינון לפי שם ספר…" style="flex:1;padding:5px"></div><div id="srcl" class="loading">טוען…</div></div>`);
  const byBook = new Map(); for (const [id, raw] of list) { if (!byBook.has(id)) byBook.set(id, []); byBook.get(id).push(raw); }
  const out = []; let n = 0;
  for (const [id, raws] of byBook) {
    const bk = LIB.files[id];
    let lines; try { lines = (await getBookText(bk)).split(/\r?\n/); } catch(err) { continue; }
    for (const raw of raws.slice(0, 20)) {
      const plain = plainOfHtml(lines[raw] || '');
      out.push(`<div class="res" data-p="${esc(bk.path)}" data-l="${raw}" data-n="${esc(norm(bk.title))}"><div class="rt">${esc(bk.title)}</div>${esc(plain.length > 260 ? plain.slice(0, 260) + '…' : plain)}</div>`);
    }
    if (++n % 10 === 0 && $('#srcl')) $('#srcl').textContent = `טוען… ${n}/${byBook.size}`;
  }
  if (!$('#srcl')) return;
  $('#srcl').className = ''; $('#srcl').innerHTML = out.join('') || '<div class="empty">אין</div>';
  $$('#srcl .res').forEach(d => d.onclick = () => go({ p: d.dataset.p, l: d.dataset.l }));
  $('#srcf').oninput = ev => { const q = norm(ev.target.value); $$('#srcl .res').forEach(d => d.style.display = !q || d.dataset.n.includes(q) ? '' : 'none'); };
}
function updateLibStat(){
  if (INDEX.building) return;
  const nb = LIB.files.filter(f => f.supported).length, nc = LIB.files.filter(f => f.target != null).length;
  let s = `${nb.toLocaleString()} ספרים · ${nc.toLocaleString()} מקושרים`;
  if (INDEX.ready) s += ` · אינדקס ✓${INDEX.stale ? ` (${INDEX.stale} לא מעודכנים)` : ''}`;
  else s += ` · <a href="#" id="idxBuild">בניית אינדקס לחיפוש מהיר</a>`;
  $('#libstat').innerHTML = s;
  const bb = $('#idxBuild'); if (bb) bb.onclick = ev => { ev.preventDefault(); buildIndex(false); };
}

