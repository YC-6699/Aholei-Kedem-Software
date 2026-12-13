/* =====================================================================
   מאגרי אוצריא (‎.db‎): קריאה ישירה מהקובץ, בלי לחלץ ובלי לטעון לזיכרון
   ===================================================================== */
const OTZDB = new Map(); // root name -> { w, call, info, sig }
const DB_EXT = /\.(db|sqlite|sqlite3)$/i;
const dbRootName = n => n.replace(DB_EXT, '');
// an Otzaria db is read by the engine (otzdb.rs): the desktop program sets otzdbOpen (33-desktop.js)
let otzdbOpen = async function(){ throw new Error('מאגר אוצריא נפתח רק בתוכנה'); };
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
    raw.push({ path: p + '.txt', name: nm, db: true, dbPath: file.path || null, dbId: b.id, dbLines: b.lines, title: b.title, size: b.lines || 0, mtime: file.lastModified, author: b.authors.join(', '),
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

