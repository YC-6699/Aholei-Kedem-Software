/* =====================================================================
   ניווט: לשוניות, פירורי לחם, ספר קודם/הבא, ניווט בטבלה, קיצורים
   ===================================================================== */
function tabTitle(params){ if (params.search) return 'חיפוש'; if (params.guide) return 'מדריך'; const f = LIB.byPath.get(params.p); if (!f) return 'בית'; const b = CACHE.get(f.id); const u = b && b.units[+params.u || 0]; return f.title + (u && u.title ? ' ' + u.title : ''); }
function syncTab(){
  S.tabs = S.tabs && S.tabs.length ? S.tabs : [{ params: {} }];
  if (S.tabIdx == null || S.tabIdx >= S.tabs.length) S.tabIdx = 0;
  const p = parseHash(); S.tabs[S.tabIdx] = { params: p, title: (p.p || p.search || p.guide) ? tabTitle(p) : 'בית' };
  save(); drawTabs();
}
function drawTabs(){
  const el = $('#tabs'); if (!el) return;
  el.innerHTML = (S.tabs || []).map((t, i) => `<span class="tab ${i === S.tabIdx ? 'cur' : ''}" data-t="${i}" title="${esc(t.title || '')}">${esc((t.title || 'בית').slice(0, 34))}<b data-close="${i}" title="סגור">✕</b></span>`).join('') + `<span class="tab add" id="tabAdd" title="לשונית חדשה (Ctrl+T)">＋</span>`;
  $$('.tab[data-t]', el).forEach(t => t.onclick = ev => { if (ev.target.dataset.close) return; S.tabIdx = +t.dataset.t; save(); const pr = S.tabs[S.tabIdx].params || {}; ST.hl = null; go(pr); });
  $$('[data-close]', el).forEach(x => x.onclick = ev => { ev.stopPropagation(); const i = +x.dataset.close; S.tabs.splice(i, 1); if (!S.tabs.length) S.tabs = [{ params: {} }]; if (S.tabIdx >= i) S.tabIdx = Math.max(0, S.tabIdx - 1); save(); go(S.tabs[S.tabIdx].params || {}); });
  $('#tabAdd').onclick = () => openInNewTab({});
}
function openInNewTab(params){ S.tabs = S.tabs || []; S.tabs.push({ params, title: '' }); S.tabIdx = S.tabs.length - 1; save(); ST.hl = null; go(params); }
function siblingsOf(f){
  if (TANAKH_N.has(norm(f.name)) && f.role == null) return TANAKH.map(n => LIB.keyMap.get(norm(n))).filter(id => id != null).map(id => LIB.files[id]);
  const i = MAS_N.indexOf(norm(f.name));
  if (i >= 0 && f.coll) return LIB.files.filter(x => x.supported && x.coll === f.coll && x.role == null && x.dirs.slice(0, 2).join('/') === f.dirs.slice(0, 2).join('/') && MAS_N.includes(norm(x.name))).sort((a, b) => MAS_N.indexOf(norm(a.name)) - MAS_N.indexOf(norm(b.name)));
  return LIB.files.filter(x => x.supported && x.dirs.join('/') === f.dirs.join('/')).sort((a, b) => a.name.localeCompare(b.name, 'he', { numeric: true }));
}
function stepBook(d){ const f = LIB.files[ST.bookId]; if (!f) return; const sib = siblingsOf(f); const i = sib.findIndex(x => x.id === f.id); const n = sib[i + d]; if (n) { ST.hl = null; go({ p: n.path, m: ST.mode !== 'mgv' ? ST.mode : null }); } else toast(d > 0 ? 'זה הספר האחרון בסדרה' : 'זה הספר הראשון בסדרה'); }
function breadcrumbsHtml(f, b){
  const parts = f.dirs.map((d, i) => `<a data-dir="${esc(f.dirs.slice(0, i + 1).join('/'))}">${esc(d)}</a>`);
  const u = b.units[ST.unit];
  return `<div class="crumbs">${parts.join(' › ')} › <a data-book="1">${esc(f.title)}</a>${u && u.title ? ` › <b>${esc(u.title)}</b>` : ''}</div>`;
}
function wireCrumbs(f){
  $$('.crumbs [data-dir]').forEach(a => a.onclick = () => { S.libOpen = true; save(); applySettings(); const p = a.dataset.dir; const segs = p.split('/'); for (let i = 1; i <= segs.length; i++) openDirs.add(segs.slice(0, i).join('/')); localStorage.setItem('ok-open', JSON.stringify([...openDirs])); $('#libfilter').value = ''; drawTree(); const el = $(`.tn[data-dir="${CSS.escape(p)}"]`); if (el) el.scrollIntoView({ block: 'center' }); });
  $$('.crumbs [data-book]').forEach(a => a.onclick = () => go({ p: f.path }));
}
async function openNavigator(){
  const groups = [];
  const tan = TANAKH.map(n => LIB.keyMap.get(norm(n))).filter(id => id != null).map(id => LIB.files[id]);
  if (tan.length) { groups.push(['תורה', tan.slice(0, 5)], ['נביאים', tan.filter(f => TANAKH.slice(5, 26).map(norm).includes(norm(f.name)))], ['כתובים', tan.filter(f => TANAKH.slice(26).map(norm).includes(norm(f.name)))]); }
  for (const c of ['משנה', 'תוספתא', 'בבלי', 'ירושלמי']) { const fs = LIB.files.filter(x => x.supported && x.coll === c && x.role == null && MAS_N.includes(norm(x.name))).sort((a, b) => MAS_N.indexOf(norm(a.name)) - MAS_N.indexOf(norm(b.name))); const seen = new Set(); const uniq = fs.filter(x => !seen.has(norm(x.name)) && seen.add(norm(x.name))); if (uniq.length) groups.push([c, uniq]); }
  const body = openPanel('ניווט מהיר', `<div id="navs">${groups.map(([g, fs]) => `<h4>${esc(g)}</h4><div class="grid">${fs.map(f => `<a data-id="${f.id}">${esc(f.name)}</a>`).join('')}</div>`).join('') || '<div class="empty">לא נמצאו ספרי תנ״ך / משנה / תלמוד</div>'}</div><div id="nav2"></div>`);
  $$('#navs a', body).forEach(a => a.onclick = async () => {
    const f = LIB.files[+a.dataset.id]; const b = await loadBook(f.id);
    $('#navs').style.display = 'none';
    $('#nav2').innerHTML = `<div class="row"><button class="pbtn" id="navBack">‹ חזרה</button><b>${esc(f.title)}</b></div><div class="grid">${b.units.map((u, i) => `<a data-u="${i}">${esc((u.title || heb(i + 1)).replace(/^פרק\s+/, ''))}</a>`).join('')}</div><div id="nav3"></div>`;
    $('#navBack').onclick = () => { $('#nav2').innerHTML = ''; $('#navs').style.display = ''; };
    $$('#nav2 [data-u]').forEach(x => x.onclick = () => {
      const ui = +x.dataset.u; const lines = unitLineIdx(b, b.units[ui]);
      if (lines.length < 2) { go({ p: f.path, u: ui }); return; }
      $('#nav3').innerHTML = `<h4>${esc(b.units[ui].title || '')} – בחרו ${b.kind0 === 'daf' ? 'קטע' : 'פסוק'}</h4><div class="grid">${lines.map(i => `<a data-k="${esc(lineKey(b, b.E[i]))}">${heb(b.E[i].ord).replace(/[׳״]/g, '')}</a>`).join('')}</div>`;
      $$('#nav3 [data-k]').forEach(y => y.onclick = () => { go({ p: f.path, u: ui, k: y.dataset.k }); });
      $('#nav3').scrollIntoView({ block: 'nearest' });
    });
  });
}
function openHelp(){
  openPanel('קיצורי מקלדת ועזרה', `<table class="links">
   <tr><td><b>← / →</b></td><td>פרק (דף) הבא / קודם</td></tr>
   <tr><td><b>↑ / ↓</b></td><td>פסוק קודם / הבא (במקראות גדולות)</td></tr>
   <tr><td><b>Alt + ← / →</b></td><td>חזרה / קדימה בהיסטוריה</td></tr>
   <tr><td><b>Ctrl + ← / →</b></td><td>ספר הבא / קודם (בראשית ← שמות, ברכות ← פאה…)</td></tr>
   <tr><td><b>G</b></td><td>ספרי יסוד (ספר ← פרק ← פסוק)</td></tr>
   <tr><td><b>L</b></td><td>הספרייה, עם הסינון לפי שם</td></tr>
   <tr><td><b>M</b></td><td>חזרה לספר הראשי (מתוך פירוש)</td></tr>
   <tr><td><b>Ctrl + T / Ctrl + W</b></td><td>לשונית חדשה / סגירת לשונית</td></tr>
   <tr><td><b>Ctrl + Shift + F</b></td><td>חיפוש בכל הספרייה</td></tr>
   <tr><td><b>Ctrl+C / Ctrl+Alt+C</b></td><td>העתקה / העתקה עם מקור (צורת המקור בהגדרות ← העתקה)</td></tr>
   <tr><td><b>+ / −</b></td><td>הגדלה / הקטנה של הטקסט</td></tr>
   <tr><td><b>B</b></td><td>הוספת סימניה</td></tr>
   <tr><td><b>Esc</b></td><td>סגירת חלון צד</td></tr>
   <tr><td><b>Ctrl + לחיצה</b></td><td>על ספר ברשימה או על הפניה – פתיחה בלשונית חדשה</td></tr>
   <tr><td><b>סימון כמה מילים, או לחיצה ימנית</b></td><td>העתקה עם מקור, סימניה, הזרחה בצבע, חיפוש, מילון</td></tr>
   <tr><td><b>לחיצה כפולה על מילה</b></td><td>מילון (אם הופעל בהגדרות)</td></tr></table>`);
}

