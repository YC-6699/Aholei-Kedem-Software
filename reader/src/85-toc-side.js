/* =====================================================================
   תוכן העניינים של ספר טקסט (the owner's design, Dec 2026): ONE button,
   like the PDF viewer's side-panel button, in the same look and the same
   place (the corner where the PDF bar starts: below by default, above
   with S.pdfBar = 'top'), without the rest of that bar. It slides in a
   side panel with the book's headings; the current part is marked, a
   click goes there. Not in the book's ⋯ any more (83-book-menu.js).
   S.tocSide = the panel open. The two are children of #content, so they
   go with the book (a home page or a tool has none); placed over #main
   by its size (a ResizeObserver, no timer).
   ===================================================================== */
{ const st = document.createElement('style'); st.textContent = `
#tocBtn{position:fixed;z-index:6;display:inline-flex;align-items:center;justify-content:center;width:34px;height:30px;padding:0;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12)}
#tocBtn:hover{border-color:var(--brand);color:var(--brand)}
#tocBtn.on{background:var(--brandSoft);color:var(--brand);border-color:var(--brand)}
#tocBtn svg{width:17px;height:17px}
#tocSide{position:fixed;z-index:6;width:240px;display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--line);border-radius:8px;font-family:var(--ui);font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.12);overflow:hidden}
#tocSide[hidden]{display:none}
#tocSide .tsh{padding:7px 10px;border-bottom:1px solid var(--line);color:var(--ink);font-weight:600}
#tocSide .tsb{flex:1;overflow:auto;padding:6px}
#tocSide .tsb button{display:block;width:100%;text-align:start;border:0;background:none;padding:4px 6px;border-radius:5px;color:var(--ink);cursor:pointer;font:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tocSide .tsb button:hover{background:var(--box)}
#tocSide .tsb button.on{background:var(--brandSoft);color:var(--brand);font-weight:600}
#tocSide .tsb .tse{padding:8px;color:var(--muted);line-height:1.5}
#tocSide.in{animation:tocIn .2s cubic-bezier(.2,.8,.2,1)}
@keyframes tocIn{from{opacity:0;transform:translateX(28px)}}
#content.tocon{padding-inline-start:258px}
#barMore{min-width:0!important;width:max-content}
`; document.head.appendChild(st); }

const TOCS = { ro: null };
function tocItems(b){
  if (!b.tocI) {
    const L = []; let min = 9;
    b.E.forEach((e, i) => { if (e.h && e.h > 1 && e.h <= 4 && (e.text || '').trim()) { L.push(i); min = Math.min(min, e.h); } });
    b.tocI = { L, min };
  }
  return b.tocI;
}
function tocPlace(){
  const m = $('#main'), btn = $('#tocBtn'), p = $('#tocSide'); if (!m || !btn) return;
  const r = m.getBoundingClientRect();
  const right = Math.max(0, innerWidth - r.right) + 12, top = S.pdfBar === 'top';
  btn.style.right = right + 'px';
  if (top) { btn.style.top = (r.top + 10) + 'px'; btn.style.bottom = ''; }
  else { btn.style.bottom = Math.max(0, innerHeight - r.bottom) + 10 + 'px'; btn.style.top = ''; }
  if (p) { p.style.right = right + 'px'; p.style.top = (r.top + (top ? 48 : 10)) + 'px'; p.style.bottom = Math.max(0, innerHeight - r.bottom) + (top ? 10 : 48) + 'px'; }
}
function tocDraw(anim){
  const c = $('#content'), f = LIB.files[ST.bookId], b = f && CACHE.get(f.id);
  if (!c || !b || $('#pdfv')) return;
  $('#tocBtn', c)?.remove(); $('#tocSide', c)?.remove();
  const { L, min } = tocItems(b);
  if (L.length < 2) { c.classList.remove('tocon'); return; } // one heading or none: nothing to list
  const open = !!S.tocSide;
  c.insertAdjacentHTML('beforeend', `<button id="tocBtn" class="${open ? 'on' : ''}" title="תוכן העניינים">${ICON('sidebar')}</button><aside id="tocSide" ${open ? '' : 'hidden'} aria-label="תוכן העניינים"><div class="tsh">תוכן העניינים</div><div class="tsb"></div></aside>`);
  c.classList.toggle('tocon', open);
  $('#tocBtn').onclick = () => { S.tocSide = !S.tocSide; save(); tocDraw(true); };
  if (open) {
    const body = $('#tocSide .tsb');
    body.innerHTML = L.map(i => { const e = b.E[i]; return `<button data-i="${i}" style="padding-inline-start:${6 + (e.h - min) * 14}px" title="${esc(e.text)}">${esc(e.text)}</button>`; }).join('');
    let cur = null;
    $$('button', body).forEach(x => { const i = +x.dataset.i; if (unitIndexOfEntry(b, i) === ST.unit && !cur) cur = x; x.onclick = () => go(place({ u: unitIndexOfEntry(b, i), k: null, l: b.E[i].raw })); });
    if (cur) { cur.classList.add('on'); cur.scrollIntoView({ block: 'center' }); }
    if (anim && !matchMedia('(prefers-reduced-motion: reduce)').matches) $('#tocSide').classList.add('in');
  }
  tocPlace();
  if (!TOCS.ro && window.ResizeObserver) { TOCS.ro = new ResizeObserver(() => tocPlace()); TOCS.ro.observe($('#main')); addEventListener('resize', tocPlace); }
}
{
  const sb = showBook;
  showBook = async function(){ const r = await sb.apply(this, arguments); tocDraw(); return r; };
  // the old ways to the contents (a shortcut, the book's title) open this panel
  const rb = renderBar;
  renderBar = function(f, b, hasMG){ const r = rb.apply(this, arguments); const t = $('#bToc'); if (t) t.onclick = () => { S.tocSide = !S.tocSide; save(); tocDraw(true); }; return r; };
}
