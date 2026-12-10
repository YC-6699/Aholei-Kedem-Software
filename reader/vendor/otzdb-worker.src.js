// Worker: reads an Otzaria SQLite library (.db) straight from the disk file, page by page,
// without loading it into memory. SQLite runs as WebAssembly (wa-sqlite); line texts compressed
// with zstd + a dictionary are decoded with zstd-wasm-decoder.
import SQLiteESMFactory from 'wa-sqlite/dist/wa-sqlite.mjs';
import * as SQLite from 'wa-sqlite/src/sqlite-api.js';
import * as VFS from 'wa-sqlite/src/VFS.js';
import sqliteWasm from 'wa-sqlite/dist/wa-sqlite.wasm';
import { createDecoder } from 'zstd-wasm-decoder';

const PAGE = 64 * 1024;           // read the disk in 64 KB blocks
const CACHE_BLOCKS = 512;         // ~32 MB block cache (LRU)
const LOCK_START = 0x40000000, LOCK_END = LOCK_START + 512; // SQLite lock-byte range

class FileVFS extends VFS.Base {
  name = 'okfile';
  files = new Map();   // name -> File
  open = new Map();    // fileId -> { file, cache }
  reader = new FileReaderSync();
  xOpen(name, fileId, flags, pOutFlags) {
    const file = this.files.get(name);
    if (!file) return VFS.SQLITE_CANTOPEN;
    this.open.set(fileId, { file, cache: new Map() });
    pOutFlags.setInt32(0, VFS.SQLITE_OPEN_READONLY, true);
    return VFS.SQLITE_OK;
  }
  xClose(fileId) { this.open.delete(fileId); return VFS.SQLITE_OK; }
  block(f, b) {
    let buf = f.cache.get(b);
    if (buf) { f.cache.delete(b); f.cache.set(b, buf); return buf; }
    const start = b * PAGE, end = Math.min(f.file.size, start + PAGE);
    buf = new Uint8Array(this.reader.readAsArrayBuffer(f.file.slice(start, end)));
    f.cache.set(b, buf);
    if (f.cache.size > CACHE_BLOCKS) f.cache.delete(f.cache.keys().next().value);
    return buf;
  }
  xRead(fileId, pData, iOffset) {
    const f = this.open.get(fileId); if (!f) return VFS.SQLITE_IOERR;
    const want = pData.byteLength; let done = 0;
    while (done < want) {
      const off = iOffset + done; if (off >= f.file.size) break;
      const b = Math.floor(off / PAGE), inB = off - b * PAGE;
      if (b * PAGE < LOCK_END && (b + 1) * PAGE > LOCK_START) {
        // Windows: while another program (e.g. Otzaria) has the database open, SQLite's lock bytes at 1 GB
        // cannot be read. SQLite itself never reads them, so read only the exact bytes it asked for here.
        const n = Math.min(want - done, (b + 1) * PAGE - off, f.file.size - off);
        pData.set(new Uint8Array(this.reader.readAsArrayBuffer(f.file.slice(off, off + n))), done); done += n; continue;
      }
      const buf = this.block(f, b); if (inB >= buf.length) break;
      const n = Math.min(want - done, buf.length - inB);
      pData.set(buf.subarray(inB, inB + n), done); done += n;
    }
    if (done < want) { pData.fill(0, done); return VFS.SQLITE_IOERR_SHORT_READ; }
    return VFS.SQLITE_OK;
  }
  xWrite() { return VFS.SQLITE_READONLY; }
  xTruncate() { return VFS.SQLITE_READONLY; }
  xFileSize(fileId, pSize64) {
    const f = this.open.get(fileId); if (!f) return VFS.SQLITE_IOERR;
    pSize64.setBigInt64(0, BigInt(f.file.size), true);
    return VFS.SQLITE_OK;
  }
  xAccess(name, flags, pResOut) { pResOut.setInt32(0, this.files.has(name) ? 1 : 0, true); return VFS.SQLITE_OK; }
  xDelete() { return VFS.SQLITE_OK; }
  xDeviceCharacteristics() { return VFS.SQLITE_IOCAP_IMMUTABLE; }
}

let sqlite3, vfs, db = null, decoder = null, dictId = null, schema = null;
const td = new TextDecoder();

async function init(){
  if (sqlite3) return;
  const module = await SQLiteESMFactory({ wasmBinary: sqliteWasm });
  sqlite3 = SQLite.Factory(module);
  vfs = new FileVFS();
  sqlite3.vfs_register(vfs, false);
}
async function all(sql){
  const rows = [];
  for await (const stmt of sqlite3.statements(db, sql)) {
    const cols = sqlite3.column_names(stmt);
    while (await sqlite3.step(stmt) === SQLite.SQLITE_ROW) {
      const r = {}; for (let i = 0; i < cols.length; i++) { const v = sqlite3.column(stmt, i); r[cols[i]] = v instanceof Uint8Array ? v.slice() : v; }
      rows.push(r);
    }
  }
  return rows;
}
const isZstd = b => b && b.length >= 4 && b[0] === 0x28 && b[1] === 0xb5 && b[2] === 0x2f && b[3] === 0xfd;
function frameDictId(b){
  const fhd = b[4], single = (fhd >> 5) & 1, df = fhd & 3; let p = 5 + (single ? 0 : 1), id = 0;
  const nb = [0, 1, 2, 4][df]; for (let i = 0; i < nb; i++) id += b[p + i] * 2 ** (8 * i);
  return id;
}
function textOf(v){
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (v instanceof Uint8Array) {
    if (isZstd(v)) {
      if (!decoder) throw new Error('המאגר דחוס במילון שלא נמצא בקובץ');
      const fid = frameDictId(v);
      if (fid && dictId != null && fid !== dictId) throw new Error('המאגר דחוס במילון אחר (' + fid + ')');
      return td.decode(decoder.decompressSync(v));
    }
    return td.decode(v);
  }
  return String(v);
}
function has(table, col){ const t = schema.tables[table]; return !!t && (!col || t.includes(col)); }

async function openDb(file){
  await init();
  if (db) { try { await sqlite3.close(db); } catch(e) {} db = null; }
  vfs.files.clear(); vfs.files.set('lib.db', file);
  db = await sqlite3.open_v2('lib.db', SQLite.SQLITE_OPEN_READONLY, 'okfile');
  schema = { tables: {} };
  for (const r of await all(`SELECT name FROM sqlite_master WHERE type='table'`)) schema.tables[r.name] = (await all(`PRAGMA table_info("${r.name.replace(/"/g, '""')}")`)).map(c => c.name);
  if (!has('book', 'title') || !has('line', 'bookId')) throw new Error('הקובץ אינו מאגר ספרים של אוצריא (חסרות הטבלאות book/line)');
  decoder = null; dictId = null;
  if (has('zstd_dict', 'dict')) {
    const d = (await all(`SELECT id, dict FROM zstd_dict LIMIT 1`))[0];
    if (d && d.dict && d.dict.length) {
      const dict = d.dict;
      dictId = (dict[0] === 0x37 && dict[1] === 0xa4 && dict[2] === 0x30 && dict[3] === 0xec) ? (dict[4] | (dict[5] << 8) | (dict[6] << 16)) + dict[7] * 2 ** 24 : null;
      decoder = await createDecoder({ dictionary: dict });
    }
  }
  if (!decoder) decoder = await createDecoder({});
  const meta = {};
  if (has('schema_meta', 'key')) for (const r of await all(`SELECT key, value FROM schema_meta`)) meta[r.key] = r.value;
  const cats = new Map();
  if (has('category', 'title')) for (const r of await all(`SELECT id, parentId, title FROM category`)) cats.set(r.id, r);
  const pathOf = id => { const out = []; const seen = new Set(); while (id != null && cats.has(id) && !seen.has(id)) { seen.add(id); const c = cats.get(id); out.unshift(c.title); id = c.parentId; } return out; };
  const cols = schema.tables.book;
  const sel = ['id', 'title', cols.includes('categoryId') ? 'categoryId' : 'NULL AS categoryId', cols.includes('totalLines') ? 'totalLines' : 'NULL AS totalLines', cols.includes('orderIndex') ? 'orderIndex' : '0 AS orderIndex', cols.includes('fileType') ? 'fileType' : "'txt' AS fileType"];
  const authors = new Map();
  if (has('book_author') && has('author', 'name')) for (const r of await all(`SELECT ba.bookId AS b, a.name AS n FROM book_author ba JOIN author a ON a.id = ba.authorId`)) { if (!authors.has(r.b)) authors.set(r.b, []); authors.get(r.b).push(r.n); }
  const books = (await all(`SELECT ${sel.join(', ')} FROM book ORDER BY orderIndex, id`)).map(b => ({ id: b.id, title: b.title, cats: pathOf(b.categoryId), lines: b.totalLines, type: b.fileType, authors: authors.get(b.id) || [] }));
  // How lines are stored: a separate line_content table (newer databases) or line.content
  schema.contentTable = has('line_content', 'content') ? 'line_content' : (has('line', 'content') ? 'line' : null);
  if (!schema.contentTable) throw new Error('לא נמצאה עמודת טקסט במאגר');
  // Personal databases number lines as bookId·2^20 + lineIndex + 1: a fast id range read, checked on one book
  schema.idRange = false;
  const probe = (await all(`SELECT id, bookId, lineIndex FROM line ORDER BY id LIMIT 1`))[0];
  if (probe && probe.id === probe.bookId * 1048576 + probe.lineIndex + 1) schema.idRange = true;
  return { meta, books, size: file.size, name: file.name, lastModified: file.lastModified };
}

async function bookText(id, lines){
  id = Math.trunc(+id);
  let rows;
  if (schema.contentTable === 'line_content') {
    if (schema.idRange && lines) {
      const a = id * 1048576 + 1, b = id * 1048576 + lines;
      rows = await all(`SELECT id AS i, content AS c FROM line_content WHERE id BETWEEN ${a} AND ${b} ORDER BY id`);
    } else rows = await all(`SELECT l.lineIndex AS i, c.content AS c FROM line l JOIN line_content c ON c.id = l.id WHERE l.bookId = ${id} ORDER BY l.lineIndex`);
  } else rows = await all(`SELECT lineIndex AS i, content AS c FROM line WHERE bookId = ${id} ORDER BY lineIndex`);
  const out = new Array(rows.length);
  for (let k = 0; k < rows.length; k++) out[k] = textOf(rows[k].c).replace(/\r?\n/g, ' ');
  return out.join('\n');
}

self.onmessage = async (ev) => {
  const { id, op, args } = ev.data;
  try {
    let result;
    if (op === 'open') result = await openDb(args.file);
    else if (op === 'book') result = await bookText(args.id, args.lines);
    else if (op === 'schema') result = schema;
    else throw new Error('unknown op ' + op);
    self.postMessage({ id, ok: true, result });
  } catch (e) {
    self.postMessage({ id, ok: false, error: String(e && e.message || e) });
  }
};
