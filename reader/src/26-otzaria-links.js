/* =====================================================================
   קישורי אוצריא: קריאת תיקיית links של אוצריא, אינדקס, קישור פירושים
   ===================================================================== */
const OTZ = { ready: false, pairs: [], bySrc: new Map(), byTgt: new Map(), stat: null, valid: new Map() };
const OTZ_TYPES = ['commentary', 'targum', 'source', 'footnotes', 'reference', 'other'];
const OTZ_TYPE_HE = { commentary: 'פירוש', targum: 'תרגום', source: 'מקור', footnotes: 'הערות', reference: 'הפניה', other: 'קישור' };
const otzBase = s => String(s || '').split(/[\\/]/).pop().replace(/\.(txt|docx?|pdf|json)$/i, '').replace(/_links$/, '').trim();
function otzTypeCode(t){ const i = OTZ_TYPES.indexOf(String(t || '').toLowerCase()); return i < 0 ? 5 : i; }
function otzIndexPairs(){
  OTZ.bySrc = new Map(); OTZ.byTgt = new Map();
  for (const p of OTZ.pairs) {
    p.ns = norm(p.src); p.nt = norm(p.tgt);
    if (!OTZ.bySrc.has(p.ns)) OTZ.bySrc.set(p.ns, new Map()); OTZ.bySrc.get(p.ns).set(p.nt, p);
    if (!OTZ.byTgt.has(p.nt)) OTZ.byTgt.set(p.nt, []); OTZ.byTgt.get(p.nt).push(p);
  }
  OTZ.ready = OTZ.pairs.length > 0; OTZ.valid.clear();
}
async function otzLoadSaved(){
  try { const d = await IDB.get('otzLinks'); if (d && d.pairs) { OTZ.pairs = d.pairs; OTZ.stat = d.stat; otzIndexPairs(); } } catch(e) { console.warn('otz', e); }
}
async function otzBuildFromFiles(list){ // list: [{name, text()}]
  const files = list.filter(x => /_links\.json$/i.test(x.name));
  if (!files.length) { toast('לא נמצאו קובצי ‎_links.json בתיקייה שנבחרה'); return false; }
  const pairs = new Map(); let n = 0, links = 0;
  for (const fl of files) {
    let arr; try { arr = JSON.parse(await fl.text()); } catch(e) { continue; }
    const src = otzBase(fl.name);
    if (Array.isArray(arr)) for (const L of arr) {
      const tgt = otzBase(L.path_2); if (!tgt || !(L.line_index_1 > 0) || !(L.line_index_2 > 0)) continue;
      const k = src + '\u0001' + tgt; let p = pairs.get(k);
      if (!p) { p = { src, tgt, l1: [], l2: [], ty: [], he: [] }; pairs.set(k, p); }
      p.l1.push(L.line_index_1); p.l2.push(L.line_index_2); p.ty.push(otzTypeCode(L['Conection Type'] || L['Connection Type'] || L.type)); p.he.push(String(L.heRef_2 || '')); links++;
    }
    if (++n % 10 === 0) { setProg(100 * n / files.length); $('#otzStat') && ($('#otzStat').textContent = `נקראו ${n}/${files.length} קבצים · ${links.toLocaleString()} קישורים`); await sleep(0); }
  }
  setProg(0);
  OTZ.pairs = [...pairs.values()].map(p => ({ src: p.src, tgt: p.tgt, l1: Int32Array.from(p.l1), l2: Int32Array.from(p.l2), ty: Uint8Array.from(p.ty), he: p.he }));
  OTZ.stat = { files: files.length, links, t: Date.now() };
  otzIndexPairs();
  try { await IDB.set('otzLinks', { pairs: OTZ.pairs, stat: OTZ.stat }); } catch(e) { console.warn('otz save', e); }
  otzApply();
  return true;
}
async function otzFilesFromHandle(dir){
  // accept the links folder itself, or the Otzaria folder above it
  for (const name of ['links', 'otzaria_latest']) { try { const sub = await dir.getDirectoryHandle(name); if (name === 'links') return otzFilesFromHandle0(sub); dir = sub; const l = await dir.getDirectoryHandle('links'); return otzFilesFromHandle0(l); } catch(e) {} }
  return otzFilesFromHandle0(dir);
}
async function otzFilesFromHandle0(dir){ const out = []; for await (const [name, h] of dir.entries()) if (h.kind === 'file' && /_links\.json$/i.test(name)) out.push({ name, text: async () => (await h.getFile()).text() }); return out; }
async function otzPick(){
  if (window.showDirectoryPicker) {
    let dir; try { dir = await window.showDirectoryPicker({ id: 'otzlinks', mode: 'read' }); } catch(e) { return; }
    await IDB.set('otzDir', dir);
    await otzBuildFromFiles(await otzFilesFromHandle(dir)); openOtzPanel();
  } else {
    const inp = document.createElement('input'); inp.type = 'file'; inp.webkitdirectory = true; inp.multiple = true;
    inp.onchange = async () => { await otzBuildFromFiles([...inp.files].map(f => ({ name: f.name, text: () => f.text() }))); openOtzPanel(); };
    inp.click();
  }
}
async function otzRefresh(){
  const dir = await IDB.get('otzDir'); if (!dir) return otzPick();
  try { if ((await dir.queryPermission({ mode: 'read' })) !== 'granted' && (await dir.requestPermission({ mode: 'read' })) !== 'granted') { toast('לא ניתנה הרשאה'); return; } } catch(e) { return otzPick(); }
  await otzBuildFromFiles(await otzFilesFromHandle(dir)); openOtzPanel();
}

/* --- matching Otzaria book names to library files --- */
function otzFilesNamed(nm){
  const out = []; for (const f of LIB.files) if (f.supported && (norm(f.name) === nm || norm(f.title) === nm)) out.push(f);
  // books that came from Otzaria itself first
  return out.sort((a, b) => (/אוצריא|otzaria/i.test(b.path) ? 1 : 0) - (/אוצריא|otzaria/i.test(a.path) ? 1 : 0) || (a.name.length - b.name.length));
}
function otzPickTarget(p){
  const c = otzFilesNamed(p.nt); if (c.length <= 1) return c[0] || null;
  const daf = p.he.slice(0, 20).some(h => /\s[א-ת]{1,3}[.:](\s|,|$)/.test(h));
  if (daf) { const t = c.find(f => /בבלי|תלמוד/.test(f.path)); if (t) return t; }
  return c[0];
}
function rawToIdx(b){ if (b._r2i) return b._r2i; const m = new Map(); b.E.forEach((e, i) => { if (e.raw != null) m.set(e.raw, i); }); return (b._r2i = m); }
/* check that the line numbers of a pair really fit this edition of the target book */
function otzValid(p, b){
  const key = p.src + '\u0001' + p.tgt + '\u0001' + b.id; if (OTZ.valid.has(key)) return OTZ.valid.get(key);
  const r2i = rawToIdx(b); let ok = 0, n = 0; const step = Math.max(1, Math.floor(p.l2.length / 40));
  for (let j = 0; j < p.l2.length; j += step) {
    n++; const i = r2i.get(p.l2[j] - 1); const e = i != null ? b.E[i] : null; if (!e || e.h) continue;
    const he = p.he[j]; const m = he && he.match(/\s([א-ת]{1,3})([.:])(?:\s|,|$)/);
    if (m && b.kind0 === 'daf' && e.addr) { const v = gem(m[1]) * 2 + (m[2] === ':' ? 1 : 0); if (e.addr[0] !== v) continue; }
    ok++;
  }
  const res = n > 0 && ok / n >= 0.75; OTZ.valid.set(key, res); return res;
}

function otzIsTitleLine(e){ const t = plainOfHtml(e.html).trim(); return t.length < 40 && /(^|\s)(פרק|הדרן)\s/.test(t); }
function otzHeIdx(b, he){
  // "ביצה ב., א" (daf + n-th paragraph) or "בראשית א, ג" (chapter + verse)
  const m = String(he || '').match(/\s([א-ת]{1,4})([.:])?,\s*([א-ת]{1,4})\s*$/); if (!m) return null;
  const a = gem(m[1]), n = gem(m[3]); if (!(a > 0) || !(n > 0)) return null;
  if (!b._he) b._he = new Map(); const ck = he.slice(-14); if (b._he.has(ck)) return b._he.get(ck);
  let res = null;
  if (b.kind0 === 'daf') { const u = b.unitOfVal.get(String(a * 2 + (m[2] === ':' ? 1 : 0))); if (u != null) { const U = b.units[u]; let c = 0; for (let i = U.start; i < U.end; i++) if (!b.E[i].h && lineKey(b, b.E[i]) && !otzIsTitleLine(b.E[i]) && ++c === n) { res = i; break; } } }
  else { for (let i = 0; i < b.E.length; i++) { const e = b.E[i]; if (!e.h && e.addr && e.addr[0] === a && e.ord === n && lineKey(b, e)) { res = i; break; } } }
  b._he.set(ck, res); return res;
}
function otzMode(p, b){
  if (otzValid(p, b)) return 'line';
  const key = 'he\u0001' + p.src + '\u0001' + p.tgt + '\u0001' + b.id; if (OTZ.valid.has(key)) return OTZ.valid.get(key);
  let ok = 0, n = 0; const step = Math.max(1, Math.floor(p.he.length / 30));
  for (let j = 0; j < p.he.length; j += step) { n++; if (otzHeIdx(b, p.he[j]) != null) ok++; }
  const r = n && ok / n >= 0.7 ? 'he' : null; OTZ.valid.set(key, r); return r;
}
function otzTgtIdx(p, j, b, mode){ if (mode === 'line') { const i = rawToIdx(b).get(p.l2[j] - 1); return i != null && !b.E[i].h ? i : null; } return otzHeIdx(b, p.he[j]); }
/* --- 1. link Otzaria commentaries to their base books --- */
function otzApply(){
  if (!OTZ.ready || !LIB.ready) return;
  for (const b of CACHE.values()) b.mapCache.clear();
  buildLinks(); buildTree(); if (typeof updateLibStat === 'function') updateLibStat(); if (ST.bookId != null && typeof rerender === 'function') rerender();
}
function otzAugment(){
  if (!OTZ.ready || S.otzOff) return;
  let added = 0;
  for (const p of OTZ.pairs) {
    const cnt = p.ty.length; if (cnt < 3) continue;
    let comm = 0, targ = 0; for (let j = 0; j < cnt; j++) { const t = p.ty[j]; if (t === 0 || t === 2 || t === 3) comm++; else if (t === 1) targ++; }
    if ((comm + targ) / cnt < 0.6) continue;
    const srcs = otzFilesNamed(p.ns); const src = srcs[0]; if (!src || src.role === 'version' || (S.overrides || {})[src.path] !== undefined) continue;
    const tgt = otzPickTarget(p); if (!tgt || tgt === src || tgt.target === src.id || src.target === tgt.id) continue;
    if (src.target != null) { const old = LIB.files[src.target]; old.children = old.children.filter(x => x !== src.id); }
    src.target = tgt.id; src.role = targ > comm ? 'trans' : 'comm'; src.otz = true;
    let lab = src.title.replace(new RegExp('\\s+על\\s+' + tgt.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '').replace(new RegExp('\\s+על\\s+' + tgt.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '');
    src.label = lab || src.title; src.group = src.group && src.group !== 'פירושים' ? src.group : 'קישורי אוצריא';
    tgt.children.push(src.id); added++;
  }
  OTZ.added = added;
}
const _buildLinks0 = buildLinks;
buildLinks = function(){ _buildLinks0(); try { otzAugment(); } catch(e) { console.warn('otzAugment', e); } };

/* --- 2. map a commentary onto its base text by the Otzaria line links --- */
const _mapOnto0 = mapOnto;
mapOnto = function(c, b){
  if (c.mapCache.has(b.id)) return c.mapCache.get(b.id);
  if (OTZ.ready && !S.otzOff && c.meta.role !== 'version') {
    const m = OTZ.bySrc.get(norm(c.meta.name)) || OTZ.bySrc.get(norm(c.meta.title));
    const p = m && (m.get(norm(b.meta.name)) || m.get(norm(b.meta.title)));
    const mode = p && otzMode(p, b);
    if (mode) {
      const cr = rawToIdx(c); const at = new Map();
      for (let j = 0; j < p.l1.length; j++) { const ci = cr.get(p.l1[j] - 1); if (ci == null || c.E[ci].h) continue; const bi = otzTgtIdx(p, j, b, mode); if (bi == null) continue; const be = b.E[bi]; const k = lineKey(b, be); if (!k || !be.addr) continue; if (!at.has(ci)) at.set(ci, { key: k, uv: be.addr.slice(0, b.ud || 1).join('.') }); }
      if (at.size) {
        const res = new Map(); let cur = null, last = null, pend = [];
        for (let i = 0; i < c.E.length; i++) {
          const e = c.E[i];
          if (e.h) { if (e.h <= 2) pend = []; else pend.push(i); cur = null; last = null; continue; }
          const hit = at.get(i); if (hit) cur = hit; if (!cur) continue;
          if (!res.has(cur.uv)) res.set(cur.uv, []); const arr = res.get(cur.uv);
          if (last && last.key === cur.key && arr[arr.length - 1] === last) last.idx.push(i);
          else { last = { key: cur.key, label: '', idx: pend.concat([i]), v1: null }; arr.push(last); }
          pend = [];
        }
        c.mapCache.set(b.id, res); return res;
      }
    }
  }
  return _mapOnto0(c, b);
};

/* --- 3. "cited in" / related links of one line --- */
function otzLinksFor(f, b, e){
  if (!OTZ.ready || !e || e.raw == null) return [];
  const out = []; const line = e.raw + 1;
  for (const p of OTZ.byTgt.get(norm(f.name)) || OTZ.byTgt.get(norm(f.title)) || []) {
    const mode = otzMode(p, b); if (!mode) continue;
    const src = otzFilesNamed(p.ns)[0]; if (!src) continue;
    const me = b.E.indexOf(e);
    for (let j = 0; j < p.l2.length; j++) if (mode === 'line' ? p.l2[j] === line : otzHeIdx(b, p.he[j]) === me) out.push({ id: src.id, raw: p.l1[j] - 1, type: OTZ_TYPES[p.ty[j]] });
  }
  const m = OTZ.bySrc.get(norm(f.name)) || OTZ.bySrc.get(norm(f.title));
  if (m) for (const p of m.values()) { const t = otzPickTarget(p); if (!t) continue; for (let j = 0; j < p.l1.length; j++) if (p.l1[j] === line) out.push({ id: t.id, raw: p.l2[j] - 1, type: OTZ_TYPES[p.ty[j]], he: p.he[j] }); }
  return out;
}
const _refsFor0 = refsFor;
refsFor = function(f, b, e){
  const base = _refsFor0(f, b, e); if (!OTZ.ready || S.otzOff) return base;
  const seen = new Set(base.map(([id, raw]) => id + ':' + raw)); const add = [];
  for (const x of otzLinksFor(f, b, e)) { const k = x.id + ':' + x.raw; if (!seen.has(k)) { seen.add(k); add.push([x.id, x.raw]); } }
  return add.length ? base.concat(add) : base;
};

/* --- panel --- */
function openOtzPanel(){
  const st = OTZ.stat;
  const body = openPanel('🔗 קישורים בין ספרים', `<h4>קישורי אוצריא</h4>
   <div class="notice">אוצריא מגיעה עם קובצי קישורים מוכנים: איזה פירוש שייך לאיזו שורה בספר, ואיזה ספר מצטט שורה מסוימת. התוכנה קוראת אותם פעם אחת ושומרת אינדקס. אחר כך:<br>• פירושים מאוצריא (למשל "קובץ שיטות קמאי על ביצה") מתחברים במקראות גדולות לשורה המדויקת;<br>• הכפתור "מצוטט ב…" ליד כל פסוק או שורה מציג גם את ההפניות של אוצריא.<br>הקישורים מדויקים לספרים במהדורת אוצריא. התוכנה בודקת לכל ספר שמספרי השורות מתאימים, ואם לא – משתמשת בקישור הרגיל.</div>
   <div id="otzStat" class="sstat">${st ? `באינדקס: ${st.files.toLocaleString()} קבצים · ${st.links.toLocaleString()} קישורים · ${OTZ.pairs.length.toLocaleString()} זוגות ספרים · ${OTZ.added || 0} פירושים חוברו לספרייה · עודכן ${new Date(st.t).toLocaleDateString('he-IL')}` : 'עדיין לא נטענו קישורים.'}</div>
   <div class="row"><button class="pbtn pri" id="otzPick">📁 בחירת תיקיית הקישורים של אוצריא</button>${st ? '<button class="pbtn" id="otzRe">🔄 עדכון מהתיקייה</button>' : ''}</div>
   <div class="notice" style="font-size:12px">התיקייה במחשב שלך: <b dir="ltr">C:\\Otzaria\\otzaria_latest\\links</b> (אפשר לבחור גם את C:\\Otzaria – התוכנה תמצא את links בעצמה).<br>כדי שהקישורים יעבדו על כל ספרי אוצריא, הוסיפו גם את תיקיית הספרים <b dir="ltr">C:\\Otzaria\\otzaria_latest\\אוצריא</b> לספרייה (⚙ ספרייה ← הוספת תיקייה).</div>
   <label class="chk"><input type="checkbox" id="otzOff" ${S.otzOff ? 'checked' : ''}> השבתת קישורי אוצריא</label>
   <h4>קישורים ידניים</h4><div class="row"><button class="pbtn" id="otzMan">ניהול קישורים ידני…</button></div>`);
  $('#otzPick').onclick = otzPick; if ($('#otzRe')) $('#otzRe').onclick = otzRefresh;
  $('#otzOff').onchange = e => { S.otzOff = e.target.checked; save(); otzApply(); };
  $('#otzMan').onclick = () => openLinks();
}

/* ---------------- start ---------------- */
function afterScan(){ otzLoadSaved().then(() => { if (OTZ.ready) otzApply(); }); buildRefRe(); REFC.clear(); buildSynIndex(); loadIndex().then(() => { if ((INDEX.ready || S.autoIndex) && INDEX.stale) buildIndex(true); }); startWatch(); if (location.hash.length > 1) route(); else if (S.lastPlace) go(S.lastPlace, false); else renderHome(); }
async function start(){
  applySettings();
  if (LOGO_SRC) $('#logoImg').innerHTML = LOGO_IMG('36px');
  drawTabs(); drawRail(); drawPathBar(); await loadMeta();
  if (!window.__OK_TEST) { await fxStart(); return; } // the fixed library (setup once, then opens by itself)
  const hasAdded = (await addedFiles()).length > 0;
  const addIdb = () => { if (hasAdded && !LIB.roots.some(r => r.idb)) LIB.roots.push({ name: ADDED_ROOT, idb: true }); };
  const handles = (await IDB.get('roots')) || [];
  if (handles.length) {
    const ok = [];
    for (const h of handles) { try { if ((await h.queryPermission({ mode: 'read' })) === 'granted') ok.push(h); } catch(e){} }
    if (ok.length === handles.length) { LIB.roots = handles.map(h => ({ name: h.kind === 'file' ? dbRootName(h.name) : h.name, handle: h })); addIdb(); await scanLibrary(); afterScan(); return; }
    $('#view').innerHTML = `<div id="welcome"><h1>@@APP_NAME@@</h1><p>ברוכים השבים. הדפדפן מבקש אישור מחדש לקרוא את תיקיות הספרים:</p><p>${handles.map(h => (h.kind === 'file' ? '🗄 ' : '📁 ') + esc(h.name)).join('<br>')}</p><button class="big" id="reperm">פתח את הספרייה</button> <button class="big sec" id="newroot">בחירת תיקייה אחרת</button></div>`;
    $('#reperm').onclick = async () => { const got = []; for (const h of handles) { try { if ((await h.requestPermission({ mode: 'read' })) === 'granted') got.push(h); } catch(e){} } if (!got.length) { toast('לא ניתנה הרשאה'); return; } LIB.roots = got.map(h => ({ name: h.kind === 'file' ? dbRootName(h.name) : h.name, handle: h })); addIdb(); await scanLibrary(); afterScan(); };
    $('#newroot').onclick = async () => { await IDB.set('roots', []); LIB.roots = []; addRoot(); };
    return;
  }
  $('#view').innerHTML = `<div id="welcome"><h1>@@APP_NAME@@</h1>
    <p>ברוכים הבאים! התוכנה מציגה את הספרים <b>מהמחשב שלך</b>, בלי אינטרנט: מקראות גדולות, מפרשי המשנה והגמרא, קישורים בין מקומות, חיפוש וסימניות.</p>
    <p>כדי להתחיל, בחרו את התיקייה הראשית של הספרים (למשל <b>ספרים אישיים לאוצריא</b>). אפשר להוסיף עוד תיקיות אחר כך.</p>
    <button class="big" id="pick">📁 בחירת תיקיית הספרים</button> <button class="big sec" id="pickdb">🗄 פתיחת מאגר אוצריא (‎.db‎)</button>
    <p style="font-size:13px;color:var(--muted)">הכי טוב לפתוח את הקובץ ב־Microsoft Edge או ב־Google Chrome – שם התוכנה זוכרת את התיקייה בין הפעלות. בדפדפנים אחרים תתבקשו לבחור את התיקייה בכל פתיחה. שום דבר לא נשלח החוצה; הכל נקרא ישירות מהדיסק.</p></div>`;
  $('#pick').onclick = addRoot; $('#pickdb').onclick = addDbRoot;
  if (hasAdded) { addIdb(); await scanLibrary(); afterScan(); }
}

