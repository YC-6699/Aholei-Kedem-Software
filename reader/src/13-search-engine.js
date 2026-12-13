/* =====================================================================
   מנוע חיפוש מתקדם (כמו ספריית על התורה) – עם קידומות, מלא/חסר, סיומות,
   מרחק בין מילים, סדר, חלופות, מילים לשלילה, בחירת מאגרים
   ===================================================================== */
/* the search itself runs in the engine (rsearch.rs, corpus.rs; 40-fast-search.js): here only the form and the results */
const NORM_FINAL_RE = /[ךםןףץ]/g;
function normW(w){ return stripAllMarks(w).replace(/["'׳״`]/g, '').replace(NORM_FINAL_RE, c => FINAL[c]); }
const SRCH = { running: false, stop: false, results: [], q: null };
function searchViewHtml(){
  const q = SRCH.q || { mode: 'basic', terms: [{ text: '', pre: true, plene: true, suf: true }], not: '', dist: 5, order: false, notes: false, cats: null };
  const cats = catOrder().filter(c => !c.hidden).map(c => c.name);
  const termBox = (t, i) => `<div class="sterm"><div class="sth">מילה ${i + 1}${i ? ` <a data-rmt="${i}" title="הסר">✕</a>` : ''}</div><input class="stin" data-i="${i}" value="${esc(t.text)}" placeholder="מילה (חלופות: א | ב)"><div class="stops"><label><input type="checkbox" data-f="pre" data-i="${i}" ${t.pre ? 'checked' : ''}>ק</label><label><input type="checkbox" data-f="plene" data-i="${i}" ${t.plene ? 'checked' : ''}>מ</label><label><input type="checkbox" data-f="suf" data-i="${i}" ${t.suf ? 'checked' : ''}>ס</label></div></div>`;
  return `<div class="spage">
   <div class="shead"><h2>חיפוש בכל הספרייה</h2><div class="seg"><button class="pbtn ${q.mode === 'basic' ? 'pri' : ''}" data-smode="basic">בסיסי</button><button class="pbtn ${q.mode === 'adv' ? 'pri' : ''}" data-smode="adv">מתקדם</button><button class="pbtn ${q.mode === 'par' ? 'pri' : ''}" data-smode="par">מקבילות</button></div></div>
   ${q.mode === 'basic' ? `<div class="row" style="justify-content:center"><label class="chk"><input type="checkbox" id="sPre" ${q.terms[0].pre ? 'checked' : ''}>קידומות</label><label class="chk"><input type="checkbox" id="sPle" ${q.terms[0].plene ? 'checked' : ''}>מלא וחסר</label><label class="chk"><input type="checkbox" id="sSuf" ${q.terms[0].suf ? 'checked' : ''}>סיומות</label></div><div class="row" style="justify-content:center"><input id="sBasic" class="sbig" value="${esc(q.terms.map(t => t.text).join(' '))}" placeholder="הקלידו מילים לחיפוש"></div>`
    : q.mode === 'adv' ? `<div class="sterms">${q.terms.map(termBox).join('<span class="plus">+</span>')}<button class="pbtn" id="sAddT" title="הוספת מילה">＋</button></div><div class="row" style="justify-content:center"><label>ללא המילים:</label><input id="sNot" value="${esc(q.not || '')}" style="width:220px"></div>`
    : `<div class="notice">הדביקו קטע (לפחות 4 מילים). התוכנה תחפש בכל הספרייה מקומות שבהם מופיעים צירופי מילים מהקטע – ציטוטים, מקבילות ומקורות, גם בשינויי נוסח קלים.</div><textarea id="sPar" class="sbig" style="height:90px;width:100%">${esc(q.par || '')}</textarea>`}
   <div class="row" style="justify-content:center">${q.mode !== 'par' ? `<label>מרחק מרבי בין המילים:</label><input type="number" id="sDist" min="0" max="50" value="${q.dist}" style="width:55px"><label class="chk"><input type="checkbox" id="sOrd" ${q.order ? 'checked' : ''}>לפי הסדר</label>` : ''}<label class="chk"><input type="checkbox" id="sNotes" ${q.notes ? 'checked' : ''}>כולל הערות שוליים</label></div>
   <div class="row" style="justify-content:center"><button class="pbtn" id="sCats">בחר מאגרים (${q.cats ? q.cats.length : cats.length}/${cats.length})</button><button class="pbtn pri sgo" id="sGo">${SRCH.running ? 'עצור' : 'חפש!'}</button><button class="pbtn" id="sClear">נקה הכל</button></div>
   <div id="sStat" class="sstat"></div><div class="row" style="justify-content:center"><button class="pbtn" id="sKwicT">תצוגת רשימה / קונקורדנציה (KWIC)</button></div>
   <div class="sres"><div class="sside" id="sSide"></div><div class="smain" id="sMain"></div></div></div>`;
}
function readSearchForm(){
  const q = SRCH.q || {}; const mode = q.mode || 'basic';
  if (mode === 'basic') { const words = ($('#sBasic').value || '').trim().split(/\s+/).filter(Boolean); const fl = { pre: $('#sPre').checked, plene: $('#sPle').checked, suf: $('#sSuf').checked }; q.terms = words.length ? words.map(w => Object.assign({ text: w }, fl)) : [Object.assign({ text: '' }, fl)]; }
  else if (mode === 'adv') { q.terms = $$('.stin').map(inp => { const i = inp.dataset.i; return { text: inp.value.trim(), pre: $(`[data-f=pre][data-i="${i}"]`).checked, plene: $(`[data-f=plene][data-i="${i}"]`).checked, suf: $(`[data-f=suf][data-i="${i}"]`).checked }; }); q.not = $('#sNot').value.trim(); }
  else q.par = $('#sPar').value;
  if ($('#sDist')) { q.dist = Math.max(0, +$('#sDist').value || 0); q.order = $('#sOrd').checked; }
  q.notes = $('#sNotes').checked; q.mode = mode;
  SRCH.q = q; S.lastSearch = q; save();
  return q;
}
function renderSearchPage(run){
  if (!SRCH.q) SRCH.q = S.lastSearch || null;
  $('#view').innerHTML = searchViewHtml();
  $$('[data-smode]').forEach(b => b.onclick = () => { readSearchFormSafe(); SRCH.q.mode = b.dataset.smode; if (SRCH.q.mode !== 'basic' && SRCH.q.terms.length === 0) SRCH.q.terms = [{ text: '', pre: true, plene: true, suf: true }]; renderSearchPage(); });
  if ($('#sAddT')) $('#sAddT').onclick = () => { readSearchForm(); SRCH.q.terms.push({ text: '', pre: true, plene: true, suf: true }); renderSearchPage(); };
  $$('[data-rmt]').forEach(a => a.onclick = () => { readSearchForm(); SRCH.q.terms.splice(+a.dataset.rmt, 1); renderSearchPage(); });
  $('#sCats').onclick = () => openCatPicker();
  $('#sClear').onclick = () => { SRCH.q = null; S.lastSearch = null; save(); SRCH.results = []; renderSearchPage(); };
  $('#sGo').onclick = () => { if (SRCH.running) { SRCH.stop = true; return; } readSearchForm(); runCorpusSearch(); };
  $$('#view input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') { readSearchForm(); runCorpusSearch(); } });
  (($('#sBasic') || $('.stin') || $('#sPar')) || {}).focus?.();
  if (SRCH.results.length) drawSearchResults();
  if (run) { readSearchForm(); runCorpusSearch(); }
}
function readSearchFormSafe(){ try { readSearchForm(); } catch(e) { SRCH.q = SRCH.q || { mode: 'basic', terms: [], dist: 5 }; } }
function openCatPicker(){
  const cats = catOrder().filter(c => !c.hidden).map(c => c.name);
  const sel = new Set(SRCH.q && SRCH.q.cats ? SRCH.q.cats : cats);
  const counts = {}; for (const f of LIB.files) if (f.supported) { const c = categoryOf(f); counts[c] = (counts[c] || 0) + 1; }
  const body = openPanel('בחר מאגרים לחיפוש', `<label class="chk"><input type="checkbox" id="cpAllC" ${sel.size === cats.length ? 'checked' : ''}> <b>הכל</b></label>${cats.map(c => `<label class="chk"><input type="checkbox" data-c="${esc(c)}" ${sel.has(c) ? 'checked' : ''}> ${esc(c)} <small>(${counts[c] || 0})</small></label>`).join('')}<div class="row"><button class="pbtn pri" id="cpOkC">אישור</button><button class="pbtn" id="cpMng">ניהול מאגרים…</button></div>`);
  $('#cpAllC').onchange = e => $$('[data-c]', body).forEach(c => c.checked = e.target.checked);
  $('#cpOkC').onclick = () => { readSearchFormSafe(); const ch = $$('[data-c]', body).filter(c => c.checked).map(c => c.dataset.c); SRCH.q.cats = ch.length === cats.length ? null : ch; S.lastSearch = SRCH.q; save(); closePanel(); renderSearchPage(); };
  $('#cpMng').onclick = openCatManager;
}
async function runCorpusSearch(){
  const q = SRCH.q; if (!q) return;
  if (q.mode === 'par') { if ((q.par || '').split(/[^֐-׿a-zA-Z0-9"'׳״]+/).filter(Boolean).length < 4) { $('#sStat').textContent = 'יש להדביק לפחות 4 מילים'; return; } }
  else if (!(q.terms || []).some(t => t.text.trim())) { $('#sStat').textContent = 'לא הוקלדו מילים'; return; }
  const catSet = q.cats ? new Set(q.cats) : null;
  const list = LIB.files.filter(f => f.supported && (!catSet || catSet.has(categoryOf(f))));
  SRCH.running = true; SRCH.stop = false; $('#sGo').textContent = 'עצור';
  SRCH.results = []; SRCH.groups = new Map(); $('#sMain').innerHTML = ''; $('#sSide').innerHTML = '';
  const t0 = performance.now(); const MAX = 20000;
  // the engine searches its index, and reads by itself the books the index does not hold yet
  const fast = await fastSearch(q, list, catSet, MAX, n => { if ($('#sStat')) $('#sStat').textContent = `נמצאו ${n.toLocaleString()} תוצאות…`; drawSearchResults(true); });
  SRCH.running = false; if ($('#sGo')) $('#sGo').textContent = 'חפש!';
  if (fast && fast.error) return;
  const total = fast ? fast.total : 0;
  const missed = fast ? fast.rest.length : list.length;
  SRCH.stat = `${total.toLocaleString()}${total >= MAX ? '+' : ''} תוצאות ב־${[...SRCH.groups.values()].reduce((a, g) => a + g.size, 0).toLocaleString()} חיבורים ב־${SRCH.groups.size} מאגרים · ${((performance.now() - t0) / 1000).toFixed(1)} שנ׳${fast ? ' · אינדקס מהיר' : ''}${fastNote() ? ' · ' + fastNote() : ''}${missed && !SRCH.stop && total < MAX ? ` · ${missed.toLocaleString()} ספרים לא נקראו` : ''}${SRCH.stop ? ' · נעצר' : ''}`;
  if ($('#sStat')) { $('#sStat').innerHTML = SRCH.stat + ` <button class="pbtn" id="sExpW">ייצוא לוורד</button> <button class="pbtn" id="sExpC">ייצוא לאקסל (CSV)</button>`; $('#sExpW').onclick = () => exportResults('doc'); $('#sExpC').onclick = () => exportResults('csv'); }
  drawSearchResults();
}
function drawSearchResults(partial){
  const side = $('#sSide'), main = $('#sMain'); if (!side || !main) return;
  if ($('#sKwicT') && !$('#sKwicT').onclick) $('#sKwicT').onclick = () => { S.kwic = !S.kwic; save(); drawSearchResults(); };
  if (S.kwic && !partial) { drawKwic(); return; }
  const order = catOrder().map(c => c.name);
  const groups = [...(SRCH.groups || new Map())].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  side.innerHTML = `<div class="sjump">קפוץ לחיבור מסוים</div>` + groups.map(([c, g]) => { const n = [...g.values()].reduce((a, x) => a + x.length, 0); return `<details><summary>${esc(c)} <small>(${n.toLocaleString()})</small></summary>${[...g].sort((a, b) => b[1].length - a[1].length).slice(0, 300).map(([id, arr]) => `<a data-jump="${id}">${esc(LIB.files[id].title)} <small>(${arr.length})</small></a>`).join('')}</details>`; }).join('');
  if (partial && main.childElementCount > 0) return;
  let n = 0;
  main.innerHTML = groups.map(([c, g]) => { const tot = [...g.values()].reduce((a, x) => a + x.length, 0); return `<details class="sgrp" open><summary>${esc(c)} (${tot.toLocaleString()} תוצאות)</summary>${[...g].map(([id, arr]) => { const f = LIB.files[id]; const list = SRCH.q && SRCH.q.mode === 'par' ? arr.slice().sort((a, b) => b.score - a.score) : arr; return `<div class="sbook" id="sb${id}"><div class="sbt">${esc(f.title)} <small>(${arr.length})</small></div>${list.slice(0, 50).map(r => `<div class="sr" data-p="${esc(f.path)}" data-l="${r.i}"><span class="srn">${++n}.</span> <a class="srref">${esc(r.ref || f.title)}</a>${r.score ? ` <small>(${r.score} צירופים משותפים)</small>` : ''}<div class="srs">${r.snip}</div></div>`).join('')}${arr.length > 50 ? `<a class="smore" data-more="${id}">עוד ${arr.length - 50} תוצאות בספר זה…</a>` : ''}</div>`; }).join('')}</details>`; }).join('') || (SRCH.running ? '' : '<div class="empty">לא נמצאו תוצאות</div>');
  $$('[data-jump]', side).forEach(a => a.onclick = () => { const el = $('#sb' + a.dataset.jump); if (el) { el.closest('details').open = true; el.scrollIntoView({ block: 'start' }); } });
  $$('.sr', main).forEach(d => d.onclick = ev => { const words = [...d.querySelectorAll('mark')].map(m => m.textContent); ST.hl = words.length ? { text: words[0], opts: { ignoreMarks: true }, path: d.dataset.p } : null; const prm = { p: d.dataset.p, l: d.dataset.l }; (ev.ctrlKey || ev.metaKey) ? openInNewTab(prm) : go(prm); });
  $$('[data-more]', main).forEach(a => a.onclick = () => { const id = +a.dataset.more; const f = LIB.files[id]; let arr; for (const g of SRCH.groups.values()) if (g.has(id)) arr = g.get(id); a.outerHTML = arr.slice(50).map(r => `<div class="sr" data-p="${esc(f.path)}" data-l="${r.i}"><a class="srref">${esc(r.ref || f.title)}</a><div class="srs">${r.snip}</div></div>`).join(''); $$('.sr', main).forEach(d => d.onclick = () => go({ p: d.dataset.p, l: d.dataset.l })); });
}
function exportResults(kind){
  const rows = []; for (const [c, g] of SRCH.groups || []) for (const [id, arr] of g) for (const r of arr) rows.push({ cat: c, book: LIB.files[id].title, ref: r.ref, text: r.snip.replace(/<\/?mark>/g, m => m === '<mark>' ? '«' : '»').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'") });
  if (kind === 'csv') { const csv = '﻿' + 'מאגר,ספר,מקום,טקסט\n' + rows.map(r => [r.cat, r.book, r.ref, r.text].map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n'); downloadBlob(csv, 'תוצאות חיפוש.csv', 'text/csv'); }
  else { const html = `<html><head><meta charset="utf-8"></head><body dir="rtl" style="font-family:David;font-size:13pt"><h2>תוצאות חיפוש</h2><p>${esc(SRCH.stat || '')}</p>${rows.map(r => `<p><b>${esc(r.book)}</b> ${esc(r.ref)}<br>${esc(r.text)}</p>`).join('')}</body></html>`; downloadBlob(html, 'תוצאות חיפוש.doc', 'application/msword'); }
}
function downloadBlob(content, name, type){ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

