/* =====================================================================
   The books added in the program itself ("הוספת ספרים", 09-added-books.js) are the
   engine's (crates/okcore/src/added.rs): it keeps a copy of each file in a folder of
   the program's data, and that folder is a place of the library like any folder of the
   user's, so an added book is listed, opened and searched as every book is. The window
   only has the file's bytes (a chosen or dropped file comes without its path), so it
   sends them part by part; the user's own file is only read.
   Until Dec 2026 the files were kept in the window's own storage, where the engine
   could not read them: such a book was listed and could not be opened. What is still
   there goes to the engine once, after the library opened (addedMoveOld).
   ===================================================================== */
const ADDED_PART = 3 << 20;   // bytes of a file in one request (3 MB: four as base64)
/** a part of a file as base64 */
function addedB64(part: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); res(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => rej(r.error ?? new Error('הקובץ לא נקרא'));
    r.readAsDataURL(part);
  });
}
/** sends a file to the engine, which keeps it among the added books under this name (a book of that name is replaced) */
async function addedSend(file: Blob, name: string, onPart?: (sent: number) => void): Promise<void> {
  for (let at = 0; ;) {
    const end = Math.min(file.size, at + ADDED_PART);
    at = await DESK.call('added_put', { name, b64: await addedB64(file.slice(at, end)), at, last: end >= file.size });
    if (onPart) onPart(at);
    if (end >= file.size) return;
  }
}
/** the added books as a place of the library, or null while there are none */
async function addedRoot(): Promise<Reader.Root | null> {
  const info = await DESK.call('added_info', {});
  return info.files.length ? { name: ADDED_ROOT, handle: new DESK.DDirHandle(info.dir, ADDED_ROOT), mine: true, added: true } : null;
}
/** the list of the library's places after a book was added or taken out: the place of the added books is there while it has a book */
async function addedPlace(): Promise<void> {
  const r = await addedRoot();
  LIB.roots = LIB.roots.filter(x => !x.added);
  if (r) LIB.roots.push(r);
}
let addedMoving: Promise<void> | null = null;
/** the files an older version kept in the window's own storage go to the engine, each leaving the storage once it is whole
    there, and then they join the library. After the library opened (fxOpenLibrary), never before: a start does not wait for
    it. The main window only, and one at a time: two would send the same files. */
function addedMoveOld(): void {
  if (addedMoving || !isMainWin()) return;
  addedMoving = (async () => {
    let n = 0;
    for (const x of await addedFiles()) {
      try { await addedSend(x.blob, x.name); await IDB.del('files', x.key); n++; }
      catch(e) { console.warn('added book', x.name, e); }   // it stays where it was, and is tried again at the next start
    }
    if (n) { await addedPlace(); await scanLibrary({ keepRaw: true }); afterScanQuiet(); }
  })().finally(() => { addedMoving = null; });
}
/** every added book is taken out of the program (wipeLibrary, 34-clean-look.js): the program's own copies, never the user's files */
async function addedWipe(): Promise<void> {
  for (const f of (await DESK.call('added_info', {})).files) await DESK.call('added_remove', { name: f.name });
}
