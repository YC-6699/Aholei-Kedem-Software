/* =====================================================================
   עיצוב נקי: שורה עליונה אחת (סמל, ניווט, לשוניות, מעבר למקום, כפתורי החלון),
   סרגל צד עם סמלים בקו דק, וערכות נושא.  הסגנון עצמו ב־reader/design.css.
   ===================================================================== */
const THEMES = [
  ['clear', 'בהיר'], ['light', 'קלף'], ['sepia', 'ספיה'], ['slate', 'אפור'],
  ['dark', 'כהה'], ['brown', 'חום כהה'], ['navy', 'לילה כחול'],
];
const DARK_THEMES = new Set(['dark', 'brown', 'navy']);
// the new look starts in the light theme; a theme the user chose stays
if (!S.v6) { S.v6 = 1; if (!S.theme || S.theme === 'light') S.theme = 'clear'; save(); }
ICONS.folderSearch = '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v3"/><path d="M3 6v12a2 2 0 0 0 2 2h6"/><circle cx="17" cy="16" r="3"/><path d="m21 20-1.8-1.8"/>';

{
  const as0 = applySettings;
  applySettings = function(){
    as0();
    const b = document.body.classList;
    [...b].filter(c => c.startsWith('theme-')).forEach(c => b.remove(c));
    if (S.theme !== 'light') b.add('theme-' + S.theme);
    if (DARK_THEMES.has(S.theme) && S.theme !== 'dark') b.add('theme-dark'); // the shared dark rules
  };
}

// the theme choice in the view settings
{
  const ov0 = openView;
  openView = function(){
    ov0();
    const sel = $('#panelbody [data-s="theme"]');
    if (sel) sel.innerHTML = THEMES.map(([v, n]) => `<option value="${v}" ${S.theme === v ? 'selected' : ''}>${n}</option>`).join('');
  };
}

// one row at the top
(function(){
  const top = $('#top'), tabs = $('#tabs');
  const T = (typeof DESK !== 'undefined' && DESK && DESK.T) || null;
  const icon = (id, name, title) => { const b = $('#' + id); if (!b) return; b.innerHTML = ICON(name); if (title) b.title = title; b.setAttribute('aria-label', b.title || ''); };
  top.setAttribute('data-tauri-drag-region', '');
  tabs.setAttribute('data-tauri-drag-region', '');
  icon('bLib', 'sidebar', 'הצג/הסתר את רשימת הספרים');
  icon('bBack', 'prev', 'אחורה (Alt+→)');
  icon('bFwd', 'next', 'קדימה (Alt+←)');
  icon('bSearch', 'search', 'חיפוש בכל הספרייה (Ctrl+Shift+F)');
  icon('bHelp', 'help', 'קיצורי מקלדת ועזרה');
  icon('bQuick', 'command', 'פתיחה מהירה (Ctrl+K)');
  icon('bFileSearch', 'folderSearch', 'חיפוש מלא בכל קובצי Word ו־PDF שבתיקיות');
  $('#bFwd').after(tabs);
  $('#refbox').placeholder = 'מעבר למקום או לספר…';
  // the quick-open button sits beside the search button
  const q = $('#bQuick'); if (q) { q.style.removeProperty('display'); q.classList.add('keep'); $('#bSearch').after(q); }
  const lc = $('#libCats'); if (lc) { lc.innerHTML = ICON('settings'); lc.title = 'ניהול מאגרים'; }

  if (!T) return;
  // the program draws the window's own buttons (the window has no system title bar)
  const box = document.createElement('div'); box.id = 'winctl';
  box.innerHTML = `<button id="wMin" title="מזעור">${ICON('minimize')}</button><button id="wMax" title="הגדלה">${ICON('maximize')}</button><button id="wClose" title="סגירה">${ICON('close')}</button>`;
  top.appendChild(box);
  const w = (cmd) => T.invoke('plugin:window|' + cmd, { label: 'main' });
  $('#wMin').onclick = () => w('minimize').catch(() => {});
  $('#wMax').onclick = () => w('toggle_maximize').catch(() => {});
  $('#wClose').onclick = () => w('close').catch(() => {});
  const sync = async () => { try { const m = await w('is_maximized'); $('#wMax').innerHTML = ICON(m ? 'restore' : 'maximize'); $('#wMax').title = m ? 'שחזור' : 'הגדלה'; } catch(e) {} };
  window.addEventListener('resize', () => { clearTimeout(sync.t); sync.t = setTimeout(sync, 120); });
  sync();
})();
// #bQuick is hidden by the earlier clean look; it is shown again here
{ const st = document.createElement('style'); st.textContent = '#top #bQuick.keep{display:inline-flex!important}'; document.head.appendChild(st); }

// tabs: small icons for close and new
{
  const dt0 = drawTabs;
  drawTabs = function(){
    dt0();
    $$('#tabs [data-close]').forEach(x => { x.innerHTML = ICON('close'); });
    const a = $('#tabAdd'); if (a) { a.innerHTML = ICON('plus'); a.title = 'לשונית חדשה'; }
    try { markRail(); } catch(e) {}
  };
}

// the side bar: line icons, settings at the bottom
{
  const RAIL_IC = { home: 'home', nav: 'compass', lib: 'library', find: 'find', read: 'book', bm: 'bookmark', nb: 'notebook', ed: 'pen', study: 'calendar', tools: 'tools', guide: 'help', set: 'settings', search: 'search', links: 'link' };
  const dr0 = drawRail;
  drawRail = function(){
    dr0();
    $$('#rail a').forEach(a => { const s = a.querySelector('span'); if (s) s.innerHTML = ICON(RAIL_IC[a.dataset.r] || 'file'); });
    const set = $('#rail a[data-r="set"]');
    if (set && !$('#rail .rgrow')) { const g = document.createElement('div'); g.className = 'rgrow'; set.before(g); }
  };
}

// the design styles come last, after every style the other parts added
document.head.appendChild($('#designcss'));
