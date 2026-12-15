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
   Four views (S.grView): 'text' the base's text with its variants marked (a click shows the readings),
   'app' the base's text and under it the apparatus (the readings grouped, as in a critical edition),
   'wit' every witness under the base, its differences marked, 'table' word against word.
   A search of the witnesses (garsinan_search): in the unit shown (its words marked), or in a whole corpus
   (a list of the units, read slice by slice). The view can be copied (as a table, for Word), printed, or
   saved as an Excel file (garsinan_export). S.grOrder = {corpus: [names]} the witnesses' order.
   The corpora shown are those the data hold (toc.corpora): the Tannaitic ones only when the published data
   carry them (the owner's rule: not before there is permission).
   S.grMinor === false = differences of spelling and abbreviation are marked too; S.grBase = {bavli, rambam}
   the base witness's name; S.grOff = the witnesses not shown; S.grLast = {bavli, rambam} the last unit;
   S.grCorpus = the last corpus; S.grAuto === false = no automatic update check.
   ===================================================================== */
const GR = { st: null, toc: null, cache: new Map(), poll: 0, cur: null, unit: null, tok: 0, pop: null, q: '', hits: null, find: null };
const GR_NAME = 'הכי גרסינן';
ICONS.versions = '<path d="M4 5h7M4 9h7M4 13h5M13 5h7M13 9h4M13 13h7M4 17h16M4 21h10"/>';
if (!S.grBase || typeof S.grBase !== 'object') S.grBase = {};
if (!Array.isArray(S.grOff)) S.grOff = [];
if (!S.grLast || typeof S.grLast !== 'object') S.grLast = {};
if (!S.grOrder || typeof S.grOrder !== 'object') S.grOrder = {};
// the corpora, in this order; a unit of the Bavli is a daf, of the Rambam a chapter of hilchot
const GR_CORPORA = { bavli: 'בבלי', rambam: 'רמב"ם', mishnah: 'משנה', tosefta: 'תוספתא', mekhilta: 'מכילתא', sifra: 'ספרא', sifrei_bam: 'ספרי במדבר', sifrei_dev: 'ספרי דברים' };
const GR_BOOKW = { bavli: 'מסכת', rambam: 'ספר', mishnah: 'מסכת', tosefta: 'מסכת', mekhilta: 'מסכתא', sifra: 'דיבורא', sifrei_bam: 'פרשה', sifrei_dev: 'פרשה' };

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
.grdl{width:300px;display:grid;gap:6px}
.grdlt{height:6px;border-radius:3px;background:var(--line);overflow:hidden;position:relative}
.grdlf{position:absolute;inset:0 0 0 auto;width:0;background:var(--brand);border-radius:3px;transition:width .4s linear}
.grdl.wait .grdlf{width:30%;animation:grdlw 1.2s ease-in-out infinite alternate}
@keyframes grdlw{from{right:0}to{right:70%}}
.grdln{display:flex;justify-content:space-between;font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap}
.mkinfo .grdl{margin-top:6px;width:260px}
.grempty{color:var(--muted);text-align:center;padding:30px}
.grbase{margin-bottom:10px}
.grbase sup{font:600 10px var(--ui);color:var(--brand);margin-inline-start:1px;cursor:pointer}
.grapp{font-size:14.5px;line-height:1.75;border-top:1px solid var(--line);padding-top:8px;columns:2 320px;column-gap:28px}
.grae{break-inside:avoid;margin-bottom:3px}
.grae .n{font:600 11px var(--ui);color:var(--brand);margin-inline-end:4px}
.gral{font-family:var(--font);font-weight:600}
.grav{font-family:var(--font)}
.grav.g{opacity:.55}
.grav i{font-style:normal;color:var(--muted);font-family:var(--ui);font-size:.88em}
.gras{font:12px var(--ui);color:var(--muted)}
.grasep{color:var(--line);margin:0 6px}
.grhit{background:color-mix(in srgb,var(--brand2) 38%,transparent);border-radius:3px}
.mdel{text-decoration:line-through}
.mins{color:var(--brand2)}
.mout{opacity:.6}
.mdbt{text-decoration:underline wavy color-mix(in srgb,var(--muted) 70%,transparent);text-underline-offset:4px}
.grq{display:inline-flex;gap:4px;align-items:center}
.grq input{font:inherit;padding:3px 8px;border:1px solid var(--line);border-radius:7px;background:var(--bg);color:var(--ink);width:150px}
.grq small{color:var(--muted)}
.grfind{border-bottom:1px solid var(--line);background:var(--paper);max-height:38vh;display:flex;flex-direction:column}
.grfind .h{display:flex;gap:10px;align-items:center;padding:6px 14px;font-size:13px;flex-wrap:wrap}
.grfind .h b{color:var(--brand)}
.grfind .l{overflow:auto;padding:0 14px 8px}
.grfind .r{display:grid;grid-template-columns:minmax(120px,max-content) 1fr auto;gap:12px;padding:4px 6px;border-radius:6px;cursor:pointer;align-items:baseline}
.grfind .r:hover{background:var(--brandSoft)}
.grfind .r .t{font-weight:600;color:var(--brand);font-size:13px}
.grfind .r .s{font-family:var(--font);font-size:16px}
.grfind .r .s mark{background:color-mix(in srgb,var(--brand2) 38%,transparent);color:inherit}
.grfind .r small{color:var(--muted);font-size:12px;white-space:nowrap}
.grpop .grwo{display:grid;grid-template-columns:auto 1fr auto auto;gap:2px 6px;align-items:center}
.grpop .grwo small{color:var(--muted);font-size:11px}
.grpop .grwo button{border:0;background:transparent;color:var(--muted);cursor:pointer;padding:0 2px;line-height:0}
.grpop .grwo button:hover{color:var(--brand)}
.grpop .grwo button svg{width:14px;height:14px;transform:rotate(90deg)}
.grpop .grwo button.dn svg{transform:rotate(-90deg)}
.grmenu button{display:flex;width:100%;gap:8px;align-items:center;border:0;background:transparent;color:var(--ink);padding:6px 8px;border-radius:6px;cursor:pointer;font:inherit;text-align:start}
.grmenu button:hover{background:var(--brandSoft)}
.grmenu svg{width:16px;height:16px}
.grsig{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;font-size:13px}
.grsig b{font-family:var(--font);font-size:16px;white-space:nowrap;direction:rtl}
:root{--grD:#b3261e;--grA:#1d7a3a;--grM:#7a6a3a}
body.dark,body.slate,body.navy,body.brown{--grD:#ff8a80;--grA:#7fd49a;--grM:#d8c58f}`;
  document.head.appendChild(st);
}

/* ---------- the data ---------- */
const grCall = (cmd, a) => DESK.call(cmd, a || {});
async function grStatus(){ try { GR.st = await grCall('garsinan_status'); } catch(e) { GR.st = { error: String(e.message || e) }; } return GR.st; }
const grReady = () => !!(GR.st && GR.st.installed);
// the download's line: a bar that fills (right to left) and, under it, the size and the percent,
// each in a place of its own so nothing moves while the numbers change; updated in place (grDlTick)
function grDlParts(b){
  const t = b && b.total, d = (b && b.done) || 0;
  // megabytes in Hebrew letters: "13 MB" beside Hebrew words is turned round by the right-to-left order
  const mb = n => Math.round(n / 1048576) + ' מ״ב';
  if (!t) return { wait: true, w: 0, l: d ? mb(d) : 'מתחבר…', r: '' };
  const pc = Math.min(100, Math.floor(100 * d / t));
  return { wait: false, w: pc, l: Math.round(d / 1048576) + ' מתוך ' + mb(t), r: pc + '%' };
}
function grDlHtml(b){
  const p = grDlParts(b);
  return `<div class="grdl${p.wait ? ' wait' : ''}"><div class="grdlt"><div class="grdlf" style="${p.wait ? '' : 'width:' + p.w + '%'}"></div></div><div class="grdln"><span class="grdll">${esc(p.l)}</span><span class="grdlr">${p.r}</span></div></div>`;
}
// true when every line on the screen was brought up to date
function grDlTick(b){
  const els = document.querySelectorAll('.grdl'); if (!els.length || !b) return false;
  const p = grDlParts(b);
  els.forEach(el => {
    el.classList.toggle('wait', p.wait);
    el.querySelector('.grdlf').style.width = p.wait ? '' : p.w + '%';
    el.querySelector('.grdll').textContent = p.l;
    el.querySelector('.grdlr').textContent = p.r;
  });
  return true;
}
function grWatch(){
  if (GR.poll) return;
  const step = async () => {
    const s = await grStatus();
    GR.poll = s.busy ? setTimeout(step, 500) : 0;
    if (s.busy && grDlTick(s.busy)) return;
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
  const bases = Object.values(S.grBase).filter(Boolean);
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

// the other witnesses in the user's order (S.grOrder), else the data's
function grOrd(u){
  const list = S.grOrder[u.corpus] || [];
  const pos = j => { const k = list.indexOf(u.wits[j].n); return k < 0 ? 1e6 + j : k; };
  return u.wits.map((_, j) => j).filter(j => j !== u.base).sort((a, b) => pos(a) - pos(b));
}
// the editors' marks of a word (the Friedberg project's rules): its look and what it means
function grMarkOf(w){
  if (/^\(.*\)$/.test(w)) return ['mdel', 'נמחק בכתב היד'];
  if (/^\[\[.*\]\]$/.test(w)) return ['mins', 'נכתב בין השורות'];
  if (/^\[\|.*\|\]$/.test(w)) return ['mins', 'נוסף אחרי שהושלמה התיבה או השורה'];
  if (/^\[.*\]$/.test(w)) return ['mins', 'נכתב בשוליים'];
  if (/^\|.*\|$/.test(w)) return ['mins', 'נוסף בשוליים או בין השורות'];
  if (/^\*.*\*$/.test(w)) return ['mout', 'אינו מגוף הטקסט (כותרת, פתיחה וכדומה)'];
  if (/^\+.*\+$/.test(w)) return ['mins', 'נוסח חלופי בכתב היד'];
  if (/\?\?/.test(w)) return ['mdbt', 'קריאה מסופקת'];
  if (/\?/.test(w)) return ['mdbt', 'קרוע או מטושטש בחלקו, הקריאה כמעט ודאית'];
  if (/[()[\]]/.test(w)) return ['', 'יש במילה מחיקה, תוספת או תיקון'];
  return null;
}
// a word of a witness, its class and marks; `hit` = found by the search
function grWord(w, c, hit){
  const m = grMarkOf(w), cls = [c ? 'c' + c : '', m ? m[0] : '', hit ? 'grhit' : ''].filter(Boolean).join(' ');
  return cls || m ? `<span${cls ? ` class="${cls}"` : ''}${m ? ` title="${m[1]}"` : ''}>${esc(w)}</span>` : esc(w);
}
const grHit = (si, i, j) => !!(GR.hits && (j == null ? GR.hits.rows.has(si + ':' + i) : GR.hits.cells.has(si + ':' + i + ':' + j)));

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
    const h = grHit(si, i) ? ' grhit' : '';
    out.push(v || h ? `<span class="grw${v ? ' v' + v : ''}${h}" data-s="${si}" data-i="${i}">${esc(bw)}</span>` : esc(bw));
  }
  return `<div class="grtext">${out.join(' ')}</div>`;
}
// a witness's words in the view 'wit'
function grWitHtml(u, s, j, si){
  const out = []; let gap = false;
  for (let i = 0; i < s.r.length; i++) {
    const w = s.r[i][j], c = grCls(s.c[i][j]);
    if (w == null) { if (!gap && out.length) out.push('<span class="cg">…</span>'); gap = true; continue; }
    gap = false;
    if (c === 3) { const bw = s.r[i][u.base]; if (bw) out.push(`<span class="c3" title="חסר: ${esc(bw)}">${esc(bw)}</span>`); continue; }
    if (w === '') continue;
    out.push(grWord(w, c, grHit(si, i, j)));
  }
  return out.join(' ');
}
function grWitsHtml(u, s, si){
  const rows = [];
  const order = [u.base].concat(grOrd(u).filter(j => grShown(u, j)));
  for (const j of order) {
    if (!grHas(s, j)) continue;
    const base = j === u.base ? ' grb' : '';
    rows.push(`<div class="grwn${base}" data-w="${j}" title="${esc(u.wits[j].n)}">${esc(u.wits[j].n)}</div><div class="grwt${base}">${grWitHtml(u, s, j, si)}</div>`);
  }
  return `<div class="grwits">${rows.join('')}</div>`;
}
function grTableHtml(u, s, si){
  const cols = [u.base].concat(grOrd(u).filter(j => grShown(u, j) && grHas(s, j)));
  const head = cols.map(j => `<th class="${j === u.base ? 'grb' : ''}" data-w="${j}" title="${esc(u.wits[j].n)}">${esc(u.wits[j].n)}</th>`).join('');
  const body = [];
  for (let i = 0; i < s.r.length; i++) {
    if (!cols.some(j => s.r[i][j])) continue;
    body.push('<tr>' + cols.map(j => {
      const w = s.r[i][j], c = grCls(s.c[i][j]);
      if (w == null) return '<td class="n"></td>';
      if (c === 3) return '<td><span class="c3">—</span></td>';
      return `<td>${grWord(w, c, grHit(si, i, j))}</td>`;
    }).join('') + '</tr>');
  }
  return `<div class="grtabw"><table class="grtab"><thead><tr>${head}</tr></thead><tbody>${body.join('')}</tbody></table></div>`;
}
// the view 'app': the base's text, numbered where the witnesses differ, and the apparatus under it
function grAppHtml(u, s, si){
  const b = u.base, ents = [], marks = new Map();
  for (const [from, to, lemma, vars] of s.a || []) {
    const vs = vars.map(([t, kind, minor, wits]) => ({ t, kind, minor, wits: wits.filter(j => grShown(u, j)) }))
      .filter(v => v.wits.length && !(v.minor && grHide()));
    if (!vs.length) continue;
    const n = ents.length + 1;
    // the number goes after the lemma's last word (an addition: after the word before it)
    let at = to - 1; while (at >= 0 && !s.r[at][b]) at--;
    if (at >= 0) { if (!marks.has(at)) marks.set(at, []); marks.get(at).push(n); }
    const ord = grOrd(u);
    const wn = ws => ws.slice().sort((x, y) => ord.indexOf(x) - ord.indexOf(y)).map(j => esc(u.wits[j].n)).join(', ');
    const one = v => `<span class="grav${v.wits.every(j => grFrag(u, j)) ? ' g' : ''}">${v.kind === 1 ? '<i>חסר</i>' : v.kind === 2 ? `<i>נוסף אחריו:</i> ${grWord(v.t, 0)}` : grWord(v.t, 0)} <span class="gras">${wn(v.wits)}</span></span>`;
    // a long lemma (a fragment that lacks a whole passage): its first and last words
    const lw = lemma.split(' '), lem = !lemma ? 'בראש הקטע' : lw.length > 8 ? lw.slice(0, 3).join(' ') + ' … ' + lw.slice(-2).join(' ') : lemma;
    ents.push(`<div class="grae" data-n="${n}"><span class="n">${n}</span><span class="gral" title="${esc(lemma)}">${esc(lem)}</span> ] ${vs.map(one).join('<span class="grasep">|</span>')}</div>`);
  }
  const words = [];
  for (let i = 0; i < s.r.length; i++) {
    const w = s.r[i][b]; if (!w) continue;
    words.push((grHit(si, i) ? `<span class="grhit">${esc(w)}</span>` : esc(w)) + (marks.has(i) ? marks.get(i).map(n => `<sup data-n="${n}">${n}</sup>`).join('') : ''));
  }
  return `<div class="grtext grbase">${words.join(' ')}</div><div class="grapp">${ents.join('') || '<div class="grempty">אין חילופים בעדים המוצגים</div>'}</div>`;
}
function grLegend(){
  const it = (cls, t, d) => `<span><span class="${cls}">${t}</span>${d}</span>`;
  if (S.grView === 'app') return `<div class="grleg"><span>המספרים שבנוסח הבסיס מפנים לחילופים שתחתיו</span><span>אחרי כל חילוף: העדים שגורסים כך</span><span><span class="grav g">חיוור</span> רק בקטעי גניזה</span></div>`;
  if ((S.grView || 'text') === 'text') return `<div class="grleg"><span><span class="grw v2">קו מלא</span> נוסח אחר בכתבי היד או בדפוסים</span><span><span class="grw v1">קו מנוקד</span> ${grHide() ? 'רק בקטעי גניזה' : 'רק בקטעי גניזה, או כתיב וקיצור'}</span><span><span class="grins">+</span> מילים שנוספו בעדים</span><span>לחיצה על מילה: הנוסחאות שלה</span></div>`;
  return `<div class="grleg">${it('c2', 'אדום', ' מילה אחרת')}${it('c4', 'ירוק', ' נוסף')}${it('c3', 'מחוק', ' חסר')}${grHide() ? '' : it('c1', 'קו מנוקד', ' כתיב או קיצור')}${it('c5', 'נטוי', ' פגום')}</div>`;
}
function grBodyHtml(u){
  if (!u.segs.length) return '<div class="grempty">אין טקסט ליחידה זו</div>';
  const v = S.grView || 'text';
  return u.segs.map((s, si) => `<section class="grseg1" data-si="${si}"><div class="grp">${esc(s.p)}</div>${v === 'wit' ? grWitsHtml(u, s, si) : v === 'table' ? grTableHtml(u, s, si) : v === 'app' ? grAppHtml(u, s, si) : grTextHtml(u, s, si)}</section>`).join('');
}

/* ---------- the bar ---------- */
const grUnitName = u => u.corpus === 'rambam' ? `${u.sub}, ${u.label}` : `${u.book} ${u.label}`;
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
    // the corpora the data hold: two as buttons, more in a list
    const have = Object.keys(GR_CORPORA).filter(k => (t.corpora || ['bavli', 'rambam']).includes(k));
    const corp = have.length > 2 ? `<select id="grCorp" aria-label="חיבור">${have.map(k => `<option value="${k}" ${k === corpus ? 'selected' : ''}>${GR_CORPORA[k]}</option>`).join('')}</select>`
      : `<div class="grseg" role="tablist">${have.map(k => `<button data-corp="${k}" class="${corpus === k ? 'on' : ''}">${GR_CORPORA[k]}</button>`).join('')}</div>`;
    navh = `<div class="grgrp">${corp}</div>
      <div class="grgrp"><select id="grBook" aria-label="${GR_BOOKW[corpus] || 'ספר'}">${books.map((b, i) => `<option value="${i}" ${i === bi ? 'selected' : ''}>${esc(b.n)}</option>`).join('')}</select>${subs}
      <select id="grUnitSel" aria-label="${corpus === 'bavli' ? 'דף' : 'יחידה'}">${units.map(([id, l]) => `<option value="${id}" ${u && id === u.id ? 'selected' : ''}>${esc(corpus === 'bavli' ? 'דף ' + l : l)}</option>`).join('')}</select>
      <button class="grbtn" id="grPrev" title="הקודם" ${u && u.prev ? '' : 'disabled'}>${ICON('prev')}</button><button class="grbtn" id="grNext" title="הבא" ${u && u.next ? '' : 'disabled'}>${ICON('next')}</button></div><span class="grsep"></span>`;
  }
  const v = S.grView || 'text';
  const views = [['text', 'נוסח וחילופים'], ['app', 'נוסח ואפרט'], ['wit', 'כל עד לעצמו'], ['table', 'מילה מול מילה']];
  const baseSel = u ? `<label class="grgrp">בסיס: <select id="grBase" aria-label="נוסח הבסיס">${u.wits.map((w, j) => grHasAny(u, j) ? `<option value="${j}" ${j === u.base ? 'selected' : ''}>${esc(w.n)}</option>` : '').join('')}</select></label>` : '';
  return `<div class="grbar">${navh}<div class="grseg" role="tablist">${views.map(([k, t]) => `<button data-view="${k}" class="${v === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${baseSel}<button class="grbtn" id="grWitBtn" title="בחירת העדים המוצגים">עדים${u ? ` <small>(${u.wits.filter((w, j) => grShown(u, j) && grHasAny(u, j)).length}/${u.wits.filter((w, j) => grHasAny(u, j)).length})</small>` : ''}</button>
    <label class="grchk" title="הבדלי כתיב מלא וחסר, קיצורים בגרש וראשי תיבות"><input type="checkbox" id="grMinor" ${grHide() ? 'checked' : ''}>בלי הבדלי כתיב וקיצורים</label>
    ${u ? `<span class="grq"><input id="grQ" type="search" placeholder="חיפוש בעדים" value="${esc(GR.q)}" aria-label="חיפוש בעדים"><button class="grbtn" id="grQAll" title="חיפוש בכל ${esc(GR_CORPORA[u.corpus] || '')}">${ICON('search')} בכל ${esc(GR_CORPORA[u.corpus] || '')}</button><small id="grQn"></small></span>` : ''}
    ${u ? `<button class="grbtn" id="grMore" title="העתקה, הדפסה, ייצוא וסימני ההדרה">עוד</button>` : ''}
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
  const avail = () => grOrd(u).filter(j => grHasAny(u, j));
  const set = (j, on) => { const n = u.wits[j].n; const off = new Set(S.grOff); on ? off.delete(n) : off.add(n); S.grOff = [...off]; };
  const draw = () => {
    const l = avail();
    const p = grPopAt(el, `<div class="grrow"><button class="grbtn" data-all="1">כולם</button><button class="grbtn" data-nog="1">בלי קטעי גניזה</button></div>
      <div class="grwo">${l.map((j, k) => `<input type="checkbox" data-w="${j}" ${grShown(u, j) ? 'checked' : ''} aria-label="${esc(u.wits[j].n)}"><span>${esc(u.wits[j].n)} <small>${GR_KINDS[grKind(u.wits[j])]}</small></span><button data-up="${j}" title="למעלה" ${k ? '' : 'disabled'}>${ICON('prev')}</button><button class="dn" data-dn="${j}" title="למטה" ${k < l.length - 1 ? '' : 'disabled'}>${ICON('prev')}</button>`).join('') || '<div class="grempty">אין עדים נוספים</div>'}</div>`);
    $$('[data-w]', p).forEach(c => c.onchange = () => { set(+c.dataset.w, c.checked); save(); redraw(); });
    $('[data-all]', p).onclick = () => { for (const j of l) set(j, true); save(); $$('[data-w]', p).forEach(c => c.checked = true); redraw(); };
    $('[data-nog]', p).onclick = () => { for (const j of l) set(j, grKind(u.wits[j]) !== 'g'); save(); $$('[data-w]', p).forEach(c => c.checked = grShown(u, +c.dataset.w)); redraw(); };
    // the order: this unit's witnesses, moved; names of other units kept after them
    const move = (j, d) => {
      const names = avail().map(x => u.wits[x].n), k = names.indexOf(u.wits[j].n);
      if (k + d < 0 || k + d >= names.length) return;
      [names[k], names[k + d]] = [names[k + d], names[k]];
      S.grOrder[u.corpus] = names.concat((S.grOrder[u.corpus] || []).filter(n => !names.includes(n)));
      save(); redraw(); draw();
    };
    $$('[data-up]', p).forEach(x => x.onclick = () => move(+x.dataset.up, -1));
    $$('[data-dn]', p).forEach(x => x.onclick = () => move(+x.dataset.dn, 1));
  };
  draw();
}
// the editors' marks, as the Friedberg project writes them in its synopses
const GR_SIGNS = [['(א)', 'נמחק בכתב היד'], ['[א]', 'נכתב בשוליים'], ['[[א]]', 'נכתב בין השורות'], ['|א|', 'נוסף בשוליים או בין השורות'], ['[|א|]', 'נוסף אחרי שהושלמה התיבה או השורה'], ['((א)) {ב}', 'תיקון בתוך הטקסט'], ['?א?', 'קרוע או מטושטש בחלקו, הקריאה כמעט ודאית'], ['??א??', 'קריאה מסופקת'], ['??א/ב??', 'שתי קריאות אפשריות'], ['.. ...', 'קרוע או מטושטש ואינו נקרא (נקודה לכל אות)'], ['*א*', 'אינו מגוף הטקסט: כותרת, פתיחה, פיוט'], ['+א+', 'נוסח חלופי'], ['^', 'שתי מילים שחוברו'], ['~', 'מילה שהופרדה'], ['<א>', 'מילוי שורה'], ['\\', 'סוף פסקה']];
function grSigns(el){
  grPopAt(el, `<h4>סימני ההדרה</h4><div class="grsig">${GR_SIGNS.map(([a, b]) => `<b>${esc(a)}</b><span>${b}</span>`).join('')}</div><p style="margin:8px 0 0;color:var(--muted);font-size:12px">לפי כללי ההדרה של פרויקט "הכי גרסינן". מילה שיש בה סימן כזה מסומנת בכלי, ומעבר עליה מסביר אותו.</p>`);
}

/* ---------- the view as a table or a page: copied, printed ---------- */
const GR_PRINT_CSS = `body{font-family:'SBL BibLit','Noto Serif Hebrew',serif;direction:rtl;color:#111;margin:18px}h1{font:600 18px sans-serif;color:#005873;margin:0 0 10px}.grp{font:600 12px sans-serif;color:#005873;margin:12px 0 4px}.grtext{font-size:17px;line-height:1.9}.grw.v2{border-bottom:2px solid #b3261e}.grw.v1{border-bottom:1px dotted #7a6a3a}.grins{font-size:.62em;vertical-align:super;color:#1d7a3a;font-weight:700}.grwits{display:grid;grid-template-columns:max-content 1fr;gap:3px 14px}.grwn{font:12px sans-serif;color:#666}.grwt{font-size:16px;line-height:1.7}.c2{color:#b3261e;font-weight:600}.c4{color:#1d7a3a;font-weight:600}.c1{text-decoration:underline dotted #7a6a3a}.c5{color:#777;font-style:italic}.c3{color:#999;text-decoration:line-through}.grtab{border-collapse:collapse;font-size:14px}.grtab th{font:600 11px sans-serif;color:#555;border-bottom:1px solid #ccc;padding:3px 5px}.grtab td{padding:2px 6px;border-bottom:1px solid #eee}.grapp{font-size:14px;line-height:1.7;border-top:1px solid #ccc;padding-top:6px}.grae .n{font:600 11px sans-serif;color:#005873;margin-left:4px}.gral{font-weight:600}.gras{font:12px sans-serif;color:#666}.grasep{color:#bbb;margin:0 6px}.grbase sup{font:600 9px sans-serif;color:#005873}.mdel{text-decoration:line-through}.mins{color:#8a6a35}.grhit{background:#f3e2c0}`;
function grViewHtml(u, host){
  const b = host.querySelector('.grbody');
  return `<h1>${esc(GR_NAME)} – ${esc(grUnitName(u))}</h1>${b ? b.innerHTML : ''}`;
}
async function grCopy(u, host){
  const html = `<html dir="rtl"><head><meta charset="utf-8"><style>${GR_PRINT_CSS}</style></head><body>${grViewHtml(u, host)}</body></html>`;
  const tmp = document.createElement('div'); tmp.innerHTML = grViewHtml(u, host);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([tmp.innerText], { type: 'text/plain' }) })]);
    toast('התצוגה הועתקה. אפשר להדביק אותה בוורד');
  } catch(e) { toast('ההעתקה נכשלה: ' + (e.message || e), 5000); }
}
function grPrint(u, host){
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-10px';
  document.body.appendChild(f);
  const d = f.contentDocument;
  d.open(); d.write(`<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><title>${esc(GR_NAME)}</title><style>${GR_PRINT_CSS}</style></head><body>${grViewHtml(u, host)}</body></html>`); d.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 1500); } }, 150);
}
async function grExport(u){
  const name = (GR_NAME + ' - ' + grUnitName(u)).replace(/[<>:"/\\|?*]/g, '') + '.xlsx';
  const path = await DESK.saveAs(name); if (!path) return;
  try {
    await grCall('garsinan_export', { id: u.id, path, bases: Object.values(S.grBase).filter(Boolean), hidden: S.grOff, order: S.grOrder[u.corpus] || [], minor: grHide() });
    toast('נשמר: ' + path, 4000);
  } catch(e) { toast('השמירה נכשלה: ' + (e.message || e), 6000); }
}
function grMore(el, u, host){
  const p = grPopAt(el, `<div class="grmenu"><button data-a="copy">${ICON('clip')} העתקת התצוגה (לוורד)</button><button data-a="print">${ICON('printer')} הדפסה</button><button data-a="xlsx">${ICON('download')} שמירה כקובץ אקסל</button><button data-a="signs">${ICON('help')} סימני ההדרה</button></div>`);
  $$('[data-a]', p).forEach(b => b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'signs') return grSigns(el);
    grPopClose();
    if (a === 'copy') grCopy(u, host); else if (a === 'print') grPrint(u, host); else grExport(u);
  });
}

/* ---------- the search ---------- */
// in the unit shown: its places marked
async function grFindHere(u, host){
  const n = $('#grQn', host);
  if (!GR.q.trim()) { GR.hits = null; if (n) n.textContent = ''; return; }
  let r;
  try { r = await grCall('garsinan_search', { q: GR.q, id: u.id }); } catch(e) { GR.hits = null; if (n) n.textContent = ''; return; }
  const rows = new Set(), cells = new Set();
  for (const [si, i, j] of r.pos) { rows.add(si + ':' + i); cells.add(si + ':' + i + ':' + j); }
  GR.hits = { rows, cells };
  if (n) n.textContent = rows.size ? `${rows.size} מקומות` : 'לא נמצא כאן';
}
// in a whole corpus: the units, slice by slice
async function grFindAll(u, host, redrawPanel){
  const q = GR.q.trim(); if (!q) return;
  const f = GR.find = { q, corpus: u.corpus, hits: [], next: 0, total: 0, run: true, only: false };
  redrawPanel();
  while (f.run && f.next != null && GR.find === f) {
    let r;
    try { r = await grCall('garsinan_search', { q, corpus: f.corpus, from: f.next, bases: Object.values(S.grBase).filter(Boolean) }); }
    catch(e) { f.err = e.message || String(e); break; }
    f.hits.push(...r.hits); f.next = r.next; f.total = r.total;
    if (GR.find === f) redrawPanel();
    await maybeYield();
  }
  f.run = false;
  if (GR.find === f) redrawPanel();
}
function grFindPanel(host){
  const f = GR.find, old = host.querySelector('.grfind');
  if (!f) { if (old) old.remove(); return; }
  const done = f.next == null ? f.total : f.next;
  const list = f.hits.filter(h => !f.only || !h.b);
  const html = `<div class="h"><b>"${esc(f.q)}" ב${esc(GR_CORPORA[f.corpus] || '')}</b><span>${list.length} יחידות${f.run ? ` · נבדקו ${done} מתוך ${f.total}` : ''}</span>
    <label class="grchk" title="רק יחידות שבהן הנוסח נמצא בעדים ולא בנוסח הבסיס"><input type="checkbox" id="grFOnly" ${f.only ? 'checked' : ''}>רק בעדים, לא בנוסח הבסיס</label>
    ${f.run ? '<button class="grbtn" id="grFStop">עצירה</button>' : ''}<button class="grbtn" id="grFClose" title="סגירת התוצאות">${ICON('close')}</button>${f.err ? `<span>${esc(f.err)}</span>` : ''}</div>
    <div class="l">${list.map(h => `<div class="r" data-id="${h.id}"><span class="t">${esc(h.sub ? h.sub + ', ' + h.label : h.book + ' ' + h.label)}</span><span class="s">${esc(h.s).replace('«', '<mark>').replace('»', '</mark>')}</span><small title="${esc(h.wits.join(', '))}">${h.wits.length} עדים</small></div>`).join('')}${!f.run && !list.length ? '<div class="grempty">לא נמצא</div>' : ''}</div>`;
  let el = old;
  const keep = el ? el.querySelector('.l').scrollTop : 0;
  if (!el) { el = document.createElement('div'); el.className = 'grfind'; const bar = host.querySelector('.grbar'); bar.after(el); }
  el.innerHTML = html; el.querySelector('.l').scrollTop = keep;
  const st = $('#grFStop', el); if (st) st.onclick = () => { f.run = false; };
  $('#grFClose', el).onclick = () => { f.run = false; GR.find = null; el.remove(); };
  $('#grFOnly', el).onchange = ev => { f.only = ev.target.checked; grFindPanel(host); };
  $$('.r', el).forEach(r => r.onclick = () => { GR.scrollHit = true; grGo(+r.dataset.id); });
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
  const qi = $('#grQ', host);
  if (qi && u) {
    qi.onkeydown = async ev => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault(); GR.q = qi.value; await grFindHere(u, host); refresh(); grFirstHit(host);
    };
    qi.onsearch = async () => { if (!qi.value) { GR.q = ''; GR.hits = null; refresh(); const n = $('#grQn', host); if (n) n.textContent = ''; } };
    $('#grQAll', host).onclick = () => { GR.q = qi.value; if (!GR.q.trim()) return qi.focus(); grFindAll(u, host, () => grFindPanel(host)); grFindHere(u, host).then(refresh); };
  }
  const mo = $('#grMore', host); if (mo && u) mo.onclick = () => grMore(mo, u, host);
  const bs = $('#grBase', host); if (bs && u) bs.onchange = () => { S.grBase[u.corpus] = u.wits[+bs.value].n; save(); grDraw(host, id, Object.assign({}, opt, { keepScroll: true })); };
  const wb = $('#grWitBtn', host); if (wb && u) wb.onclick = () => grWitPicker(wb, u, () => { const p = GR.pop; GR.pop = null; refresh(); GR.pop = p; });
  const sb = $('#grSet', host); if (sb) sb.onclick = () => openSettings(['tools', 'tool-garsinan']);
  const tb = $('#grTab', host); if (tb && u) tb.onclick = () => { const i = grTabIdx(); const p = { gars: 1, gid: u.id }; if (i >= 0) { S.tabIdx = i; save(); go(p); } else openInNewTab(p); };
  if (opt.nav) {
    const goId = nid => grGo(nid);
    const toCorp = async c => {
      S.grCorpus = c; save();
      const t = await grToc(); const last = S.grLast[c];
      const b0 = (t[c] || [])[0];
      const first = b0 && (b0.u ? b0.u[0] : (b0.s[0] || { u: [] }).u[0]);
      goId(last || (first && first[0]));
    };
    $$('[data-corp]', host).forEach(b => b.onclick = () => toCorp(b.dataset.corp));
    const cs = $('#grCorp', host); if (cs) cs.onchange = () => toCorp(cs.value);
    const bk = $('#grBook', host), su = $('#grSub', host), un = $('#grUnitSel', host);
    if (bk) bk.onchange = async () => { const t = await grToc(); const b = (t[u ? u.corpus : S.grCorpus || 'bavli'] || [])[+bk.value]; const f = b.u ? b.u[0] : b.s[0].u[0]; if (f) goId(f[0]); };
    if (su) su.onchange = async () => { const t = await grToc(); const b = t.rambam[+bk.value]; const f = b.s[+su.value].u[0]; if (f) goId(f[0]); };
    if (un) un.onchange = () => goId(+un.value);
    const pv = $('#grPrev', host), nx = $('#grNext', host);
    if (pv && u && u.prev) pv.onclick = () => goId(u.prev.id);
    if (nx && u && u.next) nx.onclick = () => goId(u.next.id);
  }
  grFindPanel(host);
  if (u && GR.q.trim()) { grFindHere(u, host).then(() => { if (GR.tok !== tok) return; refresh(); if (GR.scrollHit) { GR.scrollHit = false; grFirstHit(host); } }); }
  else GR.hits = null;
  // the body
  if (u) {
    body.onclick = ev => {
      const sup = ev.target.closest('.grbase sup'); if (sup) { const e = body.querySelector(`.grae[data-n="${sup.dataset.n}"]`); if (e) { e.scrollIntoView({ block: 'center' }); e.classList.add('grhit'); setTimeout(() => e.classList.remove('grhit'), 1500); } return; }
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

function grFirstHit(host){ const h = host.querySelector('.grbody .grhit'); if (h) h.scrollIntoView({ block: 'center' }); }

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
    if (busy && box.querySelector('.grdl') && grDlTick(busy)) return;
    box.innerHTML = `<div class="grmsg"><div>${ICON('versions')}<b>${GR_NAME}</b>`
      + (busy ? `<p>מוריד את נוסחאות הבבלי והרמב"ם. זה נעשה פעם אחת בלבד.</p>${grDlHtml(busy)}`
        : `<p>נוסחאות התלמוד הבבלי והרמב"ם בכתבי היד, בדפוסים הראשונים ובקטעי הגניזה, מתוך פרויקט "הכי גרסינן" של קרן פרידברג.${s.error ? '<br>ההורדה האחרונה נכשלה: ' + esc(s.error) : ''}</p><button class="setbtn pri" id="grGet">הורדת הנתונים (כ־40 מ״ב)</button>`)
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
      const busy = s.busy ? grDlHtml(s.busy) : '';
      const err = s.error ? `<small>הבדיקה האחרונה נכשלה: ${esc(s.error)}</small>` : '';
      if (!i) return `<div class="mkinfo"><span>${s.busy ? 'מוריד את הנתונים' : 'הנתונים עוד לא הורדו'}</span>${busy}${err}</div>`;
      return `<div class="mkinfo"><span>${i.version != null ? 'גרסה ' + esc(String(i.version)) : 'מותקן'}${i.date ? ' · ' + esc(String(i.date)) : ''}${i.size ? ' · ' + fmtSize(i.size) : ''}</span>${i.notes ? `<small>${esc(String(i.notes))}</small>` : ''}${busy}${err}</div>`;
    } };
  return [
    { name: 'תצוגה', rows: [
      sel('grView', 'התצוגה', 'איך הנוסחאות מוצגות כשהכלי נפתח', [['text', 'נוסח וחילופים'], ['app', 'נוסח ואפרט'], ['wit', 'כל עד לעצמו'], ['table', 'מילה מול מילה']], { get: () => S.grView || 'text' }),
      { kind: 'toggle', k: 'grMinor', t: 'בלי הבדלי כתיב וקיצורים', d: 'כתיב מלא וחסר, קיצור בגרש (אמ\' / אמר) וראשי תיבות (א"ל / אמר ליה) אינם מסומנים כחילוף', on: () => S.grMinor !== false, set: v => { S.grMinor = v; } },
      act('העדים המוצגים', 'עדים שהוסתרו בכפתור "עדים" שבראש הכלי', 'הצגת כולם', () => { S.grOff = []; save(); toast('כל העדים מוצגים'); grRedraw(); }),
      act('סדר העדים', 'הסדר שנקבע בחיצים שבכפתור "עדים"', 'חזרה לסדר הרגיל', () => { S.grOrder = {}; save(); toast('העדים בסדרם הרגיל'); grRedraw(); }),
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
