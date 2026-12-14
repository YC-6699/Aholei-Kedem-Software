/* =====================================================================
   מידות ושיעורים – a tool of כלים: the measures of Chazal (length, area, volume, weight, time) against one
   another and against today's units, by each opinion (רמב"ם, רא"ח נאה, חזון איש …).
   The tables and the arithmetic are the engine's (crates/okcore/src/measures.rs, after Otzaria's converter:
   `measures` gives the lists, `measure` one conversion); this file is the window – three columns, right to
   left: the amount (ready numbers or your own), the unit, and what it equals – and the tool's settings
   (הגדרות ← כלים ← מידות ושיעורים): S.measOff = {kind: [opinions not shown]}.
   The lesson tool (71-yk.js) opens the same window from its own bar.
   ===================================================================== */
const MEAS = { kinds: null, cat: 'אורך', from: null, to: null, qty: 1, custom: false, asked: 0 };
const MEAS_QTY = [1, 2, 3, 4, 8, 10];
// what is shown: one unit → singular, more → plural
const MEAS_ONE = { 'שניות': 'שנייה', 'חלקים': 'חלק', 'דקות': 'דקה', 'שעות': 'שעה', 'ימים': 'יום' };
const MEAS_MANY = { 'מטר': 'מטרים', 'דונם': 'דונמים', 'ליטר': 'ליטרים', 'מטר מעוקב': 'מטרים מעוקבים', 'טון': 'טונות' };
async function measKinds(){
  if (!MEAS.kinds) { try { MEAS.kinds = await DESK.call('measures', {}); } catch(e) { MEAS.kinds = null; return []; } }
  return MEAS.kinds;
}
const measOff = c => (S.measOff && S.measOff[c]) || [];
function measFmt(x){
  if (x == null || !isFinite(x)) return '—';
  const a = Math.abs(x), digits = a >= 100 ? 2 : a >= 1 ? 3 : 4;
  return Number(x.toFixed(digits)).toLocaleString('he-IL', { maximumFractionDigits: digits });
}
function measDraw(){
  const el = $('#measWin'); if (!el || !MEAS.kinds || !MEAS.kinds.length) return;
  const k = MEAS.kinds.find(x => x.name === MEAS.cat) || MEAS.kinds[0];
  MEAS.cat = k.name;
  const anc = k.units.map(u => u[0]), all = anc.concat(k.modern);
  if (!all.includes(MEAS.from)) MEAS.from = anc[1] || anc[0];
  if (!all.includes(MEAS.to)) MEAS.to = k.modern[1] || k.modern[0];
  const label = (u, n) => { const x = k.units.find(y => y[0] === u); return n === 1 ? ((x && x[1]) || MEAS_ONE[u] || u) : (MEAS_MANY[u] || u); };
  const units = (list, sel, attr) => list.map(u => `<button class="munit ${u === sel ? 'sel' : ''}" data-${attr}="${esc(u)}">${esc(label(u, MEAS.qty))}</button>`).join('');
  // two columns: the units of Chazal, and the units of today (the same lists on both sides, so nothing moves)
  const two = (sel, attr) => `<div class="mcols"><div class="mlist">${units(anc, sel, attr)}</div><div class="mlist modern">${units(k.modern, sel, attr)}</div></div>`;
  $('.mbody', el).innerHTML = `<div class="mcats">${MEAS.kinds.map(c => `<button class="${c.name === k.name ? 'sel' : ''}" data-cat="${esc(c.name)}">${esc(c.name)}</button>`).join('')}</div>
    <div class="mboard">
      <section class="mcol mqty"><h4>כמות</h4><div class="mqs">${MEAS_QTY.map(n => `<button class="mq ${!MEAS.custom && n === MEAS.qty ? 'sel' : ''}" data-q="${n}">${n}</button>`).join('')}<input class="mq mqin ${MEAS.custom ? 'sel' : ''}" type="text" inputmode="decimal" placeholder="…" title="כמות אחרת" aria-label="כמות אחרת" value="${MEAS.custom ? MEAS.qty : ''}"></div></section>
      <section class="mcol mfrom"><h4>&nbsp;</h4>${two(MEAS.from, 'from')}</section>
      <section class="mcol mto"><h4>שווה ל:</h4>${two(MEAS.to, 'to')}<div class="mres"></div></section>
    </div>`;
  $$('[data-cat]', el).forEach(b => b.onclick = () => { MEAS.cat = b.dataset.cat; MEAS.from = MEAS.to = null; measDraw(); });
  $$('[data-q]', el).forEach(b => b.onclick = () => { MEAS.qty = +b.dataset.q; MEAS.custom = false; measDraw(); });
  $$('[data-from]', el).forEach(b => b.onclick = () => { MEAS.from = b.dataset.from; measDraw(); });
  $$('[data-to]', el).forEach(b => b.onclick = () => { MEAS.to = b.dataset.to; measDraw(); });
  const inp = $('.mqin', el);
  inp.oninput = () => {
    const v = parseFloat(inp.value.replace(',', '.'));
    if (isFinite(v)) {
      const was = MEAS.qty === 1; MEAS.qty = v; MEAS.custom = true;
      $$('.mq', el).forEach(b => b.classList.toggle('sel', b === inp));
      if (was !== (MEAS.qty === 1)) $$('.munit', el).forEach(b => { b.textContent = label(b.dataset.from || b.dataset.to, MEAS.qty); }); // singular ↔ plural, while typing
    }
    calc();
  };
  inp.onfocus = () => inp.select();
  async function calc(){
    const res = $('.mres', el), v = MEAS.qty, n = ++MEAS.asked, f = MEAS.from, t = MEAS.to, off = measOff(k.name);
    const head = `<div class="mhead"><b>${measFmt(v)}</b> ${esc(label(f, v))} =</div>`;
    if (k.modern.includes(f) !== k.modern.includes(t) && !k.opinions.some(o => !off.includes(o))) { res.innerHTML = `<div class="mtotal">${head}<div class="mhint">לא נבחרו שיטות להצגה. <button class="mlink">בחירת השיטות</button></div></div>`; $('.mlink', res).onclick = () => { measClose(); openSettings(['tools', 'tool-measures']); }; return; }
    let r; try { r = await DESK.call('measure', { kind: k.name, value: v, from: f, to: t, off }); } catch(e) { r = null; }
    if (n !== MEAS.asked) return; // a newer choice was made meanwhile
    if (!r) res.innerHTML = `<div class="mtotal">${head}<div class="mhint">—</div></div>`;
    else if (r.rows) res.innerHTML = `<div class="mtotal">${head}${r.rows.map(([op, x]) => `<div class="mop"><span>${esc(op)}</span><span><b>${measFmt(x)}</b> ${esc(label(t, v))}</span></div>`).join('')}</div>`;
    else res.innerHTML = `<div class="mtotal">${head}<div class="mbig"><b>${measFmt(r.same)}</b> ${esc(label(t, v))}</div></div>`;
  }
  calc();
}
function measEsc(e){ if (e.key === 'Escape' && $('#measWin')) { e.preventDefault(); e.stopPropagation(); measClose(); } }
function measClose(){ const el = $('#measWin'); if (el) el.remove(); window.removeEventListener('keydown', measEsc, true); }
async function measOpen(){
  if (!DESK) return;
  if ($('#measWin')) { measClose(); return; }
  const el = document.createElement('div'); el.id = 'measWin';
  el.innerHTML = `<div class="mdlg" role="dialog" aria-label="מידות ושיעורים"><header><h3>מידות ושיעורים</h3><button class="mset" title="בחירת השיטות שיוצגו" aria-label="הגדרות">${ICON('settings')}</button><button class="mx" title="סגירה (Esc)" aria-label="סגירה">${ICON('close')}</button></header><div class="mbody"><span class="mhint">טוען…</span></div></div>`;
  document.body.appendChild(el);
  // opened from the lesson tool the keyboard is still in its frame: bring it here, so Esc closes the window
  const dlg = $('.mdlg', el); dlg.tabIndex = -1; dlg.style.outline = 'none'; dlg.focus();
  el.addEventListener('mousedown', e => { if (e.target === el) measClose(); });
  $('.mx', el).onclick = measClose;
  // the settings of a tool live in the settings: the gear only opens its place there
  $('.mset', el).onclick = () => { measClose(); openSettings(['tools', 'tool-measures']); };
  window.addEventListener('keydown', measEsc, true);
  await measKinds();
  if (MEAS.kinds && MEAS.kinds.length) measDraw(); else if ($('.mbody', el)) $('.mbody', el).innerHTML = '<span class="mhint">המידות אינן זמינות כרגע</span>';
}
function measSettings(){
  return [{ name: 'השיטות שיוצגו', rows: [{ kind: 'html', t: '', d: '', wideRow: true, kw: 'שיטות רמב"ם חזון איש נאה אגרות משה צל"ח חתם סופר',
    html: () => {
      if (!MEAS.kinds) { measKinds().then(l => { if (l.length && document.body.classList.contains('set-open')) setRedraw(); }); return '<span class="setmuted">טוען…</span>'; }
      return `<div class="measops">${MEAS.kinds.map(k => `<div><b>${esc(k.name)}</b>${k.opinions.map(o =>
        `<label><input type="checkbox" data-c="${esc(k.name)}" data-o="${esc(o)}" ${measOff(k.name).includes(o) ? '' : 'checked'}> ${esc(o)}</label>`).join('')}</div>`).join('')}</div>`;
    },
    wire: el => $$('input', el).forEach(i => i.onchange = () => {
      const all = S.measOff = Object.assign({}, S.measOff || {}), list = new Set(all[i.dataset.c] || []);
      i.checked ? list.delete(i.dataset.o) : list.add(i.dataset.o);
      all[i.dataset.c] = [...list]; save();
      if ($('#measWin')) measDraw();
    }) }] }];
}
if (DESK) {
  ICONS.ruler = '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7.5 12.5 2 2M10.5 9.5l2 2M13.5 6.5l2 2"/>';
  const st = document.createElement('style');
  st.textContent = `#measWin{position:fixed;inset:0;z-index:900;background:rgba(0,0,0,.28);display:flex;align-items:flex-start;justify-content:center;font-family:var(--ui)}
#measWin .mdlg{background:var(--bg);color:var(--ink);width:min(1100px,96vw);max-height:92vh;display:flex;flex-direction:column;border-radius:0 0 16px 16px;box-shadow:0 12px 40px rgba(0,0,0,.28)}
#measWin header{display:flex;align-items:center;gap:8px;padding:12px 20px;border-bottom:1px solid var(--line)}
#measWin header h3{flex:1;margin:0;font-size:22px;font-weight:700;color:var(--brand)}
#measWin header button{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border:0;border-radius:8px;background:none;color:inherit;cursor:pointer}
#measWin header button:hover{background:var(--hov)}
#measWin .mbody{padding:16px 20px 22px;overflow:auto}
#measWin .mcats{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
#measWin .mcats button{font:600 16px var(--ui);padding:8px 18px;border-radius:20px;border:1px solid var(--line);background:var(--paper);color:var(--ink);cursor:pointer}
#measWin .mcats button.sel{background:var(--pri,var(--brand));color:var(--priInk,#fff);border-color:var(--pri,var(--brand))}
#measWin .mboard{display:grid;grid-template-columns:110px auto minmax(0,1fr);align-items:start}
#measWin .mcol{padding:0 16px}
#measWin .mcol h4{margin:0 0 10px;font:700 20px var(--ui);color:var(--brand);min-height:1.3em}
#measWin .mcol.mfrom{padding-inline-end:34px;border-inline-end:2px solid var(--line)}
#measWin .mcol.mto{padding-inline-start:34px}
#measWin .mqs{display:flex;flex-direction:column;gap:9px;align-items:center}
#measWin .mq{width:76px;height:50px;border-radius:50%;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 22px var(--ui);cursor:pointer;text-align:center;padding:0}
#measWin .mq:hover{border-color:var(--muted)}
#measWin .mq.sel{background:var(--pri,var(--brand));border-color:var(--pri,var(--brand));color:var(--priInk,#fff)}
#measWin input.mqin{width:86px;font-size:20px;border-style:dashed;border-color:var(--muted)}
#measWin input.mqin.sel{border-style:solid}
#measWin .mcols{display:grid;grid-template-columns:auto auto;justify-content:start}
#measWin .mlist{display:flex;flex-direction:column;align-items:stretch;gap:8px}
#measWin .mlist.modern{margin-inline-start:14px;padding-inline-start:14px;border-inline-start:1px dashed var(--line)}
#measWin .munit{font:600 18px var(--ui);padding:6px 16px;text-align:center;white-space:nowrap;border-radius:22px;border:2px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
#measWin .munit:hover{border-color:var(--muted)}
#measWin .munit.sel{background:var(--brandSoft);border-color:var(--brand);color:var(--brand)}
#measWin .mlist.modern .munit{font-size:16px}
#measWin .mres{margin-top:18px}
#measWin .mtotal{border:2px solid var(--brand);border-radius:12px;padding:12px 16px}
#measWin .mhead{font:20px var(--ui);color:var(--muted);margin-bottom:6px}
#measWin .mhead b{color:var(--ink)}
#measWin .mbig{font:26px var(--ui)}#measWin .mbig b{font-size:34px;color:var(--brand)}
#measWin .mop{display:flex;justify-content:space-between;gap:12px;font:19px var(--ui);padding:5px 0;border-bottom:1px solid var(--line)}
#measWin .mop:last-child{border-bottom:0}
#measWin .mop b{font-size:24px;color:var(--brand)}
#measWin .mhint{color:var(--muted)}
#measWin .mlink{border:0;background:none;color:var(--brand);font:inherit;text-decoration:underline;cursor:pointer;padding:0}
.measops{display:grid;gap:10px;width:100%}.measops div{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline}.measops b{min-width:4em}.measops label{display:inline-flex;gap:6px;align-items:center;cursor:pointer}`;
  document.head.appendChild(st);
  TOOLS.add({ id: 'measures', icon: 'ruler', name: 'מידות ושיעורים', about: 'מידות חז"ל מול מידות של היום, לפי השיטות', open: measOpen, settings: measSettings });
}
