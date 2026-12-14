/* =====================================================================
   תצוגת הספרים, השלמות (settings ← תצוגת הספרים, 39-settings.js):
   - a size of the letters for each book apart (S.bookZoom; S.bookFs = { book path: the difference from the general size })
   - punctuation marks, shown or hidden in the text (S.punct; hidden only when false)
   ===================================================================== */

/* ---------- a size for each book: + and − inside a book change that book only ---------- */
const bookFsOf = () => { const f = S.bookZoom && ST.bookId != null && LIB.files[ST.bookId]; return (f && S.bookFs && S.bookFs[f.path]) || 0; };
function bookFsApply(){
  const d = bookFsOf(), r = document.documentElement.style;
  r.setProperty('--fs', Math.max(12, Math.min(44, S.fs + d)) + 'px');
  r.setProperty('--cfs', Math.max(11, Math.min(34, S.cfs + d * 0.75)) + 'px');
}
{
  const as0 = applySettings;
  applySettings = function(){ as0(); if (S.bookZoom) bookFsApply(); };
  // every book shown (and every other page) gets its own size
  const st0 = syncTab;
  syncTab = function(){ st0(); if (S.bookZoom) bookFsApply(); };
  const step = (d, all) => function(){
    const f = ST.bookId != null && LIB.files[ST.bookId];
    if (!S.bookZoom || !f || (ST.mode === 'pdf' && $('.pdfv'))) return all.call(this);
    S.bookFs = S.bookFs || {};
    const n = Math.max(12 - S.fs, Math.min(44 - S.fs, (S.bookFs[f.path] || 0) + d));
    if (n) S.bookFs[f.path] = n; else delete S.bookFs[f.path];
    save(); bookFsApply();
  };
  $('#bZoomIn').onclick = step(2, $('#bZoomIn').onclick); $('#bZoomOut').onclick = step(-2, $('#bZoomOut').onclick);
}
/** The rows of the setting, inside "גופן הספרים"'s group. */
function bookFsRows(){
  const n = () => Object.keys(S.bookFs || {}).length;
  return [Object.assign(sw('bookZoom', 'גודל כתב נפרד לכל ספר', 'הגדלה והקטנה בתוך ספר (המקשים + ו־−) נשמרות לאותו ספר בלבד, והגודל הכללי לא משתנה'), { kw: 'גודל גופן לפי ספר התאמות', sub: () => [
    act('איפוס הגדלים שנשמרו לספרים', n() ? `נשמר גודל משלו ל־${n()} ספרים` : 'עדיין לא נשמר גודל לאף ספר', 'איפוס', async () => {
      if (!n()) return;
      if (!await okConfirm('להחזיר את כל הספרים לגודל הכתב הכללי?', { ok: 'איפוס' })) return;
      S.bookFs = {}; save(); applySettings(); setRedraw();
    }),
  ] })];
}

/* ---------- punctuation: taken out of the text shown, never out of the book ---------- */
{
  const render0 = render, T = document.createElement('template'), PUNCT = /[.,:;?!]/g;
  const strip = h => {
    if (!/[.,:;?!]/.test(h)) return h;
    T.innerHTML = h;
    const tw = document.createTreeWalker(T.content, NodeFilter.SHOW_TEXT); const nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode);
    for (const n of nodes) {
      // links (a reference keeps its own comma), headings and the marks of notes stay as they are
      const p = n.parentElement; if (p && p.closest('a,h1,h2,h3,h4,h5,h6,sup,.vn,.mnote')) continue;
      const v = n.nodeValue.replace(PUNCT, ''); if (v !== n.nodeValue) n.nodeValue = v;
    }
    return T.innerHTML;
  };
  render = function(html, opt){ const h = render0(html, opt); return S.punct === false ? strip(h) : h; };
}
