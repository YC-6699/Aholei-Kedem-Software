/* ירוץ קורא – the lesson reader, shown in a tab of the program (reader/src/71-yk.js). Everything that is data –
   the text of the masechtot, the user's files, the search, the measures – comes from the engine through host.js;
   this page draws and handles the mouse and the keyboard. Its settings are in the program's settings (כלים). */
'use strict';
const root = document.documentElement, body = document.body;
const $ = id => document.getElementById(id);
const textEl = $('text'), bar = $('bar'), toastEl = $('toast');
function toast(msg, ms = 2600) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('show'), ms); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MARKS_RE = /[֑-ׇ]/g;
const stripMarks = s => s.replace(MARKS_RE, '');

/* ======================= settings & state ======================= */
const DEFAULTS = {
  openMode: 'last', awakeOnFull: true, niqqud: false, punct: false, paras: false,
  size: 40, width: 1100, dark: false, nav: false, notew: '', notescale: 1, wake: false, hideMnum: false, ribi: false, modelBtn: true
};
let settings = { ...DEFAULTS };
let state = { last: null, pos: {} };
let index = null;          // the masechtot the library has (the engine's yk_index)
let cur = null;            // { id, name, notes }
let editedSet = new Set(); // masechtot that have an edited text in user/text

let saveSettingsT;
function saveSettings() { clearTimeout(saveSettingsT); saveSettingsT = setTimeout(() => Host.saveSettings(settings), 400); }
let saveStateT;
function saveState(now) {
  clearTimeout(saveStateT);
  const go = () => Host.writeJSON('user/state.json', state);
  if (now) return go();
  saveStateT = setTimeout(go, 1500);
}

/* ======================= size, width, dark ======================= */
const range = $('range'), sizeLabel = $('sizeLabel');
// the widest line the window can show now (beside the open panels): wider than that changes nothing, so the
// width buttons never step through widths that do not exist
function widthMax() {
  const p = textEl.parentElement, cs = getComputedStyle(p);
  return Math.max(400, Math.floor(p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)));
}
function widthButtons() {
  const w = Math.min(settings.width, widthMax());
  $('wide').disabled = w >= widthMax(); $('narrow').disabled = w <= 400;
}
function applyLook(keepPlace = true) {
  const anchor = keepPlace && cur ? anchorNow() : null;
  window.markerClear?.(); // frames would no longer sit on the same words
  settings.size = Math.max(14, Math.min(200, settings.size));
  settings.width = Math.max(400, Math.min(4000, settings.width));
  root.style.setProperty('--size', settings.size + 'px');
  root.style.setProperty('--width', settings.width + 'px');
  range.value = settings.size; sizeLabel.textContent = settings.size;
  body.classList.toggle('dark', !!settings.dark || Host.darkTheme()); // a dark theme of the program is dark here too
  if (settings.notew) root.style.setProperty('--notew', settings.notew);
  Host.look(root, body.classList.contains('dark'));
  root.style.setProperty('--notescale', settings.notescale);
  widthButtons();
  if (cur && typeof Trans !== 'undefined') Trans.relayout(); // translation lines follow the new text size
  if (anchor) restorePlace(anchor);
  saveSettings();
}
$('plus').onclick = () => { settings.size += 4; applyLook(); };
$('minus').onclick = () => { settings.size -= 4; applyLook(); };
range.oninput = () => { settings.size = +range.value; applyLook(); };
$('wide').onclick = () => { settings.width = Math.min(Math.min(settings.width, widthMax()) + 150, widthMax()); applyLook(); };
$('narrow').onclick = () => { settings.width = Math.min(settings.width, widthMax()) - 150; applyLook(); };
// the panels open and close with a short transition, and the window changes size: the buttons follow
addEventListener('resize', widthButtons);
body.addEventListener('transitionend', e => { if (e.target === body) widthButtons(); });
$('dark').onclick = () => { settings.dark = !settings.dark; applyLook(false); };

/* keep the line you are reading in the same place on the screen while the layout changes */
function currentAnchor() {
  for (const p of textEl.querySelectorAll(':scope > p, :scope > h2')) { const r = p.getBoundingClientRect(); if (r.bottom > 60) return { el: p, frac: (60 - r.top) / r.height }; }
  return null;
}
function restoreAnchor(a) {
  const r = a.el.getBoundingClientRect();
  root.style.scrollBehavior = 'auto';
  window.scrollBy(0, r.top + a.frac * r.height - 60);
  root.style.scrollBehavior = '';
}
function anchorNow() {
  const curNote = textEl.querySelector('.note.current');
  if (curNote) { const r = curNote.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) return { el: curNote, top: r.top }; }
  const tr = textEl.getBoundingClientRect();
  const x = Math.min(Math.max(tr.left + tr.width / 2, 5), innerWidth - 5), y = innerHeight * 0.35;
  const cr = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
  if (cr && textEl.contains(cr.startContainer)) {
    const r = cr.getBoundingClientRect();
    if (r.height) {
      // also remember the block (paragraph, or its two-column translation) – used if the exact spot is hidden after the change
      let blk = cr.startContainer.nodeType === 3 ? cr.startContainer.parentElement : cr.startContainer;
      while (blk && blk.parentElement !== textEl) blk = blk.parentElement;
      const br = blk ? blk.getBoundingClientRect() : null;
      return { range: cr, top: r.top, blk, blkP: blk && (blk._p || blk), blkF: br && br.height ? (r.top - br.top) / br.height : 0 };
    }
  }
  const a = currentAnchor(); return a ? { para: a } : null;
}
const shown = el => !!(el && el.isConnected && el.getClientRects().length);
function restorePlace(a) {
  if (!a) return;
  if (a.para) { restoreAnchor(a.para); return; }
  let d;
  const r = (a.el || a.range).getBoundingClientRect();
  if (a.el || (r.height && a.range.startContainer.isConnected)) d = r.top - a.top;
  else if (a.blkP) { // the spot itself is hidden now (edit mode shows the paragraph instead of the two columns, and back)
    let el = shown(a.blk) ? a.blk : null;
    if (!el && shown(a.blkP)) el = a.blkP;
    if (!el) el = [...textEl.querySelectorAll('.trview')].find(v => v._p === a.blkP && shown(v));
    if (!el) return;
    const er = el.getBoundingClientRect(); d = er.top + a.blkF * er.height - a.top; // the same share of the way down the block
  } else return;
  if (Math.abs(d) > 0.5) { root.style.scrollBehavior = 'auto'; window.scrollBy(0, d); root.style.scrollBehavior = ''; }
}
// keep the text in place while the page changes around it (panels open, edit mode, …);
// watched a little longer than the slide of the panels, since the two-column translations re-measure after it
let keeping = null;
function keepPlaceAround(fn, ms = 600) {
  const a = anchorNow(); fn();
  const end = performance.now() + ms; keeping = { a, end };
  (function step() { restorePlace(a); if (performance.now() < end) requestAnimationFrame(step); else if (keeping && keeping.a === a) keeping = null; })();
}
// a two-column translation was just measured again (its height may have changed) – put the text back before it is drawn
window.afterTransLayout = () => { if (keeping && performance.now() < keeping.end + 400) restorePlace(keeping.a); };

/* ======================= navigation panel ======================= */
function toggleNav(force) {
  const open = typeof force === 'boolean' ? force : !body.classList.contains('nav-open');
  keepPlaceAround(() => body.classList.toggle('nav-open', open));
  settings.nav = open; saveSettings();
}
$('navBtn').onclick = () => toggleNav();
$('navClose').onclick = () => toggleNav(false);
let navLinks = {};
function buildNav() {
  $('navTitle').textContent = 'מסכת ' + cur.name;
  const out = [];
  let li = null;
  for (const el of textEl.querySelectorAll('h2.perek[id], .daf[id]')) {
    if (el.tagName === 'H2') {
      if (li) out.push(li + '</div></li>');
      const num = el.querySelector('span')?.textContent || '';
      const title = stripMarks(el.textContent.replace(num, '')).trim();
      li = `<li class="ch"><a href="#${el.id}" data-target="${el.id}"><b>${esc(num)}</b> ${esc(title)}</a><div class="dafs">`;
    } else if (li) {
      li += `<a href="#${el.id}" data-target="${el.id}">${esc(el.dataset.daf)}</a>`;
    }
  }
  if (li) out.push(li + '</div></li>');
  $('navList').innerHTML = out.join('');
  navLinks = {};
  document.querySelectorAll('#navList a[data-target]').forEach(a => {
    navLinks[a.dataset.target] = a;
    a.onclick = e => { e.preventDefault(); goTo(document.getElementById(a.dataset.target)); if (innerWidth <= 900) toggleNav(false); };
  });
}
function goTo(el, block = 'start') {
  if (!el) return;
  if (!el.offsetParent && el.id) el = textEl.querySelector(`[data-clone-id="${el.id}"]`) || el; // inside a translated paragraph
  root.style.scrollBehavior = 'auto';
  el.scrollIntoView({ block });
  if (block === 'start') window.scrollBy(0, -innerHeight * 0.12);
  root.style.scrollBehavior = '';
  updatePlace();
}

/* ======================= full screen & screen awake ======================= */
let isFull = false;
const wakeBtn = $('wake');
async function applyWake() {
  // with "awake in full screen" on, the button is hidden and full screen decides; otherwise the button decides
  body.classList.toggle('auto-wake', !!settings.awakeOnFull);
  const on = settings.awakeOnFull ? isFull : !!settings.wake;
  await Host.keepAwake(on);
  wakeBtn.classList.toggle('on', on);
  wakeBtn.title = on ? 'המסך יישאר דולק – לחיצה לביטול (W)' : 'מסך דולק תמיד (W)';
}
async function setFull(on) {
  isFull = !!(await Host.fullscreen(on));
  body.classList.toggle('full', isFull);
  applyWake();
}
const toggleFull = () => setFull(!isFull);
$('full').onclick = toggleFull;
$('homeFull').onclick = toggleFull;
wakeBtn.onclick = () => {
  if (settings.awakeOnFull) return;
  settings.wake = !settings.wake;
  saveSettings(); applyWake();
  toast(settings.wake ? 'המסך יישאר דולק' : 'המסך יכבה כרגיל');
};
// full screen is the program's window (the tool alone on it); told here when it ends another way (Esc)
window.ykFull = on => { if (isFull === !!on) return; isFull = !!on; body.classList.toggle('full', isFull); applyWake(); };

/* ======================= dirty state & saving ======================= */
let textDirty = false, notesDirty = false, transDirty = false;
function setDirty(kind = 'text') {
  if (kind === 'text') textDirty = true; else if (kind === 'trans') transDirty = true; else notesDirty = true;
  body.classList.add('dirty');
}
function cleanTextHTML() {
  TF.flush();
  const t = document.createElement('template');
  t.innerHTML = TF.fullHTML(textEl);
  t.content.querySelectorAll('.trview, .trbar').forEach(e => e.remove());
  t.content.querySelectorAll('.note.current').forEach(e => e.classList.remove('current'));
  return t.innerHTML.replace(/ contenteditable="true"/g, '').replace(/\u200B/g, '');
}
async function save(silent) {
  if (!cur) return true;
  commitNoteText();
  try {
    if (textDirty) {
      await Host.write(`user/text/${cur.id}.html`, cleanTextHTML());
      editedSet.add(cur.id);
      textDirty = false;
    }
    if (notesDirty) {
      await Host.writeJSON(`user/notes/${cur.id}.json`, cur.notes);
      notesDirty = false;
    }
    if (transDirty) {
      await Host.writeJSON(`user/trans/${cur.id}.json`, cur.trans);
      transDirty = false;
    }
    body.classList.remove('dirty');
    if (!silent) toast('נשמר ✓');
    return true;
  } catch (e) {
    toast('השמירה נכשלה: ' + e, 6000);
    return false;
  }
}
$('saveBtn').onclick = () => save();
setInterval(() => { if (body.classList.contains('editing') && (textDirty || notesDirty || transDirty)) save(true); }, 120000);

/* ======================= editing ======================= */
const editBtn = $('editBtn'), noteText = $('noteText');
async function setEditing(on) {
  if (on) window.markerOff?.(); else Pir.finishAll();
  if (!cur) return;
  if (!on) {
    commitNoteText();
    if ((textDirty || notesDirty || transDirty) && !(await save(true))) { toast('השינויים לא נשמרו – נשארים במצב עריכה', 3500); return; }
    if (body.classList.contains('editing')) toast('נשמר ✓');
  }
  keepPlaceAround(() => { // the text stays where it is on the screen
    if (!on) Trans.renderAll();
    body.classList.toggle('editing', on);
  });
  editBtn.classList.toggle('on', on);
  if (on) {
    textEl.setAttribute('contenteditable', 'true'); textEl.spellcheck = false;
    noteText.setAttribute('contenteditable', 'true'); noteText.spellcheck = false;
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
    bar.classList.remove('hide');
    toast(TF.active()
      ? 'מצב עריכה. שים לב: הניקוד או הפיסוק מוסתרים – אי אפשר להוסיף אותם, ואי אפשר לפצל או לחבר פסקאות'
      : 'מצב עריכה: אפשר לתקן את הטקסט והביאורים. ביציאה ממצב עריכה הכול נשמר', 4500);
  } else {
    textEl.removeAttribute('contenteditable');
    noteText.removeAttribute('contenteditable');
    addBtn.style.display = 'none';
    getSelection().removeAllRanges();
  }
}
editBtn.onclick = () => setEditing(!body.classList.contains('editing'));
textEl.addEventListener('input', () => setDirty('text'));
function plainPaste(e) {
  const items = [...(e.clipboardData?.items || [])];
  if (e.currentTarget.id === 'noteText' && items.some(i => i.type.startsWith('image/'))) return;
  e.preventDefault();
  document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
}
textEl.addEventListener('paste', plainPaste);
// while niqqud / punctuation are hidden, protect what cannot be seen
textEl.addEventListener('beforeinput', e => {
  if (!TF.active()) return;
  if (Pir.inside(getSelection().anchorNode) && e.inputType.startsWith('insertText')) return; // commentary: anything may be typed
  const t = e.inputType;
  if (t === 'insertText' || t === 'insertReplacementText') {
    const d = e.data || '';
    if ([...d].some(c => TF.blocked(c))) {
      e.preventDefault();
      const clean = TF.strip(d);
      if (clean) document.execCommand('insertText', false, clean);
      toast(TF.opts.niqqud ? 'הניקוד מוסתר – אי אפשר להוסיף ניקוד' : 'הפיסוק מוסתר – אי אפשר להוסיף פיסוק');
    }
    return;
  }
  if (t === 'insertParagraph' || t === 'insertLineBreak') {
    e.preventDefault(); toast('כשהניקוד או הפיסוק מוסתרים אי אפשר לפצל פסקה – יש להציג אותם קודם (בהגדרות)', 4000); return;
  }
  if (t.startsWith('delete')) {
    const rs = e.getTargetRanges ? e.getTargetRanges() : [];
    const bad = rs.some(r => r.startContainer !== r.endContainer || r.startContainer.nodeType !== 3);
    if (bad) { e.preventDefault(); toast('כשהניקוד או הפיסוק מוסתרים אפשר למחוק רק בתוך אותה פסקה – לשינוי גדול יותר יש להציג אותם קודם', 4500); }
  }
});

/* ---- niqqud palette ---- */
const MARKS = [
  ['ְ', 'שווא'], ['ֱ', 'חטף סגול'], ['ֲ', 'חטף פתח'], ['ֳ', 'חטף קמץ'],
  ['ִ', 'חיריק'], ['ֵ', 'צירה'], ['ֶ', 'סגול'], ['ַ', 'פתח'], ['ָ', 'קמץ'],
  ['ׇ', 'קמץ קטן'], ['ֹ', 'חולם'], ['ֻ', 'קובוץ'],
  ['ּ', 'דגש / מפיק / שורוק'], ['ׁ', 'נקודת שי"ן ימנית'], ['ׂ', 'נקודת שי"ן שמאלית']
];
const VOWELS = new Set('ְֱֲֳִֵֶַָׇֹֺֻ');
const isMark = c => c >= '֑' && c <= 'ׇ' && c !== '־' && c !== '׀' && c !== '׃' && c !== '׆';
const isLetter = c => c >= 'א' && c <= 'ת';
const nq = $('niqqud');
nq.innerHTML = '<span class="t" title="הניקוד נכנס לאות שלפני הסמן">ניקוד:</span>';
for (const [m, name] of MARKS) {
  const b = document.createElement('button'); b.className = 'tb'; b.textContent = (m === 'ׁ' || m === 'ׂ' ? 'ש' : 'ב') + m; b.title = name;
  b.onmousedown = e => { e.preventDefault(); setMark(m); };
  nq.appendChild(b);
}
{
  const clr = document.createElement('button'); clr.className = 'tb small'; clr.textContent = 'הסרת ניקוד'; clr.title = 'מחיקת כל הניקוד מהאות שלפני הסמן';
  clr.onmousedown = e => { e.preventDefault(); setMark(null); };
  nq.appendChild(clr);
}
{
  const pb = document.createElement('button'); pb.className = 'tb small pirbtn'; pb.textContent = '+ פירוש'; pb.title = 'הקלדה של פירוש משלך במקום הסמן (למשל מספור), או הפיכת הטקסט המסומן לפירוש. לחיצה נוספת – חזרה להקלדה בטקסט';
  pb.onmousedown = e => { e.preventDefault(); Pir.toggle(); };
  nq.appendChild(pb);
}
function setMark(m) {
  if (TF.opts.niqqud) { toast('הניקוד מוסתר'); return; }
  const sel = getSelection();
  if (!sel.rangeCount) return;
  let node = sel.focusNode, off = sel.focusOffset;
  if (!node || !(node.parentElement?.isContentEditable || node.isContentEditable)) { toast('הצב את הסמן אחרי האות שרוצים לנקד'); return; }
  if (node.nodeType !== 3) {
    const prev = node.childNodes[off - 1];
    if (!prev || prev.nodeType !== 3) { toast('הצב את הסמן אחרי האות שרוצים לנקד'); return; }
    node = prev; off = prev.length;
  }
  const s = node.data;
  let end = off; while (end < s.length && isMark(s[end])) end++;
  let start = end; while (start > 0 && isMark(s[start - 1])) start--;
  start--;
  if (start < 0 || !isLetter(s[start])) { toast('אין אות לפני הסמן'); return; }
  const letter = s[start];
  let marks = [...s.slice(start + 1, end)];
  if (m === null) marks = [];
  else if (VOWELS.has(m)) { marks = marks.filter(c => !VOWELS.has(c)); marks.push(m); }
  else if (m === 'ׁ' || m === 'ׂ') { marks = marks.filter(c => c !== 'ׁ' && c !== 'ׂ'); if (!s.slice(start + 1, end).includes(m)) marks.push(m); }
  else { marks = marks.includes(m) ? marks.filter(c => c !== m) : [...marks, m]; }
  const order = c => c === 'ׁ' || c === 'ׂ' ? 0 : c === 'ּ' ? 1 : 2;
  marks.sort((a, b) => order(a) - order(b));
  const r = document.createRange(); r.setStart(node, start); r.setEnd(node, end);
  sel.removeAllRanges(); sel.addRange(r);
  document.execCommand('insertText', false, letter + marks.join(''));
}

/* ======================= added commentary (פירוש) =======================
   Your own words inside the Gemara text – mostly numbering. Shefa font, grey, smaller.
   "+ פירוש" switches the typing at the caret to commentary; pressing it again goes back to typing Gemara text.
   A commentary is edited like any text: put the caret in it and type, or delete it. */
const Pir = (() => {
  const ZW = '​'; // holds the caret inside a new, still empty commentary
  const btn = () => document.querySelector('.pirbtn');
  const pirAt = node => { const el = node && (node.nodeType === 3 ? node.parentElement : node); return el && textEl.contains(el) ? el.closest('.pir') : null; };
  const caret = () => { const s = getSelection(); return s.rangeCount ? s.getRangeAt(0) : null; };
  function put(node, off) { const r = document.createRange(); r.setStart(node, off); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  function tidy(span) { // drop the place-holder; an empty commentary is removed
    for (const n of [...span.childNodes]) if (n.nodeType === 3 && n.data.includes(ZW)) n.data = n.data.split(ZW).join('');
    if (!span.textContent.trim()) { const p = span.previousSibling; span.remove(); return p; }
    return span;
  }
  function enter() {
    const r = caret();
    if (!body.classList.contains('editing') || !r || !textEl.contains(r.startContainer)) { toast('הצב את הסמן במקום שבו יבוא הפירוש'); return; }
    r.collapse(false);
    const sc = r.startContainer, so = r.startOffset;
    const before = sc.nodeType === 3 ? sc.data[so - 1] : '';
    const span = document.createElement('span'); span.className = 'pir';
    const t = document.createTextNode(ZW); span.append(t);
    const frag = document.createDocumentFragment();
    if (before && !/\s/.test(before)) frag.append(' ');
    frag.append(span);
    r.insertNode(frag);
    put(t, 1);
    setDirty('text'); sync();
  }
  function leave(span) {
    const kept = tidy(span);
    if (kept !== span) { // nothing was typed
      if (kept && kept.nodeType === 3) put(kept, kept.length); setDirty('text'); sync(); return;
    }
    // continue after it, with one space between
    let next = span.nextSibling;
    if (next && next.nodeType === 3 && /^\s/.test(next.data)) put(next, 1);
    else { const sp = document.createTextNode(' '); span.after(sp); put(sp, 1); }
    setDirty('text'); sync();
  }
  // selected text becomes commentary
  function wrap(r) {
    const pa = n => (n.nodeType === 3 ? n.parentElement : n).closest('#text > p, #text > h2');
    if (!pa(r.startContainer) || pa(r.startContainer) !== pa(r.endContainer)) { toast('אפשר להפוך לפירוש טקסט שבתוך פסקה אחת'); return; }
    if (TF.active()) { toast('כדי להפוך טקסט קיים לפירוש יש להציג קודם את הניקוד והפיסוק (בהגדרות)', 4000); return; }
    const span = document.createElement('span'); span.className = 'pir';
    span.append(r.extractContents());
    span.querySelectorAll('.pir').forEach(x => x.replaceWith(...x.childNodes)); // no commentary inside commentary
    r.insertNode(span);
    // the caret goes on after it, back in the text
    const next = span.nextSibling;
    if (next && next.nodeType === 3) put(next, 0); else { const sp = document.createTextNode(''); span.after(sp); const t = span.lastChild; if (t && t.nodeType === 3) put(t, t.length); }
    setDirty('text'); sync();
  }
  function toggle() {
    const r = caret();
    if (r && !r.collapsed && body.classList.contains('editing') && textEl.contains(r.commonAncestorContainer) && !pirAt(r.startContainer)) { wrap(r); return; }
    const span = r && pirAt(r.startContainer);
    if (span) leave(span); else enter();
  }
  function sync() { const b = btn(); if (!b) return; const r = caret(); const on = !!(r && body.classList.contains('editing') && pirAt(r.startContainer)); b.classList.toggle('on', on); b.textContent = on ? '✓ סיום פירוש' : '+ פירוש'; }
  document.addEventListener('selectionchange', sync);
  function finishAll() { textEl.querySelectorAll('.pir').forEach(tidy); sync(); }
  // older commentaries were closed units – make them editable text
  function prepare() { textEl.querySelectorAll('.pir[contenteditable]').forEach(s => s.removeAttribute('contenteditable')); }
  return { toggle, finishAll, prepare, inside: node => !!pirAt(node) };
})();

/* ======================= explanations (ביאורים) ======================= */
const panelWord = $('notesWord'), noteImgs = $('noteImgs'), notesEl = $('notes');
let curId = null;
const noteSpan = id => { const all = [...textEl.querySelectorAll(`.note[data-note="${id}"]`)]; return all.find(e => e.offsetParent) || all[0]; };
function openNote(id, edit = false) {
  commitNoteText();
  const span = noteSpan(id); if (!span) return;
  textEl.querySelectorAll('.note.current').forEach(n => n.classList.remove('current'));
  span.classList.add('current');
  curId = id;
  const n = cur.notes[id] || (cur.notes[id] = { html: '', images: [] });
  // the explained words at the head of the panel: always without niqqud (the owner's wish), punctuation as in the text
  panelWord.textContent = (TF.fullHTML(span).replace(/<[^>]+>/g, '') || span.textContent).replace(/[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g, ''); // the maqaf and sof pasuq stay
  noteText.innerHTML = n.html || '';
  renderMedia();
  if (!body.classList.contains('notes-open')) keepPlaceAround(() => { body.classList.remove('model-open'); body.classList.add('notes-open'); }); // replaces the 3D model if it is shown
  if (edit) noteText.focus();
}
function mediaSrc(item) {
  if (item.src) return item.src;               // older data kept inside the notes
  if (item.path && item.path.startsWith('data:')) return item.path;
  return Host.url(item.path);
}
function renderMedia() {
  const n = cur.notes[curId]; noteImgs.innerHTML = '';
  let gi = 0;
  (n.images || []).forEach((it, i) => {
    const item = typeof it === 'string' ? { type: 'image', src: it } : it;
    const myGi = item.type === 'video' ? null : gi++;
    const f = document.createElement('figure');
    const tools = document.createElement('div'); tools.className = 'media-tools';
    if (item.type === 'video') {
      const v = document.createElement('video'); v.controls = true; v.preload = 'metadata'; v.src = mediaSrc(item);
      v.onerror = () => { f.innerHTML = `<div class="missing">הסרטון "${esc(item.name || item.path)}" לא נמצא בתיקיית user\\media.</div>`; };
      f.appendChild(v);
    } else {
      const img = document.createElement('img'); img.src = mediaSrc(item); img.alt = '';
      img.title = 'לחיצה – הצגה על מסך מלא';
      img.onclick = () => openLightbox(img.src, myGi);
      f.appendChild(img);
      const fs = document.createElement('button'); fs.className = 'tb small'; fs.innerHTML = icon('full', 16); fs.title = 'מסך מלא';
      fs.onclick = () => openLightbox(img.src, myGi); tools.appendChild(fs);
    }
    const rm = document.createElement('button'); rm.className = 'tb small rm'; rm.innerHTML = icon('x', 14) + 'הסרה';
    rm.onclick = () => { n.images.splice(i, 1); renderMedia(); setDirty('notes'); };
    // order (edit mode): up = earlier, down = later
    const move = (d, ic, tip) => {
      const b = document.createElement('button'); b.className = 'tb small ord'; b.innerHTML = icon(ic, 16); b.title = tip;
      const j = i + d;
      if (j < 0 || j >= n.images.length) b.disabled = true;
      b.onclick = () => { const [m] = n.images.splice(i, 1); n.images.splice(j, 0, m); renderMedia(); setDirty('notes'); noteImgs.children[j]?.scrollIntoView({ block: 'nearest' }); };
      tools.appendChild(b);
    };
    if (n.images.length > 1) { move(-1, 'up', 'העברה למעלה (לפני)'); move(1, 'down', 'העברה למטה (אחרי)'); }
    tools.appendChild(rm); f.appendChild(tools);
    noteImgs.appendChild(f);
  });
}
function closeNotes() {
  commitNoteText();
  keepPlaceAround(() => body.classList.remove('notes-open'));
  setTimeout(() => textEl.querySelectorAll('.note.current').forEach(n => n.classList.remove('current')), 340);
  curId = null;
}
$('notesClose').onclick = closeNotes;
function applyNoteScale() { settings.notescale = Math.max(0.4, Math.min(3, Math.round(settings.notescale * 10) / 10)); root.style.setProperty('--notescale', settings.notescale); saveSettings(); }
$('noteBigger').onclick = () => { settings.notescale += 0.1; applyNoteScale(); };
$('noteSmaller').onclick = () => { settings.notescale -= 0.1; applyNoteScale(); };
function commitNoteText() {
  if (!cur || !curId || !cur.notes[curId]) return;
  const n = cur.notes[curId];
  const h = noteText.innerHTML.trim();
  const clean = (h === '<br>') ? '' : h;
  if (clean !== (n.html || '')) { n.html = clean; setDirty('notes'); }
}
$('noteDelBtn').onclick = async () => {
  if (!curId) return;
  if (!(await Host.confirm('למחוק את הביאור על "' + panelWord.textContent + '"?', 'מחיקה'))) return;
  if (!curId) return;
  const span = noteSpan(curId);
  if (span) span.replaceWith(...span.childNodes);
  delete cur.notes[curId];
  curId = null;
  closeNotes(); setDirty('text'); setDirty('notes'); Trans.renderAll(); toast('הביאור נמחק');
};
noteText.addEventListener('input', () => setDirty('notes'));
noteText.addEventListener('paste', e => {
  const files = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile());
  if (files.length) { e.preventDefault(); addFiles(files); return; }
  plainPaste(e);
});
$('addImgBtn').onclick = async () => {
  if (!curId) return;
  if (Host.inApp) {
    $('progress').textContent = 'מעתיק…';
    try {
      const got = await Host.pickMedia('');
      if (got && got.length) {
        const n = cur.notes[curId]; n.images = n.images || [];
        for (const g of got) n.images.push({ type: g.kind, path: g.path, name: g.name });
        renderMedia(); setDirty('notes');
      }
    } catch (e) { toast('ההעתקה נכשלה: ' + e, 5000); }
    $('progress').textContent = '';
  } else {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*'; inp.multiple = true;
    inp.onchange = () => addFiles([...inp.files]); inp.click();
  }
};
notesEl.addEventListener('dragover', e => { if (curId && body.classList.contains('editing')) e.preventDefault(); });
notesEl.addEventListener('drop', e => {
  if (!curId || !body.classList.contains('editing')) return; e.preventDefault();
  const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/') || f.type.startsWith('video/'));
  if (files.length) addFiles(files);
});
function readAsDataURL(f) { return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }); }
async function shrink(file) {
  const url = await readAsDataURL(file);
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return url;
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
  const MAX = 2400, k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
  if (k === 1 && file.size < 3e6) return url;
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const ctx = c.getContext('2d');
  if (file.type !== 'image/png') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
}
// pasted / dropped files: stored as files in user\media
async function addFiles(files) {
  if (!curId) return;
  const n = cur.notes[curId]; n.images = n.images || [];
  const prog = $('progress');
  for (const f of files) {
    try {
      const isVideo = f.type.startsWith('video/');
      if (isVideo && f.size > 40e6) { toast('סרטון גדול – יש להוסיף אותו דרך הכפתור "הוספת תמונה / סרטון"', 5000); continue; }
      prog.textContent = isVideo ? `מעתיק סרטון (${(f.size / 1e6).toFixed(0)}MB)…` : 'מוסיף תמונה…';
      const dataUrl = isVideo ? await readAsDataURL(f) : await shrink(f);
      const ext = (dataUrl.match(/^data:([^;]+)/) || [])[1]?.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') || 'bin';
      const name = (f.name && f.name !== 'image.png') ? f.name.replace(/\.[^.]+$/, '') + '.' + ext : 'תמונה ' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.' + ext;
      const path = await Host.writeBase64('user/media/' + name, dataUrl.split(',')[1]);
      if (path.startsWith('data:')) n.images.push({ type: isVideo ? 'video' : 'image', src: dataUrl, name });
      else n.images.push({ type: isVideo ? 'video' : 'image', path, name });
    } catch (e) { toast('לא הצלחתי להוסיף את הקובץ ' + (f.name || '')); }
  }
  prog.textContent = '';
  renderMedia(); setDirty('notes');
}

/* ---- full-screen image viewer ---- */
const lb = $('lightbox'), lbImg = lb.querySelector('img');
let z = 1, px = 0, py = 0, lbMadeFull = false;
function lbApply() { lbImg.style.transform = `translate(${px}px, ${py}px) scale(${z})`; window.markerSyncPic?.(); $('lbFit').style.display = (z !== 1 || px || py) ? '' : 'none'; }
function lbReset() { z = 1; px = 0; py = 0; lbApply(); }
let lbList = [], lbIdx = 0;
/* all the pictures of the open explanation, in their order (videos are not shown here) */
function noteGallery() {
  const n = cur && curId && cur.notes[curId]; if (!n) return [];
  return (n.images || []).map(it => typeof it === 'string' ? { type: 'image', src: it } : it).filter(it => it.type !== 'video').map(mediaSrc);
}
function lbShow(i) {
  lbIdx = Math.max(0, Math.min(lbList.length - 1, i));
  lbImg.src = lbList[lbIdx]; lbReset(); window.markerNewPic?.();
  const multi = lbList.length > 1;
  lb.classList.toggle('multi', multi);
  $('lbPrev').disabled = lbIdx === 0; $('lbNext').disabled = lbIdx === lbList.length - 1;
  $('lbCount').textContent = multi ? `${lbIdx + 1} / ${lbList.length}` : '';
  if (lbList[lbIdx + 1]) new Image().src = lbList[lbIdx + 1]; // ready in advance
}
function lbGo(d) { if (lb.classList.contains('show') && lbList[lbIdx + d]) lbShow(lbIdx + d); }
$('lbPrev').innerHTML = icon('chevR', 40); $('lbNext').innerHTML = icon('chevL', 40);
$('lbPrev').onclick = () => lbGo(-1); $('lbNext').onclick = () => lbGo(1);
async function openLightbox(src, gi) { // gi = its place among the pictures of the open explanation
  window.markerOff?.(); // marking on the page ends when a picture opens
  const g = noteGallery(); const ok = gi != null && g[gi] && new URL(g[gi], document.baseURI).href === new URL(src, document.baseURI).href;
  lbList = ok ? g : [src];
  lbShow(ok ? gi : 0); lb.classList.add('show');
  lbMadeFull = false;
  if (!isFull) { await setFull(true); lbMadeFull = isFull; }
}
function closeLightbox() {
  lb.classList.remove('show'); window.markerPicClosed?.();
  if (lbMadeFull) { lbMadeFull = false; setFull(false); }
}
$('lbClose').onclick = closeLightbox;
$('lbFit').onclick = lbReset;
lb.addEventListener('click', e => { if (e.target === lb) closeLightbox(); });
lb.addEventListener('wheel', e => {
  e.preventDefault();
  const k = e.deltaY < 0 ? 1.15 : 1 / 1.15, nz = Math.max(0.3, Math.min(12, z * k));
  const r = lbImg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  px += (e.clientX - cx) * (1 - nz / z); py += (e.clientY - cy) * (1 - nz / z); z = nz; lbApply();
}, { passive: false });
let dragging = null;
lbImg.addEventListener('mousedown', e => { e.preventDefault(); dragging = { x: e.clientX - px, y: e.clientY - py }; lbImg.classList.add('drag'); });
window.addEventListener('mousemove', e => { if (dragging) { px = e.clientX - dragging.x; py = e.clientY - dragging.y; lbApply(); } });
window.addEventListener('mouseup', () => { dragging = null; lbImg.classList.remove('drag'); });
lbImg.addEventListener('dblclick', () => { if (!Marker.on) lbReset(); });

textEl.addEventListener('click', e => {
  if (CSS.highlights) CSS.highlights.delete('found');
  const n = e.target.closest('.note');
  if (n && !(body.classList.contains('editing') && getSelection().toString())) openNote(n.dataset.note);
});

/* ---- new explanation from selected words (edit mode) ---- */
const addBtn = $('addNote');
const WORDCH = /[֐-׿\w"'׳״]/;
function selectionInText() {
  const sel = getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return null;
  const r = sel.getRangeAt(0);
  if (!textEl.contains(r.commonAncestorContainer)) return null;
  return r;
}
document.addEventListener('selectionchange', () => {
  clearTimeout(addBtn.t);
  addBtn.t = setTimeout(() => {
    const r = body.classList.contains('editing') ? selectionInText() : null;
    if (!r || !r.toString().trim()) { addBtn.style.display = 'none'; return; }
    const rect = r.getBoundingClientRect();
    addBtn.style.display = 'flex';
    addBtn.style.top = (window.scrollY + rect.top - 40) + 'px';
    addBtn.style.left = (window.scrollX + rect.left + rect.width / 2 - 40) + 'px';
  }, 150);
});
addBtn.onmousedown = e => e.preventDefault();
$('addTransBtn').onclick = () => {
  const r = selectionInText(); addBtn.style.display = 'none';
  if (!r) return;
  const p = (r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer).closest('#text > p');
  if (!p || p.classList.contains('hadran')) { toast('יש לסמן מילים בתוך פסקה של הגמרא'); return; }
  getSelection().removeAllRanges();
  Trans.create(p);
};
/* pull the ends of a selection in past spaces (and past the edges of text nodes) */
function trimRange(r) {
  const texts = []; const w = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) texts.push(w.currentNode);
  const pos = (n, o) => { // normalise an end point to [textIndex, offset]
    if (n.nodeType === 3) return [texts.indexOf(n), o];
    const c = n.childNodes[o];
    if (c) { const t = c.nodeType === 3 ? c : document.createTreeWalker(c, NodeFilter.SHOW_TEXT).nextNode(); if (t) return [texts.indexOf(t), 0]; }
    return null;
  };
  let a = pos(r.startContainer, r.startOffset), b = pos(r.endContainer, r.endOffset);
  if (!a || !b || a[0] < 0 || b[0] < 0) return;
  for (;;) { // start forward
    const t = texts[a[0]].data;
    if (a[1] < t.length && /\s/.test(t[a[1]])) a[1]++;
    else if (a[1] >= t.length && a[0] < b[0]) { a = [a[0] + 1, 0]; }
    else break;
  }
  for (;;) { // end backward
    const t = texts[b[0]].data;
    if (b[1] > 0 && /\s/.test(t[b[1] - 1])) b[1]--;
    else if (b[1] === 0 && b[0] > a[0]) { b = [b[0] - 1, texts[b[0] - 1].data.length]; }
    else break;
  }
  if (b[0] < a[0] || (b[0] === a[0] && b[1] <= a[1])) return;
  r.setStart(texts[a[0]], a[1]); r.setEnd(texts[b[0]], b[1]);
}
$('addNoteBtn').onclick = () => {
  const r = selectionInText(); addBtn.style.display = 'none';
  if (!r) return;
  TF.flush();
  trimRange(r); // a double click in Windows also takes the space after the word – drop it before widening to whole words
  if (r.startContainer.nodeType === 3) { let o = r.startOffset; const s = r.startContainer.data; while (o > 0 && WORDCH.test(s[o - 1])) o--; r.setStart(r.startContainer, o); }
  if (r.endContainer.nodeType === 3) { let o = r.endOffset; const s = r.endContainer.data; while (o < s.length && WORDCH.test(s[o])) o++; r.setEnd(r.endContainer, o); }
  const block = n => (n.nodeType === 3 ? n.parentElement : n).closest('p, h2');
  if (block(r.startContainer) !== block(r.endContainer)) { toast('יש לסמן מילים בתוך פסקה אחת'); return; }
  const frag = r.cloneContents();
  if (frag.querySelector('.note, .daf') || r.startContainer.parentElement.closest('.note') || r.endContainer.parentElement.closest('.note')) { toast('הקטע שסימנת כבר כולל ביאור או סימן דף'); return; }
  // with hidden niqqud/punctuation: go back to the full text of the touched nodes first
  const sc = r.startContainer, ec = r.endContainer;
  const so = TF.fullOffset(sc, r.startOffset), eo = TF.fullOffset(ec, r.endOffset);
  TF.unfilterNode(sc); if (ec !== sc) TF.unfilterNode(ec);
  r.setStart(sc, so); r.setEnd(ec, eo);
  const id = 'n' + Date.now().toString(36);
  const span = document.createElement('span'); span.className = 'note'; span.dataset.note = id;
  span.appendChild(r.extractContents());
  r.insertNode(span);
  getSelection().removeAllRanges();
  TF.apply(textEl);
  cur.notes[id] = { html: '', images: [] };
  setDirty('text'); setDirty('notes');
  openNote(id, true);
};

/* ---- resizing the left panel (explanation or 3D model – they share the width) ---- */
(function () {
  let on = false, a = null;
  for (const drag of [$('notesDrag'), $('modelDrag')])
    drag.addEventListener('mousedown', e => { on = true; e.preventDefault(); a = anchorNow(); body.classList.add('resizing'); body.style.transition = 'none'; notesEl.style.transition = 'none'; $('modelWin').style.transition = 'none'; });
  window.addEventListener('mousemove', e => {
    if (!on) return;
    const w = Math.max(220, Math.min(innerWidth * 0.75, e.clientX));
    root.style.setProperty('--notew', w + 'px');
    restorePlace(a);
  });
  window.addEventListener('mouseup', () => {
    if (!on) return; on = false; body.classList.remove('resizing'); body.style.transition = ''; notesEl.style.transition = ''; $('modelWin').style.transition = '';
    settings.notew = getComputedStyle(root).getPropertyValue('--notew').trim(); saveSettings();
  });
})();

/* ======================= 3D model =======================
   Shown in the left panel, in place of an explanation (each one replaces the other).
   The pages are those of the tool's models folder (brought by the import); with several, a list chooses.
   The settings only say whether its button is shown (modelBtn). */
const Model = (() => {
  const win = $('modelWin'), frame = $('modelFrame'), pick = $('modelPick');
  frame.setAttribute('sandbox', 'allow-scripts allow-pointer-lock');
  // the models: those of the tool מודל בית המקדש, in their newest installed version ('mk:<id>'); only when none is
  // installed there, the tool's own model files (user/models)
  let loaded = false, own = [], mk = [], list = [], name = '';
  const title = n => n.replace(/\.html?$/i, '').replace(/[_-]+/g, ' ');
  function setList(l) {
    if (l) own = l;
    list = mk.length ? mk.map(m => ({ key: 'mk:' + m.id, t: m.name, url: m.url })) : own.map(n => ({ key: n, t: title(n), rel: 'user/models/' + n }));
    body.classList.toggle('no-model', !list.length || settings.modelBtn === false);
    if (!list.some(m => m.key === name)) { name = list.length ? list[0].key : ''; loaded = false; }
    pick.hidden = list.length < 2;
    pick.innerHTML = list.map(m => `<option value="${esc(m.key)}" ${m.key === name ? 'selected' : ''}>${esc(m.t)}</option>`).join('');
    $('modelTitle').textContent = list.length > 1 ? 'מודל:' : (list.length ? list[0].t : 'מודל תלת־ממדי');
    if (!list.length && body.classList.contains('model-open')) close();
  }
  async function refreshMk() { mk = await Host.mikdash().catch(() => []) || []; setList(); }
  pick.onchange = () => { name = pick.value; load(); };
  async function load() {
    await refreshMk(); // a newer version installed meanwhile is shown at once
    const m = list.find(x => x.key === name);
    const ok = !!m && (m.url ? true : await Host.exists(m.rel));
    win.classList.toggle('missing', !ok);
    // a model of the tool מודל בית המקדש keeps its own settings, as there (its own origin: the asset protocol's)
    if (ok) frame.setAttribute('sandbox', m.url ? 'allow-scripts allow-same-origin allow-downloads allow-pointer-lock' : 'allow-scripts allow-pointer-lock');
    if (ok) { frame.src = 'about:blank'; frame.src = m.url || Host.url(m.rel); loaded = true; } // always the current copy of the file
  }
  function setMax(on) {
    win.classList.toggle('max', on);
    $('modelMax').innerHTML = icon(on ? 'restore' : 'maxi', 18); $('modelMax').title = on ? 'חזרה לחלונית' : 'הגדלה למסך מלא';
  }
  async function open() {
    if (body.classList.contains('model-open')) return;
    if (body.classList.contains('notes-open')) { // the model takes the explanation's place
      commitNoteText();
      noteImgs.querySelectorAll('video').forEach(v => v.pause());
      textEl.querySelectorAll('.note.current').forEach(n => n.classList.remove('current'));
      curId = null;
    }
    setMax(false);
    keepPlaceAround(() => { body.classList.remove('notes-open'); body.classList.add('model-open'); });
    if (!loaded || win.classList.contains('missing')) await load();
  }
  function close() {
    if (!body.classList.contains('model-open')) return;
    setMax(false);
    keepPlaceAround(() => body.classList.remove('model-open'));
  }
  $('modelBtn').onclick = () => body.classList.contains('model-open') ? close() : open();
  $('modelClose').onclick = close;
  $('modelReload').onclick = load;
  $('modelMax').onclick = () => setMax(!win.classList.contains('max'));
  $('modelHead').addEventListener('dblclick', e => { if (!e.target.closest('button')) setMax(!win.classList.contains('max')); });
  refreshMk();
  return { open, close, setList, get isOpen() { return body.classList.contains('model-open'); } };
})();

/* ======================= display filters ======================= */
function applyFilters() {
  TF.flush();
  const a = cur ? anchorNow() : null;
  TF.setOptions({ niqqud: !!settings.niqqud, punct: !!settings.punct }, textEl);
  body.classList.toggle('no-paras', !!settings.paras);
  body.classList.toggle('no-mnum', !!settings.hideMnum);
  body.classList.toggle('hide-niqqud', !!settings.niqqud);
  if (cur) Trans.renderAll();
  if (a) restorePlace(a);
}

/* ======================= current place ======================= */
const where = $('where');
let lastActive = [];
function placeNow() {
  const marks = textEl.querySelectorAll('h2.perek, .daf');
  const y = innerHeight * 0.35;
  let perek = null, daf = null;
  for (const m of marks) {
    if (!m.offsetParent) continue;
    if (m.getBoundingClientRect().top > y) break;
    if (m.tagName === 'H2') perek = m; else daf = m;
  }
  return { perek: perek || textEl.querySelector('h2.perek'), daf: daf || textEl.querySelector('.daf') };
}
function updatePlace() {
  if (!cur) return;
  const { perek, daf } = placeNow();
  if (!daf) return;
  lastActive.forEach(a => a.classList.remove('active'));
  lastActive = [perek && navLinks[perek.id], navLinks[daf.id || daf.dataset.cloneId]].filter(Boolean);
  lastActive.forEach(a => a.classList.add('active'));
  where.textContent = (perek?.querySelector('span')?.textContent || '') + ' · דף ' + daf.dataset.daf;
  const nd = navLinks[daf.id || daf.dataset.cloneId];
  if (nd && body.classList.contains('nav-open')) {
    const r = nd.getBoundingClientRect();
    if (r.top < 60 || r.bottom > innerHeight - 20) nd.scrollIntoView({ block: 'center' });
  }
  rememberPlace(daf.dataset.daf);
}
let posT;
function rememberPlace(dafLabel) {
  clearTimeout(posT);
  posT = setTimeout(() => {
    const a = currentAnchor(); if (!a || !cur) return;
    const kids = [...textEl.children];
    state.pos[cur.id] = { i: kids.indexOf(a.el), frac: Math.round(a.frac * 1000) / 1000, daf: dafLabel };
    state.last = cur.id;
    saveState();
    Host.setTitle(`${cur.name} ${dafLabel}`);
  }, 500);
}
let raf;
window.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(updatePlace); });

/* ======================= masechtot ======================= */
// the openings of the mishna and the gemara are written in full and without niqqud ("מתניתין", "גמרא");
// texts saved before this change still have "מַתְנִי׳" / "גְּמָ׳"
function normalizeLabels() {
  const FULL = { 'מתני׳': 'מתניתין', 'גמ׳': 'גמרא' };
  // a plain "גְּמָ׳" / "מַתְנִי׳" opening a paragraph (after the daf / mishna badges) becomes a label
  for (const p of textEl.querySelectorAll(':scope > p')) {
    let n = p.firstChild;
    while (n && (n.nodeType === 1 && n.matches('.daf, .mnum') || n.nodeType === 3 && !n.data.trim())) n = n.nextSibling;
    if (!n || n.nodeType !== 3) continue;
    const m = n.data.match(/^(\s*)([^\s:,]+)/);
    const full = m && FULL[stripMarks(m[2]).replace("'", '׳')];
    if (!full) continue;
    const rest = n.splitText(m[0].length);
    n.data = m[1];
    const span = document.createElement('span'); span.className = 'lbl'; span.textContent = full;
    p.insertBefore(span, rest);
  }
  for (const el of textEl.querySelectorAll('span.lbl')) {
    const k = stripMarks(el.textContent).trim().replace("'", '׳');
    const full = { 'מתני׳': 'מתניתין', 'גמ׳': 'גמרא' }[k];
    if (full && el.textContent !== full) el.textContent = full;
  }
}
async function openMasechet(id, then) {
  if (cur && cur.id !== id) await leaveMasechet();
  const m = index.masechtot.find(x => x.id === id);
  if (!m) return;
  if (!cur || cur.id !== id) {
    let html = await Host.read(`user/text/${id}.html`);
    if (html == null) html = await Host.read(`app/data/masechtot/${id}.html`);
    if (html == null) { toast('לא נמצא הטקסט של מסכת ' + m.name, 5000); return; }
    const notes = await Host.readJSON(`user/notes/${id}.json`, {});
    const trans = await Host.readJSON(`user/trans/${id}.json`, {});
    cur = { id, name: m.name, notes, trans };
    textEl.innerHTML = html;
    normalizeLabels(); Pir.prepare();
    TF.setRoot(textEl);
    applyFilters();
    buildNav();
    textDirty = notesDirty = transDirty = false; body.classList.remove('dirty');
  }
  body.classList.remove('home'); body.classList.add('reading');
  body.classList.toggle('nav-open', !!settings.nav);
  state.last = id; saveState();
  requestAnimationFrame(() => {
    if (then) then();
    else {
      const p = state.pos[id];
      const el = p && textEl.children[p.i];
      root.style.scrollBehavior = 'auto';
      if (el) { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, p.frac * el.getBoundingClientRect().height - 60); }
      else window.scrollTo(0, 0);
      root.style.scrollBehavior = '';
    }
    updatePlace();
    wakeBar();
  });
}
async function leaveMasechet() {
  if (!cur) return;
  if (body.classList.contains('editing')) await setEditing(false);
  else if (textDirty || notesDirty || transDirty) await save(true);
  if (body.classList.contains('notes-open')) { body.classList.remove('notes-open'); curId = null; }
}
async function goHome() {
  window.markerOff?.(); Model.close();
  await leaveMasechet();
  body.classList.remove('reading', 'nav-open', 'notes-open', 'model-open');
  body.classList.add('home');
  renderHome();
  window.scrollTo(0, 0);
  Host.setTitle('');
}
$('homeBtn').onclick = goHome;

function renderHome() {
  const bySeder = {};
  for (const m of index.masechtot) (bySeder[m.seder] = bySeder[m.seder] || []).push(m);
  const section = s => `
    <section class="seder"><h2>סדר ${esc(s)}</h2><div class="mgrid">
      ${(bySeder[s] || []).map(m => {
        const p = state.pos[m.id];
        const info = [p ? 'דף ' + esc(p.daf) : '', editedSet.has(m.id) ? '<span class="ed">נערך</span>' : ''].filter(Boolean).join(' · ');
        return `<button class="mcard" data-id="${m.id}" ${m.have ? '' : 'disabled title="המסכת אינה בספרייה"'}><b>${esc(m.name)}</b><small>${info}</small></button>`;
      }).join('')}
    </div></section>`;
  // first three sedarim on the right, the other three on the left
  const half = Math.ceil(index.sedarim.length / 2);
  $('sideRight').innerHTML = index.sedarim.slice(0, half).map(section).join('');
  $('sideLeft').innerHTML = index.sedarim.slice(half).map(section).join('');
  document.querySelectorAll('#home .mcard').forEach(b => b.onclick = () => openMasechet(b.dataset.id));
  const last = state.last && index.masechtot.find(x => x.id === state.last);
  $('continue').innerHTML = last ? `המשך מהמקום האחרון: <a href="#" id="contLink">מסכת ${esc(last.name)}${state.pos[last.id] ? ', דף ' + esc(state.pos[last.id].daf) : ''}</a>` : '';
  const cl = $('contLink'); if (cl) cl.onclick = e => { e.preventDefault(); openMasechet(last.id); };
  // the text of the masechtot is the library's: without it there is nothing to show
  $('homeNote').innerHTML = index.masechtot.some(m => m.have) ? '' : 'הכלי מציג את התלמוד הבבלי המנוקד של ספריית אוצריא.<br>כדי להשתמש בו יש להוסיף את הספרייה לתוכנה.<br><button class="tb" id="homeLib">מקומות הספרייה</button>';
  const hl = $('homeLib'); if (hl) hl.onclick = () => Host.openLibrary();
}

/* ======================= settings dialog ======================= */
function openOverlay(id) { $(id).classList.add('show'); }
function closeOverlay(id) { $(id).classList.remove('show'); }
document.querySelectorAll('.overlay [data-close]').forEach(b => b.onclick = () => b.closest('.overlay').classList.remove('show'));
document.querySelectorAll('.overlay').forEach(o => o.addEventListener('mousedown', e => { if (e.target === o) o.classList.remove('show'); }));
$('settingsBtn').onclick = $('homeSettings').onclick = () => Host.openSettings();
// the measures are a tool of the program, opened over this page
$('convertBtn').onclick = $('homeConvert').onclick = () => Host.openMeasures();

/* ======================= search ======================= */
const PUNCT_STR = '.,:;?!–—-()[]"״׳\'…׃';
const PUNCT_CHARS = new Set(PUNCT_STR.split(''));
const PUNCT_RE = new RegExp('[' + PUNCT_STR.replace(/[\]\[\\^-]/g, '\\$&') + ']', 'g');
const norm = s => stripMarks(s).replace(PUNCT_RE, ' ').replace(/\s+/g, ' ').trim();
let lastResults = [], searchN = 0;
async function runSearch() {
  const infoEl = $('searchInfo'), list = $('searchResults');
  list.innerHTML = '';
  if (norm($('searchInput').value).length < 2) { infoEl.textContent = 'יש להקליד לפחות שתי אותיות'; return; }
  const one = $('searchScope').value === 'cur' && cur;
  const n = ++searchN; infoEl.textContent = 'מחפש…';
  let r;
  try {
    // the open masechet is searched as it is on the screen now, with what was not saved yet
    r = await Host.search({ q: $('searchInput').value, scope: one ? [cur.id] : null, cur: cur ? { id: cur.id, html: cleanTextHTML() } : null });
  } catch (e) { if (n === searchN) infoEl.textContent = 'החיפוש נכשל: ' + (e.message || e); return; }
  if (n !== searchN) return;
  const res = lastResults = r.results || [], total = r.total || 0, q = r.q || '';
  infoEl.textContent = total ? `נמצאו ${total} תוצאות${total > res.length ? ` (מוצגות ${res.length} הראשונות)` : ''}` : 'לא נמצאו תוצאות';
  list.innerHTML = res.map((x, i) => `<li data-i="${i}"><span class="ref">${esc(x.name)} ${esc(x.daf)}</span><span class="snip">${esc(x.pre)}<mark>${esc(x.hit)}</mark>${esc(x.post)}</span></li>`).join('');
  list.querySelectorAll('li').forEach(li => li.onclick = () => openResult(lastResults[+li.dataset.i], q));
}
function openSearch() {
  $('searchScope').value = cur && body.classList.contains('reading') ? $('searchScope').value : 'all';
  openOverlay('searchOv');
  setTimeout(() => { $('searchInput').focus(); $('searchInput').select(); }, 30);
}
$('searchBtn').onclick = openSearch; $('homeSearch').onclick = openSearch;
$('searchGo').onclick = runSearch;
$('searchInput').addEventListener('keydown', e => { if (e.key === 'Enter') runSearch(); });
async function openResult(r, q) {
  closeOverlay('searchOv');
  const show = () => {
    const dafEl = [...textEl.querySelectorAll('.daf')].find(d => d.dataset.daf === r.daf);
    const range = findInText(dafEl, q, r.k);
    const trP = range && range.startContainer.parentElement.closest('p[data-tr]');
    if (trP && !body.classList.contains('editing')) {
      const v = textEl.querySelector(`.trview[data-for="${trP.dataset.tr}"]`);
      if (v) { goTo(v, 'center'); return; }
    }
    if (range) {
      const rect = range.getBoundingClientRect();
      root.style.scrollBehavior = 'auto';
      window.scrollBy(0, rect.top - innerHeight * 0.35);
      root.style.scrollBehavior = '';
      if (CSS.highlights && window.Highlight) CSS.highlights.set('found', new Highlight(range));
      updatePlace();
    } else if (dafEl) goTo(dafEl);
  };
  if (!cur || cur.id !== r.id || !body.classList.contains('reading')) await openMasechet(r.id, show);
  else show();
}
// find the k-th match of q after a daf marker (ignoring niqqud and punctuation)
function findInText(dafEl, q, k) {
  const w = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('.daf, .mnum, .pir, h2.perek > span, .trview, .trbar') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  let started = !dafEl, s = '', map = [], prevSpace = true, n;
  while ((n = w.nextNode())) {
    if (!started) { if (dafEl.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) started = true; else continue; }
    // stop at the next daf marker
    const d = n.data;
    for (let i = 0; i < d.length; i++) {
      let c = d[i];
      if (isMark(c)) continue;
      if (PUNCT_CHARS.has(c) || /\s/.test(c)) c = ' ';
      if (c === ' ') { if (prevSpace) continue; prevSpace = true; } else prevSpace = false;
      s += c; map.push([n, i]);
    }
    if (!prevSpace) { s += ' '; map.push([n, d.length]); prevSpace = true; }
    if (s.length > 200000) break;
  }
  let at = -1, from = 0;
  for (let j = 0; j <= k; j++) { at = s.indexOf(q, from); if (at < 0) return null; from = at + q.length; }
  const [sn, so] = map[at], [en, eo] = map[at + q.length - 1];
  const r = document.createRange(); r.setStart(sn, so); r.setEnd(en, Math.min(eo + 1, en.length));
  // include the niqqud of the last letter
  while (r.endOffset < en.length && /[֑-ׇ]/.test(en.data[r.endOffset])) r.setEnd(en, r.endOffset + 1);
  return r;
}

/* ======================= keyboard ======================= */
document.addEventListener('keydown', e => {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && (e.key === 's' || e.key === 'S' || e.key === 'ד')) { e.preventDefault(); save(); return; }
  if (ctrl && (e.key === 'f' || e.key === 'F' || e.key === 'כ')) { e.preventDefault(); openSearch(); return; }
  if (e.key === 'F5' || (ctrl && (e.key === 'r' || e.key === 'R' || e.key === 'ר' || e.key === 'p' || e.key === 'P' || e.key === 'פ'))) { e.preventDefault(); return; }
  if (e.key === 'F11') { e.preventDefault(); toggleFull(); return; }
  if (e.key === 'Escape') {
    if (Marker.on) { Marker.off(); return; }
    if (lb.classList.contains('show')) { closeLightbox(); return; }
    const ov = document.querySelector('.overlay.show'); if (ov) { ov.classList.remove('show'); return; }
    if (Model.isOpen) { Model.close(); return; }
    if (body.classList.contains('notes-open')) { closeNotes(); return; }
    if (CSS.highlights && CSS.highlights.has('found')) { CSS.highlights.delete('found'); return; }
    if (isFull) { setFull(false); return; }
    return;
  }
  if (Marker.on && ctrl && (e.key === 'z' || e.key === 'Z' || e.key === 'ז')) { e.preventDefault(); Marker.undo(); return; }
  if (lb.classList.contains('show')) { // picture viewer: left = forward, right = back
    if (e.key === 'ArrowLeft') { e.preventDefault(); lbGo(1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); lbGo(-1); }
    return;
  }
  if (document.querySelector('.overlay.show')) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable || ctrl || e.altKey) return;
  const k = e.key;
  if (k === 'Home' && body.classList.contains('reading')) { e.preventDefault(); goHome(); return; }
  if (e.code === 'F1') return;
  if ('fFכ'.includes(k)) { toggleFull(); return; }
  if (!body.classList.contains('reading')) return;
  if (k === '+' || k === '=') { settings.size += 4; applyLook(); }
  else if (k === '-' || k === '_') { settings.size -= 4; applyLook(); }
  else if (k === '0') { settings.size = 40; settings.width = 1100; applyLook(); }
  else if ('nNמ'.includes(k)) toggleNav();
  else if ('wW\''.includes(k)) wakeBtn.click();
  else if ('eEק'.includes(k)) setEditing(!body.classList.contains('editing'));
  else if ('hHי'.includes(k)) bar.classList.toggle('hide');
});
document.addEventListener('wheel', e => {
  if (!e.ctrlKey || !body.classList.contains('reading')) return;
  e.preventDefault(); settings.size += e.deltaY < 0 ? 2 : -2; applyLook();
}, { passive: false });
// no browser menu except where editing needs copy/paste
document.addEventListener('contextmenu', e => {
  if (e.target.closest('input, textarea, [contenteditable=true]')) return;
  e.preventDefault();
});

/* ======================= marker (like ZoomIt) =======================
   Right button → the mouse becomes a red dot; drag with the right button → a red frame; left click → normal mouse.
   Ctrl+Z removes the last frame. Works on the lesson page (not in edit mode) and on a picture shown on full screen,
   where the frames stay on the picture when it is zoomed or moved. */
const Marker = (() => {
  const page = document.createElement('div'); page.id = 'marks'; document.body.appendChild(page);
  const pic = document.createElement('div'); pic.id = 'lbMarks'; lb.appendChild(pic);
  let on = false, where = null, box = null, layer = null, sx = 0, sy = 0, drawn = [];
  // a picture in the explanation panel: frames are drawn on the picture itself, so they stay on it when the panel scrolls
  const noteImg = t => t.closest('#notes .imgs figure img');
  // the layer lies exactly on the picture and follows it when it grows or shrinks (the panel is made wider or narrower);
  // the frames in it are kept in percent of the picture, so they grow and shrink with it
  const fit = (l, img) => Object.assign(l.style, { left: img.offsetLeft + 'px', top: img.offsetTop + 'px', width: img.offsetWidth + 'px', height: img.offsetHeight + 'px' });
  const figRO = new ResizeObserver(es => es.forEach(e => { const l = e.target.closest('figure')?.querySelector(':scope > .fmarks'); if (l) fit(l, e.target); }));
  function figLayer(img) {
    const fig = img.closest('figure');
    let l = fig.querySelector(':scope > .fmarks');
    if (!l) { l = document.createElement('div'); l.className = 'fmarks'; fig.appendChild(l); figRO.observe(img); }
    fit(l, img);
    return l;
  }
  function toPercent(m, l) {
    const W = l.clientWidth || 1, H = l.clientHeight || 1, px = k => parseFloat(m.style[k]);
    Object.assign(m.style, { left: px('left') / W * 100 + '%', top: px('top') / H * 100 + '%', width: px('width') / W * 100 + '%', height: px('height') / H * 100 + '%' });
  }
  const inLb = () => lb.classList.contains('show');
  const allowed = () => inLb() || (body.classList.contains('reading') && !body.classList.contains('editing') && !document.querySelector('.overlay.show'));
  const busy = (t, w = where) => w === 'lb' ? t.closest('#lbTools, .lbnav, button')
    : noteImg(t) ? null : t.closest('#bar, #notes, #nav, #niqqud, #addNote, .overlay, #lightbox, #modelWin, button, a, input, video');
  function set(v) {
    on = v; where = v ? (inLb() ? 'lb' : 'page') : null; box = null;
    body.classList.toggle('marking', on);
    if (!on) { page.innerHTML = ''; pic.innerHTML = ''; document.querySelectorAll('.fmarks').forEach(l => l.remove()); drawn = []; }
    else if (!settings.markerHint) { // explained once; the full list is in the tool's settings
      settings.markerHint = true; saveSettings();
      toast('סימון: גרירה בלחצן הימני – מסגרת · Ctrl+Z – ביטול האחרונה · לחיצה שמאלית – חזרה לעכבר. (ההסבר נמצא גם בהגדרות)', 5000);
    }
  }
  // a point in the coordinates of the layer being drawn on
  const pt = e => {
    if (layer && layer.classList.contains('fmarks')) { const r = layer.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    if (where === 'page') return [e.pageX, e.pageY];
    const r = pic.getBoundingClientRect(); return [(e.clientX - r.left) / z, (e.clientY - r.top) / z];
  };
  let swallowClick = false;
  document.addEventListener('mousedown', e => {
    if (e.button === 2) { // right button: start marking (if needed) and start a frame
      if (e.target.closest('input, textarea, [contenteditable=true]')) return;
      if (busy(e.target, on ? where : (inLb() ? 'lb' : 'page'))) return;
      if (!on) { if (!allowed()) return; set(true); }
      e.preventDefault(); e.stopPropagation(); // also stops the picture from being dragged
      layer = where === 'lb' ? pic : (noteImg(e.target) ? figLayer(noteImg(e.target)) : page);
      [sx, sy] = pt(e);
      box = document.createElement('div'); box.className = 'mark';
      if (where === 'lb') box.style.borderWidth = (4 / z) + 'px'; // 4px on screen at the current zoom
      Object.assign(box.style, { left: sx + 'px', top: sy + 'px', width: 0, height: 0 });
      layer.appendChild(box); drawn.push(box);
    } else if (e.button === 0 && on && !busy(e.target)) { // left click: back to the normal mouse
      e.preventDefault(); e.stopPropagation();
      set(false); swallowClick = true; setTimeout(() => { swallowClick = false; }, 600);
    }
  }, true);
  window.addEventListener('mousemove', e => {
    if (!box) return;
    const [x, y] = pt(e);
    Object.assign(box.style, { left: Math.min(sx, x) + 'px', top: Math.min(sy, y) + 'px', width: Math.abs(x - sx) + 'px', height: Math.abs(y - sy) + 'px' });
  });
  window.addEventListener('mouseup', () => {
    if (!box) return;
    const k = where === 'lb' ? z : 1;
    if (parseFloat(box.style.width) * k < 8 || parseFloat(box.style.height) * k < 8) box.remove(); // a plain click draws nothing
    else if (layer && layer.classList.contains('fmarks')) toPercent(box, layer);
    box = null;
  });
  // while marking, a click does not open explanations or close the picture
  document.addEventListener('click', e => { if (swallowClick || (on && !busy(e.target))) { swallowClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
  window.addEventListener('resize', () => { page.innerHTML = ''; syncPic(); });
  function syncPic() { // the frame layer lies exactly on the picture and moves and zooms with it
    Object.assign(pic.style, { left: lbImg.offsetLeft + 'px', top: lbImg.offsetTop + 'px', width: lbImg.offsetWidth + 'px', height: lbImg.offsetHeight + 'px', transform: lbImg.style.transform });
  }
  lbImg.addEventListener('load', syncPic);
  window.markerClear = () => { page.innerHTML = ''; };
  window.markerOff = () => { if (on) set(false); };
  window.markerSyncPic = syncPic;
  window.markerNewPic = () => { pic.innerHTML = ''; syncPic(); };
  window.markerPicClosed = () => { if (where === 'lb') set(false); pic.innerHTML = ''; };
  return {
    allowed,
    get on() { return on; },
    toggle() { set(!on); },
    off() { if (on) set(false); },
    undo() { while (drawn.length) { const m = drawn.pop(); if (m.isConnected) { m.remove(); break; } } }
  };
})();

/* ======================= toolbar auto-hide ======================= */
let hideT;
function wakeBar() {
  bar.classList.remove('hide'); clearTimeout(hideT);
  hideT = setTimeout(() => { if (!bar.matches(':hover') && !body.classList.contains('editing')) bar.classList.add('hide'); }, 3000);
}
document.addEventListener('mousemove', wakeBar);

/* ======================= start ======================= */
(async function start() {
  const t0 = performance.now();
  applyIcons();
  Trans.init({ textEl, cur: () => cur, setDirty, toast, esc, TF });
  index = await Host.index();
  if (!index) { document.body.innerHTML = '<p style="font:20px sans-serif;padding:40px">הכלי אינו זמין כאן.</p>'; return; }
  settings = { ...DEFAULTS, ...Host.settings() };
  state = { last: null, pos: {}, ...(await Host.readJSON('user/state.json', {})) };
  editedSet = new Set(index.edited || []);
  Model.setList(index.models);
  body.classList.toggle('no-mnum', !!settings.hideMnum);
  applyLook(false);
  applyWake();
  if (settings.openMode === 'last' && state.last && index.masechtot.some(m => m.id === state.last && m.have)) await openMasechet(state.last);
  else { body.classList.add('home'); renderHome(); }
  if (!cur) { body.classList.remove('reading'); body.classList.add('home'); renderHome(); }
  Host.started();
})();
for (const ev of ['beforeunload', 'pagehide']) window.addEventListener(ev, () => { if (cur && (textDirty || notesDirty || transDirty)) save(true); });

/* ======================= the program around the page ======================= */
// the tab is closed or the program moves on: keep what was changed
window.ykFlush = () => { commitNoteText(); return cur && (textDirty || notesDirty || transDirty) ? save(true) : Promise.resolve(true); };
// a setting was changed in the program's settings
window.ykSettings = async s => {
  const was = settings; settings = { ...DEFAULTS, ...s };
  applyLook(); body.classList.toggle('no-mnum', !!settings.hideMnum);
  if (cur && (was.niqqud !== settings.niqqud || was.punct !== settings.punct || was.paras !== settings.paras || was.hideMnum !== settings.hideMnum)) applyFilters();
  applyWake();
  if (was.modelBtn !== settings.modelBtn) { Model.setList(index && index.models); if (settings.modelBtn === false) Model.close(); }
  if (!!was.ribi !== !!settings.ribi && cur && !editedSet.has(cur.id) && !textDirty) { const id = cur.id, a = currentAnchor(), i = a ? [...textEl.children].indexOf(a.el) : -1; cur = null; await openMasechet(id, () => { const el = textEl.children[i]; if (el) restoreAnchor({ el, frac: a.frac }); }); }
};
// the library, the user's files or the models changed (an import, a model added)
window.ykRefresh = async () => {
  const ix = await Host.index(); if (!ix) return;
  index = ix; editedSet = new Set(index.edited || []); Model.setList(index.models);
  state = { last: null, pos: {}, ...(await Host.readJSON('user/state.json', {})) };
  if (cur && !(textDirty || notesDirty || transDirty)) { const id = cur.id; cur = null; await openMasechet(id); }
  else if (!cur) renderHome();
};
window.ykResetPlaces = all => {
  if (all) { state.pos = {}; state.last = null; } else if (cur) delete state.pos[cur.id]; else return false;
  saveState(true); if (body.classList.contains('home')) renderHome();
  return true;
};
window.ykState = () => ({ cur: cur && cur.name, home: body.classList.contains('home') });
