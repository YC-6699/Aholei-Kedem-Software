/* ---------- the small window that says what a button is (the "tooltip") ----------
   The owner's wish, Dec 2026: Windows' own yellow-box tips look old. ONE window of the program's own
   (`#otip`: rounded, the program's font and the theme's colours) shows the `title` of whatever the
   mouse rests on, everywhere — also in the pages shown inside the program (the files search, ירוץ קורא).
   Nothing in the program changes for it: an element keeps its `title` (so `title="…"` is still how a tip
   is written, and readers of the screen still get it); only while the mouse is over it the attribute
   waits in `data-otip`, so that Windows' own tip does not come up beside ours, and it is put back when
   the mouse leaves. No cost while nothing is pointed at: one `mouseover` listener, and one timer only
   while the mouse rests on something that has a tip. */
const OTIP = { el: null, on: null, t: 0, x: 0, y: 0, doc: null };
function otipBox(){
  if (OTIP.el) return OTIP.el;
  const b = document.createElement('div'); b.id = 'otip'; b.setAttribute('role', 'tooltip'); b.dir = 'auto';
  document.body.appendChild(b);
  return OTIP.el = b;
}
function otipHide(){
  clearTimeout(OTIP.t); OTIP.t = 0;
  if (OTIP.el) OTIP.el.classList.remove('on');
  const e = OTIP.on; OTIP.on = null;
  // the title goes back, unless the program wrote a new one meanwhile
  if (e && e.dataset && e.dataset.otip != null) { if (!e.hasAttribute('title')) e.setAttribute('title', e.dataset.otip); delete e.dataset.otip; }
}
function otipShow(){
  OTIP.t = 0;
  const e = OTIP.on; if (!e || !e.isConnected) return otipHide();
  // a title the program wrote while the mouse was already there
  if (e.hasAttribute('title')) { e.dataset.otip = e.getAttribute('title'); e.removeAttribute('title'); }
  const text = (e.dataset.otip || '').trim(); if (!text) return;
  const b = otipBox(); b.textContent = text;
  // the mouse's place in the main window, also when it is over a page inside it
  let x = OTIP.x, y = OTIP.y;
  const fr = OTIP.doc !== document && OTIP.doc.defaultView && OTIP.doc.defaultView.frameElement;
  if (fr) { const r = fr.getBoundingClientRect(); x += r.left; y += r.top; }
  b.style.left = '0px'; b.style.top = '0px'; b.classList.add('on');
  const w = b.offsetWidth, h = b.offsetHeight, W = innerWidth, H = innerHeight;
  b.style.left = Math.max(6, Math.min(W - w - 6, x - w / 2)) + 'px';
  b.style.top = (y + 22 + h > H - 6 ? Math.max(6, y - h - 12) : y + 22) + 'px';
}
function otipWatch(doc){
  doc.addEventListener('mouseover', ev => {
    const t = ev.target, e = t && t.closest ? t.closest('[title], [data-otip]') : null;
    if (e === OTIP.on) return;
    otipHide();
    if (!e || e.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
    if (e.hasAttribute('title')) { e.dataset.otip = e.getAttribute('title'); e.removeAttribute('title'); }
    if (!e.dataset.otip) { delete e.dataset.otip; return; }
    OTIP.on = e; OTIP.doc = doc; OTIP.x = ev.clientX; OTIP.y = ev.clientY;
    OTIP.t = setTimeout(otipShow, 500);
  }, true);
  doc.addEventListener('mousemove', ev => { if (OTIP.t) { OTIP.x = ev.clientX; OTIP.y = ev.clientY; } }, { capture: true, passive: true });
  for (const k of ['mousedown', 'keydown', 'wheel', 'blur']) doc.defaultView.addEventListener(k, () => { if (OTIP.on) otipHide(); }, { capture: true, passive: true });
  doc.addEventListener('mouseleave', () => { if (OTIP.on) otipHide(); });
}
otipWatch(document);
// the pages shown inside the program (same origin only)
document.addEventListener('load', ev => {
  const f = ev.target; if (!f || f.tagName !== 'IFRAME') return;
  try { const d = f.contentDocument; if (!d || !d.body || d.OTIP_ON) return; d.OTIP_ON = 1; otipWatch(d); } catch(_) {} // another origin
}, true);
