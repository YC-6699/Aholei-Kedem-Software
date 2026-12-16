/* =====================================================================
   newcode6: (1) תצוגת מסמך PDF בתוך הקורא; (2) עדיפות ללחיצות המשתמש
   על פני עבודת רקע (קריאת ספרים לאינדקס), כדי שכל כפתור יגיב מיד
   ===================================================================== */
// marks → zero-width spaces (same length), so a match found in the bare letters marks the original text
function marksToZw(s){ return s.replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '\u200B').replace(/\u05BE/g, ' '); }
// ---- user first: background jobs pause while the user clicks, types or scrolls
const BG = { last: 0 };
for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => { BG.last = performance.now(); }, { capture: true, passive: true });
{ const st = document.createElement('style'); st.textContent = "/* ---------- PDF document view ---------- */\n#content.pdfcontent{padding:14px 10px 60px}\n.pdfv{display:flex;flex-direction:column;align-items:center;gap:14px}\n.pdfp{position:relative;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25);flex:none;overflow:hidden;direction:ltr}\n.pdfp canvas{position:absolute;top:0;left:0;width:100%;height:100%;display:block}\n.pdfp .pdfnum{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);color:#bbb;font-size:28px;font-family:var(--ui)}\n.pdfp.err::after{content:\"\u05dc\u05d0 \u05e0\u05d9\u05ea\u05df \u05dc\u05d4\u05e6\u05d9\u05d2 \u05d0\u05ea \u05d4\u05e2\u05de\u05d5\u05d3\";position:absolute;top:40%;width:100%;text-align:center;color:var(--accent);font-family:var(--ui)}\nbody.theme-dark .pdfv.pc-auto .pdfp canvas,.pdfv.pc-dark .pdfp canvas{filter:invert(.88) hue-rotate(180deg)}\n.pdfv.pc-sepia .pdfp canvas{filter:sepia(.35) brightness(.97)}\n.pdfv.pc-dark .pdfp,body.theme-dark .pdfv.pc-auto .pdfp{background:#1e1e1e}\n.pdfpg{display:inline-flex;align-items:center;gap:4px;color:var(--muted);font-size:13px}\n.pdfpg input{width:62px;padding:3px 4px;border:1px solid var(--line);border-radius:5px;background:var(--paper);color:var(--ink);text-align:center}\n#pZoom{padding:3px;border:1px solid var(--line);border-radius:6px;background:var(--paper);color:var(--ink)}\n.pdfp .textLayer{position:absolute;text-align:initial;inset:0;overflow:hidden;opacity:1;line-height:1;-webkit-text-size-adjust:none;text-size-adjust:none;forced-color-adjust:none;transform-origin:0 0;z-index:2}\n.pdfp .textLayer :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0% 0%}\n.pdfp .textLayer span.markedContent{top:0;height:0}\n.pdfp .textLayer ::selection{background:rgba(0,90,255,.3)}\n.pdfp .textLayer br::selection{background:transparent}\n.pdfp .textLayer .endOfContent{display:block;position:absolute;inset:100% 0 0;z-index:-1;cursor:default;user-select:none}\n.pdfp .textLayer mark.pdfhit{background:rgba(255,196,0,.5);color:transparent;border-radius:2px;padding:0}\n"; document.head.appendChild(st); }
// a PDF book always opens as its pages (the owner's rule, Dec 2026; route, 01-core.js): its OCR text only by its button
// the text view of a PDF book gets a button back to the book itself
{
  const rb6 = renderBar;
  renderBar = function(f, b, hasMG){
    rb6(f, b, hasMG);
    if (f.ext !== 'pdf' || !$('#bar') || $('#bPdfView')) return;
    const bt = document.createElement('button'); bt.className = 'bt'; bt.id = 'bPdfView'; bt.title = 'חזרה לספר עצמו: דפי ה־PDF, בעמוד של המקום הזה'; bt.textContent = 'הספר ב־PDF';
    bt.onclick = () => { const u = b.units[ST.unit]; const pg = u && /^\d+$/.test(String(u.val)) ? +u.val : pdfPageOfUnitTitle(u); ST.mode = 'pdf'; go(place({ m: 'pdf', pg: pg || 1, k: null, l: null, u: null, ocr: null })); };
    const t = $('#bar .title'); if (t && t.nextSibling) t.parentNode.insertBefore(bt, t.nextSibling); else $('#bar').appendChild(bt);
  };
}
