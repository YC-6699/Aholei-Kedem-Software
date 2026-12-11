/* =====================================================================
   פירוש על ספר הבסיס בתוכנה במחשב: המנוע (Rust) מוצא אילו שורות של פירוש,
   תרגום או נוסח אחר שייכות לאיזה מקום בספר הבסיס – לפי הכתובות, או לפי
   קישורי השורות של אוצריא (crates/okcore/src/bookmap.rs). החלון רק מצייר.
   ===================================================================== */
if (DESK) {
  BOOKENG.mapJS = mapOnto;
  const mapArgs = (bk) => { const s = BOOKENG.src(bk.meta); return s ? Object.assign({ title: bk.meta.title || '' }, s) : null; };
  // what the answer depends on: the base book, the commentary's role, and the Otzaria links in use
  const mapKey = (c, b) => b.id + '|' + (c.meta.role || '') + '|' + (OTZ.ready && !S.otzOff && c.meta.role !== 'version' ? (OTZ.stat && OTZ.stat.t) || 1 : 0);
  /** asks the engine for mapOnto(c, b) and keeps the answer with the commentary */
  BOOKENG.mapFetch = async function(c, b){
    if (!c || !b || !c.meta || !b.meta) return null;
    const k = mapKey(c, b); if (c.engMap && c.engMap.has(k)) return c.engMap.get(k);
    const ca = mapArgs(c), ba = mapArgs(b); if (!ca || !ba) return null;
    const otzOn = OTZ.ready && !S.otzOff && c.meta.role !== 'version';
    let r;
    try {
      r = await DESK.call('book_map', { c: ca, b: ba, role: c.meta.role || '', cn: [c.meta.name, c.meta.title || c.meta.name], bn: [b.meta.name, b.meta.title || b.meta.name], otz: otzOn ? await DESK.otzDir() : null });
    } catch(e) { console.warn('book_map', e); return null; }
    const m = new Map(r.res.map(([uv, blocks]) => [uv, blocks.map(([key, label, idx, v1]) => ({ key, label, idx, v1 }))]));
    if (!c.engMap) c.engMap = new Map();
    c.engMap.set(k, m);
    return m;
  };
  mapOnto = function(c, b){
    const m = c.engMap && c.engMap.get(mapKey(c, b));
    return m || BOOKENG.mapJS(c, b);
  };
  // a commentary is mapped onto its base text as soon as it is opened (the base text is open first)
  const load2 = loadBook;
  loadBook = async function(id){
    const c = await load2(id);
    const t = c && c.meta && c.meta.target;
    if (t != null && CACHE.has(t)) { try { await BOOKENG.mapFetch(c, CACHE.get(t)); } catch(e) { console.warn('map', e); } }
    return c;
  };
}
