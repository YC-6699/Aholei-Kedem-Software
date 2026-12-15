/* =====================================================================
   הכי גרסינן – a tool of כלים: the readings of the Bavli and of the Rambam in their witnesses (the first
   printings, the manuscripts, the Geniza fragments), from the synopses of the Friedberg project, built
   into the program with permission. The data and every comparison are the engine's (crates/okcore/src/
   garsinan.rs: garsinan_toc, garsinan_unit — every word of every witness classed against the base —,
   garsinan_find); this file only draws.
   Shown in a tab of its own (#gars=1&gid=<unit>), and inside the reader as the book's mode "כ״י" when a
   daf of the Bavli or a chapter of the Rambam is open (renderSyn, below).
   The data are not installed with the program: they are downloaded (about 40 MB) the first time the tool
   is opened, and updated apart from the program (app.json → garsinanManifest).
   Three views (S.grView): 'text' the base's text with its variants marked (a click shows the readings),
   'wit' every witness under the base, its differences marked, 'table' word against word.
   S.grMinor === false = differences of spelling and abbreviation are marked too; S.grBase = {bavli, rambam}
   the base witness's name; S.grOff = the witnesses not shown; S.grLast = {bavli, rambam} the last unit;
   S.grCorpus = the last corpus; S.grAuto === false = no automatic update check.
   ===================================================================== */
const GR = { st: null, toc: null, cache: new Map(), poll: 0, cur: null, unit: null, tok: 0, pop: null };
const GR_NAME = 'הכי גרסינן';
ICONS.versions = '<path d="M4 5h7M4 9h7M4 13h5M13 5h7M13 9h4M13 13h7M4 17h16M4 21h10"/>';
if (!S.grBase || typeof S.grBase !== 'object') S.grBase = {};
if (!Array.isArray(S.grOff)) S.grOff = [];
if (!S.grLast || typeof S.grLast !== 'object') S.grLast = {};

/* ---------- the look ---------- */
{
  const st = document.createElement('style');
  st.textContent = `body.gars #main{position:relative;overflow:hidden}body.gars #view{display:none}
#grBox{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--bg);color:var(--ink)}
.grwrap{display:flex;flex-direction:column;min-height:0}
#content .grwrap{margin-top:4px}
.grbar{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 14px;border-bottom:1px solid var(--line);background:var(--paper);font-size:13.5px}
.grbar select{font:inherit;padding:3px 6px;border:1px solid var(--line);border-radius:7px;background:var(--bg);color:var(--ink);max-width:220px}
.grbar .grgrp{display:flex;gap:4px;align-items:center}
.grbar .grsep{width:1px;height:20px;background:var(--line)}
.grseg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.grseg button{border:0;background:transparent;color:var(--ink);padding:4px 10px;font:inherit;cursor:pointer}
.grseg button.on{background:var(--brandSoft);color:var(--brand);font-weight:600}
.grbtn{border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:8px;padding:4px 10px;font:inherit;cursor:pointer;display:inline-flex;gap:5px;align-items:center}
.grbtn:hover,.grseg button:hover{background:var(--brandSoft)}
.grbtn svg{width:16px;height:16px}
.grbtn[disabled]{opacity:.4;cursor:default}
.grchk{display:inline-flex;gap:5px;align-items:center;cursor:pointer;user-select:none}
.grtitle{font-weight:600;color:var(--brand);font-size:15px}
.grbody{flex:1;overflow:auto;padding:14px 22px 40px}
#content .grbody{overflow:visible;padding:10px 0 30px}
.grleg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:var(--muted);padding:6px 14px;border-bottom:1px solid var(--line)}
.grleg span{display:inline-flex;gap:5px;align-items:center}
.grseg1{margin:0 auto 18px;max-width:var(--pageW,900px)}
.grp{font-size:12px;color:var(--brand);font-weight:600;margin:0 0 4px;letter-spacing:.2px}
.grtext{font-family:var(--font);font-size:calc(var(--fs,20px) * 1.05);line-height:2}
.grw{cursor:pointer;border-radius:3px}
.grw.v2{border-bottom:2px solid var(--grD)}
.grw.v1{border-bottom:1px dotted var(--grM)}
.grw:hover{background:var(--brandSoft)}
.grins.g{opacity:.45}
.grins{display:inline-block;font-size:.62em;vertical-align:super;color:var(--grA);font-weight:700;cursor:pointer;padding:0 1px}
.grwits{display:grid;grid-template-columns:minmax(110px,max-content) 1fr;gap:3px 14px;align-items:baseline}
.grwn{font-size:12.5px;color:var(--muted);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}
.grwn:hover{color:var(--brand)}
.grwn.grb{color:var(--brand);font-weight:600}
.grwt{font-family:var(--font);font-size:var(--fs,20px);line-height:1.85}
.grwt.grb{font-weight:600}
.c2{color:var(--grD);font-weight:600}
.c4{color:var(--grA);font-weight:600}
.c1{text-decoration:underline dotted var(--grM)}
.c5{color:var(--muted);font-style:italic}
.c3{color:var(--muted);text-decoration:line-through;opacity:.55;font-size:.85em}
.cg{color:var(--muted);opacity:.6}
.grtab{border-collapse:collapse;font-family:var(--font);font-size:calc(var(--fs,20px) * .85)}
.grtab th{position:sticky;top:0;background:var(--paper);font:600 11.5px var(--ui);color:var(--muted);padding:4px 6px;border-bottom:1px solid var(--line);max-width:110px;white-space:normal;vertical-align:bottom;cursor:pointer}
.grtab th.grb{color:var(--brand)}
.grtab td{padding:2px 7px;border-bottom:1px solid color-mix(in srgb,var(--line) 50%,transparent);white-space:nowrap}
.grtab td.n{background:color-mix(in srgb,var(--line) 35%,transparent)}
.grtabw{overflow:auto;max-width:100%}
.grpop{position:fixed;z-index:60;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.22);padding:10px 12px;max-width:420px;max-height:60vh;overflow:auto;font-size:13.5px}
.grpop h4{margin:0 0 6px;font-size:13px;color:var(--brand)}
.grrd{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:baseline}
.grrd b{font-family:var(--font);font-size:18px;font-weight:600}
.grrd small{color:var(--muted)}
.grpop label{display:flex;gap:6px;align-items:center;padding:2px 0;cursor:pointer}
.grpop .grph{font-weight:600;margin:8px 0 2px;color:var(--muted);font-size:12px}
.grpop .grrow{display:flex;gap:6px;margin-bottom:6px}
.grinfo{display:grid;grid-template-columns:auto 1fr;gap:3px 10px}
.grinfo span:nth-child(odd){color:var(--muted)}
.grmsg{flex:1;display:flex;align-items:center;justify-content:center}
.grmsg>div{max-width:460px;text-align:center;display:grid;gap:14px;justify-items:center}
.grmsg b{font-size:20px;color:var(--brand)}.grmsg p{margin:0;color:var(--muted);line-height:1.6}
.grmsg .pkbar{width:280px}
.grempty{color:var(--muted);text-align:center;padding:30px}
:root{--grD:#b3261e;--grA:#1d7a3a;--grM:#7a6a3a}
body.dark,body.slate,body.navy,body.brown{--grD:#ff8a80;--grA:#7fd49a;--grM:#d8c58f}`;
  document.head.appendChild(st);
}

/* ---------- the data ---------- */
const grCall = (cmd, a) => DESK.call(cmd, a || {});
async function grStatus(){ try { GR.st = await grCall('garsinan_status'); } catch(e) { GR.st = { error: String(e.message || e) }; } return GR.st; }
const grReady = () => !!(GR.st && GR.st.installed);
function grWatch(){
  if (GR.poll) return;
  const step = async () => {
    const s = await grStatus();
    GR.poll = s.busy ? setTimeout(step, 1000) : 0;
    if (!s.busy) { GR.toc = null; GR.cache.clear(); }
    grRedraw();
    if (document.body.classList.contains('set-open') && SETW.cur === 'tool-garsinan') setRedraw();
  };
  GR.poll = setTimeout(step, 600);
}
// reads the manifest and downloads newer data; `loud`: the user asked, so the answer is said
async function grCheck(loud){
  let r;
  try { r = GR.st = await grCall('garsinan_check', { url: localStorage['ok-desk-garsinanManifest'] || '' }); }
  catch(e) { await grStatus(); grRedraw(); if (loud) toast('בדיקת העדכון נכשלה: ' + (e.message || e), 6000); return; }
  if (r.busy) { grWatch(); if (loud) toast('מוריד את הנתונים…', 3000); }
  else if (loud) toast(r.installed ? 'נתוני הנוסחאות מעודכנים' : 'הנתונים לא הורדו');
  grRedraw();
}
async function grToc(){ if (!GR.toc) GR.toc = await grCall('garsinan_toc'); return GR.toc; }
async function grUnit(id){
  // the base chosen for each corpus (the witnesses of the two corpora have names of their own)
  const bases = [S.grBase.bavli, S.grBase.rambam].filter(Boolean);
  const k = id + '|' + bases.join('|');
  if (GR.cache.has(k)) return GR.cache.get(k);
  const u = await grCall('garsinan_unit', { id, bases });
  if (GR.cache.size > 40) GR.cache.delete(GR.cache.keys().next().value);
  GR.cache.set(k, u);
  return u;
}

/* ---------- the witnesses ---------- */
function grKind(w){
  const k = (w.info && w.info.kind) || '';
  if (/גניזה/.test(k) || /^(CUL|Lewis|BL|Oxford|JTS: ENA|St\.|Cambridge|NY|Paris: AIU|Budapest)/.test(w.n)) return 'g';
  if (/מהדורות|דפוס/.test(k) || /^(וילנא|שונצינו|ונציה|דפוס)/.test(w.n)) return 'p';
  if (/^(רמב"ם |מפעל משנה תורה)/.test(w.n)) return 'e';
  return 'm';
}
const GR_KINDS = { p: 'דפוסים', m: 'כתבי יד', g: 'קטעי גניזה', e: 'מהדורות מחקר' };
const grFrag = (u, j) => { const w = u.wits[j]; if (w.fr == null) w.fr = grKind(w) === 'g'; return w.fr; };
const grShown = (u, j) => j === u.base || !S.grOff.includes(u.wits[j].n);
// the witnesses that have any text in a passage
const grHas = (s, j) => s.r.some(r => r[j] != null && r[j] !== '');

/* ---------- drawing ---------- */
const grHide = () => S.grMinor !== false;
function grCls(c){ if (c === 1 && grHide()) return 0; return c; }
// a passage in the view 'text': the base's words, marked where a shown witness differs
function grTextHtml(u, s, si){
  const b = u.base, out = [];
  const shownJ = u.wits.map((_, j) => j).filter(j => j !== b && grShown(u, j));
  for (let i = 0; i < s.r.length; i++) {
    const bw = s.r[i][b];
    if (bw == null) continue;
    if (bw === '') {
      // words the base does not have: one mark for a run of them
      let k = i; while (k + 1 < s.r.length && s.r[k + 1][b] === '') k++;
      let add = 0;
      for (let x = i; x <= k && add < 2; x++) for (const j of shownJ) if (s.c[x][j] === 4) { add = Math.max(add, grFrag(u, j) ? 1 : 2); if (add === 2) break; }
      if (add) out.push(`<span class="grins${add === 1 ? ' g' : ''}" data-s="${si}" data-i="${i}" data-k="${k}" title="${add === 1 ? 'נוסף בקטעי גניזה' : 'נוסף בעדים אחרים'}">+</span>`);
      i = k; continue;
    }
    // a full line: a printing or a manuscript reads otherwise; a dotted one: only the fragments of the Geniza
    // (whose missing words are mostly lost, not left out), or only spelling and abbreviation
    let v = 0;
    for (const j of shownJ) {
      const c = grCls(s.c[i][j]), frag = grFrag(u, j);
      if (!frag && (c === 2 || c === 3)) { v = 2; break; }
      if (c === 1 || (frag && c === 2)) v = 1;
    }
    out.push(v ? `<span class="grw v${v}" data-s="${si}" data-i="${i}">${esc(bw)}</span>` : esc(bw));
  }
  return `<div class="grtext">${out.join(' ')}</div>`;
}
// a witness's words in the view 'wit'
function grWitHtml(u, s, j){
  const out = []; let gap = false;
  for (let i = 0; i < s.r.length; i++) {
    const w = s.r[i][j], c = grCls(s.c[i][j]);
    if (w == null) { if (!gap && out.length) out.push('<span class="cg">…</span>'); gap = true; continue; }
    gap = false;
    if (c === 3) { const bw = s.r[i][u.base]; if (bw) out.push(`<span class="c3" title="חסר: ${esc(bw)}">${esc(bw)}</span>`); continue; }
    if (w === '') continue;
    out.push(c ? `<span class="c${c}">${esc(w)}</span>` : esc(w));
  }
  return out.join(' ');
}
function grWitsHtml(u, s){
  const rows = [];
  const order = [u.base].concat(u.wits.map((_, j) => j).filter(j => j !== u.base && grShown(u, j)));
  for (const j of order) {
    if (!grHas(s, j)) continue;
    const base = j === u.base ? ' grb' : '';
    rows.push(`<div class="grwn${base}" data-w="${j}" title="${esc(u.wits[j].n)}">${esc(u.wits[j].n)}</div><div class="grwt${base}">${grWitHtml(u, s, j)}</div>`);
  }
  return `<div class="grwits">${rows.join('')}</div>`;
}
function grTableHtml(u, s){
  const cols = [u.base].concat(u.wits.map((_, j) => j).filter(j => j !== u.base && grShown(u, j) && grHas(s, j)));
  const head = cols.map(j => `<th class="${j === u.base ? 'grb' : ''}" data-w="${j}" title="${esc(u.wits[j].n)}">${esc(u.wits[j].n)}</th>`).join('');
  const body = [];
  for (let i = 0; i < s.r.length; i++) {
    if (!cols.some(j => s.r[i][j])) continue;
    body.push('<tr>' + cols.map(j => {
      const w = s.r[i][j], c = grCls(s.c[i][j]);
      if (w == null) return '<td class="n"></td>';
      if (c === 3) return '<td><span class="c3">—</span></td>';
      return `<td>${c ? `<span class="c${c}">${esc(w)}</span>` : esc(w)}</td>`;
    }).join('') + '</tr>');
  }
  return `<div class="grtabw"><table class="grtab"><thead><tr>${head}</tr></thead><tbody>${body.join('')}</tbody></table></div>`;
}
function grLegend(){
  const it = (cls, t, d) => `<span><span class="${cls}">${t}</span>${d}</span>`;
  if ((S.grView || 'text') === 'text') return `<div class="grleg"><span><span class="grw v2">קו מלא</span> נוסח אחר בכתבי היד או בדפוסים</span><span><span class="grw v1">קו מנוקד</span> ${grHide() ? 'רק בקטעי גניזה' : 'רק בקטעי גניזה, או כתיב וקיצור'}</span><span><span class="grins">+</span> מילים שנוספו בעדים</span><span>לחיצה על מילה: הנוסחאות שלה</span></div>`;
  return `<div class="grleg">${it('c2', 'אדום', ' מילה אחרת')}${it('c4', 'ירוק', ' נוסף')}${it('c3', 'מחוק', ' חסר')}${grHide() ? '' : it('c1', 'קו מנוקד', ' כתיב או קיצור')}${it('c5', 'נטוי', ' פגום')}</div>`;
}
function grBodyHtml(u){
  if (!u.segs.length) return '<div class="grempty">אין טקסט ליחידה זו</div>';
  const v = S.grView || 'text';
  return u.segs.map((s, si) => `<section class="grseg1" data-si="${si}"><div class="grp">${esc(s.p)}</div>${v === 'wit' ? grWitsHtml(u, s) : v === 'table' ? grTableHtml(u, s) : grTextHtml(u, s, si)}</section>`).join('');
}

/* ---------- the bar ---------- */
const grUnitName = u => u.corpus === 'bavli' ? `${u.book} ${u.label}` : `${u.sub}, ${u.label}`;
async function grBarHtml(u, nav){
  let navh = '';
  if (nav) {
    const t = await grToc();
    const corpus = u ? u.corpus : (S.grCorpus || 'bavli');
    const books = t[corpus] || [];
    const bi = Math.max(0, books.findIndex(b => u && b.n === u.book));
    const book = books[bi] || { u: [], s: [] };
    let subs = '', units = book.u || [];
    if (corpus === 'rambam') {
      const ss = book.s || [];
      const si = Math.max(0, ss.findIndex(x => u && x.n === u.sub));
      subs = `<select id="grSub" aria-label="הלכות">${ss.map((x, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select>`;
      units = (ss[si] || { u: [] }).u;
    }
    navh = `<div class="grgrp grseg" role="tablist"><button data-corp="bavli" class="${corpus === 'bavli' ? 'on' : ''}">בבלי</button><button data-corp="rambam" class="${corpus === 'rambam' ? 'on' : ''}">רמב"ם</button></div>
      <div class="grgrp"><select id="grBook" aria-label="${corpus === 'bavli' ? 'מסכת' : 'ספר'}">${books.map((b, i) => `<option value="${i}" ${i === bi ? 'selected' : ''}>${esc(b.n)}</option>`).join('')}</select>${subs}
      <select id="grUnitSel" aria-label="${corpus === 'bavli' ? 'דף' : 'פרק'}">${units.map(([id, l]) => `<option value="${id}" ${u && id === u.id ? 'selected' : ''}>${esc(corpus === 'bavli' ? 'דף ' + l : l)}</option>`).join('')}</select>
      <button class="grbtn" id="grPrev" title="הקודם" ${u && u.prev ? '' : 'disabled'}>${ICON('prev')}</button><button class="grbtn" id="grNext" title="הבא" ${u && u.next ? '' : 'disabled'}>${ICON('next')}</button></div><span class="grsep"></span>`;
  }
  const v = S.grView || 'text';
  const views = [['text', 'נוסח וחילופים'], ['wit', 'כל עד לעצמו'], ['table', 'מילה מול מילה']];
  const baseSel = u ? `<label class="grgrp">בסיס: <select id="grBase" aria-label="נוסח הבסיס">${u.wits.map((w, j) => grHasAny(u, j) ? `<option value="${j}" ${j === u.base ? 'selected' : ''}>${esc(w.n)}</option>` : '').join('')}</select></label>` : '';
  return `<div class="grbar">${navh}<div class="grseg" role="tablist">${views.map(([k, t]) => `<button data-view="${k}" class="${v === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${baseSel}<button class="grbtn" id="grWitBtn" title="בחירת העדים המוצגים">עדים${u ? ` <small>(${u.wits.filter((w, j) => grShown(u, j) && grHasAny(u, j)).length}/${u.wits.filter((w, j) => grHasAny(u, j)).length})</small>` : ''}</button>
    <label class="grchk" title="הבדלי כתיב מלא וחסר, קיצורים בגרש וראשי תיבות"><input type="checkbox" id="grMinor" ${grHide() ? 'checked' : ''}>בלי הבדלי כתיב וקיצורים</label>
    ${!nav && u ? `<button class="grbtn" id="grTab" title="פתיחת הדף בכלי, בלשונית משלו">${ICON('versions')} בלשונית</button>` : ''}<button class="grbtn" id="grSet" title="הגדרות הכלי">${ICON('settings')}</button></div>`;
}
const grHasAny = (u, j) => u.segs.some(s => grHas(s, j));

/* ---------- the popovers ---------- */
function grPopClose(){ if (GR.pop) { GR.pop.remove(); GR.pop = null; } }
function grPopAt(el, html){
  grPopClose();
  const p = document.createElement('div'); p.className = 'grpop'; p.innerHTML = html;
  document.body.appendChild(p); GR.pop = p;
  const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
  let top = r.bottom + 6; if (top + pr.height > innerHeight - 8) top = Math.max(8, r.top - pr.height - 6);
  let left = r.left + r.width / 2 - pr.width / 2; left = Math.max(8, Math.min(left, innerWidth - pr.width - 8));
  p.style.top = top + 'px'; p.style.left = left + 'px';
  return p;
}
document.addEventListener('mousedown', ev => { if (GR.pop && !GR.pop.contains(ev.target)) grPopClose(); }, true);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && GR.pop) { grPopClose(); ev.stopPropagation(); } }, true);
// the readings of one place (a base word, or a run of words the base lacks), grouped
function grReadings(el, u){
  const s = u.segs[+el.dataset.s]; const i = +el.dataset.i, k = el.dataset.k != null ? +el.dataset.k : i;
  const groups = new Map();
  for (let j = 0; j < u.wits.length; j++) {
    if (j !== u.base && !grShown(u, j)) continue;
    const cells = []; let none = true;
    for (let x = i; x <= k; x++) { const w = s.r[x][j]; if (w != null) none = false; if (w) cells.push(w); }
    if (none) continue;
    const t = cells.join(' ');
    const lost = t && s.c.slice(i, k + 1).every(r => r[j] === 5);
    const key = lost ? '\u0001' : t || '\u0000';
    if (!groups.has(key)) groups.set(key, { t, lost, wits: [] });
    groups.get(key).wits.push(j);
  }
  const rows = [...groups.values()].sort((a, b) => (b.wits.includes(u.base) - a.wits.includes(u.base)) || b.wits.length - a.wits.length)
    .map(g => `<b>${g.lost ? '<span class="c5">פגום</span>' : g.t ? esc(g.t) : '<span class="c3">חסר</span>'}</b><small>${g.wits.map(j => esc(u.wits[j].n)).join(' · ')}</small>`).join('');
  grPopAt(el, `<h4>${k > i ? 'נוסף בעדים' : 'הנוסחאות'}</h4><div class="grrd">${rows}</div>`);
}
function grWitInfo(el, u){
  const w = u.wits[+el.dataset.w]; const i = w.info || {};
  const row = (t, v) => v ? `<span>${t}</span><span>${esc(v)}</span>` : '';
  grPopAt(el, `<h4>${esc(w.n)}</h4><div class="grinfo">${row('סוג', i.kind || GR_KINDS[grKind(w)])}${row('מספר', i.shelf)}${row('ספרייה', i.place)}${row('מסורת', i.trad)}${row('זמן', i.date)}${row('הערה', i.note)}</div>`);
}
function grWitPicker(el, u, redraw){
  const avail = u.wits.map((w, j) => j).filter(j => j !== u.base && grHasAny(u, j));
  const by = {}; for (const j of avail) (by[grKind(u.wits[j])] = by[grKind(u.wits[j])] || []).push(j);
  const groups = ['p', 'm', 'e', 'g'].filter(k => by[k]).map(k => `<div class="grph">${GR_KINDS[k]}</div>` + by[k].map(j => `<label><input type="checkbox" data-w="${j}" ${grShown(u, j) ? 'checked' : ''}>${esc(u.wits[j].n)}</label>`).join('')).join('');
  const p = grPopAt(el, `<div class="grrow"><button class="grbtn" data-all="1">כולם</button><button class="grbtn" data-nog="1">בלי קטעי גניזה</button></div>${groups || '<div class="grempty">אין עדים נוספים</div>'}`);
  const set = (j, on) => { const n = u.wits[j].n; const off = new Set(S.grOff); on ? off.delete(n) : off.add(n); S.grOff = [...off]; };
  $$('[data-w]', p).forEach(c => c.onchange = () => { set(+c.dataset.w, c.checked); save(); redraw(); });
  $('[data-all]', p).onclick = () => { for (const j of avail) set(j, true); save(); $$('[data-w]', p).forEach(c => c.checked = true); redraw(); };
  $('[data-nog]', p).onclick = () => { for (const j of avail) set(j, grKind(u.wits[j]) !== 'g'); save(); $$('[data-w]', p).forEach(c => c.checked = grShown(u, +c.dataset.w)); redraw(); };
}

/* ---------- one view: the bar and the body, in a host (the tab, or the reader's page) ---------- */
async function grDraw(host, id, opt = {}){
  const tok = ++GR.tok;
  let u = null;
  if (id) { try { u = await grUnit(id); } catch(e) { host.innerHTML = `<div class="grempty">${esc(e.message || String(e))}</div>`; return; } }
  if (tok !== GR.tok) return;
  GR.unit = u;
  const bar = await grBarHtml(u, opt.nav);
  if (tok !== GR.tok) return;
  const keep = host.querySelector('.grbody') ? host.querySelector('.grbody').scrollTop : 0;
  host.innerHTML = `<div class="grwrap" style="${opt.nav ? 'flex:1;min-height:0' : ''}">${bar}${u ? grLegend() : ''}<div class="grbody">${u ? grBodyHtml(u) : '<div class="grempty">בחרו מסכת ודף או ספר ופרק</div>'}</div></div>`;
  const redraw = () => grDraw(host, id, opt);
  const body = host.querySelector('.grbody');
  if (opt.keepScroll) body.scrollTop = keep;
  // the bar
  // what needs no new answer from the engine: only the legend and the body are drawn again
  const refresh = () => {
    if (!u) return;
    grPopClose();
    const lg = host.querySelector('.grleg'); if (lg) lg.outerHTML = grLegend();
    const top = body.scrollTop; body.innerHTML = grBodyHtml(u); body.scrollTop = top;
    const wb = $('#grWitBtn small', host); if (wb) wb.textContent = `(${u.wits.filter((w, j) => grShown(u, j) && grHasAny(u, j)).length}/${u.wits.filter((w, j) => grHasAny(u, j)).length})`;
  };
  $$('[data-view]', host).forEach(b => b.onclick = () => { S.grView = b.dataset.view; save(); $$('[data-view]', host).forEach(x => x.classList.toggle('on', x === b)); refresh(); body.scrollTop = 0; });
  const mi = $('#grMinor', host); if (mi) mi.onchange = () => { S.grMinor = mi.checked; save(); refresh(); };
  const bs = $('#grBase', host); if (bs && u) bs.onchange = () => { S.grBase[u.corpus] = u.wits[+bs.value].n; save(); grDraw(host, id, Object.assign({}, opt, { keepScroll: true })); };
  const wb = $('#grWitBtn', host); if (wb && u) wb.onclick = () => grWitPicker(wb, u, () => { const p = GR.pop; GR.pop = null; refresh(); GR.pop = p; });
  const sb = $('#grSet', host); if (sb) sb.onclick = () => openSettings(['tools', 'tool-garsinan']);
  const tb = $('#grTab', host); if (tb && u) tb.onclick = () => { const i = grTabIdx(); const p = { gars: 1, gid: u.id }; if (i >= 0) { S.tabIdx = i; save(); go(p); } else openInNewTab(p); };
  if (opt.nav) {
    const goId = nid => grGo(nid);
    $$('[data-corp]', host).forEach(b => b.onclick = async () => {
      S.grCorpus = b.dataset.corp; save();
      const t = await grToc(); const last = S.grLast[b.dataset.corp];
      const first = b.dataset.corp === 'bavli' ? (t.bavli[0] || { u: [] }).u[0] : ((t.rambam[0] || { s: [] }).s[0] || { u: [] }).u[0];
      goId(last || (first && first[0]));
    });
    const bk = $('#grBook', host), su = $('#grSub', host), un = $('#grUnitSel', host);
    if (bk) bk.onchange = async () => { const t = await grToc(); const b = (t[u ? u.corpus : S.grCorpus || 'bavli'] || [])[+bk.value]; const f = b.u ? b.u[0] : b.s[0].u[0]; if (f) goId(f[0]); };
    if (su) su.onchange = async () => { const t = await grToc(); const b = t.rambam[+bk.value]; const f = b.s[+su.value].u[0]; if (f) goId(f[0]); };
    if (un) un.onchange = () => goId(+un.value);
    const pv = $('#grPrev', host), nx = $('#grNext', host);
    if (pv && u && u.prev) pv.onclick = () => goId(u.prev.id);
    if (nx && u && u.next) nx.onclick = () => goId(u.next.id);
  }
  // the body
  if (u) {
    body.onclick = ev => {
      const w = ev.target.closest('.grw,.grins'); if (w) return grReadings(w, u);
      const n = ev.target.closest('[data-w]'); if (n && (n.classList.contains('grwn') || n.tagName === 'TH')) return grWitInfo(n, u);
    };
    if (opt.amud && !opt.keepScroll) {
      const si = u.segs.findIndex(s => s.p.startsWith('ע"' + opt.amud) || (opt.amud === 'ב' && s.p.includes('ע"ב') && !s.p.startsWith('ע"א')));
      const el = si > 0 && host.querySelector(`[data-si="${si}"]`);
      if (el) el.scrollIntoView({ block: 'start' });
    }
  }
}

/* ---------- the tab ---------- */
const grTabIdx = () => (S.tabs || []).findIndex(t => t && t.params && t.params.gars);
function grGo(id){
  if (!id) return;
  const p = { gars: 1, gid: id };
  if (parseHash().gars) go(p); else { const i = grTabIdx(); if (i >= 0) { S.tabIdx = i; save(); } go(p); }
}
// the place of the book open in the reader, when it is a daf of the Bavli or a chapter of the Rambam
function grPlaceOfBook(f, b){
  if (!f || !b) return null;
  const u = b.units && b.units[ST.unit]; if (!u || u.val == null) return null;
  if (f.coll === 'בבלי' && b.kind0 === 'daf') {
    const v = +String(u.val).split('.').pop();
    return { corpus: 'bavli', book: (f.name || f.title).replace(/^בבלי\s+/, '').replace(/\.[a-z]+$/i, ''), daf: Math.floor(v / 2), amud: v % 2 ? 'ב' : 'א' };
  }
  const hm = (f.title || '').match(/הלכות\s+([^,]+?)\s*(?:,|$)/) || (f.name || '').match(/הלכות\s+([^,]+?)\s*(?:,|$)/);
  if (hm && /משנה תורה|רמב"?ם|רמב״ם|רמבם/.test((f.path || '') + (f.title || ''))) return { corpus: 'rambam', sub: 'הלכות ' + hm[1], daf: +String(u.val).split('.').pop() };
  return null;
}
function grBookOk(f, b){ return grReady() && !!grPlaceOfBook(f, b); }
async function grOpen(){
  // from a daf or a chapter open in the reader: straight to its readings
  let id = null;
  if (!parseHash().gars && ST.bookId != null && grReady()) {
    const f = LIB.files[ST.bookId], pl = grPlaceOfBook(f, CACHE.get(f && f.id));
    if (pl) { try { const r = await grCall('garsinan_find', Object.assign({ near: true }, pl)); if (r && r.id) { id = r.id; GR.amud = pl.amud; } } catch(e) {} }
  }
  const i = grTabIdx();
  id = id || (i >= 0 ? +S.tabs[i].params.gid : 0) || S.grLast[S.grCorpus || 'bavli'] || 0;
  const p = { gars: 1 }; if (id) p.gid = id;
  if (i >= 0) { S.tabIdx = i; save(); ST.hl = null; go(p); }
  else if (Object.keys(parseHash()).length) openInNewTab(p); else go(p);
  if (grReady() && S.grAuto !== false) grCheck(false);
}
function grShow(){
  ST.bookId = null; markTree();
  document.body.classList.remove('fpv');
  $('#view').innerHTML = '';
  grSync();
  if (!GR.st) grStatus().then(grRedraw); else grRedraw();
  setTimeout(syncTab, 0);
}
function grSync(){
  const on = !!parseHash().gars;
  document.body.classList.toggle('gars', on);
  let box = $('#grBox');
  if (!on) { if (box) box.remove(); grPopClose(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'grBox'; $('#main').appendChild(box); }
}
// what the tab shows: the data, or why they are not there yet
async function grRedraw(){
  if (!parseHash().gars) return;
  grSync();
  const box = $('#grBox'); if (!box) return;
  const s = GR.st || {};
  if (!s.installed) {
    const busy = s.busy;
    box.innerHTML = `<div class="grmsg"><div>${ICON('versions')}<b>${GR_NAME}</b>`
      + (busy ? `<p>מוריד את נוסחאות הבבלי והרמב"ם…</p><div class="pkbar"><div class="pkfill" style="width:${busy.total ? Math.round(100 * busy.done / busy.total) : 0}%"></div><span>${busy.total ? Math.floor(100 * busy.done / busy.total) + '%' : fmtSize(busy.done)}</span></div>`
        : `<p>נוסחאות התלמוד הבבלי והרמב"ם בכתבי היד, בדפוסים הראשונים ובקטעי הגניזה, מתוך פרויקט "הכי גרסינן" של קרן פרידברג.${s.error ? '<br>ההורדה האחרונה נכשלה: ' + esc(s.error) : ''}</p><button class="setbtn pri" id="grGet">הורדת הנתונים (כ־40MB)</button>`)
      + '</div></div>';
    const g = $('#grGet', box); if (g) g.onclick = () => grCheck(true);
    // the first opening downloads at once: the user opened the tool to use it
    if (!busy && !s.error && !GR.asked) { GR.asked = true; grCheck(false); }
    return;
  }
  let id = +parseHash().gid || 0;
  if (!id) {
    // the last unit seen, or the first of the list
    const c = S.grCorpus || 'bavli';
    id = S.grLast[c] || 0;
    if (!id) { try { const t = await grToc(); const b = (t[c] || [])[0]; const f = b && (b.u ? b.u[0] : b.s[0] && b.s[0].u[0]); id = f ? f[0] : 0; } catch(e) {} }
    if (id) return go({ gars: 1, gid: id }, false);
  }
  const amud = GR.amud; GR.amud = null;
  await grDraw(box, id, { nav: true, amud, keepScroll: GR.cur === id });
  GR.cur = id;
  if (id && GR.unit) { S.grLast[GR.unit.corpus] = id; S.grCorpus = GR.unit.corpus; save(); syncTab(); }
}
{
  const rh = renderHome;
  renderHome = function(msg){
    if (parseHash().gars) return grShow();
    grSync();
    return rh(msg);
  };
  window.addEventListener('hashchange', grSync);
  const rt = route;
  route = async function(){ if (!parseHash().gars) grSync(); return rt.apply(this, arguments); };
  const np = navPlain;
  navPlain = function(){ np(); if (parseHash().gars) $('#crumbs2').innerHTML = `<span class="crhere">${esc(GR_NAME)}${GR.unit ? ' · ' + esc(grUnitName(GR.unit)) : ''}</span>`; };
  const title = () => GR_NAME + (GR.unit ? ' – ' + grUnitName(GR.unit) : '');
  const sy = syncTab;
  syncTab = function(){
    sy();
    const t = S.tabs && S.tabs[S.tabIdx];
    if (t && parseHash().gars && t.title !== title()) { t.title = title(); save(); drawTabs(); }
  };
}

/* ---------- inside the reader: the book's mode "כ״י" ---------- */
{
  const rs = renderSyn;
  renderSyn = async function(f, b, token){
    const pl = grReady() ? grPlaceOfBook(f, b) : null;
    if (!pl) return rs(f, b, token);
    const c = $('#content');
    c.innerHTML = '<div class="loading">טוען…</div>';
    let r = null;
    try { r = await grCall('garsinan_find', pl); } catch(e) {}
    if (token !== ST.loadingToken) return;
    if (!r || !r.id) { if (SYN.size) return rs(f, b, token); c.innerHTML = '<div class="notice">לא נמצאו נוסחאות לדף או לפרק זה.</div>'; return; }
    await grDraw(c, r.id, { amud: pl.amud });
  };
}
// a button beside the book's ⋯ (the mode "כ״י" is otherwise only inside that menu)
{
  const rb = renderBar;
  renderBar = function(f, b, hasMG){
    rb(f, b, hasMG);
    const grp = $('#bMore5') && $('#bMore5').parentNode;
    if (!grp || !grBookOk(f, b)) return;
    const on = ST.mode === 'syn';
    const bt = document.createElement('button'); bt.className = 'bt tg' + (on ? '' : ' off'); bt.id = 'bGr5';
    bt.textContent = on ? 'חזרה לספר' : 'נוסחאות'; bt.title = on ? 'חזרה לטקסט הספר' : 'נוסחאות הדף בכתבי היד ובדפוסים (הכי גרסינן)';
    bt.onclick = () => { ST.mode = on ? ((S.mode && S.mode[corpusOf(f)]) || 'mg') : 'syn'; go(place({ m: ST.mode })); };
    grp.insertBefore(bt, grp.querySelector('.modes5') || $('#bMore5'));
  };
}
grStatus();

/* ---------- the settings (הגדרות ← כלים ← הכי גרסינן) ---------- */
async function grImport(){
  const p = await DESK.pick(false, 'קובץ נתוני נוסחאות', ['sqlite']);
  if (!p) return;
  try { GR.st = await grCall('garsinan_import', { path: p }); GR.toc = null; GR.cache.clear(); toast('הנתונים נטענו'); }
  catch(e) { toast('הקובץ לא נטען: ' + (e.message || e), 6000); }
  grRedraw(); setRedraw();
}
async function grRemove(){
  if (!(await okConfirm('להסיר את נתוני הנוסחאות מהמחשב? אפשר להוריד אותם שוב בכל עת.', { ok: 'הסרה', danger: true }))) return;
  await grCall('garsinan_remove').catch(() => {});
  GR.toc = null; GR.cache.clear(); GR.asked = true;
  await grStatus(); grRedraw(); setRedraw(); toast('הנתונים הוסרו מהמחשב');
}
function grSettings(){
  const info = { kind: 'html', t: 'הנתונים במחשב', d: '', kw: 'גרסה עדכון הורדה',
    html: () => {
      if (!GR.st) { grStatus().then(() => { if (document.body.classList.contains('set-open')) setRedraw(); }); return '<span class="setmuted">בודק…</span>'; }
      const s = GR.st, i = s.installed;
      const busy = s.busy ? `<small>מוריד… ${s.busy.total ? Math.floor(100 * s.busy.done / s.busy.total) + '%' : fmtSize(s.busy.done)}</small>` : '';
      const err = s.error ? `<small>הבדיקה האחרונה נכשלה: ${esc(s.error)}</small>` : '';
      if (!i) return `<div class="mkinfo"><span>${s.busy ? 'מוריד את הנתונים' : 'הנתונים עוד לא הורדו'}</span>${busy}${err}</div>`;
      return `<div class="mkinfo"><span>${i.version != null ? 'גרסה ' + esc(String(i.version)) : 'מותקן'}${i.date ? ' · ' + esc(String(i.date)) : ''}${i.size ? ' · ' + fmtSize(i.size) : ''}</span>${i.notes ? `<small>${esc(String(i.notes))}</small>` : ''}${busy}${err}</div>`;
    } };
  return [
    { name: 'תצוגה', rows: [
      sel('grView', 'התצוגה', 'איך הנוסחאות מוצגות כשהכלי נפתח', [['text', 'נוסח וחילופים'], ['wit', 'כל עד לעצמו'], ['table', 'מילה מול מילה']], { get: () => S.grView || 'text' }),
      { kind: 'toggle', k: 'grMinor', t: 'בלי הבדלי כתיב וקיצורים', d: 'כתיב מלא וחסר, קיצור בגרש (אמ\' / אמר) וראשי תיבות (א"ל / אמר ליה) אינם מסומנים כחילוף', on: () => S.grMinor !== false, set: v => { S.grMinor = v; } },
      act('העדים המוצגים', 'עדים שהוסתרו בכפתור "עדים" שבראש הכלי', 'הצגת כולם', () => { S.grOff = []; save(); toast('כל העדים מוצגים'); grRedraw(); }),
    ] },
    { name: 'הנתונים', rows: [
      info,
      act('בדיקת עדכון', 'הנתונים מתעדכנים בנפרד מהתוכנה', 'בדיקה עכשיו', () => grCheck(true), { pri: true }),
      { kind: 'toggle', k: 'grAuto', t: 'בדיקת עדכון אוטומטית', d: 'בכל פתיחה של הכלי', on: () => S.grAuto !== false, set: v => { S.grAuto = v; } },
      act('טעינה מקובץ', 'קובץ נתונים שקיבלתם (במחשב בלי אינטרנט)', 'בחירת קובץ', grImport),
      act('הסרת הנתונים מהמחשב', 'אפשר להוריד אותם שוב בכל עת', 'הסרה', grRemove),
    ] },
    { name: 'אודות', rows: [{ kind: 'html', t: '', d: '', wideRow: true,
      html: () => '<span class="setmuted">נוסחאות התלמוד הבבלי ומשנה תורה לרמב"ם בכתבי היד, בדפוסים הראשונים ובקטעי הגניזה, מתוך פרויקט "הכי גרסינן" של קרן פרידברג (FJMS), ברשות. כל דף מוצג מול נוסח בסיס לבחירתכם: לחיצה על מילה מראה את נוסחאותיה, ולחיצה על שם עד מראה את פרטיו. אפשר לפתוח את הכלי גם מתוך דף גמרא או פרק רמב"ם פתוחים, בכפתור כ״י שבסרגל הספר.</span>' }] },
  ];
}

TOOLS.add({ id: 'garsinan', icon: 'versions', name: GR_NAME, about: 'נוסחאות הבבלי והרמב"ם בכתבי היד ובדפוסים', open: grOpen, settings: grSettings });
