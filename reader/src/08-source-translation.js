/* =====================================================================
   מקור ותרגום זה מול זה (ערבית־עברית וכד׳)
   ===================================================================== */
/** @param {Reader.Book} f */
function pairOf(f){ const p = (S.pairs || {})[f.path]; return p && LIB.byPath.get(p) ? LIB.byPath.get(p) : autoPair(f); }
const SEDER_EN = { 'זרעים': 'Zeraim', 'מועד': 'Moed', 'נשים': 'Nashim', 'נזיקין': 'Nezikin', 'קדשים': 'Kodashim', 'טהרות': 'Taharot' };
/** @param {Reader.Book} f */
function autoPair(f){
  const seder = Object.keys(SEDER_EN).find(s => norm(f.name).split(' ').includes(norm(s)));
  if (!seder) return null;
  const sibs = LIB.files.filter(x => x.supported && x !== f && x.dirs.slice(0, -1).join('/').startsWith(f.dirs.slice(0, Math.max(1, f.dirs.length - 1)).join('/')) || x.dirs.join('/').startsWith(f.dirs.join('/')));
  return sibs.find(x => x.ext === 'json' && new RegExp('Peirush HaMishnah ' + SEDER_EN[seder], 'i').test(x.name)) || null;
}
/** @param {Reader.Book} f */
function openPairPicker(f){
  const tk = new Set(tokensOf(f.name + ' ' + f.title));
  const cands = LIB.files.filter(x => x.supported && x.id !== f.id).map(x => ({ x, sc: tokensOf(x.name + ' ' + x.title).filter(t => tk.has(t)).length + (x.dirs[0] !== f.dirs[0] ? 0.5 : 0) })).sort((a, b) => b.sc - a.sc).slice(0, 40);
  const body = openPanel('בחירת המקור / התרגום של ' + f.title, `<div class="notice">בחרו את הספר המקביל (למשל המקור הערבי של התרגום העברי). השניים יוצגו טור מול טור, מכוונים לפי מסכת, פרק ומשנה (או פרק ופסוק). הבחירה נשמרת.</div>
    <div class="row"><input id="pq" placeholder="חיפוש ספר…" style="flex:1;padding:5px"></div><div id="pl">${cands.map(c => `<div class="res" data-p="${esc(c.x.path)}"><span class="rt">${esc(c.x.title)}</span><br><small>${esc(placeTip(c.x))}</small></div>`).join('')}</div>
    ${(S.pairs || {})[f.path] ? '<div class="row"><button class="pbtn" id="pUn">ביטול הזיווג</button></div>' : ''}`);
  const bind = () => $$('#pl .res').forEach(d => d.onclick = () => { S.pairs = S.pairs || {}; S.pairs[f.path] = d.dataset.p; S.pairs[d.dataset.p] = f.path; save(); closePanel(); ST.mode = 'par'; go(place({ m: 'par' })); });
  bind();
  $('#pq').oninput = ev => { const q = norm(ev.target.value); if (!q) return; const r = LIB.files.filter(x => x.supported && norm(x.title + ' ' + x.path).includes(q)).slice(0, 60); $('#pl').innerHTML = r.map(x => `<div class="res" data-p="${esc(x.path)}"><span class="rt">${esc(x.title)}</span><br><small>${esc(placeTip(x))}</small></div>`).join(''); bind(); };
  if ($('#pUn')) $('#pUn').onclick = () => { const o = S.pairs[f.path]; delete S.pairs[f.path]; if (o) delete S.pairs[o]; save(); closePanel(); };
}
/** @param {Reader.Book} f */
async function renderPar(f, b, token){
  const c = $('#content'); const pf = pairOf(f);
  if (!pf) { c.innerHTML = '<div class="notice">עדיין לא נבחר ספר מקביל. <button class="pbtn pri" id="pp">בחירת המקור / התרגום</button> <button class="pbtn" id="pBack">חזרה לתצוגה הרגילה</button></div>'; $('#pp').onclick = () => openPairPicker(f); $('#pBack').onclick = () => { ST.mode = 'mg'; go(place({ m: null })); }; return; }
  const u = b.units[ST.unit];
  c.innerHTML = `<div class="unit-h">${esc(f.title)} ⇆ ${esc(pf.title)} · ${esc(u.title || '')}</div><div class="row" style="justify-content:center"><button class="pbtn" id="pSw">החלפת צדדים</button><label class="chk"><input type="checkbox" id="pAl" ${S.parAlign !== false ? 'checked' : ''}> יישור פסקה מול פסקה</label><label class="chk"><input type="checkbox" id="pJa" ${S.jaArabic ? 'checked' : ''}> ערבית־יהודית באותיות ערביות</label><button class="pbtn" id="pCh">ספר מקביל אחר</button><button class="pbtn" id="pOpen">פתח את ${esc(pf.title)}</button></div><div id="parb" class="loading">טוען…</div>`;
  $('#pCh').onclick = () => openPairPicker(f); $('#pOpen').onclick = () => go({ p: pf.path, u: null });
  $('#pSw').onclick = () => { S.parSwap = !S.parSwap; save(); rerender(); };
  $('#pAl').onchange = e => { S.parAlign = e.target.checked; save(); rerender(); };
  $('#pJa').onchange = e => { S.jaArabic = e.target.checked; save(); rerender(); };
  let pb; try { pb = await loadBook(pf.id); } catch(e) { $('#parb').textContent = 'שגיאה בטעינת ' + pf.title; return; }
  if (token !== ST.loadingToken) return;
  const secKey = e => e.addr && e.addr.length ? e.addr.join('.') : null;
  const groups = (bk, start, end) => { const m = new Map(); const order = []; for (let i = start; i < end; i++) { const e = bk.E[i]; if (e.h) continue; const k = secKey(e); if (k == null) continue; if (!m.has(k)) { m.set(k, []); order.push(k); } m.get(k).push(i); } return { m, order }; };
  const A = groups(b, u.start, u.end);
  const ui = pb.unitOfVal.get(String(u.val));
  const B = ui != null ? groups(pb, pb.units[ui].start, pb.units[ui].end) : { m: new Map(), order: [] };
  const keys = A.order.slice(); for (const k of B.order) if (!A.m.has(k)) keys.push(k);
  const lab = k => { const parts = k.split('.'); const last = parts[parts.length - 1]; return /^\d+$/.test(last) ? heb(+last) : last; };
  const paras = (bk, idx) => (idx || []).map(i => ({ html: bk.E[i].html, text: plainOfHtml(bk.E[i].html), mtext: /class="mtext"/.test(bk.E[i].html), i }));
  const cellOf = (bk, arr, cls) => arr.length ? `<div class="${cls}">${arr.map(x => `<p data-i="${x.i}">${render(x.html)}</p>`).join('')}</div>` : '<div class="pgap"></div>';
  const sw = !!S.parSwap; const jaA = isJA(f), jaB = isJA(pf);
  const rows = [];
  const pairs = keys.map(k => [paras(b, A.m.get(k)), paras(pb, B.m.get(k))]);
  const al = S.parAlign === false ? pairs.map(p => [p]) : await alignParsMany(pairs);
  if (token !== ST.loadingToken) return;
  keys.forEach((k, ki) => {
    al[ki].forEach((pair, ri) => {
      const a = cellOf(b, pair[0], jaA ? 'ja' : ''), bb = cellOf(pf === pf ? pb : pb, pair[1], jaB ? 'ja' : '');
      rows.push(`<tr data-k="${esc(k)}" class="${ri ? 'sub' : 'first'}"><td class="cn">${ri ? '' : lab(k)}</td><td>${sw ? bb : a}</td><td>${sw ? a : bb}</td></tr>`);
    });
  });
  $('#parb').className = '';
  $('#parb').innerHTML = (ui == null ? `<div class="notice">לא נמצא בספר המקביל מקום תואם ל"${esc(u.title)}". ודאו ששני הספרים מחולקים באותה צורה (מסכת/פרק/משנה).</div>` : '') + `<table class="cmp par"><thead><tr><th></th><th>${esc(sw ? pf.title : f.title)}</th><th>${esc(sw ? f.title : pf.title)}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  if (S.jaArabic) $$('#parb .ja').forEach(jaTransform);
  $$('#parb tr').forEach(tr => { tr.onmouseenter = () => $$(`#parb tr[data-k="${CSS.escape(tr.dataset.k)}"]`).forEach(x => x.classList.add('hov')); tr.onmouseleave = () => $$('#parb tr.hov').forEach(x => x.classList.remove('hov')); });
}

