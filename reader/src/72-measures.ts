/* =====================================================================
   מידות ושיעורים – a tool of כלים: the measures of Chazal (length, area, volume, weight, time) against one
   another and against today's units, by each opinion (רמב"ם, רא"ח נאה, חזון איש …).
   The tables and the arithmetic are the engine's (crates/okcore/src/measures.rs, after Otzaria's converter:
   `measures` gives the lists, `measure` one conversion); this file draws the converter – three columns, right to
   left: the amount (ready numbers or your own), the unit, and what it equals – into the part "מידות ושיעורים"
   of the tool חשבון ושיעורים (73-calc.js, a tab: `.measbox`), and keeps its settings (הגדרות ← כלים ← חשבון ושיעורים):
   S.measOff = {kind: [opinions not shown]}. The lesson tool (71-yk.js) opens that tab from its own bar.
   ===================================================================== */
/** the converter as it stands: the engine's tables (once asked for), the kind of measure, the two units, the amount
    (`custom` = typed by the user), and the number of the last question sent to the engine */
const MEAS: { kinds: Engine.MeasureKind[] | null; cat: string; from: string | null; to: string | null; qty: number; custom: boolean; asked: number } = { kinds: null, cat: 'אורך', from: null, to: null, qty: 1, custom: false, asked: 0 };
const MEAS_QTY = [1, 2, 3, 4, 8, 10];
// what is shown: one unit → singular, more → plural
const MEAS_ONE: Record<string, string> = { 'שניות': 'שנייה', 'חלקים': 'חלק', 'דקות': 'דקה', 'שעות': 'שעה', 'ימים': 'יום' };
const MEAS_MANY: Record<string, string> = { 'מטר': 'מטרים', 'דונם': 'דונמים', 'ליטר': 'ליטרים', 'מטר מעוקב': 'מטרים מעוקבים', 'טון': 'טונות' };
async function measKinds(): Promise<Engine.MeasureKind[]> {
  if (MEAS.kinds) return MEAS.kinds;
  try { return MEAS.kinds = await DESK.call('measures', {}); } catch(e) { MEAS.kinds = null; return []; }
}
const measOff = (c: string): string[] => (S.measOff && S.measOff[c]) || [];
function measFmt(x: number | null | undefined): string {
  if (x == null || !isFinite(x)) return '—';
  const a = Math.abs(x), digits = a >= 100 ? 2 : a >= 1 ? 3 : 4;
  return Number(x.toFixed(digits)).toLocaleString('he-IL', { maximumFractionDigits: digits });
}
function measDraw(){
  const el = $('.measbox'), kinds = MEAS.kinds; if (!el || !kinds) return;
  const k = kinds.find(x => x.name === MEAS.cat) || kinds[0]; if (!k) return;
  MEAS.cat = k.name;
  const anc = k.units.map(u => u[0]), all = anc.concat(k.modern);
  /** the unit chosen, or the kind's usual one when none of this kind is */
  const unit = (now: string | null, usual: string | undefined) => now !== null && all.includes(now) ? now : usual || null;
  const from = MEAS.from = unit(MEAS.from, anc[1] || anc[0]), to = MEAS.to = unit(MEAS.to, k.modern[1] || k.modern[0]);
  if (from === null || to === null) return; // a kind with no units
  const label = (u: string, n: number) => { const x = k.units.find(y => y[0] === u); return n === 1 ? ((x && x[1]) || MEAS_ONE[u] || u) : (MEAS_MANY[u] || u); };
  const units = (list: string[], sel: string, attr: string) => list.map(u => `<button class="munit ${u === sel ? 'sel' : ''}" data-${attr}="${esc(u)}">${esc(label(u, MEAS.qty))}</button>`).join('');
  // two columns: the units of Chazal, and the units of today (the same lists on both sides, so nothing moves)
  const two = (sel: string, attr: string) => `<div class="mcols"><div class="mlist">${units(anc, sel, attr)}</div><div class="mlist modern">${units(k.modern, sel, attr)}</div></div>`;
  need($('.mbody', el), '.mbody').innerHTML = `<div class="mcats">${kinds.map(c => `<button class="${c.name === k.name ? 'sel' : ''}" data-cat="${esc(c.name)}">${esc(c.name)}</button>`).join('')}</div>
    <div class="mboard">
      <section class="mcol mqty"><h4>כמות</h4><div class="mqs">${MEAS_QTY.map(n => `<button class="mq ${!MEAS.custom && n === MEAS.qty ? 'sel' : ''}" data-q="${n}">${n}</button>`).join('')}<input class="mq mqin ${MEAS.custom ? 'sel' : ''}" type="text" inputmode="decimal" placeholder="…" title="כמות אחרת" aria-label="כמות אחרת" value="${MEAS.custom ? MEAS.qty : ''}"></div></section>
      <section class="mcol mfrom"><h4>&nbsp;</h4>${two(from, 'from')}</section>
      <section class="mcol mto"><h4>שווה ל:</h4>${two(to, 'to')}<div class="mres"></div></section>
    </div>`;
  $$('[data-cat]', el).forEach(b => b.onclick = () => { MEAS.cat = b.dataset.cat || ''; MEAS.from = MEAS.to = null; measDraw(); });
  $$('[data-q]', el).forEach(b => b.onclick = () => { MEAS.qty = Number(b.dataset.q); MEAS.custom = false; measDraw(); });
  $$('[data-from]', el).forEach(b => b.onclick = () => { MEAS.from = b.dataset.from ?? null; measDraw(); });
  $$('[data-to]', el).forEach(b => b.onclick = () => { MEAS.to = b.dataset.to ?? null; measDraw(); });
  const inp = need($<HTMLInputElement>('.mqin', el), '.mqin'), res = need($('.mres', el), '.mres');
  inp.oninput = () => {
    const v = parseFloat(inp.value.replace(',', '.'));
    if (isFinite(v)) {
      const was = MEAS.qty === 1; MEAS.qty = v; MEAS.custom = true;
      $$('.mq', el).forEach(b => b.classList.toggle('sel', b === inp));
      if (was !== (MEAS.qty === 1)) $$('.munit', el).forEach(b => { b.textContent = label(b.dataset.from || b.dataset.to || '', MEAS.qty); }); // singular ↔ plural, while typing
    }
    calc();
  };
  inp.onfocus = () => inp.select();
  const calc = async () => {
    const v = MEAS.qty, n = ++MEAS.asked, f = from, t = to, off = measOff(k.name);
    const head = `<div class="mhead"><b>${measFmt(v)}</b> ${esc(label(f, v))} =</div>`;
    if (k.modern.includes(f) !== k.modern.includes(t) && !k.opinions.some(o => !off.includes(o))) { res.innerHTML = `<div class="mtotal">${head}<div class="mhint">לא נבחרו שיטות להצגה. <button class="mlink">בחירת השיטות</button></div></div>`; need($('.mlink', res), '.mlink').onclick = () => openSettings(['tools', 'tool-calc']); return; }
    let r: Engine.Measured | null; try { r = await DESK.call('measure', { kind: k.name, value: v, from: f, to: t, off }); } catch(e) { r = null; }
    if (n !== MEAS.asked) return; // a newer choice was made meanwhile
    if (!r) res.innerHTML = `<div class="mtotal">${head}<div class="mhint">—</div></div>`;
    else if (r.rows) res.innerHTML = `<div class="mtotal">${head}${r.rows.map(([op, x]) => `<div class="mop"><span>${esc(op)}</span><span><b>${measFmt(x)}</b> ${esc(label(t, v))}</span></div>`).join('')}</div>`;
    else res.innerHTML = `<div class="mtotal">${head}<div class="mbig"><b>${measFmt(r.same)}</b> ${esc(label(t, v))}</div></div>`;
  };
  calc();
}
function measSettings(){
  return [{ name: 'השיטות שיוצגו', rows: [{ kind: 'html', t: '', d: '', wideRow: true, kw: 'שיטות רמב"ם חזון איש נאה אגרות משה צל"ח חתם סופר',
    html: () => {
      if (!MEAS.kinds) { measKinds().then(l => { if (l.length && document.body.classList.contains('set-open')) setRedraw(); }); return '<span class="setmuted">טוען…</span>'; }
      return `<div class="measops">${MEAS.kinds.map(k => `<div><b>${esc(k.name)}</b>${k.opinions.map(o =>
        `<label><input type="checkbox" data-c="${esc(k.name)}" data-o="${esc(o)}" ${measOff(k.name).includes(o) ? '' : 'checked'}> ${esc(o)}</label>`).join('')}</div>`).join('')}</div>`;
    },
    wire: (el: HTMLElement) => $$<HTMLInputElement>('input', el).forEach(i => i.onchange = () => {
      const all = S.measOff = Object.assign({}, S.measOff || {}), c = i.dataset.c || '', o = i.dataset.o || '', list = new Set(all[c] || []);
      i.checked ? list.delete(o) : list.add(o);
      all[c] = [...list]; save();
      if ($('.measbox')) measDraw();
    }) }] }];
}
ICONS.ruler = '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7.5 12.5 2 2M10.5 9.5l2 2M13.5 6.5l2 2"/>';
const measStyle = document.createElement('style');
measStyle.textContent = `.measbox{font-family:var(--ui);color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:18px 20px 22px;box-shadow:inset 0 3px 0 var(--brand)}
.measbox .mcats{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
.measbox .mcats button{font:600 16px var(--ui);padding:8px 18px;border-radius:20px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
.measbox .mcats button.sel{background:var(--pri,var(--brand));color:var(--priInk,#fff);border-color:var(--pri,var(--brand))}
.measbox .mboard{display:grid;grid-template-columns:110px auto minmax(0,1fr);align-items:start}
.measbox .mcol{padding:0 16px}
.measbox .mcol h4{margin:0 0 10px;font:700 20px var(--ui);color:var(--brand);min-height:1.3em}
.measbox .mcol.mfrom{padding-inline-end:34px;border-inline-end:2px solid var(--line)}
.measbox .mcol.mto{padding-inline-start:34px}
.measbox .mqs{display:flex;flex-direction:column;gap:9px;align-items:center}
.measbox .mq{width:76px;height:50px;border-radius:50%;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:700 22px var(--ui);cursor:pointer;text-align:center;padding:0}
.measbox .mq:hover{border-color:var(--muted)}
.measbox .mq.sel{background:var(--pri,var(--brand));border-color:var(--pri,var(--brand));color:var(--priInk,#fff)}
.measbox input.mqin{width:86px;font-size:20px;border-style:dashed;border-color:var(--muted)}
.measbox input.mqin.sel{border-style:solid}
.measbox .mcols{display:grid;grid-template-columns:auto auto;justify-content:start}
.measbox .mlist{display:flex;flex-direction:column;align-items:stretch;gap:8px}
.measbox .mlist.modern{margin-inline-start:14px;padding-inline-start:14px;border-inline-start:1px dashed var(--line)}
.measbox .munit{font:600 18px var(--ui);padding:6px 16px;text-align:center;white-space:nowrap;border-radius:22px;border:2px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
.measbox .munit:hover{border-color:var(--muted)}
.measbox .munit.sel{background:var(--brandSoft);border-color:var(--brand);color:var(--brand)}
.measbox .mlist.modern .munit{font-size:16px}
.measbox .mres{margin-top:18px}
.measbox .mtotal{border:2px solid var(--brand);border-radius:12px;padding:12px 16px}
.measbox .mhead{font:20px var(--ui);color:var(--muted);margin-bottom:6px}
.measbox .mhead b{color:var(--ink)}
.measbox .mbig{font:26px var(--ui)}.measbox .mbig b{font-size:34px;color:var(--brand)}
.measbox .mop{display:flex;justify-content:space-between;gap:12px;font:19px var(--ui);padding:5px 0;border-bottom:1px solid var(--line)}
.measbox .mop:last-child{border-bottom:0}
.measbox .mop b{font-size:24px;color:var(--brand)}
.measbox .mhint{color:var(--muted)}
.measbox .mlink{border:0;background:none;color:var(--brand);font:inherit;text-decoration:underline;cursor:pointer;padding:0}
.measops{display:grid;gap:10px;width:100%}.measops div{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline}.measops b{min-width:4em}.measops label{display:inline-flex;gap:6px;align-items:center;cursor:pointer}`;
document.head.appendChild(measStyle);
