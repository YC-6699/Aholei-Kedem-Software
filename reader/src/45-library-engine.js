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
      const r = await DESK.call('lib_links', { files: F.map(f => ({ id: f.id, path: f.path, name: f.name, title: f.title || '' })), otz });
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
  BOOKENG.otzJS = otzAugment;
  otzAugment = function(){
    if (!OTZ.ready || S.otzOff) return;
    const r = LIB.linkCore; if (!r || r.of !== LIB.files || !r.otzOn) return BOOKENG.otzJS();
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
  const dupFind0 = dupFind; BOOKENG.dupJS = dupFind0;
  dupFind = async function(onProg){
    const all = (LIB.allFiles || LIB.files).filter(f => f.supported);
    const byPath = new Map(all.map(f => [f.path, f]));
    const books = all.map(f => ({ k: f.path, title: f.title || '', name: f.name, size: f.size || 0, mine: !!f.mine, db: !!f.db, ext: f.ext, role: f.role || null,
      target: f.target != null && LIB.files[f.target] ? LIB.files[f.target].path : null, src: BOOKENG.src(f) || {} }));
    try { await DESK.call('dup_start', { books }); } catch(e) { console.warn('dup_start', e); return dupFind0(onProg); }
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
/* quick open (Ctrl+K): the engine keeps the books' names and ranks them for every key typed
   (the quick open window itself was removed from the program; this stays for when it has a new place) */
if (DESK && typeof qkBooks === 'function') {
  const QKE = { of: null, n: -1, res: null, busy: null };
  BOOKENG.qkJS = qkBooks;
  const qkSend = () => {
    if (QKE.of === LIB.files && QKE.n === LIB.files.length) return QKE.busy;
    QKE.of = LIB.files; QKE.n = LIB.files.length; QKE.res = null;
    const books = LIB.files.filter(f => f.supported).map(f => [f.id, f.title || '', f.name, f.dirs.join(' '), authorOf(f) || '', f.target == null]);
    return (QKE.busy = DESK.call('qk_index', { books }).catch(e => { console.warn('qk_index', e); QKE.of = null; }));
  };
  BOOKENG.qkFind = async (q, max = 40) => {
    await qkSend();
    const recent = {}; (S.history || []).forEach((h, i) => { const f = LIB.byPath.get(h.params.p); if (f && recent[f.id] == null) recent[f.id] = i; });
    const ids = await DESK.call('qk_find', { q, max, recent });
    return ids.map(id => LIB.files[id]).filter(Boolean);
  };
  // the list is drawn at once from the last answer, and again when the engine answers for what is typed now
  qkBooks = function(q, max = 40){
    const key = q + '|' + max;
    if (QKE.res && QKE.res.key === key && QKE.res.of === LIB.files) return QKE.res.list;
    BOOKENG.qkFind(q, max).then(list => {
      QKE.res = { key, list, of: LIB.files };
      if (QK.open && $('#qkin').value.trim() === q) qkDraw();
    }).catch(e => console.warn('qk_find', e));
    return QKE.res && QKE.res.of === LIB.files ? QKE.res.list : [];
  };
  // Enter opens the first book for what is typed now, so it waits for the engine's answer
  document.addEventListener('keydown', async e => {
    if (e.key !== 'Enter' || !e.target || e.target.id !== 'qkin') return;
    const q = e.target.value.trim();
    if (!q || (QKE.res && QKE.res.key === q + '|40' && QKE.res.of === LIB.files)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const nt = e.ctrlKey || e.metaKey;
    try { QKE.res = { key: q + '|40', list: await BOOKENG.qkFind(q, 40), of: LIB.files }; } catch(err) { console.warn(err); }
    qkDraw(); qkRun(QK.sel, nt);
  }, true);
}
