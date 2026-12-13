/* =====================================================================
   מילון אישי (ערבית־יהודית ← עברית)
   ===================================================================== */
function glossary(){ S.gl = S.gl || {}; return S.gl; }
async function addGloss(word){
  const k = normW(word).replace(/^ו?אל/, ''); const g = glossary(); const cur = g[k] || {};
  const v = await okPrompt(`תרגום או משמעות של "${word}":`, cur.he || '', { title: 'המילון האישי', ok: 'שמירה' }); if (v == null) return;
  g[k] = { w: word, he: v, t: Date.now(), n: (cur.n || 0) + 1 }; save(); toast('נשמר במילון האישי');
}
function glossLookup(word){ const g = glossary(); const w = normW(word); return g[w] || g[w.replace(/^ו?אל/, '')] || g[w.replace(/^[ופבל]/, '').replace(/^אל/, '')] || null; }
function openGlossary(){
  const g = glossary(); const arr = Object.entries(g).sort((a, b) => a[1].w.localeCompare(b[1].w, 'he'));
  const body = openPanel('המילון האישי', `<div class="notice">מילים שתרגמתם נשמרות כאן. בטקסט ערבי, מעבר עכבר על מילה שבמילון מציג את תרגומה. הוספה: סימון מילה ← לחיצה ימנית ← "הוספה למילון האישי".</div><div class="row"><input id="glq" placeholder="חיפוש…" style="flex:1"></div><table class="links" id="glT">${arr.map(([k, v]) => `<tr data-s="${esc(norm(v.w + ' ' + v.he))}"><td><b>${esc(v.w)}</b></td><td>${esc(v.he)}</td><td><a data-x="${esc(k)}">✕</a></td></tr>`).join('') || '<tr><td class="empty">ריק</td></tr>'}</table><div class="row"><button class="pbtn" id="glExp">ייצוא (CSV)</button></div>`);
  $('#glq').oninput = e => { const q = norm(e.target.value); $$('#glT tr').forEach(r => r.style.display = !q || (r.dataset.s || '').includes(q) ? '' : 'none'); };
  $$('[data-x]', body).forEach(a => a.onclick = () => { delete g[a.dataset.x]; save(); openGlossary(); });
  $('#glExp').onclick = () => downloadBlob('﻿' + 'מילה,תרגום\n' + arr.map(([k, v]) => `"${v.w}","${(v.he || '').replace(/"/g, '""')}"`).join('\n'), 'מילון אישי.csv', 'text/csv');
}
document.addEventListener('mouseover', ev => {
  const el = ev.target; if (!el || !el.closest || !el.closest('.ja,.cboxb,.plain,.vtext,.bigverse')) return;
  if (!Object.keys(S.gl || {}).length) return;
  const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(ev.clientX, ev.clientY) : null; if (!r || r.startContainer.nodeType !== 3) return;
  const t = r.startContainer.nodeValue; let s = r.startOffset, e = r.startOffset; while (s > 0 && /[֐-׿'׳]/.test(t[s - 1])) s--; while (e < t.length && /[֐-׿'׳]/.test(t[e])) e++;
  const w = t.slice(s, e); if (w.length < 2) return; const g = glossLookup(w);
  if (g) { el.title = `${g.w}: ${g.he}`; }
});

