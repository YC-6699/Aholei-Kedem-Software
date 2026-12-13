/* =====================================================================
   ניקוי כפולים – רק בתוך התוכנה. שום קובץ במחשב לא משתנה.
   עדיפות: קבצים של ישי > אוצריא (תיקייה) > מאגר אוצריא; טקסט > PDF
   ===================================================================== */
const DUP = { running: false, stop: false, groups: [] };
const DUP_NOISE = new Set(['טקסט', 'מתוקן', 'מתוקנת', 'סופי', 'סופית', 'העתקה', 'עותק', 'חדש', 'חדשה', 'קובץ', 'גרסה', 'גירסה', 'copy', 'final', 'new', 'docx', 'pdf', 'txt']);
function dupTitleToks(f){
  const t = String(f.title || f.name).replace(/\(([^)]*)\)|\[([^\]]*)\]/g, ' ');
  const toks = norm(t).split(' ').filter(w => w && !DUP_NOISE.has(w));
  return toks.map(w => w.length > 3 && /^[ולבה]/.test(w) ? w.slice(1) : w).map(w => w.length > 2 ? w[0] + w.slice(1).replace(/[וי]/g, '') : w);
}
function dupRank(f){ // lower is better
  const src = f.mine ? 0 : (f.db ? 2 : 1);
  const txt = f.ext === 'pdf' ? 1 : 0;
  return [src, txt, -(f.size || 0)];
}
const rankCmp = (a, b) => { const x = dupRank(a), y = dupRank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return a.path.localeCompare(b.path); };
function dupShingles(text){
  const words = stripTags(text).split(/[^א-תa-zA-Z0-9]+/).filter(w => w.length > 1).slice(0, 60000).map(w => looseW(normW(w)));
  const set = new Set();
  for (let i = 0; i + 3 <= words.length; i++) { const h = fnv(words[i] + ' ' + words[i + 1] + ' ' + words[i + 2], 2166136261); if ((h & 7) === 0) set.add(h); }
  return { set, n: words.length };
}
function dupSim(a, b){ if (!a.set.size || !b.set.size) return 0; let k = 0; const [s, l] = a.set.size < b.set.size ? [a.set, b.set] : [b.set, a.set]; for (const h of s) if (l.has(h)) k++; return k / s.size; }
async function dupHash(f){ // quick fingerprint of identical files: start + end
  const file = await f.getFile(); const a = await file.slice(0, 262144).arrayBuffer(); const b = await file.slice(Math.max(0, file.size - 65536)).arrayBuffer();
  const buf = new Uint8Array(a.byteLength + b.byteLength); buf.set(new Uint8Array(a)); buf.set(new Uint8Array(b), a.byteLength);
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', buf)); return file.size + ':' + [...d].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function dupFind(onProg){
  // the scan works on everything, including files that are hidden now
  const all = (LIB.allFiles || LIB.files).filter(f => f.supported);
  const parent = new Map(); const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const unite = (a, b, why) => { for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); reasons.set(a.path + '\u0001' + b.path, why); };
  const reasons = new Map();
  // 1) identical files (same size and same fingerprint)
  const bySize = new Map(); for (const f of all) if (!f.db && f.size > 1024) { if (!bySize.has(f.size)) bySize.set(f.size, []); bySize.get(f.size).push(f); }
  let k = 0; const same = [...bySize.values()].filter(a => a.length > 1);
  for (const arr of same) {
    if (DUP.stop) break;
    const byH = new Map(); for (const f of arr) { try { const h = await dupHash(f); if (!byH.has(h)) byH.set(h, []); byH.get(h).push(f); } catch(e) {} }
    for (const g of byH.values()) for (let i = 1; i < g.length; i++) unite(g[0], g[i], { kind: 'same', sim: 1 });
    onProg(`בודק קבצים זהים… ${++k}/${same.length}`); await maybeYield();
  }
  // 2) similar titles, confirmed by comparing the text
  const toks = new Map(); const df = new Map();
  for (const f of all) { const t = [...new Set(dupTitleToks(f))]; toks.set(f, t); for (const w of t) df.set(w, (df.get(w) || 0) + 1); }
  const inv = new Map(); for (const f of all) for (const w of toks.get(f)) if (w.length > 1 && df.get(w) <= 400) { if (!inv.has(w)) inv.set(w, []); inv.get(w).push(f); }
  const pairs = new Map();
  for (const f of all) {
    const tf = toks.get(f); if (!tf.length) continue;
    const cnt = new Map(); for (const w of tf) for (const g of inv.get(w) || []) if (g !== f && g.path > f.path) cnt.set(g, (cnt.get(g) || 0) + 1);
    for (const [g, c] of cnt) { const tg = toks.get(g); const jac = c / (new Set([...tf, ...tg]).size); if (jac >= 0.75 && !((f.role === 'comm' || f.role === 'trans') && f.target === g.id) && !((g.role === 'comm' || g.role === 'trans') && g.target === f.id)) pairs.set(f.path + '\u0001' + g.path, [f, g, jac]); }
  }
  // PDFs are compared only if their text was already extracted (by the index); otherwise the title decides and the group is left for review
  const SH = new Map(); const sh = async f => { if (SH.has(f.path)) return SH.get(f.path); let r = null; try { if (f.ext !== 'pdf') r = dupShingles(await getBookText(f)); else { const rec = await IDB.getFrom('conv', f.path); if (rec && rec.ck === CONV_VER + '|' + f.size + '|' + f.mtime) r = dupShingles(rec.t); } } catch(e) {} SH.set(f.path, r); if (SH.size > 400) SH.delete(SH.keys().next().value); return r; };
  k = 0; const pl = [...pairs.values()];
  for (const [f, g, jac] of pl) {
    if (DUP.stop) break;
    if (++k % 5 === 0) { onProg(`משווה טקסטים של ספרים בעלי שם דומה… ${k}/${pl.length}`); await maybeYield(); }
    if (parent.has(f) && parent.has(g) && find(f) === find(g)) continue;
    const [a, b] = [await sh(f), await sh(g)];
    if (a && b && a.n > 50 && b.n > 50) { const s = dupSim(a, b); if (s >= 0.5) unite(f, g, { kind: 'text', sim: s }); }
    else unite(f, g, { kind: 'title', sim: jac });
  }
  // groups
  const groups = new Map(); for (const f of parent.keys()) { const r = find(f); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(f); }
  const out = [];
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    items.sort(rankCmp);
    const keep = items[0]; let kind = 'same', sim = 1;
    for (const it of items) for (const o of items) { const r = reasons.get(it.path + '\u0001' + o.path); if (r) { if (r.kind === 'title') kind = 'title'; else if (r.kind === 'text' && kind !== 'title') kind = 'text'; sim = Math.min(sim, r.sim); } }
    // checked by default: identical files, or similar texts where the copy to hide is not one of Yishai's own files.
    // An Otzaria book that Otzaria's commentaries are linked to line by line is not checked: hiding it would move those links onto a text with other line numbers
    const linked = f => !f.mine && ((OTZ.ready && (OTZ.byTgt.has(norm(f.name)) || OTZ.bySrc.has(norm(f.name)))) || LIB.files.some(x => x.target === f.id && x.target != null && !x.mine && (x.role === 'comm' || x.role === 'trans')));
    const hide = items.slice(1).filter(f => kind === 'same' || (kind === 'text' && !f.mine && !linked(f)));
    out.push({ items, keep, kind, sim, hide: new Set(hide.map(f => f.path)), linked: new Set(items.filter(linked).map(f => f.path)) });
  }
  out.sort((a, b) => (a.kind === 'title') - (b.kind === 'title') || b.items.length - a.items.length);
  return out;
}
function renderDups(){
  const hidden = S.dupHidden || {};
  const nh = Object.keys(hidden).length;
  $('#view').innerHTML = `<div class="libpage"><div class="lphead"><h2>ניקוי כפולים</h2></div>
   <div class="notice">הכלי מסתיר <b>מתוך התוכנה בלבד</b> ספרים שמופיעים פעמיים. <b>שום קובץ במחשב לא נמחק, לא זז ולא משתנה</b>, ואפשר להחזיר כל הסתרה בלחיצה.<br>
   כשיש שני עותקים, נשאר זה שלך ומוסתר זה של אוצריא; בין שני עותקים שלך – נשאר קובץ הטקסט/וורד, ואחריו הגדול יותר. עותקים שלך שאינם זהים לגמרי, וספרים שדומים רק בשמם, <b>לא מסומנים מראש</b> – תחליטו עליהם.</div>
   <div class="row"><button class="pbtn pri" id="dupRun">${DUP.running ? 'עצור' : 'חיפוש כפולים'}</button>${nh ? `<button class="pbtn" id="dupShowH">הספרים המוסתרים (${nh})</button><button class="pbtn" id="dupClearAll">החזרת כל המוסתרים</button>` : ''}</div>
   <div id="dupStat" class="sstat"></div><div id="dupBody"></div></div>`;
  $('#dupRun').onclick = async () => {
    if (DUP.running) { DUP.stop = true; return; }
    DUP.running = true; DUP.stop = false; $('#dupRun').textContent = 'עצור'; SLICE.t = performance.now();
    const t0 = performance.now();
    try { DUP.groups = await dupFind(m => { if ($('#dupStat')) $('#dupStat').textContent = m; }); } catch(e) { console.warn(e); toast('שגיאה בחיפוש הכפולים: ' + e.message); }
    DUP.running = false; if ($('#dupRun')) $('#dupRun').textContent = 'חיפוש כפולים';
    if ($('#dupStat')) $('#dupStat').textContent = `נמצאו ${DUP.groups.length.toLocaleString()} קבוצות של ספרים כפולים · ${((performance.now() - t0) / 1000).toFixed(1)} שנ׳${DUP.stop ? ' · נעצר' : ''}`;
    dupDraw();
  };
  if ($('#dupShowH')) $('#dupShowH').onclick = () => dupDrawHidden();
  if ($('#dupClearAll')) $('#dupClearAll').onclick = async () => { if (!confirm('להחזיר לספרייה את כל הספרים שהוסתרו?')) return; S.dupHidden = {}; save(); await dupApply(); renderDups(); };
  if (DUP.groups.length) dupDraw();
}
const dupSrc = f => f.mine ? 'שלך' : f.db ? 'מאגר אוצריא' : 'אוצריא';
function dupDraw(){
  const label = g => g.kind === 'same' ? 'קבצים זהים' : g.kind === 'text' ? `טקסט דומה (${Math.round(g.sim * 100)}%)` : 'שם דומה בלבד – לבדוק';
  $('#dupBody').innerHTML = (DUP.groups.length ? `<div class="row"><button class="pbtn pri" id="dupApply">הסתרת המסומנים מהתוכנה</button><button class="pbtn" id="dupNone">ביטול כל הסימונים</button></div>` : '') +
    DUP.groups.slice(0, 1500).map((g, gi) => `<div class="dupg"><div><b>${esc(g.keep.title)}</b> <small>· ${label(g)}</small></div>${g.items.map(f => `<label class="di">${f === g.keep ? '<span class="keep" title="העותק שיישאר">נשאר</span>' : `<input type="checkbox" data-g="${gi}" data-p="${esc(f.path)}" ${g.hide.has(f.path) ? 'checked' : ''}> להסתיר`} <span>${esc(f.title)}</span> <small>(${dupSrc(f)} · ${esc(f.ext)} · ${esc(f.path)})</small>${g.linked && g.linked.has(f.path) && f !== g.keep ? ' <small title="פירושים של אוצריא מקושרים לספר הזה שורה־שורה; אם תסתירו אותו, הקישורים יעברו לעותק שלך וייתכן שלא יתאימו">מקושר לפירושים</small>' : ''} <a href="#p=${encodeURIComponent(f.path)}" target="_self">פתיחה</a></label>`).join('')}</div>`).join('');
  $$('[data-g]').forEach(c => c.onchange = () => { const g = DUP.groups[+c.dataset.g]; c.checked ? g.hide.add(c.dataset.p) : g.hide.delete(c.dataset.p); });
  if ($('#dupNone')) $('#dupNone').onclick = () => { for (const g of DUP.groups) g.hide.clear(); dupDraw(); };
  if ($('#dupApply')) $('#dupApply').onclick = async () => {
    S.dupHidden = S.dupHidden || {}; let n = 0;
    for (const g of DUP.groups) for (const p of g.hide) { S.dupHidden[p] = g.keep.path; n++; }
    save(); await dupApply(); toast(`הוסתרו ${n.toLocaleString()} ספרים מהתוכנה (הקבצים במחשב לא השתנו)`, 6000); DUP.groups = []; renderDups();
  };
}
function dupDrawHidden(){
  const h = S.dupHidden || {};
  $('#dupBody').innerHTML = `<h3>ספרים מוסתרים</h3>` + Object.entries(h).map(([p, k]) => `<div class="dupg"><div class="di"><button class="pbtn" data-un="${esc(p)}">החזרה</button> <span>${esc(p)}</span> <small>← הוסתר לטובת ${esc(k)}</small></div></div>`).join('');
  $$('[data-un]').forEach(b => b.onclick = async () => { delete S.dupHidden[b.dataset.un]; save(); await dupApply(); dupDrawHidden(); });
}
async function dupApply(){ CACHE.clear(); await scanLibrary({ keepRaw: true }); afterScanQuiet(); if (typeof QK !== 'undefined') QK.idx = null; }


