/* =====================================================================
   לשוניות כמו בכרום:
   - לכל לשונית היסטוריה משלה (t.back, t.fwd): אחורה/קדימה זזים רק בתוך הלשונית,
     והחצים אפורים כשאין לאן (לשונית חדשה, ספר שנפתח בלשונית חדשה).
     "מקום" חדש = ספר אחר, פרק אחר, או עמוד אחר; בחירת שורה או תצוגה אינה מקום חדש.
   - סגירה ב-X: רוחב הלשוניות נשאר כמו שהוא כל עוד העכבר בשורת הלשוניות,
     כך שה-X של הלשונית הבאה נמצא מתחת לעכבר (וכשנסגרת האחרונה בשורה מלאה, הלשוניות
     זזות אל העכבר); כשהעכבר יוצא הן חוזרות לרוחבן.
   - לחיצה באמצעי העכבר סוגרת לשונית.
   ===================================================================== */
const TABH = { max: 60, w: 0 };
// the identity of a place: a new entry in the tab's history only when it changes
function tabPlaceKey(p){
  p = p || {};
  if (p.p) return 'b|' + p.p + '|' + (+p.u || 0);
  if (p.fpv) return 'f|' + p.fpv + '|' + (p.fq || '');
  return 'o|' + Object.keys(p).filter(k => !['k', 'l', 'pg', 'm'].includes(k) && p[k] != null && p[k] !== '').sort().map(k => k + '=' + p[k]).join('&');
}
function tabCur(){ const t = S.tabs && S.tabs[S.tabIdx]; if (t) { if (!Array.isArray(t.back)) t.back = []; if (!Array.isArray(t.fwd)) t.fwd = []; } return t; }
function navArrows(){
  const t = tabCur(); const b = !!(t && t.back.length), f = !!(t && t.fwd.length);
  for (const [id, on] of [['nvBack', b], ['nvFwd', f], ['bBack', b], ['bFwd', f]]) { const el = document.getElementById(id); if (el) { el.disabled = !on; el.classList.toggle('off', !on); } }
}
{
  const st0 = syncTab;
  syncTab = function(){
    const i = S.tabIdx, old = S.tabs && S.tabs[i];
    const back = old && Array.isArray(old.back) ? old.back : [], fwd = old && Array.isArray(old.fwd) ? old.fwd : [];
    const prev = old && old.params;
    st0();
    const t = S.tabs && S.tabs[S.tabIdx];
    if (t && S.tabIdx === i) {
      t.back = back; t.fwd = fwd;
      if (prev && tabPlaceKey(prev) !== tabPlaceKey(t.params)) { back.push(prev); if (back.length > TABH.max) back.splice(0, back.length - TABH.max); fwd.length = 0; save(); }
    }
    navArrows();
  };
}
// back (d < 0) or forward (d > 0) inside the current tab
function tabGo(d){
  const t = tabCur(); if (!t) return;
  const from = d < 0 ? t.back : t.fwd, to = d < 0 ? t.fwd : t.back;
  if (!from.length) return;
  const p = from.pop(); if (t.params) to.push(t.params);
  t.params = p; save(); ST.hl = null; go(p);
}
$('#nvBack') && ($('#nvBack').onclick = () => tabGo(-1));
$('#nvFwd') && ($('#nvFwd').onclick = () => tabGo(1));
$('#bBack') && ($('#bBack').onclick = () => tabGo(-1));
$('#bFwd') && ($('#bFwd').onclick = () => tabGo(1));
// Alt+arrows and the mouse's own back/forward buttons: inside the tab, never the page's history
window.addEventListener('keydown', e => {
  if (e.altKey && !e.ctrlKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); e.stopImmediatePropagation(); tabGo(e.key === 'ArrowRight' ? -1 : 1); }
}, true);
for (const ev of ['mouseup', 'pointerup']) window.addEventListener(ev, e => { if (e.button === 3 || e.button === 4) { e.preventDefault(); e.stopPropagation(); if (ev === 'mouseup') tabGo(e.button === 3 ? -1 : 1); } }, true);

// closing keeps the widths while the mouse is on the tabs row
{
  const dt0 = drawTabs;
  drawTabs = function(){
    // a tab not shown yet (several opened at once) has its book's name, not "home"
    for (const t of S.tabs || []) if (t && !t.title && t.params) { const pr = t.params; if (pr.p) t.title = tabTitle(pr); else if (pr.fpv) t.title = String(pr.fpv).split(/[\\/]/).pop(); }
    dt0();
    const el = $('#tabs'); if (!el) return;
    if (TABH.w) $$('.tab[data-t]', el).forEach(tb => { tb.style.flex = `0 0 ${TABH.w}px`; });
    el.style.paddingInlineStart = TABH.pad ? (12 + TABH.pad) + 'px' : '';
    navArrows();
  };
  const el = $('#tabs');
  if (el) {
    el.addEventListener('mousedown', e => {
      const x = e.target.closest('[data-close]');
      if (x && e.button === 0) {
        const tb = x.closest('.tab'); if (!tb) return;
        TABH.w = tb.getBoundingClientRect().width;
        // the last tab of a full row: the others slide over, so that the X of the one before it comes under the mouse
        const all = $$('.tab[data-t]', el);
        if (all.length > 1 && tb === all[all.length - 1] && TABH.w < 218) TABH.pad = (TABH.pad || 0) + TABH.w;
      }
    }, true);
    el.addEventListener('mouseleave', () => {
      if (!TABH.w) return;
      TABH.w = 0; TABH.pad = 0; el.style.paddingInlineStart = ''; el.classList.add('tabgrow');
      $$('.tab[data-t]', el).forEach(tb => { tb.style.flex = ''; });
      setTimeout(() => el.classList.remove('tabgrow'), 260);
    });
    // the middle button closes a tab
    el.addEventListener('auxclick', e => {
      if (e.button !== 1) return; const tb = e.target.closest('.tab[data-t]'); if (!tb) return;
      e.preventDefault(); TABH.w = tb.getBoundingClientRect().width; const x = tb.querySelector('[data-close]'); if (x) x.click();
    });
    el.addEventListener('mousedown', e => { if (e.button === 1 && e.target.closest('.tab[data-t]')) e.preventDefault(); });
  }
}
navArrows();
