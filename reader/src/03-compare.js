/* =====================================================================
   השוואת נוסחים – הבדלים מסומנים בצבע
   ===================================================================== */
function plainOfHtml(html){ return stripTags(String(html).replace(/^\s*\[[א-ת]{1,3}\]\s*/, '').replace(/<i class="footnote">[\s\S]*?<\/i>/g, '').replace(/<sup[\s\S]*?<\/sup>/g, '').replace(/<openabb>[\s\S]*?<\/openabb>/g, '').replace(/<censored>[\s\S]*?<\/censored>/g, '').replace(/<br\s*\/?>/gi, ' ')).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
function cmpNorm(w){
  let s = stripAllMarks(w).replace(/[^א-ת0-9]/g, '').replace(/[ךםןףץ]/g, c => FINAL[c]);
  if (S.cmpPlene && s.length > 2) s = s[0] + s.slice(1).replace(/[וי]/g, '');
  return s;
}
function diffWords(a, b){
  const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean);
  const na = A.map(w => S.cmpIgnore ? cmpNorm(w) : w), nb = B.map(w => S.cmpIgnore ? cmpNorm(w) : w);
  const n = A.length, m = B.length;
  if (n * m > 400000) return { a: A.map(esc).join(' '), b: B.map(esc).join(' '), same: false };
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = na[i] === nb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const oa = [], ob = []; let i = 0, j = 0, diff = 0;
  while (i < n && j < m) {
    if (na[i] === nb[j]) { oa.push(esc(A[i])); ob.push(esc(B[j])); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { oa.push(`<del>${esc(A[i])}</del>`); i++; diff++; }
    else { ob.push(`<ins>${esc(B[j])}</ins>`); j++; diff++; }
  }
  while (i < n) { oa.push(`<del>${esc(A[i++])}</del>`); diff++; }
  while (j < m) { ob.push(`<ins>${esc(B[j++])}</ins>`); diff++; }
  return { a: oa.join(' '), b: ob.join(' '), same: diff === 0 };
}
/** diffWords for many pairs at once (on the desktop in the engine: 46-synopsis-engine.js) */
async function diffWordsMany(pairs){ return pairs.map(([a, b]) => diffWords(a, b)); }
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

