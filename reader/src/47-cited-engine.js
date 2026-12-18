/* =====================================================================
   "מצוטט ב…" בתוכנה במחשב: המנוע (Rust), כשהוא מכניס ספר לאינדקס של
   הספרייה, שומר כל הפניה שבו – (בראשית א, ג), (ביצה ב.) – ויודע לומר אילו
   מקומות בספרייה מפנים אל הספר הפתוח (crates/okcore/src/corpus.rs, refs_to).
   החלון כבר לא בונה אינדקס משלו (שקרא כל ספר בספרייה).
   ===================================================================== */
const CITED = new Map(); // book path -> how far the engine's index was when it was asked
/** the places that cite this book, into INDEX.refs (as the window's own index kept them)
    @param {Reader.Book} f */
async function citedLoad(f){
  if (!f || !f.supported) return;
  const at = FAST.st ? FAST.st.ok + '|' + FAST.st.pending : '';
  const was = CITED.get(f.path);
  if (was && (was.at === at || (FAST.st && FAST.st.pending && Date.now() - was.t < 5000))) return was.p; // while the library is being indexed, ask at most every few seconds (an answer on its way is waited for)
  const p = (async () => {
    let r; try { r = await DESK.call('refs_to', { path: f.path }); } catch(e) { CITED.delete(f.path); console.warn('refs_to', e); return; }
    const pre = f.path + '|';
    for (const k of [...INDEX.refs.keys()]) if (k.startsWith(pre)) INDEX.refs.delete(k);
    for (const [place, list] of Object.entries(r)) {
      const L = []; for (const [p, line] of list) { const g = LIB.byPath.get(p); if (g) L.push([g.id, line]); }
      if (L.length) INDEX.refs.set(pre + place, L);
    }
  })();
  CITED.set(f.path, { at, t: Date.now(), p });
  return p;
}
BOOKENG.citedLoad = citedLoad;
