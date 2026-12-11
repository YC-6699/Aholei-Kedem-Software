/* =====================================================================
   סינופסיס לכל שני טקסטים (בתצוגת ההשוואה)
   ===================================================================== */
async function renderCmpSyn(f, b, token){
  const u = b.units[ST.unit]; const kids = childMetas(f).filter(k => k.role === 'version' || k.role === 'trans' || S.cmpSynAll);
  const wit = [f].concat(kids.slice(0, 12));
  const maps = await Promise.all(wit.map(async (w, i) => { if (i === 0) { const m = new Map(); for (let j = u.start; j < u.end; j++) { const e = b.E[j]; const k = lineKey(b, e); if (k) m.set(k, plainOfHtml(e.html)); } return m; } const c = await loadBook(w.id); const m = new Map(); for (const bl of (await mapOntoReady(c, b)).get(u.val) || []) m.set(bl.key, (m.get(bl.key) ? m.get(bl.key) + ' ' : '') + bl.idx.map(i2 => plainOfHtml(c.E[i2].html)).join(' ')); return m; }));
  if (token !== ST.loadingToken) return;
  const keys = [...maps[0].keys()];
  const als = await alignRowsMany(keys.map(k => maps.map(m => m.get(k) || '')));
  if (token !== ST.loadingToken) return;
  const out = keys.map((k, ki) => { const al = als[ki]; return al ? synTableHtml(wit.map(w => w === f ? (f.title) : w.label), al.cols, al.extra, k.includes('#') ? heb(+k.split('#')[1]) : '') : ''; }).join('');
  $('#cmpBody').innerHTML = synLegend() + (out || '<div class="empty">אין טקסטים מקבילים להצגה</div>');
}
document.addEventListener('click', ev => { if (ev.target && ev.target.id === 'cmpSyn' && ST.bookId != null) { const f = LIB.files[ST.bookId]; const b = CACHE.get(f.id); $('#cmpBody').innerHTML = '<div class="loading">מיישר…</div>'; renderCmpSyn(f, b, ST.loadingToken); } });

