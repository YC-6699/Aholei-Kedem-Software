/* =====================================================================
   A book's number (`f.id`) is its place in the library's list (scanLibrary, 01-core.js),
   so a scan that finds a book more or a book less gives every book after it another
   number. That happens while the program is open: a watched folder or the inbox got a
   file, a duplicate was hidden or shown again, a book was added. Whatever was kept by
   number would then name another book (the open book's number became its neighbour's:
   the next step inside the book opened the neighbour). So at the moment the new list
   takes the old one's place everything kept by number goes with its book (libRenumber),
   and when the scan is over the open book is read again and its view, which is drawn
   with numbers in it, is drawn again at the very spot it was (libShowAgain).
   ===================================================================== */
const RENUM = { moved: false };   // the last scan gave books other numbers
/** `was` is the list that LIB.files has just replaced */
function libRenumber(was: Reader.Book[]): void {
  CACHE.clear();   // the parsed books: kept by number, and of the files as they were before the scan
  const now = LIB.files;
  RENUM.moved = was.some((f, i) => now[i]?.path !== f.path);
  if (!RENUM.moved) return;
  const to = (id: number | null): number | null => {
    const f = id == null ? undefined : was[id];
    return (f && LIB.byPath.get(f.path)?.id) ?? null;   // null: the book is no longer in the library
  };
  ST.bookId = to(ST.bookId); ST.lastBook = to(ST.lastBook);
  srchRenumber(to);   // the search's results (13-search-engine.js)
}
/** after a scan made while the program is open (afterScanQuiet, 09-added-books.js; a whole scan shows its place anew by itself, afterScan) */
async function libShowAgain(): Promise<void> {
  const moved = RENUM.moved;
  RENUM.moved = false;
  if (moved) srchShowAgain();
  // a book's view (its commentaries, its links, its menus) is drawn with numbers in it; the other pages name books by their paths
  const path = parseHash().p, id = ST.bookId;
  if (!path || id == null) return;
  const pdf = ST.mode === 'pdf' && !!$('.pdfv');
  if (pdf && !moved) return;   // a PDF's pages hold nothing of the list
  // The open book went out of the parsed books with all the others, and the view that stayed on the screen had no book
  // behind it: the step to the next chapter and the copy with its source did nothing until the book was opened again.
  // So it is read again first (the view is then drawn at once, with no "loading" in between) and drawn where it was.
  if (!pdf) {
    try { await loadBook(id); } catch { /* the view says what is wrong with the file */ }
    if (ST.bookId !== id || parseHash().p !== path) return;   // the user went elsewhere meanwhile
  }
  const spot = tabSnap();   // where each part of the view is scrolled (86-tab-place.js)
  route();
  tabRestore(spot);
}
