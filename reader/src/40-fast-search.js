/* =====================================================================
   חיפוש מהיר בספרייה (בתוכנה במחשב): אינדקס של המנוע (Rust) מחזיר את
   השורות שיכולות להתאים, והבדיקה המדויקת נעשית כאן, כמו בחיפוש הרגיל.
   ספרים שאינם באינדקס (Word, PDF, טקסט בלי כותרות) נסרקים כרגיל.
   ===================================================================== */
const FAST = { sent: new Set(), skip: new Set(), st: null, timer: 0, gen: 0 };
/** the books the engine can index: text books on the disk, and books of an Otzaria database */
function fastBooks(){
  const out = [];
  for (const f of LIB.files) {
    if (!f.supported || f.ext !== 'txt') continue;
    if (f.pack) { out.push({ k: f.path, pack: f.pack.path, id: f.pack.id, h: f.pack.hash || null }); continue; }
    if (f.db) { if (f.dbPath && f.dbId != null) out.push({ k: f.path, db: f.dbPath, id: f.dbId, n: f.dbLines == null ? null : f.dbLines }); continue; }
    const p = deskPathOf(f); if (p) out.push({ k: f.path, p });
  }
  return out;
}
async function fastSync(){
  if (!DESK || !LIB.files) return;
  const books = fastBooks(); const gen = ++FAST.gen;
  try { FAST.st = await DESK.call('corpus_sync', { books }); } catch(e) { console.warn('corpus_sync', e); return; }
  if (gen !== FAST.gen) return;
  FAST.sent = new Set(books.map(b => b.k)); FAST.skip = new Set(FAST.st.skip || []);
  fastPoll(gen);
}
function fastPoll(gen){
  clearTimeout(FAST.timer);
  if (!FAST.st || FAST.st.ready || !FAST.st.pending) return;
  FAST.timer = setTimeout(async () => {
    if (gen !== FAST.gen) return;
    try { FAST.st = await DESK.call('corpus_status', {}); FAST.skip = new Set(FAST.st.skip || []); } catch(e) { return; }
    fastPoll(gen);
  }, 3000);
}
/** a short line for the search page: how far the fast index is */
function fastNote(){
  const s = FAST.st; if (!DESK || !s || !s.books) return '';
  return s.pending ? `האינדקס המהיר נבנה ברקע: ${s.ok.toLocaleString()} מתוך ${(s.books - s.skip.length).toLocaleString()} ספרים` : '';
}
/** returns null when the fast index cannot answer (the caller then reads every book), else { total, rest } */
async function fastSearch(q, list, catSet, testLine, MAX, progress){
  const s = FAST.st;
  if (!DESK || !s || !s.ready || !s.ok) return null;
  const terms = q.terms.filter(t => t.text.trim()).map(t => ({ alts: t.text.split(/\s*\|\s*|\s+או\s+/).map(x => normW(x.trim())).filter(Boolean), suf: !!t.suf }));
  if (!terms.some(t => t.alts.length && !t.alts.some(a => /[*?]/.test(a)))) return null; // nothing to narrow by
  const byPath = new Map(); for (const f of LIB.files) byPath.set(f.path, f);
  const inIndex = f => FAST.sent.has(f.path) && !FAST.skip.has(f.path) && !stale.has(f.path);
  const stale = new Set();
  let total = 0, offset = 0, last = performance.now();
  for (;;) {
    let page;
    try { page = await DESK.call('corpus_search', { terms, offset, limit: 4000 }); } catch(e) { console.warn('corpus_search', e); return total ? { total, rest: list.filter(f => !inIndex(f)) } : null; }
    for (const k of page.stale || []) stale.add(k);
    for (const it of page.items) {
      const f = byPath.get(it.k);
      if (!f || !f.supported || (catSet && !catSet.has(categoryOf(f)))) continue;
      if (testLine(f, it.l, it.t, () => it.r)) total++;
      if (total >= MAX) break;
    }
    offset += page.items.length;
    if (SRCH.stop || total >= MAX || !page.items.length || offset >= page.total) break;
    if (performance.now() - last > 400) { last = performance.now(); progress(total); }
    await maybeYield();
  }
  if (stale.size) setTimeout(fastSync, 500); // changed books: index them again
  return { total, rest: list.filter(f => !inIndex(f)) };
}
{ // keep the index in step with the library
  const as0 = afterScan; afterScan = function(){ const r = as0.apply(this, arguments); setTimeout(fastSync, 4000); return r; };
  const aq0 = afterScanQuiet; afterScanQuiet = function(){ const r = aq0.apply(this, arguments); setTimeout(fastSync, 2000); return r; };
}
