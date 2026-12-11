/* =====================================================================
   "מצוטט ב…" בתוכנה במחשב: המנוע (Rust), כשהוא מכניס ספר לאינדקס של
   הספרייה, שומר כל הפניה שבו – (בראשית א, ג), (ביצה ב.) – ויודע לומר אילו
   מקומות בספרייה מפנים אל הספר הפתוח (crates/okcore/src/corpus.rs, refs_to).
   החלון כבר לא בונה אינדקס משלו (שקרא כל ספר בספרייה).
   ===================================================================== */
if (DESK) {
  const CITED = new Map(); // book path -> how far the engine's index was when it was asked
  BOOKENG.indexJS = { loadIndex, buildIndex, ensureBlooms };
  loadIndex = async function(){
    INDEX.blooms = new Map(); INDEX.have = new Set(); INDEX.refs = new Map(); INDEX.stale = 0; INDEX.bloomsP = Promise.resolve();
    INDEX.ready = true; INDEX.engine = true; CITED.clear();
    if (typeof updateLibStat === 'function') updateLibStat();
  };
  // the engine keeps its index up to date by itself
  buildIndex = async function(){ fastSync(); };
  ensureBlooms = function(){ return Promise.resolve(); };
  /** the places that cite this book, into INDEX.refs (as the window's own index kept them) */
  async function citedLoad(f){
    if (!f || !f.supported) return;
    const at = FAST.st ? FAST.st.ok + '|' + FAST.st.pending : '';
    if (CITED.get(f.path) === at) return;
    CITED.set(f.path, at);
    let r; try { r = await DESK.call('refs_to', { path: f.path }); } catch(e) { CITED.delete(f.path); console.warn('refs_to', e); return; }
    const pre = f.path + '|';
    for (const k of [...INDEX.refs.keys()]) if (k.startsWith(pre)) INDEX.refs.delete(k);
    for (const [place, list] of Object.entries(r)) {
      const L = []; for (const [p, line] of list) { const g = LIB.byPath.get(p); if (g) L.push([g.id, line]); }
      if (L.length) INDEX.refs.set(pre + place, L);
    }
  }
  BOOKENG.citedLoad = citedLoad;
  const load1 = loadBook;
  loadBook = async function(id){
    const b = await load1(id);
    try { await citedLoad(LIB.files[id]); } catch(e) { console.warn('cited', e); }
    return b;
  };
}
