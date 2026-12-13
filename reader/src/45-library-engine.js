/* =====================================================================
   הספרייה כולה בתוכנה במחשב: המנוע (Rust) מוצא אילו ספרים הם נוסחים
   של אותו ספר, ואילו הם פירושים ותרגומים של איזה ספר (crates/okcore/src/library.rs).
   החלון מוסיף רק את הקישורים הידניים של המשתמש.
   ===================================================================== */
if (DESK) {
  prepareLinks = async function(){
    LIB.linkCore = null;
    const F = LIB.files.filter(f => f.supported);
    try {
      const otz = OTZ.ready ? await DESK.otzDir() : null;
      // books the engine listed (lib_scan) go by their number; the others in full
      const byNum = LIB.scanN != null && F.every(f => f.g != null);
      const r = await DESK.call('lib_links', byNum ? { scan: LIB.scanN, gs: F.map(f => f.g), ids: F.map(f => f.id), otz } : { files: F.map(f => ({ id: f.id, path: f.path, name: f.name, title: f.title || '' })), otz });
      r.of = LIB.files; r.otzOn = !!otz; LIB.linkCore = r;
    } catch(e) { console.warn('lib_links', e); }
  };
  linkCoreEngine = function(F){
    const r = LIB.linkCore;
    if (!r || r.of !== LIB.files || r.n !== F.length) return false;
    F.forEach((f, i) => {
      const [title, coll, commRoot, commish, k2, target, role, label, group] = r.files[i];
      f.title = title; f.coll = coll; f.commRoot = commRoot; f.commish = commish; if (k2 != null) f.k2 = k2;
      f.target = target; f.role = role; f.label = label; f.group = group; f.children = []; f.versions = [];
    });
    LIB.keyMap = new Map(r.keyMap); LIB.shortMap = new Map(r.shortMap); LIB.titleMap = new Map(r.titleMap);
    return true;
  };
  /* Otzaria's commentaries on their base books: the engine matched the books by name and made the
     labels (lib_links → otz); here only the user's own links are respected */
  otzAugment = function(){
    if (!OTZ.ready || S.otzOff) return;
    const r = LIB.linkCore; if (!r || r.of !== LIB.files || !r.otzOn) return;
    let added = 0;
    for (const [si, ti, role, lab] of r.otz) {
      const src = LIB.files[si], tgt = LIB.files[ti];
      if (!src || !tgt || src.role === 'version' || (S.overrides || {})[src.path] !== undefined) continue;
      if (tgt.target === src.id || src.target === tgt.id) continue;
      if (src.target != null) { const old = LIB.files[src.target]; old.children = old.children.filter(x => x !== src.id); }
      src.target = tgt.id; src.role = role; src.otz = true; src.label = lab;
      src.group = src.group && src.group !== 'פירושים' ? src.group : 'קישורי אוצריא';
      tgt.children.push(src.id); added++;
    }
    OTZ.added = added;
  };
  // the Otzaria links came (or changed): the engine matches them again before the library is linked
  const otzApply0 = otzApply;
  otzApply = async function(){ if (!OTZ.ready || !LIB.ready) return; await prepareLinks(); otzApply0(); };
}
/* the duplicates tool: the engine reads the books and compares them (crates/okcore/src/dups.rs);
   which copies are checked for hiding is decided here (it depends on the Otzaria links) */
if (DESK) {
  dupFind = async function(onProg){
    const all = (LIB.allFiles || LIB.files).filter(f => f.supported);
    const byPath = new Map(all.map(f => [f.path, f]));
    const books = all.map(f => ({ k: f.path, title: f.title || '', name: f.name, size: f.size || 0, mine: !!f.mine, db: !!f.db, ext: f.ext, role: f.role || null,
      target: f.target != null && LIB.files[f.target] ? LIB.files[f.target].path : null, src: BOOKENG.src(f) || {} }));
    await DESK.call('dup_start', { books });
    let r;
    for (;;) {
      await sleep(400);
      if (DUP.stop) await DESK.call('dup_stop', {});
      r = await DESK.call('dup_status', {});
      if (r.msg) onProg(r.msg);
      if (r.done) break;
    }
    // books that Otzaria's commentaries are linked to line by line, or that other books comment on
    const targeted = new Set(); for (const x of LIB.files) if (x.target != null && !x.mine && (x.role === 'comm' || x.role === 'trans')) targeted.add(x.target);
    const linked = f => !f.mine && ((OTZ.ready && (OTZ.byTgt.has(norm(f.name)) || OTZ.bySrc.has(norm(f.name)))) || targeted.has(f.id));
    const out = [];
    for (const g of r.groups || []) {
      const items = g.items.map(p => byPath.get(p)).filter(Boolean); if (items.length < 2) continue;
      const keep = items[0], kind = g.kind, sim = g.sim;
      const hide = items.slice(1).filter(f => kind === 'same' || (kind === 'text' && !f.mine && !linked(f)));
      out.push({ items, keep, kind, sim, hide: new Set(hide.map(f => f.path)), linked: new Set(items.filter(linked).map(f => f.path)) });
    }
    out.sort((a, b) => (a.kind === 'title') - (b.kind === 'title') || b.items.length - a.items.length);
    return out;
  };
}
