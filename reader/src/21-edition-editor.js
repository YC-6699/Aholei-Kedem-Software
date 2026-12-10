/* =====================================================================
   עורך מהדורה: טקסט, מנגנון שינויי נוסח, הערות מקורות וביאורים
   ===================================================================== */
function edProjects(){ S.ed = S.ed || { list: [] }; return S.ed; }
function renderEditorHome(){
  const ed = edProjects();
  $('#view').innerHTML = `<div class="libpage"><div class="lphead"><h2>✍ המהדורות שלי</h2><button class="pbtn pri" id="edNew">＋ מהדורה חדשה</button></div>
   <div class="notice">כל מהדורה היא פרויקט: טקסט מתוקן שאפשר לערוך, ועליו שלוש שכבות הערות – <b>שינויי נוסח</b> (מנגנון), <b>מקורות</b> ו<b>ביאור</b>. מסמנים מילה או קטע ובוחרים סוג הערה. "זיהוי מובאות" מאתר פסוקים מהתנ״ך ומשניות. ייצוא לוורד – עם הערות שוליים ומנגנון בסוף. כאן גם מעקב התקדמות.</div>
   <table class="links edlist">${ed.list.map((p, i) => `<tr><td><a data-open="${i}" style="cursor:pointer;font-weight:bold">${esc(p.name)}</a><br><small>${esc(p.desc || '')}</small></td><td>${['טיוטה','בתרגום','תורגם','בהגהה','מוכן'].map(s => `<label class="chk" style="display:inline-flex"><input type="radio" name="st${i}" data-st="${i}" value="${s}" ${p.status === s ? 'checked' : ''}>${s}</label>`).join(' ')}</td><td><small>${(p.notes || []).length} הערות · ${new Date(p.t || Date.now()).toLocaleDateString('he-IL')}</small></td><td><button class="pbtn" data-del="${i}">מחיקה</button></td></tr>`).join('') || '<tr><td class="empty">עדיין אין מהדורות</td></tr>'}</table></div>`;
  $('#edNew').onclick = () => { const n = prompt('שם המהדורה (למשל: תשובות רב האי גאון – קטע T-S 12.1)'); if (!n) return; ed.list.push({ name: n, desc: '', html: '<p>הדביקו או הקלידו כאן את הטקסט…</p>', notes: [], witnesses: ['א', 'ב'], status: 'טיוטה', t: Date.now() }); save(); go({ editor: 1, ep: ed.list.length - 1 }); };
  $$('[data-open]').forEach(a => a.onclick = () => go({ editor: 1, ep: a.dataset.open }));
  $$('[data-st]').forEach(r => r.onchange = () => { ed.list[+r.dataset.st].status = r.value; save(); });
  $$('[data-del]').forEach(b => b.onclick = () => { if (confirm('למחוק את המהדורה "' + ed.list[+b.dataset.del].name + '"?')) { ed.list.splice(+b.dataset.del, 1); save(); renderEditorHome(); } });
}
function renderEditor(i){
  const ed = edProjects(); const p = ed.list[i]; if (!p) return renderEditorHome();
  $('#view').innerHTML = `<div class="edpage"><div class="edbar"><a href="#editor=1">‹ המהדורות</a><b>${esc(p.name)}</b>
     <button class="pbtn" id="eVar" title="שינוי נוסח למילה/קטע המסומן">⟨נ⟩ שינוי נוסח</button><button class="pbtn" id="eSrc" title="הערת מקור">⟨מ⟩ מקור</button><button class="pbtn" id="eNote" title="הערת ביאור">⟨ב⟩ ביאור</button>
     <button class="pbtn" id="eQuote" title="זיהוי מובאות מהתנ״ך ומהמשנה">🔎 זיהוי מובאות</button><button class="pbtn" id="eImport" title="ייבוא טקסט מהספר הפתוח האחרון או מקובץ">📥 ייבוא</button><button class="pbtn" id="eWit">עדי נוסח</button><button class="pbtn pri" id="eWord">ייצוא לוורד</button></div>
   <div class="edwrap"><div class="edtext" id="edT" contenteditable="true" spellcheck="false">${p.html}</div><div class="ednotes" id="edN"></div></div></div>`;
  const T = $('#edT');
  const saveP = () => { p.html = T.innerHTML; p.t = Date.now(); save(); };
  T.oninput = () => { clearTimeout(saveP._t); saveP._t = setTimeout(() => { saveP(); drawNotes(); }, 500); };
  const drawNotes = () => {
    const marks = $$('span.edm', T); const kinds = { v: 'שינויי נוסח', s: 'מקורות', b: 'ביאור' };
    let h = ''; for (const k of ['v', 's', 'b']) { const ms = marks.filter(m => m.dataset.k === k); h += `<h4>${kinds[k]} (${ms.length})</h4>` + ms.map((m, n) => { const note = p.notes.find(x => x.id === m.dataset.id) || {}; return `<div class="ednote" data-id="${m.dataset.id}"><b>${n + 1}</b> <span class="edlem">${esc(m.textContent.slice(0, 40))}]</span> ${k === 'v' ? esc((note.readings || []).map(r => r.w + ': ' + (r.t || 'חסר')).join('; ')) : esc(note.text || '')} <a data-ed="${m.dataset.id}">✎</a> <a data-rm="${m.dataset.id}">✕</a></div>`; }).join(''); }
    $('#edN').innerHTML = h;
    $$('#edN [data-ed]').forEach(a => a.onclick = () => editNoteE(a.dataset.ed));
    $$('#edN [data-rm]').forEach(a => a.onclick = () => { const m = T.querySelector(`span.edm[data-id="${a.dataset.rm}"]`); if (m) m.replaceWith(...m.childNodes); p.notes = p.notes.filter(x => x.id !== a.dataset.rm); saveP(); drawNotes(); });
    $$('#edN .ednote').forEach(d => d.onmouseenter = () => { const m = T.querySelector(`span.edm[data-id="${d.dataset.id}"]`); if (m) { m.classList.add('flash'); setTimeout(() => m.classList.remove('flash'), 800); } });
  };
  const wrapSel = (k) => {
    const sel = window.getSelection(); if (!sel.rangeCount || sel.isCollapsed || !T.contains(sel.anchorNode)) { toast('סמנו מילה או קטע בטקסט'); return null; }
    const id = 'n' + Date.now().toString(36); const sp = document.createElement('span'); sp.className = 'edm ed' + k; sp.dataset.k = k; sp.dataset.id = id;
    try { sel.getRangeAt(0).surroundContents(sp); } catch(e) { toast('יש לסמן קטע בתוך פסקה אחת'); return null; }
    p.notes.push({ id, k, text: '', readings: [] }); saveP(); return id;
  };
  const editNoteE = (id) => {
    const note = p.notes.find(x => x.id === id); const m = T.querySelector(`span.edm[data-id="${id}"]`); if (!note || !m) return;
    if (note.k === 'v') {
      const body = openPanel('שינוי נוסח – ' + m.textContent.slice(0, 30), `<div class="notice">הנוסח בפנים: <b>${esc(m.textContent)}</b>. לכל עד נוסח – רשמו את הנוסח שבו (ריק = חסר; "=" = כבפנים).</div>${p.witnesses.map(w => `<div class="row"><label>${esc(w)}</label><input data-w="${esc(w)}" value="${esc(((note.readings || []).find(r => r.w === w) || {}).t ?? '=')}" style="flex:1"></div>`).join('')}<div class="row"><label>הערה</label><input id="vNote" value="${esc(note.text || '')}" style="flex:1"></div><div class="row"><button class="pbtn pri" id="vOk">שמירה</button></div>`);
      $('#vOk').onclick = () => { note.readings = $$('[data-w]', body).map(i => ({ w: i.dataset.w, t: i.value.trim() })).filter(r => r.t !== '='); note.text = $('#vNote').value; saveP(); closePanel(); drawNotes(); };
    } else {
      const body = openPanel((note.k === 's' ? 'הערת מקור' : 'הערת ביאור') + ' – ' + m.textContent.slice(0, 30), `<textarea id="nT" style="width:100%;height:150px;font-family:var(--cfont);font-size:15px">${esc(note.text || '')}</textarea>${note.k === 's' && S.lastPlace ? `<div class="row"><button class="pbtn" id="nIns">הכנס את המקום הנוכחי בספרייה</button></div>` : ''}<div class="row"><button class="pbtn pri" id="nOk">שמירה</button></div>`);
      if ($('#nIns')) $('#nIns').onclick = async () => { const pl = S.lastPlace; const f = LIB.byPath.get(pl.p); if (!f) return; const b = await loadBook(f.id); const u = b.units[+pl.u || 0]; let idx = u.start; if (pl.k) { const j = b.E.findIndex(x => !x.h && lineKey(b, x) === pl.k); if (j >= 0) idx = j; } $('#nT').value += (($('#nT').value ? '; ' : '') + bibString(f, locusOf(f, b, idx))); };
      $('#nOk').onclick = () => { note.text = $('#nT').value.trim(); saveP(); closePanel(); drawNotes(); };
    }
  };
  T.onclick = ev => { const m = ev.target.closest('span.edm'); if (m) editNoteE(m.dataset.id); };
  $('#eVar').onclick = () => { const id = wrapSel('v'); if (id) { drawNotes(); editNoteE(id); } };
  $('#eSrc').onclick = () => { const id = wrapSel('s'); if (id) { drawNotes(); editNoteE(id); } };
  $('#eNote').onclick = () => { const id = wrapSel('b'); if (id) { drawNotes(); editNoteE(id); } };
  $('#eWit').onclick = () => { const v = prompt('סימני עדי הנוסח, מופרדים בפסיקים (למשל: א = כ״י אוקספורד 2652, ב = T-S 10G5)', p.witnesses.join(', ')); if (v) { p.witnesses = v.split(',').map(s => s.trim()).filter(Boolean); saveP(); } };
  $('#eImport').onclick = async () => {
    const pl = S.lastPlace; const f = pl && LIB.byPath.get(pl.p);
    const body = openPanel('ייבוא טקסט', `${f ? `<button class="pbtn pri" id="imCur">הפרק הנוכחי מתוך "${esc(f.title)}"</button>` : ''}<div class="row"><label class="pbtn">קובץ (txt / Word / PDF)<input type="file" id="imFile" style="display:none" accept=".txt,.doc,.docx,.pdf,.odt"></label></div>`);
    const put = (lines) => { T.innerHTML = lines.filter(l => !/^<h1/.test(l)).map(l => /^<h\d/.test(l) ? l.replace(/^<h(\d)/, '<h4').replace(/h\d>$/, 'h4>') : `<p>${l}</p>`).join(''); saveP(); drawNotes(); closePanel(); };
    if ($('#imCur')) $('#imCur').onclick = async () => { const b = await loadBook(f.id); const u = b.units[+pl.u || 0]; put(b.E.slice(u.start, u.end).map(e => e.h ? `<h4>${e.html}</h4>` : plainOfHtml(e.html))); p.source = bibString(f, u.title); };
    $('#imFile').onchange = async e => { const file = e.target.files[0]; const ext = (file.name.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase(); const t = await anyToText(file, { name: file.name.replace(/\.[^.]+$/, ''), ext, path: 'import/' + file.name }); put(t.split('\n')); };
  };
  $('#eQuote').onclick = async () => { toast('מחפש מובאות…'); const n = await markQuotes(T, p); saveP(); drawNotes(); toast(n ? `נמצאו ${n} מובאות – נוספו כהערות מקור` : 'לא נמצאו מובאות'); };
  $('#eWord').onclick = () => exportEdition(p, T);
  drawNotes();
}
function exportEdition(p, T){
  const clone = T.cloneNode(true); let fn = 0; const foot = []; const app = [];
  const varN = []; $$('span.edm', clone).forEach(m => { const note = p.notes.find(x => x.id === m.dataset.id) || {}; if (m.dataset.k === 'v') { varN.push(m); const n = varN.length; app.push(`<p style="margin:0"><b>${n}</b> ${esc(m.textContent)}] ${(note.readings || []).map(r => `${esc(r.t || 'חסר')} ${esc(r.w)}`).join('; ')}${note.text ? ' – ' + esc(note.text) : ''}</p>`); m.insertAdjacentHTML('afterend', `<sup style="color:#888">${n}</sup>`); m.replaceWith(...m.childNodes); } else { fn++; foot.push(note.text || ''); m.insertAdjacentHTML('afterend', `<a style="mso-footnote-id:ftn${fn}" href="#_ftn${fn}" name="_ftnref${fn}"><span class="MsoFootnoteReference"><span style="mso-special-character:footnote">[${fn}]</span></span></a>`); m.replaceWith(...m.childNodes); } });
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{font-family:David;font-size:13pt;direction:rtl}p{direction:rtl;text-align:justify}</style></head><body dir="rtl"><h2>${esc(p.name)}</h2>${p.source ? `<p style="color:#555">על פי: ${esc(p.source)}</p>` : ''}${clone.innerHTML}${app.length ? `<h3>חילופי נוסח</h3><p style="font-size:10pt">עדי הנוסח: ${esc(p.witnesses.join(', '))}</p><div style="font-size:10pt">${app.join('')}</div>` : ''}<div style="mso-element:footnote-list"><hr align="right" width="33%">${foot.map((s, i) => `<div style="mso-element:footnote" id="ftn${i + 1}"><p class="MsoFootnoteText"><a style="mso-footnote-id:ftn${i + 1}" href="#_ftnref${i + 1}" name="_ftn${i + 1}"><span class="MsoFootnoteReference"><span style="mso-special-character:footnote">[${i + 1}]</span></span></a> ${esc(s)}</p></div>`).join('')}</div></body></html>`;
  downloadBlob(html, p.name + '.doc', 'application/msword');
}
/* quotation finder: 4-word windows matched against the Tanakh (and Mishnah) */
const QIDX = { ready: false, map: new Map() };
async function buildQuoteIndex(){
  if (QIDX.ready) return;
  const books = TANAKH.map(n => LIB.keyMap.get(norm(n))).filter(id => id != null).map(id => LIB.files[id]);
  for (const k of LIB.keyMap.keys()) if (/^משנה /.test(k)) { const id = LIB.keyMap.get(k); if (!books.includes(LIB.files[id])) books.push(LIB.files[id]); }
  for (const f of books) {
    let b; try { b = await loadBook(f.id); } catch(e) { continue; }
    for (let i = 0; i < b.E.length; i++) { const e = b.E[i]; const k = lineKey(b, e); if (!k) continue; const w = idxWords(plainOfHtml(e.html)).map(x => looseW(normW(x))); for (let j = 0; j + 3 < w.length; j++) { const g = w.slice(j, j + 4).join(' '); if (!QIDX.map.has(g)) QIDX.map.set(g, [f.id, i]); } }
  }
  QIDX.ready = true;
}
async function markQuotes(T, p){
  await buildQuoteIndex();
  let n = 0;
  const tw = document.createTreeWalker(T, NodeFilter.SHOW_TEXT); const nodes = []; while (tw.nextNode()) if (!tw.currentNode.parentElement.closest('.edm')) nodes.push(tw.currentNode);
  for (const node of nodes) {
    const text = node.nodeValue; const words = []; const re = /[֐-׿"'׳״]+/g; let m;
    while ((m = re.exec(text))) words.push({ w: looseW(normW(m[0])), s: m.index, e: m.index + m[0].length });
    let j = 0; const hits = [];
    while (j + 3 < words.length) {
      const g = words.slice(j, j + 4).map(x => x.w).join(' '); const hit = QIDX.map.get(g);
      if (hit) { let k = j + 4; while (k < words.length && QIDX.map.get(words.slice(k - 3, k + 1).map(x => x.w).join(' '))) k++; hits.push({ s: words[j].s, e: words[k - 1].e, hit }); j = k; } else j++;
    }
    for (const h of hits.reverse()) {
      const f = LIB.files[h.hit[0]]; const b = CACHE.get(f.id); const ref = b ? `${f.title} ${b.units[unitIndexOfEntry(b, h.hit[1])].title}:${heb(b.E[h.hit[1]].ord)}` : f.title;
      const r = document.createRange(); r.setStart(node, h.s); r.setEnd(node, h.e);
      const id = 'q' + Date.now().toString(36) + n; const sp = document.createElement('span'); sp.className = 'edm eds'; sp.dataset.k = 's'; sp.dataset.id = id;
      try { r.surroundContents(sp); p.notes.push({ id, k: 's', text: ref }); n++; } catch(e) {}
    }
  }
  return n;
}

