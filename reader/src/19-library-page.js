/* =====================================================================
   ספרייה שלמה, איתור ספר (כותר / מחבר), סרגל צד
   ===================================================================== */
function authorOf(f){
  if (f._author !== undefined) return f._author;
  let a = '';
  const m = f.name.match(/^(.+?)\s+-\s+/); if (m) a = m[1];
  if (!a) { const x = metaFor(f); if (x && x.author) a = x.author; }
  if (!a && f.target != null && f.label) a = f.label.replace(/\s*[–(·].*$/, '');
  if (!a) { const d = dateInfo(f); if (d && d.author) a = d.author; }
  return (f._author = a);
}
function renderLibPage(){
  const cats = catOrder().filter(c => !c.hidden);
  const by = new Map(); for (const f of LIB.files) if (f.supported) { const c = categoryOf(f); if (!by.has(c)) by.set(c, []); by.get(c).push(f); }
  $('#view').innerHTML = `<div class="libpage"><div class="lphead"><h2>📚 הספרייה השלמה</h2><input id="lpq" placeholder="סינון לפי שם ספר או מחבר…" class="sbig" style="min-width:320px"><label class="chk"><input type="checkbox" id="lpBase" ${S.lpBase ? 'checked' : ''}> ספרי יסוד בלבד (בלי פירושים)</label></div>
   <nav class="gtoc">${cats.filter(c => by.has(c.name)).map(c => `<a href="#" data-c="${esc(c.name)}">${esc(c.name)} <small>${by.get(c.name).length}</small></a>`).join('')}</nav><div id="lpb"></div></div>`;
  const draw = () => {
    const q = norm($('#lpq').value || ''); const base = $('#lpBase').checked; S.lpBase = base; save();
    $('#lpb').innerHTML = cats.filter(c => by.has(c.name)).map(c => {
      let fs = by.get(c.name).filter(f => (!base || f.target == null) && (!q || norm(f.title + ' ' + f.name + ' ' + authorOf(f)).includes(q)));
      if (!fs.length) return '';
      const sub = new Map(); for (const f of fs) { const s = f.dirs[f.dirs.length - 1] || ''; if (!sub.has(s)) sub.set(s, []); sub.get(s).push(f); }
      return `<section id="lpc-${esc(c.name)}" class="lpcat"><h3>${esc(c.name)} <small>(${fs.length})</small></h3>${[...sub].sort((a, b) => a[0].localeCompare(b[0], 'he')).map(([s, arr]) => `<div class="lpsub"><div class="lpsubh">${esc(s)}</div><div class="lpgrid">${arr.sort((a, b) => a.name.localeCompare(b.name, 'he', { numeric: true })).slice(0, 400).map(f => { const d = dateInfo(f); const a = authorOf(f); return `<a class="lpbook" data-p="${esc(f.path)}" title="${esc(f.path)}"><b>${esc(f.title)}</b>${a ? `<span>${esc(a)}</span>` : ''}${d ? `<span class="dbadge">${esc(d.text)}</span>` : ''}</a>`; }).join('')}${arr.length > 400 ? `<span class="empty">ועוד ${arr.length - 400}…</span>` : ''}</div></div>`).join('')}</section>`;
    }).join('') || '<div class="empty">לא נמצא</div>';
    $$('.lpbook').forEach(a => a.onclick = ev => { const prm = { p: a.dataset.p }; (ev.ctrlKey || ev.metaKey) ? openInNewTab(prm) : go(prm); });
  };
  $('#lpq').oninput = () => { clearTimeout(draw._t); draw._t = setTimeout(draw, 200); }; $('#lpBase').onchange = draw;
  $$('.gtoc a').forEach(a => a.onclick = ev => { ev.preventDefault(); const el = document.getElementById('lpc-' + a.dataset.c); if (el) el.scrollIntoView({ block: 'start' }); });
  draw();
}
function renderFind(){
  const q = S.findQ || { t: '', a: '' };
  $('#view').innerHTML = `<div class="libpage"><div class="lphead"><h2>🔎 איתור ספר</h2></div>
   <div class="findbox"><label>שם הספר<input id="fT" class="sbig" value="${esc(q.t)}" placeholder="למשל: אגרת רב שרירא"></label><label>מחבר<input id="fA" class="sbig" value="${esc(q.a)}" placeholder="למשל: רב סעדיה גאון"></label>
   <label>מאגר<select id="fC"><option value="">הכל</option>${catOrder().filter(c => !c.hidden).map(c => `<option ${q.c === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
   <label>מתקופה (לספירה)<input id="fY1" type="number" style="width:80px" value="${q.y1 || ''}"></label><label>עד<input id="fY2" type="number" style="width:80px" value="${q.y2 || ''}"></label></div>
   <div id="fStat" class="sstat"></div><div id="fRes"></div>
   ${META.ready ? `<div class="notice">האיתור משתמש גם בנתוני הספרים של אוצריא (מחבר, זמן ומקום חיבור) – ${META.list.length.toLocaleString()} ספרים. ספר שקיים באוצריא ולא בספרייה שלך יופיע באפור.</div>` : ''}</div>`;
  const run = () => {
    const t = norm($('#fT').value), a = norm($('#fA').value), c = $('#fC').value, y1 = +$('#fY1').value || null, y2 = +$('#fY2').value || null;
    S.findQ = { t: $('#fT').value, a: $('#fA').value, c, y1, y2 }; save();
    if (!t && !a && !c && !y1 && !y2) { $('#fRes').innerHTML = ''; $('#fStat').textContent = ''; return; }
    const tt = t.split(' ').filter(Boolean), at = a.split(' ').filter(Boolean);
    const okY = d => (!y1 || (d && d.y2 != null && d.y2 >= y1)) && (!y2 || (d && d.y1 != null && d.y1 <= y2));
    const res = LIB.files.filter(f => f.supported).filter(f => {
      if (c && categoryOf(f) !== c) return false;
      const h = norm(f.title + ' ' + f.name); if (tt.length && !tt.every(w => h.includes(w))) return false;
      if (at.length) { const au = norm(authorOf(f) + ' ' + (f.label || '')); if (!at.every(w => au.includes(w) || h.includes(w))) return false; }
      if (y1 || y2) { if (!okY(dateInfo(f))) return false; }
      return true;
    }).slice(0, 500);
    const have = new Set(res.map(f => norm(f.title)));
    const extra = META.ready && (tt.length || at.length) ? META.list.filter(m => !have.has(norm(m.title)) && (!tt.length || tt.every(w => norm(m.title).includes(w))) && (!at.length || at.every(w => norm(m.author || '').includes(w))) && (!y1 || (m.year && m.year >= y1)) && (!y2 || (m.year && m.year <= y2))).slice(0, 100) : [];
    $('#fStat').textContent = `${res.length} ספרים בספרייה שלך${extra.length ? ` · ${extra.length} נוספים באוצריא` : ''}`;
    $('#fRes').innerHTML = res.sort((x, y) => chronoKey(x) - chronoKey(y)).map(f => { const d = dateInfo(f); return `<div class="res" data-p="${esc(f.path)}"><span class="rt">${esc(f.title)}</span> ${authorOf(f) ? '· ' + esc(authorOf(f)) : ''} ${d ? `<small class="dbadge">(${esc(d.text)})</small>` : ''}<br><small>${esc(categoryOf(f))} · ${esc(f.dirs.slice(1).join(' › '))}</small></div>`; }).join('') + extra.map(m => `<div class="res dim"><span class="rt">${esc(m.title)}</span> · ${esc(m.author || '')} ${m.year ? `<small class="dbadge">(${m.year}${m.compPlace ? ', ' + esc(m.compPlace) : ''})</small>` : ''}<br><small>באוצריא – לא בספרייה שלך</small></div>`).join('');
    $$('#fRes .res[data-p]').forEach(d => d.onclick = ev => { const prm = { p: d.dataset.p }; (ev.ctrlKey || ev.metaKey) ? openInNewTab(prm) : go(prm); });
  };
  ['fT', 'fA', 'fY1', 'fY2'].forEach(id => $('#' + id).oninput = () => { clearTimeout(run._t); run._t = setTimeout(run, 180); });
  $('#fC').onchange = run; $('#fT').focus(); run();
}
function drawRail(){
  const items = [['home','🏠','בית',() => go({})],['lib','📚','ספרייה',() => go({ libpage: 1 })],['find','🔎','איתור',() => go({ find: 1 })],['read','📖','עיון',() => { const t = S.lastPlace; t ? go(t) : go({ libpage: 1 }); }],['search','🔍','חיפוש',() => go({ search: 1 })],['links','🔗','קישורים',() => openOtzPanel()],['nb','📓','מחברת',() => openNotebook()],['ed','✍','מהדורה',() => go({ editor: 1 })],['study','📅','לימוד',() => openStudy()],['tools','🧮','כלים',() => openTools()],['guide','❔','מדריך',() => go({ guide: 1 })],['set','⚙','הגדרות',() => openView()]];
  $('#rail').innerHTML = items.map(([k, ic, t]) => `<a data-r="${k}" title="${t}"><span>${ic}</span>${t}</a>`).join('');
  $$('#rail a').forEach((a, i) => a.onclick = items[i][3]);
}
function markRail(){ const p = parseHash(); const k = p.libpage ? 'lib' : p.find ? 'find' : p.search ? 'search' : p.editor ? 'ed' : p.guide ? 'guide' : p.p ? 'read' : 'home'; $$('#rail a').forEach(a => a.classList.toggle('on', a.dataset.r === k)); }

