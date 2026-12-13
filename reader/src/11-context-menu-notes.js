/* =====================================================================
   תפריט הקשר, הדגשות והערות אישיות, מילון
   ===================================================================== */
function selInfo(){
  const sel = window.getSelection(); const text = sel ? sel.toString().trim() : '';
  if (!text) return null;
  const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
  const v = node && node.closest('[data-k]'); const box = node && node.closest('.cbox,.box');
  const vi = node && node.closest('[data-i]');
  return { text, k: v ? v.dataset.k : null, cid: box ? +box.dataset.cid : null, i: vi && !box ? +vi.dataset.i : null };
}
document.addEventListener('contextmenu', ev => {
  if (S.ctxmenu === false) return;
  const si = selInfo(); if (!si || !ev.target.closest('#view')) return;
  ev.preventDefault(); showCtx(ev.clientX, ev.clientY, si);
});
let showCtx; // set in 56-context.js
document.addEventListener('mousedown', ev => { if (!ev.target.closest('#ctx')) $('#ctx').style.display = 'none'; });
function userMarks(path, k){ return ((S.notes || {})[path] || {})[k] || []; }
function addUserMark(path, k, m){ S.notes = S.notes || {}; S.notes[path] = S.notes[path] || {}; (S.notes[path][k] = S.notes[path][k] || []).push(Object.assign({ t: Date.now() }, m)); save(); }
function editNote(path, k, quote){
  const cur = userMarks(path, k).find(x => x.note != null);
  const body = openPanel('הערה אישית', `<div class="notice">${quote ? esc(quote) : ''}</div><textarea id="noteT" style="width:100%;height:160px;font-size:15px;font-family:var(--cfont)">${esc(cur ? cur.note : '')}</textarea><div class="row"><button class="pbtn pri" id="noteS">שמירה</button>${cur ? '<button class="pbtn" id="noteD">מחיקה</button>' : ''}</div>`);
  $('#noteT').focus();
  $('#noteS').onclick = () => { const t = $('#noteT').value.trim(); if (cur) { cur.note = t; cur.t = Date.now(); save(); } else if (t) addUserMark(path, k, { note: t, quote }); closePanel(); rerender(); };
  if ($('#noteD')) $('#noteD').onclick = () => { S.notes[path][k] = S.notes[path][k].filter(x => x !== cur); save(); closePanel(); rerender(); };
}
function decorateUser(f){
  const marks = (S.notes || {})[f.path]; if (!marks) return;
  $$('#content [data-k]').forEach(v => {
    const list = marks[v.dataset.k]; if (!list || !list.length || v.dataset.dec) return; v.dataset.dec = 1;
    for (const m of list) if (m.text) { const before = $$('mark', v).length; highlightIn(v, { text: m.text, opts: { ignoreMarks: true } }); $$('mark', v).slice(before).forEach(x => { x.className = 'uhl'; x.style.background = m.color; x.title = 'הדגשה אישית (לחיצה ימנית למחיקה)'; x.oncontextmenu = async ev => { ev.preventDefault(); ev.stopPropagation(); if (await okConfirm('למחוק את ההדגשה?', { ok: 'מחיקה', danger: true })) { S.notes[f.path][v.dataset.k] = list.filter(y => y !== m); save(); rerender(); } }; }); }
    const n = list.find(m => m.note);
    if (n) { const ic = document.createElement('span'); ic.className = 'noteic'; ic.innerHTML = ICON('note'); ic.title = n.note; ic.onclick = ev => { ev.stopPropagation(); editNote(f.path, v.dataset.k, n.quote); }; v.appendChild(ic); }
  });
}
/* dictionary: entries of the dictionary books in the library (bold head-words) */
const DICT = { ready: false, map: new Map(), books: [] };
async function buildDict(){
  if (DICT.ready) return;
  DICT.books = LIB.files.filter(f => f.supported && f.ext === 'txt' && f.dirs.concat([f.title]).some(d => /מילון|מילונים|ערוך|שרשים|השרשים|מחברת|לקסיקון|אוצר המלים|אוצר הלשון/.test(d)));
  let n = 0;
  for (const f of DICT.books) {
    n++; if (n % 3 === 0) { toast(`מכין מילון… ${n}/${DICT.books.length}`); await sleep(0); }
    let text; try { text = await getBookText(f); } catch(e) { continue; }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i];
      let m = L.match(/^\s*(?:<[^>]+>\s*)*<b>([^<]{1,40})<\/b>/) || L.match(/^\s*<h[3-6][^>]*>([^<]{1,40})<\/h[3-6]>/);
      if (!m) continue;
      const head = stripAllMarks(m[1]).replace(/["'׳״.,:;–\-()\[\]]/g, ' ').trim().split(/\s+/)[0];
      if (!head || head.length < 2) continue;
      const key = head.replace(/[ךםןףץ]/g, c => FINAL[c]);
      if (!DICT.map.has(key)) DICT.map.set(key, []);
      const arr = DICT.map.get(key); if (arr.length < 30) arr.push([f.id, i]);
    }
  }
  DICT.ready = true;
}
async function openDict(word){
  const w0 = stripAllMarks(word).replace(/["'׳״.,:;–\-()\[\]?!]/g, ' ').trim().split(/\s+/)[0] || '';
  const body = openPanel('מילון – ' + w0, `<div id="dictb" class="loading">מחפש…</div>`);
  await buildDict();
  if (!DICT.books.length) { $('#dictb').innerHTML = '<div class="empty">לא נמצאו בספרייה ספרי מילון (ספרים בתיקייה ששמה כולל "מילון", "ערוך", "שרשים" וכו׳).</div>'; return; }
  const W = w0.replace(/[ךםןףץ]/g, c => FINAL[c]);
  const cands = [W]; let x = W; for (let i = 0; i < 3 && x.length > 2 && PFX.test(x); i++) { x = x.slice(1); cands.push(x); }
  const extra = []; for (const c of cands.slice()) { if (c.length > 3 && /[הת]$/.test(c)) extra.push(c.slice(0, -1)); if (c.length > 3 && /(ים|ות|ימ)$/.test(c)) extra.push(c.slice(0, -2)); extra.push(c.replace(/[וי]/g, '')); }
  const seen = new Set(); const hits = [];
  for (const c of cands.concat(extra)) for (const k of [c, c.replace(/[וי]/g, '')]) { const arr = DICT.map.get(k); if (arr) for (const h of arr) { const id = h.join('|'); if (!seen.has(id)) { seen.add(id); hits.push(h); } } }
  if (!$('#dictb')) return;
  if (!hits.length) { $('#dictb').innerHTML = `<div class="empty">לא נמצא ערך ל"${esc(w0)}" ב־${DICT.books.length} ספרי המילון.</div>`; return; }
  const out = [];
  for (const [id, raw] of hits.slice(0, 25)) { const f = LIB.files[id]; const lines = (await getBookText(f)).split(/\r?\n/); let t = lines[raw]; for (let j = raw + 1; j < Math.min(lines.length, raw + 4) && t.length < 600; j++) { if (/^\s*(<[^>]+>\s*)*<b>/.test(lines[j]) || /^<h/.test(lines[j])) break; t += ' ' + lines[j]; } out.push(`<div class="vc"><div class="who"><span>${esc(f.title)}</span><a href="#" data-p="${esc(f.path)}" data-l="${raw}">פתח ↗</a></div>${render(t.length > 900 ? t.slice(0, 900) + '…' : t, { links: false })}</div>`); }
  $('#dictb').className = 'vcpanel'; $('#dictb').innerHTML = out.join('');
  $$('#dictb [data-p]').forEach(a => a.onclick = ev => { ev.preventDefault(); go({ p: a.dataset.p, l: a.dataset.l }); });
}
document.addEventListener('dblclick', ev => { if (!S.dictClick || !ev.target.closest('#content')) return; const s = window.getSelection().toString().trim(); if (s && s.length < 30) openDict(s); });
/* box "more" menu */
function boxMenu(btn, k, b){
  const m = $('#ctx'); m.className = ''; const r = btn.getBoundingClientRect();
  m.innerHTML = `<div class="ctxh">${esc(k.label)}</div><a data-a="about">ℹ אודות הספר</a><a data-a="open">↗ פתח את הספר במקום זה</a><a data-a="search">חיפוש בספר הזה</a><a data-a="copy">העתק את הפירוש</a><a data-a="link">תיקון קישור</a><a data-a="only">הצג רק מפרש זה</a><a data-a="bib">פרטי מהדורה וציטוט</a>`;
  m.style.display = 'block'; m.style.left = Math.max(5, r.left - 180) + 'px'; m.style.top = (r.bottom + 4) + 'px';
  m.onclick = ev => { const a = ev.target.dataset.a; if (!a) return; m.style.display = 'none';
    if (a === 'open') openChildAt(k.id, b);
    else if (a === 'about') openAbout(k);
    else if (a === 'search') { go({ p: k.path, m: 'plain' }); setTimeout(() => openSearch('book'), 600); }
    else if (a === 'copy') { const box = $(`.cbox[data-cid="${k.id}"] .cboxb`); navigator.clipboard.writeText(box ? box.innerText : '').then(() => toast('הועתק')); }
    else if (a === 'link') { openLinks(); setTimeout(() => { $('#lkq').value = k.title; $('#lkq').oninput(); }, 50); }
    else if (a === 'bib') openBiblio(k);
    else if (a === 'only') { const f = LIB.files[ST.bookId]; S.sel[corpusOf(f)] = [norm(k.label)]; save(); rerender(); }
  };
}
async function openAbout(k){
  let head = ''; try { const t = await getBookText(k); head = t.split(/\r?\n/).filter(l => l.trim() && !/^<h1/.test(l)).slice(0, 6).map(l => render(l, { links: false })).join('<br>'); } catch(e) {}
  openPanel('אודות – ' + k.label, `<table class="links"><tr><td>שם הספר</td><td>${esc(k.title)}</td></tr><tr><td>מיקום</td><td>${esc(k.path)}</td></tr><tr><td>גודל</td><td>${Math.round((k.size || 0) / 1024).toLocaleString()} KB</td></tr><tr><td>סוג</td><td>${k.role === 'version' ? 'נוסח מקביל' : k.role === 'trans' ? 'תרגום' : 'פירוש'}</td></tr><tr><td>על</td><td>${k.target != null ? esc(LIB.files[k.target].title) : '—'}</td></tr></table><h4>תחילת הספר</h4><div class="vcpanel" style="font-family:var(--cfont)">${head}</div>`);
}
/* footnotes collected at the bottom of each box / verse */
function footnotesToBottom(root){
  if (S.fnMode !== 'bottom') return;
  $$('.cboxb, .bigverse, .vtext, .plain', root).forEach(c => {
    const fns = $$('i.footnote', c); if (!fns.length) return;
    const list = document.createElement('div'); list.className = 'fnlist';
    fns.forEach((f, i) => { const mk = f.previousElementSibling; const n = mk && mk.matches('sup.footnote-marker') ? mk.textContent : String(i + 1); list.insertAdjacentHTML('beforeend', `<div><b>${esc(n)}</b> ${f.innerHTML}</div>`); });
    c.appendChild(list);
  });
}

const SITE = '@@APP_SITE@@';
const LOGO_SRC = 'brand/eshkolot.webp'; // the program's logo (ui/public/brand)
const LOGO_IMG = (h) => LOGO_SRC ? `<img src="${LOGO_SRC}" alt="@@APP_NAME@@" style="height:${h};width:auto">` : `<svg viewBox="0 0 64 64" style="height:${h};width:${h}"><circle cx="32" cy="32" r="31" fill="#3a2a1f"/><path d="M10 50 L32 14 L54 50 Z" fill="none" stroke="#d9b679" stroke-width="4" stroke-linejoin="round"/><path d="M32 14 L32 50" stroke="#d9b679" stroke-width="3"/><path d="M25 50 Q32 35 39 50" fill="#d9b679"/></svg>`;
