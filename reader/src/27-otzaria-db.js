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
let addDbRoot; // set in 29-library-roots.js

