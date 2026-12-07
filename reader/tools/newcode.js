
/* =====================================================================
   מאגרי אוצריא (‎.db‎): קריאה ישירה מהקובץ, בלי לחלץ ובלי לטעון לזיכרון
   ===================================================================== */
const OTZDB = new Map(); // root name -> { w, call, info, sig }
const DB_EXT = /\.(db|sqlite|sqlite3)$/i;
const dbRootName = n => n.replace(DB_EXT, '');
function otzdbWorker(){
  const src = $('#otzdb-worker').textContent;
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  let n = 0; const pend = new Map();
  w.onmessage = e => { const p = pend.get(e.data.id); if (!p) return; pend.delete(e.data.id); e.data.ok ? p[0](e.data.result) : p[1](new Error(e.data.error)); };
  w.onerror = e => { for (const p of pend.values()) p[1](new Error(e.message || 'שגיאה ברכיב המאגר')); pend.clear(); };
  return { w, call: (op, args) => new Promise((a, b) => { const id = ++n; pend.set(id, [a, b]); w.postMessage({ id, op, args }); }) };
}
async function otzdbOpen(name, file){
  const sig = file.size + '|' + file.lastModified;
  const cur = OTZDB.get(name);
  if (cur && cur.sig === sig) return cur;
  if (cur) cur.w.terminate();
  const c = otzdbWorker();
  c.info = await c.call('open', { file }); c.sig = sig;
  OTZDB.set(name, c);
  return c;
}
const safeSeg = s => String(s || '').replace(/[\/\\]/g, '∕').replace(/\s+/g, ' ').trim() || 'ללא שם';
async function dbRootEntries(r, raw){
  const file = r.dbFile || await r.handle.getFile();
  $('#libstat').textContent = `פותח את המאגר ${r.name}…`;
  const c = await otzdbOpen(r.name, file);
  const used = new Set();
  for (const b of c.info.books) {
    if (b.type && !/^(txt|)$/i.test(b.type)) continue; // PDF-only entries have no text lines
    let p = [r.name, ...b.cats.map(safeSeg), safeSeg(b.title)].join('/');
    if (used.has(p)) p += ' (' + b.id + ')';
    used.add(p);
    const nm = p.split('/').pop() + '.txt';
    raw.push({ path: p + '.txt', name: nm, db: true, title: b.title, size: b.lines || 0, mtime: file.lastModified, author: b.authors.join(', '),
      getFile: async () => new File([await c.call('book', { id: b.id, lines: b.lines })], nm, { type: 'text/plain', lastModified: file.lastModified }) });
  }
}
async function addDbRoot(){
  const add = async (h, f) => {
    const name = dbRootName((h || f).name);
    if (LIB.roots.some(r => r.name === name)) { toast('המאגר כבר בספרייה'); return; }
    toast('פותח את המאגר…');
    try { await otzdbOpen(name, f || await h.getFile()); }
    catch(e) { toast('לא ניתן לפתוח את המאגר: ' + (e.message || e), 7000); return; }
    LIB.roots.push(h ? { name, handle: h } : { name, dbFile: f });
    if (h) await IDB.set('roots', LIB.roots.filter(r => r.handle).map(r => r.handle));
    await scanLibrary(); afterScan(); toast(`המאגר ${name} נוסף לספרייה: ${OTZDB.get(name).info.books.length.toLocaleString()} ספרים`, 5000);
  };
  if (window.showOpenFilePicker) {
    try { const [h] = await window.showOpenFilePicker({ id: 'ohalei-kedem-db', types: [{ description: 'מאגר ספרים של אוצריא', accept: { 'application/octet-stream': ['.db', '.sqlite', '.sqlite3'] } }] }); if (h) await add(h, null); return; }
    catch(e) { if (e.name === 'AbortError') return; }
  }
  let inp = $('#dbpick');
  if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.id = 'dbpick'; inp.accept = '.db,.sqlite,.sqlite3'; inp.hidden = true; document.body.appendChild(inp); }
  inp.onchange = () => { const f = inp.files[0]; inp.value = ''; if (f) add(null, f); };
  inp.click();
}

/* =====================================================================
   פתיחה מהירה (Ctrl+K): ספרים, מקומות, אחרונים, סימניות ופקודות
   ===================================================================== */
const QK = { open: false, items: [], sel: 0, idx: null, idxN: -1 };
(function(){
  const st = document.createElement('style');
  st.textContent = `#qk{position:fixed;inset:0;background:rgba(20,16,10,.35);display:none;z-index:50;align-items:flex-start;justify-content:center;padding-top:9vh}
#qk.open{display:flex}
#qkbox{width:min(680px,94vw);background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.3);overflow:hidden;font-family:var(--ui)}
#qkin{width:100%;border:0;border-bottom:1px solid var(--line);padding:14px 16px;font-size:18px;background:transparent;color:var(--ink);outline:none}
#qklist{max-height:60vh;overflow:auto;margin:0;padding:4px 0;list-style:none}
#qklist li{padding:7px 16px;cursor:pointer;display:flex;gap:10px;align-items:baseline}
#qklist li[aria-selected=true]{background:var(--sel)}
#qklist .qkt{font-size:15px;font-weight:600}
#qklist .qks{color:var(--muted);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
#qklist .qkg{padding:6px 16px 2px;color:var(--muted);font-size:11px;cursor:default;font-weight:bold}
#qkhint{padding:6px 16px;color:var(--muted);font-size:11px;border-top:1px solid var(--line)}
#qklist mark{background:var(--hl);color:inherit;padding:0}
:focus-visible{outline:2px solid var(--accent2);outline-offset:2px}`;
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'qk';
  d.innerHTML = `<div id="qkbox" role="dialog" aria-modal="true" aria-label="פתיחה מהירה"><input id="qkin" role="combobox" aria-expanded="true" aria-controls="qklist" aria-autocomplete="list" autocomplete="off" placeholder="שם ספר, מחבר, תיקייה או מקום (למשל: ברכות ה.)"><ul id="qklist" role="listbox" aria-label="תוצאות"></ul><div id="qkhint">↑↓ בחירה · Enter פתיחה · Ctrl+Enter בלשונית חדשה · Esc סגירה</div></div><div id="qklive" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></div>`;
  document.body.appendChild(d);
  d.addEventListener('mousedown', e => { if (e.target === d) qkClose(); });
})();
const qkLoose = s => norm(s).split(' ').map(w => w.length > 2 ? w[0] + w.slice(1).replace(/[וי]/g, '') : w).join(' ');
function qkIndex(){
  if (QK.idx && QK.idxN === LIB.files.length && QK.idxV === LIB.files) return QK.idx;
  QK.idx = LIB.files.filter(f => f.supported).map(f => {
    const t = norm(f.title || f.name), n = norm(f.name), dirs = norm(f.dirs.join(' ')), au = norm(authorOf(f) || '');
    return { f, t, n, dirs, au, lt: qkLoose(f.title || f.name) + ' ' + qkLoose(f.name), all: t + ' ' + n + ' ' + au + ' ' + dirs };
  });
  QK.idxN = LIB.files.length; QK.idxV = LIB.files;
  return QK.idx;
}
function qkBooks(q, max = 40){
  const nq = norm(q); if (!nq) return [];
  const toks = nq.split(' '), lq = qkLoose(q), ltoks = lq.split(' ');
  const recent = new Map((S.history || []).map((h, i) => [h.params.p, i]));
  const out = [];
  for (const x of qkIndex()) {
    let s = 0;
    if (x.t === nq || x.n === nq) s = 100;
    else if (x.t.startsWith(nq) || x.n.startsWith(nq)) s = 85;
    else if (x.t.includes(nq) || x.n.includes(nq)) s = 70;
    else if (toks.every(t => x.t.includes(t) || x.n.includes(t))) s = 60;
    else if (toks.every(t => x.all.includes(t))) s = 40;
    else if (ltoks.every(t => x.lt.includes(t))) s = 30; // מלא/חסר
    if (!s) continue;
    if (recent.has(x.f.path)) s += 12 - Math.min(12, recent.get(x.f.path));
    if (x.f.target == null) s += 3; // main books before their commentaries
    s -= Math.min(10, (x.t.length - nq.length) / 6);
    out.push([s, x.f]);
  }
  out.sort((a, b) => b[0] - a[0] || a[1].title.length - b[1].title.length);
  return out.slice(0, max).map(a => a[1]);
}
function qkRefTarget(q){ // "בראשית א ג", "ברכות ה." → book + place
  const toks = q.trim().replace(/([.:])/g, ' $1 ').split(/\s+/).filter(Boolean);
  if (toks.length < 2) return null;
  for (let n = Math.min(toks.length - 1, 7); n >= 1; n--) {
    const name = norm(toks.slice(0, n).join(' '));
    let id = LIB.keyMap.get(name);
    if (id == null) { const s = LIB.shortMap.get(name); if (s && s.length) id = (s.find(x => !x.coll) || s[0]).id; }
    if (id == null) id = LIB.titleMap.get(name);
    if (id != null && toks.slice(n).some(t => gem(t) > 0 || /^\d+$/.test(t))) return LIB.files[id];
  }
  return null;
}
function qkHl(text, q){
  const t = esc(text); const nq = norm(q); if (!nq) return t;
  const words = nq.split(' ').filter(w => w.length > 1).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return t;
  try { return t.replace(new RegExp('(' + words.join('|') + ')', 'g'), '<mark>$1</mark>'); } catch(e) { return t; }
}
function qkBuild(q){
  const items = []; q = q.trim();
  const book = f => ({ kind: 'book', title: f.title, sub: f.dirs.join(' › ') + (authorOf(f) ? ' · ' + authorOf(f) : ''), run: nt => { const p = { p: f.path }; nt ? openInNewTab(p) : go(p); } });
  if (!q) {
    const hist = (S.history || []).slice(0, 8);
    if (hist.length) { items.push({ group: 'נקראו לאחרונה' }); for (const h of hist) items.push({ kind: 'hist', title: h.title, sub: h.label || '', run: nt => nt ? openInNewTab(h.params) : go(h.params) }); }
    const bm = (S.bookmarks || []).slice(0, 5);
    if (bm.length) { items.push({ group: 'סימניות' }); for (const h of bm) items.push({ kind: 'bm', title: '🔖 ' + h.title, sub: h.label || '', run: nt => nt ? openInNewTab(h.params) : go(h.params) }); }
    items.push({ group: 'פעולות' });
    items.push({ kind: 'cmd', title: '🔍 חיפוש בכל הספרייה', sub: 'Ctrl+Shift+F', run: () => go({ search: 1 }) });
    items.push({ kind: 'cmd', title: '🧹 ניקוי כפולים', sub: 'הסתרה מהתוכנה בלבד, בלי לגעת בקבצים', run: () => go({ dups: 1 }) });
    items.push({ kind: 'cmd', title: '⚙ המאגר הקבוע', sub: 'התיקיות שהתוכנה מציגה תמיד', run: () => fxSetup() });
    return items;
  }
  const rf = qkRefTarget(q);
  if (rf) items.push({ kind: 'ref', title: '↪ מעבר ל' + q, sub: rf.title, run: () => gotoRef(q) });
  const books = qkBooks(q);
  if (books.length) { items.push({ group: `ספרים (${books.length}${books.length >= 40 ? '+' : ''})` }); for (const f of books) items.push(book(f)); }
  items.push({ group: 'פעולות' });
  items.push({ kind: 'cmd', title: `🔍 חיפוש "${q}" בכל הספרייה`, sub: 'עם קידומות, מלא וחסר וסיומות', run: () => { const words = q.split(/\s+/).filter(Boolean); SRCH.q = { mode: 'basic', terms: words.map(w => ({ text: w, pre: true, plene: true, suf: true })), not: '', dist: 5, order: false, notes: false, cats: (SRCH.q && SRCH.q.cats) || null }; S.lastSearch = SRCH.q; save(); SRCH.pendingRun = true; if (/search=/.test(location.hash) || (S.tabs && S.tabs[S.tabIdx] && S.tabs[S.tabIdx].params && S.tabs[S.tabIdx].params.search)) { SRCH.pendingRun = false; renderSearchPage(true); } else go({ search: 1 }); } });
  if (!LIB.ready) items.push({ kind: 'cmd', title: '📁 פתיחת הספרייה', sub: '', run: () => addRoot() });
  return items;
}
function qkDraw(){
  const list = $('#qklist'); const q = $('#qkin').value;
  QK.items = qkBuild(q);
  const firstSel = QK.items.findIndex(x => !x.group); QK.sel = firstSel < 0 ? 0 : firstSel;
  list.innerHTML = QK.items.map((x, i) => x.group ? `<li class="qkg" role="presentation">${esc(x.group)}</li>` : `<li id="qk${i}" role="option" data-i="${i}" aria-selected="${i === QK.sel}"><span class="qkt">${qkHl(x.title, q)}</span><span class="qks">${esc(x.sub || '')}</span></li>`).join('');
  $('#qkin').setAttribute('aria-activedescendant', 'qk' + QK.sel);
  const n = QK.items.filter(x => x.kind === 'book').length;
  $('#qklive').textContent = q ? `${n} ספרים` : '';
}
function qkMove(d){
  if (!QK.items.length) return;
  let i = QK.sel; do { i = (i + d + QK.items.length) % QK.items.length; } while (QK.items[i].group && i !== QK.sel);
  QK.sel = i;
  $$('#qklist [role=option]').forEach(li => li.setAttribute('aria-selected', +li.dataset.i === i));
  $('#qkin').setAttribute('aria-activedescendant', 'qk' + i);
  const el = $('#qk' + i); if (el) el.scrollIntoView({ block: 'nearest' });
}
function qkRun(i, nt){ const x = QK.items[i]; if (!x || x.group) return; qkClose(); try { x.run(nt); } catch(e) { console.warn(e); } }
function qkOpen(){
  QK.open = true; QK.prevFocus = document.activeElement;
  $('#qk').classList.add('open'); const inp = $('#qkin'); inp.value = ''; qkDraw(); inp.focus();
}
function qkClose(){ QK.open = false; $('#qk').classList.remove('open'); if (QK.prevFocus && QK.prevFocus.focus) try { QK.prevFocus.focus(); } catch(e) {} }
let qkT = null;
$('#qkin').addEventListener('input', () => { clearTimeout(qkT); qkT = setTimeout(qkDraw, 60); });
$('#qkin').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); qkMove(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); qkMove(-1); }
  else if (e.key === 'Enter') { e.preventDefault(); clearTimeout(qkT); if (qkT) { qkDraw(); qkT = null; } qkRun(QK.sel, e.ctrlKey || e.metaKey); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); qkClose(); }
  else if (e.key === 'Tab') { e.preventDefault(); qkMove(e.shiftKey ? -1 : 1); }
});
$('#qklist').addEventListener('click', e => { const li = e.target.closest('[role=option]'); if (li) qkRun(+li.dataset.i, e.ctrlKey || e.metaKey); });
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K' || e.key === 'ל' || e.code === 'KeyK')) { e.preventDefault(); e.stopPropagation(); QK.open ? qkClose() : qkOpen(); }
}, true);
