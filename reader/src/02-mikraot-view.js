/* the lines of a chapter that have a place of their own (a verse, a passage), and the step to the next / previous one
   (the view of the text with the commentaries is 82-mg-view.js) */
function unitLineIdx(b, u){ const out = []; for (let i = u.start; i < u.end; i++) { const e = b.E[i]; if (!e.h && lineKey(b, e)) out.push(i); } return out; }
async function stepVerse(d){
  if ($('#mg2') && MG.b && mgStep(d)) return;   // the view of many texts moves its own chosen passage (82-mg-view.js)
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
