/* =====================================================================
   מקראות גדולות – תצוגת פסוק (פסוק מוגדל, המפרשים בשני טורים מתחתיו)
   ===================================================================== */
function hueOf(s){ let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 360; }
function unitLineIdx(b, u){ const out = []; for (let i = u.start; i < u.end; i++) { const e = b.E[i]; if (!e.h && lineKey(b, e)) out.push(i); } return out; }
async function stepVerse(d){
  const b = CACHE.get(ST.bookId); if (!b) return;
  let ui = ST.unit, lines = unitLineIdx(b, b.units[ui]);
  let pos = lines.findIndex(i => lineKey(b, b.E[i]) === ST.sel); if (pos < 0) pos = 0;
  pos += d;
  while (pos < 0 || pos >= lines.length) {
    ui += d < 0 ? -1 : 1; if (ui < 0 || ui >= b.units.length) return;
    lines = unitLineIdx(b, b.units[ui]); pos = d < 0 ? lines.length - 1 : 0;
  }
  if (!lines.length) return;
  go(place({ u: ui, k: lineKey(b, b.E[lines[pos]]), l: null }));
}
async function renderMGV(f, b, token){
  const content = $('#content');
  const u = b.units[ST.unit];
  const lines = unitLineIdx(b, u);
  if (!lines.length) { ST.mode = 'mg'; return renderMG(f, b, token); }
  let idx = lines.find(i => lineKey(b, b.E[i]) === ST.sel);
  if (idx == null) idx = lines[0];
  const e = b.E[idx]; const key = lineKey(b, e); ST.sel = key;
  const sec = key.split('#')[0];
  const kids = selectedKids(f);
  const nref = refsFor(f, b, e).length;
  const isDaf = b.kind0 === 'daf';
  content.innerHTML = `<div class="mgv">
    <div class="mgvmain">
      <div class="mgvhead">${esc(f.title)} · ${esc(u.title || '')}</div>
      <div class="bigverse" id="baseText"><span class="v sel" data-k="${esc(key)}" data-i="${idx}"><span class="bvn">(${heb(e.ord)})</span> ${render(e.html, { hl: ST.hl })}</span></div>
      <div class="vnav">
        <button class="pbtn" id="vPrev">‹ ${isDaf ? 'קטע' : 'פסוק'} קודם</button>
        <button class="pbtn" id="vAll">כל המפרשים לפסוק</button>
        <button class="pbtn" id="vSrc" ${nref ? '' : 'disabled'} title="מקומות בספרייה שמצטטים את הפסוק (דורש אינדקס)">מצוטט ב־${nref}${INDEX.ready ? '' : '?'}</button>
        <button class="pbtn" id="vCopy">העתק</button>
        <button class="pbtn" id="vBm" title="הוסף סימניה">${ICON('bookmark')}</button>
        <button class="pbtn" id="vNext">${isDaf ? 'קטע' : 'פסוק'} הבא ›</button>
      </div>
      <div class="vnav small"><button class="pbtn" id="vMore" title="הצג אילו מפרשים נוספים מפרשים את הפסוק, ולחצו כדי להוסיף">＋ מפרשים נוספים לפסוק</button><button class="pbtn" id="vExp">⤢ הרחב הכל</button><button class="pbtn" id="vMin">— מזער הכל</button><button class="pbtn" id="vChap" title="פתח את כל הפרק עם המפרשים">כל הפרק</button><button class="pbtn" id="vNote">הערה</button>${synInfoFor(f, b, u) ? '<button class="pbtn" id="vSyn">כתבי יד</button>' : ''}</div>
      <div id="vchips"></div>
      <div id="vsyn"></div>
      <div class="vcols" id="vcols">${Array.from({ length: S.vcols }, () => '<div class="vcol"></div>').join('')}</div>
      <div id="vempty" class="empty" style="text-align:center;margin:10px"></div>
    </div>
    <div class="vstrip" id="vstrip">${lines.map(i => { const k = lineKey(b, b.E[i]); return `<a data-k="${esc(k)}" class="${k === key ? 'cur' : ''}">${heb(b.E[i].ord).replace(/[׳״]/g, '')}</a>`; }).join('')}</div>
  </div>`;
  $('#vPrev').onclick = () => stepVerse(-1); $('#vNext').onclick = () => stepVerse(1);
  $('#vAll').onclick = () => openVerseComms();
  $('#vSrc').onclick = () => openSources(f, b, e);
  $('#vCopy').onclick = () => copyVerse($('#baseText .v'));
  $('#vBm').onclick = () => addBookmark();
  $('#vExp').onclick = () => $$('.cbox').forEach(x => { x.classList.remove('min'); x.classList.add('full'); });
  $('#vMin').onclick = () => $$('.cbox').forEach(x => { x.classList.add('min'); x.classList.remove('full'); });
  $('#vChap').onclick = () => { ST.mode = 'mg'; go(place({ m: 'mg' })); };
  $('#vNote').onclick = () => editNote(f.path, key, '');
  const synI = synInfoFor(f, b, u);
  const showSyn = async () => { $('#vsyn').innerHTML = '<div class="cbox"><div class="cboxh"><span class="tag" style="--hue:30">כתבי יד ודפוסים</span><span class="tools"><button onclick="this.closest(\'.cbox\').remove();S.synOpen=false;save()">✕</button></span></div><div class="cboxb loading">טוען…</div></div>'; const h = await synopsisHtmlFor(synI, b, e); const bb = $('#vsyn .cboxb'); if (bb) { bb.className = 'cboxb'; bb.innerHTML = synLegend() + h; } };
  if ($('#vSyn')) $('#vSyn').onclick = () => { S.synOpen = true; save(); showSyn(); };
  if (synI && S.synOpen) showSyn();
  $('#vMore').onclick = async () => {
    const all = childMetas(f); const shown = new Set(kids.map(k => k.id));
    $('#vchips').innerHTML = `<span class="loading">בודק ${all.length} ספרים…</span>`;
    const have = []; await pool(all, 5, async k => { try { const c = await loadBook(k.id); const m = (await mapOntoReady(c, b)).get(u.val) || []; const vn = +key.split('#')[1]; if (m.some(x => x.key === key || x.key === sec || (x.v1 && x.key.split('#')[0] === sec && +x.key.split('#')[1] <= vn && x.v1 >= vn))) have.push(k); } catch(err) {} });
    have.sort((a, c) => chronoKey(a) - chronoKey(c));
    $('#vchips').innerHTML = have.length ? have.map(k => `<span class="chip ${shown.has(k.id) ? 'on' : ''}" data-id="${k.id}" style="--hue:${hueOf(k.label)}">${esc(k.label)}</span>`).join('') + ' <span class="chip all" id="chAll">הכל</span>' : '<span class="empty">אין מפרשים נוספים לפסוק זה</span>';
    $$('#vchips .chip[data-id]').forEach(ch => ch.onclick = () => { const k = LIB.files[+ch.dataset.id]; const corp = corpusOf(f); const nl = norm(k.label); S.sel[corp] = S.sel[corp] || []; if (S.sel[corp].includes(nl)) S.sel[corp] = S.sel[corp].filter(x => x !== nl); else S.sel[corp].push(nl); save(); rerender(); });
    if ($('#chAll')) $('#chAll').onclick = () => { const corp = corpusOf(f); S.sel[corp] = [...new Set((S.sel[corp] || []).concat(have.map(k => norm(k.label))))]; save(); rerender(); };
  };
  $$('#vstrip a').forEach(a => a.onclick = () => go(place({ k: a.dataset.k, l: null })));
  const cur = $('#vstrip a.cur'); if (cur) cur.scrollIntoView({ block: 'center' });
  if (!kids.length) { $('#vempty').innerHTML = 'לא נבחרו מפרשים. לחצו על <b>מפרשים</b> או <b>כל המפרשים</b> בסרגל.'; return; }
  $('#vempty').innerHTML = `<span class="loading">טוען ${kids.length} מפרשים…</span>`;
  const got = new Map(); let done = 0;
  await pool(kids, 5, async k => {
    try { const c = await loadBook(k.id); got.set(k.id, { c, m: (await mapOntoReady(c, b)).get(u.val) || [] }); } catch(err) {}
    setProg(5 + 95 * (++done) / kids.length);
  });
  setProg(0);
  if (token !== ST.loadingToken) return;
  const cols = $$('#vcols .vcol');
  let empty = [];
  for (const k of kids) {
    const r = got.get(k.id); if (!r) continue;
    const vnum = +key.split('#')[1];
    const covers = x => x.key === key || x.key === sec || (x.v1 && x.key.split('#')[0] === sec && +x.key.split('#')[1] <= vnum && x.v1 >= vnum);
    const mine = r.m.filter(covers);
    if (!mine.length && !S.showEmpty) { empty.push(k); continue; }
    const blocks = S.boxChapter ? r.m : mine;
    const hue = hueOf(k.label);
    const box = document.createElement('div'); box.className = 'cbox'; box.dataset.cid = k.id;
    box.innerHTML = `<div class="cboxh"><span class="tag" style="--hue:${hue}">${esc(k.label)}</span>${dateBadge(k)}<span class="tools"><button data-act="more" title="עוד">⋮</button><button data-act="min" title="מזער">—</button><button data-act="full" title="הרחב/צמצם">⤢</button><button data-act="open" title="פתח את הספר במקום זה">↗</button><button data-act="rm" title="הסר מהרשימה">✕</button></span></div>
      <div class="cboxb">${blocks.length ? blocks.map(bl => `<div class="cb ${covers(bl) ? 'sel' : ''}" data-k="${esc(bl.key)}">${bl.label && S.boxChapter ? `<span class="cbh">${esc(bl.label)}</span>` : ''}${bl.idx.map(i => render(r.c.E[i].html)).join('<br>')}</div>`).join('') : '<div class="empty">אין פירוש לפסוק זה</div>'}</div>`;
    // put each box in the currently shortest column (like the printed page)
    let tgt = cols[0]; for (const c of cols) if (c.offsetHeight < tgt.offsetHeight) tgt = c;
    tgt.appendChild(box);
    if (S.boxChapter) { const s = $('.cb.sel', box); if (s) { const bb = $('.cboxb', box); bb.scrollTop = s.offsetTop - bb.offsetTop - 4; } }
    box.querySelector('[data-act=min]').onclick = () => box.classList.toggle('min');
    box.querySelector('[data-act=more]').onclick = ev => { ev.stopPropagation(); boxMenu(ev.currentTarget, k, b); };
    box.querySelector('[data-act=full]').onclick = () => box.classList.toggle('full');
    box.querySelector('[data-act=open]').onclick = () => openChildAt(k.id, b);
    box.querySelector('[data-act=rm]').onclick = () => { const corp = corpusOf(f); S.sel[corp] = (S.sel[corp] || []).filter(x => x !== norm(k.label)); save(); box.remove(); };
    $$('.cb', box).forEach(cb => cb.onclick = ev => { if (ev.target.closest('a.ref,sup')) return; if (cb.dataset.k !== key && cb.dataset.k.includes('#')) go(place({ k: cb.dataset.k })); });
  }
  $('#vempty').innerHTML = empty.length ? `${empty.length} מפרשים נבחרים אינם מפרשים פסוק זה: <span style="font-size:12px">${empty.map(k => esc(k.label)).join(' · ')}</span>` : '';
  if (ST.hl) scrollToHit();
}

