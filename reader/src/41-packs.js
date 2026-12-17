/* =====================================================================
   חבילות ספרים (‎.eshkolot‎, PACK_EXT): הפורמט של התוכנה עצמה.
   החבילה קובעת את העץ, את הסדר, את השמות ואת פרטי כל ספר – לא הקוד.
   כמה חבילות מוצגות יחד כספרייה אחת: ספר שנמצא בשתי חבילות מוצג
   מהחבילה שהעדיפות שלה גבוהה יותר (למשל ספר יסוד מדויק במקום אוצריא).
   בגרסה השולחנית בלבד (החבילה נקראת על ידי התוכנה, לא בדף).
   ===================================================================== */
const PACKS = { list: [], gone: [], cat: null, dirOrd: new Map(), root: 'חבילות הספרים' };
/** The packs' fixed order wherever they are listed (the owner's rule, Dec 2026): אשכולות, אוצריא, ספרים שאינם
    באוצריא, and after them the others (private libraries) in the order they were added. By the pack's id,
    or its file's name while its id is not known yet. */
const PACK_RANK = ['eshkolot', 'otzaria', 'extra'];
function packRank(id){ const i = PACK_RANK.indexOf(String(id || '').replace(/\.okpack$/i, '')); return i < 0 ? PACK_RANK.length : i; }
/** indexes of a list in the packs' order, `idOf(x, i)` giving each one's pack id (a stable sort: equals keep their place) */
function packOrder(list, idOf){ return list.map((x, i) => [packRank(idOf(x, i)), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[1]); }

/** A pack whose books may not leave the program (meta `export` = "no": the library אשכולות, the owner's rule,
    Dec 2026): neither the whole pack nor a book of it is exported; a book of it may only be printed. */
function packNoExport(path){
  const p = PACKS.cat && (PACKS.cat.packs || []).find(x => x.path === path);
  return !!(p && p.meta && p.meta.export === 'no');
}
const bookNoExport = f => !!(f && f.pack && packNoExport(f.pack.path));

/** A book whose own file (a PDF) is kept in the pack (`own` = {mime, size}, from the catalog): its name ends
    with the file's kind, so the reader shows it as that file, page by page; its path stays the book's (.txt),
    so notes and links keep their place. The text (search, copy, the text view) is still the book's lines. */
const PACK_FILE_EXT = { 'application/pdf': 'pdf' };
function packFileName(name, own){
  const x = own && PACK_FILE_EXT[own.mime];
  return x ? name.replace(/\.txt$/i, '') + '.' + x : name;
}
/** getFile of such a book: the file is read from the pack in parts (read_bytes of okpack-file:<id>:<pack>), never whole */
function packFileGet(pack, id, name, own, mtime){
  return () => new DESK.DFileHandle('okpack-file:' + id + ':' + pack, name, own.size, mtime).getFile();
}

if (DESK) {
  const deskFile = async p => { try { const st = await DESK.call('fs_stat', { path: p }); return st.exists && st.kind === 'file' ? new DESK.DFileHandle(p, null, st.size, st.mtime) : null; } catch(e) { return null; } };
  // ---- where the packs are kept: plain paths in the program's settings, like the folders
  const fxLoad0 = fxLoad;
  fxLoad = async function(){
    const r = await fxLoad0();
    PACKS.list = []; PACKS.gone = [];
    for (const p of DESK.store.get('packs') || []) { const h = await deskFile(p); if (h) PACKS.list.push(h); else PACKS.gone.push(p); }
    return r;
  };
  const save0 = fxSave;
  fxSave = async function(){
    // a pack that is not reachable right now (a disconnected drive) is kept
    DESK.store.set('packs', PACKS.list.map(h => h.path).concat(PACKS.gone));
    await save0();
  };
  const places0 = fxPlaces;
  fxPlaces = function(){ return places0().concat(PACKS.list); };
  // all the packs are one place in the library: their books are joined into one tree
  const roots0 = fxRoots;
  fxRoots = async function(){
    const roots = await roots0();
    if (PACKS.list.length) roots.unshift({ name: PACKS.root, pack: true, mine: false, handle: { kind: 'file', name: PACKS.root, path: null, queryPermission: async () => 'granted', requestPermission: async () => 'granted' } });
    return roots;
  };
  const entries0 = dbRootEntries;
  dbRootEntries = async function(r, raw){
    if (!r.pack) return entries0(r, raw);
    $('#libstat').textContent = 'פותח את חבילות הספרים…';
    const paths = PACKS.list.map(h => h.path);
    const cat = await DESK.call('pack_catalog', { paths });
    PACKS.cat = cat;
    for (const e of cat.errors || []) toast(`לא ניתן לפתוח את החבילה ${DESK.baseName(e.path)}: ${e.error}`, 8000);
    PACKS.dirOrd = new Map(cat.cats.map(c => [[r.name, ...c.path.map(safeSeg)].join('/'), c.ord]));
    // categories the library's order marks bold (the main parts of a section: תורה, נביאים, כתובים, the orders of the Mishna …)
    PACKS.bold = new Set(cat.cats.filter(c => c.bold).map(c => [r.name, ...c.path.map(safeSeg)].join('/')));
    const mtimes = new Map(PACKS.list.map(h => [h.path, h.mtime || 0]));
    const used = new Set();
    for (const b of cat.books) {
      const pk = cat.packs[b.pack];
      let p = [r.name, ...b.path.map(safeSeg), safeSeg(b.title)].join('/');
      if (used.has(p)) p += ' (' + b.id + ')';
      used.add(p);
      const nm = packFileName(p.split('/').pop() + '.txt', b.file);
      const where = { path: pk.path, id: b.id, work: b.work, name: pk.meta.name || DESK.baseName(pk.path), source: b.source || '', license: b.license || '', alts: b.alts || [], hash: b.hash || '', edition: b.edition || null };
      raw.push({ path: p + '.txt', name: nm, db: true, title: b.title, size: b.lines || 0, mtime: mtimes.get(pk.path) || 0, author: (b.authors || []).join(', '),
        pack: where, packCat: b.path[0] || PACKS.root, ord: b.ord,
        getFile: b.file ? packFileGet(pk.path, b.id, nm, b.file, mtimes.get(pk.path) || 0) : async () => {
          if (DESK.BAD.has('pack#' + pk.path + '#' + b.id)) throw DESK.badErr();
          return new File([await DESK.call('pack_book', { path: pk.path, id: b.id })], nm, { type: 'text/plain', lastModified: mtimes.get(pk.path) || 0 });
        } });
    }
  };
  // ---- the order comes from the packs
  // the user's own order of a category among its sisters (הגדרות ← ספרייה ← מאגרים, 61-settings-moved.js) comes first
  const ordOf = (m, k) => { if (m === PACKS.dirOrd && typeof libUserOrd === 'function') { const u = libUserOrd(k); if (u != null) return u; } const o = m.get(k); return o == null ? 2147483647 : o; };
  treeDirCmp = function(a, b){ return ordOf(PACKS.dirOrd, a.path) - ordOf(PACKS.dirOrd, b.path) || a.name.localeCompare(b.name, 'he'); };
  treeFileCmp = function(a, b){ return (a.ord ?? 2147483647) - (b.ord ?? 2147483647) || a.name.localeCompare(b.name, 'he', { numeric: true }); };
  const catOf0 = categoryOf;
  categoryOf = function(f){ return f.packCat ? (f._cat = f.packCat) : catOf0(f); };
  // in the category view the packs' own tree comes first, exactly as the packs define it; the user's folders follow
  const packTree = () => {
    const root = LIB.tree && LIB.tree.dirs.get(PACKS.root); if (!root) return '';
    // only the books of the pools the user shows (libShown, 61-settings-moved.js)
    // and one row for the editions of a book (84-editions.js)
    const vis = f => f.supported && (typeof libShown !== 'function' || libShown(f)) && !(typeof edHidden === 'function' && edHidden(f));
    const cnt = n => n.files.filter(vis).length + [...n.dirs.values()].reduce((a, d) => a + cnt(d), 0);
    // folders and books in ONE order, as the packs set it (a pack may put a folder after books)
    const BIG = 2147483647 * 4;
    const rec = (n, top) => {
      let x = '';
      const fs = n.files.filter(vis), short = shortNames(fs);   // "תרגום אונקלוס על בראשית" → "בראשית" (88-short-names.js)
      const items = [...n.dirs.values()].map(d => ({ d, o: ordOf(PACKS.dirOrd, d.path), name: d.name }))
        .concat(fs.map(f => ({ f, o: f.ord ?? BIG, name: f.name })))
        .sort((a, b) => a.o - b.o || (a.d ? 0 : 1) - (b.d ? 0 : 1) || a.name.localeCompare(b.name, 'he', { numeric: true }));
      for (const it of items) {
        if (it.f) { x += fileNode(it.f, false, short.get(it.f)); continue; }
        const d = it.d, k = cnt(d); if (!k || (typeof libUserHidden === 'function' && libUserHidden(d.path))) continue;
        const o = openDirs.has(d.path);
        x += `<div class="tn dir ${top ? 'cat' : ''} ${o ? 'open' : ''} ${PACKS.bold && PACKS.bold.has(d.path) ? 'bold' : ''}" data-dir="${esc(d.path)}">${esc(d.name)} <span class="badge">${k}</span></div>`;
        if (o) x += `<div class="kids">${rec(d, false)}</div>`;
      }
      return x;
    };
    return rec(root, true);
  };
  const dct0 = drawCatTree;
  drawCatTree = function(){
    const all = LIB.files;
    if (!all.some(f => f.pack)) return dct0();
    const rest = all.filter(f => !f.pack);
    if (rest.some(f => f.supported && (typeof libShown !== 'function' || libShown(f)))) { LIB.files = rest; try { dct0(); } finally { LIB.files = all; } }
    else $('#tree').innerHTML = '';
    $('#tree').insertAdjacentHTML('afterbegin', packTree());
  };
  // ---- the packs on the "מקומות הספרייה" screen
  async function packAdd(){
    const p = await DESK.pick(false, 'בחירת חבילת ספרים', PACK_EXTS); if (!p) return;
    if (PACKS.list.some(h => h.path === p)) { toast('החבילה כבר בספרייה'); return; }
    let info;
    try { toast('בודק את החבילה…'); info = await DESK.call('pack_open', { path: p }); }
    catch(e) { toast('לא ניתן לפתוח את החבילה: ' + (e.message || e), 7000); return; }
    const h = await deskFile(p); if (!h) return;
    PACKS.list.push(h); await fxSave();
    toast(`נוספה החבילה ${info.meta.name || DESK.baseName(p)}: ${info.books.length.toLocaleString()} ספרים`, 5000);
    fxSetup();
  }
  const extras0 = fxSetupExtras;
  fxSetupExtras = function(){
    extras0();
    const go = $('#fxGo'); if (!go || $('#pkAddFile')) return; // the packs' own screen (43-pack-setup.js) has them already
    const rows = PACKS.list.map((h, i) => `<tr><td><b>${esc(h.name)}</b><br><small><bdi dir="ltr">${esc(h.path)}</bdi></small></td><td><button class="pbtn" data-pkrm="${i}">הסרה</button></td></tr>`).join('')
      + PACKS.gone.map((p, i) => `<tr><td style="color:var(--muted)"><b>${esc(DESK.baseName(p))}</b> – לא נמצאה כרגע<br><small><bdi dir="ltr">${esc(p)}</bdi></small></td><td><button class="pbtn" data-pkgone="${i}">הסרה</button></td></tr>`).join('');
    go.closest('.row').insertAdjacentHTML('beforebegin', `<h3>חבילות ספרים <small style="font-weight:normal;color:var(--muted)">(לא חובה)</small></h3>
      <p style="font-size:13px;color:var(--muted);margin:0 0 6px">ספרייה מוכנה בפורמט של התוכנה (קובץ ‎.${PACK_EXT}‎). אפשר לצרף כמה חבילות; ספר שנמצא בשתיים מוצג מהחבילה בעלת העדיפות הגבוהה.</p>
      <table class="links" id="fxPacks">${rows || '<tr><td style="color:var(--muted)">לא נבחרה חבילה</td></tr>'}</table>
      <div class="row"><button class="big sec" id="fxPackAdd">הוספת חבילה</button></div>`);
    $('#fxPackAdd').onclick = packAdd;
    $$('[data-pkrm]').forEach(b => b.onclick = async () => { PACKS.list.splice(+b.dataset.pkrm, 1); await fxSave(); fxSetup(); });
    $$('[data-pkgone]').forEach(b => b.onclick = async () => { PACKS.gone.splice(+b.dataset.pkgone, 1); await fxSave(); fxSetup(); });
    go.disabled = !fxPlaces().length;
  };
}
