/* =====================================================================
   השוואת נוסחים – הבדלים מסומנים בצבע
   ===================================================================== */
function plainOfHtml(html){ return stripTags(String(html).replace(/^\s*\[[א-ת]{1,3}\]\s*/, '').replace(/<i class="footnote">[\s\S]*?<\/i>/g, '').replace(/<sup[\s\S]*?<\/sup>/g, '').replace(/<openabb>[\s\S]*?<\/openabb>/g, '').replace(/<censored>[\s\S]*?<\/censored>/g, '').replace(/<br\s*\/?>/gi, ' ')).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
/** two editions compared word by word: the engine (synopsis.rs diff_words; 46-synopsis-engine.js) */
async function diffWordsMany(pairs){ throw new Error('ההשוואה פועלת רק בתוכנה'); }
async function renderCmp(f, b, token){
  const content = $('#content');
  const u = b.units[ST.unit];
  const kids = childMetas(f);
  const opts = [{ id: f.id, label: f.title + ' (הטקסט הראשי)' }].concat(kids.map(k => ({ id: k.id, label: k.label })));
  if (S.cmpA == null || !opts.some(o => o.id === LIB.byPath.get(S.cmpA)?.id)) S.cmpA = f.path;
  if (S.cmpB == null || !opts.some(o => o.id === LIB.byPath.get(S.cmpB)?.id)) { const v = kids.find(k => k.role === 'version') || kids.find(k => k.role === 'trans') || kids[0]; S.cmpB = v ? v.path : f.path; }
  const sel = (id, cur) => `<select id="${id}">${opts.map(o => `<option value="${esc(LIB.files[o.id].path)}" ${LIB.files[o.id].path === cur ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
  content.innerHTML = `<div class="unit-h">השוואת נוסחים – ${esc(f.title)} ${esc(u.title || '')}</div>
    <div class="row" style="justify-content:center">${sel('cmpA', S.cmpA)} <b>⇄</b> ${sel('cmpB', S.cmpB)}
      <label class="chk"><input type="checkbox" id="cmpI" ${S.cmpIgnore ? 'checked' : ''}> התעלם מניקוד ופיסוק</label>
      <label class="chk"><input type="checkbox" id="cmpP" ${S.cmpPlene ? 'checked' : ''}> התעלם מכתיב מלא/חסר</label>
      <label class="chk"><input type="checkbox" id="cmpO" ${S.cmpOnly ? 'checked' : ''}> רק שורות עם הבדלים</label> <button class="pbtn" id="cmpSyn" title="כל הנוסחים והתרגומים זה מתחת לזה, מילה מול מילה">סינופסיס של כל הנוסחים</button></div>
    <div class="notice" style="text-align:center"><del>מחוק</del> = קיים רק בטור הימני · <ins>מודגש</ins> = קיים רק בטור השמאלי</div>
    <div id="cmpBody" class="loading">משווה…</div>`;
  const upd = () => { S.cmpA = $('#cmpA').value; S.cmpB = $('#cmpB').value; S.cmpIgnore = $('#cmpI').checked; S.cmpPlene = $('#cmpP').checked; S.cmpOnly = $('#cmpO').checked; save(); showBook(); };
  ['cmpA', 'cmpB', 'cmpI', 'cmpP', 'cmpO'].forEach(id => $('#' + id).onchange = upd);
  const textsFor = async (path) => {
    const m = new Map(); const id = LIB.byPath.get(path).id;
    if (id === f.id) { for (let i = u.start; i < u.end; i++) { const e = b.E[i]; const k = lineKey(b, e); if (k) m.set(k, plainOfHtml(e.html)); } return m; }
    const c = await loadBook(id);
    for (const bl of (await mapOntoReady(c, b)).get(u.val) || []) m.set(bl.key, (m.has(bl.key) ? m.get(bl.key) + ' ' : '') + bl.idx.map(i => plainOfHtml(c.E[i].html)).join(' '));
    return m;
  };
  const [TA, TB] = await Promise.all([textsFor(S.cmpA), textsFor(S.cmpB)]);
  if (token !== ST.loadingToken) return;
  const keys = [];
  for (let i = u.start; i < u.end; i++) { const k = lineKey(b, b.E[i]); if (k && !keys.includes(k)) keys.push(k); }
  for (const k of [...TA.keys(), ...TB.keys()]) if (!keys.includes(k)) keys.push(k);
  let rows = [], nd = 0;
  const diffs = await diffWordsMany(keys.map(k => [TA.get(k) || '', TB.get(k) || '']));
  if (token !== ST.loadingToken) return;
  for (const [ki, k] of keys.entries()) {
    const d = diffs[ki]; if (!d.same) nd++;
    if (S.cmpOnly && d.same) continue;
    const lab = k.includes('#') ? heb(+k.split('#')[1]) : '';
    rows.push(`<tr class="${d.same ? 'same' : ''}"><td class="cn">${lab}</td><td>${d.a || '<span class="empty">—</span>'}</td><td>${d.b || '<span class="empty">—</span>'}</td></tr>`);
  }
  $('#cmpBody').className = '';
  $('#cmpBody').innerHTML = `<div style="text-align:center;color:var(--muted);margin:6px">${nd} מתוך ${keys.length} שורות שונות</div><table class="cmp"><thead><tr><th></th><th>${esc(LIB.byPath.get(S.cmpA).label || LIB.byPath.get(S.cmpA).title)}</th><th>${esc(LIB.byPath.get(S.cmpB).label || LIB.byPath.get(S.cmpB).title)}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

