/* The line under the library's filter box: the number of books (no count of linked books any more: the
   owner's request) and a button "מאגרים" that opens the list of the installed מאגרים — each pack, the
   user's own folders, and his personal מאגרים — each with a tick: an unticked one's books are not shown
   in the library. The choice itself is kept by the settings (LIBPOOLS, 61-settings-moved.js), and the
   same switches are in the settings too (the owner's rule); here is only the quick way to it. */
updateLibStat = function(){
  if (INDEX.building) return;
  // the books shown now: a מאגר turned off takes its books out of the count too (the owner's request)
  const shown = typeof libShown === 'function' ? libShown : () => true;
  const nb = LIB.files.filter(f => f.supported && shown(f)).length;
  let s = `${nb.toLocaleString()} ספרים`;
  if (INDEX.ready) s += ` · אינדקס ✓${INDEX.stale ? ` (${INDEX.stale} לא מעודכנים)` : ''}`;
  $('#libstat').innerHTML = s;
  poolBtn();
};
function poolsList(){
  if (typeof LIBPOOLS === 'undefined' || !LIBPOOLS || typeof LIBPOOLS.list !== 'function') return null;
  try { return LIBPOOLS.list() || []; } catch(e) { return []; }
}
function poolBtn(){
  const mode = $('#libmode'); if (!mode) return;
  let b = $('#libPools');
  const list = poolsList();
  if (!list || !list.length) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'libPools'; b.className = 'pbtn libpools'; mode.prepend(b); b.onclick = ev => { ev.stopPropagation(); poolMenu(); }; }
  const off = list.filter(p => !p.on).length;
  b.title = 'בחירת המאגרים שספריהם מוצגים';
  b.innerHTML = `${ICON('library')}<span>מאגרים${off ? ` (${list.length - off}/${list.length})` : ''}</span>${ICON('chev')}`;
  b.classList.toggle('some', off > 0);
}
function poolMenu(){
  const old = $('#poolPop'); if (old) { old.remove(); return; }
  const b = $('#libPools'); if (!b) return;
  const draw = pop => {
    const list = poolsList() || [];
    pop.innerHTML = `<div class="poolh">מאגרים מוצגים</div>${list.map(p => `<button class="poolit ${p.on ? 'on' : ''}" role="menuitemcheckbox" aria-checked="${!!p.on}" data-pool="${esc(p.id)}"><span class="poolck">${p.on ? POOL_TICK : ''}</span><span class="pooln">${esc(p.name)}</span></button>`).join('')}<div class="poolsep"></div><button class="poolit poolmng" id="poolMng"><span class="poolck"></span><span class="pooln">ניהול מאגרים ומאגרים אישיים…</span></button>`;
    $$('[data-pool]', pop).forEach(x => x.onclick = ev => {
      ev.stopPropagation();
      const p = (poolsList() || []).find(q => q.id === x.dataset.pool); if (!p) return;
      if (p.on && (poolsList() || []).filter(q => q.on).length === 1) { toast('צריך להשאיר לפחות מאגר אחד מוצג'); return; }
      LIBPOOLS.set(p.id, !p.on);
      draw(pop); poolBtn();
    });
    $('#poolMng', pop).onclick = () => { pop.remove(); openSettings(['lib', 'cats']); };
  };
  const pop = document.createElement('div'); pop.id = 'poolPop'; pop.className = 'poolpop'; pop.setAttribute('role', 'menu');
  document.body.appendChild(pop); draw(pop);
  const r = b.getBoundingClientRect();
  pop.style.top = (r.bottom + 4) + 'px';
  pop.style.right = Math.max(8, innerWidth - r.right) + 'px';
  const close = ev => { if (!pop.contains(ev.target) && ev.target !== b && !b.contains(ev.target)) { pop.remove(); document.removeEventListener('mousedown', close, true); } };
  setTimeout(() => document.addEventListener('mousedown', close, true), 0);
  document.addEventListener('keydown', function esc1(e){ if (e.key === 'Escape') { pop.remove(); document.removeEventListener('keydown', esc1); } });
}
const POOL_TICK = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
window.addEventListener('libpools', () => { updateLibStat(); poolBtn(); if ($('#poolPop')) { $('#poolPop').remove(); poolMenu(); } });
