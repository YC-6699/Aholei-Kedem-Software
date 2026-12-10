/* =====================================================================
   newcode6: (1) תצוגת מסמך PDF בתוך הקורא; (2) עדיפות ללחיצות המשתמש
   על פני עבודת רקע (קריאת ספרים לאינדקס), כדי שכל כפתור יגיב מיד
   ===================================================================== */
// marks → zero-width spaces (same length), so a match found in the bare letters marks the original text
function marksToZw(s){ return s.replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '\u200B').replace(/\u05BE/g, ' '); }
// ---- user first: background jobs pause while the user clicks, types or scrolls
const BG = { last: 0 };
for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => { BG.last = performance.now(); }, { capture: true, passive: true });
async function bgPause(){ // called by background loops between books
  while (performance.now() - BG.last < 1500) await sleep(250);
}
{ const st = document.createElement('style'); st.textContent = "/* ---------- PDF document view ---------- */\n#content.pdfcontent{padding:14px 10px 60px}\n.pdfv{display:flex;flex-direction:column;align-items:center;gap:14px}\n.pdfp{position:relative;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25);flex:none;overflow:hidden;direction:ltr}\n.pdfp canvas{position:absolute;top:0;left:0;display:block}\n.pdfp .pdfnum{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);color:#bbb;font-size:28px;font-family:var(--ui)}\n.pdfp.err::after{content:\"\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05d4\u05e6\u05d9\u05d2 \u05d0\u05ea \u05d4\u05e2\u05de\u05d5\u05d3\";position:absolute;top:40%;width:100%;text-align:center;color:var(--accent);font-family:var(--ui)}\nbody.theme-dark .pdfp canvas{filter:invert(.88) hue-rotate(180deg)}\n.pdfpg{display:inline-flex;align-items:center;gap:4px;color:var(--muted);font-size:13px}\n.pdfpg input{width:62px;padding:3px 4px;border:1px solid var(--line);border-radius:5px;background:var(--paper);color:var(--ink);text-align:center}\n#pZoom{padding:3px;border:1px solid var(--line);border-radius:6px;background:var(--paper);color:var(--ink)}\n.pdfp .textLayer{position:absolute;text-align:initial;inset:0;overflow:hidden;opacity:1;line-height:1;-webkit-text-size-adjust:none;text-size-adjust:none;forced-color-adjust:none;transform-origin:0 0;z-index:2}\n.pdfp .textLayer :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0% 0%}\n.pdfp .textLayer span.markedContent{top:0;height:0}\n.pdfp .textLayer ::selection{background:rgba(0,90,255,.3)}\n.pdfp .textLayer br::selection{background:transparent}\n.pdfp .textLayer .endOfContent{display:block;position:absolute;inset:100% 0 0;z-index:-1;cursor:default;user-select:none}\n.pdfp .textLayer mark.pdfhit{background:rgba(255,196,0,.5);color:transparent;border-radius:2px;padding:0}\n"; document.head.appendChild(st); }
// the text view of a PDF book gets a button for the original document
{
  const rb6 = renderBar;
  renderBar = function(f, b, hasMG){
    rb6(f, b, hasMG);
    if (f.ext !== 'pdf' || !$('#bar') || $('#bPdfView')) return;
    const bt = document.createElement('button'); bt.className = 'bt'; bt.id = 'bPdfView'; bt.title = 'הצגת מסמך ה־PDF המקורי, עמוד אחר עמוד'; bt.textContent = '📄 מסמך PDF';
    bt.onclick = () => { const u = b.units[ST.unit]; const pg = u && /^\d+$/.test(String(u.val)) ? +u.val : pdfPageOfUnitTitle(u); S.pdfMode = 'pdf'; save(); ST.mode = 'pdf'; go(place({ m: 'pdf', pg: pg || 1, k: null, l: null })); };
    const t = $('#bar .title'); if (t && t.nextSibling) t.parentNode.insertBefore(bt, t.nextSibling); else $('#bar').appendChild(bt);
  };
}
/* =====================================================================
   תצוגת מסמך PDF בתוך התוכנה: העמודים המקוריים, גלילה רציפה, זום,
   בחירת טקסט והעתקה, וסימון מילות החיפוש בעמוד
   ===================================================================== */
const PDFV = { doc: null, key: null, path: null, token: 0, scale: 1, pages: [], sizes: [], cur: 1, io: null, vis: new Set(), rendered: new Map(), onScroll: null, onResize: null, hlRe: null, hlOpts: null, wantHit: null, raf: 0 };
const PDF_ZOOMS = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
function pdfPageOfUnitTitle(u){ const m = u && String(u.title || '').match(/עמוד\s+([א-ת׳״'"]+|\d+)/); if (!m) return 0; return /^\d+$/.test(m[1]) ? +m[1] : (gem(m[1]) || 0); }
async function pdfPageFromLine(f, line){
  const lines = (await getBookText(f)).split(/\r?\n/); let pg = 0;
  for (let i = 0; i <= Math.min(line, lines.length - 1); i++) { const m = lines[i].match(/^\s*<h2>עמוד\s+([^<]+)<\/h2>/); if (m) pg = gem(m[1].trim()) || pg; }
  return pg;
}
function pdfTeardown(){
  PDFV.token++;
  if (PDFV.io) { PDFV.io.disconnect(); PDFV.io = null; }
  if (PDFV.onScroll) { $('#main').removeEventListener('scroll', PDFV.onScroll); PDFV.onScroll = null; }
  if (PDFV.onResize) { window.removeEventListener('resize', PDFV.onResize); PDFV.onResize = null; }
  for (const rec of PDFV.rendered.values()) pdfCancel(rec);
  PDFV.rendered.clear(); PDFV.vis.clear(); PDFV.pages = [];
}
function pdfCancel(rec){ rec.cancel = true; try { rec.task && rec.task.cancel(); } catch(e) {} try { rec.tt && rec.tt.cancel(); } catch(e) {} try { rec.page && rec.page.cleanup(); } catch(e) {} }
async function pdfOpenDoc(f){
  const file = await f.getFile();
  const key = f.path + '|' + file.size + '|' + file.lastModified;
  if (PDFV.key === key && PDFV.doc) return PDFV.doc; // the last document stays open: going back to it is instant
  if (PDFV.doc) { try { await PDFV.doc.destroy(); } catch(e) {} PDFV.doc = null; PDFV.key = null; }
  const lib = await ensurePdfJs(); if (!lib) throw new Error('רכיב ה־PDF לא נטען');
  const base = { isEvalSupported: false, disableFontFace: false, useSystemFonts: true };
  const pw = pdfWorker('view'); if (pw) base.worker = pw;
  let task;
  if (file.size > 48 * 1048576 && lib.PDFDataRangeTransport) { // big files: only the parts on screen are read
    const first = new Uint8Array(await file.slice(0, 1048576).arrayBuffer());
    const tr = new lib.PDFDataRangeTransport(file.size, first);
    tr.requestDataRange = (b, e) => { file.slice(b, e).arrayBuffer().then(buf => tr.onDataRange(b, new Uint8Array(buf))); };
    task = lib.getDocument(Object.assign({ range: tr, length: file.size, rangeChunkSize: 1048576, disableAutoFetch: true, disableStream: true }, base));
  } else task = lib.getDocument(Object.assign({ data: new Uint8Array(await file.arrayBuffer()) }, base));
  const doc = await task.promise;
  PDFV.doc = doc; PDFV.key = key; PDFV.path = f.path;
  return doc;
}
function pdfBarH(){ const b = $('#bar'); return b ? b.offsetHeight : 0; }
function pdfTop(el){ const main = $('#main'); return el.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop; }
function pdfFitScale(mode){
  const main = $('#main'); const s0 = PDFV.sizes[PDFV.cur - 1] || PDFV.sizes[0] || { w: 600, h: 800 };
  const fw = Math.max(0.2, (main.clientWidth - 60) / s0.w);
  if (mode === 'page') return Math.max(0.2, Math.min(fw, (main.clientHeight - pdfBarH() - 30) / s0.h));
  return Math.min(3, fw);
}
function pdfScaleOf(z){ return z === 'fit' || z === 'page' || !z ? pdfFitScale(z || 'fit') : +z; }
function pdfLayout(){
  PDFV.pages.forEach((d, k) => { const s = PDFV.sizes[k]; d.style.width = Math.round(s.w * PDFV.scale) + 'px'; d.style.height = Math.round(s.h * PDFV.scale) + 'px'; });
}
function pdfObserve(){
  if (PDFV.io) PDFV.io.disconnect();
  PDFV.vis.clear();
  const tok = PDFV.token;
  PDFV.io = new IntersectionObserver(ents => {
    if (tok !== PDFV.token) return;
    for (const en of ents) { const n = +en.target.dataset.n; if (en.isIntersecting) { PDFV.vis.add(n); pdfRenderPage(n); } else PDFV.vis.delete(n); }
    pdfTrim();
  }, { root: $('#main'), rootMargin: '1500px 0px' });
  PDFV.pages.forEach(d => PDFV.io.observe(d));
}
function pdfTrim(){ // keep memory low: pages far off screen give back their pictures
  if (PDFV.rendered.size <= 16) return;
  const far = [...PDFV.rendered.keys()].filter(n => !PDFV.vis.has(n)).sort((a, b) => Math.abs(b - PDFV.cur) - Math.abs(a - PDFV.cur));
  for (const n of far) { if (PDFV.rendered.size <= 12) break; pdfUnrender(n); }
}
function pdfUnrender(n){
  const rec = PDFV.rendered.get(n); if (rec) pdfCancel(rec);
  PDFV.rendered.delete(n);
  const d = PDFV.pages[n - 1]; if (d) d.querySelectorAll('canvas,.textLayer').forEach(x => { if (x.tagName === 'CANVAS') { x.width = 0; x.height = 0; } x.remove(); });
}
async function pdfRenderPage(n){
  if (PDFV.rendered.has(n) || !PDFV.doc) return;
  const tok = PDFV.token, div = PDFV.pages[n - 1]; if (!div) return;
  const rec = { cancel: false }; PDFV.rendered.set(n, rec);
  try {
    const page = await PDFV.doc.getPage(n); rec.page = page;
    if (tok !== PDFV.token || rec.cancel) return;
    const v1 = page.getViewport({ scale: 1 }); const s = PDFV.sizes[n - 1];
    if (Math.abs(v1.width - s.w) > 1 || Math.abs(v1.height - s.h) > 1) { // a page of another size: fix its box without moving what is on screen
      const main = $('#main'); const above = pdfTop(div) < main.scrollTop; const oldH = div.offsetHeight;
      PDFV.sizes[n - 1] = { w: v1.width, h: v1.height };
      div.style.width = Math.round(v1.width * PDFV.scale) + 'px'; div.style.height = Math.round(v1.height * PDFV.scale) + 'px';
      if (above) main.scrollTop += div.offsetHeight - oldH;
    }
    const vp = page.getViewport({ scale: PDFV.scale });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cv = document.createElement('canvas');
    cv.width = Math.floor(vp.width * dpr); cv.height = Math.floor(vp.height * dpr);
    cv.style.width = Math.floor(vp.width) + 'px'; cv.style.height = Math.floor(vp.height) + 'px';
    rec.task = page.render({ canvasContext: cv.getContext('2d', { alpha: false }), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null });
    await rec.task.promise;
    if (tok !== PDFV.token || rec.cancel) { cv.width = 0; return; }
    div.querySelectorAll('canvas,.textLayer').forEach(x => x.remove());
    div.classList.remove('err'); div.appendChild(cv);
    // text layer: lets the user select and copy, and carries the search marks
    const tc = await page.getTextContent();
    if (tok !== PDFV.token || rec.cancel) return;
    const tl = document.createElement('div'); tl.className = 'textLayer';
    div.style.setProperty('--scale-factor', vp.scale); div.appendChild(tl);
    const textDivs = [];
    rec.tt = window.pdfjsLib.renderTextLayer({ textContentSource: tc, container: tl, viewport: vp, textDivs });
    await rec.tt.promise;
    if (tok !== PDFV.token || rec.cancel) return;
    pdfMarkHits(textDivs, n);
  } catch(e) {
    if (e && /Cancel/i.test(e.name || '')) return;
    console.warn('pdf page', n, e); if (tok === PDFV.token) { div.classList.add('err'); PDFV.rendered.delete(n); }
  }
}
function pdfMarkHits(divs, n){
  const re = PDFV.hlRe; if (!re) return;
  const ign = !PDFV.hlOpts || PDFV.hlOpts.ignoreMarks !== false;
  let first = null;
  for (const d of divs) {
    const t = d.textContent; if (!t || !t.trim()) continue;
    const hay = ign ? marksToZw(t) : t; re.lastIndex = 0;
    let m, last = 0, html = '', any = false;
    while ((m = re.exec(hay))) { if (!m[0].length) { re.lastIndex++; continue; } any = true; html += esc(t.slice(last, m.index)) + '<mark class="pdfhit">' + esc(t.slice(m.index, m.index + m[0].length)) + '</mark>'; last = m.index + m[0].length; }
    if (any) { d.innerHTML = html + esc(t.slice(last)); if (!first) first = d; }
  }
  if (first && PDFV.wantHit === n) { PDFV.wantHit = null; const main = $('#main'); main.scrollTop = Math.max(0, pdfTop(first) - main.clientHeight * 0.35); }
}
function pdfTrackPage(){
  const main = $('#main'); const ps = PDFV.pages; if (!ps.length) return;
  const mid = main.scrollTop + pdfBarH() + (main.clientHeight - pdfBarH()) * 0.3;
  let lo = 0, hi = ps.length - 1, r = 0;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (pdfTop(ps[m]) <= mid) { r = m; lo = m + 1; } else hi = m - 1; }
  pdfSetCur(r + 1);
}
function pdfSetCur(n){
  if (n === PDFV.cur && ST.pg === n) return;
  PDFV.cur = n; ST.pg = n;
  const inp = $('#pdfPg'); if (inp && document.activeElement !== inp) inp.value = n;
  if (ST.bookId == null) return;
  history.replaceState(null, '', '#' + Object.entries(place({ l: null })).filter(([a, v]) => v != null && v !== '').map(([a, v]) => a + '=' + encodeURIComponent(v)).join('&'));
  S.lastPlace = place(); clearTimeout(pdfSetCur._t); pdfSetCur._t = setTimeout(() => { pdfHistory(LIB.files[ST.bookId]); save(); syncTab(); }, 800);
}
function pdfGoPage(n){
  if (!PDFV.pages.length) return;
  n = Math.max(1, Math.min(PDFV.pages.length, n | 0));
  const main = $('#main'); main.scrollTop = Math.max(0, pdfTop(PDFV.pages[n - 1]) - pdfBarH() - 8);
  pdfSetCur(n);
}
function pdfSetZoom(z){
  const keep = PDFV.cur; const main = $('#main');
  const el = PDFV.pages[keep - 1]; const rel = el ? (main.scrollTop + pdfBarH() - pdfTop(el)) / Math.max(1, el.offsetHeight) : 0;
  S.pdfZoom = z; save();
  for (const n of [...PDFV.rendered.keys()]) pdfUnrender(n);
  PDFV.token++; PDFV.scale = pdfScaleOf(z); pdfLayout(); pdfDrawZoom();
  const el2 = PDFV.pages[keep - 1]; if (el2) main.scrollTop = Math.max(0, pdfTop(el2) + rel * el2.offsetHeight - pdfBarH());
  pdfObserve();
}
function pdfZoomStep(dir){
  const s = PDFV.scale; let nx = dir > 0 ? PDF_ZOOMS.find(z => z > s + 0.01) : [...PDF_ZOOMS].reverse().find(z => z < s - 0.01);
  if (nx == null) nx = dir > 0 ? PDF_ZOOMS[PDF_ZOOMS.length - 1] : PDF_ZOOMS[0];
  pdfSetZoom(nx);
}
function pdfDrawZoom(){
  const sel = $('#pZoom'); if (!sel) return;
  const z = S.pdfZoom || 'fit'; const pct = Math.round(PDFV.scale * 100);
  const opts = [['fit', 'התאמה לרוחב'], ['page', 'עמוד שלם']].concat(PDF_ZOOMS.map(v => [String(v), Math.round(v * 100) + '%']));
  if (z !== 'fit' && z !== 'page' && !PDF_ZOOMS.includes(+z)) opts.push([String(z), pct + '%']);
  sel.innerHTML = opts.map(([v, l]) => `<option value="${v}" ${String(z) === v ? 'selected' : ''}>${l}${(v === 'fit' || v === 'page') && String(z) === v ? ` (${pct}%)` : ''}</option>`).join('');
}
function pdfHistory(f){
  if (!f) return;
  const params = { p: f.path, m: 'pdf', pg: PDFV.cur };
  S.history = (S.history || []).filter(h => h.params.p !== f.path);
  S.history.unshift({ title: f.title, label: 'עמוד ' + heb(PDFV.cur), params, t: Date.now() });
  S.history = S.history.slice(0, 60);
}
async function renderPdfView(f, token){
  const view = $('#view');
  view.innerHTML = `<div id="content"><div class="loading">פותח את ${esc(f.title)}…</div></div>`;
  let pg = ST.pg || 1;
  if (ST.line != null) { try { pg = (await pdfPageFromLine(f, ST.line)) || pg; } catch(e) {} }
  let doc;
  try { doc = await pdfOpenDoc(f); }
  catch(e) {
    if (token !== ST.loadingToken) return;
    view.innerHTML = `<div id="content"><div class="notice">לא ניתן להציג את מסמך ה־PDF: ${esc(e.message || e)}<br><button class="pbtn" id="pTextOnly">¶ הצגת הטקסט שלו</button></div></div>`;
    $('#pTextOnly').onclick = () => go({ p: f.path, m: 'plain' });
    return;
  }
  if (token !== ST.loadingToken) return;
  pdfTeardown(); const tok = PDFV.token;
  const n = doc.numPages; pg = Math.max(1, Math.min(n, pg));
  let p0; try { p0 = await doc.getPage(pg); } catch(e) { p0 = await doc.getPage(1); }
  if (token !== ST.loadingToken || tok !== PDFV.token) return;
  const v0 = p0.getViewport({ scale: 1 });
  PDFV.sizes = Array.from({ length: n }, () => ({ w: v0.width, h: v0.height }));
  PDFV.cur = pg; ST.pg = pg;
  PDFV.hlRe = ST.hl && ST.hl.text && (!ST.hl.path || ST.hl.path === f.path) ? makeSearchRe(ST.hl.text, Object.assign({ ignoreMarks: true }, ST.hl.opts || {})) : null;
  PDFV.hlOpts = ST.hl ? Object.assign({ ignoreMarks: true }, ST.hl.opts || {}) : null;
  PDFV.wantHit = PDFV.hlRe ? pg : null;
  // bar
  const bar = document.createElement('div'); bar.id = 'bar';
  bar.innerHTML = `<span class="title">${esc(f.title)}</span>
    <button class="bt" id="pPrev" title="העמוד הקודם (→)">‹ הקודם</button>
    <span class="pdfpg">עמוד <input id="pdfPg" type="number" min="1" max="${n}" value="${pg}"> מתוך ${n.toLocaleString()}</span>
    <button class="bt" id="pNext" title="העמוד הבא (←)">הבא ›</button>
    <span class="grow"></span>
    <button class="bt" id="pZo" title="הקטנה (−)">−</button><select id="pZoom" title="גודל התצוגה"></select><button class="bt" id="pZi" title="הגדלה (+)">+</button>
    <button class="bt on" title="המסמך המקורי">📄 מסמך PDF</button>
    <button class="bt" id="pText" title="הטקסט שחולץ מהמסמך (לחיפוש, העתקה וקישורים)">¶ טקסט</button>
    <button class="bt" id="bFind" title="חיפוש בספר זה">🔍 בספר</button>
    <button class="bt" id="pExt" title="פתיחה בתוכנת ה־PDF של המחשב (להדפסה ולשמירה)">⇗ פתח בתוכנה</button>
    <button class="bt" id="bPrevBook" title="הספר הקודם בסדרה (Ctrl+→)">⇥ ספר קודם</button><button class="bt" id="bNextBook" title="הספר הבא בסדרה (Ctrl+←)">ספר הבא ⇤</button>
    <button class="bt" id="bNewWin" title="פתח בלשונית חדשה">⧉</button>
    <button class="bt" id="pMark" title="הוסף סימניה">🔖</button>`;
  view.innerHTML = ''; view.appendChild(bar);
  const c = document.createElement('div'); c.id = 'content'; c.className = 'pdfcontent';
  c.innerHTML = `<div class="pdfv" id="pdfv">${Array.from({ length: n }, (_, k) => `<div class="pdfp" data-n="${k + 1}"><span class="pdfnum">${k + 1}</span></div>`).join('')}</div>`;
  view.appendChild(c);
  PDFV.pages = $$('.pdfp', c);
  PDFV.scale = pdfScaleOf(S.pdfZoom || 'fit'); pdfLayout(); pdfDrawZoom();
  // wiring
  $('#pPrev').onclick = () => pdfGoPage(PDFV.cur - 1); $('#pNext').onclick = () => pdfGoPage(PDFV.cur + 1);
  $('#pdfPg').onchange = e => pdfGoPage(+e.target.value);
  $('#pdfPg').onkeydown = e => { if (e.key === 'Enter') { pdfGoPage(+e.target.value); e.target.blur(); } };
  $('#pZo').onclick = () => pdfZoomStep(-1); $('#pZi').onclick = () => pdfZoomStep(1);
  $('#pZoom').onchange = e => pdfSetZoom(e.target.value === 'fit' || e.target.value === 'page' ? e.target.value : +e.target.value);
  $('#pText').onclick = async () => {
    toast('טוען את הטקסט…'); let b; try { b = await loadBook(f.id); } catch(e) { toast('לא ניתן לקרוא את הטקסט'); return; }
    let u = 0; b.units.forEach((x, k) => { const v = /^\d+$/.test(String(x.val)) ? +x.val : pdfPageOfUnitTitle(x); if (v && v <= PDFV.cur) u = k; });
    S.pdfMode = 'plain'; save(); go({ p: f.path, u, m: 'plain' });
  };
  $('#bFind').onclick = () => openSearch('book');
  $('#pExt').onclick = async () => { if (DESK && typeof deskOpen === 'function' && deskPathOf(f)) { deskOpen(f, 'open'); return; } try { const file = await f.getFile(); const blob = file.type === 'application/pdf' ? file : new Blob([file], { type: 'application/pdf' }); const url = URL.createObjectURL(blob); window.open(url + '#page=' + PDFV.cur, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 600000); } catch(e) { toast('לא ניתן לפתוח את הקובץ'); } };
  $('#bPrevBook').onclick = () => stepBook(-1); $('#bNextBook').onclick = () => stepBook(1);
  $('#bNewWin').onclick = () => openInNewTab(place());
  $('#pMark').onclick = () => { S.bookmarks = S.bookmarks || []; S.bookmarks.unshift({ title: f.title, label: 'עמוד ' + heb(PDFV.cur), params: place(), t: Date.now() }); save(); toast('נוספה סימניה'); };
  // ctrl + mouse wheel = zoom
  c.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); clearTimeout(c._wz); const d = e.deltaY < 0 ? 1 : -1; c._wz = setTimeout(() => pdfZoomStep(d), 60); }, { passive: false });
  const main = $('#main');
  PDFV.onScroll = () => { if (PDFV.raf) return; PDFV.raf = requestAnimationFrame(() => { PDFV.raf = 0; pdfTrackPage(); }); };
  main.addEventListener('scroll', PDFV.onScroll, { passive: true });
  PDFV.onResize = () => { clearTimeout(PDFV._rz); PDFV._rz = setTimeout(() => { const z = S.pdfZoom || 'fit'; if (z === 'fit' || z === 'page') pdfSetZoom(z); }, 250); };
  window.addEventListener('resize', PDFV.onResize);
  main.onscroll = null;
  pdfGoPage(pg);
  pdfObserve();
  pdfHistory(f); S.lastPlace = place(); save(); syncTab();
}

/* ---------- names are normalised once, not on every click ---------- */
{
  const norm0 = norm; const NC = new Map();
  norm = function(s){ let r = NC.get(s); if (r === undefined) { r = norm0(s); if (NC.size > 300000) NC.clear(); NC.set(s, r); } return r; };
}
// the book lists of the "choose a text" window are kept until the library changes, and prepared in the background
{
  const cb0 = corpBooks; const C = { files: null, m: new Map() };
  corpBooks = function(c){ if (C.files !== LIB.files) { C.files = LIB.files; C.m.clear(); } if (!C.m.has(c)) C.m.set(c, cb0(c)); return C.m.get(c); };
  const prep = () => { if (!LIB.ready) return; let i = 0; const step = () => { if (i < CORP5.length) { corpBooks(CORP5[i++][0]); (window.requestIdleCallback || setTimeout)(step); } }; step(); };
  const as6 = afterScan; afterScan = function(){ const r = as6.apply(this, arguments); setTimeout(prep, 2500); return r; };
  if (typeof afterScanQuiet === 'function') { const aq6 = afterScanQuiet; afterScanQuiet = function(){ const r = aq6.apply(this, arguments); setTimeout(prep, 2500); return r; }; }
}
