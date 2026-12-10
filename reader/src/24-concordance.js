/* =====================================================================
   קונקורדנציה (KWIC) לתוצאות החיפוש
   ===================================================================== */
function drawKwic(){
  const main = $('#sMain'); if (!main || !SRCH.groups) return;
  const rows = []; for (const [c, g] of SRCH.groups) for (const [id, arr] of g) for (const r of arr) { const f = LIB.files[id]; const d = dateInfo(f); const plain = r.snip.replace(/<mark[^>]*>|<\/mark>/g, '\u0001').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'"); const parts = plain.split('\u0001'); if (parts.length < 3) continue; rows.push({ f, r, d, L: parts[0], K: parts[1], R: parts.slice(2).join(' ').replace(/\u0001/g, '') }); }
  const sort = S.kwicSort || 'date';
  rows.sort((a, b) => sort === 'date' ? chronoKey(a.f) - chronoKey(b.f) : sort === 'left' ? a.R.localeCompare(b.R, 'he') : sort === 'right' ? a.L.split(' ').reverse().join(' ').localeCompare(b.L.split(' ').reverse().join(' '), 'he') : a.f.title.localeCompare(b.f.title, 'he'));
  main.innerHTML = `<div class="row"><b>מיון:</b>${[['date','לפי סדר הדורות'],['book','לפי ספר'],['right','לפי ההקשר הקודם'],['left','לפי ההקשר הבא']].map(([k, t]) => `<button class="pbtn ${sort === k ? 'pri' : ''}" data-ks="${k}">${t}</button>`).join('')}</div><table class="kwic">${rows.slice(0, 3000).map(x => `<tr data-p="${esc(x.f.path)}" data-l="${x.r.i}"><td class="kb">${esc(x.f.title)}${x.d ? `<br><small class="dbadge">${esc(x.d.text)}</small>` : ''}</td><td class="kl">${esc(x.L.slice(-70))}</td><td class="kk">${esc(x.K)}</td><td class="kr">${esc(x.R.slice(0, 70))}</td></tr>`).join('')}</table>`;
  $$('[data-ks]', main).forEach(b => b.onclick = () => { S.kwicSort = b.dataset.ks; save(); drawKwic(); });
  $$('.kwic tr', main).forEach(tr => tr.onclick = () => go({ p: tr.dataset.p, l: tr.dataset.l }));
}

