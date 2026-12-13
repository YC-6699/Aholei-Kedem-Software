import { MODE, HOST } from './frame.js';
import './style.css';
import { call, pickFolder, pickSaveFile, isApp } from './api.js';
import { showPreview, clearPreview, previewNav, renderPdfPages } from './preview.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmtDate = (t) => (t ? new Date(t * 1000).toLocaleDateString('he-IL') : '');
const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const baseName = (p) => p.split(/[\\/]/).pop();
const dirName = (p) => p.split(/[\\/]/).slice(0, -1).join(p.includes('\\') ? '\\' : '/');

const TYPES = [
  { id: 'pdf', label: 'PDF', exts: ['pdf'] },
  { id: 'word', label: 'Word', exts: ['docx', 'doc'] },
  { id: 'rtf', label: 'RTF / ODT', exts: ['rtf', 'odt'] },
  { id: 'txt', label: 'טקסט', exts: ['txt', 'md'] },
];

const S = {
  settings: null,
  res: null, // last search result
  hits: [],
  sel: -1,
  opts: null,
  loadingMore: false,
  favs: new Set(),
  types: new Set(),
  roots: new Set(),
  seq: 0,
  ocr: { running: false, stop: false },
};

function toast(msg, ms = 3500) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), ms);
}
async function safe(p) {
  try { return await p; } catch (e) { toast(String(e.message || e), 6000); return null; }
}

// ---------------------------------------------------------------- appearance
function applyUi() {
  const ui = S.settings?.ui || {};
  // the colors follow the theme chosen in the reader (same storage); the old dark switch is the fallback
  let theme = null, font = '';
  try { const r = JSON.parse(localStorage.getItem('ohalei-kedem') || '{}'); theme = r.theme || null; font = r.font || ''; } catch (e) {}
  document.documentElement.dataset.theme = theme || (ui.dark ? 'dark' : 'light');
  // the text of the books in the previews: the font chosen in the reader for the books
  if (font) document.documentElement.style.setProperty('--text', `"${font.replace(/"/g, '')}", "Noto Serif Hebrew", serif`);
  else document.documentElement.style.removeProperty('--text');
  document.documentElement.style.setProperty('--fs', (ui.fontSize || 15) + 'px');
  if (ui.split) document.documentElement.style.setProperty('--split', ui.split + 'px');
}
// a theme changed in the reader window applies here at once
window.addEventListener('storage', (e) => { if (e.key === 'ohalei-kedem' && S.settings) applyUi(); });
// the reader's settings changed the engine's settings of this search (folders, prefixes, font size, OCR)
window.addEventListener('storage', async (e) => {
  if (e.key !== 'ok-files-rev' || !S.settings) return;
  const st = await call('settings', {}).catch(() => null); if (!st) return;
  S.settings = st; S.settings.ui = st.ui && typeof st.ui === 'object' ? st.ui : {};
  applyUi(); $('#oPfx').checked = S.settings.prefixes !== false; drawFilters();
});
async function saveUi(patch) {
  S.settings.ui = Object.assign({}, S.settings.ui || {}, patch);
  applyUi();
  S.settings = await call('save_settings', { settings: S.settings });
}

// ---------------------------------------------------------------- filters
function drawFilters() {
  const roots = S.settings.roots || [];
  $('#fRoots').innerHTML = roots.length > 1 ? roots.map((r) => `<button class="chip ${S.roots.has(r.path) ? 'on' : ''}" data-root="${esc(r.path)}" title="${esc(r.path)}">${esc(r.name)}</button>`).join('') : '';
  $('#fTypes').innerHTML = TYPES.map((t) => `<button class="chip ${S.types.has(t.id) ? 'on' : ''}" data-type="${t.id}">${t.label}</button>`).join('');
  $$('[data-root]').forEach((b) => (b.onclick = () => { S.roots.has(b.dataset.root) ? S.roots.delete(b.dataset.root) : S.roots.add(b.dataset.root); drawFilters(); search(); }));
  $$('[data-type]').forEach((b) => (b.onclick = () => { S.types.has(b.dataset.type) ? S.types.delete(b.dataset.type) : S.types.add(b.dataset.type); drawFilters(); search(); }));
}
function currentOpts() {
  const day = (v, end) => (v ? Math.floor(new Date(v + (end ? 'T23:59:59' : 'T00:00:00')).getTime() / 1000) : null);
  return {
    q: $('#q').value,
    prefixes: $('#oPfx').checked,
    near: $('#oNear').checked ? Math.max(1, +$('#oNearN').value || 5) : null,
    sort: $('#oSort').value,
    roots: [...S.roots],
    exts: [...S.types].flatMap((id) => TYPES.find((t) => t.id === id).exts),
    from: day($('#fFrom').value),
    to: day($('#fTo').value, true),
  };
}

// ---------------------------------------------------------------- search
let typingTimer = null;
function scheduleSearch() {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(search, 250);
}
async function search(more = false) {
  const o = currentOpts();
  if (!o.q.trim()) {
    S.res = null; S.hits = []; S.sel = -1;
    drawResults();
    return;
  }
  const seq = ++S.seq;
  const offset = more ? S.hits.length : 0;
  const r = await safe(call('search', { ...o, offset, limit: 50 }));
  if (!r || seq !== S.seq) return;
  S.opts = o;
  if (more) S.hits = S.hits.concat(r.hits);
  else { S.hits = r.hits; S.sel = -1; }
  S.res = r;
  drawResults(more);
  if (!more && S.hits.length && $('#rlist').matches(':focus-within') === false) select(0, false);
}
function addHistory() {
  const o = currentOpts();
  if (o.q.trim()) call('history_add', { q: o.q.trim(), opts: o }).catch(() => {});
}

function hitHtml(h, i) {
  const st = h.status === 'scanned' ? '<span class="badge">סרוק</span>' : h.status === 'toobig' ? '<span class="badge">גדול מדי</span>' : h.status.startsWith('error') ? `<span class="badge err" title="${esc(h.status)}">לא נקרא</span>` : '';
  const root = (S.settings.roots.find((r) => r.path === h.root) || {}).name || '';
  return `<div class="hit ${i === S.sel ? 'sel' : ''}" role="option" data-i="${i}" aria-selected="${i === S.sel}">
    <div class="hname"><span class="ext e-${esc(h.ext)}">${esc(h.ext.toUpperCase())}</span><span class="nm">${esc(h.name)}</span>${st}${S.favs.has(h.path) ? '<span class="fav">★</span>' : ''}</div>
    <div class="hdir">${esc(root)}${h.dir ? ' › ' + esc(h.dir.replace(/[\\/]/g, ' › ')) : ''} · ${fmtDate(h.mtime)} · ${fmtSize(h.size)}${h.matches ? ` · ${h.matches.toLocaleString()} מופעים` : ''}</div>
    <div class="hsnip">${h.snippet}</div></div>`;
}
function drawResults(more = false) {
  const head = $('#rhead'), list = $('#rlist');
  if (!S.res) {
    head.innerHTML = '';
    list.innerHTML = S.settings.roots.length ? `<div class="empty">הקלידו מילה לחיפוש. ${helpLine()}</div>` : '';
    return;
  }
  const r = S.res;
  head.innerHTML = r.error ? `<span class="err">${esc(r.error)}</span>` : `<b>${r.total.toLocaleString()}</b> קבצים · ${r.took_ms} אלפיות שנייה${r.prefixes ? '' : ' · בלי תחיליות'}`;
  if (more) list.insertAdjacentHTML('beforeend', S.hits.slice(list.querySelectorAll('.hit').length).map((h, k) => hitHtml(h, list.querySelectorAll('.hit').length + k)).join(''));
  else list.innerHTML = S.hits.map(hitHtml).join('') || '<div class="empty">לא נמצאו תוצאות. אפשר לנסות בלי סינון, או עם כוכבית בסוף מילה (למשל מילה*).</div>';
  list.scrollTop = more ? list.scrollTop : 0;
}
const helpLine = () => 'מילים רגילות – כולן; <code>"ביטוי מדויק"</code>; <code>א OR ב</code>; <code>-מילה</code> בלי; <code>א NEAR/5 ב</code> בקרבה; <code>מיל*</code> כל סיומת.';

function select(i, focusList = true) {
  if (i < 0 || i >= S.hits.length) return;
  if (S.sel !== i && i >= 0 && focusList) addHistory();
  S.sel = i;
  $$('#rlist .hit').forEach((el) => { const on = +el.dataset.i === i; el.classList.toggle('sel', on); el.setAttribute('aria-selected', on); if (on) el.scrollIntoView({ block: 'nearest' }); });
  if (focusList) $('#rlist').focus({ preventScroll: true });
  if (MODE === 'pane') return;
  openPreview(S.hits[i]);
}
// pane: the file opens in a tab of the reader, with the search's words marked
function openInTab(h, ev) {
  if (!h || !HOST || !HOST.okFileTab) return;
  addHistory();
  const o = S.opts || currentOpts();
  HOST.okFileTab({ path: h.path, name: h.name, q: o.q, pfx: o.prefixes ? 1 : 0, near: o.near || '' }, ev);
}

let pvHit = null;
async function openPreview(h) {
  pvHit = h;
  $('#pvtitle').innerHTML = `<b>${esc(h.name)}</b><small>${esc(dirName(h.path))}</small>`;
  $('#pCount').textContent = '…';
  $('#pWord').hidden = !['doc', 'docx', 'rtf', 'odt', 'txt'].includes(h.ext) || !S.hasWord;
  $('#pFav').textContent = S.favs.has(h.path) ? '★' : '☆';
  $('#preview').classList.add('has');
  await showPreview($('#pvbody'), h, S.res ? { ...S.res, q: S.opts?.q || $('#q').value } : { highlight: {}, prefixes: true, q: '' }, (cur, tot) => { $('#pCount').textContent = tot ? `${cur || 0}/${tot}` : '0'; });
}

// ---------------------------------------------------------------- actions on the open file
async function act(what, h = pvHit) {
  if (!h) return;
  if (what === 'copy') {
    try { await navigator.clipboard.writeText(h.path); toast('הנתיב הועתק'); } catch { prompt('הנתיב:', h.path); }
    return;
  }
  if (what === 'reader') {
    if (HOST && HOST.__deskOpenPath) { HOST.__deskOpenPath(h.path); return; }
    try { await window.__TAURI_INTERNALS__.invoke('open_in_reader', { path: h.path }); } catch (e) { toast(String(e)); }
    return;
  }
  if (what === 'fav') {
    const on = !S.favs.has(h.path);
    await safe(call('touch', { which: 'favorites', path: h.path, on }));
    on ? S.favs.add(h.path) : S.favs.delete(h.path);
    $('#pFav').textContent = on ? '★' : '☆';
    toast(on ? 'נוסף למועדפים' : 'הוסר מהמועדפים');
    drawResults();
    return;
  }
  addHistory();
  const cmd = { open: 'open', word: 'open_word', reveal: 'reveal' }[what];
  if (await safe(call(cmd, { path: h.path })) !== null && what !== 'reveal') call('touch', { which: 'recent', path: h.path, on: true }).catch(() => {});
}

// ---------------------------------------------------------------- drawers: history, favourites, recent, settings
// inside the reader, every setting is in the reader's settings (הגדרות ← חיפוש בקבצים): the gear only opens them there
const readerSettings = (() => { try { return window.parent !== window && typeof window.parent.openSettings === 'function' ? window.parent.openSettings : null; } catch (e) { return null; } })();
async function openDrawer(which) {
  if (which === 'settings' && readerSettings) { closeDrawer(); readerSettings(['files']); return; }
  const d = $('#drawer');
  d.hidden = false;
  d.dataset.which = which;
  const titles = { history: 'היסטוריית חיפושים', favorites: 'מועדפים', recent: 'קבצים אחרונים', settings: 'הגדרות', help: 'תחביר החיפוש' };
  $('#dTitle').textContent = titles[which];
  const body = $('#dBody');
  if (which === 'settings') return drawSettings(body);
  if (which === 'help') {
    body.innerHTML = `<table class="help">
      <tr><td><code>שבת קודש</code></td><td>קבצים שיש בהם את כל המילים</td></tr>
      <tr><td><code>"שבת קודש"</code></td><td>ביטוי מדויק</td></tr>
      <tr><td><code>"רב סעדיה"~3</code></td><td>המילים בקרבה של עד 3 מילים, לפי הסדר</td></tr>
      <tr><td><code>רב NEAR/5 גאון</code></td><td>בקרבה של עד 5 מילים, בכל סדר</td></tr>
      <tr><td><code>שבת OR חג</code> / <code>שבת או חג</code></td><td>אחת מהן</td></tr>
      <tr><td><code>תפילה -ברכות</code> / <code>NOT</code></td><td>בלי המילה</td></tr>
      <tr><td><code>(שבת OR חג) תפילה</code></td><td>קיבוץ בסוגריים</td></tr>
      <tr><td><code>החילוק*</code></td><td>כל המילים שמתחילות כך</td></tr></table>
      <p>ניקוד וטעמים, גרשיים (" ״ ' ׳) ואותיות סופיות לא משנים. "כולל תחיליות" מוצא גם ושבת, בשבת, כשהשבת וכו'.</p>
      <h3>קיצורי מקלדת</h3><table class="help">
      <tr><td>Ctrl+F</td><td>לתיבת החיפוש</td></tr><tr><td>↑ ↓</td><td>מעבר בין התוצאות</td></tr>
      <tr><td>Enter</td><td>פתיחת הקובץ</td></tr><tr><td>Ctrl+Enter</td><td>פתיחה ב-Word</td></tr>
      <tr><td>F3 / Shift+F3</td><td>המופע הבא / הקודם בתצוגה</td></tr><tr><td>Esc</td><td>ניקוי החיפוש</td></tr>
      <tr><td>Ctrl+ +/−</td><td>הגדלת / הקטנת הגופן</td></tr></table>`;
    return;
  }
  const list = (await safe(call('list', { which }))) || [];
  if (which === 'history') {
    body.innerHTML = (list.length ? `<button class="ghost small" id="dClear">ניקוי ההיסטוריה</button>` : '') + (list.map((h, i) => `<div class="ditem" data-h="${i}"><b>${esc(h.q)}</b><small>${fmtDate(h.t)}</small></div>`).join('') || '<div class="empty">אין עדיין חיפושים</div>');
    $$('[data-h]', body).forEach((el) => (el.onclick = () => { const h = list[+el.dataset.h]; $('#q').value = h.q; if (h.opts) { $('#oPfx').checked = h.opts.prefixes !== false; $('#oSort').value = h.opts.sort || 'rel'; } closeDrawer(); search(); }));
  } else {
    body.innerHTML = (list.length ? `<button class="ghost small" id="dClear">ניקוי הרשימה</button>` : '') + (list.map((h, i) => `<div class="ditem" data-f="${i}"><b>${esc(baseName(h.path))}</b><small>${esc(dirName(h.path))}</small></div>`).join('') || `<div class="empty">${which === 'favorites' ? 'אין מועדפים. אפשר לסמן ☆ בתצוגה של קובץ.' : 'עוד לא נפתחו קבצים'}</div>`);
    $$('[data-f]', body).forEach((el) => (el.onclick = async () => {
      const p = list[+el.dataset.f].path;
      const info = (await safe(call('info', { path: p }))) || {};
      const ext = (p.split('.').pop() || '').toLowerCase();
      const hit = { path: p, name: baseName(p), ext, status: info.status || 'ok', root: info.root || '', dir: '', mtime: info.mtime || 0, size: info.size || 0 };
      if (MODE === 'pane') { closeDrawer(); openInTab(hit); } else openPreview(hit);
    }));
  }
  if ($('#dClear')) $('#dClear').onclick = async () => { await safe(call('clear', { which })); openDrawer(which); };
}
function closeDrawer() { $('#drawer').hidden = true; }

async function drawSettings(body) {
  const st = S.settings;
  const stats = (await safe(call('stats', {}))) || { by_root: [] };
  const per = (root) => stats.by_root.filter((x) => x.root === root).reduce((a, x) => a + x.n, 0);
  const scanned = stats.by_root.filter((x) => x.status === 'scanned').reduce((a, x) => a + x.n, 0);
  const ocrAv = (await safe(call('ocr_available', {}))) || {};
  body.innerHTML = `
    <h3>תיקיות לחיפוש</h3>
    <div class="roots">${st.roots.map((r, i) => `<div class="root"><div><b>${esc(r.name)}</b><small>${esc(r.path)} · ${per(r.path).toLocaleString()} קבצים</small></div><button class="ghost small" data-rm="${i}" title="הסרת התיקייה מהחיפוש (הקבצים עצמם לא נמחקים)">הסרה</button></div>`).join('') || '<div class="empty">עוד לא נבחרו תיקיות</div>'}</div>
    <div class="row"><button id="sAdd">הוספת תיקייה</button><button id="sScan" class="ghost">⟳ סריקה עכשיו</button><button id="sRebuild" class="ghost">בנייה מחדש מאפס</button></div>
    <label class="chk"><input type="checkbox" id="sWatch" ${st.watch ? 'checked' : ''}> מעקב אוטומטי אחרי שינויים בתיקיות</label>
    <h3>תצוגה</h3>
    <div style="font-size:.9em;color:var(--muted)">ערכת הצבעים נקבעת בהגדרות התצוגה של חלון הקריאה.</div>
    <label>גודל גופן <input type="range" id="sFont" min="12" max="22" value="${st.ui?.fontSize || 15}"> <span id="sFontV">${st.ui?.fontSize || 15}</span></label>
    <label class="chk"><input type="checkbox" id="sPfx" ${st.prefixes ? 'checked' : ''}> ברירת מחדל: חיפוש כולל תחיליות</label>
    <h3>זיהוי טקסט בקבצים סרוקים (OCR)</h3>
    <label class="chk"><input type="checkbox" id="sOcr" ${st.ocr ? 'checked' : ''}> להפעיל זיהוי טקסט (כבוי כברירת מחדל)</label>
    <p class="note">${ocrAv.engine ? (ocrAv.hebrew ? 'רכיב זיהוי הטקסט בעברית של Windows מותקן.' : 'כדי לזהות עברית צריך להוסיף ל-Windows את השפה עברית: הגדרות ← זמן ושפה ← שפה ← הוספת שפה ← עברית.') : 'זמין בגרסת Windows של התוכנה.'} יש ${scanned.toLocaleString()} קבצים סרוקים באינדקס. הזיהוי איטי (כמה שניות לעמוד) ורץ ברקע.</p>
    <div class="row"><button id="sOcrRun" class="ghost" ${st.ocr && ocrAv.hebrew && scanned ? '' : 'disabled'}>${S.ocr.running ? 'עצירת הזיהוי' : 'זיהוי טקסט בקבצים הסרוקים'}</button></div>
    <h3>עזרה</h3><button class="ghost" id="sHelp">תחביר החיפוש וקיצורי מקלדת</button>
    <p class="note">הנתונים של התוכנה (האינדקס וההגדרות) נשמרים במחשב בלבד. התוכנה רק קוראת את הקבצים – היא לא משנה, לא מוחקת ולא מזיזה אותם.</p>`;
  const saveSt = async () => { S.settings = await call('save_settings', { settings: S.settings }); drawFilters(); };
  $('#sAdd').onclick = async () => {
    const p = await pickFolder();
    if (!p) return;
    if (S.settings.roots.some((r) => r.path === p)) return toast('התיקייה כבר ברשימה');
    S.settings.roots.push({ path: p, name: '' });
    await safe(saveSt());
    toast('התיקייה נוספה – האינדוקס מתחיל ברקע');
    drawSettings(body);
  };
  $$('[data-rm]', body).forEach((b) => (b.onclick = async () => {
    const r = S.settings.roots[+b.dataset.rm];
    if (!confirm(`להסיר את "${r.name}" מהחיפוש?\nהקבצים במחשב לא יימחקו.`)) return;
    S.settings.roots.splice(+b.dataset.rm, 1);
    S.roots.delete(r.path);
    await safe(saveSt());
    drawSettings(body);
  }));
  $('#sScan').onclick = () => { call('scan', {}); toast('סריקה התחילה'); };
  $('#sRebuild').onclick = async () => { if (confirm('לבנות את האינדקס מחדש מאפס? זה עלול לקחת זמן.')) { await safe(call('rebuild', {})); toast('הבנייה מחדש התחילה'); } };
  $('#sWatch').onchange = (e) => { S.settings.watch = e.target.checked; saveSt(); };
  $('#sFont').oninput = (e) => { $('#sFontV').textContent = e.target.value; document.documentElement.style.setProperty('--fs', e.target.value + 'px'); };
  $('#sFont').onchange = (e) => saveUi({ fontSize: +e.target.value });
  $('#sPfx').onchange = (e) => { S.settings.prefixes = e.target.checked; $('#oPfx').checked = e.target.checked; saveSt(); };
  $('#sOcr').onchange = async (e) => { S.settings.ocr = e.target.checked; await saveSt(); drawSettings(body); };
  $('#sOcrRun').onclick = () => { S.ocr.running ? (S.ocr.stop = true) : runOcr(); setTimeout(() => drawSettings(body), 300); };
  $('#sHelp').onclick = () => openDrawer('help');
}

// ---------------------------------------------------------------- OCR (optional, Windows only)
// started from the reader's settings (הגדרות ← חיפוש בקבצים)
window.__okRunOcr = () => { if (!S.ocr.running) runOcr(); };
async function runOcr() {
  const files = (await safe(call('scanned', {}))) || [];
  if (!files.length) return toast('אין קבצים סרוקים');
  S.ocr = { running: true, stop: false, file: '', n: 0, total: files.length };
  for (const path of files) {
    if (S.ocr.stop) break;
    S.ocr.file = baseName(path);
    S.ocr.n++;
    const pages = [];
    try {
      await renderPdfPages(path, async (p, n, png) => {
        S.ocr.page = `${p}/${n}`;
        const t = await call('ocr_image', { png });
        pages.push(`\f[עמוד ${p}]\n` + t);
      }, () => S.ocr.stop);
      if (!S.ocr.stop) await call('set_text', { path, text: pages.join('\n'), status: 'ocr' });
    } catch (e) {
      toast('זיהוי טקסט נכשל ב-' + baseName(path) + ': ' + (e.message || e), 6000);
    }
  }
  S.ocr.running = false;
  toast(S.ocr.stop ? 'זיהוי הטקסט נעצר' : 'זיהוי הטקסט הסתיים');
}

// ---------------------------------------------------------------- status bar
async function pollStatus() {
  const p = await call('status', {}).catch(() => null);
  if (p) {
    const bar = $('#sBar > div');
    if (S.ocr.running) {
      $('#sText').textContent = `זיהוי טקסט (OCR): קובץ ${S.ocr.n}/${S.ocr.total} – ${S.ocr.file} · עמוד ${S.ocr.page || ''}`;
      bar.style.width = (100 * S.ocr.n / S.ocr.total) + '%';
      $('#sStop').hidden = false;
    } else if (p.running) {
      const pct = p.total ? (100 * p.done / p.total) : 5;
      bar.style.width = pct + '%';
      $('#sText').textContent = `${p.phase}${p.total ? ` ${p.done.toLocaleString()}/${p.total.toLocaleString()}` : ''}${p.current ? ' · ' + p.current : ''}`;
      $('#sStop').hidden = false;
    } else {
      bar.style.width = '0';
      $('#sText').textContent = `${p.indexed_files.toLocaleString()} קבצים באינדקס${p.phase ? ' · ' + p.phase : ''}${p.errors ? ` · ${p.errors} קבצים לא נקראו` : ''}`;
      $('#sStop').hidden = true;
      if (S.wasRunning && S.res) search(); // fresh results once indexing has finished
    }
    S.wasRunning = p.running;
  }
  setTimeout(pollStatus, p && p.running ? 600 : 2000);
}

// ---------------------------------------------------------------- welcome
function drawWelcome() {
  $('#rlist').innerHTML = `<div class="welcome"><img src="/logo.png" alt=""><h2>ברוכים הבאים</h2><p>בחרו את התיקיות שבהן תרצו לחפש. התוכנה תיצור אינדקס ברקע, ואחר כך כל חיפוש ייקח שבריר שנייה.</p><button id="wAdd" class="big">הוספת תיקייה</button><p class="note">אפשר להוסיף כמה תיקיות, ולהסיר אותן מתי שרוצים בהגדרות.</p></div>`;
  $('#wAdd').onclick = async () => {
    const p = await pickFolder();
    if (!p) return;
    S.settings.roots.push({ path: p, name: '' });
    S.settings = await call('save_settings', { settings: S.settings });
    drawFilters();
    drawWelcome();
    toast('האינדוקס התחיל. אפשר להוסיף עוד תיקיות או להתחיל לחפש.');
    if (S.settings.roots.length) drawResults();
  };
}

// ---------------------------------------------------------------- events
function wire() {
  $('#q').addEventListener('input', scheduleSearch);
  $('#q').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(typingTimer); addHistory(); search(); }
  });
  ['#oPfx', '#oNear', '#oSort', '#fFrom', '#fTo'].forEach((s) => $(s).addEventListener('change', () => search()));
  $('#oNearN').addEventListener('input', () => $('#oNear').checked && scheduleSearch());
  $('#fClear').onclick = () => { S.roots.clear(); S.types.clear(); $('#fFrom').value = ''; $('#fTo').value = ''; drawFilters(); search(); };
  $('#rlist').addEventListener('click', (e) => { const h = e.target.closest('.hit'); if (!h) return; select(+h.dataset.i); if (MODE === 'pane') openInTab(S.hits[+h.dataset.i], e); });
  $('#rlist').addEventListener('dblclick', (e) => { if (e.target.closest('.hit')) act('open'); });
  $('#rlist').addEventListener('scroll', async (e) => {
    const l = e.target;
    if (S.res && S.hits.length < S.res.total && !S.loadingMore && l.scrollTop + l.clientHeight > l.scrollHeight - 300) {
      S.loadingMore = true;
      await search(true);
      S.loadingMore = false;
    }
  });
  $('#pNext').onclick = () => previewNav.next();
  $('#pPrev').onclick = () => previewNav.prev();
  $('#pOpen').onclick = () => act('open');
  $('#pReader').onclick = () => act('reader');
  $('#pReader').hidden = !isApp;
  $('#pWord').onclick = () => act('word');
  $('#pReveal').onclick = () => act('reveal');
  $('#pCopy').onclick = () => act('copy');
  $('#pFav').onclick = () => act('fav');
  $$('[data-drawer]').forEach((b) => (b.onclick = () => ($('#drawer').hidden || $('#drawer').dataset.which !== b.dataset.drawer ? openDrawer(b.dataset.drawer) : closeDrawer())));
  $('#qHelp').onclick = () => openDrawer('help');
  $('#dClose').onclick = closeDrawer;
  $('#sStop').onclick = () => (S.ocr.running ? (S.ocr.stop = true) : call('stop', {}));
  $('#bExport').onclick = async () => {
    if (!S.res || !S.res.total) return toast('אין תוצאות לייצוא');
    const file = await pickSaveFile('תוצאות חיפוש.xlsx');
    if (!file) return;
    const n = await safe(call('export', { opts: S.opts, file }));
    if (n !== null) toast(`יוצאו ${n.toLocaleString()} תוצאות`);
  };
  // drag the divider between results and preview
  $('#split').addEventListener('pointerdown', (e) => {
    const start = e.clientX, w0 = $('#results').getBoundingClientRect().width;
    const mv = (ev) => document.documentElement.style.setProperty('--split', Math.max(280, Math.min(window.innerWidth - 320, w0 - (ev.clientX - start))) + 'px');
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); saveUi({ split: Math.round($('#results').getBoundingClientRect().width) }); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  });
  document.addEventListener('keydown', (e) => {
    const inInput = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.id !== 'q';
    if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F' || e.code === 'KeyF')) { e.preventDefault(); $('#q').focus(); $('#q').select(); return; }
    if (e.key === 'F3') { e.preventDefault(); e.shiftKey ? previewNav.prev() : previewNav.next(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=' || e.key === '-')) { e.preventDefault(); const v = Math.max(12, Math.min(22, (S.settings.ui?.fontSize || 15) + (e.key === '-' ? -1 : 1))); saveUi({ fontSize: v }); return; }
    if (e.key === 'Escape') {
      if (!$('#drawer').hidden) return closeDrawer();
      $('#q').value = ''; search(); $('#q').focus(); return;
    }
    if (inInput) return;
    const inList = document.activeElement === $('#rlist') || document.activeElement === $('#q');
    if (!inList) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); select(Math.min(S.hits.length - 1, S.sel + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (S.sel <= 0) { $('#q').focus(); } else select(S.sel - 1); }
    else if (e.key === 'Enter' && document.activeElement === $('#rlist') && MODE === 'pane') { e.preventDefault(); openInTab(S.hits[S.sel], e); }
    else if (e.key === 'Enter' && document.activeElement === $('#rlist')) { e.preventDefault(); act(e.ctrlKey ? 'word' : 'open'); }
    else if (e.key === 'PageDown') { e.preventDefault(); select(Math.min(S.hits.length - 1, S.sel + 10)); }
    else if (e.key === 'PageUp') { e.preventDefault(); select(Math.max(0, S.sel - 10)); }
  });
}

async function start() {
  S.settings = await call('settings', {});
  S.settings.ui = S.settings.ui && typeof S.settings.ui === 'object' ? S.settings.ui : {};
  applyUi();
  $('#oPfx').checked = S.settings.prefixes !== false;
  S.hasWord = await call('has_word', {}).catch(() => false);
  if (!isApp) S.hasWord = true;
  const favs = (await call('list', { which: 'favorites' }).catch(() => [])) || [];
  S.favs = new Set(favs.map((f) => f.path));
  drawFilters();
  wire();
  if (MODE === 'view') return startView();
  if (MODE === 'pane') {
    // narrow: the filters fold under one button
    $('.tools').insertAdjacentHTML('afterbegin', `<button id="bOpts" title="אפשרויות וסינון"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg><span>אפשרויות</span></button>`);
    $('#bOpts').onclick = () => { const o = $('#opts').classList.toggle('open'); $('#bOpts').classList.toggle('on', o); };
  }
  if (!S.settings.roots.length) drawWelcome(); else drawResults();
  pollStatus();
  $('#q').focus();
}
// view: one file, as a tab of the reader
async function startView() {
  const u = new URLSearchParams(location.search), path = u.get('path') || '', q = u.get('q') || '';
  const prefixes = u.get('pfx') !== '0', near = +u.get('near') || null;
  $('#q').value = q;
  if (q.trim()) {
    S.opts = { q, prefixes, near, sort: 'rel', roots: [], exts: [], from: null, to: null };
    S.res = await call('search', { ...S.opts, offset: 0, limit: 1 }).catch(() => null);
  }
  const info = (await call('info', { path }).catch(() => null)) || {};
  const name = baseName(path), ext = (name.split('.').pop() || '').toLowerCase();
  openPreview({ path, name, ext, status: info.status || 'ok', root: info.root || '', dir: '', mtime: info.mtime || 0, size: info.size || 0 });
}
// the reader asks the pane to search for words
window.okFilesSearch = (q) => { $('#q').value = q; search(); };
start().catch((e) => { document.body.insertAdjacentHTML('afterbegin', `<div class="fatal">שגיאה בהפעלה: ${esc(e.message || e)}</div>`); });
