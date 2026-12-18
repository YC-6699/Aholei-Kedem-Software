/* =====================================================================
   כלים למהדיר: ערבית־יהודית באותיות ערביות, מחברת מחקר, ציטוט עם עמוד
   ===================================================================== */
const JA_MAP = { 'א':'ا','ב':'ب','ג':'غ','ד':'د','ה':'ه','ו':'و','ז':'ز','ח':'ح','ט':'ط','י':'ي','כ':'ك','ך':'ك','ל':'ل','מ':'م','ם':'م','נ':'ن','ן':'ن','ס':'س','ע':'ع','פ':'ف','ף':'ف','צ':'ص','ץ':'ص','ק':'ق','ר':'ر','ש':'ش','ת':'ت' };
const JA_DOT = { 'ג':'ج','ד':'ذ','ט':'ظ','כ':'خ','ך':'خ','צ':'ض','ץ':'ض','ת':'ث','ע':'غ','ה':'ة','ס':'ش' };
function ja2ar(s){
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]; const nx = s[i + 1] || '';
    if (JA_MAP[c]) {
      const dotted = /['׳ַֿ̇ׄ]/.test(nx) && JA_DOT[c];
      if (dotted) { out += JA_DOT[c]; i++; while (/[֑-ׇ'׳]/.test(s[i + 1] || '')) i++; continue; }
      if (c === 'י' && !/[א-ת]/.test(nx) && i > 0 && /[א-ת]/.test(s[i - 1])) { out += 'ي'; continue; }
      out += JA_MAP[c];
    } else if (/[֑-ׇ]/.test(c)) { /* drop Hebrew vowel marks */ }
    else if (c === '״' || c === '׳') out += '';
    else out += c;
  }
  return out;
}
/** @param {Reader.Book} f */
function isJA(f){ return !!f && (/ערבית|ערבי|Peirush|arab/i.test(f.path) || f.ext === 'json'); }
function jaTransform(root){
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode);
  for (const n of nodes) { if (n.parentElement && n.parentElement.closest('.hw,.pg,.cn,th')) continue; n.nodeValue = ja2ar(n.nodeValue); }
}
/* printed page of the current place, for citations */
function pageOf(b, idx){ for (let i = idx; i >= 0; i--) { const m = String(b.E[i].html || '').match(/<span class="pg">\[עמ׳ ([^\]]+)\]<\/span>(?![\s\S]*<span class="pg">)/); if (m) return m[1]; } return null; }
/** @param {Reader.Book} f */
function citeOf(f, b, idx){
  // a book of the Torah's order (the Bible, the Talmud …): its known name and the place in letters (torahLoc, 34-clean-look.js)
  const tl = torahLoc(f, b, idx); if (tl) return (tl.label ? tl.label + ' ' : '') + tl.name + ' ' + tl.loc;
  const e = b.E[idx]; const ui = unitIndexOfEntry(b, idx); const u = b.units[ui]; const pg = pageOf(b, idx); return `${f.title}${u && u.title ? ', ' + u.title : ''}${e && e.ord && lineKey(b, e) ? ':' + heb(e.ord) : ''}${pg ? ', עמ׳ ' + pg : ''}`; }
/* research notebook */
function notebook(){ S.nb = S.nb || { cur: 'מחברת ראשית', books: { 'מחברת ראשית': [] } }; if (!S.nb.books[S.nb.cur]) S.nb.books[S.nb.cur] = []; return S.nb; }
function addClip(text, src){ const nb = notebook(); nb.books[nb.cur].push({ text, src, t: Date.now(), note: '' }); save(); toast('נוסף למחברת "' + nb.cur + '"'); }
function openNotebook(){
  const nb = notebook(); const clips = nb.books[nb.cur];
  const body = openPanel('מחברת מחקר', `<div class="row"><select id="nbSel" style="flex:1">${Object.keys(nb.books).map(k => `<option ${k === nb.cur ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select><button class="pbtn" id="nbNew">מחברת חדשה</button></div>
   <div class="notice">סמנו טקסט בכל ספר ← לחיצה ימנית ← "הוספה למחברת". כל קטע נשמר עם המקור המדויק (כולל עמוד הדפוס, אם יש). אפשר לכתוב הערה לכל קטע, לשנות סדר, ולייצא לוורד – המקורות יוצאים כהערות שוליים.</div>
   <div id="nbList">${clips.map((c, i) => `<div class="clip"><div class="clipsrc"><a data-go="${i}">${esc(c.src.cite)}</a><span><button class="pbtn" data-u="${i}">▲</button><button class="pbtn" data-d="${i}">▼</button><button class="pbtn" data-x="${i}">✕</button></span></div><div class="cliptxt">${esc(c.text)}</div><textarea data-n="${i}" placeholder="הערה / תרגום / ביאור…">${esc(c.note || '')}</textarea></div>`).join('') || '<div class="empty">המחברת ריקה</div>'}</div>
   <div class="row"><button class="pbtn pri" id="nbWord">ייצוא לוורד (עם הערות שוליים)</button><button class="pbtn" id="nbCopy">העתקת הכל</button><button class="pbtn" id="nbDel">מחיקת המחברת</button></div>`);
  $('#nbSel').onchange = e => { nb.cur = e.target.value; save(); openNotebook(); };
  $('#nbNew').onclick = async () => { const n = await okPrompt('שם המחברת (למשל: מהדורת תשובות הגאונים)', '', { title: 'מחברת חדשה', ok: 'יצירה' }); if (n) { nb.books[n] = nb.books[n] || []; nb.cur = n; save(); openNotebook(); } };
  $$('[data-n]', body).forEach(t => t.oninput = () => { clips[+t.dataset.n].note = t.value; save(); });
  $$('[data-u]', body).forEach(b => b.onclick = () => { const i = +b.dataset.u; if (i > 0) { [clips[i - 1], clips[i]] = [clips[i], clips[i - 1]]; save(); openNotebook(); } });
  $$('[data-d]', body).forEach(b => b.onclick = () => { const i = +b.dataset.d; if (i < clips.length - 1) { [clips[i + 1], clips[i]] = [clips[i], clips[i + 1]]; save(); openNotebook(); } });
  $$('[data-x]', body).forEach(b => b.onclick = () => { clips.splice(+b.dataset.x, 1); save(); openNotebook(); });
  $$('[data-go]', body).forEach(a => a.onclick = () => { const c = clips[+a.dataset.go]; go({ p: c.src.p, u: c.src.u, k: c.src.k }); });
  $('#nbCopy').onclick = () => navigator.clipboard.writeText(clips.map(c => `${c.text} (${c.src.cite})${c.note ? '\n' + c.note : ''}`).join('\n\n')).then(() => toast('הועתק'));
  $('#nbDel').onclick = async () => { if (Object.keys(nb.books).length > 1 && await okConfirm('למחוק את המחברת "' + nb.cur + '"?', { ok: 'מחיקה', danger: true })) { delete nb.books[nb.cur]; nb.cur = Object.keys(nb.books)[0]; save(); openNotebook(); } };
  $('#nbWord').onclick = () => {
    const fns = []; const paras = clips.map((c, i) => { fns.push(c.src.cite); return `<p style="text-align:justify">${esc(c.text)}<a style="mso-footnote-id:ftn${i + 1}" href="#_ftn${i + 1}" name="_ftnref${i + 1}"><span class="MsoFootnoteReference"><span style="mso-special-character:footnote">[${i + 1}]</span></span></a></p>${c.note ? `<p style="text-align:justify;color:#444">${esc(c.note)}</p>` : ''}`; });
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{font-family:David;font-size:13pt;direction:rtl}p{direction:rtl}</style></head><body dir="rtl"><h2>${esc(nb.cur)}</h2>${paras.join('')}<div style="mso-element:footnote-list"><hr align="right" width="33%">${fns.map((s, i) => `<div style="mso-element:footnote" id="ftn${i + 1}"><p class="MsoFootnoteText"><a style="mso-footnote-id:ftn${i + 1}" href="#_ftnref${i + 1}" name="_ftn${i + 1}"><span class="MsoFootnoteReference"><span style="mso-special-character:footnote">[${i + 1}]</span></span></a> ${esc(s)}.</p></div>`).join('')}</div></body></html>`;
    downloadBlob(html, nb.cur + '.doc');
  };
}
/* the dates and gematria (once a window here) are the tool חישובים, a tab of its own */

