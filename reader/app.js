"use strict";
/* =====================================================================
   אהלי קדם — קורא ספרים אופליין לספריית טקסטים בפורמט אוצריא
   קובץ יחיד; אין צורך באינטרנט. נבדק בכרום ובאדג'.
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
function toast(msg, ms = 2200){ const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast._t); toast._t = setTimeout(() => t.style.display = 'none', ms); }

/* ---------------- settings ---------------- */
const DEF = {
  fs: 22, cfs: 17, lh: 1.75, font: '', theme: 'light', mgcols: 3, layout: 'below', boxh: 70,
  nikud: true, teamim: true, vn: true, fn: true, fninline: false, abb: false, emnm: true, aliyah: true,
  par: true, treeMode: 'cat', cats: null, catMap: {}, watch: [], watchSec: 20, autoIndex: true, justify: true, jaArabic: false, hashem: false, rashi: false, pg: true, fnMode: 'popup', dictClick: false, ctxmenu: true, infinite: false, pairs: {}, synHide: [], synSkipEmpty: true, tabs: null, tabIdx: 0, notes: {}, vcols: 2, vboxh: 45, showEmpty: false, boxChapter: false, useIndex: true, cmpIgnore: true, cmpPlene: false, cmpOnly: false, cmpA: null, cmpB: null, shva: false, dagesh: false, censor: false, flow: false, sync: true, vtools: true,
  mode: {}, sel: {}, bookmarks: [], history: [], overrides: {}, libOpen: true, lastPlace: null
};
let S = Object.assign({}, DEF);
try { Object.assign(S, JSON.parse(localStorage.getItem('ohalei-kedem') || '{}')); } catch(e){}
function save(){ try { localStorage.setItem('ohalei-kedem', JSON.stringify(S)); } catch(e){} }
function applySettings(){
  const r = document.documentElement.style, b = document.body.classList;
  r.setProperty('--fs', S.fs + 'px'); r.setProperty('--cfs', S.cfs + 'px'); r.setProperty('--lh', S.lh);
  r.setProperty('--mgcols', S.mgcols); r.setProperty('--vboxh', S.vboxh + 'vh'); r.setProperty('--boxh', S.boxh + 'vh');
  if (S.font) { r.setProperty('--font', `"${S.font}",serif`); r.setProperty('--cfont', `"${S.font}",serif`); }
  else { r.removeProperty('--font'); r.removeProperty('--cfont'); }
  b.remove('theme-sepia','theme-dark'); if (S.theme !== 'light') b.add('theme-' + S.theme);
  b.toggle('novn', !S.vn); b.toggle('nofn', !S.fn); b.toggle('fninline', S.fninline); b.toggle('expandabb', S.abb);
  b.toggle('noemnm', !S.emnm); b.toggle('noaliyah', !S.aliyah); b.toggle('nopar', !S.par);
  b.toggle('markshva', S.shva); b.toggle('justify', S.justify !== false); b.toggle('rashifont', S.rashi); b.toggle('nopg', !S.pg); b.toggle('boxchap', S.boxChapter); b.toggle('markdagesh', S.dagesh); b.toggle('censor', S.censor);
  $('#lib').classList.toggle('hidden', !S.libOpen); $('#bLib').classList.toggle('on', S.libOpen);
}

/* ---------------- Hebrew helpers ---------------- */
const HV = {'א':1,'ב':2,'ג':3,'ד':4,'ה':5,'ו':6,'ז':7,'ח':8,'ט':9,'י':10,'כ':20,'ך':20,'ל':30,'מ':40,'ם':40,'נ':50,'ן':50,'ס':60,'ע':70,'פ':80,'ף':80,'צ':90,'ץ':90,'ק':100,'ר':200,'ש':300,'ת':400};
function gem(s){
  s = String(s).replace(/[׳״'"`\s]/g, '');
  if (!s || s.length > 6) return NaN;
  let sum = 0, prev = 1e9;
  for (let i = 0; i < s.length; i++){
    const v = HV[s[i]]; if (!v) return NaN;
    const pair = s.slice(i, i + 2);
    if (!(pair === 'טו' || pair === 'טז') && !(i > 0 && (s.slice(i - 1, i + 1) === 'טו' || s.slice(i - 1, i + 1) === 'טז'))) {
      if (v > prev && !(prev === 400 && v === 400)) return NaN;
    }
    sum += v; prev = v;
  }
  return sum;
}
function heb(n){
  if (!(n > 0)) return String(n);
  let s = '', x = n;
  const T = [[400,'ת'],[300,'ש'],[200,'ר'],[100,'ק'],[90,'צ'],[80,'פ'],[70,'ע'],[60,'ס'],[50,'נ'],[40,'מ'],[30,'ל'],[20,'כ'],[10,'י'],[9,'ט'],[8,'ח'],[7,'ז'],[6,'ו'],[5,'ה'],[4,'ד'],[3,'ג'],[2,'ב'],[1,'א']];
  for (const [v, c] of T) while (x >= v) { if (x === 15) { s += 'טו'; x = 0; break; } if (x === 16) { s += 'טז'; x = 0; break; } s += c; x -= v; }
  return s.length === 1 ? s + '׳' : s.slice(0, -1) + '״' + s.slice(-1);
}
function dafLabel(v){ return heb(Math.floor(v / 2)) + (v % 2 ? ':' : '.'); }
const stripTags = s => String(s).replace(/<[^>]*>/g, '');
const NIKUD_RE = /[ְ-ׇּֿׁׂׅׄ]/g;
const TEAMIM_RE = /[\u0591-\u05AF\u05BD\u05C0\u05C6]/g;
const stripAllMarks = s => s.replace(/[֑-ׇ]/g, m => m === '־' ? ' ' : '');
const FINAL = {'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
const ALIAS = {
  'תהילימ':'תהלימ','ישעיה':'ישעיהו','ירמיה':'ירמיהו','עירובינ':'ערובינ','קדושינ':'קידושינ','עוקצימ':'עוקצינ','עקצינ':'עוקצינ',
  'מידות':'מדות','ביכורימ':'בכורימ','נידה':'נדה','מכשירימ':'מכשירינ','דהי':'דברי הימימ','שהש':'שיר השירימ','יחזקל':'יחזקאל',
  'בראשיה':'בראשית','איכא':'איכה','שופטימ':'שופטימ','אבות דרבי נתנ':'אבות דרבי נתנ'
};
function norm(s){
  s = stripAllMarks(stripTags(String(s)));
  s = s.replace(/["'׳״`’‘”“]/g, '').replace(/[-–—_,.:;()\[\]{}!?\/\\]/g, ' ').replace(/[ךםןףץ]/g, c => FINAL[c]);
  let t = s.split(/\s+/).filter(Boolean).map(w => ALIAS[w] || w).join(' ');
  for (const k in ALIAS) if (k.includes(' ') && t.includes(k)) t = t.split(k).join(ALIAS[k]);
  return t.trim();
}
const TANAKH = ['בראשית','שמות','ויקרא','במדבר','דברים','יהושע','שופטים','שמואל א','שמואל ב','מלכים א','מלכים ב','ישעיהו','ירמיהו','יחזקאל','הושע','יואל','עמוס','עבדיה','יונה','מיכה','נחום','חבקוק','צפניה','חגי','זכריה','מלאכי','תהלים','משלי','איוב','שיר השירים','רות','איכה','קהלת','אסתר','דניאל','עזרא','נחמיה','דברי הימים א','דברי הימים ב'];
const TANAKH_N = new Set(TANAKH.map(norm));
const TORAH_N = new Set(TANAKH.slice(0, 5).map(norm));
const PREFIX_WORDS = /^(פרק|פסוק|פסוקים|משנה|משניות|הלכה|הלכות|סימן|סעיף|מזמור|פרשה|פרשת|פיסקא|פסקא|פסקה|אות|מאמר|שער|דף|דבור|דיבור|תשובה|שאלה|מצוה|מצווה|ספר|חלק|עמוד)\s+/;

/* heading -> {kind:'num'|'daf'|'other', val} */
function parseHeading(text){
  let t = stripAllMarks(stripTags(text)).replace(/\s+/g, ' ').trim();
  let m = t.match(/^(?:דף\s+)?([א-ת][א-ת׳״'"]{0,5})\s*([.:])$/);
  if (m) { const g = gem(m[1]); if (g > 0) return {kind:'daf', val: g * 2 + (m[2] === ':' ? 1 : 0)}; }
  m = t.match(/^(?:דף\s+)?([א-ת][א-ת׳״'"]{0,5})\s+(?:עמוד|ע["״'׳]?)\s*([אב])['׳]?$/);
  if (m) { const g = gem(m[1]); if (g > 0) return {kind:'daf', val: g * 2 + (m[2] === 'ב' ? 1 : 0)}; }
  m = t.match(/^(\d+)([ab])$/); if (m) return {kind:'daf', val: +m[1] * 2 + (m[2] === 'b' ? 1 : 0)};
  let t2 = t.replace(/^[\[(]\s*|\s*[\])]$/g, '').replace(PREFIX_WORDS, '').trim();
  const ow = ordinalWords(t2); if (ow) return {kind:'num', val: ow, end: ow};
  const nm = t.replace(/^[\[(]\s*|\s*[\])]$/g, '').match(/^(מסכת|מסכתא|הלכות|ספר|פרשת|סדר)\s+(.{2,60})$/);
  if (nm && !(gem(nm[2]) > 0)) return {kind:'name', val: norm(nm[2]), label: nm[2]};
  m = t2.match(/^([א-ת][א-ת׳״'"]{0,6})(?:\s*[-–]\s*([א-ת׳״'"\d]+))?$/);
  if (m) { const g = gem(m[1]); if (g > 0) { const e2 = m[2] ? (gem(m[2]) || +m[2]) : 0; return {kind:'num', val: g, end: e2 > g ? e2 : g}; } }
  m = t2.match(/^(\d{1,4})(?:\s*[-–]\s*(\d+))?$/); if (m) return {kind:'num', val: +m[1], end: m[2] && +m[2] > +m[1] ? +m[2] : +m[1]};
  return {kind:'other', val: null};
}
function unitLabel(kind, v){ return v == null ? '' : kind === 'daf' ? dafLabel(v) : kind === 'name' ? String(v) : heb(v); }
const ORD1 = {'ראשון':1,'ראשונה':1,'שני':2,'שנייה':2,'שניה':2,'שלישי':3,'שלישית':3,'שלשי':3,'רביעי':4,'רביעית':4,'חמישי':5,'חמשי':5,'חמישית':5,'שישי':6,'ששי':6,'שישית':6,'שביעי':7,'שביעית':7,'שמיני':8,'שמינית':8,'תשיעי':9,'תשיעית':9,'עשירי':10,'עשירית':10};
const UNITW = {'אחד':1,'אחת':1,'שנים':2,'שתים':2,'שני':2,'שתי':2,'שלשה':3,'שלושה':3,'שלש':3,'שלוש':3,'ארבעה':4,'ארבע':4,'חמשה':5,'חמישה':5,'חמש':5,'ששה':6,'שישה':6,'שש':6,'שבעה':7,'שבע':7,'שמונה':8,'תשעה':9,'תשע':9};
const TENW = {'עשרים':20,'שלשים':30,'שלושים':30,'ארבעים':40,'חמשים':50,'חמישים':50};
function ordinalWords(t){
  const w = stripAllMarks(t).replace(/["'׳״]/g, '').trim().split(/\s+/);
  if (!w.length || w.length > 4) return 0;
  if (w.length === 1 && ORD1[w[0]]) return ORD1[w[0]];
  if (w.length === 1 && TENW[w[0]]) return TENW[w[0]];
  if (w.length === 2 && UNITW[w[0]] && /^(עשר|עשרה)$/.test(w[1])) return 10 + UNITW[w[0]];
  if (w.length === 2 && UNITW[w[0]] && /^ו/.test(w[1]) && TENW[w[1].slice(1)]) return TENW[w[1].slice(1)] + UNITW[w[0]];
  if (w.length === 2 && TENW[w[0]] && /^ו/.test(w[1]) && UNITW[w[1].slice(1)]) return TENW[w[0]] + UNITW[w[1].slice(1)];
  if (w.length === 3 && TENW[w[0]] && w[1] === 'ו' && UNITW[w[2]]) return TENW[w[0]] + UNITW[w[2]];
  return 0;
}

/* ---------------- IndexedDB ---------------- */
const IDB = {
  db: null,
  async open(){ if (this.db) return this.db; this.db = await new Promise((res, rej) => { const r = indexedDB.open('ohalei-kedem', 3); r.onupgradeneeded = () => { const d = r.result; for (const st of ['kv', 'idx', 'files']) if (!d.objectStoreNames.contains(st)) d.createObjectStore(st); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); return this.db; },
  async get(k){ try { const db = await this.open(); return await new Promise((res) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); }); } catch(e){ return undefined; } },
  async set(k, v){ return this.put('kv', k, v); },
  async put(st, k, v){ try { const db = await this.open(); await new Promise((res) => { const tx = db.transaction(st, 'readwrite'); tx.objectStore(st).put(v, k); tx.oncomplete = res; tx.onerror = res; }); } catch(e){} },
  async del(st, k){ try { const db = await this.open(); await new Promise((res) => { const tx = db.transaction(st, 'readwrite'); tx.objectStore(st).delete(k); tx.oncomplete = res; tx.onerror = res; }); } catch(e){} },
  async clear(st){ try { const db = await this.open(); await new Promise((res) => { const tx = db.transaction(st, 'readwrite'); tx.objectStore(st).clear(); tx.oncomplete = res; tx.onerror = res; }); } catch(e){} }
};

/* ---------------- Library ---------------- */
const LIB = { roots: [], files: [], byPath: new Map(), books: [], keyMap: new Map(), shortMap: new Map(), titleMap: new Map(), ready: false, tree: null };
const SUPPORTED = /\.(txt|docx|doc|odt|pdf|json)$/i;
const COMM_DIR = /^(מפרשי|מפרשים|פרשני|תרגומים|פירושי|פירושים|ביאורים|נושאי כלים)/;
const TRANS_DIR = /^(תרגומים|תרגום)/;
const CANON_DIR = /^(תנ״ך|תנ"ך|תנך|תלמוד בבלי|תלמוד ירושלמי|משנה נוסח הדפוסים|משנה|תוספתא|מקרא)$/;
function collectionOf(dirs, title){
  const hay = [title || ''].concat(dirs.slice().reverse());
  for (const d of hay) {
    if (/(^|\s)בבלי(\s|$)/.test(d) || /תלמוד בבלי/.test(d)) return 'בבלי';
    if (/(^|\s)ירושלמי(\s|$)/.test(d) && !/תרגום/.test(d)) return 'ירושלמי';
    if (/תוספתא/.test(d)) return 'תוספתא';
    if (/(^|\s)משנה(\s|$)/.test(d) && !/משנה תורה/.test(d)) return 'משנה';
  }
  return '';
}

async function walkHandle(dir, prefix, out){
  for await (const [name, h] of dir.entries()) {
    if (name.startsWith('.')) continue;
    const p = prefix + '/' + name;
    if (h.kind === 'directory') await walkHandle(h, p, out);
    else out.push({ path: p, name, getFile: () => h.getFile() });
  }
}
async function readTitle(file){
  const head = await file.slice(0, 1500).text();
  const m = head.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  return m ? stripTags(m[1]).trim() : '';
}
async function scanLibrary(){
  setProg(2); $('#libstat').textContent = 'סורק את התיקיות…';
  const raw = [];
  for (const r of LIB.roots) {
    try {
      if (r.idb) { for (const x of await addedFiles()) raw.push({ path: x.key, name: x.name, getFile: async () => new File([x.blob], x.name, { lastModified: x.t }) }); }
      else if (r.handle) await walkHandle(r.handle, r.name, raw);
      else for (const f of r.files) raw.push({ path: r.name + '/' + f.webkitRelativePath.split('/').slice(1).join('/'), name: f.name, getFile: async () => f });
    } catch(e) { console.warn('scan failed', r.name, e); toast('לא ניתן לקרוא את התיקייה ' + r.name); }
  }
  const cache = (await IDB.get('titles')) || {};
  const files = [];
  let i = 0;
  for (const f of raw) {
    i++;
    if (i % 50 === 0) { setProg(2 + 90 * i / raw.length); $('#libstat').textContent = `קורא כותרות ${i}/${raw.length}…`; await sleep(0); }
    const ext = (f.name.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
    const parts = f.path.split('/');
    const rec = { path: f.path, name: f.name.replace(/\.[^.]+$/, ''), ext, dirs: parts.slice(0, -1), getFile: f.getFile, supported: SUPPORTED.test(f.name), title: '' };
    if (rec.supported) {
      try {
        const file = await f.getFile();
        rec.size = file.size; rec.mtime = file.lastModified;
        const ck = f.path + '|' + file.size + '|' + file.lastModified;
        if (cache[ck] !== undefined) rec.title = cache[ck];
        else { rec.title = ext === 'txt' ? await readTitle(file) : rec.name; cache[ck] = rec.title; }
      } catch(e) { rec.supported = false; }
    }
    files.push(rec);
  }
  IDB.set('titles', cache);
  files.sort((a, b) => a.path.localeCompare(b.path, 'he'));
  files.forEach((f, idx) => f.id = idx);
  LIB.files = files; LIB.byPath = new Map(files.map(f => [f.path, f]));
  buildLinks();
  buildSynIndex();
  buildTree();
  LIB.ready = true;
  setProg(0);
  const nb = files.filter(f => f.supported).length, nc = files.filter(f => f.target != null).length;
  updateLibStat();
}

/* ---------------- automatic linking ---------------- */
function tokensOf(s){ return norm(s).split(' ').filter(Boolean); }
function findKey(tokens, ctx, excludeId){
  // longest contiguous token window that is a known book key
  for (let len = Math.min(tokens.length, 6); len >= 1; len--) {
    for (let i = 0; i + len <= tokens.length; i++) {
      const k = tokens.slice(i, i + len).join(' ');
      const id = LIB.keyMap.get(k);
      if (id != null && id !== excludeId) return { id, i, len };
      const shorts = LIB.shortMap.get(k);
      if (shorts) {
        let c = shorts.filter(x => x.id !== excludeId);
        if (c.length > 1 && ctx) c = c.filter(x => x.coll === ctx).length ? c.filter(x => x.coll === ctx) : c;
        if (c.length > 1) { const noColl = c.filter(x => !x.coll); if (noColl.length === 1 && !ctx) c = noColl; }
        if (c.length === 1) return { id: c[0].id, i, len };
      }
    }
  }
  return null;
}
function buildLinks(){
  const F = LIB.files.filter(f => f.supported);
  LIB.keyMap = new Map(); LIB.shortMap = new Map(); LIB.titleMap = new Map();
  for (const f of F) {
    f.target = null; f.role = null; f.label = ''; f.group = ''; f.children = []; f.versions = [];
    f.title = f.title || f.name;
    f.coll = collectionOf(f.dirs, f.title);
    const commIdx = f.dirs.findIndex(d => COMM_DIR.test(d));
    f.commRoot = commIdx;
    f.commish = commIdx >= 0 || /(^|\s)על\s/.test(f.title) || /^הערות(\s|$)/.test(f.name) || /(^|\s)על\s/.test(f.name);
    const nt = norm(f.title);
    if (!LIB.titleMap.has(nt)) LIB.titleMap.set(nt, f.id);
    const nn = norm(f.name);
    if (!LIB.titleMap.has(nn)) LIB.titleMap.set(nn, f.id);
  }
  // bases + versions
  const groups = new Map();
  for (const f of F) {
    if (f.commish) continue;
    const k2 = norm((f.coll && !norm(f.name).startsWith(norm(f.coll)) ? f.coll + ' ' : '') + f.name);
    f.k2 = k2;
    if (!groups.has(k2)) groups.set(k2, []);
    groups.get(k2).push(f);
  }
  for (const [k2, g] of groups) {
    const score = f => (norm(f.title) === k2 ? 4 : 0) + (f.dirs.some(d => CANON_DIR.test(d)) ? 3 : 0) + (/נוסח הדפוסים/.test(f.path) ? 2 : 0) - f.dirs.length * 0.1;
    g.sort((a, b) => score(b) - score(a));
    const p = g[0];
    setKey(k2, p.id); setKey(norm(p.title), p.id);
    const versionOK = f => f.coll ? f.coll === p.coll : (TANAKH_N.has(k2) && f.dirs.some(d => /^(תנ״ך|תנ"ך|תנך|מקרא|כתר|נוסח|כתבי יד)/.test(d)));
    for (const f of g.slice(1)) {
      if (!versionOK(f)) { setKey(norm(f.dirs[f.dirs.length - 1] + ' ' + f.name), f.id); setKey(norm(f.title), f.id); continue; }
      f.role = 'version'; f.target = p.id; p.versions.push(f.id);
      const diff = f.dirs.find((d, i) => d !== p.dirs[i]) || f.title;
      f.label = diff; f.group = 'נוסחים';
    }
    setKey(k2, p.id);
    setKey(norm(p.title), p.id);
    const sn = norm(p.name);
    if (!LIB.shortMap.has(sn)) LIB.shortMap.set(sn, []);
    LIB.shortMap.get(sn).push({ id: p.id, coll: p.coll });
  }
  function setKey(k, id){ if (k && !LIB.keyMap.has(k)) LIB.keyMap.set(k, id); }
  // commentaries
  for (const f of F) {
    if (!f.commish) continue;
    const chain = f.commRoot >= 0 ? f.dirs.slice(f.commRoot + 1) : [];
    const chainTok = new Set(chain.flatMap(tokensOf));
    let hit = null, labelBase = '';
    const onT = f.title.split(/\s+על\s+/);
    if (onT.length > 1) {
      labelBase = onT[0].trim();
      const rest = onT.slice(1).join(' על ');
      const exact = LIB.titleMap.get(norm(rest));
      if (!LIB.keyMap.has(norm(rest)) && exact != null && exact !== f.id) hit = { id: exact, i: 0, len: 0 };
      if (!hit) hit = findKey(tokensOf(rest), f.coll, f.id);
      if (!hit && exact != null && exact !== f.id) hit = { id: exact, i: 0, len: 0 };
      if (!hit && f.coll) hit = findKey(tokensOf(f.coll + ' ' + rest), f.coll, f.id);
    }
    let tt = [];
    if (!hit) {
      tt = tokensOf(f.title).filter(t => !chainTok.has(t));
      if (!tt.length) tt = tokensOf(f.title);
      hit = findKey(tt, f.coll, f.id);
    }
    if (!hit) { const nt = tokensOf(f.name).filter(t => !chainTok.has(t)); hit = findKey(nt, f.coll, f.id) || (f.coll ? findKey(tokensOf(f.coll + ' ' + f.name), f.coll, f.id) : null); if (hit) tt = nt; }
    if (!hit) continue;
    let tgt = LIB.files[hit.id];
    if (tgt.role === 'version' && tgt.target != null) tgt = LIB.files[tgt.target];
    f.target = tgt.id;
    f.role = (f.commRoot >= 0 && TRANS_DIR.test(f.dirs[f.commRoot])) ? 'trans' : 'comm';
    {
      const tgtTok = new Set(tokensOf(tgt.title).concat(tokensOf(tgt.name), tokensOf(f.dirs[f.commRoot] || ''), ['על']));
      const keep = w => { const n = norm(w); return n && !tgtTok.has(n) && !chainTok.has(n); };
      let lab;
      if (chain.length) {
        lab = chain[0] + (chain.length > 1 ? ' (' + chain.slice(1).join(', ') + ')' : '');
        const extra = f.title.split(/\s+/).filter(keep).join(' ');
        if (extra) lab += ' – ' + extra;
      } else if (labelBase) {
        lab = labelBase;
        const restWords = f.title.split(/\s+על\s+/).slice(1).join(' על ').split(/\s+/);
        const extra = restWords.filter(keep).join(' ');
        if (extra && hit.len) lab += ' – ' + extra;
      } else lab = f.title.split(/\s+/).filter(keep).join(' ');
      f.label = lab || f.title;
    }
    f.group = f.commRoot >= 0 ? f.dirs[f.commRoot] : (f.dirs.find(d => /^(ראשונים|אחרונים|מחברי זמננו|מפרשים)$/.test(d)) || 'פירושים');
  }
  // user overrides
  for (const [path, tp] of Object.entries(S.overrides || {})) {
    const f = LIB.byPath.get(path); if (!f) continue;
    if (!tp) { f.target = null; f.role = null; continue; }
    const t = LIB.byPath.get(tp.path); if (!t) continue;
    f.target = t.id; f.role = tp.role || f.role || 'comm'; if (tp.label) f.label = tp.label; if (!f.label) f.label = f.title; f.group = f.group || 'קישורים ידניים';
  }
  for (const f of F) { f.children = []; f.versions = []; }
  for (const f of F) if (f.target != null && f.role !== 'version') LIB.files[f.target].children.push(f.id);
  for (const f of F) if (f.target != null && f.role === 'version') LIB.files[f.target].versions.push(f.id);
  // disambiguate duplicate labels under the same target
  for (const f of F) {
    const seen = new Map();
    for (const id of f.children.concat(f.versions)) {
      const c = LIB.files[id]; const k = norm(c.label);
      if (seen.has(k)) { c.label += ' · ' + (c.dirs[1] || ''); if (seen.has(norm(c.label))) c.label += ' · ' + (c.dirs[c.dirs.length - 1] || ''); if (norm(c.label) === k) c.label += ' ' + c.id; }
      seen.set(norm(c.label), 1);
    }
  }
}

/* ---------------- book parsing ---------------- */
const CACHE = new Map(); // id -> parsed
async function loadBook(id){
  if (CACHE.has(id)) { const b = CACHE.get(id); CACHE.delete(id); CACHE.set(id, b); return b; }
  const meta = LIB.files[id];
  const text = await getBookText(meta);
  const b = parseBook(text, meta);
  CACHE.set(id, b);
  let total = 0; for (const x of CACHE.values()) total += x.size;
  for (const [k, x] of CACHE) { if (total < 60e6 || CACHE.size < 4) break; if (k !== id) { CACHE.delete(k); total -= x.size; } }
  return b;
}
function parseBook(text, meta){
  const rawLines = text.replace(/^﻿/, '').split(/\r?\n/);
  const E = []; // entries
  const hcount = {}, kinds = {};
  let bracketLines = 0, textLines = 0;
  for (let i = 0; i < rawLines.length; i++) {
    const L = rawLines[i];
    const m = L.match(/^\s*<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>\s*$/i);
    if (m) {
      const lv = +m[1]; const t = stripTags(m[2]).trim();
      const ph = lv === 1 ? {kind:'other', val:null} : parseHeading(m[2]);
      E.push({ h: lv, text: t, html: m[2], ph, raw: i });
      if (lv > 1) { hcount[lv] = (hcount[lv] || 0) + 1; kinds[lv] = kinds[lv] || {num:0, daf:0, other:0, name:0}; kinds[lv][ph.kind]++; }
    } else if (L.trim()) {
      E.push({ html: L, raw: i }); textLines++;
      if (/^\s*\[[א-ת]{1,3}\]/.test(L)) bracketLines++;
    }
  }
  // which heading levels carry addresses
  const levels = Object.keys(hcount).map(Number).sort();
  const dom = {};
  for (const lv of levels) {
    const k = kinds[lv]; const nd = k.num + k.daf;
    if (nd >= 1 && nd >= k.other * 0.5 && nd >= 0.3 * hcount[lv]) dom[lv] = k.daf > k.num ? 'daf' : 'num';
    else if (k.name >= 1 && k.name >= 0.5 * hcount[lv]) dom[lv] = 'name';
  }
  // a "name" level (מסכת / הלכות) counts only above a numbered level
  for (const lv of levels) if (dom[lv] === 'name' && !levels.some(l2 => l2 > lv && (dom[l2] === 'num' || dom[l2] === 'daf'))) delete dom[lv];
  const addrLevels = levels.filter(lv => dom[lv]);
  // contiguous from the top only (skip levels that are only labels)
  const useBrackets = bracketLines > 0.15 * textLines && bracketLines > 3;
  const cur = {}, curEnd = {}; let ord = 0, lastBr = 0;
  const units = []; let unit = null;
  const firstAL = addrLevels.find(lv => dom[lv] === 'num' || dom[lv] === 'daf') ?? addrLevels[0];
  const ud = firstAL != null ? addrLevels.indexOf(firstAL) + 1 : 0;
  const nameText = {};
  function newUnit(title, val, startIdx){ unit = { title, val, start: startIdx, end: startIdx, lines: 0 }; units.push(unit); }
  const unitVal = () => { const a = []; for (const lv of addrLevels.slice(0, ud)) { if (cur[lv] == null) return null; a.push(cur[lv]); } return a.join('.'); };
  for (let idx = 0; idx < E.length; idx++) {
    const e = E[idx];
    if (e.h) {
      if (e.h === 1) { continue; }
      if (dom[e.h]) {
        const p = e.ph;
        if (p.kind === dom[e.h]) { cur[e.h] = p.val; curEnd[e.h] = p.end || p.val; for (const lv of addrLevels) if (lv > e.h) delete cur[lv]; ord = 0; lastBr = 0; e.sets = true; }
        else if (p.kind === 'other') { cur[e.h] = null; for (const lv of addrLevels) if (lv > e.h) delete cur[lv]; ord = 0; e.sets = true; }
        else e.label = true;
      }
      if (dom[e.h] === 'name' && e.sets) nameText[e.h] = e.text;
      if (firstAL != null && e.sets && e.h < firstAL && dom[e.h]) newUnit(e.text, null, idx);
      else if (firstAL != null ? (e.h === firstAL && e.sets) : (e.h === 2 || (!hcount[2] && e.h === Math.min(...levels)))) newUnit((firstAL != null ? addrLevels.slice(0, ud - 1).map(lv => nameText[lv]).filter(Boolean).concat([e.text]).join(' · ') : e.text), firstAL != null ? unitVal() : null, idx);
      e.addr = addrOf();
      continue;
    }
    // text line
    if (useBrackets) { const bm = e.html.match(/^\s*\[([א-ת]{1,3})\]/); if (bm) { const g = gem(bm[1]); if (g > 0) lastBr = g; } ord = lastBr || ord + 0; if (!lastBr) ord++; }
    else ord++;
    e.ord = ord;
    e.addr = addrOf();
    if (e.addr && e.addr.length) { const lv = addrLevels[e.addr.length - 1]; if (curEnd[lv] > e.addr[e.addr.length - 1]) e.rend = curEnd[lv]; }
    if (!unit) newUnit(firstAL != null ? 'פתיחה' : (meta.title || ''), null, idx);
    unit.lines++;
  }
  function addrOf(){
    const a = [];
    for (const lv of addrLevels) { if (!(lv in cur)) break; if (cur[lv] == null) return null; a.push(cur[lv]); }
    return a;
  }
  // drop empty units (e.g. a tractate heading directly followed by a chapter heading)
  for (let u = units.length - 2; u >= 0; u--) if (!units[u].lines) { units[u + 1].start = units[u].start; units.splice(u, 1); }
  // fill unit ends
  for (let u = 0; u < units.length; u++) units[u].end = u + 1 < units.length ? units[u + 1].start : E.length;
  // books with no headings: chunk
  if (!units.length) newUnit(meta.title || '', null, 0), units[0].end = E.length;
  if (units.length === 1 && E.length > 600 && firstAL == null) {
    const big = units.pop(); for (let s = 0; s < E.length; s += 400) units.push({ title: `עמוד ${heb(s / 400 + 1)}`, val: null, start: s, end: Math.min(E.length, s + 400) });
  }
  const depth = addrLevels.length;
  const b = { id: meta.id, meta, E, units, depth, ud, addrLevels, dom, kind0: dom[firstAL] || 'num', size: text.length, rawToIdx: null, mapCache: new Map(), parsha: null };
  // line keys for base use
  b.unitOfVal = new Map(); units.forEach((u, i) => { if (u.val != null && !b.unitOfVal.has(String(u.val))) b.unitOfVal.set(String(u.val), i); });
  return b;
}
function lineKey(b, e){ if (e.h || !e.addr || e.addr.length < b.depth || b.depth === 0) return null; return e.addr.slice(0, b.depth).join('.') + '#' + e.ord; }
function unitIndexOfEntry(b, idx){ let lo = 0, hi = b.units.length - 1, r = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (b.units[m].start <= idx) { r = m; lo = m + 1; } else hi = m - 1; } return r; }
function rawToEntry(b, raw){ let best = 0; for (let i = 0; i < b.E.length; i++) { if (b.E[i].raw <= raw) best = i; else break; } return best; }

/* map commentary c onto base b: Map(unitVal -> [{key,label,idx:[]}]) */
function mapOnto(c, b){
  if (c.mapCache.has(b.id)) return c.mapCache.get(b.id);
  const res = new Map();
  const db = b.depth, dc = c.depth, meta = c.meta;
  const align = (meta.role === 'version' || meta.role === 'trans') && dc === db;
  let last = null;
  if (db > 0) for (let i = 0; i < c.E.length; i++) {
    const e = c.E[i];
    if (e.h) { last = null; continue; }
    if (!e.addr || !e.addr.length) continue;
    let key, label;
    if (align) { if (e.addr.length < db) continue; key = e.addr.slice(0, db).join('.') + '#' + e.ord; label = heb(e.ord); }
    else if (dc >= db + 1 && e.addr.length >= db + 1) { key = e.addr.slice(0, db).join('.') + '#' + e.addr[db]; label = unitLabel(c.dom[c.addrLevels[db]], e.addr[db]); if (e.rend && e.addr.length === db + 1) label += '-' + heb(e.rend).replace(/[׳״]/g, ''); }
    else { key = e.addr.slice(0, Math.min(db, e.addr.length)).join('.'); label = ''; }
    if (e.addr.length < (b.ud || 1)) continue;
    const uv = e.addr.slice(0, b.ud || 1).join('.');
    if (!res.has(uv)) res.set(uv, []);
    const arr = res.get(uv);
    if (last && last.key === key && arr[arr.length - 1] === last) last.idx.push(i);
    else { last = { key, label, idx: [i], v1: (!align && e.rend && e.addr.length === db + 1) ? e.rend : null }; arr.push(last); }
  }
  c.mapCache.set(b.id, res);
  return res;
}

/* ---------------- HTML rendering of a line ---------------- */
const ALLOWED = new Set(['B','I','U','EM','STRONG','BIG','SMALL','SUP','SUB','SPAN','BR','ABB','OPENABB','EMNM','ALIYAH','DIV','CENSORED','UNCENSORED','DOTS','FONT','S','STRIKE','Q','CITE','A','MARK','P','UL','OL','LI','TABLE','TR','TD','TH','TBODY','HR','CODE','PRE','BLOCKQUOTE']);
const tpl = document.createElement('template');
let REF_RE = null;
function buildRefRe(){
  const names = new Set();
  for (const k of LIB.keyMap.keys()) if (k.length >= 2) names.add(k);
  // references written in the text are like (בראשית א׳:ג׳) or (שמות כ״ה, ח) or (בבלי ביצה ב.)
  REF_RE = /\(([^()\d]{2,40}?)\s+([א-ת][א-ת׳״'"]{0,5})(?:\s*[:,]\s*|\s+)([א-ת][א-ת׳״'"]{0,5})(?:\s*[-–]\s*[א-ת׳״'"]{1,6})?\)|\(([^()\d]{2,40}?)\s+([א-ת][א-ת׳״'"]{0,5})\s*([.:])\)/g;
}
function resolveRefText(bookTxt, a, b2, dafSep){
  const toks = tokensOf(bookTxt);
  let hit = null;
  for (let i = 0; i < toks.length && hit == null; i++) { const sub = toks.slice(i).join(' '); const id = LIB.keyMap.get(sub); if (id != null) hit = id; else { const s = LIB.shortMap.get(sub); if (s && s.length) { const pref = s.find(x => !x.coll) || (s.length === 1 ? s[0] : null); if (pref) hit = pref.id; } } }
  if (hit == null) return null;
  if (dafSep) { const g = gem(a); if (!(g > 0)) return null; return { id: hit, u: g * 2 + (dafSep === ':' ? 1 : 0) }; }
  const ga = gem(a), gb = gem(b2); if (!(ga > 0) || !(gb > 0)) return null;
  return { id: hit, u: ga, v: gb };
}
function linkifyText(node){
  if (!REF_RE) return;
  const s = node.nodeValue; if (s.indexOf('(') < 0) return;
  REF_RE.lastIndex = 0; let m, last = 0, frag = null;
  while ((m = REF_RE.exec(s))) {
    const r = m[1] ? resolveRefText(m[1], m[2], m[3]) : resolveRefText(m[4], m[5], null, m[6]);
    if (!r) continue;
    frag = frag || document.createDocumentFragment();
    frag.appendChild(document.createTextNode(s.slice(last, m.index)));
    const a = document.createElement('a'); a.className = 'ref'; a.textContent = m[0];
    a.dataset.id = r.id; a.dataset.u = r.u; if (r.v) a.dataset.v = r.v;
    frag.appendChild(a); last = m.index + m[0].length;
  }
  if (frag) { frag.appendChild(document.createTextNode(s.slice(last))); node.parentNode.replaceChild(frag, node); }
}
function render(html, opt = {}){
  if (html.indexOf('{מ:') >= 0) html = html.replace(/\{מ:פסק\}/g, ' ׀ ').replace(/\{מ:([^}]*)\}/g, '<small class="mnote" title="הערת מסורה">($1)</small>');
  tpl.innerHTML = html;
  const walk = (el) => {
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 1) {
        const tag = n.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED' || tag === 'LINK' || tag === 'META' || tag === 'IMG' || tag === 'H1' && opt.noH1) { n.remove(); continue; }
        for (const at of Array.from(n.attributes)) { const an = at.name.toLowerCase(); if (an.startsWith('on') || an === 'style' && /url\(/i.test(at.value) || an === 'href' || an === 'src') n.removeAttribute(at.name); }
        if (!ALLOWED.has(tag) && !/^H[1-6]$/.test(tag)) { /* unknown tags are kept as inline containers */ }
        walk(n);
      } else if (n.nodeType === 3) {
        let v = n.nodeValue;
        if (!S.teamim) v = v.replace(TEAMIM_RE, '');
        if (!S.nikud) v = v.replace(NIKUD_RE, '');
        if (S.hashem) v = v.replace(/י([\u0591-\u05C7]*)ה([\u0591-\u05C7]*)ו([\u0591-\u05C7]*)ה[\u0591-\u05C7]*(?![א-ת])/g, 'ה׳').replace(/(^|[^א-ת])(ו?[\u0591-\u05C7]*(?:[לבכמה][\u0591-\u05C7]*)?)א([\u0591-\u05C7]*)ל([\u0591-\u05C7]*)ה([\u0591-\u05C7]*)(?=י[\u0591-\u05C7]*[םנהכ])/g, '$1$2א$3ל$4ק$5');
        if (opt.hl) v = v; // highlighting is done after
        n.nodeValue = v;
        if (opt.links !== false) linkifyText(n);
      }
    }
  };
  walk(tpl.content);
  if (opt.hl) highlightIn(tpl.content, opt.hl);
  return tpl.innerHTML;
}
function highlightIn(root, q){
  const re = makeSearchRe(q.text, q.opts); if (!re) return;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode);
  for (const n of nodes) {
    const s = n.nodeValue; const base = q.opts.ignoreMarks ? stripAllMarksKeepLen(s) : s;
    re.lastIndex = 0; let m, last = 0, frag = null;
    while ((m = re.exec(base))) { if (!m[0].length) { re.lastIndex++; continue; } frag = frag || document.createDocumentFragment(); frag.appendChild(document.createTextNode(s.slice(last, m.index))); const mk = document.createElement('mark'); mk.textContent = s.slice(m.index, m.index + m[0].length); frag.appendChild(mk); last = m.index + m[0].length; }
    if (frag) { frag.appendChild(document.createTextNode(s.slice(last))); n.parentNode.replaceChild(frag, n); }
  }
}
// marks replaced by a placeholder that the regex skips, so offsets stay aligned
function stripAllMarksKeepLen(s){ return s.replace(/[֑-ׇ]/g, m => m === '־' ? ' ' : '​'); }

/* ---------------- state / routing ---------------- */
const ST = { bookId: null, unit: 0, sel: null, mode: 'mg', hl: null, line: null, loadingToken: 0 };
function corpusOf(f){ if (TANAKH_N.has(norm(f.name)) || TANAKH_N.has(norm(f.title))) return 'תנך'; return f.coll || (f.dirs[1] || f.dirs[0] || 'כללי'); }
function go(params, push = true){
  const h = '#' + Object.entries(params).filter(([k, v]) => v != null && v !== '').map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  if (push) { if (location.hash === h) route(); else location.hash = h; } else { history.replaceState(null, '', h); route(); }
}
function parseHash(){ const o = {}; location.hash.slice(1).split('&').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); }); return o; }
async function route(){
  const p = parseHash();
  if (!LIB.ready) return;
  if (ST.hl && ST.hl.path !== p.p) ST.hl = null;
  if (p.search) { ST.bookId = null; markTree(); setTimeout(markRail, 0); const run = SRCH.pendingRun; SRCH.pendingRun = false; renderSearchPage(run); syncTab(); return; }
  if (p.guide) { ST.bookId = null; markTree(); renderGuide(); syncTab(); markRail(); return; }
  if (p.libpage) { ST.bookId = null; markTree(); renderLibPage(); syncTab(); markRail(); return; }
  if (p.find) { ST.bookId = null; markTree(); renderFind(); syncTab(); markRail(); return; }
  if (p.editor) { ST.bookId = null; markTree(); p.ep != null ? renderEditor(+p.ep) : renderEditorHome(); syncTab(); markRail(); return; }
  markRail();
  if (!p.p) { ST.bookId = null; renderHome(); return; }
  const f = LIB.byPath.get(p.p);
  if (!f) { renderHome('הספר לא נמצא בספרייה: ' + p.p); return; }
  if ($('#panel').classList.contains('open') && $('#panel').dataset.book != f.id && $('.vcpanel, .toc', $('#panelbody'))) closePanel();
  ST.bookId = f.id; ST.unit = +p.u || 0; ST.sel = p.k || null; ST.line = p.l != null ? +p.l : null;
  ST.mode = p.m || S.mode[corpusOf(f)] || 'mgv';
  await showBook();
}
function place(extra = {}){ const f = LIB.files[ST.bookId]; return Object.assign({ p: f.path, u: ST.unit, m: ST.mode !== 'mgv' ? ST.mode : null, k: ST.sel }, extra); }

/* ---------------- views ---------------- */
function setProg(p){ $('#prog').style.width = p ? p + '%' : '0'; }
function renderHome(msg){
  markTree(); setTimeout(syncTab, 0);
  const recent = (S.history || []).slice(0, 12);
  $('#view').innerHTML = `<div id="welcome">
    <div style="display:flex;gap:16px;align-items:center">${LOGO_IMG('84px')}<div><h1>אהלי קדם</h1>
    <div style="color:var(--muted)">ספריית המקורות שלך — אופליין, עם מקראות גדולות וקישורים בין הספרים</div>
    <div style="margin-top:4px"><a href="${SITE}" target="_blank">🌐 aholeikedem.org</a> · <a href="#guide=1">📖 מדריך לתוכנה</a> · <a href="#search=1">🔍 חיפוש בכל הספרייה</a></div></div></div><br>
    ${msg ? `<div class="notice">${esc(msg)}</div>` : ''}
    ${LIB.ready ? `<div class="notice"><b>${LIB.files.filter(f=>f.supported).length.toLocaleString()}</b> ספרים בספרייה, מתוכם <b>${LIB.files.filter(f=>f.role==='comm'||f.role==='trans').length.toLocaleString()}</b> פירושים ותרגומים ו־<b>${LIB.files.filter(f=>f.role==='version').length.toLocaleString()}</b> נוסחים מקבילים שקושרו אוטומטית.</div>` : ''}
    <h3>התחלה מהירה</h3>
    <div class="row">${['בראשית א','שמות כ','תהלים כג','משנה ברכות א','משנה ביצה א','בבלי ביצה ב.'].map(r=>`<button class="pbtn" data-go="${r}">${r}</button>`).join('')}</div>
    ${S.lastPlace && LIB.byPath.get(S.lastPlace.p) ? `<div class="row"><button class="big" id="hCont">▶ המשך מהמקום שבו הפסקתי: ${esc(LIB.byPath.get(S.lastPlace.p).title)}</button> <button class="big sec" id="hAdd">➕ הוספת ספרים</button> <button class="big sec" id="hNav">🧭 ניווט מהיר</button></div>` : ''}
    ${recent.length ? `<h3>נקראו לאחרונה</h3>${recent.map((h,i)=>`<div class="res" data-hist="${i}"><span class="rt">${esc(h.title)}</span> ${esc(h.label||'')}</div>`).join('')}` : ''}
    <h3>טיפים</h3>
    <ul>
      <li>הקלידו מקום בתיבה שלמעלה (למשל <b>בראשית יב ג</b>) ולחצו Enter.</li>
      <li>במקראות גדולות: לחיצה על פסוק מסמנת אותו בכל המפרשים; הכפתור <b>כל המפרשים</b> מציג בלחיצה אחת את כל הפירושים לפסוק.</li>
      <li>חיצים ← → מעבירים פרק, ↑ ↓ מעבירים פסוק. <b>/</b> קופץ לתיבת המעבר.</li>
      <li><b>⇄ השוואה</b> מציגה שני נוסחים (או שני מפרשים) זה מול זה, וההבדלים מסומנים בצבע.</li>
      <li>אחרי בניית אינדקס (⚙ ספרייה) החיפוש מהיר, וליד כל פסוק מופיע <b>📎 מצוטט ב…</b>.</li>
      <li>גם קובצי Word ‏(docx) ו־PDF עם טקסט מוצגים בספרייה.</li>
      <li>להוספת חיבורים: שימו קובצי txt בפורמט אוצריא (או Word / PDF) בתוך תיקיית הספרייה ולחצו <b>⚙ ספרייה ← סריקה מחדש</b>. ספר ששמו "X על Y" או שנמצא בתיקיית "מפרשי…" יתחבר אוטומטית לספר Y.</li>
    </ul></div>`;
  $$('[data-go]').forEach(b => b.onclick = () => gotoRef(b.dataset.go));
  $$('[data-hist]').forEach(d => d.onclick = () => { const h = S.history[+d.dataset.hist]; go(h.params); });
  if ($('#hCont')) { $('#hCont').onclick = () => go(S.lastPlace); $('#hAdd').onclick = () => openAddBooks(); $('#hNav').onclick = openNavigator; }
}

async function showBook(){
  const token = ++ST.loadingToken;
  const f = LIB.files[ST.bookId];
  markTree(f);
  $('#view').innerHTML = `<div id="content"><div class="loading">טוען את ${esc(f.title)}…</div></div>`;
  let b;
  try { b = await loadBook(f.id); } catch(e) { $('#view').innerHTML = `<div id="content"><div class="notice">שגיאה בקריאת הקובץ: ${esc(e.message)}</div></div>`; return; }
  if (token !== ST.loadingToken) return;
  if (ST.line != null) { const ei = rawToEntry(b, ST.line); ST.unit = unitIndexOfEntry(b, ei); }
  if (ST.unit >= b.units.length) ST.unit = b.units.length - 1;
  if (ST.unit < 0) ST.unit = 0;
  const hasMG = b.depth > 0 && (f.children.length || f.versions.length || synInfoFor(f, b, b.units[Math.min(ST.unit, b.units.length - 1)]));
  if (!hasMG && !['plain', 'par', 'syn'].includes(ST.mode)) ST.mode = 'plain';
  pushHistory(f, b);
  renderBar(f, b, hasMG);
  if (ST.mode === 'plain') renderPlain(f, b);
  else if (ST.mode === 'mgv') await renderMGV(f, b, token);
  else if (ST.mode === 'cmp') await renderCmp(f, b, token);
  else if (ST.mode === 'par') await renderPar(f, b, token);
  else if (ST.mode === 'syn') await renderSyn(f, b, token);
  else await renderMG(f, b, token);
  if (token === ST.loadingToken) { decorateUser(f); footnotesToBottom($('#content')); }
  S.lastPlace = place(); save(); syncTab();
}
function pushHistory(f, b){
  const u = b.units[ST.unit]; const label = u ? u.title : '';
  const params = place(); delete params.k;
  S.history = (S.history || []).filter(h => !(h.params.p === params.p && h.params.u == params.u));
  S.history.unshift({ title: f.title, label, params, t: Date.now() });
  S.history = S.history.slice(0, 60);
}
function unitOptions(b){ return b.units.map((u, i) => `<option value="${i}" ${i === ST.unit ? 'selected' : ''}>${esc(u.title || ('חלק ' + heb(i + 1)))}</option>`).join(''); }
function renderBar(f, b, hasMG){
  const parent = f.target != null ? LIB.files[f.target] : null;
  let parsha = '';
  if (TORAH_N.has(norm(f.name)) || TORAH_N.has(norm(f.title))) {
    if (!b.parsha) { b.parsha = []; b.E.forEach((e, i) => { if (!e.h) { const m = e.html.match(/<aliyah>\{(פרשת [^}]+)\}<\/aliyah>/); if (m) b.parsha.push({ name: m[1], u: unitIndexOfEntry(b, i), k: lineKey(b, e) }); } }); }
    if (b.parsha.length) parsha = `<select id="selParsha" title="פרשה"><option value="">פרשה…</option>${b.parsha.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('')}</select>`;
  }
  const bar = document.createElement('div'); bar.id = 'bar';
  bar.innerHTML = `<span class="title">${esc(f.title)}</span>
    <button class="bt" id="uPrev" title="הקודם (→)">‹ הקודם</button>
    <select id="selUnit">${unitOptions(b)}</select>
    <button class="bt" id="uNext" title="הבא (←)">הבא ›</button>
    ${parsha}
    <span class="grow"></span>
    ${hasMG ? `<button class="bt ${ST.mode==='mgv'?'on':''}" data-mode="mgv" title="פסוק מוגדל וכל המפרשים בשני טורים מתחתיו (↑ ↓ למעבר פסוק)">▤ מקראות גדולות</button>
    <button class="bt ${ST.mode==='mg'?'on':''}" data-mode="mg" title="כל הפרק עם טורי מפרשים">▦ פרק</button>
    <button class="bt ${ST.mode==='cmp'?'on':''}" data-mode="cmp" title="השוואת נוסחים ומפרשים – ההבדלים מסומנים">⇄ השוואה</button>
    <button class="bt ${ST.mode==='verse'?'on':''}" data-mode="verse" title="פסוק אחר פסוק עם פירושיו">☰ פסוק-פסוק</button>
    <button class="bt ${ST.mode==='plain'?'on':''}" data-mode="plain" title="טקסט בלבד">¶ טקסט</button>
    <button class="bt" id="bComms" title="בחירת מפרשים">✔ מפרשים (${f.children.length + f.versions.length})</button>
    <button class="bt" id="bAll" title="הצג את כל המפרשים בלחיצה אחת">★ כל המפרשים</button>` : ''}
    <button class="bt ${ST.mode==='par'?'on':''}" data-mode="par" title="מקור ותרגום זה מול זה (למשל ערבית ועברית)">⇆ מקור ותרגום</button>
    ${synInfoFor(f, b, b.units[ST.unit]) || (SYN.size && (f.coll === 'בבלי' || /משנה תורה|רמב/.test(f.path))) ? `<button class="bt ${ST.mode==='syn'?'on':''}" data-mode="syn" title="כתבי יד ודפוסים – סינופסיס">📜 כ״י</button>` : ''}
    ${parent ? `<button class="bt" id="bParent" title="חזרה לספר הראשי שעליו נכתב הפירוש (M)">↰ ${esc(parent.title)}</button>` : ''}
    <button class="bt" id="bPrevBook" title="הספר הקודם בסדרה (Ctrl+→)">⇥ ספר קודם</button><button class="bt" id="bNextBook" title="הספר הבא בסדרה (Ctrl+←)">ספר הבא ⇤</button>
    <button class="bt" id="bNav" title="ניווט מהיר: ספר ← פרק ← פסוק (G)">🧭</button>
    <button class="bt" id="bNewWin" title="פתח בלשונית חדשה">⧉</button>
    <button class="bt" id="bToc" title="תוכן עניינים">☷ תוכן</button>
    <button class="bt" id="bFind" title="חיפוש בספר זה">🔍 בספר</button>
    <button class="bt" id="bMark" title="הוסף סימניה">🔖</button>
    <button class="bt" id="bPrint" title="הדפסה">🖨</button>`;
  $('#view').innerHTML = ''; $('#view').appendChild(bar);
  const c = document.createElement('div'); c.id = 'content'; $('#view').appendChild(c);
  $('#selUnit').onchange = e => go(place({ u: +e.target.value, k: null }));
  $('#uPrev').onclick = () => stepUnit(-1); $('#uNext').onclick = () => stepUnit(1);
  if ($('#selParsha')) $('#selParsha').onchange = e => { const p = b.parsha[+e.target.value]; if (p) go(place({ u: p.u, k: p.k })); };
  $$('[data-mode]', bar).forEach(x => x.onclick = () => { ST.mode = x.dataset.mode; S.mode[corpusOf(f)] = ST.mode; save(); go(place()); });
  if ($('#bComms')) $('#bComms').onclick = () => openCommPicker(f);
  if ($('#bAll')) $('#bAll').onclick = () => { S.sel[corpusOf(f)] = allLabels(f); save(); if (ST.mode === 'plain' || ST.mode === 'cmp') ST.mode = 'mgv'; go(place()); toast('מוצגים כל המפרשים'); };
  if ($('#bParent')) $('#bParent').onclick = () => openParentAt(f, b);
  $('#bToc').onclick = () => openToc(f, b);
  $('#bPrevBook').onclick = () => stepBook(-1); $('#bNextBook').onclick = () => stepBook(1);
  $('#bNav').onclick = openNavigator; $('#bNewWin').onclick = () => openInNewTab(place());
  bar.insertAdjacentHTML('beforeend', breadcrumbsHtml(f, b)); wireCrumbs(f);
  $('#bFind').onclick = () => openSearch('book');
  $('#bMark').onclick = () => addBookmark();
  $('#bPrint').onclick = () => window.print();
}
function stepUnit(d){ const b = CACHE.get(ST.bookId); if (!b) return; const u = ST.unit + d; if (u < 0 || u >= b.units.length) return; go(place({ u, k: null, l: null })); $('#main').scrollTop = 0; }

/* commentators selection */
function childMetas(f){ return f.versions.concat(f.children).map(id => LIB.files[id]); }
function allLabels(f){ const rk = c => c.role === 'version' ? 0 : c.role === 'trans' ? 1 : /מפרשי המקרא|מפרשי הש|ראשונים/.test(c.group) ? 2 : 3; return childMetas(f).slice().sort((a, b) => rk(a) - rk(b) || a.label.localeCompare(b.label, 'he')).map(c => norm(c.label)); }
function defaultSel(f){
  const kids = childMetas(f); const corp = corpusOf(f);
  const pref = corp === 'תנך' ? ['תרגום אונקלוס','תרגום יונתן','רש״י','אבן עזרא','רמב״ן','רד״ק','ספורנו','מצודות']
    : corp === 'משנה' ? ['ברטנורא','רמב״ם','תוספות יום טוב','כתב יד קאופמן','משנת ארץ ישראל']
    : corp === 'בבלי' ? ['רש״י','תוספות','ביאור שטיינזלץ'] : [];
  const out = [];
  for (const p of pref) { const np = norm(p); const c = kids.filter(k => norm(k.label).includes(np) && !out.includes(norm(k.label))).sort((a, b) => (b.size || 0) - (a.size || 0))[0]; if (c) out.push(norm(c.label)); if (out.length >= 4) break; }
  if (!out.length) kids.slice(0, 3).forEach(k => out.push(norm(k.label)));
  return out;
}
function selectedKids(f){
  const corp = corpusOf(f);
  if (!S.sel[corp]) S.sel[corp] = defaultSel(f);
  const want = S.sel[corp]; const kids = childMetas(f);
  const out = [];
  for (const w of want) { const k = kids.find(c => norm(c.label) === w); if (k && !out.includes(k)) out.push(k); }
  if (S.sortChrono !== false) out.sort((a, c) => chronoKey(a) - chronoKey(c));
  return out;
}

async function renderMG(f, b, token){
  const content = $('#content');
  const u = b.units[ST.unit];
  const kids = selectedKids(f);
  const baseHtml = renderBaseUnit(b, u);
  if (ST.mode === 'mg') {
    content.innerHTML = '';
    const unitH = `<div class="unit-h">${esc(f.title)} ${esc(u.title || '')}</div>`;
    const baseDiv = `<div class="base ${S.flow ? 'flow' : ''}" id="baseText">${unitH}${baseHtml}</div>`;
    const boxes = kids.map((k, i) => `<div class="box" data-cid="${k.id}"><div class="boxh"><span class="nm" title="${esc(k.path)}">${esc(k.label)} ${dateBadge(k)}</span><button data-act="full" title="הרחב">⤢</button><button data-act="open" title="פתח כספר">↗</button><button data-act="rm" title="הסר">✕</button></div><div class="boxb"><div class="loading">טוען…</div></div></div>`);
    if (S.layout === 'around' && kids.length) {
      const R = [], L = [], B = [];
      boxes.forEach((h, i) => (i % 3 === 0 ? R : i % 3 === 1 ? L : B).push(h));
      content.innerHTML = `<div class="mg around"><div class="mgcol">${R.join('')}</div><div class="mgcol">${baseDiv}${B.join('')}</div><div class="mgcol">${L.join('')}</div></div>`;
    } else {
      content.innerHTML = baseDiv + (kids.length ? `<div class="mg">${boxes.join('')}</div>` : `<div class="notice">לא נבחרו מפרשים. לחצו על <b>✔ מפרשים</b> או <b>★ כל המפרשים</b>.</div>`);
    }
    wireBase(f, b);
    $$('.box').forEach(box => {
      const cid = +box.dataset.cid;
      box.querySelector('[data-act=full]').onclick = () => box.classList.toggle('full');
      box.querySelector('[data-act=open]').onclick = () => openChildAt(cid, b);
      box.querySelector('[data-act=rm]').onclick = () => { const corp = corpusOf(f); S.sel[corp] = (S.sel[corp] || []).filter(x => x !== norm(LIB.files[cid].label)); save(); box.remove(); };
      box.querySelector('.nm').onclick = () => openChildAt(cid, b);
    });
    let done = 0;
    await pool(kids, 4, async k => {
      let c; try { c = await loadBook(k.id); } catch(e) { return; }
      if (token !== ST.loadingToken) return;
      const box = $(`.box[data-cid="${k.id}"] .boxb`); if (!box) return;
      const blocks = (mapOnto(c, b).get(u.val)) || [];
      box.innerHTML = blocks.length ? blocks.map(bl => `<div class="cb" data-k="${esc(bl.key)}">${bl.label ? `<span class="cbh">${esc(bl.label)}</span>` : ''}${bl.idx.map(i => render(c.E[i].html)).join('<br>')}</div>`).join('') : `<div class="empty">אין פירוש ל${esc(u.title || 'יחידה זו')}</div>`;
      $$('.cb', box).forEach(cb => cb.onclick = (ev) => { if (ev.target.closest('a.ref,sup')) return; selectKey(cb.dataset.k, true); });
      setProg(5 + 95 * (++done) / kids.length);
    });
    setProg(0);
    if (token !== ST.loadingToken) return;
    if (ST.sel) selectKey(ST.sel, false, true);
    else if (ST.hl) scrollToHit();
  } else { // verse mode
    content.innerHTML = `<div class="unit-h">${esc(f.title)} ${esc(u.title || '')}</div><div class="vm" id="vm"><div class="loading">טוען פירושים…</div></div>`;
    const maps = [];
    let done = 0;
    await pool(kids, 4, async k => { try { const c = await loadBook(k.id); maps.push({ k, c, m: mapOnto(c, b).get(u.val) || [] }); } catch(e){} setProg(5 + 95 * (++done) / Math.max(1, kids.length)); });
    setProg(0);
    if (token !== ST.loadingToken) return;
    maps.sort((x, y) => kids.indexOf(x.k) - kids.indexOf(y.k));
    const byKey = new Map(); // key -> [{k, html}]
    for (const { k, c, m } of maps) for (const bl of m) { if (!byKey.has(bl.key)) byKey.set(bl.key, []); byKey.get(bl.key).push({ k, html: bl.idx.map(i => render(c.E[i].html)).join('<br>') }); }
    const parts = [];
    const secKeysShown = new Set();
    for (let i = u.start; i < u.end; i++) {
      const e = b.E[i];
      if (e.h) { if (i !== u.start) parts.push(`<div class="unit-h" style="font-size:1em">${render(e.html)}</div>`); continue; }
      const key = lineKey(b, e);
      const sec = e.addr ? e.addr.slice(0, b.depth).join('.') : null;
      let secHtml = '';
      if (sec && !secKeysShown.has(sec) && byKey.has(sec)) { secKeysShown.add(sec); secHtml = commsHtml(byKey.get(sec)); }
      const cm = key && byKey.get(key) ? commsHtml(byKey.get(key)) : '';
      parts.push(`<div class="vrow" data-k="${esc(key || '')}"><div class="vtext v" data-k="${esc(key || '')}" data-i="${i}">${S.vn ? `<span class="vn">${heb(e.ord)}</span>` : ''}${render(e.html, { hl: ST.hl })}</div>${secHtml || cm ? `<div class="vcomms">${secHtml}${cm}</div>` : ''}</div>`);
    }
    $('#vm').innerHTML = parts.join('') || '<div class="empty">אין טקסט</div>';
    wireBase(f, b, $('#vm'));
    if (ST.sel) selectKey(ST.sel, false, true); else if (ST.hl) scrollToHit();
  }
}
function commsHtml(list){ return list.map(x => `<div class="vc"><span class="who">${esc(x.k.label)}:</span>${x.html}</div>`).join(''); }
async function pool(items, n, fn){ let i = 0; const run = async () => { while (i < items.length) { const it = items[i++]; await fn(it); } }; await Promise.all(Array.from({ length: Math.min(n, items.length) }, run)); }

function renderBaseUnit(b, u){
  const out = [];
  for (let i = u.start; i < u.end; i++) {
    const e = b.E[i];
    if (e.h) { if (i !== u.start) out.push(`<div class="unit-h" style="font-size:.9em">${render(e.html)}</div>`); continue; }
    const key = lineKey(b, e);
    const hit = ST.line != null && e.raw === ST.line ? ' hit' : '';
    out.push(`<span class="v${hit}" data-k="${esc(key || '')}" data-i="${i}">${S.vn && key ? `<span class="vn">${heb(e.ord)}</span>` : ''}${render(e.html, { hl: ST.hl })} </span>`);
  }
  return out.join('');
}
function wireBase(f, b, root = $('#baseText')){
  if (!root) return;
  $$('.v', root).forEach(v => v.onclick = ev => {
    if (ev.target.closest('a.ref,sup,.vtools')) return;
    const k = v.dataset.k; if (!k) return;
    selectKey(k, true);
  });
}
function selectKey(k, user, scrollBase){
  ST.sel = k;
  $$('.sel').forEach(x => x.classList.remove('sel'));
  $$('.vtools').forEach(x => x.remove());
  const vs = $$(`.v[data-k="${CSS.escape(k)}"]`);
  vs.forEach(v => v.classList.add('sel'));
  if (vs[0] && S.vtools) {
    const t = document.createElement('span'); t.className = 'vtools';
    const bb = CACHE.get(ST.bookId); const ee = bb && bb.E[+vs[0].dataset.i]; const nr = bb ? refsFor(LIB.files[ST.bookId], bb, ee).length : 0;
    t.innerHTML = `<button data-a="all">★ כל המפרשים</button>${nr ? `<button data-a="src">📎 מצוטט ב־${nr}</button>` : ''}<button data-a="copy">העתק</button><button data-a="bm">סימניה</button>`;
    vs[0].appendChild(t);
    t.onclick = ev => { const a = ev.target.dataset.a; ev.stopPropagation(); if (a === 'all') openVerseComms(); else if (a === 'src') openSources(LIB.files[ST.bookId], bb, ee); else if (a === 'copy') copyVerse(vs[0]); else if (a === 'bm') addBookmark(); };
  }
  const prefix = k.includes('#') ? k : null;
  $$('.box').forEach(box => {
    const body = $('.boxb', box);
    let hits = $$(`.cb[data-k="${CSS.escape(k)}"]`, body);
    if (!hits.length && prefix) hits = $$(`.cb[data-k="${CSS.escape(k.split('#')[0])}"]`, body);
    hits.forEach(h => h.classList.add('sel'));
    if (hits[0] && S.sync) body.scrollTop = hits[0].offsetTop - body.offsetTop - 4;
  });
  if (scrollBase && vs[0]) vs[0].scrollIntoView({ block: 'center' });
  if (user) history.replaceState(null, '', '#' + Object.entries(place({ k })).filter(([a, v]) => v != null && v !== '').map(([a, v]) => a + '=' + encodeURIComponent(v)).join('&'));
}
function scrollToHit(){ const h = $('.hit') || $('mark'); if (h) h.scrollIntoView({ block: 'center' }); }
function copyVerse(v){
  const f = LIB.files[ST.bookId]; const b = CACHE.get(ST.bookId); const e = b.E[+v.dataset.i];
  const u = b.units[ST.unit];
  const txt = stripTags(render(e.html, { links: false }).replace(/<i class="footnote">[\s\S]*?<\/i>/g, '').replace(/<sup[\s\S]*?<\/sup>/g, '')).replace(/\s+/g, ' ').trim();
  const ref = `(${f.title} ${u.title || ''}${e.ord ? ':' + heb(e.ord) : ''})`;
  navigator.clipboard.writeText(txt + ' ' + ref).then(() => toast('הועתק'), () => toast('ההעתקה נכשלה'));
}
function renderPlain(f, b){
  const u = b.units[ST.unit];
  const out = [];
  const isComm = f.target != null;
  for (let i = u.start; i < u.end; i++) {
    const e = b.E[i];
    if (e.h) { if (e.h === 1) continue; out.push(`<div class="ph${e.h}" id="e${i}">${render(e.html)}</div>`); continue; }
    const hit = (ST.line != null && e.raw === ST.line) ? ' hit' : '';
    out.push(`<p id="e${i}" class="${hit}${isComm && e.addr && e.addr.length ? ' linked' : ''}" data-i="${i}">${render(e.html, { hl: ST.hl })}</p>`);
  }
  const notice = isComm ? `<div class="notice">זהו ${f.role === 'version' ? 'נוסח מקביל של' : 'פירוש על'} <b>${esc(LIB.files[f.target].title)}</b>. לחיצה על קטע תפתח את המקום בספר המקורי במקראות גדולות.</div>` : '';
  $('#content').innerHTML = notice + `<div class="plain">${out.join('') || '<div class="empty">אין טקסט</div>'}</div>`;
  if (S.infinite) {
    let next = ST.unit + 1; const main = $('#main');
    main.onscroll = () => { if (ST.mode !== 'plain' || next >= b.units.length || !$('.plain')) return; if (main.scrollTop + main.clientHeight < main.scrollHeight - 600) return;
      const u2 = b.units[next]; const add = []; for (let i = u2.start; i < u2.end; i++) { const e = b.E[i]; if (e.h) { if (e.h > 1) add.push(`<div class="ph${e.h}">${render(e.html)}</div>`); } else add.push(`<p data-i="${i}">${render(e.html)}</p>`); }
      $('.plain').insertAdjacentHTML('beforeend', add.join('')); ST.unit = next++; history.replaceState(null, '', '#' + Object.entries(place()).filter(([a, v]) => v != null && v !== '').map(([a, v]) => a + '=' + encodeURIComponent(v)).join('&')); $('#selUnit').value = ST.unit; };
  } else $('#main').onscroll = null;
  if (isComm) $$('.plain p.linked').forEach(p => p.onclick = ev => { if (ev.target.closest('a.ref,sup')) return; openParentAtEntry(f, b, +p.dataset.i); });
  if (ST.line != null || ST.hl) scrollToHit();
  else if (ST.sel && ST.sel.startsWith('e')) { const el = $('#' + ST.sel); if (el) el.scrollIntoView({ block: 'start' }); }
}

/* jumps between linked books */
async function openParentAtEntry(f, b, i){
  const p = LIB.files[f.target]; const pb = await loadBook(p.id); const e = b.E[i];
  if (!e.addr || !e.addr.length) { go({ p: p.path }); return; }
  const uk = e.addr.slice(0, pb.ud || 1).join('.'); const u = pb.unitOfVal.get(uk) ?? 0;
  let k = null;
  if (pb.depth > 0) { const m = mapOnto(b, pb).get(uk) || []; const bl = m.find(x => x.idx.includes(i)); if (bl) k = bl.key.includes('#') ? bl.key : null; }
  if (!S.sel[corpusOf(p)]) S.sel[corpusOf(p)] = defaultSel(p);
  const nl = norm(f.label); if (!S.sel[corpusOf(p)].includes(nl)) { S.sel[corpusOf(p)].unshift(nl); save(); }
  go({ p: p.path, u, k });
}
async function openParentAt(f, b){ const u = b.units[ST.unit]; const i = u ? u.start : 0; let j = i; while (j < b.E.length && (b.E[j].h || !b.E[j].addr || !b.E[j].addr.length)) j++; openParentAtEntry(f, b, j < b.E.length ? j : i); }
async function openChildAt(cid, b){
  const c = LIB.files[cid]; const cb = await loadBook(cid); const u = b.units[ST.unit];
  const ui = cb.unitOfVal.get(String(u.val));
  let idx = null;
  const m = mapOnto(cb, b).get(u.val) || [];
  const bl = (ST.sel && m.find(x => x.key === ST.sel)) || m[0];
  if (bl) idx = bl.idx[0];
  const unit = idx != null ? unitIndexOfEntry(cb, idx) : (ui ?? 0);
  go({ p: c.path, u: unit, m: 'plain', l: idx != null ? cb.E[idx].raw : null });
}

/* ---------------- panels ---------------- */
function openPanel(title, html, cls = ''){ $('#panel').dataset.book = ST.bookId; $('#ptitle').textContent = title; $('#panelbody').innerHTML = html; $('#panelbody').className = cls; $('#panel').classList.add('open'); return $('#panelbody'); }
function closePanel(){ $('#panel').classList.remove('open'); }
$('#pclose').onclick = closePanel;

function openCommPicker(f){
  const kids = childMetas(f); const corp = corpusOf(f);
  const sel = new Set(S.sel[corp] || defaultSel(f));
  const groups = new Map();
  for (const k of kids.slice().sort((a, c) => chronoKey(a) - chronoKey(c))) { const g = k.role === 'version' ? 'נוסחים' : eraOf(dateInfo(k), k); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); }
  const html = `<div class="row"><input id="cpf" placeholder="סינון…" style="flex:1;padding:5px"><button class="pbtn" id="cpAll">הכל</button><button class="pbtn" id="cpNone">נקה</button><button class="pbtn" id="cpDef">ברירת מחדל</button></div>
   <div style="font-size:12px;color:var(--muted);margin-bottom:8px">הבחירה נשמרת לכל ספרי "${esc(corp)}". המפרשים מסודרים לפי סדר הדורות (אפשר לבטל ב"תצוגה").</div>
   ${[...groups].map(([g, arr]) => `<div class="pgroup"><h4>${esc(g)} <button class="pbtn" data-g="${esc(g)}">סמן קבוצה</button></h4>${arr.map(k => `<label class="chk" data-name="${esc(norm(k.label))}"><input type="checkbox" value="${esc(norm(k.label))}" ${sel.has(norm(k.label)) ? 'checked' : ''}> ${esc(k.label)} ${dateBadge(k)} <small>${esc(k.title !== k.label ? k.title : '')}</small></label>`).join('')}</div>`).join('')}
   <div class="row"><button class="pbtn pri" id="cpOk">הצג</button></div>`;
  const body = openPanel('בחירת מפרשים – ' + f.title, html);
  let order = [...(S.sel[corp] || [])];
  const sync = () => { const on = new Set($$('input[type=checkbox]', body).filter(c => c.checked).map(c => c.value)); order = order.filter(x => on.has(x)); for (const x of on) if (!order.includes(x)) order.push(x); };
  $$('input[type=checkbox]', body).forEach(c => c.onchange = sync);
  $('#cpAll').onclick = () => { $$('input[type=checkbox]', body).forEach(c => c.checked = true); sync(); };
  $('#cpNone').onclick = () => { $$('input[type=checkbox]', body).forEach(c => c.checked = false); sync(); };
  $('#cpDef').onclick = () => { const d = new Set(defaultSel(f)); $$('input[type=checkbox]', body).forEach(c => c.checked = d.has(c.value)); order = defaultSel(f); };
  $$('[data-g]', body).forEach(btn => btn.onclick = () => { $$('input', btn.closest('.pgroup')).forEach(c => c.checked = true); sync(); });
  $('#cpf').oninput = e => { const q = norm(e.target.value); $$('.chk', body).forEach(l => l.style.display = !q || l.dataset.name.includes(q) || norm(l.textContent).includes(q) ? '' : 'none'); };
  $('#cpOk').onclick = () => { sync(); S.sel[corp] = order; save(); closePanel(); if (ST.mode === 'plain' || ST.mode === 'cmp') ST.mode = 'mgv'; go(place()); };
}

async function openVerseComms(){
  const f = LIB.files[ST.bookId]; const b = CACHE.get(ST.bookId); const k = ST.sel; if (!k) return;
  const u = b.units[ST.unit];
  const e = b.E.find(x => !x.h && lineKey(b, x) === k);
  const kids = childMetas(f);
  const body = openPanel(`כל המפרשים – ${f.title} ${u.title || ''}${e ? ':' + heb(e.ord) : ''}`, `<div class="vcpanel"><div class="base" style="font-size:18px;padding:10px">${e ? render(e.html) : ''}</div><div id="vcl"><div class="loading">טוען ${kids.length} ספרים…</div></div></div>`);
  const results = []; let done = 0;
  await pool(kids, 5, async kid => {
    try {
      const c = await loadBook(kid.id); const m = mapOnto(c, b).get(u.val) || [];
      const sec = k.split('#')[0];
      const vn = +k.split('#')[1];
      const bls = m.filter(x => x.key === k || x.key === sec || (x.v1 && x.key.split('#')[0] === sec && +x.key.split('#')[1] <= vn && x.v1 >= vn));
      if (bls.length) results.push({ kid, html: bls.map(bl => bl.idx.map(i => render(c.E[i].html)).join('<br>')).join('<hr>') });
    } catch(e){}
    done++; if ($('#vcl .loading')) $('#vcl .loading').textContent = `טוען… ${done}/${kids.length}`;
  });
  if (!$('#vcl')) return;
  results.sort((a, b2) => chronoKey(a.kid) - chronoKey(b2.kid));
  $('#vcl').innerHTML = results.length ? `<div style="font-size:12px;color:var(--muted);margin:6px 0">נמצאו ${results.length} פירושים</div>` + results.map(r => `<div class="vc"><div class="who"><span>${esc(r.kid.label)} ${dateBadge(r.kid)}</span><a href="#" data-cid="${r.kid.id}">פתח ↗</a></div>${r.html}</div>`).join('') : '<div class="empty">לא נמצאו פירושים למקום זה</div>';
  $$('[data-cid]', $('#vcl')).forEach(a => a.onclick = ev => { ev.preventDefault(); openChildAt(+a.dataset.cid, b); });
}

function openToc(f, b){
  const items = [];
  b.E.forEach((e, i) => { if (e.h && e.h > 1 && e.h <= 4) items.push(`<a class="l${e.h}" data-i="${i}">${esc(e.text)}</a>`); });
  const body = openPanel('תוכן – ' + f.title, `<div class="toc">${items.join('') || '<div class="empty">אין כותרות בספר</div>'}</div>`);
  $$('a', body).forEach(a => a.onclick = () => { const i = +a.dataset.i; const u = unitIndexOfEntry(b, i); go(place({ u, k: null, l: b.E[i].raw })); });
}

/* bookmarks */
function addBookmark(){
  const f = LIB.files[ST.bookId]; const b = CACHE.get(ST.bookId); if (!f || !b) return;
  const u = b.units[ST.unit]; let label = u ? u.title : '';
  if (ST.sel) { const e = b.E.find(x => !x.h && lineKey(b, x) === ST.sel); if (e) label += ':' + heb(e.ord); }
  S.bookmarks = S.bookmarks || []; S.bookmarks.unshift({ title: f.title, label, params: place(), t: Date.now() }); save(); toast('נוספה סימניה');
}
function openBookmarks(){
  const bm = S.bookmarks || [], hi = S.history || [];
  const body = openPanel('סימניות והיסטוריה', `<h4>סימניות</h4>${bm.length ? bm.map((x, i) => `<div class="res" data-b="${i}"><span class="rt">${esc(x.title)}</span> ${esc(x.label || '')} <button class="pbtn" data-del="${i}" style="float:left;font-size:11px">מחק</button></div>`).join('') : '<div class="empty">אין סימניות עדיין (כפתור 🔖 בסרגל הספר)</div>'}
   <h4 style="margin-top:16px">הערות והדגשות אישיות</h4>${Object.entries(S.notes || {}).flatMap(([p, o]) => Object.entries(o).flatMap(([k, arr]) => arr.map(m => ({ p, k, m })))).sort((a, b) => b.m.t - a.m.t).slice(0, 200).map(x => `<div class="res" data-np="${esc(x.p)}" data-nk="${esc(x.k)}"><span class="rt">${esc((LIB.byPath.get(x.p) || { title: x.p }).title)} ${esc(x.k.replace('#', ':'))}</span> ${x.m.note ? '📝 ' + esc(x.m.note.slice(0, 120)) : `<mark style="background:${x.m.color}">${esc(x.m.text.slice(0, 80))}</mark>`}</div>`).join('') || '<div class="empty">אין עדיין (סמנו טקסט ולחצו לחיצה ימנית)</div>'}
   <h4 style="margin-top:16px">היסטוריה</h4>${hi.map((x, i) => `<div class="res" data-h="${i}"><span class="rt">${esc(x.title)}</span> ${esc(x.label || '')}</div>`).join('') || '<div class="empty">ריק</div>'}
   <div class="row"><button class="pbtn" id="bmExp">ייצוא סימניות</button><button class="pbtn" id="hiClr">ניקוי היסטוריה</button></div>`);
  $$('[data-b]', body).forEach(d => d.onclick = ev => { if (ev.target.dataset.del) return; go(bm[+d.dataset.b].params); });
  $$('[data-del]', body).forEach(d => d.onclick = () => { S.bookmarks.splice(+d.dataset.del, 1); save(); openBookmarks(); });
  $$('[data-h]', body).forEach(d => d.onclick = () => go(hi[+d.dataset.h].params));
  $$('[data-np]', body).forEach(d => d.onclick = async () => { const f = LIB.byPath.get(d.dataset.np); if (!f) return; const b = await loadBook(f.id); const e = b.E.find(x => !x.h && lineKey(b, x) === d.dataset.nk); go({ p: f.path, u: e ? unitIndexOfEntry(b, b.E.indexOf(e)) : 0, k: d.dataset.nk }); });
  $('#hiClr').onclick = () => { S.history = []; save(); openBookmarks(); };
  $('#bmExp').onclick = () => { const blob = new Blob([JSON.stringify({ bookmarks: S.bookmarks, notes: S.notes }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'סימניות אהלי קדם.json'; a.click(); };
}

/* view settings */
function openView(){
  const tg = (k, t) => `<label class="chk"><input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}> ${t}</label>`;
  const body = openPanel('הגדרות תצוגה', `
   <div class="row"><label>גודל טקסט</label><input type="range" min="14" max="40" data-n="fs" value="${S.fs}"><span>${S.fs}</span></div>
   <div class="row"><label>גודל מפרשים</label><input type="range" min="12" max="30" data-n="cfs" value="${S.cfs}"><span>${S.cfs}</span></div>
   <div class="row"><label>מרווח שורות</label><input type="range" min="1.2" max="2.6" step="0.05" data-n="lh" value="${S.lh}"><span>${S.lh}</span></div>
   <div class="row"><label>גופן</label><select data-s="font"><option value="">ברירת מחדל</option>${['Taamey Frank CLM','SBL Hebrew','Frank Ruehl CLM','FrankRuehl','David','Narkisim','Miriam','Times New Roman','Arial','Segoe UI'].map(x => `<option ${S.font === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
   <div class="row"><label>ערכת צבעים</label><select data-s="theme"><option value="light" ${S.theme==='light'?'selected':''}>קלף</option><option value="sepia" ${S.theme==='sepia'?'selected':''}>ספיה</option><option value="dark" ${S.theme==='dark'?'selected':''}>לילה</option></select></div>
   <h4>מקראות גדולות – תצוגת פסוק</h4>
   <div class="row"><label>מספר טורים</label><input type="range" min="1" max="4" data-n="vcols" value="${S.vcols}"><span>${S.vcols}</span></div>
   <div class="row"><label>גובה תיבת מפרש</label><input type="range" min="15" max="120" step="5" data-n="vboxh" value="${S.vboxh}"><span>${S.vboxh}</span></div>
   ${tg('showEmpty','הצג גם מפרשים שאין להם פירוש לפסוק')}${tg('boxChapter','בכל תיבה – כל פירושי הפרק, מגולל לפסוק הנוכחי')}
   <h4>מקראות גדולות – תצוגת פרק</h4>
   <div class="row"><label>מספר טורים</label><input type="range" min="1" max="6" data-n="mgcols" value="${S.mgcols}"><span>${S.mgcols}</span></div>
   <div class="row"><label>גובה תיבת פירוש</label><input type="range" min="25" max="150" step="5" data-n="boxh" value="${S.boxh}"><span>${S.boxh}</span></div>
   <div class="row"><label>פריסה</label><select data-s="layout"><option value="below" ${S.layout==='below'?'selected':''}>הטקסט למעלה, המפרשים מתחת</option><option value="around" ${S.layout==='around'?'selected':''}>הטקסט באמצע, המפרשים מסביב (צורת הדף)</option></select></div>
   ${tg('sync','סנכרון גלילת המפרשים לפסוק שנבחר')}${tg('flow','טקסט רציף (פסוקים ברצף, כמו בספר)')}${tg('vtools','כפתורי פעולה ליד פסוק מסומן')}
   <h4>טקסט</h4>
   ${tg('nikud','ניקוד')}${tg('teamim','טעמי המקרא')}${tg('vn','מספרי פסוקים')}${tg('aliyah','סימוני פרשות ועליות')}${tg('par','פרשיות פתוחות וסתומות {פ} {ס}')}
   ${tg('shva','הדגשת שווא נע')}${tg('dagesh','הדגשת דגש חזק')}${tg('fn','הערות שוליים (לחיצה על המספר)')}${tg('fninline','הערות שוליים בגוף הטקסט')}
   ${tg('justify','יישור הטקסט לשני הצדדים')}${tg('hashem','כינוי לשמות השם (ה׳, אלקים)')}${tg('rashi','גופן רש״י למפרשים')}${tg('pg','מספרי עמודים של הדפוס (בספרים מפרויקט פרידברג)')}
   <div class="row"><label>הערות שוליים</label><select data-s="fnMode"><option value="popup" ${S.fnMode!=='bottom'?'selected':''}>בחלון קופץ בלחיצה</option><option value="bottom" ${S.fnMode==='bottom'?'selected':''}>בשולי הפסוק / המפרש</option></select></div>
   ${tg('dictClick','מילון בלחיצה כפולה על מילה')}${tg('ctxmenu','תפריט פעולות בלחיצה ימנית על טקסט מסומן')}${tg('infinite','גלילה מתמשכת בתצוגת טקסט')}
   ${tg('abb','פתיחת ראשי תיבות')}${tg('emnm','סימני עין משפט')}${tg('censor','נוסח הצנזורה (במקום הנוסח המקורי)')}
  `);
  $$('[data-n]', body).forEach(r => { r.oninput = () => { S[r.dataset.n] = +r.value; r.nextElementSibling.textContent = r.value; applySettings(); save(); }; if (r.dataset.n === 'vcols') r.onchange = rerender; });
  $$('[data-s]', body).forEach(s => s.onchange = () => { S[s.dataset.s] = s.value; applySettings(); save(); if (s.dataset.s === 'layout' || s.dataset.s === 'fnMode') rerender(); });
  $$('[data-k]', body).forEach(c => c.onchange = () => { S[c.dataset.k] = c.checked; applySettings(); save(); if (['nikud','teamim','vn','flow','vtools','showEmpty','boxChapter','hashem'].includes(c.dataset.k)) rerender(); });
}
function rerender(){ if (ST.bookId != null) showBook(); }

/* library roots */
async function addRoot(){
  if (window.showDirectoryPicker) {
    try {
      const h = await window.showDirectoryPicker({ id: 'ohalei-kedem', mode: 'read' });
      if (LIB.roots.some(r => r.name === h.name)) { toast('התיקייה כבר בספרייה'); return; }
      LIB.roots.push({ name: h.name, handle: h });
      await IDB.set('roots', LIB.roots.filter(r => r.handle).map(r => r.handle));
      await scanLibrary(); afterScan();
    } catch(e) { if (e.name !== 'AbortError') { toast('הדפדפן לא איפשר גישה – נסו את הבחירה החלופית'); $('#dirpick').click(); } }
  } else $('#dirpick').click();
}
$('#dirpick').onchange = async e => {
  const files = Array.from(e.target.files); if (!files.length) return;
  const name = files[0].webkitRelativePath.split('/')[0];
  LIB.roots = LIB.roots.filter(r => r.name !== name); LIB.roots.push({ name, files });
  await scanLibrary(); afterScan();
};
function openLibSettings(){
  const body = openPanel('תיקיות הספרייה', `
    <div class="notice">הספרייה נקראת ישירות מהתיקיות במחשב שלך. כדי להוסיף חיבורים: העתיקו קובצי txt (בפורמט אוצריא: &lt;h1&gt; לשם הספר, &lt;h2&gt;/&lt;h3&gt; לפרקים ולפסוקים) לתוך אחת התיקיות ולחצו "סריקה מחדש". קובץ בשם "X על Y", או קובץ בתוך תיקייה ששמה מתחיל ב"מפרשי…"/"פרשני…"/"תרגומים", מתקשר אוטומטית לספר Y.</div>
    ${LIB.roots.map((r, i) => `<div class="res">📁 ${esc(r.name)} ${r.handle ? '' : '<small>(נטענה באופן זמני)</small>'} <button class="pbtn" data-rm="${i}" style="float:left">הסר</button></div>`).join('') || '<div class="empty">אין תיקיות</div>'}
    <div class="row"><button class="pbtn pri" id="lsAdd">➕ הוספת תיקייה</button><button class="pbtn" id="lsRescan">⟳ סריקה מחדש</button></div>
    <h4>תיקיית קליטה (קליטה אוטומטית)</h4>
    <div class="notice">סמנו תיקייה אחת או יותר. כל קובץ שיועתק אליהן (טקסט, Word, PDF…) ייקלט לבד, ישויך למאגר ויתווסף לאינדקס – בלי לחיצה נוספת. הבדיקה נעשית כל ${S.watchSec || 20} שניות כשהתוכנה פתוחה. מומלץ ליצור תיקייה קטנה ייעודית (למשל "קליטה") ולהוסיף אותה כתיקייה בספרייה.</div>
    ${LIB.roots.filter(r => r.handle).map(r => `<label class="chk"><input type="checkbox" data-watch="${esc(r.name)}" ${(S.watch || []).includes(r.name) ? 'checked' : ''}> 📁 ${esc(r.name)}</label>`).join('') || '<div class="empty">אין תיקיות שנבחרו מהמחשב</div>'}
    <label class="chk"><input type="checkbox" id="lsAutoIdx" ${S.autoIndex ? 'checked' : ''}> לאנדקס אוטומטית כל ספר חדש או שהשתנה</label>
    <h4>אינדקס חיפוש ומקורות מצטטים</h4>
    <div class="notice">האינדקס מאיץ מאוד את החיפוש בכל הספרייה ומאפשר לראות ליד כל פסוק <b>"📎 מצוטט ב…"</b> – כל המקומות בספרייה שמפנים אליו. בנייה ראשונה לוקחת כמה דקות (אפשר להמשיך לקרוא בינתיים); אחר כך מתעדכנים רק ספרים חדשים או שהשתנו.<br>מצב: <b>${INDEX.ready ? `מוכן (${INDEX.blooms.size.toLocaleString()} ספרים${INDEX.stale ? `, ${INDEX.stale} ממתינים לעדכון` : ''})` : 'לא נבנה'}</b> <span id="idxProg"></span></div>
    <div class="row"><button class="pbtn pri" id="lsIdx">${INDEX.building ? 'עצור בנייה' : INDEX.ready ? 'עדכון האינדקס' : 'בניית אינדקס'}</button><button class="pbtn" id="lsIdxRe">בנייה מחדש מאפס</button></div>
    <h4>הפעלה כאפליקציה</h4>
    <div class="notice">לפתיחה בחלון נפרד בלי סרגלי דפדפן: הריצו פעם אחת את הקובץ <b>"התקנת אהלי קדם.bat"</b> שנמצא ליד הקובץ הזה. הוא יוצר קיצור דרך בשולחן העבודה ובתפריט התחל, עם סמל משלו.</div>
    <div class="row"><button class="pbtn" id="lsExport">שמירת הגדרות לקובץ</button><label class="pbtn">טעינת הגדרות<input type="file" id="lsImport" accept=".json" style="display:none"></label></div>`);
  $('#lsAdd').onclick = addRoot;
  $$('[data-watch]', body).forEach(c => c.onchange = () => { S.watch = $$('[data-watch]', body).filter(x => x.checked).map(x => x.dataset.watch); save(); startWatch(); toast(S.watch.length ? 'תיקיית הקליטה פעילה' : 'הקליטה האוטומטית כבויה'); });
  $('#lsAutoIdx').onchange = e => { S.autoIndex = e.target.checked; save(); if (S.autoIndex) buildIndex(true); };
  $('#lsIdx').onclick = () => { buildIndex(true); setTimeout(openLibSettings, 300); };
  $('#lsIdxRe').onclick = async () => { if (INDEX.building) return; await IDB.clear('idx'); buildIndex(false); setTimeout(openLibSettings, 300); };
  $('#lsRescan').onclick = async () => { CACHE.clear(); await scanLibrary(); afterScan(); toast('הספרייה עודכנה'); };
  $$('[data-rm]', body).forEach(b => b.onclick = async () => { LIB.roots.splice(+b.dataset.rm, 1); await IDB.set('roots', LIB.roots.filter(r => r.handle).map(r => r.handle)); CACHE.clear(); await scanLibrary(); afterScan(); openLibSettings(); });
  $('#lsExport').onclick = () => { const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'הגדרות אהלי קדם.json'; a.click(); };
  $('#lsImport').onchange = async e => { try { const o = JSON.parse(await e.target.files[0].text()); Object.assign(S, o); save(); applySettings(); buildLinks(); buildTree(); toast('ההגדרות נטענו'); } catch(err) { toast('קובץ לא תקין'); } };
}

/* link manager */
function openLinks(){
  const F = LIB.files.filter(f => f.supported);
  const bases = F.filter(f => f.children.length || f.versions.length).sort((a, b) => b.children.length - a.children.length);
  const body = openPanel('ניהול קישורים', `
    <div class="notice">הקישורים נוצרים אוטומטית לפי שמות הקבצים והתיקיות. כאן אפשר לבדוק ולתקן: לקשר ספר לספר אחר, לבטל קישור, או לשנות את השם שמופיע בכותרת הטור.</div>
    <div class="row"><input id="lkq" placeholder="חפש ספר…" style="flex:1;padding:5px"><select id="lkf"><option value="all">הכל</option><option value="linked">מקושרים</option><option value="unlinked">לא מקושרים</option><option value="bases">ספרי בסיס</option></select></div>
    <div id="lkl"></div>
    <datalist id="lkdl">${[...new Set(F.filter(f => f.role !== 'version').map(f => f.path))].slice(0, 6000).map(p => `<option value="${esc(p)}">`).join('')}</datalist>`);
  const draw = () => {
    const q = norm($('#lkq').value), mode = $('#lkf').value;
    let list = mode === 'bases' ? bases : F.filter(f => mode === 'all' || (mode === 'linked' ? f.target != null : f.target == null));
    if (q) list = list.filter(f => norm(f.path).includes(q) || norm(f.title).includes(q));
    list = list.slice(0, 150);
    $('#lkl').innerHTML = mode === 'bases' ? list.map(f => `<div class="res" data-open="${f.id}"><span class="rt">${esc(f.title)}</span> – ${f.children.length} פירושים, ${f.versions.length} נוסחים</div>`).join('')
      : `<table class="links">${list.map(f => `<tr><td><b>${esc(f.title)}</b><br><small style="color:var(--muted)">${esc(f.path)}</small><br>${f.target != null ? `↰ ${esc(LIB.files[f.target].title)} · <i>${esc(f.label)}</i> · ${f.role === 'version' ? 'נוסח' : f.role === 'trans' ? 'תרגום' : 'פירוש'}` : '<span style="color:var(--muted)">לא מקושר</span>'}</td><td style="width:60px"><button class="pbtn" data-edit="${f.id}">ערוך</button></td></tr>`).join('')}</table>`;
    $$('[data-open]', body).forEach(d => d.onclick = () => go({ p: LIB.files[+d.dataset.open].path }));
    $$('[data-edit]', body).forEach(b => b.onclick = () => editLink(LIB.files[+b.dataset.edit], b.closest('td').previousElementSibling));
  };
  $('#lkq').oninput = draw; $('#lkf').onchange = draw; draw();
}
function editLink(f, cell){
  cell.innerHTML = `<b>${esc(f.title)}</b><div class="row"><input list="lkdl" id="lkT" placeholder="נתיב הספר שאליו לקשר (ריק = ביטול)" style="flex:1" value="${f.target != null ? esc(LIB.files[f.target].path) : ''}"></div>
   <div class="row"><input id="lkL" placeholder="שם הטור" value="${esc(f.label || '')}" style="flex:1"><select id="lkR"><option value="comm">פירוש</option><option value="trans" ${f.role==='trans'?'selected':''}>תרגום (מקביל פסוק לפסוק)</option><option value="version" ${f.role==='version'?'selected':''}>נוסח מקביל</option></select></div>
   <div class="row"><button class="pbtn pri" id="lkS">שמור</button><button class="pbtn" id="lkA">החזר לאוטומטי</button></div>`;
  $('#lkS').onclick = () => { const tp = $('#lkT').value.trim(); S.overrides[f.path] = tp ? { path: tp, label: $('#lkL').value.trim(), role: $('#lkR').value } : ''; save(); for (const b of CACHE.values()) b.mapCache.clear(); buildLinks(); buildTree(); toast('נשמר'); openLinks(); };
  $('#lkA').onclick = () => { delete S.overrides[f.path]; save(); for (const b of CACHE.values()) b.mapCache.clear(); buildLinks(); buildTree(); openLinks(); };
}

/* ---------------- search ---------------- */
function makeSearchRe(q, o){
  if (!q) return null;
  try {
    let src;
    if (o.regex) src = q;
    else {
      let t = o.ignoreMarks ? stripAllMarks(q) : q;
      t = t.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // allow vowel marks / placeholders between letters
      if (o.ignoreMarks) t = t.split('').map(ch => /[א-ת]/.test(ch) ? ch + '[\\u200B\\u0591-\\u05C7]*' : ch === ' ' ? '\\s+' : ch).join('');
      if (o.ignoreMarks) t = t.replace(/\\s\+/g, '[\\s\\u05BE]+');
      src = o.whole ? `(?<![א-ת][\u200B\u0591-\u05C7]*)${t}(?![א-ת])` : t;
    }
    return new RegExp(src, 'g');
  } catch(e) { return null; }
}
let SEARCH = { stop: false };
function openSearch(scope){
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null;
  const body = openPanel('חיפוש בטקסט', `
    <div class="row"><input id="sq" placeholder="מה לחפש?" style="flex:1;padding:6px;font-size:15px"><button class="pbtn pri" id="sgo">חפש</button></div>
    <div class="row"><select id="ssc">
      ${f ? `<option value="book" ${scope==='book'?'selected':''}>בספר הנוכחי</option><option value="family">בספר ובכל מפרשיו</option>` : ''}
      <option value="folder" ${scope==='folder'?'selected':''}>בתיקייה: ${esc(SEARCH.folder || (f ? f.dirs.join('/') : (LIB.roots[0]||{}).name || ''))}</option>
      <option value="all" ${scope==='all'||!f?'selected':''}>בכל הספרייה</option>
      <option value="tanakh" ${scope==='tanakh'?'selected':''}>בתנ״ך בלבד (קונקורדנציה)</option>
      ${f && f.coll ? `<option value="coll">בכל ספרי ה${esc(f.coll)}</option>` : ''}</select></div>
    <label class="chk"><input type="checkbox" id="sim" checked> התעלם מניקוד וטעמים</label>
    <label class="chk"><input type="checkbox" id="swh"> מילה שלמה</label>
    <label class="chk"><input type="checkbox" id="srx"> ביטוי רגולרי (מתקדם)</label>
    <label class="chk"><input type="checkbox" id="sidx" ${S.useIndex ? 'checked' : ''} ${INDEX.ready ? '' : 'disabled'}> חיפוש מהיר באינדקס ${INDEX.ready ? '<small>(מילים שלמות, כולל אותיות השימוש)</small>' : '<small>(האינדקס עוד לא נבנה – ⚙ ספרייה)</small>'}</label>
    <div id="sstat" style="color:var(--muted);font-size:12px;margin:6px 0"></div><div id="sres"></div>`);
  if (!SEARCH.folder && f) SEARCH.folder = f.dirs.join('/');
  $('#sq').focus();
  $('#sq').onkeydown = e => { if (e.key === 'Enter') runSearch(); };
  $('#sgo').onclick = () => { if (SEARCH.running) { SEARCH.stop = true; } else runSearch(); };
}
async function runSearch(){
  const q = $('#sq').value.trim(); if (!q) return;
  const opts = { ignoreMarks: $('#sim').checked, whole: $('#swh').checked, regex: $('#srx').checked };
  const re = makeSearchRe(q, opts); if (!re) { $('#sstat').textContent = 'ביטוי לא תקין'; return; }
  const scope = $('#ssc').value; const f = ST.bookId != null ? LIB.files[ST.bookId] : null;
  let list;
  if (scope === 'book') list = [f];
  else if (scope === 'family') list = [f].concat(childMetas(f));
  else if (scope === 'folder') list = LIB.files.filter(x => x.supported && (x.dirs.join('/') + '/').startsWith(SEARCH.folder + '/'));
  else if (scope === 'tanakh') list = TANAKH.map(n => LIB.keyMap.get(norm(n))).filter(id => id != null).map(id => LIB.files[id]);
  else if (scope === 'coll') list = LIB.files.filter(x => x.supported && x.coll === f.coll && x.role == null);
  else list = LIB.files.filter(x => x.supported);
  const useIdx = INDEX.ready && $('#sidx') && $('#sidx').checked && !opts.regex;
  if ($('#sidx')) { S.useIndex = $('#sidx').checked; save(); }
  let skipped = 0;
  if (useIdx) {
    const qw = idxWords(q);
    if (qw.length) list = list.filter(bk => { const bl = INDEX.blooms.get(bk.path); if (!bl) return true; const ok = qw.every(w => bloomHas(bl, w)); if (!ok) skipped++; return ok; });
  }
  SEARCH.running = true; SEARCH.stop = false; $('#sgo').textContent = 'עצור';
  const res = $('#sres'); res.innerHTML = ''; let count = 0, filesDone = 0; const MAX = 3000;
  const t0 = performance.now();
  for (const bk of list) {
    if (SEARCH.stop || count >= MAX) break;
    filesDone++;
    if (filesDone % 10 === 0) { $('#sstat').textContent = `נסרקו ${filesDone}/${list.length} ספרים · ${count} תוצאות`; await sleep(0); }
    let text; try { text = await getBookText(bk); } catch(e) { continue; }
    const lines = text.split(/\r?\n/); let head = '', head3 = '';
    const frag = [];
    for (let i = 0; i < lines.length && count < MAX; i++) {
      const L = lines[i]; const hm = L.match(/^\s*<h([2-6])[^>]*>([\s\S]*?)<\/h\1>/i);
      if (hm) { if (hm[1] === '2') { head = stripTags(hm[2]); head3 = ''; } else head3 = stripTags(hm[2]); continue; }
      const plain = stripTags(L.replace(/<i class="footnote">[\s\S]*?<\/i>/g, ''));
      const hay = opts.ignoreMarks ? stripAllMarksKeepLen(plain) : plain;
      re.lastIndex = 0; const m = re.exec(hay); if (!m) continue;
      count++;
      const s = Math.max(0, m.index - 60), e = Math.min(plain.length, m.index + m[0].length + 60);
      const snip = esc(plain.slice(s, m.index)) + '<mark>' + esc(plain.slice(m.index, m.index + m[0].length)) + '</mark>' + esc(plain.slice(m.index + m[0].length, e));
      frag.push(`<div class="res" data-p="${esc(bk.path)}" data-l="${i}"><div class="rt">${esc(bk.title)} ${esc(head)} ${esc(head3)}</div>${s > 0 ? '…' : ''}${snip}${e < plain.length ? '…' : ''}</div>`);
    }
    if (frag.length) res.insertAdjacentHTML('beforeend', frag.join(''));
  }
  SEARCH.running = false; $('#sgo').textContent = 'חפש';
  $('#sstat').textContent = `${count}${count >= MAX ? '+' : ''} תוצאות ב־${filesDone} ספרים${useIdx ? ` (האינדקס דילג על ${skipped} ספרים)` : ''} (${((performance.now() - t0) / 1000).toFixed(1)} שנ׳)${SEARCH.stop ? ' – נעצר' : ''}`;
  SEARCH.last = { text: q, opts };
  $$('.res', res).forEach(d => d.onclick = () => { ST.hl = Object.assign({ path: d.dataset.p }, SEARCH.last); go({ p: d.dataset.p, l: d.dataset.l }); });
}

/* ---------------- tree ---------------- */
function buildTree(){
  const root = { name: '', dirs: new Map(), files: [] };
  for (const f of LIB.files) {
    let n = root;
    for (const d of f.dirs) { if (!n.dirs.has(d)) n.dirs.set(d, { name: d, dirs: new Map(), files: [], path: (n.path ? n.path + '/' : '') + d }); n = n.dirs.get(d); }
    n.files.push(f);
  }
  LIB.tree = root;
  drawTree();
}
const openDirs = new Set(JSON.parse(localStorage.getItem('ok-open') || '[]'));
function drawTree(){
  const q = norm($('#libfilter').value || '');
  const tree = $('#tree');
  $$('#libmode button').forEach(b => b.classList.toggle('pri', b.dataset.tm === (S.treeMode || 'cat')));
  if (!q && (S.treeMode || 'cat') === 'cat' && LIB.tree) { drawCatTree(); markTree(ST.bookId != null ? LIB.files[ST.bookId] : null); return; }
  if (q) {
    const qt = q.split(' ');
    const hits = LIB.files.filter(f => { const h = norm(f.title + ' ' + f.name + ' ' + f.dirs.slice(-2).join(' ')); return qt.every(t => h.includes(t)); }).slice(0, 300);
    tree.innerHTML = hits.map(f => fileNode(f, true)).join('') || '<div class="empty" style="padding:10px">לא נמצא</div>';
  } else {
    const rec = (n) => {
      let h = '';
      for (const d of [...n.dirs.values()].sort((a, b) => a.name.localeCompare(b.name, 'he'))) {
        const open = openDirs.has(d.path);
        h += `<div class="tn dir ${open ? 'open' : ''}" data-dir="${esc(d.path)}" title="${esc(d.path)}">${esc(d.name)}</div>`;
        if (open) h += `<div class="kids">${rec(d)}</div>`;
      }
      for (const f of n.files.slice().sort((a, b) => a.name.localeCompare(b.name, 'he'))) h += fileNode(f);
      return h;
    };
    tree.innerHTML = rec(LIB.tree || { dirs: new Map(), files: [] });
  }
  markTree(ST.bookId != null ? LIB.files[ST.bookId] : null);
}
function fileNode(f, showPath){
  const n = f.children.length + f.versions.length;
  return `<div class="tn file ${f.supported ? '' : 'unsupported'}" data-file="${f.id}" title="${esc(f.path)}${f.supported ? '' : ' – סוג קובץ שאינו נתמך'}">${esc(showPath ? f.title : f.name)}${n ? `<span class="badge">(${n})</span>` : ''}${showPath ? `<div style="font-size:11px;color:var(--muted)">${esc(f.dirs.slice(-2).join(' / '))}</div>` : ''}</div>`;
}
$('#tree').onclick = e => {
  const d = e.target.closest('[data-dir]');
  if (d) { const p = d.dataset.dir; openDirs.has(p) ? openDirs.delete(p) : openDirs.add(p); localStorage.setItem('ok-open', JSON.stringify([...openDirs])); SEARCH.folder = p; drawTree(); return; }
  const fl = e.target.closest('[data-file]');
  if (fl) { const f = LIB.files[+fl.dataset.file]; if (!f.supported) { toast(f.synKey ? 'זהו קובץ סינופסיס – הוא מוצג בכפתור 📜 כ״י בתוך הספר עצמו' : 'סוג הקובץ אינו נתמך'); return; } ST.hl = null; if (e.ctrlKey || e.metaKey) openInNewTab({ p: f.path }); else go({ p: f.path }); }
};
$$('#libmode [data-tm]').forEach(b => b.onclick = () => { S.treeMode = b.dataset.tm; save(); drawTree(); });
$('#libCats').onclick = () => LIB.ready && openCatManager();
$('#tree').oncontextmenu = e => { const d = e.target.closest('[data-dir],[data-file]'); if (!d) return; const path = d.dataset.dir || (d.dataset.file != null ? LIB.files[+d.dataset.file].path : null); if (!path || path.startsWith('cat:')) { if (d.dataset.file != null) { e.preventDefault(); assignCategory(LIB.files[+d.dataset.file].path); } return; } e.preventDefault(); assignCategory(path); };
$('#libfilter').oninput = () => { clearTimeout(drawTree._t); drawTree._t = setTimeout(drawTree, 150); };
function markTree(f){ $$('.tn.cur').forEach(x => x.classList.remove('cur')); if (f) { const el = $(`.tn[data-file="${f.id}"]`); if (el) el.classList.add('cur'); } }

/* ---------------- reference box ---------------- */
function gotoRef(txt){
  if (!LIB.ready) return;
  txt = txt.trim(); if (!txt) return;
  const raw = txt.replace(/[,]/g, ' ').replace(/([א-ת׳״"'])([.:])(?=\s|$)/g, '$1 $2').replace(/:/g, ' : ');
  const toks = raw.split(/\s+/).filter(Boolean);
  // find the longest prefix that names a book
  for (let n = Math.min(toks.length, 7); n >= 1; n--) {
    const name = norm(toks.slice(0, n).join(' '));
    let id = LIB.keyMap.get(name);
    if (id == null) { const s = LIB.shortMap.get(name); if (s && s.length) id = (s.find(x => !x.coll) || s[0]).id; }
    if (id == null) id = LIB.titleMap.get(name);
    if (id == null) continue;
    const rest = toks.slice(n).filter(t => t !== ':');
    const f = LIB.files[id];
    loadBook(id).then(b => {
      let u = 0, k = null;
      if (rest.length && b.depth > 0) {
        let v1;
        if (b.kind0 === 'daf') { const g = gem(rest[0]); const sep = rest[1] === '.' || rest[1] === ':' ? rest[1] : (/[:]$/.test(rest[0]) ? ':' : '.'); v1 = g * 2 + (sep === ':' ? 1 : 0); }
        else v1 = gem(rest[0]) || +rest[0];
        u = b.unitOfVal.get(String(v1)) ?? 0;
        const vr = rest.find((t, i) => i > 0 && t !== '.' && t !== ':');
        if (vr && b.kind0 !== 'daf') { const v2 = gem(vr) || +vr; if (v2 > 0) { const e = b.E.find(x => !x.h && x.addr && x.addr[0] === v1 && lineKey(b, x) && (b.depth === 1 ? x.ord === v2 : x.addr[1] === v2)); if (e) k = lineKey(b, e); } }
      } else if (rest.length) { const g = gem(rest[0]) || +rest[0]; if (g > 0 && g <= b.units.length) u = g - 1; }
      ST.hl = null; go({ p: f.path, u, k });
    });
    return;
  }
  // otherwise: title search in the library pane
  S.libOpen = true; applySettings(); $('#libfilter').value = txt; drawTree();
}
$('#refbox').onkeydown = e => { if (e.key === 'Enter') { gotoRef(e.target.value); e.target.blur(); } };

/* ---------------- hover previews & footnotes ---------------- */
let tipTimer = null;
document.addEventListener('mouseover', e => {
  const a = e.target.closest && e.target.closest('a.ref');
  if (!a) return;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(async () => {
    const id = +a.dataset.id; const f = LIB.files[id]; const b = await loadBook(id);
    const ui = b.unitOfVal.get(String(a.dataset.u)); if (ui == null) return;
    const u = b.units[ui]; let html = '';
    if (a.dataset.v) { const e2 = b.E.slice(u.start, u.end).find(x => !x.h && (b.depth === 1 ? x.ord === +a.dataset.v : x.addr && x.addr[1] === +a.dataset.v)); if (e2) html = render(e2.html, { links: false }); }
    else html = b.E.slice(u.start, Math.min(u.end, u.start + 6)).filter(x => !x.h).map(x => render(x.html, { links: false })).join(' ');
    showTip(a, `<div class="tt">${esc(f.title)} ${esc(u.title || '')}${a.dataset.v ? ':' + heb(+a.dataset.v) : ''}</div>${html}`);
  }, 350);
});
document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('a.ref')) { clearTimeout(tipTimer); setTimeout(() => { if (!$('#tip:hover')) hideTip(); }, 250); } });
$('#tip').onmouseleave = hideTip;
function showTip(anchor, html){ const t = $('#tip'); t.innerHTML = html; t.style.display = 'block'; const r = anchor.getBoundingClientRect(); const w = Math.min(480, window.innerWidth - 20); t.style.left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left + r.width / 2 - w / 2)) + 'px'; t.style.top = (r.bottom + 6 + 300 > window.innerHeight ? Math.max(10, r.top - 6 - Math.min(300, t.offsetHeight)) : r.bottom + 6) + 'px'; }
function hideTip(){ $('#tip').style.display = 'none'; }
document.addEventListener('click', async e => {
  const a = e.target.closest('a.ref');
  if (a) { e.preventDefault(); e.stopPropagation(); hideTip(); const newTab = e.ctrlKey || e.metaKey; const b = await loadBook(+a.dataset.id); const ui = b.unitOfVal.get(String(a.dataset.u)) ?? 0; let k = null; if (a.dataset.v) { const u = b.units[ui]; const e2 = b.E.slice(u.start, u.end).find(x => !x.h && (b.depth === 1 ? x.ord === +a.dataset.v : x.addr && x.addr[1] === +a.dataset.v)); if (e2) k = lineKey(b, e2); } ST.hl = null; const prm = { p: LIB.files[+a.dataset.id].path, u: ui, k }; newTab ? openInNewTab(prm) : go(prm); return; }
  const fm = e.target.closest('sup.footnote-marker');
  if (fm) { e.stopPropagation(); const n = fm.nextElementSibling; if (n && n.matches('i.footnote')) { if ($('#tip').style.display === 'block' && $('#tip').dataset.fm === fm.textContent) { hideTip(); return; } showTip(fm, `<div class="tt">הערה ${esc(fm.textContent)}</div>${n.innerHTML}`); $('#tip').dataset.fm = fm.textContent; } return; }
  if (!e.target.closest('#tip')) hideTip();
}, true);

/* ---------------- top bar & keys ---------------- */
$('#logo').onclick = () => { ST.hl = null; go({}); };
$('#bLib').onclick = () => { S.libOpen = !S.libOpen; save(); applySettings(); };
$('#bBack').onclick = () => history.back();
$('#bFwd').onclick = () => history.forward();
$('#bSearch').onclick = () => go({ search: 1 });
$('#bGuide').onclick = () => go({ guide: 1 });
$('#bNb').onclick = openNotebook;
$('#bTools').onclick = openTools;
$('#bBm').onclick = openBookmarks;
$('#bView').onclick = openView;
$('#bLinks').onclick = () => LIB.ready ? openLinks() : toast('יש לפתוח ספרייה קודם');
$('#bLibSet').onclick = openLibSettings;
$('#bAdd').onclick = () => openAddBooks();
$('#bNavTop').onclick = () => LIB.ready ? openNavigator() : toast('יש לפתוח ספרייה קודם');
$('#bHelp').onclick = openHelp;
const zoom = d => { S.fs = Math.max(12, Math.min(44, S.fs + d)); S.cfs = Math.max(11, Math.min(34, S.cfs + d * 0.75)); applySettings(); save(); };
$('#bZoomIn').onclick = () => zoom(2); $('#bZoomOut').onclick = () => zoom(-2);
document.addEventListener('keydown', e => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  if (e.ctrlKey && e.shiftKey && (e.key === 'F' || e.key === 'f')) { e.preventDefault(); go({ search: 1 }); return; }
  if (typing) { if (e.key === 'Escape') document.activeElement.blur(); return; }
  if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); e.key === 'ArrowRight' ? history.back() : history.forward(); return; }
  if (e.ctrlKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && ST.bookId != null) { e.preventDefault(); stepBook(e.key === 'ArrowLeft' ? 1 : -1); return; }
  if (e.ctrlKey && (e.key === 't' || e.key === 'T')) { e.preventDefault(); openInNewTab({}); return; }
  if (e.ctrlKey && (e.key === 'w' || e.key === 'W') && (S.tabs || []).length > 1) { e.preventDefault(); $(`[data-close="${S.tabIdx}"]`)?.click(); return; }
  if (e.ctrlKey || e.metaKey) return;
  if (e.key === 'g' || e.key === 'G' || e.key === 'ע') { e.preventDefault(); openNavigator(); return; }
  if (e.key === 'F7') { e.preventDefault(); togglePresent(); return; }
  if ((e.key === 'l' || e.key === 'L' || e.key === 'ך') ) { e.preventDefault(); go({ find: 1 }); return; }
  if ((e.key === 'm' || e.key === 'M' || e.key === 'צ') && $('#bParent')) { $('#bParent').click(); return; }
  if ((e.key === 'b' || e.key === 'B' || e.key === 'נ') && ST.bookId != null) { addBookmark(); return; }
  if (e.key === '+' || e.key === '=') { $('#bZoomIn').click(); return; }
  if (e.key === '-') { $('#bZoomOut').click(); return; }
  if (e.key === '?') { openHelp(); return; }
  if (e.key === '/') { e.preventDefault(); $('#refbox').focus(); $('#refbox').select(); }
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && ST.mode === 'mgv' && ST.bookId != null && !e.altKey) { e.preventDefault(); stepVerse(e.key === 'ArrowDown' ? 1 : -1); }
  else if (e.key === 'ArrowLeft' && !e.altKey) { if (ST.bookId != null) stepUnit(1); }
  else if (e.key === 'ArrowRight' && !e.altKey) { if (ST.bookId != null) stepUnit(-1); }
  else if (e.key === 'Escape') { closePanel(); hideTip(); }
});
window.addEventListener('hashchange', route);

/* =====================================================================
   מקראות גדולות – תצוגת פסוק (פסוק מוגדל, המפרשים בשני טורים מתחתיו)
   ===================================================================== */
function hueOf(s){ let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 360; }
function unitLineIdx(b, u){ const out = []; for (let i = u.start; i < u.end; i++) { const e = b.E[i]; if (!e.h && lineKey(b, e)) out.push(i); } return out; }
async function stepVerse(d){
  const b = CACHE.get(ST.bookId); if (!b) return;
  let ui = ST.unit, lines = unitLineIdx(b, b.units[ui]);
  let pos = lines.findIndex(i => lineKey(b, b.E[i]) === ST.sel); if (pos < 0) pos = 0;
  pos += d;
  while (pos < 0 || pos >= lines.length) {
    ui += d < 0 ? -1 : 1; if (ui < 0 || ui >= b.units.length) return;
    lines = unitLineIdx(b, b.units[ui]); pos = d < 0 ? lines.length - 1 : 0;
  }
  if (!lines.length) return;
  go(place({ u: ui, k: lineKey(b, b.E[lines[pos]]), l: null }));
}
async function renderMGV(f, b, token){
  const content = $('#content');
  const u = b.units[ST.unit];
  const lines = unitLineIdx(b, u);
  if (!lines.length) { ST.mode = 'mg'; return renderMG(f, b, token); }
  let idx = lines.find(i => lineKey(b, b.E[i]) === ST.sel);
  if (idx == null) idx = lines[0];
  const e = b.E[idx]; const key = lineKey(b, e); ST.sel = key;
  const sec = key.split('#')[0];
  const kids = selectedKids(f);
  const nref = refsFor(f, b, e).length;
  const isDaf = b.kind0 === 'daf';
  content.innerHTML = `<div class="mgv">
    <div class="mgvmain">
      <div class="mgvhead">${esc(f.title)} · ${esc(u.title || '')}</div>
      <div class="bigverse" id="baseText"><span class="v sel" data-k="${esc(key)}" data-i="${idx}"><span class="bvn">(${heb(e.ord)})</span> ${render(e.html, { hl: ST.hl })}</span></div>
      <div class="vnav">
        <button class="pbtn" id="vPrev">‹ ${isDaf ? 'קטע' : 'פסוק'} קודם</button>
        <button class="pbtn" id="vAll">★ כל המפרשים לפסוק</button>
        <button class="pbtn" id="vSrc" ${nref ? '' : 'disabled'} title="מקומות בספרייה שמצטטים את הפסוק (דורש אינדקס)">📎 מצוטט ב־${nref}${INDEX.ready ? '' : '?'}</button>
        <button class="pbtn" id="vCopy">העתק</button>
        <button class="pbtn" id="vBm">🔖</button>
        <button class="pbtn" id="vNext">${isDaf ? 'קטע' : 'פסוק'} הבא ›</button>
      </div>
      <div class="vnav small"><button class="pbtn" id="vMore" title="הצג אילו מפרשים נוספים מפרשים את הפסוק, ולחצו כדי להוסיף">＋ מפרשים נוספים לפסוק</button><button class="pbtn" id="vExp">⤢ הרחב הכל</button><button class="pbtn" id="vMin">— מזער הכל</button><button class="pbtn" id="vChap" title="פתח את כל הפרק עם המפרשים">▦ כל הפרק</button><button class="pbtn" id="vNote">📝 הערה</button>${synInfoFor(f, b, u) ? '<button class="pbtn" id="vSyn">📜 כתבי יד</button>' : ''}</div>
      <div id="vchips"></div>
      <div id="vsyn"></div>
      <div class="vcols" id="vcols">${Array.from({ length: S.vcols }, () => '<div class="vcol"></div>').join('')}</div>
      <div id="vempty" class="empty" style="text-align:center;margin:10px"></div>
    </div>
    <div class="vstrip" id="vstrip">${lines.map(i => { const k = lineKey(b, b.E[i]); return `<a data-k="${esc(k)}" class="${k === key ? 'cur' : ''}">${heb(b.E[i].ord).replace(/[׳״]/g, '')}</a>`; }).join('')}</div>
  </div>`;
  $('#vPrev').onclick = () => stepVerse(-1); $('#vNext').onclick = () => stepVerse(1);
  $('#vAll').onclick = () => openVerseComms();
  $('#vSrc').onclick = () => openSources(f, b, e);
  $('#vCopy').onclick = () => copyVerse($('#baseText .v'));
  $('#vBm').onclick = () => addBookmark();
  $('#vExp').onclick = () => $$('.cbox').forEach(x => { x.classList.remove('min'); x.classList.add('full'); });
  $('#vMin').onclick = () => $$('.cbox').forEach(x => { x.classList.add('min'); x.classList.remove('full'); });
  $('#vChap').onclick = () => { ST.mode = 'mg'; go(place({ m: 'mg' })); };
  $('#vNote').onclick = () => editNote(f.path, key, '');
  const synI = synInfoFor(f, b, u);
  const showSyn = async () => { $('#vsyn').innerHTML = '<div class="cbox"><div class="cboxh"><span class="tag" style="--hue:30">כתבי יד ודפוסים</span><span class="tools"><button onclick="this.closest(\'.cbox\').remove();S.synOpen=false;save()">✕</button></span></div><div class="cboxb loading">טוען…</div></div>'; const h = await synopsisHtmlFor(synI, b, e); const bb = $('#vsyn .cboxb'); if (bb) { bb.className = 'cboxb'; bb.innerHTML = synLegend() + h; } };
  if ($('#vSyn')) $('#vSyn').onclick = () => { S.synOpen = true; save(); showSyn(); };
  if (synI && S.synOpen) showSyn();
  $('#vMore').onclick = async () => {
    const all = childMetas(f); const shown = new Set(kids.map(k => k.id));
    $('#vchips').innerHTML = `<span class="loading">בודק ${all.length} ספרים…</span>`;
    const have = []; await pool(all, 5, async k => { try { const c = await loadBook(k.id); const m = mapOnto(c, b).get(u.val) || []; const vn = +key.split('#')[1]; if (m.some(x => x.key === key || x.key === sec || (x.v1 && x.key.split('#')[0] === sec && +x.key.split('#')[1] <= vn && x.v1 >= vn))) have.push(k); } catch(err) {} });
    have.sort((a, c) => chronoKey(a) - chronoKey(c));
    $('#vchips').innerHTML = have.length ? have.map(k => `<span class="chip ${shown.has(k.id) ? 'on' : ''}" data-id="${k.id}" style="--hue:${hueOf(k.label)}">${esc(k.label)}</span>`).join('') + ' <span class="chip all" id="chAll">הכל</span>' : '<span class="empty">אין מפרשים נוספים לפסוק זה</span>';
    $$('#vchips .chip[data-id]').forEach(ch => ch.onclick = () => { const k = LIB.files[+ch.dataset.id]; const corp = corpusOf(f); const nl = norm(k.label); S.sel[corp] = S.sel[corp] || []; if (S.sel[corp].includes(nl)) S.sel[corp] = S.sel[corp].filter(x => x !== nl); else S.sel[corp].push(nl); save(); rerender(); });
    if ($('#chAll')) $('#chAll').onclick = () => { const corp = corpusOf(f); S.sel[corp] = [...new Set((S.sel[corp] || []).concat(have.map(k => norm(k.label))))]; save(); rerender(); };
  };
  $$('#vstrip a').forEach(a => a.onclick = () => go(place({ k: a.dataset.k, l: null })));
  const cur = $('#vstrip a.cur'); if (cur) cur.scrollIntoView({ block: 'center' });
  if (!kids.length) { $('#vempty').innerHTML = 'לא נבחרו מפרשים. לחצו על <b>✔ מפרשים</b> או <b>★ כל המפרשים</b> בסרגל.'; return; }
  $('#vempty').innerHTML = `<span class="loading">טוען ${kids.length} מפרשים…</span>`;
  const got = new Map(); let done = 0;
  await pool(kids, 5, async k => {
    try { const c = await loadBook(k.id); got.set(k.id, { c, m: mapOnto(c, b).get(u.val) || [] }); } catch(err) {}
    setProg(5 + 95 * (++done) / kids.length);
  });
  setProg(0);
  if (token !== ST.loadingToken) return;
  const cols = $$('#vcols .vcol');
  let empty = [];
  for (const k of kids) {
    const r = got.get(k.id); if (!r) continue;
    const vnum = +key.split('#')[1];
    const covers = x => x.key === key || x.key === sec || (x.v1 && x.key.split('#')[0] === sec && +x.key.split('#')[1] <= vnum && x.v1 >= vnum);
    const mine = r.m.filter(covers);
    if (!mine.length && !S.showEmpty) { empty.push(k); continue; }
    const blocks = S.boxChapter ? r.m : mine;
    const hue = hueOf(k.label);
    const box = document.createElement('div'); box.className = 'cbox'; box.dataset.cid = k.id;
    box.innerHTML = `<div class="cboxh"><span class="tag" style="--hue:${hue}">${esc(k.label)}</span>${dateBadge(k)}<span class="tools"><button data-act="more" title="עוד">⋮</button><button data-act="min" title="מזער">—</button><button data-act="full" title="הרחב/צמצם">⤢</button><button data-act="open" title="פתח את הספר במקום זה">↗</button><button data-act="rm" title="הסר מהרשימה">✕</button></span></div>
      <div class="cboxb">${blocks.length ? blocks.map(bl => `<div class="cb ${covers(bl) ? 'sel' : ''}" data-k="${esc(bl.key)}">${bl.label && S.boxChapter ? `<span class="cbh">${esc(bl.label)}</span>` : ''}${bl.idx.map(i => render(r.c.E[i].html)).join('<br>')}</div>`).join('') : '<div class="empty">אין פירוש לפסוק זה</div>'}</div>`;
    // put each box in the currently shortest column (like the printed page)
    let tgt = cols[0]; for (const c of cols) if (c.offsetHeight < tgt.offsetHeight) tgt = c;
    tgt.appendChild(box);
    if (S.boxChapter) { const s = $('.cb.sel', box); if (s) { const bb = $('.cboxb', box); bb.scrollTop = s.offsetTop - bb.offsetTop - 4; } }
    box.querySelector('[data-act=min]').onclick = () => box.classList.toggle('min');
    box.querySelector('[data-act=more]').onclick = ev => { ev.stopPropagation(); boxMenu(ev.currentTarget, k, b); };
    box.querySelector('[data-act=full]').onclick = () => box.classList.toggle('full');
    box.querySelector('[data-act=open]').onclick = () => openChildAt(k.id, b);
    box.querySelector('[data-act=rm]').onclick = () => { const corp = corpusOf(f); S.sel[corp] = (S.sel[corp] || []).filter(x => x !== norm(k.label)); save(); box.remove(); };
    $$('.cb', box).forEach(cb => cb.onclick = ev => { if (ev.target.closest('a.ref,sup')) return; if (cb.dataset.k !== key && cb.dataset.k.includes('#')) go(place({ k: cb.dataset.k })); });
  }
  $('#vempty').innerHTML = empty.length ? `${empty.length} מפרשים נבחרים אינם מפרשים פסוק זה: <span style="font-size:12px">${empty.map(k => esc(k.label)).join(' · ')}</span>` : '';
  if (ST.hl) scrollToHit();
}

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
      <label class="chk"><input type="checkbox" id="cmpO" ${S.cmpOnly ? 'checked' : ''}> רק שורות עם הבדלים</label> <button class="pbtn" id="cmpSyn" title="כל הנוסחים והתרגומים זה מתחת לזה, מילה מול מילה">▤ סינופסיס של כל הנוסחים</button></div>
    <div class="notice" style="text-align:center"><del>מחוק</del> = קיים רק בטור הימני · <ins>מודגש</ins> = קיים רק בטור השמאלי</div>
    <div id="cmpBody" class="loading">משווה…</div>`;
  const upd = () => { S.cmpA = $('#cmpA').value; S.cmpB = $('#cmpB').value; S.cmpIgnore = $('#cmpI').checked; S.cmpPlene = $('#cmpP').checked; S.cmpOnly = $('#cmpO').checked; save(); showBook(); };
  ['cmpA', 'cmpB', 'cmpI', 'cmpP', 'cmpO'].forEach(id => $('#' + id).onchange = upd);
  const textsFor = async (path) => {
    const m = new Map(); const id = LIB.byPath.get(path).id;
    if (id === f.id) { for (let i = u.start; i < u.end; i++) { const e = b.E[i]; const k = lineKey(b, e); if (k) m.set(k, plainOfHtml(e.html)); } return m; }
    const c = await loadBook(id);
    for (const bl of mapOnto(c, b).get(u.val) || []) m.set(bl.key, (m.has(bl.key) ? m.get(bl.key) + ' ' : '') + bl.idx.map(i => plainOfHtml(c.E[i].html)).join(' '));
    return m;
  };
  const [TA, TB] = await Promise.all([textsFor(S.cmpA), textsFor(S.cmpB)]);
  if (token !== ST.loadingToken) return;
  const keys = [];
  for (let i = u.start; i < u.end; i++) { const k = lineKey(b, b.E[i]); if (k && !keys.includes(k)) keys.push(k); }
  for (const k of [...TA.keys(), ...TB.keys()]) if (!keys.includes(k)) keys.push(k);
  let rows = [], nd = 0;
  for (const k of keys) {
    const a = TA.get(k) || '', bb = TB.get(k) || '';
    const d = diffWords(a, bb); if (!d.same) nd++;
    if (S.cmpOnly && d.same) continue;
    const lab = k.includes('#') ? heb(+k.split('#')[1]) : '';
    rows.push(`<tr class="${d.same ? 'same' : ''}"><td class="cn">${lab}</td><td>${d.a || '<span class="empty">—</span>'}</td><td>${d.b || '<span class="empty">—</span>'}</td></tr>`);
  }
  $('#cmpBody').className = '';
  $('#cmpBody').innerHTML = `<div style="text-align:center;color:var(--muted);margin:6px">${nd} מתוך ${keys.length} שורות שונות</div><table class="cmp"><thead><tr><th></th><th>${esc(LIB.byPath.get(S.cmpA).label || LIB.byPath.get(S.cmpA).title)}</th><th>${esc(LIB.byPath.get(S.cmpB).label || LIB.byPath.get(S.cmpB).title)}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

/* =====================================================================
   אינדקס: חיפוש מהיר + "מצוטט ב…" (קישורים הפוכים)
   ===================================================================== */
const INDEX = { ready: false, blooms: new Map(), refs: new Map(), building: false, stop: false, stale: 0 };
function fnv(s, seed){ let h = seed >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const PFX = /^[והבכלמש]/;
function idxWords(plain){
  return stripAllMarks(plain).replace(/["'׳״`]/g, '').split(/[^א-ת]+/).filter(w => w.length >= 2);
}
function wordVariants(w, add){
  w = w.replace(/[ךםןףץ]/g, c => FINAL[c]);
  const vs = [w]; let x = w; for (let i = 0; i < 3 && x.length > 2 && PFX.test(x); i++) { x = x.slice(1); vs.push(x); }
  for (const v of vs) { add(v); const l = looseW(v); add('L:' + l); for (const sf of ['ים','ות','ה','ת','ו','י','ם','ן','נו','הם','יו','יה','ין','א']) if (v.length > sf.length + 1 && v.endsWith(sf)) add('L:' + looseW(v.slice(0, -sf.length))); }
}
function makeBloom(words){
  const m = Math.min(1 << 23, Math.max(1024, 1 << Math.ceil(Math.log2(words.size * 10 + 1))));
  const bits = new Uint8Array(m >> 3);
  for (const w of words) { const h1 = fnv(w, 2166136261), h2 = fnv(w, 33554467) | 1; for (let k = 0; k < 4; k++) { const p = (h1 + Math.imul(k, h2)) >>> 0 & (m - 1); bits[p >> 3] |= 1 << (p & 7); } }
  return { m, bits };
}
function bloomHas(bl, w){ const h1 = fnv(w, 2166136261), h2 = fnv(w, 33554467) | 1; for (let k = 0; k < 4; k++) { const p = (h1 + Math.imul(k, h2)) >>> 0 & (bl.m - 1); if (!(bl.bits[p >> 3] & (1 << (p & 7)))) return false; } return true; }
const REF_SCAN = /\(([^()\d]{2,40}?)\s+([א-ת][א-ת׳״'"]{0,5})(?:\s*[:,]\s*|\s+)([א-ת][א-ת׳״'"]{0,5})(?:\s*[-–][^)]{0,12})?\)|\(([^()\d]{2,40}?)\s+([א-ת][א-ת׳״'"]{0,5})\s*([.:])\)/g;
function ckOf(f){ return f.size + '|' + f.mtime; }
async function indexBook(f){
  const text = await getBookText(f);
  const lines = text.split(/\r?\n/);
  const words = new Set(); const refs = [];
  const add = w => words.add(w);
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]; if (!L || /^\s*<h1/i.test(L)) continue;
    const plain = stripTags(L);
    for (const w of idxWords(plain)) wordVariants(w, add);
    if (plain.indexOf('(') >= 0) { REF_SCAN.lastIndex = 0; let m; const pl = stripAllMarks(plain); while ((m = REF_SCAN.exec(pl))) refs.push(m[1] ? [m[1], m[2], m[3], '', i] : [m[4], m[5], '', m[6], i]); }
  }
  const bl = makeBloom(words);
  return { v: 2, ck: ckOf(f), m: bl.m, bits: bl.bits, refs };
}
async function buildIndex(onlyStale = true){
  if (INDEX.building) { INDEX.stop = true; return; }
  INDEX.building = true; INDEX.stop = false;
  const have = new Map();
  try { const db = await IDB.open(); await new Promise(res => { const tx = db.transaction('idx'); const st = tx.objectStore('idx'); const rq = st.openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { have.set(c.key, c.value.ck + '|' + (c.value.v || 1)); c.continue(); } else res(); }; rq.onerror = res; }); } catch(e) {}
  const list = LIB.files.filter(f => f.supported && (!onlyStale || have.get(f.path) !== ckOf(f) + '|2'));
  const t0 = performance.now(); let done = 0;
  for (const f of list) {
    if (INDEX.stop) break;
    try { const rec = await indexBook(f); await IDB.put('idx', f.path, rec); } catch(e) { console.warn('index', f.path, e); }
    done++;
    if (done % 5 === 0 || done === list.length) {
      const el = (performance.now() - t0) / 1000, left = el / done * (list.length - done);
      $('#libstat').innerHTML = `בונה אינדקס ${done}/${list.length} · נותרו כ־${Math.ceil(left / 60)} דק׳ <a href="#" id="idxStop">עצור</a>`;
      const st = $('#idxStop'); if (st) st.onclick = ev => { ev.preventDefault(); INDEX.stop = true; };
      if ($('#idxProg')) $('#idxProg').textContent = `${done}/${list.length}`;
      await sleep(0);
    }
  }
  // remove entries of files that no longer exist
  const exist = new Set(LIB.files.map(f => f.path));
  for (const p of have.keys()) if (!exist.has(p)) await IDB.del('idx', p);
  INDEX.building = false;
  await loadIndex();
  toast(INDEX.stop ? 'בניית האינדקס נעצרה (אפשר להמשיך מאוחר יותר)' : 'האינדקס מוכן');
}
async function loadIndex(){
  INDEX.blooms = new Map(); INDEX.refs = new Map(); INDEX.stale = 0;
  let n = 0;
  try {
    const db = await IDB.open();
    await new Promise(res => { const rq = db.transaction('idx').objectStore('idx').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(); const f = LIB.byPath.get(c.key); const v = c.value; if (f && v.ck === ckOf(f) && v.v === 2) { INDEX.blooms.set(f.path, { m: v.m, bits: v.bits }); n++; for (const r of v.refs || []) { const t = resolveRefCached(r); if (t) { if (!INDEX.refs.has(t)) INDEX.refs.set(t, []); INDEX.refs.get(t).push([f.id, r[4]]); } } } c.continue(); }; rq.onerror = res; });
  } catch(e) {}
  INDEX.ready = n > 0;
  INDEX.stale = LIB.files.filter(f => f.supported && !INDEX.blooms.has(f.path)).length;
  updateLibStat();
}
const REFC = new Map();
function resolveRefCached(r){
  const ck = r[0] + '|' + r[1] + '|' + r[2] + '|' + r[3];
  if (REFC.has(ck)) return REFC.get(ck);
  const x = r[3] ? resolveRefText(r[0], r[1], null, r[3]) : resolveRefText(r[0], r[1], r[2]);
  const key = x ? LIB.files[x.id].path + '|' + x.u + '|' + (x.v || '') : null;
  REFC.set(ck, key); return key;
}
function refsFor(f, b, e){
  if (!INDEX.ready || !e || !e.addr || !e.addr.length) return [];
  if (b.kind0 === 'daf') return INDEX.refs.get(f.path + '|' + e.addr[0] + '|') || [];
  const v = b.depth === 1 ? e.ord : e.addr[1];
  return INDEX.refs.get(f.path + '|' + e.addr[0] + '|' + v) || [];
}
async function openSources(f, b, e){
  const list = refsFor(f, b, e);
  const u = b.units[ST.unit];
  const body = openPanel(`מצוטט ב־${list.length} מקומות – ${f.title} ${u.title || ''}:${heb(e.ord)}`, `<div class="vcpanel"><div class="row"><input id="srcf" placeholder="סינון לפי שם ספר…" style="flex:1;padding:5px"></div><div id="srcl" class="loading">טוען…</div></div>`);
  const byBook = new Map(); for (const [id, raw] of list) { if (!byBook.has(id)) byBook.set(id, []); byBook.get(id).push(raw); }
  const out = []; let n = 0;
  for (const [id, raws] of byBook) {
    const bk = LIB.files[id];
    let lines; try { lines = (await getBookText(bk)).split(/\r?\n/); } catch(err) { continue; }
    for (const raw of raws.slice(0, 20)) {
      const plain = plainOfHtml(lines[raw] || '');
      out.push(`<div class="res" data-p="${esc(bk.path)}" data-l="${raw}" data-n="${esc(norm(bk.title))}"><div class="rt">${esc(bk.title)}</div>${esc(plain.length > 260 ? plain.slice(0, 260) + '…' : plain)}</div>`);
    }
    if (++n % 10 === 0 && $('#srcl')) $('#srcl').textContent = `טוען… ${n}/${byBook.size}`;
  }
  if (!$('#srcl')) return;
  $('#srcl').className = ''; $('#srcl').innerHTML = out.join('') || '<div class="empty">אין</div>';
  $$('#srcl .res').forEach(d => d.onclick = () => go({ p: d.dataset.p, l: d.dataset.l }));
  $('#srcf').oninput = ev => { const q = norm(ev.target.value); $$('#srcl .res').forEach(d => d.style.display = !q || d.dataset.n.includes(q) ? '' : 'none'); };
}
function updateLibStat(){
  if (INDEX.building) return;
  const nb = LIB.files.filter(f => f.supported).length, nc = LIB.files.filter(f => f.target != null).length;
  let s = `${nb.toLocaleString()} ספרים · ${nc.toLocaleString()} מקושרים`;
  if (INDEX.ready) s += ` · אינדקס ✓${INDEX.stale ? ` (${INDEX.stale} לא מעודכנים)` : ''}`;
  else s += ` · <a href="#" id="idxBuild">בניית אינדקס לחיפוש מהיר</a>`;
  $('#libstat').innerHTML = s;
  const bb = $('#idxBuild'); if (bb) bb.onclick = ev => { ev.preventDefault(); buildIndex(false); };
}

/* =====================================================================
   קובצי Word ו־PDF
   ===================================================================== */
const CONV = new Map();
async function getBookText(meta){
  const file = await meta.getFile();
  let quick = null;
  if (meta.ext === 'txt') { quick = await file.text(); if (/<h[1-6][\s>]/i.test(quick.slice(0, 20000))) return quick; }
  const ck = meta.path + '|' + file.size + '|' + file.lastModified;
  if (CONV.has(ck)) return CONV.get(ck);
  let t;
  try { t = quick != null ? plainTxtToText(quick, meta) : await anyToText(file, meta); }
  catch(e) { console.warn(e); t = `<h1>${esc(meta.name)}</h1>\nלא ניתן היה לקרוא את הקובץ: ${esc(e.message || e)}`; }
  CONV.set(ck, t); if (CONV.size > 30) CONV.delete(CONV.keys().next().value);
  return t;
}
async function unzipEntry(buf, name){
  const dv = new DataView(buf); const dec = new TextDecoder();
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('קובץ Word פגום');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const fn = dec.decode(new Uint8Array(buf, p + 46, nl));
    if (fn === name) {
      const lnl = dv.getUint16(lho + 26, true), lel = dv.getUint16(lho + 28, true);
      const data = new Uint8Array(buf, lho + 30 + lnl + lel, csize);
      if (method === 0) return dec.decode(data);
      const out = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      return dec.decode(out);
    }
    p += 46 + nl + el + cl;
  }
  return null;
}
async function docxToText(file, meta){
  const buf = await file.arrayBuffer();
  const xml = await unzipEntry(buf, 'word/document.xml'); if (!xml) throw new Error('לא נמצא תוכן במסמך');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const styleName = new Map();
  try { const sx = await unzipEntry(buf, 'word/styles.xml'); if (sx) { const sd = new DOMParser().parseFromString(sx, 'application/xml'); for (const s of sd.getElementsByTagNameNS(W, 'style')) { const id = s.getAttributeNS(W, 'styleId') || s.getAttribute('w:styleId'); const nm = s.getElementsByTagNameNS(W, 'name')[0]; if (id && nm) styleName.set(id, (nm.getAttributeNS(W, 'val') || nm.getAttribute('w:val') || '').toLowerCase()); } } } catch(e) {}
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const at = (el, a) => el ? (el.getAttributeNS(W, a) || el.getAttribute('w:' + a)) : null;
  const out = [`<h1>${esc(meta.name)}</h1>`];
  for (const p of doc.getElementsByTagNameNS(W, 'p')) {
    const ps = p.getElementsByTagNameNS(W, 'pStyle')[0]; const sid = at(ps, 'val') || '';
    const sname = styleName.get(sid) || sid.toLowerCase();
    const ol = p.getElementsByTagNameNS(W, 'outlineLvl')[0];
    let lvl = null; const hm = sname.match(/heading\s*(\d)|כותרת\s*(\d)/); if (hm) lvl = +(hm[1] || hm[2]); else if (sname === 'title') lvl = 0; else if (ol) lvl = +at(ol, 'val') + 1;
    let html = '';
    for (const r of p.getElementsByTagNameNS(W, 'r')) {
      let t = '';
      for (const ch of r.childNodes) { if (ch.localName === 't') t += esc(ch.textContent); else if (ch.localName === 'tab') t += ' '; else if (ch.localName === 'br') t += '<br>'; }
      if (!t) continue;
      const rp = r.getElementsByTagNameNS(W, 'rPr')[0];
      const bold = rp && rp.getElementsByTagNameNS(W, 'b')[0] && at(rp.getElementsByTagNameNS(W, 'b')[0], 'val') !== '0';
      html += bold ? `<b>${t}</b>` : t;
    }
    if (!html.trim()) continue;
    if (lvl != null && lvl <= 5) out.push(`<h${Math.min(6, lvl + 2)}>${stripTags(html)}</h${Math.min(6, lvl + 2)}>`);
    else out.push(html);
  }
  return out.join('\n');
}
async function ensurePdfJs(){
  if (window.pdfjsLib) return window.pdfjsLib;
  for (const id of ['pdfjs-worker', 'pdfjs-main']) { const s = document.createElement('script'); s.textContent = $('#' + id).textContent; document.head.appendChild(s); }
  return window.pdfjsLib;
}
async function pdfToText(file, meta){
  const lib = await ensurePdfJs(); if (!lib) throw new Error('רכיב ה־PDF לא נטען');
  const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const out = [`<h1>${esc(meta.name)}</h1>`]; let chars = 0;
  for (let pn = 1; pn <= pdf.numPages; pn++) {
    const page = await pdf.getPage(pn); const tc = await page.getTextContent();
    const rows = [];
    for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const y = it.transform[5], x = it.transform[4]; let r = rows.find(r => Math.abs(r.y - y) < Math.max(2, (it.height || 10) * 0.4)); if (!r) { r = { y, items: [] }; rows.push(r); } r.items.push({ x, s: it.str, rtl: it.dir === 'rtl' || /[א-ת]/.test(it.str) }); }
    rows.sort((a, b) => b.y - a.y);
    out.push(`<h2>עמוד ${heb(pn)}</h2>`);
    for (const r of rows) { const rtl = r.items.filter(i => i.rtl).length >= r.items.length / 2; r.items.sort((a, b) => rtl ? b.x - a.x : a.x - b.x); const line = r.items.map(i => esc(i.s)).join(' ').replace(/\s+/g, ' ').trim(); if (line) { out.push(line); chars += line.length; } }
    page.cleanup();
  }
  if (chars < 20) out.push('בקובץ ה־PDF הזה אין שכבת טקסט (כנראה סריקה של תמונות), ולכן אי אפשר להציג אותו כטקסט.');
  return out.join('\n');
}

/* =====================================================================
   המרת פורמטים: Word ישן (doc), ODT, JSON של פרויקט פרידברג, טקסט רגיל
   ===================================================================== */
/* Word 97-2003 (.doc) text extraction: compound file + piece table */
function cfbRead(buf){
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0xE011CFD0) throw new Error('לא קובץ Word תקין');
  const ss = 1 << dv.getUint16(30, true), mss = 1 << dv.getUint16(32, true);
  const nFat = dv.getUint32(44, true), dirStart = dv.getUint32(48, true), miniCut = dv.getUint32(56, true);
  const miniFatStart = dv.getUint32(60, true), difatStart = dv.getUint32(68, true);
  const secOff = s => (s + 1) * ss;
  const difat = [];
  for (let i = 0; i < 109; i++) { const v = dv.getUint32(76 + i * 4, true); if (v < 0xFFFFFFFA) difat.push(v); }
  let d = difatStart, guard = 0;
  while (d < 0xFFFFFFFA && guard++ < 100000) { for (let i = 0; i < ss / 4 - 1; i++) { const v = dv.getUint32(secOff(d) + i * 4, true); if (v < 0xFFFFFFFA) difat.push(v); } d = dv.getUint32(secOff(d) + ss - 4, true); }
  const fat = new Uint32Array(difat.length * ss / 4);
  difat.forEach((s, i) => { for (let j = 0; j < ss / 4; j++) fat[i * ss / 4 + j] = dv.getUint32(secOff(s) + j * 4, true); });
  const chain = (start) => { const out = []; let s = start, g = 0; while (s < 0xFFFFFFFA && g++ < 1e7) { out.push(s); s = fat[s]; } return out; };
  const readChain = (start, size) => { const secs = chain(start); const out = new Uint8Array(secs.length * ss); secs.forEach((s, i) => out.set(new Uint8Array(buf, secOff(s), Math.min(ss, buf.byteLength - secOff(s))), i * ss)); return size != null ? out.subarray(0, size) : out; };
  const dirBytes = readChain(dirStart);
  const ddv = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  const entries = [];
  for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
    const nl = ddv.getUint16(o + 64, true); if (!nl) { entries.push(null); continue; }
    let name = ''; for (let i = 0; i < nl / 2 - 1; i++) name += String.fromCharCode(ddv.getUint16(o + i * 2, true));
    entries.push({ name, type: dirBytes[o + 66], start: ddv.getUint32(o + 116, true), size: ddv.getUint32(o + 120, true) });
  }
  const root = entries[0];
  let mini = null, miniFat = null;
  const get = (name) => {
    const e = entries.find(x => x && x.name === name && x.type === 2); if (!e) return null;
    if (e.size >= miniCut) return readChain(e.start, e.size);
    if (!mini) { mini = readChain(root.start, root.size); const mf = readChain(miniFatStart); const mdv = new DataView(mf.buffer, mf.byteOffset, mf.byteLength); miniFat = new Uint32Array(mf.length / 4); for (let i = 0; i < miniFat.length; i++) miniFat[i] = mdv.getUint32(i * 4, true); }
    const out = new Uint8Array(Math.ceil(e.size / mss) * mss); let s = e.start, i = 0;
    while (s < 0xFFFFFFFA && i * mss < out.length) { out.set(mini.subarray(s * mss, s * mss + mss), i * mss); s = miniFat[s]; i++; }
    return out.subarray(0, e.size);
  };
  return { get };
}
function docBinaryToText(buf){
  const cf = cfbRead(buf);
  const wd = cf.get('WordDocument'); if (!wd) throw new Error('חסר תוכן במסמך');
  const w = new DataView(wd.buffer, wd.byteOffset, wd.byteLength);
  const flags = w.getUint16(0x0A, true);
  if (flags & 0x0100) throw new Error('המסמך מוצפן');
  const tbl = cf.get((flags & 0x0200) ? '1Table' : '0Table'); if (!tbl) throw new Error('חסרה טבלת המסמך');
  const t = new DataView(tbl.buffer, tbl.byteOffset, tbl.byteLength);
  let p = 32; const csw = w.getUint16(p, true); p += 2 + csw * 2;
  const cslw = w.getUint16(p, true); const lw = p + 2; p += 2 + cslw * 4;
  const ccpText = w.getInt32(lw + 3 * 4, true);
  p += 2; // cbRgFcLcb
  const fcClx = w.getUint32(p + 33 * 8, true), lcbClx = w.getUint32(p + 33 * 8 + 4, true);
  let o = fcClx; const end = fcClx + lcbClx;
  while (o < end && tbl[o] === 0x01) { const cb = t.getUint16(o + 1, true); o += 3 + cb; }
  if (tbl[o] !== 0x02) throw new Error('מבנה Word לא מוכר');
  const lcb = t.getUint32(o + 1, true); const plc = o + 5; const n = (lcb - 4) / 12;
  const cps = []; for (let i = 0; i <= n; i++) cps.push(t.getUint32(plc + i * 4, true));
  const dec1252 = new TextDecoder('windows-1252'), dec16 = new TextDecoder('utf-16le');
  let out = '';
  for (let i = 0; i < n && cps[i] < ccpText; i++) {
    const pcd = plc + (n + 1) * 4 + i * 8;
    let fc = t.getUint32(pcd + 2, true);
    const len = Math.min(cps[i + 1], ccpText) - cps[i];
    if (fc & 0x40000000) { fc = (fc & 0x3FFFFFFF) / 2; out += dec1252.decode(wd.subarray(fc, fc + len)); }
    else out += dec16.decode(wd.subarray(fc, fc + len * 2));
  }
  // fields: drop the instruction part, keep the result
  out = out.replace(/\x13[^\x13\x14\x15]*\x14([^\x13\x15]*)\x15/g, '$1').replace(/\x13[^\x13\x15]*\x15/g, '');
  out = out.replace(/[\x01\x02\x05\x08\x13\x14\x15]/g, '').replace(/\x07/g, '\t').replace(/[\x0B\x0C]/g, '\r').replace(/ /g, ' ');
  return out.split('\r').map(s => s.replace(/\s+$/, '')).filter(s => s.trim());
}


async function odtToLines(buf){
  const xml = await unzipEntry(buf, 'content.xml'); if (!xml) throw new Error('לא נמצא תוכן בקובץ');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const out = [];
  const txt = (n) => { let s = ''; for (const c of n.childNodes) { if (c.nodeType === 3) s += c.nodeValue; else if (c.nodeType === 1) { const ln = c.localName; if (ln === 's') s += ' '.repeat(+(c.getAttribute('text:c') || 1)); else if (ln === 'tab' || ln === 'line-break') s += ' '; else if (ln === 'note') { const b = c.getElementsByTagNameNS('*', 'note-body')[0]; const cit = c.getElementsByTagNameNS('*', 'note-citation')[0]; if (b) s += '\u0001' + (cit ? cit.textContent : '*') + '\u0002' + txt(b).trim() + '\u0003'; } else s += txt(c); } } return s; };
  const fin = t => esc(t.replace(/\s+/g, ' ').trim()).replace(/\u0001([^\u0002]*)\u0002([^\u0003]*)\u0003/g, '<sup class="footnote-marker">$1</sup><i class="footnote">$2</i>');
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType !== 1) continue;
      if (c.localName === 'h') { const lvl = +(c.getAttribute('text:outline-level') || 1); const t = txt(c).replace(/[\u0001-\u0003][^\u0003]*\u0003?/g, '').replace(/\s+/g, ' ').trim(); if (t) out.push(`<h${Math.min(6, lvl + 1)}>${esc(t)}</h${Math.min(6, lvl + 1)}>`); }
      else if (c.localName === 'p') { const t = fin(txt(c)); if (t) out.push(t); }
      else walk(c);
    }
  };
  walk(doc.documentElement);
  return out;
}
const STRUCT_MARK = /^(?:\[?\s*(?:מסכת|מסכתא)\s|\[?\s*פרק\s|משנה\s+\[|\[[א-ת]{1,3}\]\s)/;
/* lines that were broken like a printed page are joined into paragraphs */
function joinPrinted(lines){
  const plain = lines.map(l => stripTags(l).trim());
  const lens = plain.filter(Boolean).map(l => l.length).sort((a, b) => a - b);
  if (lens.length < 40) return lines;
  const med = lens[lens.length >> 1];
  if (med > 75) return lines;
  const out = []; let cur = '';
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i], P = plain[i];
    if (!P) { if (cur) { out.push(cur); cur = ''; } continue; }
    if (/^<h\d/.test(L) || STRUCT_MARK.test(P) || /^<span class="pg">/.test(L) && !cur) { if (cur) out.push(cur); cur = ''; if (/^<h\d/.test(L)) { out.push(L); continue; } }
    cur = cur ? cur + ' ' + L : L;
    if (P.length < med * 0.6 && /[.:״"!?]$/.test(P)) { out.push(cur); cur = ''; }
  }
  if (cur) out.push(cur);
  return out;
}
/* find מסכת / פרק / משנה structure in plain lines and turn it into headings */
function structurize(lines, title){
  const out = [`<h1>${esc(title)}</h1>`];
  const plainOf = l => stripTags(l).trim();
  const perekLines = lines.filter(l => /^\[?\s*פרק\s+[^\[\]]{1,90}\]?\s*$/.test(plainOf(l))).length;
  const brLines = lines.filter(l => /^\[[א-ת]{1,3}\]\s+\S/.test(plainOf(l))).length;
  // bracketed letters count as mishna numbers only if each chapter starts again from [א]
  let starts = 0, startsA = 0, afterPerek = false;
  for (const l of lines) { const t = plainOf(l); if (/^\[?\s*פרק\s/.test(t)) { afterPerek = true; continue; } const bm = t.match(/^\[([א-ת]{1,3})\]\s/); if (bm && afterPerek) { starts++; if (bm[1] === 'א') startsA++; afterPerek = false; } }
  const mishnaBr = perekLines >= 1 && brLines >= 3 && starts > 0 && startsA >= 0.7 * starts;
  let pending = '';
  const push = (h) => { if (pending && !/^<h\d/.test(h)) { h = pending + ' ' + h; pending = ''; } out.push(h); };
  for (let L of lines) {
    if (/^<h\d/i.test(L)) { const ht = plainOf(L); if (!/^\[?\s*(פרק|מסכת|מסכתא)\s/.test(ht)) { out.push(L); continue; } L = esc(ht); }
    const t = plainOf(L); if (!t) continue;
    if (/^<span class="pg">[^<]*<\/span>$/.test(L.trim())) { pending += L.trim(); continue; }
    let m = t.match(/^(?:מסכת\s+(.+?)\s+(?=פרק\s|משנה\s))?(?:פרק\s+(.+?)\s+(?=משנה\s))?משנה\s+\[([א-ת]{1,3})\]\s*/);
    if (m) {
      if (m[1]) out.push(`<h2>מסכת ${esc(m[1])}</h2>`);
      if (m[2]) out.push(`<h3>פרק ${esc(m[2])}</h3>`);
      out.push(`<h4>משנה ${m[3]}</h4>`);
      const rest = L.replace(/^[\s\S]*?משנה\s+\[[א-ת]{1,3}\]\s*/, '');
      if (stripTags(rest).trim()) push(rest);
      continue;
    }
    if ((m = t.match(/^\[?\s*(?:מסכת|מסכתא)\s+([^\[\]]{1,30}?)\s*\]?$/))) { out.push(`<h2>מסכת ${esc(m[1])}</h2>`); continue; }
    if ((m = t.match(/^\[?\s*פרק\s+([^\[\]]{1,90}?)\s*\]?$/))) {
      const parts = m[1].split(/\s*[–—:-]\s*/); const num = parts[0].trim();
      if (parseHeading('פרק ' + num).kind === 'num') { out.push(`<h3>פרק ${esc(num)}</h3>`); if (parts.length > 1) push(`<span class="mtext">${esc(parts.slice(1).join(' – '))}</span>`); continue; }
    }
    if (mishnaBr && (m = t.match(/^\[([א-ת]{1,3})\]\s+/)) && gem(m[1]) > 0) { out.push(`<h4>משנה ${m[1]}</h4>`); push(`<span class="mtext">${L.replace(/^\s*\[[א-ת]{1,3}\]\s+/, '')}</span>`); continue; }
    push(L);
  }
  if (pending) out.push(pending);
  return out.join('\n');
}
const PG = (n) => `<span class="pg">[עמ׳ ${n}]</span>`;
function plainTxtToText(text, meta){
  let lines = text.replace(/^﻿/, '').split(/\r?\n/);
  let title = meta.name;
  // header of the Friedberg Judeo-Arabic corpus files
  const sep = lines.findIndex((l, i) => i < 15 && /^[─━—_=-]{10,}$/.test(l.trim()));
  if (sep > 0) { title = lines[0].trim() || title; const by = (lines[1] || '').trim(); if (by && by.length < 40) title = title + ' – ' + by; lines = lines.slice(sep + 1); }
  lines = lines.map(l => { const m = l.trim().match(/^\[עמ['׳]?\s*([^\]]{1,8})\]$/); return m ? PG(m[1]) : esc(l); });
  return structurize(joinPrinted(lines), title);
}
function friedbergJsonToText(obj, meta){
  try { if (meta && meta.path) { const g = k => obj[k] ? String(obj[k]).trim() : ''; const bm = { author: g('AuthorName') || g('FullName'), title: g('TitleName') || g('OriginalName'), edition: g('Editor') ? 'מהדורת ' + g('Editor') : g('Edition'), place: g('PublisherCity'), publisher: g('Publisher'), year: g('PublisherYear') }; for (const k in bm) if (!bm[k]) delete bm[k]; if (Object.keys(bm).length) BIBMETA[meta.path] = bm; } } catch(e) {}
  const title = (obj.TitleName || meta.name) + (obj.AuthorName ? ' – ' + obj.AuthorName : '');
  const lines = [];
  for (const pg of obj.Content || []) {
    lines.push(PG(heb(pg.PageNumber) || pg.PageNumber));
    for (const r of pg.rows || []) {
      let t = esc(String(r.Text || ''));
      t = t.replace(/\+([^~+]*)~/g, '$1').replace(/\{([^{}]*)\}/g, '<span class="hw">$1</span>');
      lines.push(t);
    }
  }
  return structurize(joinPrinted(lines), title);
}
async function anyToText(file, meta){
  const ext = meta.ext;
  if (ext === 'txt') {
    const t = await file.text();
    if (/<h[1-6][\s>]/i.test(t.slice(0, 20000))) return t;
    return plainTxtToText(t, meta);
  }
  if (ext === 'json') {
    const o = JSON.parse(await file.text());
    if (o && Array.isArray(o.Content)) return friedbergJsonToText(o, meta);
    if (o && (o.text || o.chapter)) return sefariaJsonToText(o, meta);
    throw new Error('מבנה JSON לא מוכר');
  }
  const buf = await file.arrayBuffer();
  if (ext === 'doc') return structurize(docBinaryToText(buf).map(esc), meta.name);
  if (ext === 'odt') return structurize(await odtToLines(buf), meta.name);
  if (ext === 'docx') { const t = await docxToText(file, meta); return /<h[2-6]>/.test(t) ? t : structurize(t.split('\n').slice(1), meta.name); }
  if (ext === 'pdf') return await pdfToText(file, meta);
  throw new Error('סוג קובץ לא נתמך');
}
function sefariaJsonToText(o, meta){
  const out = [`<h1>${esc(o.heTitle || o.title || meta.name)}</h1>`];
  const t = o.text || o.chapter;
  const walk = (x, path) => {
    if (typeof x === 'string') { if (x.trim()) out.push(x); return; }
    if (Array.isArray(x)) x.forEach((y, i) => { if (Array.isArray(y) && path.length < 4) out.push(`<h${Math.min(6, path.length + 2)}>${heb(i + 1)}</h${Math.min(6, path.length + 2)}>`); walk(y, path.concat(i)); });
    else if (x && typeof x === 'object') for (const k in x) { out.push(`<h2>${esc(k)}</h2>`); walk(x[k], path.concat(k)); }
  };
  if (Array.isArray(t) && t.length && Array.isArray(t[0])) t.forEach((ch, i) => { out.push(`<h2>${heb(i + 1)}</h2>`); walk(ch, [i]); });
  else walk(t, []);
  return out.join('\n');
}

/* =====================================================================
   Excel (xlsx) – קריאה, וסינופסיס של כתבי יד (פרויקט פרידברג)
   ===================================================================== */
async function readXlsx(buf){
  const parse = s => new DOMParser().parseFromString(s, 'application/xml');
  const wb = parse(await unzipEntry(buf, 'xl/workbook.xml'));
  const rels = parse(await unzipEntry(buf, 'xl/_rels/workbook.xml.rels') || '<r/>');
  const relMap = new Map([...rels.getElementsByTagName('Relationship')].map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const ssx = await unzipEntry(buf, 'xl/sharedStrings.xml');
  const shared = ssx ? [...parse(ssx).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const colIdx = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const sheets = [];
  for (const sh of wb.getElementsByTagName('sheet')) {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let target = relMap.get(rid) || ''; target = target.replace(/^\//, ''); if (!target.startsWith('xl/')) target = 'xl/' + target;
    const sx = await unzipEntry(buf, target); if (!sx) continue;
    const doc = parse(sx); const rows = [];
    for (const r of doc.getElementsByTagName('row')) {
      const ri = +r.getAttribute('r') - 1; const row = rows[ri] = [];
      for (const c of r.getElementsByTagName('c')) {
        const t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0];
        let val = '';
        if (t === 's') val = shared[+v?.textContent] ?? '';
        else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
        else val = v ? v.textContent : '';
        row[colIdx(c.getAttribute('r'))] = val;
      }
    }
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    sheets.push({ name: sh.getAttribute('name'), rows });
  }
  return sheets;
}
const SYN = new Map(); // key -> [file meta]
const MASECHTOT = ['ברכות','פאה','דמאי','כלאים','שביעית','תרומות','מעשרות','מעשר שני','חלה','ערלה','בכורים','שבת','ערובין','פסחים','שקלים','יומא','סוכה','ביצה','ראש השנה','תענית','מגילה','מועד קטן','חגיגה','יבמות','כתובות','נדרים','נזיר','סוטה','גיטין','קידושין','בבא קמא','בבא מציעא','בבא בתרא','סנהדרין','מכות','שבועות','עדיות','עבודה זרה','אבות','הוריות','זבחים','מנחות','חולין','בכורות','ערכין','תמורה','כריתות','מעילה','תמיד','מדות','קנים','כלים','אהלות','נגעים','פרה','טהרות','מקואות','נדה','מכשירין','זבים','טבול יום','ידים','עוקצין'];
const MAS_N = MASECHTOT.map(norm);
function synKeyOfFile(f){
  if (f.ext !== 'xlsx' || !/סינופסיס/.test(f.name)) return null;
  let m = f.name.match(/סינופסיס בטורים_רמב_ם,\s*ספר ([^,]+),\s*(.+?),\s*(.+)$/);
  if (m) {
    const h = norm(m[2].replace(/^הלכות\s+/, '')); const part = m[3].trim();
    let n = /^פתיחה/.test(part) ? 0 : /^חתימ/.test(part) ? 999 : ordinalWords(part.replace(/^פרק\s+/, ''));
    if (!n && n !== 0) return null;
    return 'רמבם|' + h + '|' + n;
  }
  m = f.name.match(/^סינופסיס\s+(.+?),\s*([א-ת"'׳״]+)$/);
  if (m) { const d = gem(m[2]); if (d > 0) return 'בבלי|' + norm(m[1]) + '|' + d; }
  return null;
}
function buildSynIndex(){
  SYN.clear();
  for (const f of LIB.files) { if (f.ext !== 'xlsx') continue; const k = synKeyOfFile(f); if (!k) continue; f.synKey = k; if (!SYN.has(k)) SYN.set(k, []); SYN.get(k).push(f); }
}
function synInfoFor(f, b, u){
  if (!SYN.size || !f || !b || !u || u.val == null) return null;
  if (f.coll === 'בבלי' && b.kind0 === 'daf') {
    const tr = norm(f.name.replace(/^בבלי\s+/, '')); const v = +String(u.val).split('.').pop();
    const files = SYN.get('בבלי|' + tr + '|' + Math.floor(v / 2)); if (!files) return null;
    return { kind: 'bavli', files, amud: v % 2 ? 'ב' : 'א' };
  }
  const hm = f.title.match(/הלכות\s+([^,]+?)\s*(?:,|$)/) || f.name.match(/הלכות\s+([^,]+?)\s*(?:,|$)/);
  if (hm && /משנה תורה|רמב"?ם|רמב״ם|רמבם/.test(f.path + f.title)) {
    const h = norm(hm[1]); const n = +String(u.val).split('.').pop();
    let files = SYN.get('רמבם|' + h + '|' + n);
    if (!files) { const ht = new Set(h.split(' ')); for (const [k, v] of SYN) { const [kind, kh, kn] = k.split('|'); if (kind !== 'רמבם' || +kn !== n) continue; const kt = kh.split(' '); if (kt.filter(t => ht.has(t)).length >= Math.max(1, Math.min(kt.length, ht.size) - 1)) { files = v; break; } } }
    if (!files) return null;
    return { kind: 'rambam', files };
  }
  return null;
}
const SYNCACHE = new Map();
async function loadSynopsis(fmeta){
  if (SYNCACHE.has(fmeta.path)) return SYNCACHE.get(fmeta.path);
  const sheets = await readXlsx(await (await fmeta.getFile()).arrayBuffer());
  let res;
  const words = sheets.find(s => /מילים/.test(s.name));
  const any = words || sheets[0];
  const hdr = any.rows.findIndex((r, i) => i < 6 && r.filter(Boolean).length > 2 && !r[0]);
  const wit = (any.rows[hdr] || []).slice(1).map(x => (x || '').trim());
  if (words) {
    const segs = []; let cur = null;
    for (const r of words.rows.slice(hdr + 1)) {
      const lab = (r[0] || '').trim(); if (!lab && !r.slice(1).some(Boolean)) continue;
      if (!cur || cur.label !== lab) { cur = { label: lab, cols: [] }; segs.push(cur); }
      cur.cols.push(wit.map((_, j) => (r[j + 1] || '').replace(/‏/g, '').trim()));
    }
    res = { wit, segs, word: true };
  } else {
    const segs = [];
    for (const r of any.rows.slice(hdr + 1)) { const lab = (r[0] || '').trim(); const texts = wit.map((_, j) => (r[j + 1] || '').replace(/‏/g, '').trim()); if (!texts.some(Boolean)) continue; segs.push({ label: lab, texts }); }
    res = { wit, segs, word: false };
  }
  res.title = (any.rows[0] || [])[0] || fmeta.name;
  SYNCACHE.set(fmeta.path, res);
  return res;
}
const synN = w => stripAllMarks(String(w || '')).replace(/[^א-ת]/g, '').replace(/[ךםןףץ]/g, c => FINAL[c]);
const synLoose = w => { const s = synN(w); return s.length > 2 ? s[0] + s.slice(1).replace(/[וי]/g, '') : s; };
function synClass(w, base){
  if (!w) return '';
  if (w === base) return '';
  if (synN(w) === synN(base)) return 'sv0';
  if (!base) return 'sv2';
  if (synLoose(w) === synLoose(base) || synN(w).startsWith(synN(base).slice(0, 3)) && Math.abs(synN(w).length - synN(base).length) <= 2) return 'sv1';
  return 'sv2';
}
/* align the words of every witness to the first witness (for row-synopsis files) */
function alignRows(texts){
  const baseIdx = texts.findIndex(Boolean); if (baseIdx < 0) return null;
  const base = texts[baseIdx].split(/\s+/).filter(Boolean); const nb = base.map(synLoose);
  const cols = base.map(() => texts.map(() => ''));
  const extra = base.map(() => texts.map(() => []));
  texts.forEach((t, j) => {
    const W = (t || '').split(/\s+/).filter(Boolean); if (!W.length) return;
    const nw = W.map(synLoose); const n = nb.length, m = nw.length;
    if (n * m > 600000) { W.forEach((w, i) => { if (i < n) cols[i][j] = w; }); return; }
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let k = m - 1; k >= 0; k--) dp[i][k] = nb[i] === nw[k] ? dp[i + 1][k + 1] + 1 : Math.max(dp[i + 1][k], dp[i][k + 1]);
    let i = 0, k = 0;
    while (i < n && k < m) {
      if (nb[i] === nw[k]) { cols[i][j] = W[k]; i++; k++; }
      else if (dp[i + 1][k] > dp[i][k + 1]) i++;
      else if (dp[i][k + 1] > dp[i + 1][k]) { extra[Math.max(0, i - 1)][j].push(W[k]); k++; }
      else { cols[i][j] = W[k]; i++; k++; }
    }
    while (k < m) { extra[n - 1][j].push(W[k++]); }
  });
  return { cols, extra, baseIdx };
}
function synTableHtml(wit, cols, extra, label){
  const hide = new Set(S.synHide || []);
  const vis = wit.map((w, j) => j).filter(j => !hide.has(wit[j]) && (!S.synSkipEmpty || cols.some(c => c[j])));
  const base = j0 => cols.map(c => c[vis.find(j => c[j]) ?? 0] || '');
  const ref = cols.map(c => { for (const j of vis) if (c[j]) return c[j]; return ''; });
  const rows = vis.map(j => `<tr><th title="${esc(wit[j])}">${esc(wit[j])}</th>${cols.map((c, i) => { const w = c[j] || ''; const cl = synClass(w, ref[i]); const ex = extra && extra[i][j].length ? ` <span class="sv2 ins">${esc(extra[i][j].join(' '))}</span>` : ''; return `<td>${w ? `<span class="${cl}">${esc(w)}</span>` : (ref[i] ? '<span class="sv-miss">·</span>' : '')}${ex}</td>`; }).join('')}</tr>`).join('');
  return `<div class="syn"><div class="synlab">${esc(label || '')}</div><div class="synscroll"><table class="syntab"><tbody>${rows}</tbody></table></div></div>`;
}
async function synopsisHtmlFor(info, b, e){
  const out = [];
  for (const fm of info.files) {
    let d; try { d = await loadSynopsis(fm); } catch(err) { out.push(`<div class="empty">שגיאה בקריאת ${esc(fm.name)}</div>`); continue; }
    let segs = d.segs;
    if (info.kind === 'bavli') {
      segs = segs.filter(s => s.label.replace(/^\s*ע["״]?/, '').startsWith(info.amud));
      if (e) { // keep the segments whose words appear in the current passage
        const pw = new Set(plainOfHtml(e.html).split(/\s+/).map(synN).filter(Boolean));
        const scored = segs.map(s => { const ws = s.cols.map(c => c[0] || c.find(Boolean) || '').map(synN).filter(Boolean); return { s, sc: ws.length ? ws.filter(w => pw.has(w)).length / ws.length : 0 }; });
        const best = scored.filter(x => x.sc >= 0.6).map(x => x.s);
        if (best.length) segs = best;
      }
      for (const s of segs) out.push(synTableHtml(d.wit, s.cols, null, s.label));
    } else {
      if (e) { const lab = heb(e.ord).replace(/[׳״]/g, ''); const m = segs.filter(s => s.label.replace(/[׳״'"]/g, '') === lab); if (m.length) segs = m; }
      for (const s of segs) { const al = alignRows(s.texts); if (al) out.push(synTableHtml(d.wit, al.cols, al.extra, s.label ? 'הלכה ' + s.label : '')); }
    }
  }
  return out.join('') || '<div class="empty">לא נמצא קטע תואם בסינופסיס</div>';
}
async function renderSyn(f, b, token){
  const u = b.units[ST.unit]; const info = synInfoFor(f, b, u);
  const c = $('#content');
  if (!info) { c.innerHTML = '<div class="notice">לא נמצא סינופסיס לפרק/לדף זה. הוסיפו את תיקיית הסינופסיס (פרויקט פרידברג) לספרייה דרך ⚙ ספרייה.</div>'; return; }
  c.innerHTML = `<div class="unit-h">כתבי יד ודפוסים – ${esc(f.title)} ${esc(u.title || '')}</div>${synLegend()}<div id="synb" class="loading">טוען…</div>`;
  const html = await synopsisHtmlFor(info, b, null);
  if (token !== ST.loadingToken) return;
  $('#synb').className = ''; $('#synb').innerHTML = html;
}
function synLegend(){ return `<div class="notice" style="text-align:center"><span class="sv0">כחול בהיר</span> = כתיב אחר · <span class="sv1">כחול</span> = הבדל קל · <span class="sv2">אדום</span> = מילה אחרת/תוספת · <span class="sv-miss">·</span> = חסר <button class="pbtn" onclick="openSynWitnesses()">בחירת עדי נוסח</button></div>`; }
function openSynWitnesses(){
  const names = new Set(); for (const v of SYNCACHE.values()) v.wit.forEach(w => w && names.add(w));
  const hide = new Set(S.synHide || []);
  const body = openPanel('עדי נוסח בסינופסיס', `<label class="chk"><input type="checkbox" id="synSkip" ${S.synSkipEmpty ? 'checked' : ''}> הסתר עדים שאין בהם טקסט בקטע</label><div class="row"><button class="pbtn" id="synAllOn">הצג הכל</button></div>${[...names].map(n => `<label class="chk"><input type="checkbox" data-w="${esc(n)}" ${hide.has(n) ? '' : 'checked'}> ${esc(n)}</label>`).join('')}<div class="row"><button class="pbtn pri" id="synOk">החל</button></div>`);
  $('#synAllOn').onclick = () => $$('[data-w]', body).forEach(c => c.checked = true);
  $('#synOk').onclick = () => { S.synHide = $$('[data-w]', body).filter(c => !c.checked).map(c => c.dataset.w); S.synSkipEmpty = $('#synSkip').checked; save(); closePanel(); rerender(); };
}

/* =====================================================================
   מקור ותרגום זה מול זה (ערבית־עברית וכד׳)
   ===================================================================== */
function pairOf(f){ const p = (S.pairs || {})[f.path]; return p && LIB.byPath.get(p) ? LIB.byPath.get(p) : autoPair(f); }
const SEDER_EN = { 'זרעים': 'Zeraim', 'מועד': 'Moed', 'נשים': 'Nashim', 'נזיקין': 'Nezikin', 'קדשים': 'Kodashim', 'טהרות': 'Taharot' };
function autoPair(f){
  const seder = Object.keys(SEDER_EN).find(s => norm(f.name).split(' ').includes(norm(s)));
  if (!seder) return null;
  const sibs = LIB.files.filter(x => x.supported && x !== f && x.dirs.slice(0, -1).join('/').startsWith(f.dirs.slice(0, Math.max(1, f.dirs.length - 1)).join('/')) || x.dirs.join('/').startsWith(f.dirs.join('/')));
  return sibs.find(x => x.ext === 'json' && new RegExp('Peirush HaMishnah ' + SEDER_EN[seder], 'i').test(x.name)) || null;
}
function openPairPicker(f){
  const tk = new Set(tokensOf(f.name + ' ' + f.title));
  const cands = LIB.files.filter(x => x.supported && x.id !== f.id).map(x => ({ x, sc: tokensOf(x.name + ' ' + x.title).filter(t => tk.has(t)).length + (x.dirs[0] !== f.dirs[0] ? 0.5 : 0) })).sort((a, b) => b.sc - a.sc).slice(0, 40);
  const body = openPanel('בחירת המקור / התרגום של ' + f.title, `<div class="notice">בחרו את הספר המקביל (למשל המקור הערבי של התרגום העברי). השניים יוצגו טור מול טור, מכוונים לפי מסכת, פרק ומשנה (או פרק ופסוק). הבחירה נשמרת.</div>
    <div class="row"><input id="pq" placeholder="חיפוש ספר…" style="flex:1;padding:5px"></div><div id="pl">${cands.map(c => `<div class="res" data-p="${esc(c.x.path)}"><span class="rt">${esc(c.x.title)}</span><br><small>${esc(c.x.path)}</small></div>`).join('')}</div>
    ${(S.pairs || {})[f.path] ? '<div class="row"><button class="pbtn" id="pUn">ביטול הזיווג</button></div>' : ''}`);
  const bind = () => $$('#pl .res').forEach(d => d.onclick = () => { S.pairs = S.pairs || {}; S.pairs[f.path] = d.dataset.p; S.pairs[d.dataset.p] = f.path; save(); closePanel(); ST.mode = 'par'; go(place({ m: 'par' })); });
  bind();
  $('#pq').oninput = ev => { const q = norm(ev.target.value); if (!q) return; const r = LIB.files.filter(x => x.supported && norm(x.title + ' ' + x.path).includes(q)).slice(0, 60); $('#pl').innerHTML = r.map(x => `<div class="res" data-p="${esc(x.path)}"><span class="rt">${esc(x.title)}</span><br><small>${esc(x.path)}</small></div>`).join(''); bind(); };
  if ($('#pUn')) $('#pUn').onclick = () => { const o = S.pairs[f.path]; delete S.pairs[f.path]; if (o) delete S.pairs[o]; save(); closePanel(); };
}
async function renderPar(f, b, token){
  const c = $('#content'); const pf = pairOf(f);
  if (!pf) { c.innerHTML = '<div class="notice">עדיין לא נבחר ספר מקביל. <button class="pbtn pri" id="pp">בחירת המקור / התרגום</button></div>'; $('#pp').onclick = () => openPairPicker(f); return; }
  const u = b.units[ST.unit];
  c.innerHTML = `<div class="unit-h">${esc(f.title)} ⇆ ${esc(pf.title)} · ${esc(u.title || '')}</div><div class="row" style="justify-content:center"><button class="pbtn" id="pSw">החלפת צדדים</button><label class="chk"><input type="checkbox" id="pAl" ${S.parAlign !== false ? 'checked' : ''}> יישור פסקה מול פסקה</label><label class="chk"><input type="checkbox" id="pJa" ${S.jaArabic ? 'checked' : ''}> ערבית־יהודית באותיות ערביות</label><button class="pbtn" id="pCh">ספר מקביל אחר</button><button class="pbtn" id="pOpen">פתח את ${esc(pf.title)}</button></div><div id="parb" class="loading">טוען…</div>`;
  $('#pCh').onclick = () => openPairPicker(f); $('#pOpen').onclick = () => go({ p: pf.path, u: null });
  $('#pSw').onclick = () => { S.parSwap = !S.parSwap; save(); rerender(); };
  $('#pAl').onchange = e => { S.parAlign = e.target.checked; save(); rerender(); };
  $('#pJa').onchange = e => { S.jaArabic = e.target.checked; save(); rerender(); };
  let pb; try { pb = await loadBook(pf.id); } catch(e) { $('#parb').textContent = 'שגיאה בטעינת ' + pf.title; return; }
  if (token !== ST.loadingToken) return;
  const secKey = e => e.addr && e.addr.length ? e.addr.join('.') : null;
  const groups = (bk, start, end) => { const m = new Map(); const order = []; for (let i = start; i < end; i++) { const e = bk.E[i]; if (e.h) continue; const k = secKey(e); if (k == null) continue; if (!m.has(k)) { m.set(k, []); order.push(k); } m.get(k).push(i); } return { m, order }; };
  const A = groups(b, u.start, u.end);
  const ui = pb.unitOfVal.get(String(u.val));
  const B = ui != null ? groups(pb, pb.units[ui].start, pb.units[ui].end) : { m: new Map(), order: [] };
  const keys = A.order.slice(); for (const k of B.order) if (!A.m.has(k)) keys.push(k);
  const lab = k => { const parts = k.split('.'); const last = parts[parts.length - 1]; return /^\d+$/.test(last) ? heb(+last) : last; };
  const paras = (bk, idx) => (idx || []).map(i => ({ html: bk.E[i].html, text: plainOfHtml(bk.E[i].html), mtext: /class="mtext"/.test(bk.E[i].html), i }));
  const cellOf = (bk, arr, cls) => arr.length ? `<div class="${cls}">${arr.map(x => `<p data-i="${x.i}">${render(x.html)}</p>`).join('')}</div>` : '<div class="pgap"></div>';
  const sw = !!S.parSwap; const jaA = isJA(f), jaB = isJA(pf);
  const rows = [];
  for (const k of keys) {
    const PA = paras(b, A.m.get(k)), PB = paras(pb, B.m.get(k));
    const aligned = S.parAlign === false ? [[PA, PB]] : alignParagraphs(PA, PB);
    aligned.forEach((pair, ri) => {
      const a = cellOf(b, pair[0], jaA ? 'ja' : ''), bb = cellOf(pf === pf ? pb : pb, pair[1], jaB ? 'ja' : '');
      rows.push(`<tr data-k="${esc(k)}" class="${ri ? 'sub' : 'first'}"><td class="cn">${ri ? '' : lab(k)}</td><td>${sw ? bb : a}</td><td>${sw ? a : bb}</td></tr>`);
    });
  }
  $('#parb').className = '';
  $('#parb').innerHTML = (ui == null ? `<div class="notice">לא נמצא בספר המקביל מקום תואם ל"${esc(u.title)}". ודאו ששני הספרים מחולקים באותה צורה (מסכת/פרק/משנה).</div>` : '') + `<table class="cmp par"><thead><tr><th></th><th>${esc(sw ? pf.title : f.title)}</th><th>${esc(sw ? f.title : pf.title)}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  if (S.jaArabic) $$('#parb .ja').forEach(jaTransform);
  $$('#parb tr').forEach(tr => { tr.onmouseenter = () => $$(`#parb tr[data-k="${CSS.escape(tr.dataset.k)}"]`).forEach(x => x.classList.add('hov')); tr.onmouseleave = () => $$('#parb tr.hov').forEach(x => x.classList.remove('hov')); });
}

/* =====================================================================
   ספרים שהוספתי – שמירה בתוך התוכנה (בלי צורך לגעת בתיקיות)
   ===================================================================== */
const ADDED_ROOT = 'ספרים שהוספתי';
async function addedFiles(){ try { const db = await IDB.open(); return await new Promise(res => { const out = []; const rq = db.transaction('files').objectStore('files').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(out); out.push({ key: c.key, ...c.value }); c.continue(); }; rq.onerror = () => res(out); }); } catch(e) { return []; } }
function openAddBooks(preFiles){
  const folders = [...new Set(LIB.files.filter(f => f.dirs[0] === ADDED_ROOT).map(f => f.dirs.slice(1).join('/')).filter(Boolean))];
  const titles = LIB.files.filter(f => f.supported && f.role == null).slice(0, 5000);
  const body = openPanel('➕ הוספת ספרים', `
   <div id="drop" class="drop">גררו לכאן קבצים<br><small>Word (doc/docx), PDF, ODT, טקסט, JSON, Excel של סינופסיס</small><br><button class="pbtn pri" id="abPick">בחירת קבצים מהמחשב</button><input type="file" id="abIn" multiple accept=".txt,.doc,.docx,.pdf,.odt,.json,.xlsx" style="display:none"></div>
   <div id="abList"></div>
   <div class="row"><label>תיקייה בספרייה</label><input id="abFolder" list="abFl" placeholder="למשל: פירושים על המשנה" style="flex:1"><datalist id="abFl">${folders.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
   <div class="row"><label>זהו פירוש על</label><input id="abOn" list="abTl" placeholder="(לא חובה) שם הספר שעליו נכתב" style="flex:1"><datalist id="abTl">${titles.map(x => `<option value="${esc(x.title)}">`).join('')}</datalist></div>
   <div class="row"><label>זהו תרגום/מקור של</label><input id="abPair" list="abTl" placeholder="(לא חובה) יוצג טור מול טור" style="flex:1"></div>
   <div class="row"><button class="pbtn pri" id="abSave" disabled>הוספה לספרייה</button></div>
   <div class="notice">הקבצים נשמרים בתוך התוכנה (בתיקייה "${ADDED_ROOT}" ברשימת הספרים), ולא משנים דבר בתיקיות שלכם. אפשר גם פשוט להעתיק קבצים לתיקיית הספרייה וללחוץ "סריקה מחדש".</div>
   <h4>ספרים שהוספתם</h4><div id="abMine" class="loading">…</div>`);
  let files = preFiles ? [...preFiles] : [];
  const draw = () => { $('#abList').innerHTML = files.map((f, i) => `<div class="res">📄 ${esc(f.name)} <small>(${Math.round(f.size / 1024)} KB)</small> <a href="#" data-x="${i}">הסר</a></div>`).join(''); $('#abSave').disabled = !files.length; $$('[data-x]', body).forEach(a => a.onclick = ev => { ev.preventDefault(); files.splice(+a.dataset.x, 1); draw(); }); };
  draw();
  $('#abPick').onclick = () => $('#abIn').click();
  $('#abIn').onchange = ev => { files.push(...ev.target.files); draw(); };
  const dz = $('#drop');
  dz.ondragover = ev => { ev.preventDefault(); dz.classList.add('over'); };
  dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = ev => { ev.preventDefault(); dz.classList.remove('over'); files.push(...ev.dataTransfer.files); draw(); };
  $('#abSave').onclick = async () => {
    const folder = $('#abFolder').value.trim().replace(/[\\/]+/g, '/').replace(/^\/|\/$/g, '');
    const paths = [];
    for (const f of files) { const key = ADDED_ROOT + '/' + (folder ? folder + '/' : '') + f.name; await IDB.put('files', key, { name: f.name, blob: f, t: Date.now() }); paths.push(key); }
    if (!LIB.roots.some(r => r.idb)) LIB.roots.push({ name: ADDED_ROOT, idb: true });
    await scanLibrary(); afterScanQuiet();
    const on = $('#abOn').value.trim(), pr = $('#abPair').value.trim();
    const findT = t => LIB.files.find(x => x.title === t) || LIB.files.find(x => norm(x.title) === norm(t));
    if (on) { const t = findT(on); if (t) for (const p of paths) S.overrides[p] = { path: t.path, label: LIB.byPath.get(p)?.name || '', role: 'comm' }; }
    if (pr) { const t = findT(pr); if (t && paths[0]) { S.pairs = S.pairs || {}; S.pairs[paths[0]] = t.path; S.pairs[t.path] = paths[0]; } }
    save(); if (on) { buildLinks(); buildTree(); }
    toast(`נוספו ${files.length} ספרים`);
    closePanel();
    if (paths[0]) go({ p: paths[0] });
  };
  addedFiles().then(list => { const el = $('#abMine'); if (!el) return; el.className = ''; el.innerHTML = list.length ? list.map(x => `<div class="res" data-open="${esc(x.key)}">${esc(x.key.slice(ADDED_ROOT.length + 1))} <a href="#" data-del="${esc(x.key)}" style="float:left">מחק</a></div>`).join('') : '<div class="empty">עדיין לא הוספתם ספרים</div>';
    $$('[data-del]', el).forEach(a => a.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); if (!confirm('למחוק את "' + a.dataset.del + '" מהתוכנה? (הקובץ המקורי במחשב לא יימחק)')) return; await IDB.del('files', a.dataset.del); await scanLibrary(); afterScanQuiet(); openAddBooks(); });
    $$('[data-open]', el).forEach(d => d.onclick = () => go({ p: d.dataset.open })); });
}
function afterScanQuiet(){ buildRefRe(); REFC.clear(); buildSynIndex(); loadIndex(); }
document.addEventListener('dragover', ev => { if (ev.dataTransfer && [...ev.dataTransfer.types].includes('Files')) ev.preventDefault(); });
document.addEventListener('drop', ev => { if (ev.target.closest && ev.target.closest('#drop')) return; if (ev.dataTransfer && ev.dataTransfer.files.length) { ev.preventDefault(); openAddBooks(ev.dataTransfer.files); } });

/* =====================================================================
   ניווט: לשוניות, פירורי לחם, ספר קודם/הבא, ניווט בטבלה, קיצורים
   ===================================================================== */
function tabTitle(params){ if (params.search) return '🔍 חיפוש'; if (params.guide) return '📖 מדריך'; const f = LIB.byPath.get(params.p); if (!f) return 'בית'; const b = CACHE.get(f.id); const u = b && b.units[+params.u || 0]; return f.title + (u && u.title ? ' ' + u.title : ''); }
function syncTab(){
  S.tabs = S.tabs && S.tabs.length ? S.tabs : [{ params: {} }];
  if (S.tabIdx == null || S.tabIdx >= S.tabs.length) S.tabIdx = 0;
  const p = parseHash(); S.tabs[S.tabIdx] = { params: p, title: (p.p || p.search || p.guide) ? tabTitle(p) : 'בית' };
  save(); drawTabs();
}
function drawTabs(){
  const el = $('#tabs'); if (!el) return;
  el.innerHTML = (S.tabs || []).map((t, i) => `<span class="tab ${i === S.tabIdx ? 'cur' : ''}" data-t="${i}" title="${esc(t.title || '')}">${esc((t.title || 'בית').slice(0, 34))}<b data-close="${i}" title="סגור">✕</b></span>`).join('') + `<span class="tab add" id="tabAdd" title="לשונית חדשה (Ctrl+T)">＋</span>`;
  $$('.tab[data-t]', el).forEach(t => t.onclick = ev => { if (ev.target.dataset.close) return; S.tabIdx = +t.dataset.t; save(); const pr = S.tabs[S.tabIdx].params || {}; ST.hl = null; go(pr); });
  $$('[data-close]', el).forEach(x => x.onclick = ev => { ev.stopPropagation(); const i = +x.dataset.close; S.tabs.splice(i, 1); if (!S.tabs.length) S.tabs = [{ params: {} }]; if (S.tabIdx >= i) S.tabIdx = Math.max(0, S.tabIdx - 1); save(); go(S.tabs[S.tabIdx].params || {}); });
  $('#tabAdd').onclick = () => openInNewTab({});
}
function openInNewTab(params){ S.tabs = S.tabs || []; S.tabs.push({ params, title: '' }); S.tabIdx = S.tabs.length - 1; save(); ST.hl = null; go(params); }
function siblingsOf(f){
  if (TANAKH_N.has(norm(f.name)) && f.role == null) return TANAKH.map(n => LIB.keyMap.get(norm(n))).filter(id => id != null).map(id => LIB.files[id]);
  const i = MAS_N.indexOf(norm(f.name));
  if (i >= 0 && f.coll) return LIB.files.filter(x => x.supported && x.coll === f.coll && x.role == null && x.dirs.slice(0, 2).join('/') === f.dirs.slice(0, 2).join('/') && MAS_N.includes(norm(x.name))).sort((a, b) => MAS_N.indexOf(norm(a.name)) - MAS_N.indexOf(norm(b.name)));
  return LIB.files.filter(x => x.supported && x.dirs.join('/') === f.dirs.join('/')).sort((a, b) => a.name.localeCompare(b.name, 'he', { numeric: true }));
}
function stepBook(d){ const f = LIB.files[ST.bookId]; if (!f) return; const sib = siblingsOf(f); const i = sib.findIndex(x => x.id === f.id); const n = sib[i + d]; if (n) { ST.hl = null; go({ p: n.path, m: ST.mode !== 'mgv' ? ST.mode : null }); } else toast(d > 0 ? 'זה הספר האחרון בסדרה' : 'זה הספר הראשון בסדרה'); }
function breadcrumbsHtml(f, b){
  const parts = f.dirs.map((d, i) => `<a data-dir="${esc(f.dirs.slice(0, i + 1).join('/'))}">${esc(d)}</a>`);
  const u = b.units[ST.unit];
  return `<div class="crumbs">${parts.join(' › ')} › <a data-book="1">${esc(f.title)}</a>${u && u.title ? ` › <b>${esc(u.title)}</b>` : ''}</div>`;
}
function wireCrumbs(f){
  $$('.crumbs [data-dir]').forEach(a => a.onclick = () => { S.libOpen = true; save(); applySettings(); const p = a.dataset.dir; const segs = p.split('/'); for (let i = 1; i <= segs.length; i++) openDirs.add(segs.slice(0, i).join('/')); localStorage.setItem('ok-open', JSON.stringify([...openDirs])); $('#libfilter').value = ''; drawTree(); const el = $(`.tn[data-dir="${CSS.escape(p)}"]`); if (el) el.scrollIntoView({ block: 'center' }); });
  $$('.crumbs [data-book]').forEach(a => a.onclick = () => go({ p: f.path }));
}
async function openNavigator(){
  const groups = [];
  const tan = TANAKH.map(n => LIB.keyMap.get(norm(n))).filter(id => id != null).map(id => LIB.files[id]);
  if (tan.length) { groups.push(['תורה', tan.slice(0, 5)], ['נביאים', tan.filter(f => TANAKH.slice(5, 26).map(norm).includes(norm(f.name)))], ['כתובים', tan.filter(f => TANAKH.slice(26).map(norm).includes(norm(f.name)))]); }
  for (const c of ['משנה', 'תוספתא', 'בבלי', 'ירושלמי']) { const fs = LIB.files.filter(x => x.supported && x.coll === c && x.role == null && MAS_N.includes(norm(x.name))).sort((a, b) => MAS_N.indexOf(norm(a.name)) - MAS_N.indexOf(norm(b.name))); const seen = new Set(); const uniq = fs.filter(x => !seen.has(norm(x.name)) && seen.add(norm(x.name))); if (uniq.length) groups.push([c, uniq]); }
  const body = openPanel('🧭 ניווט מהיר', `<div id="navs">${groups.map(([g, fs]) => `<h4>${esc(g)}</h4><div class="grid">${fs.map(f => `<a data-id="${f.id}">${esc(f.name)}</a>`).join('')}</div>`).join('') || '<div class="empty">לא נמצאו ספרי תנ״ך / משנה / תלמוד</div>'}</div><div id="nav2"></div>`);
  $$('#navs a', body).forEach(a => a.onclick = async () => {
    const f = LIB.files[+a.dataset.id]; const b = await loadBook(f.id);
    $('#navs').style.display = 'none';
    $('#nav2').innerHTML = `<div class="row"><button class="pbtn" id="navBack">‹ חזרה</button><b>${esc(f.title)}</b></div><div class="grid">${b.units.map((u, i) => `<a data-u="${i}">${esc((u.title || heb(i + 1)).replace(/^פרק\s+/, ''))}</a>`).join('')}</div><div id="nav3"></div>`;
    $('#navBack').onclick = () => { $('#nav2').innerHTML = ''; $('#navs').style.display = ''; };
    $$('#nav2 [data-u]').forEach(x => x.onclick = () => {
      const ui = +x.dataset.u; const lines = unitLineIdx(b, b.units[ui]);
      if (lines.length < 2) { go({ p: f.path, u: ui }); return; }
      $('#nav3').innerHTML = `<h4>${esc(b.units[ui].title || '')} – בחרו ${b.kind0 === 'daf' ? 'קטע' : 'פסוק'}</h4><div class="grid">${lines.map(i => `<a data-k="${esc(lineKey(b, b.E[i]))}">${heb(b.E[i].ord).replace(/[׳״]/g, '')}</a>`).join('')}</div>`;
      $$('#nav3 [data-k]').forEach(y => y.onclick = () => { go({ p: f.path, u: ui, k: y.dataset.k }); });
      $('#nav3').scrollIntoView({ block: 'nearest' });
    });
  });
}
function openHelp(){
  openPanel('קיצורי מקלדת ועזרה', `<table class="links">
   <tr><td><b>← / →</b></td><td>פרק (דף) הבא / קודם</td></tr>
   <tr><td><b>↑ / ↓</b></td><td>פסוק קודם / הבא (במקראות גדולות)</td></tr>
   <tr><td><b>Alt + ← / →</b></td><td>חזרה / קדימה בהיסטוריה</td></tr>
   <tr><td><b>Ctrl + ← / →</b></td><td>ספר הבא / קודם (בראשית ← שמות, ברכות ← פאה…)</td></tr>
   <tr><td><b>/</b></td><td>מעבר לתיבת "מעבר למקום"</td></tr>
   <tr><td><b>G</b></td><td>ניווט מהיר בטבלה (ספר ← פרק ← פסוק)</td></tr>
   <tr><td><b>M</b></td><td>חזרה לספר הראשי (מתוך פירוש)</td></tr>
   <tr><td><b>Ctrl + T / Ctrl + W</b></td><td>לשונית חדשה / סגירת לשונית</td></tr>
   <tr><td><b>Ctrl + Shift + F</b></td><td>חיפוש בכל הספרייה</td></tr>
   <tr><td><b>+ / −</b></td><td>הגדלה / הקטנה של הטקסט</td></tr>
   <tr><td><b>B</b></td><td>הוספת סימניה</td></tr>
   <tr><td><b>Esc</b></td><td>סגירת חלון צד</td></tr>
   <tr><td><b>Ctrl + לחיצה</b></td><td>על ספר ברשימה או על הפניה – פתיחה בלשונית חדשה</td></tr>
   <tr><td><b>לחיצה ימנית על טקסט מסומן</b></td><td>העתקה, חיפוש, מילון, הדגשה, הערה אישית</td></tr>
   <tr><td><b>לחיצה כפולה על מילה</b></td><td>מילון (אם הופעל בהגדרות)</td></tr></table>`);
}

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
function showCtx(x, y, si){
  const m = $('#ctx'); const short = si.text.length > 25 ? si.text.slice(0, 25) + '…' : si.text;
  m.innerHTML = `<div class="ctxh">"${esc(short)}"</div>
   <a data-a="copy">📋 העתק</a><a data-a="copyref">📋 העתק עם מקור</a><a data-a="copyword">📋 העתק לוורד (עם עיצוב)</a><a data-a="copybib">🎓 העתק עם ציטוט ביבליוגרפי</a><a data-a="bibonly">🎓 העתק ציטוט בלבד</a><a data-a="bibedit">📖 פרטי המהדורה…</a><hr>
   <a data-a="hlall">🖍 הדגש את כל המופעים</a><a data-a="search">🔍 חיפוש בכל הספרייה</a><a data-a="searchbook">🔍 חיפוש בספר הזה ובמפרשיו</a><a data-a="conc">📖 קונקורדנציה (בתנ״ך)</a><a data-a="dict">📚 מילון</a><hr>
   <a data-a="clip">📎 הוספה למחברת המחקר</a><a data-a="parsrch">🔁 חיפוש מקבילות וציטוטים</a><a data-a="ja">ع הצגה באותיות ערביות</a><a data-a="gloss">📕 הוספה למילון האישי</a><a data-a="speak">🔊 הקראה</a><hr>
   ${si.k ? `<div class="ctxcolors">צבע הדגשה: ${['#fff176','#a5d6a7','#90caf9','#f48fb1','#ffcc80'].map(c => `<span data-col="${c}" style="background:${c}"></span>`).join('')}</div><a data-a="note">📝 הערה אישית לפסוק</a>` : ''}`;
  m.style.display = 'block';
  m.style.left = Math.min(x, window.innerWidth - 240) + 'px'; m.style.top = Math.min(y, window.innerHeight - m.offsetHeight - 10) + 'px';
  m.onclick = async ev => {
    const a = ev.target.dataset.a, col = ev.target.dataset.col; if (!a && !col) return;
    m.style.display = 'none';
    const f = ST.bookId != null ? LIB.files[ST.bookId] : null; const b = f && CACHE.get(f.id);
    const refTxt = () => { if (!f || !b) return ''; let idx = si.i != null ? si.i : (si.k ? b.E.findIndex(x => !x.h && lineKey(b, x) === si.k) : b.units[ST.unit].start); if (idx < 0) idx = b.units[ST.unit].start; const box = si.cid != null ? LIB.files[si.cid] : null; return `(${box ? box.label + ' על ' : ''}${citeOf(f, b, idx)})`; };
    const bibTxt = () => { if (!f || !b) return ''; let idx = si.i != null ? si.i : (si.k ? b.E.findIndex(x => !x.h && lineKey(b, x) === si.k) : b.units[ST.unit].start); if (idx < 0) idx = b.units[ST.unit].start; const box = si.cid != null ? LIB.files[si.cid] : null; if (box) { const c = CACHE.get(box.id); let ci = 0; if (c && si.k) { const mm = (mapOnto(c, b).get(b.units[ST.unit].val) || []).find(x => x.key === si.k); if (mm) ci = mm.idx[0]; } return c ? bibString(box, locusOf(box, c, ci)) : bibString(box, ''); } return bibString(f, locusOf(f, b, idx)); };
    if (a === 'copybib') { navigator.clipboard.writeText(`"${si.text}" (${bibTxt()})`).then(() => toast('הועתק עם ציטוט ביבליוגרפי')); return; }
    if (a === 'bibonly') { navigator.clipboard.writeText(bibTxt()).then(() => toast('הציטוט הועתק')); return; }
    if (a === 'bibedit') { const box = si.cid != null ? LIB.files[si.cid] : f; if (box) openBiblio(box); return; }
    if (a === 'gloss') { addGloss(si.text.trim().split(/\s+/)[0]); return; }
    if (a === 'speak') { speak(si.text); return; }
    if (a === 'copy') navigator.clipboard.writeText(si.text).then(() => toast('הועתק'));
    else if (a === 'copyref') navigator.clipboard.writeText(si.text + ' ' + refTxt()).then(() => toast('הועתק עם מקור'));
    else if (a === 'copyword') { const sel = window.getSelection(); const div = document.createElement('div'); if (sel.rangeCount) div.appendChild(sel.getRangeAt(0).cloneContents()); div.querySelectorAll('i.footnote,sup.footnote-marker,.vtools').forEach(x => x.remove()); const html = `<div dir="rtl" style="font-family:David,'Times New Roman';font-size:14pt">${div.innerHTML} <span style="color:#555">${esc(refTxt())}</span></div>`; try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([si.text + ' ' + refTxt()], { type: 'text/plain' }) })]); toast('הועתק – אפשר להדביק בוורד'); } catch(e) { navigator.clipboard.writeText(si.text + ' ' + refTxt()); toast('הועתק (כטקסט)'); } }
    else if (a === 'hlall') { ST.hl = { text: si.text, opts: { ignoreMarks: true }, path: f && f.path }; rerender(); }
    else if (a === 'search') { SRCH.q = { mode: 'basic', terms: si.text.split(/\s+/).slice(0, 8).map(w => ({ text: w, pre: true, plene: true, suf: false })), dist: 3, order: true, notes: false, cats: null }; SRCH.pendingRun = true; go({ search: 1 }); }
    else if (a === 'searchbook' || a === 'conc') { openSearch(a === 'conc' ? 'tanakh' : 'family'); $('#sq').value = si.text; runSearch(); }
    else if (a === 'dict') openDict(si.text);
    else if (a === 'clip') { const r = refTxt().replace(/^\(|\)$/g, ''); addClip(si.text, { cite: r, p: f && f.path, u: ST.unit, k: si.k }); }
    else if (a === 'parsrch') { SRCH.q = { mode: 'par', par: si.text, terms: [], dist: 5, notes: false, cats: null }; SRCH.pendingRun = true; go({ search: 1 }); }
    else if (a === 'ja') { showTip(document.body, `<div class="tt">באותיות ערביות</div><div dir="rtl" style="font-size:20px;font-family:'Traditional Arabic','Arabic Typesetting','Segoe UI',serif">${esc(ja2ar(si.text))}</div>`); $('#tip').style.left = '30%'; $('#tip').style.top = '120px'; }
    else if (col && f && si.k) { addUserMark(f.path, si.k, { text: si.text, color: col }); rerender(); }
    else if (a === 'note' && f && si.k) editNote(f.path, si.k, si.text);
  };
}
document.addEventListener('mousedown', ev => { if (!ev.target.closest('#ctx')) $('#ctx').style.display = 'none'; });
function userMarks(path, k){ return ((S.notes || {})[path] || {})[k] || []; }
function addUserMark(path, k, m){ S.notes = S.notes || {}; S.notes[path] = S.notes[path] || {}; (S.notes[path][k] = S.notes[path][k] || []).push(Object.assign({ t: Date.now() }, m)); save(); }
function editNote(path, k, quote){
  const cur = userMarks(path, k).find(x => x.note != null);
  const body = openPanel('📝 הערה אישית', `<div class="notice">${quote ? esc(quote) : ''}</div><textarea id="noteT" style="width:100%;height:160px;font-size:15px;font-family:var(--cfont)">${esc(cur ? cur.note : '')}</textarea><div class="row"><button class="pbtn pri" id="noteS">שמירה</button>${cur ? '<button class="pbtn" id="noteD">מחיקה</button>' : ''}</div>`);
  $('#noteT').focus();
  $('#noteS').onclick = () => { const t = $('#noteT').value.trim(); if (cur) { cur.note = t; cur.t = Date.now(); save(); } else if (t) addUserMark(path, k, { note: t, quote }); closePanel(); rerender(); };
  if ($('#noteD')) $('#noteD').onclick = () => { S.notes[path][k] = S.notes[path][k].filter(x => x !== cur); save(); closePanel(); rerender(); };
}
function decorateUser(f){
  const marks = (S.notes || {})[f.path]; if (!marks) return;
  $$('#content [data-k]').forEach(v => {
    const list = marks[v.dataset.k]; if (!list || !list.length || v.dataset.dec) return; v.dataset.dec = 1;
    for (const m of list) if (m.text) { const before = $$('mark', v).length; highlightIn(v, { text: m.text, opts: { ignoreMarks: true } }); $$('mark', v).slice(before).forEach(x => { x.className = 'uhl'; x.style.background = m.color; x.title = 'הדגשה אישית (לחיצה ימנית למחיקה)'; x.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); if (confirm('למחוק את ההדגשה?')) { S.notes[f.path][v.dataset.k] = list.filter(y => y !== m); save(); rerender(); } }; }); }
    const n = list.find(m => m.note);
    if (n) { const ic = document.createElement('span'); ic.className = 'noteic'; ic.textContent = '📝'; ic.title = n.note; ic.onclick = ev => { ev.stopPropagation(); editNote(f.path, v.dataset.k, n.quote); }; v.appendChild(ic); }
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
  const body = openPanel('📚 מילון – ' + w0, `<div id="dictb" class="loading">מחפש…</div>`);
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
  const m = $('#ctx'); const r = btn.getBoundingClientRect();
  m.innerHTML = `<div class="ctxh">${esc(k.label)}</div><a data-a="about">ℹ אודות הספר</a><a data-a="open">↗ פתח את הספר במקום זה</a><a data-a="search">🔍 חיפוש בספר הזה</a><a data-a="copy">📋 העתק את הפירוש</a><a data-a="link">🔗 תיקון קישור</a><a data-a="only">◎ הצג רק מפרש זה</a><a data-a="bib">🎓 פרטי מהדורה וציטוט</a>`;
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

const SITE = 'https://aholeikedem.org/';
let LOGO_SRC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAYAAABS3GwHAACiJ0lEQVR42uy9d6AkR3X2/auq7p584+Yo7SqHVRaSQImMsIgW2cZggsEGGxx5PxsbcMDGNtgGY2zgJZkkMgqWhIQkkISyVmlXq5VWm/PeNLG7q+r7o3pmetK9d1eAsV9WDHd37kxPT/c5Vec85znPEfzyz3z/CLhCwj4BiyxcqQe+8qyz/Pz+ygIZqhEhxYiQclgjx4QxQwLyFpETUEBYA4AV0kJVYGsWWbXSTktrDmHtpDXelPbFZK3UOMCjj4aDT+8KlTo3C5hf3rJ53dRf/pnb4G/RgO02uPyqhxbJKLNGCHMsQq4RQhwNdrUQLAKGQZSAgkVgrTtk8yC262hCpG+IRYjmq20VxDQwbS37rbVbEXYLiCdsbJ7QiidrS4K93Htv1PsVLvYShzC95//LP790gN4/Ei6WcIvpXkHzq09aIsLgVIE9QyhxthCcIGANiIIVEq0h1pZYW4yxWG2dlQuQCquUsEo4Q1dSICU2df2tMQhjLNqCsaC1FUYnPiAEQgmkFHjKPZQCYQ0WUxOWLQY2WivuNcbcaz31UG37/btm+W72lw7xSwfoNow4/WRh0SmLre+dJbGXSiHOF9KeBGpUG0GsLY3IYLUBsFJiRovKjhalWDTisXTME0vHPLF42GNsSIqhnKKYk+QCQcYX+J4g8EXbBAVEsSWMLY0IaqGhUjNM1zQHp43dP6XZfSiyuw/Fdt+k5lBZ24myFlojASGkJBNI5xjSYo2ZBPuYwd4ujLo5VtzT6xAXe/0c/ZcO8P/M975YdYc2hZWnnYyxzxFCvFAJcQ5CLtBG0AgNUWzAGJPPSbNo2BPHLg/E8csDcdyKQKxd4rNg2COfkXgSaqFlqmqYrhqmKpqpimGqaijXDLXQ0Igs1YZthT3W0nKOXEZSzEqGC5LhvPs5lFcM5yX5rCDWUGsYDkxrtuyJ2LSzYR/bGdpNO0O7dzK2laqRCCk9X5INJEpaMGbCYO812P+yVv6guvOB9X2uxf+TzvD/mANcodzPdgJbXHLyiXje5RLxEiHsuVZ4fhhZ6g0N1ppSXppjlgXijDVZefZxWXHCioDFIx7WwqGyZtu+mCf2hGzZE7P9YMSuAzEHZzTluqXaMBBZiG2fq9516W2fiEQJCAS5jKCYlYwVFcvGPVYt8Fi92OeYpT6rF/mMFRVKwb7JmMd2RtzzeM3e/0TdPr4zNFMVI0HITEaRCQTCam3hHoP9vjX6+5WdDz+Y/kS4glkT/F86wP/UZLadCOYXnrREBv5LhRCvkYILrFBBvWEIQ41SxCsX+uIZx+fkRafkxRlrsoyVJDM1w2M7ItZvafDQ1gZP7A7ZcSCmVjXOwA3gC/Al2YxgOO9W8lwgyGclpawkGwh8BUoJlEzsPrkJ2oAxljCGemgp1w2VuqEWWip1t4PUmg4VWZCAJ8jmJMsXeKxZ4nPq6gynHZ3h+BUBo0XJRNmw/skGtz5csT95rGa27o1sHOMFGUU2I50zWH6itfmaFvo79V2PbO8KkfT/9lxB/D9g+O3VfuWpF2LkbygpXopQ443IUq/HeAp97PKAS08ryOeeXhDHrwiIY8uj20Ju31Djns11HtsRcWhKQ2hACsgKxkuKRcMei0cVowXFgiFF4DsjBwhjlxiHsQt56pElii3aWGLtEmKbeIGnQAmXH2QD0QqJPAW+JxBApC1RDAemNZNlw57JmCQnwNSMy559wciw4rjlAWetzXLBSTlOWR2Q8QWP7wq5aX3V3vhAxT62o2GjGJXJKLKBxFozaay9yhrxucqu+2/s3DX/96JI4n+74S9ceFKxEgSvUIK3SCkuNEZSrsVYY/TqRQHPO7MgLz+3KE5YGTBRNtyxsc5N66vcu7nOrgMRNCx4gnxJsXzcY+UCjxXjHsMFha+Ei/crmomKYe+kZqZqmKkbyjVLpK1DdIxtRTgCQfK/zggo+T+b2JkQziGkdM5RzEpKOfdYNKIYK7r8IBcItIbJqmHXoZjt+yN2HIypzBiIDASCJQs8zliT5dmn5bngxBwLhyWP74y46q6yve6+sn1yd2SFFKqQ8/CkxRhzp4FP+xV15cTEvVP/mx1B/G81/OKS0xei7JuFEG9XSh3diCy1amzzOWGedXJevupZQ+KCk3LUQ8utD1e5+u4Kd2+uMzmhQYPKS1Yu9DhmacCqhR4jBUmYrL47D8bsmtAcnNZUG87QhQBPCpR04Y2UIIToG+63LX6OO2GbjmHRhuThdhBjwVOCfCAYG1IsG3UOunBYkfUEU1XNtv0xm3dHbNsfEVcNCBgaUZy1Nstl5xS45NQcxZzkrsfqfP1H0/bWh6tmpmJkLqdEJpBoHW+ziM/oWu3TtYOP7frf6Ajif5vhFxavWyQUvyWVfJuQanm9rmk0tF62wOdl55fUqy8aYtm4xz2b63zzx2VufbjKvgMxGMiUFMcs9TlhRcDycQ8pYO+E5om9Edv3xxwsG+LYIqULVTwlaGL71tJb5BKzXfD+Ft/Xqmxvsaz5mcY2QyNXf1BKMFaUrFzgsXaJz5JRhQB2HorZuDNk866I2oyLCsfHPS48OccrnlnkvONz7J+KufLHM3zrthmzbW9og4xSuazCarPXGvOZWPKvtR3rd/5vyhH+pzuAAjTA2Ni5Q2Gu/k4hxLuV8pZW65ow1PrY5RnxxucOy5edVyLUlu/+pMy3bivz0NYG1C0yLzlmmc+6ozKsXOARRrBlX8RjOyJ2HYqpRxZPCQJP4KskdkmM3aazWFIhzs/wT4eLJJ8tbOIcybk1845IWzK+YOmo4rhlAWuXemR9wc5DMQ89FbJpZ0hcMZARnLgq4OXnF3n5BUUKGclVd5X5/A+mzCNb69b3lSrkPIyJD2pjPy5t8C8zu+4+mNoR9C8d4Od/3jIxfllccfqbgT/xlLe2Vo9pNHR84uqs+q3LRsRl5xTZeSDmCzdNc9XdZfbti0HCwgU+Z67JcMKKAAQ8vivioa0hew5ptLVkPEnguzCmtbo3De6wL514WiZ/WI6ROsfmLuEKbAYpBItHFKesCjh+uY+UsGlnyH1PNNizPwZjGR/3eNHZBd747CHWLPW5/v4Kn7x6wj74ZF37vvIKOQ+t423G2L+r5CufZvPmRnIv+J9YRxD/M7H8JNxZdupzhJQf9JR3QSM01GqxPm5lRr7zxaPiV84t8viukP+4borr76tSntYQSE5YEXDOcRmWjnrsOBhz7+YGW/bGxNqSDSSBJ1p2ZFvGJHqX+u5L+PO+knY2B7EJ78i2Q6bkN5G21EKDkoLVCz3OOibD6oUe+6c0dz1e59FtIbZuyJUkzz09z1teMMIpqwOuv7/CJ74/YR/eUjfZrFLZjCKO9b0G3l/d+cA1qbAo/qUD8LOiLDi7zC47eaUS/gc9KX7DWMFMOdJLF/jiHZeNytddMsRTeyP+6fuT3HB/hXrZ4OUlZ6zJcO6xWQJP8MCWkAe2NJisGDK+IOu7BcykYvfZV/n5GL34WVn8LL+2s+8Pya9lcmqNyFCPLEM5yWlHZzhjTYCxcPfjde57sk5YNvh5yXPW5XjXS0Y5cWXAN348w8e/P2G27Q1tseArpUBr/RUp4z+b3v7IEyl/M790gJ/an/bKUlx+6lulUB8USi2ZKUc24wv7a88Zlu9+yRjlmuFj353ge3eWqZYNQU5xznEZnnFcllpoueOxOo9uj9Daks9KPCkwtnulPxxjF7NfVHGkl9r2/ac9HOeYZYewSRIjhHMGbSyVhkViOX5FwAUnZCnlBfdubnDHxhqNsiFbkLzo7ALvedkoi0YUn7x6ks9eN2nKdcNQyZfG6EPGmA9Udj74cWf8/zN2A/E/4PwEYErL1h1nEB/zfe9FSbgTX3xawXv/axewYoHPv149wRdummZiQqOygnOPzfHMk3JU6oYfPlRj064ITwrymX6r/QDDn6fRi8FW/7OMffqyJwY7w2BHSO8KtdAQacuaxT7PXpdjpCC5Y2OdnzxWI6oZhoYUr714iHe/dIRDM5oPfeUA199X1tkgCYu0vsmif6+y46GH/ifsBuJ/QqyfX7HuNxXyI1Kq0alyqBeP+PJ9rxoXr3xmiavuqvCRbx3iyR0heIJTj8rwnNPyNCLLDx+q8djOiIznSGbzWu3F7JdIHJahi59P+JN6zZxOMWBn6N4V6qELj9YucY5Qykl++FCV+55oQGRYucTnPS8b5Ypnlbj67jJ/+dWDdsf+0AyVAmWNKRv0/6nsePBfftGRIvGLbPyFxesWCU98zPO81zZCTa2u9cvOH1If/LUFzNQMf/6fB/nBA1XQsGKxz2VnFyhmJT9YX+WhraFjVwbzMHwh5mHwzJ4E/zyvZgf+OjgJbuK1dqAz2IG5QrcjnLgi4Hmn54hiyzX3VnlqVwgSLjwlxwdeN87SMY8PfOUAX7tlWmcCqbIZRRTH39M2/h3HMfrFDIkEv6DwZmH5yZcI/P/wfO+YqZlQj5eU/MAbFoqXnlfk09dN8bHvTjI5FZMvKJ53Rp6TVwXcvqHBbRtqCCkozLnii4ExuhjE2Jx3EiyO6KLbI90J7FxHmMsR5t4RqqErAj7j+CwXn5Jj886Qa++rUp6JKZUU77xshN+5fITr76/wp1/Yb3cfis1IyVda6x3a6rdVdz50bRrI+KUD9Ed5jIM31/2+UvJvQPrTM5G+6LSi+uhbFtGIDX/02QP8+JEaAKceneGyswtsPxBz1d1VKnVDKSdptSD2M3wh+l6C2Y1+fvnA7NGTOPKwx87lBvOP+/uHSoN3hbQjCAHlmibrS150Vo5jlvpcd3+V+zbXwcA5x2f52zctZOGw5A8+s4/r7i7rUsFTUoLW9i/Kux74QPe95hegkvoLEvI8ali8rpAfXvzZwPf/oBFa2Qi1fc8rFqh/fMtCrrqrwjs+sZfHtoUUCx5XPKvEmWuzfPfOCjc/VCdI4ExjRcvOO41f9Al1RKtg1C6lduXfonenaP/XzvJE+i/NR8crjjT/F53HFKJ1SqLDfUVvOCb6fX7yvUX3nidSC4To/LaiXRfJ+BIE3P9kyK5DmhedVeD45QFP7Y95cmfIt39SZnzI4wNvWEghK+WtD1dNrC2ZjH+pKi44LT+66PrG1L5acs/tL3eAJDYcXrzuaO3LL/ueOm96JooXDHvqY29fLM49LsuffG4/V/64DBZOXJXh5ecV2LAj4up7qkgBuYxEm+b9my3UEV0bgZhXEizmxjifRr3gSItdA148W6gzcGew89wR2jmCkg4xirXlBWfkOWNNhu/fVWH9ljoAv3JOkb9/ywI27gh51yf32h37Qz0yFHhRHK8njl5X3vPoo78IeYH4RTD+0rKTL7DS/6qn1MrJqTA++/i89+/vWsJERfOuT+7j0a0hfiC47OwCJ6/K8I3bymzaFTFckK7iafsYfp/EVgwKgfrlxX2Nd1ACncRbts/hj+iSz27wLrxrfubscX8XcHpkjtDzWptccxDCMlU2rF7k8eoLi2zZE/HdOys0Goa1y3z++e2LOGqxx299fC8/eqgSjwz5njZ2nzHx6yu7HvrBfzdCpP67jT+39LSXS6W+o4RcMDUdxVdcNOx99j1LuGl9lbd9fC879sUsGPV48/OGUULw6RummawYhvIqFe4MCnVSQYKY2/g7gpueEEJ0GL1oPlrvS+8qfR4iFU7N+RgURnWGd6L53YUY8N2SkKknVOoOkVJXIAmxenawjte617mwyNVWpiqG2zc2OPWogGeflmfL/ojt+2K+d2eF5WM+H3jDAg7OWHnnxorOZGRJCvkar7T4qWjmpvXOFraa/1ccQDSNv7j81Ld6Sn3RWhHMVLX5g1cuUH/56wv5u28c4gNfPUitYTnlqAy//uwhfvJYne/eWaWQkfieQ3jc/RVdN7xr1W+9RgyI7fsYvUgbm+h99Byn18Cbn9t+zxH+J9pG2fouXQ6SdgbRdf6pi9DhsO0T7f3OnY7Q57V0NvfYpDfB9+DuTQ2MhddcWGSmZtm6L+LG9VWmq4a/euNCinklf3Bf2SglPc+Tr/Byi6aj8p23JznB/3oHSLj71+j8slP/UHn+P8fa2iiy9iNvWSzf/Pxh3vmJfXz+pmlA8PzTCzz39Dxf/OEMD20NGSm6JNf2VHC7DT+9M4jeFb/D8HtXuLTx9oQ7HQaZNiXRmx73rOgcxqP7Pd0GL3qT77Rrdrynz3egD9+pJy8Svbsr3Z8lWoxZcP3PW/ZGPLYz4lcvKDFcUDy+O+Lex+s8+FSDP33NOCeuyopr75mxWlsTBN6LVHGRimZuugn+XMIt/2tzgFbjSn7ZaX8a+N6HGo1YSynkv/72EnHe8Tl+46N7uGNDFd+XvOpZJcZLis/+YJrYQC5IEt2+6M5cCW6ng4gBN7yfwYt5QqKzkufEz4YBavs8P/dzdo4agR1cG2glCP2T5CZkqiTUI4O18BvPLhHGli/fMkO9YTh9bYYvvHcJj++M+M1/2m1roTa5bKCiKPzbyq4H/+Tn3XEmft7GX1x22p8qz/tQvRHHWV+oz/3+MrF6oc/rP7KbDdtDinnJm547xKEZy1dunaGQlaiEtNZp2P3DndkMfxDe3/O+DsPv08PbTHztbAl000hF/8TYHu7VTz6vB8u32HRF2A5onBngHN3Z9dyOkE6U+7/GWpv0Ilima4ZXnl9k9SKPz1w/xVRZc/QSny/9wVIqdcPrP7LTTpa1LuQD77/DCdTPT4TqGp1ftu7PPN//UK0e66G8Ul/54+VirCh59Yd3sXlXxPiw4rdeNMKGHRHfur3CcEEiWuqAYg7jF3Ou+qIfzt0v3u+I/fvF8218vDNOb8bgdGH2/WL6w3mkPi997KZztsKxVA7SnfD2hHx91r9+oZHo7igYkCR3XdNmJ0I+I7hvc4NsIHjlBUUe3x2xY3/MtfeUeeUFJV53ybD4r3srYnIm0tmsf5EqLMxFMz+84eeVE6ifF9pTWLbu933f/5t6PdZDeSm/+ifLhe8JXv23u9lxIGbpmM/bXjjMLQ/X+eFDNcZKCm2bN7g7oesq6PRDgdI3vScebsfyaVSHjkRyQAIsU0mtnN1wZdqA5QDD7nAyBhyn7ajpRDeNAgk6Ha7j732uCX2Rru4cQfTkTQOTZNGbG7gEWVDISjbsCKk0LK+7uMSWfTE7D8ZcfXeFF59d4NefOyyuubsiJ8s6zmaCi1R+oYrKN93080CH1M/D+PNLT32L5/sfD0MdZwOpvvLHy0XgCV77d7vZcyhm+UKft71wiO/eVeXeJxqMllT/eL8D3pxnrD/gNSLtCF0Jn+hYXd3fVSJOa5vnJfpUgwEpBMpr71xN53JiWKIVEjmRXImnZM/ukAaXlGzSOpxDpZ1XpA1apK5H3+/XuTiI7lpHnzCw4zgd2TVz7Aad2ZaxUMhKtu6L2D1h+PVnD7Ftf8yuQzHX3VflRWcVeP2lw3z3J2VZqcVxJuNdqgoLZ6KZu277WTuB+lkbf3HpKS9Tnv/FOLZWCiG/8AfLkrDHGf/RS33e9Jwhvv7jCht2hAwX+hl/5+ot+oZEA1Z9ulf99gpJ12pJD9zZNtxyJaIeago5L1Fyc+oQrV0B5yAImJwOQUDgK0CglKRciajWNblM8pyUNELD9EyIkIIg6UprKkBjQUpJFBs8lShAJJ+pVNuwPCU6qhgtgx+ww3VfTzFwR+hzzfrSJbqhYXpgZASYBMjYMxHz1L6YX7u0xN5Jw/YDEdfdV+Vl5xV55bNKfPuOsqiH2vi+90JVWPBUNHPX/T9LJ1A/O27PNbq07JTzhed/xxobhJEV//7upeK4ZQGv/vBudhx0K/+bnjPEV24ts3lPxFDeGb9IG38Xti/6rEIdIRG923WHsdMVCnQ4QeqGC4HnSaLIUK1HXHruYt73llN5/2+t45lnLOTqW7clq3nb+LWxCCy/dvkaBJYde6vkMoqZSsSvXLScS89dxAMbDzpBrUbMiWtKvPdNJ3PgUJWtO2eQAqJIU6nGZAJFFBvGhjy++dGLecnFK7j61u2ue6vmdNPzGcXEdAPPk6im3rro3c3SsbnoE+50Xb3BjtATFnUXB/vvFs0FyVjIBpL9UzFP7o15w6Ultu/X7DoUc8MDFV5/yTDPPb0gvnVHWWCtVVK92C8suDMq3735Z8UdEj8rVufw4tOO0p78sZRi+XQlNv/41sXysnMKvPxDu9iwPWTpuM/bXzjE135UYdMut/LHenZ8v4fK0LUr9KVADAiJRLqW0J1kJit/pRqxdEGGD7zzNF7+3JX4vluKd+yp8Ny3XMehGUMQ+M4RsNTqMR95z+m8+ddOYPOjB3nxb9/Etj01fv3yo/nkn52HzHu8689u57PffoJVSwt8558v4fhTF7DrySke3zaNUhIh4OHHJ/nbzzzMZDni/37ofF76/KNACv6/v7uTv/7Ug7z28mP5ndeewMhwwC137+EvP/UgYeQc1lXH20hNE7rsRm6s7Y8C9YCsfVCgNmza7zVdKFGf3ykJ5bpmxQKP33h2ic/eMMPWfSFHLfb57p8u465NdX7r47tNPquktfYQOrzQcYfaMji/qDuAgD8XLC3nfKWv8jzvxKnpSP/+KxeoNz9/mDf8/R7uf6LB+LDH2144zHfvdGFPe+UXfYxf9Fn5e0OinqJPT6W3z9ZMOiRqJ6BN4z/jhGG+9pFn8axzFlMtR1SrIcIKDkzW+M+rNtOIwFMKpSTT5ZDXvmgVf/pbp3BwT5kVSwvc98h+pssNvvQ3FyKEhVCzbEGW//jmRv7P207lxZeuYN+OGUoFjzUriqxYlGPFohznnr8EX2tqtZAPvutMJidqBJ5gYqKGNpov/M2FHL0sz3DB47xzl3DUwizfuXErnq/axTLR+z37X8/+cf+cYdFAFKgrL+i6b62dwJccmDbsOBjzhktKPLYzZsf+iJ9srPO+K8YYLSlx3d1lnct5BYu8JDe68CuORfrTXbTlTx/r/4DJi+jfPT84d3IqjH/1omH1h68c413/to87NtQo5iVvef4QN62v8eBTbePvIZ2JQcnuoFWdwc7RtTMIITorA6mqrhSCMNQcs7LAf/71+axekmfiYBWsQUqQ0hJHMVEUt9CZWFsWjgT88W8cT6MWYa2BRM/zuc9YxMKVRWrVEGsMo8M+Y0OKSrUBvmDhWIZCTiGFi+eNMUzvKvPrl6/hmBU59u4vk/UltUrIpecu4Wt/fwnZnKJai6jWIib2zPDKFx3N269Yy+RUDSXTX1/0LCSDQQLRJz8YDHX2TZD7OkF3sOHeqI27Po/vivn+3VV+83klhkuKB55o8LZ/2ctbXzjKm14wqqamo9jzvJNjLT+f5Jbqp+kE6qeb9F6jC8vWvTfw/T+YKUfxWcflvc/+3hL+7puH+PyN0/iB4K3PH2bDjshBncU+MX+P8ffD/0VXSNTrHL00h67Sfleyi3DG73mCqZmQN7/sKC6/dDkTEzV8z2nsWGvwPcn+QzW+fM0WjPCQSiGFoB7GLB4LOOekMaLYkMso7nlwL9++YQvPOWsxS8dzxFoTx5rv3LiV627fzcTBKjPlkAc3HeSWu3bww7t2kvEFq5cWyeY8brhtK5VqxFnrFlGthJQKPhufnOCeB/eSzUiWLcgBEDdizjhhlO/9cDtT5RjPU0lYJrrCvH4LRPfuwBxw6Bx5QY8T9L43nRPkAsGWvRFKCS4/u8B9Wxps2hkyUTb85a8v4N7NDblpRy3O54ITRX5cxOW7bvpp5gPqp5n0Fpeue5by5BfD0DJWUuqr71subnqwyge/fBCD4LUXlqhFlm/dXhkAdR7uyt8/GRYD0Iq0EbT9oBP5UUpQq8c867QxLjpjnEaoaY63s9bie5IDEzW+cu1TGOGhpNeCJL9/8zaOXp7lzBPGkMB9Gw7w1auf5PGtU7zieavwPMlMJeTL126h0rDc+dBBvn3jVr5301ZuvHMPN9+1h2//YAvrjhvlmFMW8MD6Pdz10F5e/tyjEdZy36P7+ZV3XMN/Xv0k37phC/dvOMCzzlxENqMYHQrY9NQUdzx0kEI+0+qI67imomtHFPRxhD5hUQ/Vo1+oydzhUJ+dwFrIZyQbt4csGVOce1yW9U+F3P9knYXDit9/xRhX3VURk+XYBIG6VOUW3hWVf7gpsV37ixACSbjSFpeetQApvmCRfqSt+OjbF4vJsuZ9nztArOF5p+UZLym+cmuZkZI8QuPvvlH94v3BybDoPlYK9Wm914KnJNt2l4mjGKwBa7DGPTDu33QQ5gS+p/A9j7sfOogQ7rU61pSGczy6pczmrVPkfEEca4wBz/MYGy0xPj7MggWjjI+PsHTJONXI53PffQKimIWjWRoNg41iAh+uv207k2XDwgXD1GKfL169jXd+6A6iMMYqOH51MTlf2xnr99v5BjBoe2ndfXKDvvTowTtFJ2OXnmKZNjBaUnzrjgqeErz4nALWwge/cpDNuyI+/o4lQiQzAZVSn80tP3VF0lIpfwEc4Aqn+yKjT3ief/TMTKR/96Vj8tzjsvzOJ/cxVTGcfFSG847P8pkfTFPISqwRncYvZgl7uo27H8TZEfL0Vny7IVBBt8N0rn5SCiq1GGM01lpn/C1H0FhjO9iYzpEkQrrQwzmJdrCokFgUhyYbgBOrzQQSg8QKhRU+VgZYGaCFT7FYYPu+ED1VIxcohHRNJ/V6xPpNk2SzOYwI8DM5Vq4Y57qf7Of623cispJyNcQY27nw90mI27SHfo7QL2nuvdb0vRf0qQfQKyfTFQ41nWAor/jcjTOcsirgrGOzVOuW3/33faxd6vO+Vy2QM+XYKE8tUcj/cEvVFeLp5gPypyFfkl+27s2e579qqhzGF60rqN9/xSh/8rkDPLo1ZMGwxysvKPLFm2fQxg19sHSt/HPKkAwy/u7urf4QaL8bJvrFrLSrvLF2ho9NGX/yEJik6CU6kmiE61Vovj4MDQiJFZJaqEEYavWIKLZ4UiKEREiJlAqlPHzfA6loRCAkbN1VJut72ECwZcc06zdNkctnQSiQHkgP5Wd5aPMUGM3GLdOuWj1bV1wfrF7QvTvOUkk/XCeYR2LcPJYUDiL93I0zXH52gWULfLbsjvj9T+/nrS8a5sXPKKnJ6TD2PO+FhWWnvNd1kl2s/rscQMKVenjxuqOVFP/YCLUZLyn10bcu5is3z/CN22bwAsHrLyly80M1tu6PWxo9ndwe+iRN3WHPoGRXzGr8ok8+ILopFYI+BDZBra4xzXAnFQLZVojRqywnkokuzTAkajYqI9DagLCUqxEHpyKkcixX5wgQRoaJ6YhaXfOSi5Ygfcs1t+9m+ZI8IhB8/5Yd7DkUkckEIBQCiVIKYyWBrzDTdR54bJJsxm8nwN1wb5+/dye8fXlDszqBmN0J+sCg9HmfEI7xG/iSfdOGq++t8rqLS2SykmvvqfCpa6f4uzcvYsXCQNUb2kjp/VVhxamnJj3F8uftACLZfog9/k1Kb7hW1/Yv3rBQNGLDX33tENbAZWcVmK5abn2kzkihjfgMLmQNMn4GrOzMavx9txUh+vOKuujSTUNurvqt3cAYlLQJBaHPjQSs0WA1jYZuVYtd2xTc+eB+BG7u18GpBhMzDcIoZsVCn1dePM6X/uJk3v9bx/KFbz3JbQ9McOYJo1T3lfnKf+2gkM9icTinS6g1Q0WPVz1vGV+/bhsbtlbI53ys7WyTFN25lehq/JmFBt67W4r+yXGfcGngTjBIVyyJHodzkrsfb7DzQMzLzyuCgH/41gS7D8X89RsXijAyVkqVFVZ+yqGPRyy9gXeEoY/j9i9d95ue5z9/cibUL7tgSL3svBKv+dtdHJrSnHhUhlNWZ/jodycZzssU1t9rgGJgaDMo7JlvSDSo4SVNeksbRHOFlG7iitYOq0vR8I3W+J5bqSqRTai/7ZVOJY5jtKVci5LcwHVK6VrEvRsO8fUPn00247P+8WkCX7F6SZZjV+YYKfpkih4PPnKIP//URlYsLnD+KSN89IubeWJXgwVjRYSUGAQHpkKWjSs+9rsns3jM46/+7+Nkk90BIZOrYLGi2axv2wICpPvpbctYre36e/N72aTWLZqVX9GWj8MiLMk1sO3f0R7e0fM7kZxb+ji2Pe0jNjBcUHzjjgrveekwZ67Nct+mOn/0f/fznT9dzusvHVZfvHFSjwwF5+eXTfxedRd/f6QKE94Rhj4mv+qEpcKIDzdCYxaP+OKDb1jAp6+b4seP1CiVFC8/v8g3biu3Qh534QetBv1RgsM1/kEJWDccJ/o5YiokkFJQbTjMvoNGYEFrS9Zz5LUW2GLb55HLSIS1NGLNdDlKGJywfEHAIxsPIYDzThkmjAynH5vHWohiNwJVCstTT03zjr+5n8kZzTGrSnzrh3v51Hd2MD6aJzaSSlWTCyy//oIFvPtXl3PsiUN84GMb2LyjyvhIAYNsObpFJOIRzaaZzqkBzWys6Qjt1kbb2rWajNamEzj7Txt6cu2t7eME7t/9HaT/z7SjeRK+emuZX7+0xJZ9Efc93uBj35vgT18zzo8ersrdk9oEnvzzoZVnfXt6+y1PHongljxC1MfK2P+wUt6CWj2273vVuJypGT723UMAvOTcAhu2h2zaHZFPJAoRA1oYhZhFZnP+u4JgkA5Pn9I8g2URSarBjdBSb8RITEcybLTB98BXsq0w3XVBhTA0GprJmRgpHVEtjg1/96UnKOQ8pISpmZBDkw2mZkKwllJecefDB/i199/Dph11Fo4XODBt+YvPbqUeKyYqEPiCVz17nG/99fH8/TuP5tij81x17XY+fuVTDBezGCQJbJRihXYhPgmtWknhqNhC9IRF/e/NHNKRYrZwaHDIMwgetQlxbvuBmHs2N3jFeUWEFPz7NZNs3Rfz/tctEGGorZSqqE309ylU6Ge5AzjUp7jk1IuU571huhzpi9cV1SufWeJNH93D5JTh1GMyLB/3+Nj3plqhTw/y0Dd0FwOKXEe+8neHPB0Jayps6VRbcM0rUewcIOv7zgGSQ1gjUNK6HKFPddpiEdYQRzEz1dgR3JTH6z+wgT0Hqpx+TJ7d+yosHs0QaUulFnPHg4f4xk27+c4t+6hFiiCTYf+0xfMEw0WfNcsyXHL6MC951hgnrM4Txs4J77z/AO/+h0dcIux5HeGPTYU2rpvSra6ehCi2VOuaMDYUsgpPNV/TDpea4YnbFVJT+qxNhVfMe7UX6ak16eOIVK9xKnpqQqPDBcUND1T53cuHOfu4LHdvqPH+Lx3kyvct5bJzSuqau8t6qOi9rLRs3a/M7LryqsPVGfIOL/G90sLFHmri740RMusL/f7XjnP1XRVuWl8lX5BcdnaB7/yk4u5Dv+rfoLh/IOOTAdMV+yi+zcf4u5pGupvZbZMPFBvq9RhRVB0sSYvBmu5pjumTdJToONaUawYpnUFOVS1DpTwPb2nwij95kLXLMxycrLNjb43NO6rUI8GCsTwrFudYszzP8asKnLo2z7o1eVYvzlAqeFTrmmo9Zqjg8Z2bd/Ouf3yUSkORz2cxwkNI1dmM0gp/QAmJMYaJmYiRguS8k/IcvzLHTfdNsftgjO+LFMuz04APywlaHcqtBKDnfd3K1ul3dYRCCXs08AXfvL3C6y8p8djOkJ9srPHlW2b4s9cu4LZHqiLSFinER1h98Q/YemU4i2z203GApqLD5Bs9zz9ncirUb3vxqFqxwOOt/7IXo+F5Z+TZfiDmsZ0RY0VFbBhYBZwX4tODOYs5kR7R7Rh9VCQGoxPtZhtjBbFuhj621WjuhHdt3zm/1goCBQJDI9RUGgap3Mrs++59+YJk8+46C0cMvqdYtijPeaeOc8raEieuLnD0sizLxgOyGQnWqSs0Qk25YinkJDv3N/jbzz/OJ7+9A6kC8vlcy/h7hYDd+XoKag2NLy3vfNlCXv+ccU5YnaMeGm5/aBJrDVJ46FSOIKzoiPXn7QStfIFU/pBKtvvlCl1JcPsz3dNZX7J1f8zGHSGXnZXnqzfP8E/fneCys/K85UWj8u+vPKBHhoMTCo3Jd1Tgo4ezC3iHsfqb8fHjS6HkzxuhsUsX+OLdLxnjX6+e5MmdISuWBJy8KsMnrp6ilJezGn9vHWAAt2dW4+/lnnT3DotZ4LxuGnQnwieIY1wSnECfHQxLYzuqrNa2nTfwBQLDTDUiDK3bAYTAComU0AhhzfICX/zTY8hlFWFkyAbJ1BrjpjnWGjHlqjOAQk4xUlA8savKF67dxdd+sJcdByKGS3mkH2CFhxRJ7N+jn+JCnnJNs3KB4l/etZILTytRqxt8Be/+xGYefmKG8dE82jbzeZHYoB3gBPQYrehOjFvoUDPkoWMn6OcEQnTNV7bN62uTUEjyX/dW+d2XDLN2ecAT2xv843cmeN+rxvnWbdNi5yFtM574k+KS079U3nPlgfkmxHL+qz+2FmTfoZS3ulaLzTsuG5XlmuELN80gleSyswrcvqFOue4mEMJcic8c+vuzJMpiVqcSPcYvugo6os/u0CFxJUBb3A6A2wGaDzBordG2PVcofXrWWBCWA5MN6pFrYWwe17FGLWccm8dXhompBvV6xMGpBgcm6xyabtBoaALPMj6kGMoJNm8v8/996jFe+J77+Iev7GCiqhgfG0b6ORCBC3uE6iJxJsQ+Kag3DCvGJV/6P6t51qkF9h1q4Cm48sbdfPn6XYwO+W3JGdGVZ4neivmgJLlviDqIQDdAbFgMgMmb9yfUcNODNS47K48KBFf+uMz2/THvfumYbNS1lkotstK+93ASYsk8Yc/iktMXeor3VuvaHrcyI193yRAf+84EExMxJx8dUMxKbttYp5RTGNMnBp8z9Jnr+cHHEqKblEVX/y9zSI2kmspFW+nMaANJUctajTUaiaFaiwiTubtpLUTRDI+kYcOWCjM1i6dUh5qDNrBwSJALINautTHnw0hBsWDIIxvA3gN1vnz9Lt74V4/w4j9Yz798cw/lMGDBwhEy+QJWZhDKRyrl6BRdxLymIoW1lsC3fPx3lnHiyoADkyG5ACam6nz4i1vwvOQYTVpGSmFC9AMMZnUC0UeJXXQS6Dp4SPNxFpHedCnmJPdsbiCE4KxjspRnNP/4nQleel6RM47JqUottlLyjtFlJ69MdIXkTyEEuljCLTHSvFMqf3FYDvU7X7xQPbU34nt3VfCzkuesy/OD9bU5Z0j0VdmDvjDZIEU20bcS2QV3phvDZwmH2nIp7R1AJKSUKLaEkU4KNqaFphgjUYpWY3p3JOYrwBju2lBGygSVSV6qrZNy/8mjVbbvrbNo1Kdc0+w+EPPErhoPbCpzx6PTbNreYPehGCEVhXye8XEfIxQWlRi57LxALTi+nZgoCYemNb/78mGedUqOg9MRUkAh4/G5q/ewaXuD8fEhNM6JWpUxkYQtVnQoULfw+b4hS+o1s41umjUU6kovukIhhEuIfU/wX/dXeem5BR58KuSG+yusf3KId71kVPzmR3drmfOHI2PfC7wnyVuflgMIuEUPrzp11Bjxjmpd2xNXZ8WvnFvkvf+xn2pZc96pbiDdw1sbDBWaq39/GZPZdoHDSnr7JLxpfj8dejmDnSNdDU7j4SJBH3SK/tAKb6UlbGii2LZ0f+jQwBFMHGpw3+Y6uazfqiyTkABzGcnD20J+9YNPcdRCyaHpkK176kzMaBqxwPc9spmAsbECQqiENSo7QrRu/f/u7yaFS55PXOnx9suGmanEKGERUjA5E/LVG/eRzWVBekihHL3C2g4nIKnUtirI2Hklxt2OMpdzdGNBzbjf2j6okLXkAsnjuyIOlg3nnZDl5nsr/NP3JvnM7y7mrOOy8oEnGzaXEW/KrTzjI7XtV+6eKxeQ84n9o5i3KOUtDhva/NZlI/LxXSE3PFAhk1dceFKOHz5UI/BFZxMGDAxTemLxfj/nNP7OpBUGC0pJ6fR1pOwUq5IdcijpmoBEG0EcJWQ408UGFaYd23fRr9cu8/jRgzNsO2CcAyShRTsPkeSzPjsOCn7wQMj6pww1naU4NMSihSOMjAyRyRVAZbEqQCgfIROIM3GkTjFq0SPnoqSgEWre+LwSi0ckjUhjjKaYgevvcizdUiEDUiGF6hTwEimNIujTVTYbdZ3+TFshZn1+MELYa0rauC6ym9ZXOe/4LPmS4scPV7n38Qa//eJRobU1UnnDUuvfnk8uIOdCfli8rqCkeGetru2xKzPisnPckLpa2XD2sVnKdcNjOyOygRxAd5hP6DMbFDro7ETXik+n/EdT3SFZ3CoN61ZtCZ5qG7/AOUp6t5DJha41dAcduvnQ2tUChOhcxXJZxQ33VvnHb00Q+D4qidE7jVaC8MjnsoyPFRkaLhHkCkg/h5UZkAFC+gjlIZLCVkdje9dIpG4dIykh0pbl45LnnJahWtMo4dipsdZc85NJED7K85FCJYp19MmPUrnRnE4w26DB/obcmw/0C5f7ExYzCSy6b1JzwQk5orrlP66b5OJ1eU5bkxXVmrZKit8sLTthPIFDxRE4wMUKsHmPV0jlH9VoaPPG5wzLHQecmleQlzzjuAw/fKhGpmP1798ax5ycn8FIQs/qL0RfXVDRpZjmxvhY8gGcfYxi1UJBI4yZLMcY4xidDqXsDYMQgnJNd1KhjesFiGONtk1BLPd6awXFnOJfvl9mqgqLRn1qoYtZZbeByaR5RngI6SOVj1Re8lCIFkVBdDl4P2nF9kNK8KQkjAznHhuwcoFyLZ3G4CvL7gN1HthcY6iUQSZqFnKgXKNINpwuMGGQEwxAb3qr9oOSvPnbijGOJvHDB2ucsTZDrqS49eEaG7aFvPl5IzKKtJHKWyxs8LqULR+uA9yiASGteGcYGrtsgc/LzivxxZumKU9pTjs6Qy20bNoVkTus1f/phT69m4Dow3J2xZ96aFm7RPKF3x/lP/9gjK/+0Rif+91Rfu3SLMWMZrIct8aAdqMoCEEjNK4Pr7n6J5Bos9CTDhU8JSjXLc8+Lcv33r+AT7xjhIVDlkMzcfJ7Wsmzp3p1RZukNG1A66Q5RPUL8froiKakGyNtKNc0Z6z18IRL4LU1ZH24b1OZLXtjYiOpNiyNyDq1uSR591QqRJSd/KEeJ+hesPru8mLuhbAvSCEGTqdq7rYZX/DU/phDM4azj8lQLxv+7w+mecFZedYsC6g3DFbydjgpSGz5cBzgCgXY4tJ1z/Q8+YxaTduXnV9SkbZcdVcZmZWce1yWOx6r4yXS5czb0GeZIze4fNBLcRBiQCEsCQNiy3De8i9vG+bkVYpaXZMPLM84weevf32Yr/3xKK95lk+jEWGsTXaCtGSKSLD/VBhkHCxqrWmBE80WyjCyrBgTfOQ3ChQzcMYaxed/b4jnrRMYHTIxEzFTccY5WdY0QoMxzaYbjUDjSU0poxnOG8JIM101TuaE2cVzPc/tdPWGZukIPO80j2ee6FMLHWwrrEZrTSknuejUAuce53P2Wo/jl8Fw3qFdE+WY6apr4/RVsihI0RUi0aNDOqiDb7bwZ845gwNBlM5m+owvuG1DnbOOyRLkJTc8UOHgtOHVFw6pej02yvNOzi+Xz01yAXX4KJCUvxkbKQo5Y1510RDf/UmZfftjjl+bJfAEj26LyGVk55C6AcptAzF/+tOkGUhZ7url7ejLbUfHjdDwodcXOWG55OBUjKcgjiGKnPEuHRH8/ZuGOGttlfd/uYIIApRSqXqAoym7JDilg2YFRpvWd24aRqwN73tlhiUjlsmK0wxaMS7417eXeHRHzF2bYjbuNNQjOGGF4uSVimLWJeeZwBlcxhNkfPfctv2aL9zc4L/ujyjk+vd8CJxO0VTFcMZRgt9+UY4z1niU8u51Yahb8Xy1FnP+iTmeedJyotihLI3YUqkbNu+O2bgjZv2WiLsfj9hx0JDPKHxPEGuRHjrvUCErWn9vIkXpn/04PTDH82lYNP26QXCrtWQDyeZdIfFpOU5aHfDAxjpX3jbDay8q8W9XT5gwRijkW4Fr4CQ7XwcQcKUuLDplsRS8rFyLee7pebl83OMbt82AhGccm2H9ljDRwkzR4Q9XjHFeq4QYPNlF9FQCUApmqoaXPyPglednODQT48n2NW3y8+uhpdYwvObCDGFk+NCVNfK5jFPbSDygEdoOLpBjw8kkHGp+nmWyYnnp2Ypnn+qGxXnJKdVDd31OXC44/aiAWLub6fvJZpKAc01qUXMWr7WWJcOK847L81ffqPKZGyNKeR/TPdlXQLlqePUFij+7IsNwQVJpWOLYdmDqTdcJw/Q1cAW4QkawYjzguacFRLFl50HNd++s85kbquyegKFEstKKbtJaLxO0gyExKzTayfrs+/ceoLTrl62nBfdsbnD2sTke2Nzgu3eWefsLR3jO6QX1zdtmKBXE8zOrTl3T2PaBvv0CckDyi/Dky4VUI8ZY/aoLh8S9j9fZsDVk4QKfJaMe929pUMgmPb5zNUALBmrLzB0nDp7bK/qoGMcacoHhTc8JiOIuFMcYV9G1GolGCs2BKc3rL87wojMUM9UIJWzCcBDUwj49wUa3muKlhHoIq8Yt7/kVRaPhwo3mZwirEdZQbRgmZjTlmqba0EzOaKarmkrdPaoNTa3hWijDSBPFmumae/0fvzzDecdYytUY1SXfOFM1/OZzJB/59QAlLJPlGJ3sWqILviVp5hdNZQur0doQRYZyVTMxE1OpGRYNC37vJXmu/KNhnnWCYKoc4UnbdyZap7rD4dEeBu38YqBETu97jXUO/PDWkNGiZPlijy07I370SJUrLiwJIawWwsv7WryqXdSdMwdwCYMQ4nWNyNrVi3wuOCnHN2+bQdctZ67JsONgzGRlds7P4Gx+jteK/ojCQA5RKjKQAqoNw+Xn+By3TDBTcTFwPyizmcxiDWFkuOICn0Bqx/1HYIWg1kgMqeN9ppUEgwuT3vYcwdJhSz10ztHS5rEuCZUYpGgboBNFSf6NQSQUaoFFWPdTCUMcG5SwvPZZHtbGkOwBnoJyzXDJSZY/fIlysbvWrtiV/r50n3ezoT/57snnS2ESx3cOcWAqZvVCyed/b5jLzlRMV2KUtCniYJpjxSyKcH2KmwNrAPMMG7psSEpBpWF4YnfE2Wuz2MjyjdtmOGNtjuNWZEStYRCC17itvbdlUvb5ty0uOeNEKcUz6vWY551RkLXQcvPDNby85IQVAfdubpDxRW+nV0/T8+xFLzGfrHfQgLoBmZSxltOPUiwoCYpZF7do3TRG67j8xraFrhLq8prFksXDljA2rTh3skL7fU0yXOI0QrjE84SlluefJpipOSOypvnaXqeh5zjt4/VrwJfCtUqec4xi5ZgljFxSrA2Usobfv9zFdkY7p0nrF7ldy51P52ebdvyV/syU03jS5QZKWP7ujUXWLrbUGrrJ/evaAfpDm2Je9JY+0Hcf2spsdQGdzB24d3ODtUsCsiXFHRvrHJjSXHZ2UYYNbaVU60rL153dTw1R9vJ+AGVeYoUKPIW+/Lyi+NHDVfYfiFm7zAdgy76YrN8FfYr5GvIs1UBmW/1nC5HcnTAI8oHg36+r8adfnOb2R2tgLcN5gTUO8usxQtzzGQ/GCxBrmySXgumaJTam9Z7mz6b4VCOyvOgMKGYtYWyTBo60EyTvMzYxsNRxTJ9H1+/BEkWGsaLg+KUQRtoZZ83y6vMFJ68QVOoWKbrem3Ks5vk2H+nz6nsOyUNJS7VhWVCSvO35GcJG5HatHsBhQMPRYVBfBtWFBt7vLvsKfMHOQzH1yHLc8oDpSTdv4LKziyKbEdpYKbDiZYmNi1kcwGH/CF5abxiOXR6IE1YEXH13BQycelSGx3dHxNoOEKIQfXtz5w1xzjdpFv1rAzaRNdw5IfiXaxq89eOTvO4j+/j27WWygcO6dfeKaNo/m/RnB4DBTB3CyK2u6dcLYRNaBUyULb5sdoF1GpdJjMm0jNBgjCU2llh3PnRqtU4n3ca68z55lcRoB1OO5A2Xn+kcUNK5ozSbdRK/Q0kHa/rKulge91mxdjtjj1Okzl8JS7luePapASvGLfXQdKLPzM3UPbIhFWIWqFT0zZGthQ07QtYdFQCCa++tsGqRx8lHZWS9oRHSXs5ZZ/ktG+/jAEn4c/IJSnB2GGouPa0gJ8qGuzfXyZQUKxd4PLw1JOtLR3qb1TsHFT0GJEWDJFMO86JaBJnAY3wkS66QZ+Mejz/43Azv+tQEh2ZiMp5TdkjfbClgqqrZO6mdRLl1I4wqdWdkTWFct5q6ZhIpXQL2pVtj/uWaBoXAUso6JQNPQaAg8Nwj4wuyvtudChkoZWG0ACPJY7RIK1xrrvy2K3RaOATgEupnHGOSsKTLOVsObTBJOLN/MuKpPQ127I/YOxHTCDUZzzKch6G8IOs71CnWqV0itSOFkWHhkOTMoxWNRoxsojiic4h33335sPhAc1eHZ0uGc4Hk0W0hi0c8SiMeD25psPOg5vlnFGQUGiukOmloR3xGs+u1Dwx6sYRbjFXy+VZ4vqei+LmnF7w7NtaYPBRz0rE5wgh2T8QUMqpTEUHMYaTi6a8Ss9Kku4skLrVDKEWx4CPR/Nf6Bnsnp/nkbw1RzEkX6iRl9UwGNm6POVCGUsmNGpISpqquoBZ4bWhPG8j5zrCNhUzg8c/Xhtz3RJVXXeBxzFKn9R/rJqxpaURuJ6mGrvraiOCpfTHluiUXCLKB4OhFigtOyCCSUUtNuNY5HQxnXXU7ig2XnijI+VCuWWRPc51Aa8hnBPc/Uedd/3bAsT6lRArIZ2D1QsUxSz1WLFCctNLnmGU+pZxkpmZaqhjN22uMRUk4eZXi23c2ksZ30ZfP2YG7WmanQzMH3DkrJNp7LM8THJjWzNQMxy/3uefhGrc+XOXSdXn+8VuHtLHSs75+IXCXC4Nu6XaAWwyuefoFYWRZudAXxy8P+NwN02AFJ60I2LI3IqX2N/tWNnCr7E+EO/zYv3cr6dAfEE1nAINi8bjivq0Nvn5bnd++LMdkxbaIcli4+eEGsZatJnYBxIakUtsWlNIWsr4zMGMFUnmUipIfbQr50caQUsahMVFsMAm+rw2Y5BjWuhUrjNPKbRYlQp5zasiHf61I4AmXZzT7CDTkMi7Usgq+f5/mGccIFgxJ6hE0WxNa5ToLxgh8BZXIQ4sMUnoYC/srhs37DNeuj1DUyQeWNUskr3lWjiuelcdaJwggZTu0sAYWlBJqtO0MUewgIn8CJAwsjnXVBdL986R0i/oKbg10FsHmXRHHLQ+455EaNz9Y5dUXljhmWSA27Y7J+eIFwAfT1AiZOqIpLjlmoRA8o9HQnHt8Tkbacs8Tdby8ZPm4x2M7QzKe7BpyPp/wp1dHc8AR5rkT9B7DklY1aHPMnZSgQluffC7gvi2WsBk7J2X/3Yc0t22MyOd8jJUt3k2saSNIXQniaCEpEAuJlT5DpRzFYpGQAlWTJ5JFtCpiVBEZlPCzJYJ8iVyxRKE0xIIFQyxMHgvGhxkdHeLa9Yov3dIgH9ikF6EddmV91+SS9eH2TYK3/FvI1n2aTJLXpEMgknxk4bBkwXAG6WUIsjkyuTz5QoHh4QILx0qMjAyhMkU27vb5P/9Z4+2fmGT/VOxypdjlLs0cxtUgmvmJ7WoCGzzKdt7oHv2LmwNIwD2LrAGygWDTrojFI4pMUfHAlpDpmuGCE3MyclXx0zOLTzsqHQbJFO8fo7LnINSYNcZcdEpebNgesnt/zIoFPkLArkM6FQ7MlrEPWOnnMmgh5oUUzZEEtH6mC7gIgZCK6ZoTqWrCo/kAfrShwc4JQRB42GZ3lIBIOyegmQMkiJEn4bilgkZkHGcGiRUeqAx+JkeQzeNn8niBeyg/j/SzSC8HXg7hZTEiixYZjMhgRQZUhpHhAtc+KJgoG1RTLycJgWRSgzVWMlryeXyfxwe+3iDWppWjpJdQbSyFjCCbkcRWgVQgPKz0MMJHJ7Ls0stSLBYYHy1y/UOC931xxhUQE3i1mcB3rC7da9CsAIfoq9sk+lby6Tu5njntyC1+vhLsm9LEGo5e5DExGfPAEw0uPCUvpLAa4eUz0pyfEnhrOsC+5B/yEm0EpYIyZ6zNcPujNWzDcMxSn72Tut3k3Q/7F4eTE8xt0POvjYi+iXCLWtD8txVYK8n4bltuGvJUVfPlWxv4fqKr2eq4asfgTSiTxBBqDcMV53kcu8QwU9MJc6Ipd+4RW9/JlyvfPaQHovnT0aCdiFXykG5OQBAE7Jr0eXyPIePZVrIOhkZkW0ob2irGh7Lc85THTQ/F5IPmLmBSTuNQn1I2oVzYpNRmpdsVaX+2ER6agCXjeX64QfKZH9QpZBwq1qyXGDO39YvZAI8jpcgMlNDv43XCwdg7DsQcsyyAyHLbhhonr84wNuTZSIOV4tl9YFAXE0nBBfXQcMyyQIyVFPdsroMnWLXQ44k9MZ7q1vg8vKrdvK/IIMU40R9Vsn02gLaUWztcjLTl6MUuNo5iSykPX76lxiM7BIVcgEU1xQ3bb7Xt1T9RBaIRWRYPw1+/SjCWix1pjuZnwHDOYLvCs5YTpo/dWQNGKkklUmw7gMP2k5BLJkW3KE50VoXESoX0MnzvXkfwa+14KURIYClmXR7TsSDYNO8osRyp0HgU8xm+fadmzyGNkm2YtB7atnrEvJes+Yc2s4XN8/kM0YTBPcETeyJWjHsQSO5/okEhIzhpZUY2QoOQ4lzn/a5RRjbhz8LRpywGeXIcGU5fk5XTVcPGHSG5ktOl2b4/IvBEhzT+LFnvgMrvPJPfQeHUHCuE7f5FmmSWrIiXnABR5Ipjtzzc4BP/1aBUzGCE12pgb4+2Fb1FK+sKTzM1y0nLBScs1dQarno6VYVnn9DgLRfWqNRNq7e4x/hs19/THC8pmazgVl7ahjxdtTRiWop71iryWY/12yWb9xgynnGGnirWSSyFgBZw0fPZrXNKVDCQBIHP7mnFhp0uv3CDQiwzNZMgf4NBiB45lYH3r5+IWXfxVxyGY9Hqp8h4gh0HNYWsZGRYsXl3yL4pzRnHZIWONQKOz6w6dXXrcrd6JuusE1KOYI0557is2LQjZGJKs2LcI4wtB8vG7QAcwZ8jHWIzH1W5Ph+WvtFuZ7PM1C1nrDacdbRLYjftjHjfl6qgMijPhT8WmcobEsGnVPzfrC7ppHL8xF7Nw9ticr6h1rAsH474oxdWeWSHm/jeUlfuk6ZYKzo2qPZqLIl04rytIp3h4Ewybaa1Y4DyFNMNj0d3WjzRxPDbgzyUdHi/bjlT27l7nDH5zlIKarHHlr0OTLbGtYAemjFOgOvp3GMx39Vf9BdKnkcUoZRgumoo1w0rF3hUZwyPbG1w9rFZlysLlfE1Zzahf9mM/4VUZ2ojyOekOWFFwPotDQgtqxb4HJjWxLHtGSA490zYeV4FcThb5eFvwa76a3jDMw0Lh2DTrph3f7bCwapPNptNYnLZN4QTXVVWm6BHGc/yvbsj9k65mkAjMvz2pTVG85YHtxoCpTtqJe1VNxUG2R4hNyyCRuSKXk2nM8ay7YDtMzJWYFA8tlukinVN+Rb3lxZo0XUu2D67UuKEUkq27Leu99k6h39qn3bjl1Jh3OEuYv2T4cO9p3ZO1oA2ln1TmpULfURsuf/JBscsDRgpShMbgbDyzJ5KsBD2rFhbFg17LB7xeGhrCFKwbNxjx8HYJb92LvDycCHRw4skD/cXTbi2XLe86tyYl55lufFBzds+VWPHhE+xkMVIp7rQGZunQqg+/BlPWfZOaq5/0FDKe8w0JOccHfKCUyL2z1iqjRgpbE8DezphSdt+Og9oFtuaIZfAUmkYNuw0KKWwVnbsIkpJdk0K6pFpaRiZJu+oRa1Ifa/07ti1A7R3PsHBsjMkiWW6qnlqv0F5so/xi7k7wjgMbliPVPGA0GhATGwTNGj7/phlYx7WFzy6LWSkKFk27osoMqCaO8AtRiYUUU8IeWIYGY5dHkhj4YndISorGClIdk+4qSgd8Odhmq2Yj1PMZ3scRK8dsEpEBsbyltc8Q/N/b9b81mciDlUDisUsRgQp4xedhi+awE8n0awZ/tz7pGbXlCIT+AghuOKsEF+6RNUa2//UxGz5S/t+B16CweOKX3smDFsPuOmSaUdpDvOYqgnCiE4uUEJrCHVn1bQ/YNC1MyTJfLMKvHfCsHsKgqQGRGo3m181dD732x5mXCX69iDbpCq8dzKmmBH4OcmTeyIaoeWEFYGIYoOw4ngWrysARgLkV52wUMDRRhuOXx6IibJmx8GY4ZKHp+DAtMZTsrPzayDDTRw5uDlvjshcl1G0tnaBu5nv/LziL74lESogm3PYu5De4BXMtlEgulmWxvCjjRYhfepaccKSmHOPiig3wBOmJSYlUtNa+n9Z0ZuwW0EhSEIfbfE9y31bDAcqCj+ZAE8qlBJI6pF0Q/hsm+rdZLk6LlOfPKkD6k21CSQtflLgPl9Z1j8Vc6jsBmrYrvO2h3uT5trOxXyT3v4sAxLy4KGyy/wXDXvsn9LsmdCcuCoQ1oXyy0rKrmiFQDIK1oIoAPa4FYHYtj+mVjEsHpZJ66CrBKbmb85/FxBzMHjEgOFpsx5VzHuFEQJiI9g3o8hlfYf3yyApDMketTXbtRB1syR9Zdk1Ybj3KcjnfEItedYxIcWMIYodGuTJ7tbNlvB6h+F3pwDOsC1D2dSOoy0/2mhaNQS6cgghoBEldYAkDzDJe6PYMFO1naNT+yBk3TuAAQoZWse44aG4LczVvFZi7jBodtByrjxgHg1UA54TQtBIuFcLhxVR1fDUvohjlgZCehiEDBBqbcsBjLBrrZAoiVm7xGfzrghiy5JRj6mqIdKDEuAjTP4PuyZwJOX1Tmgx8BVCusKUu5mio1TQ+7NdCCNljFnP8sNHDLun3FzfnG85e3VEFCdT5iUM52zHbL25v27Sz2Ag51sWDxni2BJ4rkf33qcE+YznZBK7E2icgzvmRGdPgDYwVaNDxNd2Syv2WdSMsSwbseQzloe3xfzkcUsh5yUFNNF3oXh66N9sFMcjgxC1gf3TmmVjbsDJ47siVi/yCTxhjRUY7HEtB1BCrtUaRorSLhj2eGpfCMYpFk+UXbl/IP4vfoqw51wr+qytpr1QqSU9uqg5P0v2JKTdbMruJoNmQimlw/+vXQ+ZTECoFSvHNEeNaxqxM8DAMywftS22aXoCvRApyYm0/ETykoaGhQXNqrGYagg5z/KtuzV7ZzyCwOtcgVMUD20T0p6xHY0/YWQ4WKa1A9hZwsZmyGisg42XDbuOsK/doSlHHp5yNBH7tO/pfMJfjhgeaU7GkUIwWTYM5V0D2JY9IeMlxWhRWa1BSo5tOYAQ4uhYW0aLSuQDl0HjO7bh3kndfwudN115nlyOpzXw/nDguFmMvV/a3VpNLTnfcudmw8a9ikLOI9KSo8c1hUA72oJxoeLaRU1FadsT7YuBybDrKjtuccRI1hnfk/sM37hbks9lHFSbat+wqZpHkxLdKoIlxbrJimG65mRWujMB2108bLJdjSPcHbvYsn6r4YcboJjz3QC+PnnLkcPV4rC3DjHQVkTPaXnK7QCjBQmeYOfBGCUFi0eViLRBIFanYFC7OtaWRSMenifYdTAGX5LxJTNVgyfFYUfp8ytjH+GFE3OsLKJ3CqEYOINMdDAam4c2FjI+rQIT1qJjy/fvBysClPLQVjBe0EiSuBunP3rGKk3ON67+0L3gDxT8cnH8aSsipHCh1qd/aNgzEyTT31VLYbqblObU5FLtj9oiMRyYsUzVJZ4nGViR67pujciydqFhzULNP15rmWn4+H47/0iHP/aIjHsQ1YV5Lozz+SJO5W6ibAh8hwTtndJYC0tGPBHFFrArXNvHWWf5QohFxlqWjXmi1jAcnNFkM64BY6Zu2rz5w4jcDpf0NHfCNE8Qod8ROkYBd84MaDmE6IRYtYXxgiOlxdqt/vc/ZbjzSUUx72OFQ2TyvmnxdgSWWmQ5YYnhlKWRayRvVSM6wx6RisnBsU7zvuaExRE533LNesP313sMFzMYPISUPQhXE7mRScHOJBVgY9057ThoKTdcd5vts+3YroRYCKjHcPpKzffuF/zwMT/RI1Kta2O7dhAG9a3Ml9Zy2MY+PyRQCFotnPlAcnBaUw0NS8dafJ4lLDwpL/NbKwuwdtjGlqWjnpiqWsp1y3DerRozNecARx7oP40ERxzu0cWcUGy/UKQDmxFObS2KYdVoTD4wSaO85Wt3QcM4ZeVm5TjjdfIKtHZV4lecERK7okCnhn/f1d9Si+C05SEXrGlwx2bBB7/nIf2so2lIb8BsAFohUJOqbZMdQFjLpj20do7msLp++L1NJY6lDFz3qM/fXpujkHUMVjd9Ujy9jXuO1V7Muw4gBi+SqS+kpKDasGgLQ3lJpW44NKNZOuYnK4cYykh/gZSeGkGIEtaycMRjuuLIXcWsJNLW8eHFXGVbMc9Y/6dCHBkomSh60ccuxWNS45ISiXQ6NUH9ROzKl5rnHF+nHkExY7ljs+XHj3uUCpnEqGRSSm9yb9pEuXIDLj4+4lnH1JmqaFT3fIY+uX2k4bnHV7n5McXvfS1HzWTJZDNY6SESDhBdtHybhmq7EuBaaHhkJ0ilemDX2bJhIWCmoRDKQzVnDyMHmuj8VvenVe8/okMJ4Ri/jdAwUlAYbTk4o1k0opr5TkZJM+4JlRkGk0fA+JAUU1WDjSzZwG3LzTD2yDajeX6tw4kJ55Cc75Xt7uSQi36hkGiuojBZhQX5iN9+ziRnrgypRRJPWj77I+VaC5XnaghJAlqL2oS5dCOOEPCHz62w7cqAvVXVquKKliG1r6i2gkJg+PydJfZO5Ym1JZ9TWBEgpdcTfjQntTQ7oZz0o4NejXHcpG0HLI/sUk65G9mpXylmieOFwJNtuFV010csvXkI7TbF+dnJ4RpVvz7huQ9gcTWSXEZABJNlw/iQaoqOSoEak0LEIxYhpMIO5RRTVQPaUsg68VRj7NNPZn9Ku4LADq5FpCYcim7B3K6VXogm/JXIkEuohKC15iWnTPPxK/bxghNrzNShlDF8/S64b5tPqRBghQ/IRAxWMFWTaJ0METJt+nItsiwf0bzpGTNEUdTSE7XQhyPkoMq95QzKy5DLZt0gPNlu0OlXsCLp1/WUa5qxicRKIA03PgqTNQ/fU5ge7N/OXkVvziGjLds+fwKDeLoU4KcBDPaGdlFsyfpu7OdU1VDKSaTCWCsQ0gx5IMesi5lsMSfF1v0xWChlFdWG7VR/+JlsZeKIFGTEgOajTj17OrTt22GQ+0wlIdRQb8BZKyq86dxpzlwZ0tCCqaqb5Lh5r+VLd/gU8hms8FvhiEli791TKlGRlh08ImEdlz6jNNbEWOt3jDO1PauZTMZMyd4hIM1B3SmjaKk2AL5M8g/rqtD7ZuD76z0yGQ8rOkOgDlIc/TlCnUuOPay0ND3Xrt1Ab3sa3o88pji8bLgeWfIZ9/2nKoZ8RpLxhbVWgJAjnhFmSFgPJd3spZmaa5jPBoJ69NM6SfEze7vooxMqOqZApsehtmeGWQvTNcHCYsTbz5vi8lOqBJ5lqiYQ0rEgJfDxGxUT9YCR4WZLY3NFtigFOyYVlYbAV7ZjpdRJH++PNyf8/nnUKaztI/aV/voptCZNsfaV0/iMtGAkA5/7sWDrhM/YcAKfdpe8f2a1ln6fYWd56eE6wmG8PrlwtYaTngE3MDzwwfeE0K5PpOQJTcHKRJ/eF9RC9wG+aopCiZ8Kiv/0fELMKRDXjvE7jb35e5UMwNDWUq4Lcl7Mr66r8IrTyqwajSg3nKFK4RL/0Tx84x7BrZsDRoYyGOEnExXdJHVjBYEn2Dnts3m/ZN3ymGqYkMgsjOYt67dLfviYTzEjMXbwnm7T21qfANt2fe9mjuFU3lyYJnEs1Q274Ov3BBRzAUZ4rRGotrkK2/mFMf2ieWt/no4zX2MXsziZW8SHC27uQy2y+J5EKYGOwQqR9yw225QC9D1HIiIJD7T9Wa7z4qfoPG1Dl6l5WVJYbLKy1iOX1A9lY55zTI2XnzrDuuUhjdjRiZVwUKXWkA/gsd3wqVsCNzNABm5gXSrEaapR1yKPqx7Oce7qSayVKCGQwnLPFsGHrslQNwF5z0tRMDqt7nAuse1yApsIe5UymqxnOFSV/M01AeUoS6kYdIRcR4yw/xwilZ/l2hprR+lGuCk+visM03BKyllPQMEkuGnGF9QabnmRSjjJjY6g7ue38M+97/R/RaQtxgqafepSWoqB5sRFIRccVePcVQ3WLIgAFwK5hNg2Wc74ymmC/uVVPjNRlmIxk4Q+soM20ERvilnJjY8XKV0fc+lxNSYqgps2ety8OYMRWXL5bAvKHIx42yN2ArCsHo0QGP7q6hwP7c4yMhS08pVmaGXn5XB9VtOfRrgu/nscSSRCCF4SBVYbFl81J4dapCDvJePAO7bWnxp74ecRNiUrvhJQi+G81TVeekqZTft9aqFg8ZDmhEURaxdE5H1LqAXVRluRrXljjHW7hhLwd9d6bNiXZXQo6RhL4/BpwDyZ++t5AV95YJhvrs8SxYbYKIp5j4yfwUo/2T3EEcgEzr4sW5wG6cZ9Gf7wOyPcuDnDSEm1ESQxGMGZazCL+J+5+M/pEF1rufX+N325MLY88+gqzz+hxvlH1VtTFiMtCGPBdEMmys6d79XWYedKwIevVdy0KcvIcLNdUqVWhdT6a9tOIJTHcBGM9sk0J6gnmjvNWb+zm/qRmZtN+ErXbxrC6JjRkklGr6Z7nO0sn5eSMOwT9XefVVv98H+Pe3jpConoTnR+0b6jnWPYgjUtPcyZULYoHFK62pVMCQOLFFpTzEAltPzVtZIbNmYZGcolq2hn7N4zC7mlkSRcyOHZzomVfQzfdn+JfvWdnmsvuroU0gYsKWQtWD/R7XFdaDa1Udn07K6U1KboCotEahhe57mJDuXV/6mm3+wQTBdjPIGsClz8G+oEMkrk+Dz5323r9jAbZ1z8r5TE80Tn+QtSXVntZvDRksP6P/hdySN7XNhjVdY1zwjZWf3sEye2zjBt7LMo44l+fSi2t23Ris6i6ezwqXKqzR0VcDtISrY3BOqnazvLfLqBzvsL+MdXbooM1sH8kXb8IOGGYNc8i62R9H+GsSWTYKauITo1Ad7ObYzzMVfbo9nwUyFIt27GkwcUUslkxm0vLbpp+LmMQ3G+e7/hkzcpJhsZxkayGJFBKL+n+aT/lxjkpmIeUwxEX2OfT/FcdHuK6HKthPDWGmkqbOeqL9JX340cFanlv3t3EOl6XF8l518sJCltsqrlAM62Y+N2fbdLyppnwe0A1uH+ucBZTRiD77fXEfvTzokP64B2jiYJ94psIPjRZo/feGbMaEFQbrT18y2ghCAbQODDE3sN/36T5caNHtlsllIpk+LedMl/dN/0w2apdqk12t6VuedNVvQS//v9W6THpDS5UF3Wa8EKgbQ2oTmkrNx2XcRUzOQcYzb8/6e0Ddin4zV2lt84GkQ9ct8z50ui2DF2kzpK1ZNSTNvEAeoNSzHbnqM7PiR/Slb8NN1nHm+3FgJPsHfa4y+v8vizyzVLRtwsRpFg9o3Y8uRey7fvMfzgUZisZxgeyiCUgw1lk3sjRIdt2BQ3xc7R3jyfbr5ZBS/sESBwtp3rOOGuNrkv3Y3QHE/dscR3XeNWhNf68l2Okvadedl//9/aI9oa7GFDr7mMm/YJUMi6WkCkXRXfWjHjWSsOCWmJtRXlunFVM6BcN6xY4CHFz3RpT/xUHEbo1PyH7VilRRLe5HMedzwZ8LbPNbjgWMPikjODSsPy5D64bytMN5wI7OiQnyA9fqpimrrv6cQplQb2s+Sexvfk/UomAxlFOmoSA3TO5sRhIKFoNKHb5rnKRB1CYPGlIYxFMsVGJNu97XRm205u2yKQqaEUHRZPsijYfv4wh63ap1X3eLoxcs4XHJp2nzdUUFQbTmm74FusZsrDiknhtFjFVNUwXHBgeKVhyPiipQj3c4V45nqNGPDqhMVYKgTsqwq+cmeMEm5Y9nRdkA0UC4c9xnK+67GVntO77DB+0THlR4h5Zixd+rAyqdJO1yAXWLwknxJCzB49iFm/dlJ9do6Z9ZL+VwGVBqwYafC7l0wzXjB86OoiTx70KWYl2squhcIt8yIdEjWNX/TKKAo6NYPmZRBHHBbZp+EjvZCv7yX0HiUYLUimawadTHw1xk571jSmUH4NQ/7QjLbLxz0hAvcmX7W30iNd4ZPFuiNpnLO8KcSRO1CCwWczkkLWTyatGP74pZqtByVX3uMzlvXcsIiW4XdSFBKR6PQC2HE/zaAkULTFeGMNWc9w6SkN7tvmMVH1yGZkp8JyOidIZZqiT1uEtpYwdGHccYtCsh48ccDH86DWgDVjDT788kmWDmsEgvf/Spn3fi3PoXpAKdenhTHdXNOlGp2O+61tq0uT2nHm5AbN+ksxL2KRndUp5uchQdMBPBguSCZmtHX8cGOslYc87etJRTCNsPn9U5qhvCSbEVTrBt9zfcHt9H92NGTgc08TL5r7V7ZjBW8SdbSVaKv5s5cYXn6WYLJqOVTR/OBRSSbrRK6kdGhJCzvHYrSTKDFGtFSV07F5xnfEQdNnXlorh7Sa9794mpee1uDqB33e+/UiU7FHNvBQqq3k0OxVsKlwQSeQtE60foS1ZH3D0WMRzz+pwavPrnH3Ux5/9M0hBJKRrOYvLp9h6QhM1z0EcMxi+PCv1vng9y1PHQzwPJWiRdiOETrWOvarELZFsNOmOQ/ATba0FkwXV6+7PNg3rv9Zk44G9MjbZPXPBYLpqkZ6grGSYuOOMLn4thFYc9CrldSBYIZpoeSS3YdiO1yQopiRTFbd3S1mpRvGLH96CfC8odB5fUQvFClwrMxKw/Anl2leehbsK0syHvzlr1rOuDvirqcMB8qK6bokjAU6mXxok8LY6gWGghs5S9azLUONDWzaq3jigKKYVW3F5lSIMlUz/NELKrzwFM2u6YALjzf846srfOs+nx2TPhM1RaQdQ9S2FLZdbC+FZThnWDZiKAaGsYJm7ULNcYs1axbEFDIWT0lueUwSxxFSKN79girHLbFMVBWB545YCeHE5YJ//bWQax7UPLZHoa3E9yzFwDKctxQzllLWkvOhkHFK0kq6JpJQCw6V4ZaNgh9vcr0KQsrOxVgcLmBjB77B9t0V5laA6Ot0wsH4+Yzj/UwmfQDjRcWeQ3Fzt53x4voBj0cfDe2KdfulUsftPhTZfEYyVlLs3xUSa0sxJ5mu6hatYL6mPT82V3u36JcIDy6G2V5mZeqfUrqBEs85KebV58N0Xbl5uEm96jcuhtc901BuuGQx0hDFtJp/chkYLziDELj+gWZYYiwcKsNnblV87e4A3/edYeAu9kzN8JLTarz+/JjphiITQEMrLjnRctHxERPViEoDpmqSSuh2GSfjYQmUJeu7CTOlrGu4bypyxAZqkSQ0gp0Tltsei4ljj5edGfPCdZrpmsL3EtwfUB7UIxjKwZsvckoRxoXCrcXM2l6dIFK9FFLAFc+wfPl2J5EibXuISA9rYICxWgbTu+cnjntkUlyxhSFfYoBqaFk2osjnJLsORlYIISx278GDj1W85EJs9aR45r5JN2Bs2bjHY081CGMYykm2m7hVWxRzGWMHptYD3Rw5R7QVnPbSEbrDoTCGkbzmXc8XaIQriglaEiUzDWcE+YwbUN3uH2jH+Fo7iZB+3ItCDt7/cstoIeSffwBDBd/RbWNYMhTxe8+PMCiaNCIloBq7XKiYd0Mrlo8nLFRsR7xtLGgj0caR+9JC0wbLcE7wtTtCth+EtUsNv3mRIdQKKZMwLoVaSQUxMFVPiQLYwWoknXJLokWleMuzBcZGfPh7EcW8m6Rpf2rhzBykv3n1CfQ+p7VlpOhw/6huWDQSIIG9k9p6nkBgdwDGS77tU54SHCprW2sYVi70ILIcnNYsHlGsf2oedK1+Nj9XvkCXHrk4TLQoQTFEKrOTUjBTNbz5IjhhhWSyIvC8zkuVjuZMKyEUHbbuuEP9sXtjnVG9+jzL9+4P2TUtKWQF0w3Lb10cs2xMMl0VrV3T2vZAZmstsQWr6Zpk0wu9KNE+B+sGWzFdt9zwkEYIn5efBcvHJRMVi1Jtg02XElTPaNE+wvKit7c63XU2WYNXnR/wnburPL5XkssMllaZ1/2zc6E9s+0R/ZzC9lTRYwMLh5y0J5Fl+biHsZa9E5H1lcRYva09KNuwWXkwUdbiwLTmqEU+CJgoGxaPqjYwY/qVL/sZ5hFNtehTjZkPstRppI3IsmLM8Krzfeqx04qXXXKEHbMrUpSBpgUJMRiGbE5Sj7Vl4Qg87+SIf785wleS1eOaV5xjqceqw+laYZ5NJb0ddmB75hy30SebUFOglBPcsD5kww5YOupx0UmCSIukKb7PZpWiPrTRzk7xgDTXQYjUiIzUTqCNZbggOHWl4OHtMfmson972SxozbzaySyHne32qyolOcBIUTJddbLxRy32OTSjOVQ2eL4EzaaWNKKV5glhHT765J6ItUt98AV7JmNGCrKFYc+Odol5nvpAXY05VwvbZ7xDGn0QAmqh5lefoVg+7hJNpSRCuQnwUrifQklk8znp5gdLJZFKud/L5u+SR/Ja0fydcIQ7g+L84xUZFVFrxLz8LMPCYYe7C5l+CIRIHUM0j9PkLLWfa/9ddPxOSolGctW9EVL51GPJoYoj/SE6z691/qL93YXo/B6tn81rodxoJKVU6jl3faRSKKVYMiIBV1cRh9UmP9/73O+fR0aJUEKwcEix61AMEo5d5rNtX0wjsk2l27YDaMuTFlPDIjbtDO1RC32yecneyZhsIMhnBTodXM7TG2czdtsHGZjzqFYMSLPaq4zEcvRimQyTaBtPp9EnhtJl9K1H0hKf4DJuBnDKIYSSeEoRG8ExSz2WDBmiKGLdatEaYtFt/KLL+Fu/k+3jk1CZhRTtucNCYoUkn1U8vttw52ZDqehTixU3PGTxffd70e2wyaP5fqfsnBqyl9C1m6rZzvjT71VIpRDJ9XFOIFryLvSbNWPnvve2z65g5+kU8yqWJTBv4EM+I9g/pfFyiqMX+2zeHVoTIwUmskY90QqBakuCvcHeeItQ8qRNOxt2bGhYLB/32Lo3RmsYLyp2T2p81R9/pw9FQTxd/L9vGGR7ppOk2Y3WgicF//pfNc45xmP1Yp/pqnF4/UA+TltCRUrXGipls7fYJf5Gu9DKGBdrN2nH2loWDEuWjsLmvZpPXQ/HL8uwdNRjpt4cdN3W8kzfONtvGlZXXNeKw7Ulk5H8YH2DmbpiPO9TzClueKjBFefB6Ud7HJxx6j8dol9ANiMJvE50p2tSLRZBPXQcGSlTDW/pDgSZrn7NloTapwn3zz8pHuQ+sYaxokII2DelWTCsWDrmsWF7aIUSwmJ353S4vewc4ArFvVdGdsVpGzOBPGnTztBIKeSaJT5PbA2ZqhqWjim2HYjJeALTNO85EZ7BxtpZOhFz+EdnguyOYzullm1b0TkbCB7baXjzv0zw3pcWOff4LKNF1dPoka58NunftdAyXY2p1E1iEM4RhvKS1Yt9SgWPcs24lTuZPZwNBMN5ge9Z7nnS8oZ/KvOeX8ly/okBw3k3Ykqk+DOtz0v+YpKJjq7i6vowjHXXOIxdMSrwYbJi+eHDEZmMk2ZUSlKLPP7saw3+v1fAuqM8fK8J6doWF/7BLXXuebxOtWGpRyQ6p078oBEZilnBKUdluPjUPAuGfeqRQcmuSrUAz5NMVu2AUNgOZHnNhf/PK3+Yi09kO+P/KLYsGlFU6pawZlhzTIZsINi4vWF9X2Kt2bR//6NlXLe3G5NqDPd5Srxi72TM/knNqasz3HB7mZ2HYpaPe2hT70Kb5jD6edAfrOAwQNV+TpM6SMoJSgWfzXtD3vrxQxy7VLJsTFLMOFSmiRDUEtGveugqn43YUqlDLTTUIwijRNtHumri0YsVb3h2iVc+c4gwbhbGLEIKClmBMYZiyWPbQfid/6iwZlGZU1YpFo9IAs8pRVibKG1YWsYdazfHK9buXMLYsnci5uTVPv/n1WPUGpahguS7P6mwYadlbMRvhWe5jM/Wg5q3/VuF01ZZ8oHhNRcWuXBdnkrd4HmSv/vGBLdvjCjmA7QVPdUrgcXc3ODoxWU+8duLOHFlhnqYKnwKBxJEWrDzQDItdJbBhEdU1Z2Lbj2PekPnSCzLygUeuydiRGQ4aWXAVMWw82BkfU9hrb2fZE6wB4tssiLd40vLdNnIx3Y2OO3oDPiC7fsijl8W4Ksufm3az203cjKP4lU/jJ+uro25OKQdFMv07FxJLpuhkPXYtCck0jBV0eyfdvQOkZrW0vwpRZIESoFSAi8r8ZMvFRnLQzs07/rUJNM1wdsvG2am5oy/6SAmmbSey2XIBh5bJ0I27Y6IdYy1plO7K4W6tER6E/RJKUGlJrHSJrG3pRELrvxxFZXoklohEQgMglw2wBjJ3U/WyaqY97wiwOKSdKTA831GRwJK+Wwy5KJ3NozE8NSBOn/1tUk+//tLUF47hLICPCWpRYadB2N8T84C6PRV7u1fFLN29rV9DqDE2sHRsxSweERx56Y61hOcvibDlj0hE2UjhoqSODb30u4JvtJB4Z56yBo9bYUYuufxuv3N54+I4WHFjoMxGV8wWkwoEUocPrez7z/mSfIXfUjoA5ytxXJEgnT04NWLs3z+vaP83n9MUNMx+ZzfpcCWkpNr4YgyBQsKPCyZrCWTDfjY9ytcenqBNUsCqg2TzB+TWOvmkRoUKEkup5ymkG1VG7pie9HRwtg8FyXBiJCL1vkEvkQq+PHDVe5+PKZYKmGsTFVhBQjlkCDP8JYXFjhtTZaD0wZPyWTghetX1tJvz/jqCkkMhtFhyfqtdR7bGXHamhy1hqXJfMj4gm37I7bvjwn8XAp2SIkCz2ftn5M7bWenO9i5D6i1pZRTlHKS7fsjsgXJKaszfP/OGWstCqujSET30Z4T7I5S237/LgQbPF9y/xMNM1KUnLA8oFI2TFc1Kxd4NGLba3uzwzYDPLvfE7OjQXOFgLZ3tjLVhuXPXzdMpAUPbY3JZDy0VRjhYYSfPDyM8LB4WOElU+NV50N6aDwymQwTVZ/r7quTzagWeqONG4nUtgWJFR4Gd3wtAjQBRgQYkUGTwTSfo3keAQif2HoUch7PPi1LbASBr/junVVC4zllatG9AgvqkWD5uMerL8xRDQWe53IEYwWNONnlmogWIkGFRArpct/R4HFgBnxfJrub0xXKZhTrn6xzqGyTUamdBmmt7bkBs2qKDlr9LYffO2B7lUGWjzve/8SUZu0Sn8Wjivs2161UEmvFpnBJ/qnmu5M98WIPwGh7ezZQ9vGdDTtZ1px5TBYiw7b9MWuX+K3Bb7MDlnbwCJI+r7EDQ8jZtsouZ7Gde6LjAmkuPtnnZRcV+cH6Ko1QJ3IliSHYzrGlFpEgNqIjQbapodAWhef5PLBFO6ZkAmdWG7YFv6WGSibvaUOpFtkDP7bOJ6FslOuWs9Z6nLTSAynZuCPilgcblAoBugVjtj9LCku1rvmVs31WLfKJjIMxlSeJjaNn0DUEr3Werf/cuUopKeSckynP1QOUdF11N68vt6BZawW2B6WcPfyZW5dxwC5g57CxlMM1E+C1S3x2HoyxDcvpa7LUQ8sj20Pj6Ojmbu69N4IrVMoBXB6gsTcracVUxaj1TzZ45ok5CCSP745YMqrI+KILBbOz5EDz0dS2R9TpOdcfoyGQmt992RAyUGzaEbbj8NZ83LSx2tRP2/tc+pOlZLrm4v1m/aAW2o5Ji53HtZ2UhxQduW2I7fdqrfmVc3yCQJHLeHzl5in2zYAfNGXZ6RjaHWuX/D7/jABtEyxfSpTyCLVojbhtGbxtOyu2fT7GuP6PpeNuHGrzu2WzHjv2R/zooQr5nN8ll2m7FjN7OHv4PHLoASGRHUC7TprgVy7w2Lw7Ag+eeVKODdtDDkzGwlMCATel35Y4wJUuooz0XdbqKYEQtz5csyevDli8wF0ABCwZ9RIEpNtDZ2H9zQWB2X7lctv/eTuo+NJ+XklLuRbzvDNzXHhqgdqM5dBMhBJuCnt6iEXLQJsOkRpW3frZmhSZGiWU7BQu/BHsn9QJLJpeVbscDNvrECljFlgqdc1JywXPPzOLQbFtf8y1d1cpFoKEgNY52V0IaISGVQsExy4PCI1AeW4H8DxBI3Yrokga3G0qZEl/fwE0IsPyccXi0QCDO45FEGQ9brh3mt0Thozv9ZxDu79gNrhiwI5uB0QD/UIiOzv9gUQGceGQIvAEW/ZGDI8ozlyb4UcPV90AT6PrQsR3pG1etjlhfy6r+x/dYy13BRnFnY9VTdYXnLkmQ1Q17DoYc/wyn0ZkOghXA0OegSDBLGHQEcFmvTV0YwwvPS+H70O5qtl3KHLoBe3Vv2dJaTmy7XSC5g6QWsZ91eT+WybKMQemNJ5y1NuWQdgOV0ittnQ6Q5MjhKXeiHntxQFDWac8/fWbJ9l2wJDLBK1O4OZ7mgeMYsPSsQSJ0gmAlswuqCX9ryIVA6W/j01phjZCwzHLvBaD0hpHxZ6ejvjC9QfwfT/VQdcHhrGzLFaHk/za2ZPLQcJtElesPHaZz77pmNqMZt1RGUaLktserRo/UBjLg9M7Hn2iRa7tJEbeLJOC0HWZQLB1b2Qf3xXy7NPyIGDjjpC1S/x2k/y8ZLbtvJqmBxVN5hMGdUTyAsLYsHhYcOpRAWHDEMWGmZpu4ddiYMXSztnIIZIC1khBYpNJjLsONNi+PyIIZMfWbG3nRIoOw+26iUq4nOWstYKXnhtQDw3b9tb52i1TlAqZ1pRG22dljI1lOAe+sm5UqjHJtEhLHBknEiy6gQLbsRg4ZzRcdErW1QW0JY4NuUDwzVv2c9/mOsW824VIk/ZSHmQPA66cX/I7G/rTH/831jnAph0RWLjk1DzbD8Rs2hXabCAxmOvdmy5WXSGQg4TcM/Z6YXUcxagb11ftBSfmKI0oNu+OyAaweMRrVRpnRXPs4E4gO2uiM0d4NFC70WkANULDiSs9Vowrl/im0O8u4HOWAT+9w0CbYKvWhhNXKrAGT1gefLLGdM0mo0jpbDnsnMnS5fTN1NMZbkZp/uhlWQLpGnG+etMkT+0zZFurv0it4O34wxjDUA4U7u/GJgP7EkfoWWi6dzQgijULSoLzjg9oNEyyOFpmKhFfuO4Avh84rdPUcJAuFlaHY/WGvfPZFew82KN2IE8o0pbxkmI4L9m4MyRblFx8So5bH6pSr1slhbHa6P9KbN32cQBHdq7seOgRY+0DQUaJGx+omAVDirPXZqlNa3YdijllVUAtNC0NmrnjFDu/ZMcexjEGBIgCtwOcvsYnF7j411cwUlIY43peu409vXvMJowtsYSxYbwILzojQ61u0Npw0/1lLMrJqhwBCC4kTJRj3v1in2ccp6iFhn0TId+8bSYZyyQ7FO36pT+5QLhJlaY5LdL9vbUN2S6kLPVDApW64Yy1Hkct8qiHBh1rilnBtXdOcN/mBoV8gEkl4Kl24llJbXZeYc5hhEqWvuiPFFALLSetCNg/pZmejDn1qAyrFnlcf1/FeL4U1phN9ULjnnT40+0AJFuDsfDdbEby2I7Qbt4dctk5BRDw4FMhxy333eR42z9bt32aHfrFjHZe3JHuRcP2yXs7UYhAWo5a5KGTbbyUlaxc4LVmHfQ+bIpHbzs6w5rJvhIu3p8sR7zjhVnWLnFzwfYeCrl7U51c1sN00DM6sNCuWbgJkGndFPrJmZg3X6r4jUsD9k/FFLPwjR9N8eReTS7bnhDfTsZt52ckxzPJgGxr3NR6Y7rnE6cSetIrtUFrzbNPzeApS6wNUsDegw3+4et7kV4AwuuaM2ZT+H/Xqm/trGzO2XtZ+lSN5yK/pXQQT1rl8/C2BhjLC84qsPNgzINP1U0uozCWq9i8uQFXyPRBuhzglqRBynxXWB1FkVVX3Vm2l5yaZ3zc4/FdIUrAqoWeS4Y7jHa+MKedFfnpmwvYQZBAl1MZi1KWJSOCOHbxsJKWs47JorWL2UWLEEyKitCeLNPcEaR0SaAnoR4ZDs1EvP15Pr/5vCwTZU0hA9fdM822/YZMxhvs2cK2Q6nULuMpy8HpmBefAX/yioByTeNLy479IZ+7fpp8LpMU5UQnSkV3F1lShGuu/taAcbuTEu78TTfSlZJKroeGlQskzzktoFLTxJFmOC/41+/t5YEnHYfIpuYEp9Grwd2+dn6r/xzOMnd9iSSEsywd88gHgo3bQ4rDHi84I89/3VuhWjNKSWMxfDuN/gxwgFYY9LC19t5MVonr7iubUk5w4ck5ooph066Is47JUI/a1NlZUR07+IIcmdD27EmswMmWGOPowTNVzcvOL3LCCsXkTISvnGEnVJnWI/2cEJYwskxXNFOVmFXjmn94Y5b3vTJHreEG0k1XYr5264xrim8Vs2bPK0RrXpnl4FTM5WcKPviagGpd0wgNhYzgO7dNs+2AJZtNx/6dKE5zB2jakrG0h3Wb9kOKrntkO2N1iaVSM1x2ps+KcUm5qhkuSK7+yQT/fs0Eo8NZdCoB7zF8a7ti/9lD3fn2dPWlPs8S/lQbhrPWZtiyL6I6rXnG8VkWj3pcfVfZ+BlPGKMfLS/z7uoOf/o5QDMMstrar2QDyZY9EXc+VueVFxQRgeC+J+usXuhRyjkKwJzJMPPw8nnsAoOupO0zRVdrg9FOECuMDOMlxcfetoCjFlgOTIaUqzHVhqYeGhqhpR4aKjXDVEVTrcdYo1k1Znjp2YJ/+PWAr7wnzyue4VOpGcLQyaXc9ECZ+5+MKOT9BKXpVyCyHQP9lHShyWRZ88pz4YOv8RG4Y2Y8y+6DIV+9tUw+Hzh6QiJvbTvX7q5LaqnVtaNUNxEgYxJqhu2szqWNFVdEK+UMLz0nQ6WmGS4IHt1S4Xf+ZQeh8VC+mzNmUw0Xdh6hj521kj9Xzad/SNQ370sAh1wgOHaZz71PNBAevOKCIg8/1WDD9obJZSTG8HVX/b1Y9RmQ0f3HhUGmrr5h8/FfCiFKX//RtP3oWxeL41cFbNwSsn9ac/rRGW7fWKeQTatF2A79/e5+lsPkiM7SJ5MS97a9fbfNPlBjLFJaynU4aaXPl/9gjKvurnPPE5qJiuP/GytcolyQHLNUsW614qhFkqUjkvEh9xnVBkxWtGPNCJipwievmkApN42lFyvqzCFkMjivXLPkfcP7Xip43bM8aqFOxK+chuXHvjPJln0wNhokyW9vDuRqMJ1YdKRJDL89gENrF2YpBSbuNT4l4WAl5rXP9DhppSPUPfxklbd+bCeHqh7FYrY9YtXSlTfMudjPCwew85VRsf1Ta5HM/Tr96ICZmmHb7phVSwMuXZfnQ185iDEoYXVdwFc7kM7ZHcAVxWoHP7BLZU+7Kp9Tr7314areNxV7rzivyF8/cZC7NtV57ml57nisPmB0QBfjs6/0YbdgfefzVjQbbxKp7i4na1Ufm6NQrUVIJ+u+fX+EEBm0ti05v0oNhvOCtz4/zxsTheCm8ckk1s/6bquPtCNVTZZNB4U51DBWlPztNw7ywFOa0ZFc0naZlmKwHeJczWptGBnOP9by7hcpTlkpmKqalsOW8pK7N9X4z5urDJXySeIrB9IARKq7RiRxvKsBuEvqqA0ChUWJdEGvLXffiAwLS5Z3vCCLryzfvm2SP/3Cfg6VBaViDoPXno3WUsezA0KfAdXdOZ6fVSHCzo0mCumaic45NuOoz5Hh8nML1BqG6++b0bmcJ7XVN5V3PbgpiXZ6HGCA/vmjzfX000rCTEXLb9w2w8svKDK2wGPj9hBj4YTlPrXQdBLk+iI4tjMXmKsuMCgUGogN247J6Zt2RujYYIzbBZrhUBQbJmc0tdA4jfimSRgX809WDJMVTbWmiWPjOs+SuLoRGsaKgu/cMc0nr5lhKDGSdJjSvUVX6oapcszy0ZgP/qrln94oOXYxHJpx52ONm+w+VY750FcnMMLH8wKnyZJOeG27ctzGIG1r5sFMzRKG7pgmlQOYhKFqu66rlJaZmuFNzw4oBIY3fXQfb//EfqeaXcyhRdJ30Ko9dBq7HYT529nyvLlqQQPyRNufRdpcWNYs9sn6goe3NCiOKF51YYnv3Vnm4JQWgYdA82n35iv6BhoDHOBKDYjKzuNv0Vrfl8154pu3zZhCVnLZWQV0zXD343XOPyFLFCdDKOx8c4FZIN75DgG3/fdSYyAXSG7f0GDPRIzErYxNo3ArZruA1PydTmJmrDN6a5vO414TxobRguCG+2b4sy8eIpvNIr1kgF5PbTkxPqM5+2jN//dSy3+8RXD5WW4EbbnuinNN5ww8y4evnOCR7ZZCPusKTs2wo1//re2dGl+puxqFmw2QxP/NukCHAm4zR7IUMnDtvSGX//UE378npFTIkclkMSJoj3QdZPTzqabbWdkq8yiAzr76SwH1yPLMk7Lc/2SDRsXw7HU5lo56fPXWaZPJKmm02VQOJq91F/RKcxgO0EyGr9TAv2UDKbbvjexVd5V543OGyJckDzzRoJQTrFnSZxegP44/2y4wJyxKn+03Teu1Dv/OBoIn9xmuuqtCKWcJQ50khAabJMdGJ3i5thitMdq0EueWU8SaKHbV3uEcfOv2ad797wdpmAxBJoPFa1++FCYvhaUWat56ieXf3wyvOAcCZTk0o13TTLKjxLFhOA9f+9EM376rwdhItt2LkB7NlGJ+dhKY2yGQ1kkDfmL0TeeN4qQgRvo6NcUDYMMuy4GyYmzYDQNvzjNOU8J7jb+TMNiZ+DIH4W3wPbf9ZHD6IkkJeS82rBj3WDSsuOvxBkFe8KbnDnPj+iqPbW/YbEYRG/tptm6tN4Gdw3SAWzQgglrla1rHO4KMlJ//wZRds8Tn2afnqVc092xu8Ox1ORpRn12AeXzxfgWz+aiJdf8tdThtBYWsxz9dVeam9TXGioIocsagTeIAJv1wBqm1IY6N489oQ6BgKCfYMxHyJ5/bzx99bgIrs2Sa+LyU3UQHsI6bkw8M56011BqGQ2X32QLbQmrCxPhvfKDKR75dZqiYA5npCH06oM4+m2rauOLE4Gk25hiDxMG4lUa3sHFLRYlcIAl81+zjPlt2Gnm3E/SFPOfa6e08V//524qULvm9dF2OB59qUJmKueCkPKevyfDZ6yet50lpTXxQZO3n3ep/ixlkWXL2nP1idejQ5mlr+FQ+q8QjWxvm+vsrvPUFw2TykrseqzNSkMkuYLsKY3bA6kD/au6g3cH2e1k3TTlFaza0FBPe85lJrrmnQj5wW75MINIoNkSRM/YoWekllowPpZxbsZ/Y3eDvvnmQ1/79Pq68I6RQKOAHWazwk1W6I0hvhSsSR0KbqTkYUtpmvO8eUWQYzsGDWxr8xVenQWVQfgaEQiA7Vk7bB1btoTMkgrdY264EJzWAA9Mx5Vpz2KHt6XFoZkEiNQq2XWizPU7YL+7voEOnKt+2B/YeXAzr5xSzQalhbFkx7rF8zOO2R2uojOAtLxjm9g017tlUM4WcJ4zh85UnH9yXVH7NLHOCZ/tzi+MSGvEpo+Pf83059smrJ823/3S5vGRdjuvurHDHxjrPWZfjP66fJhcoN0yhdxRh1yRCkdIP6u4R7o8KpdEim5pu0pp51UqOBMZKMhmfagjv/vQUl5xc4UVnZDjt6AyLRlTH+FSnvGw4NGN4al/Mw1sb3PNEyP1bYiYqgkI+y+hw4Nomhdcxg7eTjSiSDi2nRrxvyiBXSmINKnXPx0uSOzbV+T9fmqEcZcjls60dpe9yb/sRlLpJgEn4k6A8JtE6PTitWw0sPZ1z1nZhC7aPdlEfASs7d253OGiQPRx+ULL6T9cMr7ygwD2b68xMaZ55Wp4LTszyho/sskIKaa0ux1r+cxL72zkGZc/6x8AVqrznyv2FZaf9RyGn/uTBJ2vm+vsrvPslo9z6UI07H6tx7nEZTlwR8MSeiGwgD2MUaleTe4/ftJ1ioLMkkKlDIEXKCQSe7+F5gh88FHLD+hmWjcywapFiQVFSyrmm9Oma4eCMYddBw54pQz0SSOWRz+YYG/GS3l6ZaIqLVlNN89a1Rig1JyomtYIbHza84FRBIXDyKp5yw0a+c2eVf/x+laoOyCfGL5qIy3y7I1JrRLsV07TngRkHD06UTYdMTYuQnTK8TuPvt/oObm6aPe4/3HF4AwppXahRI3LIz9IRxTd+PIOfFbz7JSPcsaHGTzbUdKnoe3Ec/Wd9z4NbXdvjlfrpOECTOyGs5/2zNvptga9GP/H9Cfu9P18hXnh2gW/fOsNND9V43uk5Hrs6RAr67AK2zzza1KyvPqu9RXSqo3St+G72bepnE4NPOYHrxRUMlRx//1Bds+cJndCEbYuNKYTA9wKCrCKXd2PlDdIZvntBp4GmxkY2t/9mLcAA+azklg2Wv/x2g5efpcgGMF21fPeeOt+/Jyaby1LIZzCiiSQNarCws8oukXDgA48EApXIZAewRnBgWickva6dtWMHsF19DLaX3tzX+O0sTe794v65Vn8GOlXzNUpCuWZ54Rk5fvRojWpZ89xzCjzj+Byv/vBOK5WQ1upKrPRH5rP6z9MB3C5Q3Xbl7uKydf+cz/l/8fCWuv7Gj2fUe142yo3rqzz4RIPzj8vyjOOz3LWpTjGrMH1W8SP6mS4p2z6aWC1fcvpEzSfcwDenAeQEoSRBxiOTsSlmpkipxbmGeYNIFaFEmwbQWYPscAQhmg7anr6Yyfh8+x7DdQ/UKQSGmZqlHktKpQJCuiF9smPlTxV4hJ0bGEi6yIyFrO9yD6MNJFMptXa6mM22b9unmttr/AOcbx4r/3woLvNOdPtQ7KRwk0tPOzpD4AvHwi1Kfv/lo/zXvWXu3Fg1w0OB0lH0H41djzwxn9V/riQ4vQsYQCjP/rOO493ZrJIf//6EWTSseO3FJXRkuObeKhefnCXrSyf7N6Dy1z+56XPh5mKGkm5hTBVrUj/bMKlzAINEozAoNA79MCn5EotKRGRFj/pCb8N8egW1XVu/SyyHCgHKzzET5bBenly+gJUB0vNaNYQ0aVSJZpujRSc0jg4KdaoI1m7/tBQytpXgG+32rslyzOY9msATnfab4vOkdwCb6h2wqY6x3oS3f9PKrHF/3yJnn3Gqc7CEpYDnn57j2vsqRA3Dy84rctzygI9+55DNBEoYow9ppea9+h+GA2DhCjm17aEJa8VfZjNKbNsb2k9eM8m7Lx9l5RKfp3aHPL4r4kVn5ZmumtZoHwZm+INqA3buVsl0YacFCdqOn+nqaVsOxDXGGyvoIEYnz7co/Ma24ui0wffy/NPPp1QXEipEbBWVyMcPHF69dMRNpak0OrvGmnz+yaoroC3Ix2RUzExVt3j9gwtFlrzfLt5p7Zxh96GY7QcNvi/bUijYDmWI/mGJ7aptdBtnv9bVOYy/byFsbsy/+blKOn7X80/Ps/NQzGPbQhaNe/zhK8b43A+meGxbw+SyntRG/0Nt+/275kJ+DjcESu8CsjwSfro47b+9WPTXffb6SXPFs0ryvS8f5b3/vp/r7qvwO78yyprFPrsnYqeY1kOUG/yzN+5vphGdvKC2HGOvuG5PbiBsah6vaDWJWJsaAk1qcrrtnjpgB/SJ2eRc29Ml01KN2rrheq85O+SCYzSjeQiSuV3XPKT42l0enu8lAyjAE5pfe0bERccZxoqWKIabHxN84XYPa1Qyh6y7B8Q5TyFIinommQ/mCzbtiqk0BMWCbFuCpQemtLOyMPvA2D0rPwMoEP0LGPYwQqBmpbuR8P1POzrgE9dMgoV3vngEi+Vfr5owhbwn4zh6shDqf66CHFT1fTo7QPu6P/poaLT9IyWhUjP2Q185wK8+s8QzT84yUzZcd1+FV5xfINKpAcvzDIUG1QH6l8A6k6h0GGKxA/R+bEsDp/s52++5FMbfbyfoVotorq5SuMn0Lzo55J2XNDhqTFPKGjLKMJY3vO3CiDNXNajWHF0jijS/fUmD9zwv5PjFmrG8YcmQ4W0Xay46JqRSixCYnp5aa11tYzjninc2oW5orfnRxojYyGTBEF0KFb27a+fKn262OcyVf7akd1D4NAtk2lS3+NXzC/zwoSoTk5ozjsnypucN89dfO8TBaW19TwgQf+IUn684rMl6h+MAABquUNXdD16ndfz1UtFX199X0dfcXeGDb1hAqSi574k6B6Y1Lzgjx1RVo+RgXoidF/uvu0jWpwm7G7tOvd6m8ozuvw8UsOr6dzenPh0fd7hjqkhltGY07wpRlborjmltqDUcE/XUZTFGR9QahhOXRDz3xIh9U663NYodVbtat5y5Ksaa2GW2pJ2vXXwbzRuMtkkXmGHvZMz6rZpsRqUaWegajm1nQXoGCFDNuvLPX+uTgcl2L+Y/VdFcemqOMLbcsaFOLif4wBvGue3RGt+5fVoPlXwV6/j68s4HroQ/l/NJfJ+OA7Rg0VhHf2SMnswEUvzlVw+YpWMe77hsBAx85ydlzliTYfVCzzXQizRsNndbXM9Aib6V4n4rS+cOQIcCm+3U7OmIi9NO0V0x7WpH6bMD2C6dTJus1uWkGiwwKTanW6lHcwZsTBRrTl0W4Yk2Ic+NIHL/HsoYMBqL6WmM18aS9S0LCk4fSGuDryz3PBGxc9LpijopE9vxXfoyOrtW9tmNv49+T6rtslOq0s4S9w/gACVhahhZFo8onnlilm/eXsZoy288d5iTVwX8+Zf2W+UJsLqG1r/nPusD4nCt+QgcAANXyPqeDVsN5v3ZjJLb94fmA18+wLsuH+Hs47NMTmu+f1eFV19YxJh+knmzxIRdxjz7TtCFUHRoH9rONr40YtMRMg1qYu9VVEg7TIf4j+1USnZ0DMuD2yGO27o7NqFmW+OGUzRJep5shy/Nrq44dsnsxt3puoXtUJILI8vSIc3SIUM9bFItNN+/L0Im3B66+3i7QYMuUQFrexeYdFjSP+wZXNG1s4REA2nSCcTbiAyvvbjE9fdX2T8Rc/JRAX/0ylH+9huHeHxHw+RzvjLa/E15zyMbEq1P/fNwgIQufYWq7HjwE1Ec3zpcCryv3TKtb7i/ykfetIChomT9ljpb9kRc8cwCUxXjRobOkun3a3uz/VlgA0Rxu1aalIHa7hAlvVukK6Tp11k6nbFre7Id6IXt4MNo65prHtwhuetJy3DWhTWxNnhJW+QdjxukcNXh9dsEcWzJeo7Raq1lKGfYMxFz3f/f3pdG11WdZz/v3me4o65mWZaxwcYDxhgbG+wwxJgwBDAlNDFxYhZDkjYNCWlLmqZ8K21CkqaBtpDQ9UHz0RXSBgIEVhiamDEeAAMONsaWLXm2rHm0hjueYe/9/ThX0pV0JxkbY8L9oyWdq6urc99nv+/zTs9OCVNnYw/p9PuxXYUzqwSChkTCkgiZCq/WO9jaROlNFSzr5s6JrRYqx1Y2lWVjR54ltar45cgqz74gLa3ufv2yIHoHXWzZ54U+P7m1Clv3p/DIy/1e6OM422OBxL3p0EceiyVzHPOjgQBIM1i5BQy3MSL9rcYkvnpNGVWEGTbsTOJAp4vLFvohFeFwpzsiJEGZs5IZe/rH7ssf3dk/+uMc1zBBDHfi7v2s17Nkdybs7B/dJzdeNyvzZSlDsml4gkxIYEezxLwagdPKFXSuEE1JPPiqwIa9HAG/AY1ztA8A3QMC08sEfLo36LGzWeDedQKHj+rw+7zFVCN9+hg+IQVuONfCzEoJnwbs7RC4+xkHkkxvsCajtXrEO6l8BbDJhTwTt7cVDntyrc4Z/jljXsHrnOkGls/14ZE/DMFxFO68vhxXnhfErfd1qFhSKo1DkKAbrOaGZmDTpIjvcQIAFLCa27GN3XqwKmaYxjU9g4441Omyu2+qxN5WG41HLBzuEVhzcQh72hzEUhIapxG93PHGnCkeMQEcWYw4N0BGrxOyvV42IORU0RsDhPFCvGOxPPa9aBwYSgGv7VVo7RPY1iTx8CaFrc0coYAPjGsgxqAzYHc78GqDwKY9Av+7XeK324C+hIGAz0g34bGRXiNKt12HDIFblqdQHfaAdvczLvqSOvw+M73JjY0ZH1Uq/4rxrNsYsi0tG2/8+dofipgPyZyUdYVEyGS4+bIwHt0YRW+/i0vPDeLeL1fh2//Vjc2746IkpGuOEHfHOnY87oU+DfJYjfj9AABAgwJWcye28W0eql4a9Ovzdh9KiqCPs299tgIvbIujpdtBNKmw+sIQ3tqb8hQYQen2hYmGXhgE2TxBttfKcT0HEJDjhM/2/PFAGANOGvu9zgmuIuxuZ2hoZ7Cl7ul1QYMtNFiCwRYEQwMUOHrjXvHMNA0Yhg6Qnq4BjC50JHiZpMqAi5WzbazboXDPCwqDloaAzxxpsBszrZYFBCrXgtucIU+uIlehMHR8PSG7/rM336zwtatLsHFXEruaLNRV6fjVt6bgubej+NmzfSJSYmiO676WaJ/7FeDsYw59JqNiXAyPUIHKJVO46W4DsVrblurJu+pI1wg3/qQD8ZTEqgtCmFah4ecvDSES5F5WD9k8wWTDoSwgOVFAGPc7mYZOWeSPaER83mtPGC6l2C6hxK8wo1ygzC8hFXC4l6FlgMOnD9OMdJU6y3aIYc5BSsBk3pYOn57WKKbh4RaaYJBj23vU5Awf43r9cyQiMEnjz6z29scEbvtUGNGUxNNvROHTCb+8cwqqSjiu/0GrStcZ+x3mXGC17D7oxf53vy8A8OMAAM8LJF4d0kJT6jmntUIq9fquJH19VRnVlWv4w44E9nc4WHC6iZlTDGw/kELAx0a2SeT2BHmMvJAnKBoE2QydxuJxgkfIeI9jfiUHgNLFKCKGlGCYW+3g+58exKr5SXziDBsXz7SxcraFtn7CoT4tvco93YmaOfCWJU+fcgl+g4NxbZQnEE2I7VXWPaxZwp28p36uiSaVn/DmqPGojC7P/pjANUsDqCzh+PXGKKQC7rqxAtcsDWLtve2qN+oK0+BcKffmZOuuzZ7tbpLv13iPBwDSodAKzYlt2c9D1fCZxmXd/baob7LZD26qxFBCYtv+FPa0OrhiUQA+g6Gx1UbAZBnNnkVwgvHXijHyHNxgAhDyeIRiwEA5SDFlXGBpF796UQzLptuIWpSWaAXCpkLEJ/DKHh0apzHjiTlP7rTCpKJRlfkx3aVZiKqa1KlfiOwWJsO5vEKm8Q/EBZbPNbFsrg8PvzwIy1JYsyKMf1xTga/+Rye27EmISMjUbMe9L96+86eepNcRcTws9zgBAACOSGA1d6IbNvJQ1eKgX5+/tznl9kUl++dbqrCzycK+FhsNrTY+e1EI8ZTCkR4HfoOlM0PZ4/7cIJhE3J8XBIWzQMUAgbIQ4zHhUPo3HFfivDoLsypduMIzc6W8LdZbm4A3D+sw9XSb9HDPklITZ0xGIhwat+c6S/tIViMd1+k06ZBnfKdUlrntPCHRsPFHkxLz6gxcd0EQP39xCINDAhee7cPD35yCf/nNUfx6/YBbGjE013HXxy+eczMazmbAOnm8rPY4AmB0n1CoatoLjiNW+f36lC174iLk5+y7ayqwaXcSR7oc7Gt38MUVJejsF+jsd+HLBoKiPEGuDNEkgDDmS+FM0ESekO/nY5/krfGWmFlm4fzpDhKWd11Lr/d+YANHzNHBNe6J6WWKUSCHSrtSuVeSj59jmMAj8meBsgEmN9mdHB/gDIilPPXRtStC+MWrQ+g86mLeNAO//vtaPPNWDD96oldGQjoXQh5UprjW2bwxmrYx9SEFABTwPZbqfzxlhqvWK2CNafDQq9tjcv50k+64rhwvvhtHa4+Lw90Obr4sjKZugd40icsNghyGPgnyO/Y5kwRCTjCM5yQZVYMx5HhkUgYEiaMxheUzLJQFvDYRjUk8sIHhnWYdIb83mzCiZTO+SzOnYEqeVeJFnfjFxPrHYPw5CG/CkqiOaPjS5SV4dGMUTV0OppZreOI7tWhosXDHQ13Kb3ICVExKsSrRsmv/+015fhAAgKe+sZrb0Q09eqhqOxH7vMaJv7A1hhULA3TLp0rwwtY42vpcNPcI3LQyjEOdDvqiMjsI8oZDk+MFxWaBjgUINOHvTOQHCl6Vsy8OHOpWqAoKdA4p/L83GDYeMBAKeFrByNjSkL1dObewSC7Dz9vAlo0PFE2GVd7mxGyEN25JVIQYvnxlCX7zRgz72mxUhBke/btaJG2FW+5rVwAk5wQl3C/EO3ZtKHbC62SkQXM8VmjAJjdYd+5NnPNf2bYQPp2x39xVR0TAF+5pR29UYt40E5+/JIT/2RBFS6+LsH94s8QYaolxx3dhT3EcgZATDFlrBFnI8Zg/7aUvE5YLrmxvg7UgBH06wLxlu56OcP4QRqHANrZ8sXiu7s5jzgKNa3bMZ/wpieoIx5euCOO5t+PYcTiFcIDhV3dOQVVEww0/bMVgQgifqXHh2l+Ptdc/OGxLJ8JK+YkDwBEJrNCc6Jb3tED1oGFqV6dSQvz+nRh98dIIXbM0hJe2JdDS46ClV+DWT5Wgrc9FR78Lv5ElRZoVBMWEO7m5wQSzzgWECZigPEfJ+FArMwwaHcwxOEDcS1+ahp6u9vIxp3+2FnBVUFaomJblLHF+Hu8wAWw5O0XzG380KTGt0jP+J1+PYfcRC2E/w399swanV+v43I/b0DvkugG/rjmu+H68fee/nUjjP8EAAIAjw+nRN7VAJTd8+spoXIgXt8Xp5stL6OolQbz0bhztR10c7nKw9tIwhhIKh7scBH3MK5ZRrtO6mJDnWIGQyzlSDlxQnqdlzyB5A/tsxOiJsYxh/LHGm3+XZr4JrMlzhMnygdxkd9T4tXRf/9w6A2tXhPDYxij2tdkoCXjGP6fOwI0/aUdbn+OGgobmOs5P4+077kobvziRFnqCAZCRHo1tWK8FqwI+n3HJQNQR695JsLUrS/CZT4TxyvYE2npd7G13cOPFYXAiNLbY8PtG9/DkO+3zc4PJAKFYMNDEnUdj+o5U1oa54W9oZJdXRvqScsyNqIm5T1XE6T9mdQZUHu9xbERYqXxeYfT6cJFr2VwfrrsggF+8OoTDnQ4qwgz/fecUzKjSceNP2tHUZbvhkKE5jvOf8fadd3gx/zp5PDM+JwkAANCAdI3gZR6s9Pt8+icHYo773Nsx9tmLSrB2ZQk27EigtcdF/REb154fRG05x/ZDNkydRrauTY4X5HhOEVmgyXmFfLUC5OlALbAiSqm8qrEF1ysXDJuyh0UFw52Cxj/a2EbkrZy/dkkAy+aY+PlLQ+jsczG1QsOjf1eL0iDD537cjrZexw0HDc1xnf+Mt+34mtde06BOtPF/gAAYA4JXeLAq4DP1S+IJIZ55K0aXLw7S7deW4q09KRzpsrH9kI0L5vhwwRwfth2wvEKRlg0E7xMIRRLgnBS4CIsmovedWC6spVYgG5RXuPB9GH6OkIcxr6sz5SjcvDKMyhKOh18exGBUYO5pBp78Ti2StsSae9pV75ArQoHxxo8PxPg/YAAMgwDciXa9zAPV3PBpl1q2UL/dHMPCM3x01+py7G62sa/Nxo4mG1PLNVy/LITGVhv9cZGDHB8LCAp5hNxAyOkHCniI7P11lDeTowqtEVQFGUFBwy/OQxRx6o/L9AR9DF/7dAQ9AwKPvRaFZSlcON+PJ/6+Fg3NNm65r13FU1L6/bomHOenXtjzwRr/SQDA8GM1d2Lr12vBqpihaVcpKDz7ZlSVhTT60S1V6I8JbD9kYW+rjaStsPaTYcRSCgc7HfgNGhGOzk2QCwAhi0VSMQSY8hTCCiaZafJHP4rRFlF5aEDudYu506jHdurTsJZy3BtmuXllGBt3pfDSu3FICaxZEcbDd9TgmbeiuOOhLgkQTFPjru3eHe/YedfJMP6TCIAGeCnSP27mgZomjWOVrjPtpW0x0R+T7Ic3V6IqouHNxiSau1zs7XBx3flBTK/SsKPJ9gSxMzae5a4J5MsWZfcchcEwjuTmzIjScS+yq5xMefwKynwnfXF8oJDhZ6ZoOQPs9MaLzywPYvlcHx7dGMWuJgs+g3DXjRX4xzUV+JenjuJHT/QIv8k550SO63wj0bHzX9MV3g/c+E9wIQzFF8tqF1xBmvY4J1YxOOS4K84NaQ99vQYHOhz89c+7cbjDgeljuGF5ENOrdDzxegwtvS4iQT4yK1tM3J/dIxQAzWQIcIGnUc7vFIqhtiiaBB8Pwy/MB4ZFxgcTAjWlHF+4JIyeIRe/fTOOeEKgrkrDv3+lCkvPNPGNh7rx4jtREQnrXCo55ELdmmzd8cyJqvB+yD3AuGJZ7J0DRqD8dwrsk8GAXru3Jen+7o9xWnVBiO5YVYpDXTb2tNjY1WwjYSusviiEgMnQ2GIDBBia10JRLAHOC4Q8oQvlD+gnd8ZQUarRkzgUcy3ULY4PqFzAynfquxKxlMSl5/jxmWVBbKxPYt3WBBxHYsW5ATz6rSkAgLX3tmPLnoRbFjE0V6r9zHWvj7fXr/cOwHXiZFrgSQbAKAjs2NYuX6T8SVeyuQG/Pr8/6qqnXh9S5SUa/eCmSoR9DFsPWmjucFDfYmPZbB8+uSCA5h4Xnf0CPoO83viCJPlYgZAjuJkUGI5z32FOPqwK5U+LMPzsJJeRN5Q8kJCoLuG49fISlAUZfrUhin0tNvwm4c7PlOPfvlyF596O4av/0al6h4SKhAzuuO4rkqeuj7U17DvRFd5TJASaAEYBAMG6c+/mnP2TlEAs5oprloX5v36pGu1HXXznkR68u98CGOH8OT5csSiAPa02Xnw3AdsFQv6MFSI0iaGXnGAoDIi8N/OYiHB+AqwK/SRv6ThbR6nK016dSXK9jQ2MgCsWBbDoDAPr65N4qzEJJRTmn27gnlurMLdOx//5n148/fqgCAY0rnGCI8R9ibbS76SN/ph2+HxEPcCEMQ9yol0beKhmK2O0IuDXIvWHku7zW2K0bK6f/mF1BYh5GltNHTZ2HLExb5qBq84LwnIkDnc5ALywCBlSomMNkAqe3nRMBDiThNKJOfELEmEUcdIXo1E7tpprpcOdc083sfbSEFxX4bFNUexv9ojuX1xdigdvr8aRbge33t+pNu+Ki0jE0ADZK4S8LdG+436vNQZFb27+U/MAGe9pBQc2ub7a+dM1Mh7UdH5t0hJwHCnWrozw766pwJFuF//0aC/e3pMCFDCrzsDVS4IgAl7ansD+dm/azNQpvZ0uh0fImt6krJNe74cAnxAsFEGElSrkXXKc+PAKWparkLA8WaKrFgdgasCL7yawp8UCFHDebBPfX1uJs6cbuOepPvzilQHBGPGAX4fruutJ4a+ibe+le/mfOuGtDR8FAGC4VjCcHQhOXXgn4+xHBO4fitliRo3BvvfFSrp8cRCPbxzCz54fQHu3AzIYzj/ThxUL/OiLSazfkcCRbhc+k9LCHXlCoyLAkL9wdqJusZrU85QqJjxS2WTtxhq+I5GwFKZVavjUQj+mlHK83pDCln1JCEuiukLD7deW4rYrItjckMT3Hu1R+1stURLWNShlSyl/GGvf8eNhhaGTmek5RQEAZBZHAlMXLubEHuAavzhpCdi2FNdcEOLfXVOJoMlw/7NH8Zs3oohHJcwgx4XzfFg2x4fuQYH19Ukc6XZh6h4QAE8w4/0AYSIOTh4JVsWARuVXdBxe42LZXgvDtAoNKxf6UVfOse2AhTfSmly+IMMNnwjh239eDgXgx0/24dk3hwTXiAd8GlzX3UqK/jra/t6bGd1+8sNqYB92ACCzXgCAh6cu+lswfJcxHhmMOTISYPjLq8vYX3y6FK29Dv79t/14eXsCTkoiEOa4cJ4f580y0ReV2NyYxP4OBwRCwCQw5ikq5g6PCleB895YOpZbropp9Tlmgx+/7Y0xb5glYXm6CTNrdFx0lg81pRw7mixsbkgiOiTATcLKhQF864ZyzKnT8ctXBvHg7/tlX1SgJKQzKBmXQtwTCyTuxYEDVkYrs/owW9YpAoARbyABIDz1nLmS8X/WGPusKxTicVfMnGqwb15fTtcvD2HHIRs/e74fr+1KQKQU/GGOpWf6sORME64Ath2wUH/EQtxSnlq6RqNeIW/cn0GC6YO+tXlI8BiDp6xxPWWERyx9Ljvp+N5vEM6ebuD82SZ8OmH7IQt/3J9CfFCATMKF8/z45p+VYtlcH17cFsf9zx5Ve5stGQho3NAIrhQvKCX+Id62a+f4jN6H/XEqAWAMQQaA0LRzbyBFP+AaX5C0BKyUEIvP9LM7/qyMLl0YwLYDFh5+cQCbdiVhxSU0P8OCGSbOn22iNMhxoNPBuwcttPW5UArwGwyaNip3OtbWP4wkWBVsnhj+H1j6/blCIWUpKFKoLdOwZJaJ2bU6oimJrQdSqD9swU549+ri+X585coILprvw5uNSTzwfL/asichDYN74Y5w9ykhvh/vqH88w1N/6E/9UxkA49e6S8yY4Qs7kdvB6Nuca1NiSReuI92lc/z89ms9IDQ223jk1SG88l4cg/0C0AjTqnUsmWVi1lQDli3R2OJgd4uN3iEBgOAzCDqnEaVWpVB4YP6432aFyXQKZf5K5mpGRyikHG//UEWY46xpBs6ersNvEpq6HGw7aOFIhwM4CqFSjssWBnDb5SVYNNPEm41J/N/f9au3GhOCc6aFAhqkFH1SqPtNK/VAX9/e6JjP49Q7UU/lR0amqGZhNTj9jcbor8C0snjSgSukWDTTz750ZYSuOi+EviEXT70Rw/NbYjjYbgMOYIY55tUZOOd0AzWlHNGkwv4OB/vbHHQPCjjCa7wzNAJnGYDA+JIAfcAUWI2pngyvZB9WjrFdT5OAc0JVCcPsqTpm1xqIBBl6hgR2HbHQ2GIjOSQADZhRa2DVBUF8/uIwass1/GFHHL94eUC9sy8pGWM8FNCglIhJgYcFifuSbfWt4z+DU/FxigNg+H9YPaINFZl+zkzh8m9wjltAvDyeEnAd4c6qNdiNl5SwGy4MoyTA8fruBJ7eHMVbe1IYGvA+v3CphjlTdcydZqAmwuEIoK3PxcFOB619LoYS0lN05ARdI+hplflxC9kmgKPYm64KlQgzd0TT6LCMK5AW4FBgDAj7GerKNcyq1TGtUoOpAd2DAvvaHOxtszE44AJSIRTRsGyuD39+YRgrF/qRtBWefzuGJzYNyr2tltQ0rgX9HEqJQSHVY0zJB6Lt9XszDF+eSuHORxUAWYHgm7r0NE7uVznhy4zzKUlLwkq5sjTM1eWLgmz1JSW0eKaJ3iGJV9+LY922OHYetpAYkgABvhDH6TUaZk0xcFqlhqBJiFsKXQMCzb0uugcE+qICtou0qDVBYx44GAGMZRmBVMf2qai0ILZUXgwvpPc3OfPWqpeHOKpLOU6r1FBTyhH2MyQsibY+Fwc6HDR1OUhEBSABM8yw8HQTnz4vgCvOC2JKmYb6JgtPvzGkXn43LvsGXTJNjfl8DEqKXinVfzvMfcjbxvzRMfyPIgAy+MEKNkyUgzULq6HRFxnRbZyxhY4A4kkXRBBz6wy65vwQXbM0RNOrdbT1OnhtdxIbdybw3mEL/QMCcBRgMJRGOE6r1HFapYap5RqCfu/WJVIKfVGB/phEz5D3NWVLJGxPw2u8R6A8s8FKjSWuw/rKukYImAx+HYiEOKpLOEpDDFUlHAHTe714SqGj30VLj4uWXgdHBwVgS4ATIqUcC2eYuHRhACsW+DG9Wkd7n4MXtsXx+z/GZGOLpYQADwY06BwQUjUA8pcupR5LtuxtzzB8dSrG+X9qAMjqEYAVWrhu8EqQuo0RuxrEgklLwrYEfCa5C2aY7IrFQXbpwiBm1GgYiku8d9jLg28/aOFAh41ETAKuAjSC7meojmioinBMLddQEmQoC3opVSIvpZqyFSwnLXvqeNmXpOOpuTti7AGqcYLGCT6d4DcJft0LswzNI+SceQCxXW/qaigh0X7URc+gQPegCzupAMczeF+IYdYUHYtm+nDRfK8OUhZiaO11sbE+gZe3x2X9oZRKpCQzTI18JgNBJIXEKxDqkViZsw4NDfZH2fD/FACQNXUKAJHqc2YKg32OQDcyRkukYkhaAq4tlWGQmD1VpwvnB9glZwfo7Bkmgiahe0hgd5OF7YcsNDTbONTpkWQ3IT1rJ4wAI2AwlAQYSoMMfoPBZ8A7wdO9SZwB2rg2RFd6UsCWrZC0vTaEpKOQtDxjH4hLJG0FOyU9Q0+3lXE/Q1VEw8waHWdNN7B4pokFp5uoKeVI2QqNLTZe351QmxsSal+rLVOW4prOyO/jYJ406w6p8DRJ+dRofH9qpjQ/BkBxHgEYLdJQeOqC5WD8OiJaRcA5EhyWLWHbAiCIyhKuzjrNZEvO9NHS2T6aVWugNMhgOQqdAwJNXQ72t3uAaO9z0ZXmBvGUhHQV4KYrbBKjqRrKcudVpiB3+jonQANIIwR9DBVhz+vUVWg4o0bHmVN1nFGjo7Zcg88gDMYlDnU62HYgqbbtT6mGFkv2DAhSClw3OHwG84xeykapsA5SPhfrqN+ccbozT2n9oxPjfwyAInjC8Innr+tfwglXMbAriLAYxIKO8PpjhCsBQJaGmKyr0GjuNJPOmm7QmbUGzajWURHm4JygpELCVjga9YAwEJMYTJ/g8aRE0pawXa/1YJgLeEU4gqkT/AZD0EeIBDkiQc+LVIQ5ysMcQdPbkSSVwtGoxJEeBwfbbdXYbKnGVlu19znqaEwSFDjjDD6TebUMiKSS2CmUfIUkXooFE+947QpjTnv5UQ1zPgZA/v+fAasxPpcdqT5npmtgGVPsMmI4n0DzQMx0JcFxJBxXQbkSpEGaGqmyMFM1pRpNKdOotkyj2nId1aUcFSWcwn6GoMmg615xTedezJ9ZW3OFgiO8r7arkEhJRJMSR6NCdQ0KdPQ56Oh3VVe/UF0DrjoaFZRyFCkXDBrB0Bh0jUHjClDCUaC9UsmtpLAeClui7Tv3TayhAH9Kp/3HACh8LyjtGcbHvtysPmeGrmMJKbYYjJYQYTZBTVPguoIndeS4ckQZPlMinWuQhkZK14g05nEAPo4DCAkI4cmfukIpy1EkXDAoENhoaVfnBF1j4NzTgCQIoYBWpbAfit6VSm5n5GyLtlUfHjdyOMyFhgmt+vgj/xgABcKk1QR0U9bZ1WnL/WEZny4IMwlsHiPMJtB0kJpGiqYoUmEC+UFESrHR8H5YmV5NnECjDHVJ73sJKKUUVIqAmAI6AbQqpZohsR9Ee5RwD8UUb0bXzjiyVsqBj3IW52MAfKDeYQQQ+eJlVlU1PzDE9ErOZAWBlxOTJUSIQFGJAvkJyq+AAEDp11CMoJIKLElMJZSiGJQYUJIPSs3tlzbrC7lWb1/f3ni+vzvu/Z2UPTun2uP/A7wksSkQV2iWAAAAAElFTkSuQmCC';
const LOGO_IMG = (h) => LOGO_SRC ? `<img src="${LOGO_SRC}" alt="אהלי קדם" style="height:${h};width:${h};border-radius:50%">` : `<svg viewBox="0 0 64 64" style="height:${h};width:${h}"><circle cx="32" cy="32" r="31" fill="#3a2a1f"/><path d="M10 50 L32 14 L54 50 Z" fill="none" stroke="#d9b679" stroke-width="4" stroke-linejoin="round"/><path d="M32 14 L32 50" stroke="#d9b679" stroke-width="3"/><path d="M25 50 Q32 35 39 50" fill="#d9b679"/></svg>`;
/* =====================================================================
   מאגרים (קטגוריות) – חלוקה פנימית בלי להזיז קבצים
   ===================================================================== */
const CAT_DEFAULT = ['תנ״ך','תרגומים','מפרשי המקרא','משנה ותוספתא','תלמודים','מפרשי הש״ס','מדרשי הלכה','מדרשי אגדה','ספרות הגאונים','ערבית־יהודית','הלכה ופוסקים','שאלות ותשובות','מחשבה ומוסר','קבלה וחסידות','תפילה ופיוט','בית שני','מילונים ודקדוק','תעודות, איגרות והיסטוריה','ספרות יפה ושירה','ספרות מחקר','כללי'];
const CAT_RULES = [
  [/ערבית[ ־-]?יהודית|Peirush HaMishnah|פיהמ"?ש|מקור הערבי/, 'ערבית־יהודית'],
  [/מחקר|מחקרים|מבואות|מאמרים|אסופת מאמרים|עיון וחקר|הוראות שימוש/, 'ספרות מחקר'],
  [/גאונים|גאון(?!\S)|ספרות הגאונים|אוצר הגאונים|תורת הגאונים/, 'ספרות הגאונים'],
  [/מילון|מילונים|דקדוק|ערוך|שרשים|השרשים|מחברת|אנציקלופדי|לקסיקון|מסורה/, 'מילונים ודקדוק'],
  [/^תרגום|תרגומים|פשיטתא|אונקלוס|השבעים|השומרוני/, 'תרגומים'],
  [/מפרשי הש״ס|מפרשי הש"ס|תלמוד\/(בבלי|ירושלמי)\/(ראשונים|אחרונים|מחברי)|ריף/, 'מפרשי הש״ס'],
  [/תלמודים|תלמוד בבלי|תלמוד ירושלמי|^תלמוד$|מסכתות קטנות/, 'תלמודים'],
  [/מפרשי המקרא|פרשני על|תנך\/(ראשונים|אחרונים|מחברי זמננו)|תנ״ך\/(ראשונים|אחרונים)/, 'מפרשי המקרא'],
  [/^תנ״ך$|^תנך$|^תנ"ך$|^תורה$|^נביאים$|^כתובים$/, 'תנ״ך'],
  [/משנה ותוספתא|^משנה$|תוספתא|משניות/, 'משנה ותוספתא'],
  [/מדרשי הלכה|מכילתא|ספרא|ספרי/, 'מדרשי הלכה'],
  [/מדרש|מדרשים|אגדה|ילקוט/, 'מדרשי אגדה'],
  [/שאלות ותשובות|^שות$|שו"ת|שו״ת|תשובות/, 'שאלות ותשובות'],
  [/הלכה|רמב״ם, טור|משנה תורה|שולחן ערוך|ספרי מצוות|טור/, 'הלכה ופוסקים'],
  [/קבלה|זהר|זוהר|חסידות|בעל הסולם/, 'קבלה וחסידות'],
  [/מחשבה|מחשבת ישראל|מוסר|פילוסופיה/, 'מחשבה ומוסר'],
  [/תפילה|סידור|סדר התפילה|פיוט|הגדה|שירת ספרד/, 'תפילה ופיוט'],
  [/בית שני|קומראן|פילון|יוספוס|יוסף בן מתתיהו|ספרים חיצונים|מגילות/, 'בית שני'],
  [/איגרות|אגרות|תעודות|שטרות|אפיגרפיה|היסטוריה|זכרונות|מכתבים/, 'תעודות, איגרות והיסטוריה'],
  [/ספרות יפה|שירה|פרוזה|מחזות|משלים|בן־יהודה|פרויקט בן/, 'ספרות יפה ושירה'],
];
function catOrder(){ const list = (S.cats && S.cats.length) ? S.cats.slice() : CAT_DEFAULT.map(n => ({ name: n })); for (const n of CAT_DEFAULT) if (!list.some(c => c.name === n)) list.push({ name: n }); return list; }
function categoryOf(f){
  if (f._cat) return f._cat;
  const rules = S.catMap || {};
  // user assignments: the longest matching path prefix wins
  let best = null, bl = -1;
  for (const p in rules) if ((f.path === p || f.path.startsWith(p + '/')) && p.length > bl) { best = rules[p]; bl = p.length; }
  if (best) return (f._cat = best);
  if (f.coll && TANAKH_N.has(norm(f.name)) && f.role == null) return (f._cat = 'תנ״ך');
  if (f.role === 'trans') return (f._cat = 'תרגומים');
  const segs = f.dirs.slice(1).concat([f.title]);
  for (let i = segs.length - 1; i >= 0; i--) for (const [re, c] of CAT_RULES) if (re.test(segs[i])) return (f._cat = c);
  if (TANAKH_N.has(norm(f.name)) && f.role == null) return (f._cat = 'תנ״ך');
  return (f._cat = 'כללי');
}
function resetCats(){ for (const f of LIB.files) delete f._cat; }
function assignCategory(path){
  const cats = catOrder().map(c => c.name);
  const cur = (S.catMap || {})[path];
  const body = openPanel('שיוך למאגר', `<div class="notice">${esc(path)}</div><div class="row"><select id="catSel" style="flex:1">${cats.map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div><div class="row"><input id="catNew" placeholder="או מאגר חדש…" style="flex:1"></div><div class="row"><button class="pbtn pri" id="catOk">שמירה</button>${cur ? '<button class="pbtn" id="catAuto">חזרה לשיוך האוטומטי</button>' : ''}</div>`);
  $('#catOk').onclick = () => { const nw = $('#catNew').value.trim(); const c = nw || $('#catSel').value; S.catMap = S.catMap || {}; S.catMap[path] = c; if (nw) { S.cats = catOrder(); if (!S.cats.some(x => x.name === nw)) S.cats.push({ name: nw }); } save(); resetCats(); drawTree(); closePanel(); toast('שויך ל"' + c + '"'); };
  if ($('#catAuto')) $('#catAuto').onclick = () => { delete S.catMap[path]; save(); resetCats(); drawTree(); closePanel(); };
}
function openCatManager(){
  const cats = catOrder(); const counts = {}; for (const f of LIB.files) if (f.supported) { const c = categoryOf(f); counts[c] = (counts[c] || 0) + 1; }
  const body = openPanel('ניהול מאגרים', `<div class="notice">כל ספר משויך אוטומטית למאגר לפי שם התיקייה שלו. אפשר לשנות שיוך בלחיצה ימנית על תיקייה או ספר ברשימה (בתצוגת תיקיות), לשנות כאן את סדר המאגרים, להסתיר מאגרים מהרשימה, ולהוסיף מאגרים חדשים. הקבצים במחשב לא זזים.</div>
   <table class="links">${cats.map((c, i) => `<tr><td>${esc(c.name)} <small>(${counts[c.name] || 0})</small></td><td style="white-space:nowrap"><button class="pbtn" data-up="${i}">▲</button><button class="pbtn" data-dn="${i}">▼</button><label class="chk" style="display:inline-flex"><input type="checkbox" data-hid="${i}" ${c.hidden ? '' : 'checked'}> מוצג</label></td></tr>`).join('')}</table>
   <div class="row"><input id="cmNew" placeholder="מאגר חדש" style="flex:1"><button class="pbtn" id="cmAdd">הוספה</button></div>
   <div class="row"><button class="pbtn" id="cmReset">איפוס לברירת המחדל</button></div>`);
  const commit = (list) => { S.cats = list; save(); resetCats(); drawTree(); openCatManager(); };
  $$('[data-up]', body).forEach(b => b.onclick = () => { const l = catOrder(); const i = +b.dataset.up; if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]]; commit(l); });
  $$('[data-dn]', body).forEach(b => b.onclick = () => { const l = catOrder(); const i = +b.dataset.dn; if (i < l.length - 1) [l[i + 1], l[i]] = [l[i], l[i + 1]]; commit(l); });
  $$('[data-hid]', body).forEach(c => c.onchange = () => { const l = catOrder(); l[+c.dataset.hid].hidden = !c.checked; commit(l); });
  $('#cmAdd').onclick = () => { const n = $('#cmNew').value.trim(); if (!n) return; const l = catOrder(); if (!l.some(x => x.name === n)) l.push({ name: n }); commit(l); };
  $('#cmReset').onclick = () => { if (confirm('לאפס את סדר המאגרים ואת כל השיוכים הידניים?')) { S.cats = null; S.catMap = {}; save(); resetCats(); drawTree(); openCatManager(); } };
}
function drawCatTree(){
  const tree = $('#tree'); const cats = catOrder().filter(c => !c.hidden);
  const by = new Map(); for (const f of LIB.files) { if (!f.supported && !f.synKey) continue; if (!f.supported) continue; const c = categoryOf(f); if (!by.has(c)) by.set(c, new Map()); const sub = f.dirs[f.dirs.length - 1] || ''; const m = by.get(c); if (!m.has(sub)) m.set(sub, []); m.get(sub).push(f); }
  let h = '';
  for (const c of cats) {
    const m = by.get(c.name); if (!m) continue;
    const key = 'cat:' + c.name; const open = openDirs.has(key); let n = 0; for (const a of m.values()) n += a.length;
    h += `<div class="tn dir cat ${open ? 'open' : ''}" data-dir="${esc(key)}">${esc(c.name)} <span class="badge">${n}</span></div>`;
    if (!open) continue;
    h += '<div class="kids">';
    const subs = [...m.keys()].sort((a, b) => a.localeCompare(b, 'he'));
    for (const sb of subs) {
      const files = m.get(sb).sort((a, b) => a.name.localeCompare(b.name, 'he', { numeric: true }));
      if (subs.length > 1 && files.length > 1) { const k2 = key + '/' + sb; const o2 = openDirs.has(k2); h += `<div class="tn dir ${o2 ? 'open' : ''}" data-dir="${esc(k2)}">${esc(sb)} <span class="badge">${files.length}</span></div>`; if (o2) h += `<div class="kids">${files.map(f => fileNode(f)).join('')}</div>`; }
      else h += files.map(f => fileNode(f)).join('');
    }
    h += '</div>';
  }
  tree.innerHTML = h || '<div class="empty" style="padding:10px">אין ספרים</div>';
}

/* =====================================================================
   מנוע חיפוש מתקדם (כמו ספריית על התורה) – עם קידומות, מלא/חסר, סיומות,
   מרחק בין מילים, סדר, חלופות, מילים לשלילה, בחירת מאגרים
   ===================================================================== */
const PREFIXES = ['ו','ה','ב','כ','ל','מ','ש','וה','וב','וכ','ול','ומ','וש','שה','שב','שכ','של','שמ','מה','לה','כה','בה','ושה','ושב','ושל','ומה','וכש','כש','לכש','ולכש','דה','ד','וד','ודה','א'];
const SUFFIXES = ['ים','ות','ה','ת','ו','י','ך','ם','ן','נו','כם','כן','הם','הן','יה','יו','יך','ינו','יכם','יהם','יהן','תי','תם','תן','ני','ית','יות','ין','א','יא','ותיו','ותיה','ותינו','ותיהם'];
const looseW = w => w.length > 2 ? w[0] + w.slice(1).replace(/[וי]/g, '') : w;
function normW(w){ return stripAllMarks(w).replace(/["'׳״`]/g, '').replace(/[ךםןףץ]/g, c => FINAL[c]); }
function makeTermMatcher(t){
  // t: {text, pre, plene, suf}
  const alts = t.text.split(/\s*\|\s*|\s+או\s+/).map(x => normW(x.trim())).filter(Boolean);
  const res = alts.map(a => {
    if (/[*?]/.test(a)) { const re = new RegExp('^' + (t.pre ? '(?:' + PREFIXES.join('|') + ')?' : '') + a.replace(/\*/g, '[א-ת]*').replace(/\?/g, '[א-ת]') + (t.suf ? '(?:' + SUFFIXES.join('|') + ')?' : '') + '$'); return w => re.test(w); }
    const core = t.plene ? looseW(a) : a;
    return (w) => {
      const cands = [w];
      if (t.pre) for (const p of PREFIXES) if (w.length > p.length + 1 && w.startsWith(p)) cands.push(w.slice(p.length));
      for (const c of cands) {
        const forms = [c]; if (t.suf) for (const s of SUFFIXES) if (c.length > s.length + 1 && c.endsWith(s)) forms.push(c.slice(0, -s.length));
        for (const fm of forms) { if ((t.plene ? looseW(fm) : fm) === core) return true; if (t.suf && /[הת]$/.test(a) && fm === a.slice(0, -1)) return true; }
      }
      return false;
    };
  });
  return { test: w => res.some(r => r(w)), alts };
}
function bloomTermOK(bl, term){ // can this book contain the term at all?
  return term.alts.some(a => /[*?]/.test(a) || bloomHas(bl, a) || bloomHas(bl, looseW(a)) || bloomHas(bl, 'L:' + looseW(a)) || (a.length > 3 && bloomHas(bl, 'L:' + looseW(a.replace(/[הת]$/, '')))));
}
const SRCH = { running: false, stop: false, results: [], q: null };
function searchViewHtml(){
  const q = SRCH.q || { mode: 'basic', terms: [{ text: '', pre: true, plene: true, suf: true }], not: '', dist: 5, order: false, notes: false, cats: null };
  const cats = catOrder().filter(c => !c.hidden).map(c => c.name);
  const termBox = (t, i) => `<div class="sterm"><div class="sth">מילה ${i + 1}${i ? ` <a data-rmt="${i}" title="הסר">✕</a>` : ''}</div><input class="stin" data-i="${i}" value="${esc(t.text)}" placeholder="מילה (חלופות: א | ב)"><div class="stops"><label><input type="checkbox" data-f="pre" data-i="${i}" ${t.pre ? 'checked' : ''}>ק</label><label><input type="checkbox" data-f="plene" data-i="${i}" ${t.plene ? 'checked' : ''}>מ</label><label><input type="checkbox" data-f="suf" data-i="${i}" ${t.suf ? 'checked' : ''}>ס</label></div></div>`;
  return `<div class="spage">
   <div class="shead"><h2>🔍 חיפוש בכל הספרייה</h2><div class="seg"><button class="pbtn ${q.mode === 'basic' ? 'pri' : ''}" data-smode="basic">בסיסי</button><button class="pbtn ${q.mode === 'adv' ? 'pri' : ''}" data-smode="adv">מתקדם</button><button class="pbtn ${q.mode === 'par' ? 'pri' : ''}" data-smode="par">מקבילות</button></div></div>
   ${q.mode === 'basic' ? `<div class="row" style="justify-content:center"><label class="chk"><input type="checkbox" id="sPre" ${q.terms[0].pre ? 'checked' : ''}>קידומות</label><label class="chk"><input type="checkbox" id="sPle" ${q.terms[0].plene ? 'checked' : ''}>מלא וחסר</label><label class="chk"><input type="checkbox" id="sSuf" ${q.terms[0].suf ? 'checked' : ''}>סיומות</label></div><div class="row" style="justify-content:center"><input id="sBasic" class="sbig" value="${esc(q.terms.map(t => t.text).join(' '))}" placeholder="הקלידו מילים לחיפוש"></div>`
    : q.mode === 'adv' ? `<div class="sterms">${q.terms.map(termBox).join('<span class="plus">+</span>')}<button class="pbtn" id="sAddT" title="הוספת מילה">＋</button></div><div class="row" style="justify-content:center"><label>ללא המילים:</label><input id="sNot" value="${esc(q.not || '')}" style="width:220px"></div>`
    : `<div class="notice">הדביקו קטע (לפחות 4 מילים). התוכנה תחפש בכל הספרייה מקומות שבהם מופיעים צירופי מילים מהקטע – ציטוטים, מקבילות ומקורות, גם בשינויי נוסח קלים.</div><textarea id="sPar" class="sbig" style="height:90px;width:100%">${esc(q.par || '')}</textarea>`}
   <div class="row" style="justify-content:center">${q.mode !== 'par' ? `<label>מרחק מרבי בין המילים:</label><input type="number" id="sDist" min="0" max="50" value="${q.dist}" style="width:55px"><label class="chk"><input type="checkbox" id="sOrd" ${q.order ? 'checked' : ''}>לפי הסדר</label>` : ''}<label class="chk"><input type="checkbox" id="sNotes" ${q.notes ? 'checked' : ''}>כולל הערות שוליים</label></div>
   <div class="row" style="justify-content:center"><button class="pbtn" id="sCats">בחר מאגרים (${q.cats ? q.cats.length : cats.length}/${cats.length})</button><button class="pbtn pri sgo" id="sGo">${SRCH.running ? 'עצור' : 'חפש!'}</button><button class="pbtn" id="sClear">נקה הכל</button></div>
   <div id="sStat" class="sstat"></div><div class="row" style="justify-content:center"><button class="pbtn" id="sKwicT">☰ תצוגת רשימה / קונקורדנציה (KWIC)</button></div>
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
  const isPar = q.mode === 'par';
  let terms, notT = [], parWords = null;
  if (isPar) {
    parWords = idxWords(q.par || '').map(normW); if (parWords.length < 4) { $('#sStat').textContent = 'יש להדביק לפחות 4 מילים'; return; }
  } else {
    terms = q.terms.filter(t => t.text.trim()).map(t => Object.assign(makeTermMatcher(t), { raw: t.text }));
    if (!terms.length) { $('#sStat').textContent = 'לא הוקלדו מילים'; return; }
    if (q.not) notT = q.not.split(/\s+/).filter(Boolean).map(w => makeTermMatcher({ text: w, pre: true, plene: true, suf: true }));
  }
  const catSet = q.cats ? new Set(q.cats) : null;
  let list = LIB.files.filter(f => f.supported && (!catSet || catSet.has(categoryOf(f))));
  // prefilter with the index
  let skipped = 0;
  if (INDEX.ready) {
    if (isPar) { const rare = [...new Set(parWords.filter(w => w.length > 2))]; list = list.filter(f => { const bl = INDEX.blooms.get(f.path); if (!bl) return true; const hit = rare.filter(w => bloomHas(bl, w) || bloomHas(bl, 'L:' + looseW(w))).length; const ok = hit >= Math.max(3, rare.length * 0.5); if (!ok) skipped++; return ok; }); }
    else list = list.filter(f => { const bl = INDEX.blooms.get(f.path); if (!bl) return true; const ok = terms.every(t => bloomTermOK(bl, t)); if (!ok) skipped++; return ok; });
  }
  SRCH.running = true; SRCH.stop = false; $('#sGo').textContent = 'עצור';
  SRCH.results = []; SRCH.groups = new Map(); $('#sMain').innerHTML = ''; $('#sSide').innerHTML = '';
  const t0 = performance.now(); let done = 0, total = 0; const MAX = 20000;
  const parBig = isPar ? new Set(parWords.slice(0, -1).map((w, i) => looseW(w) + ' ' + looseW(parWords[i + 1]))) : null;
  for (const f of list) {
    if (SRCH.stop || total >= MAX) break;
    done++;
    if (done % 8 === 0) { $('#sStat').textContent = `נסרקו ${done.toLocaleString()} מתוך ${list.length.toLocaleString()} ספרים · ${total.toLocaleString()} תוצאות${skipped ? ` · האינדקס דילג על ${skipped.toLocaleString()} ספרים` : ''}`; drawSearchResults(true); await sleep(0); }
    let text; try { text = await getBookText(f); } catch(e) { continue; }
    const lines = text.split(/\r?\n/); const head = {};
    for (let i = 0; i < lines.length && total < MAX; i++) {
      const L = lines[i]; const hm = L.match(/^\s*<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/i);
      if (hm) { const lv = +hm[1]; head[lv] = stripTags(hm[2]).trim(); for (let k = lv + 1; k <= 6; k++) delete head[k]; continue; }
      let plain = q.notes ? stripTags(L) : stripTags(L.replace(/<i class="footnote">[\s\S]*?<\/i>/g, '').replace(/<sup[\s\S]*?<\/sup>/g, ''));
      if (!plain.trim()) continue;
      const words = plain.split(/[^֐-׿a-zA-Z0-9"'׳״]+/).filter(Boolean); const nw = words.map(normW);
      let hitIdx = null, score = 0;
      if (isPar) {
        let sc = 0; const hits = new Set();
        for (let k = 0; k + 1 < nw.length; k++) if (parBig.has(looseW(nw[k]) + ' ' + looseW(nw[k + 1]))) { sc++; hits.add(k); hits.add(k + 1); }
        if (sc < 2) continue; hitIdx = [...hits]; score = sc;
      } else {
        const pos = terms.map(t => { const a = []; for (let k = 0; k < nw.length; k++) if (t.test(nw[k])) a.push(k); return a; });
        if (pos.some(a => !a.length)) continue;
        if (notT.length && nw.some(w => notT.some(t => t.test(w)))) continue;
        hitIdx = proximity(pos, q.dist, q.order); if (!hitIdx) continue;
      }
      total++;
      const lo = Math.max(0, Math.min(...hitIdx) - 12), hi = Math.min(words.length, Math.max(...hitIdx) + 13);
      const hs = new Set(hitIdx);
      const snip = (lo > 0 ? '… ' : '') + words.slice(lo, hi).map((w, k) => hs.has(lo + k) ? `<mark>${esc(w)}</mark>` : esc(w)).join(' ') + (hi < words.length ? ' …' : '');
      const ref = [2, 3, 4, 5].map(l => head[l]).filter(Boolean).join(' · ');
      const cat = categoryOf(f);
      if (!SRCH.groups.has(cat)) SRCH.groups.set(cat, new Map());
      const g = SRCH.groups.get(cat); if (!g.has(f.id)) g.set(f.id, []);
      g.get(f.id).push({ i, ref, snip, score, words: hitIdx.map(k => words[k]) });
    }
  }
  SRCH.running = false; if ($('#sGo')) $('#sGo').textContent = 'חפש!';
  SRCH.stat = `${total.toLocaleString()}${total >= MAX ? '+' : ''} תוצאות ב־${[...SRCH.groups.values()].reduce((a, g) => a + g.size, 0).toLocaleString()} חיבורים ב־${SRCH.groups.size} מאגרים · ${((performance.now() - t0) / 1000).toFixed(1)} שנ׳${skipped ? ` · האינדקס חסך קריאה של ${skipped.toLocaleString()} ספרים` : INDEX.ready ? '' : ' · (בניית אינדקס תאיץ מאוד את החיפוש)'}${SRCH.stop ? ' · נעצר' : ''}`;
  if ($('#sStat')) { $('#sStat').innerHTML = SRCH.stat + ` <button class="pbtn" id="sExpW">ייצוא לוורד</button> <button class="pbtn" id="sExpC">ייצוא לאקסל (CSV)</button>`; $('#sExpW').onclick = () => exportResults('doc'); $('#sExpC').onclick = () => exportResults('csv'); }
  drawSearchResults();
}
function proximity(pos, dist, order){
  // choose one position per term so that all lie within a window of dist words between neighbours
  const n = pos.length; if (n === 1) return [pos[0][0]];
  const best = { span: Infinity, pick: null };
  const rec = (i, picked) => {
    if (best.span === 0) return;
    if (i === n) { const mn = Math.min(...picked), mx = Math.max(...picked); const span = mx - mn - (n - 1); if (span <= dist * (n - 1) && span < best.span && new Set(picked).size === n) { best.span = span; best.pick = picked.slice(); } return; }
    for (const p of pos[i]) {
      if (order && i && p <= picked[i - 1]) continue;
      if (picked.length && Math.abs(p - picked[0]) > (dist + 1) * n) continue;
      picked.push(p); rec(i + 1, picked); picked.pop();
      if (pos[i].length > 30 && best.pick) break;
    }
  };
  rec(0, []);
  return best.pick;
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

/* =====================================================================
   תיקיית קליטה – קבצים שנכנסים לתיקייה נקלטים ומאונדקסים לבד
   ===================================================================== */
const WATCH = { timer: null, sig: new Map(), busy: false };
async function folderSig(handle, prefix, out){ for await (const [name, h] of handle.entries()) { if (name.startsWith('.') || name.startsWith('~$')) continue; if (h.kind === 'directory') await folderSig(h, prefix + '/' + name, out); else if (SUPPORTED.test(name) || /\.xlsx$/i.test(name)) { try { const f = await h.getFile(); out.push(prefix + '/' + name + '|' + f.size + '|' + f.lastModified); } catch(e) {} } } return out; }
async function watchTick(){
  if (WATCH.busy || !LIB.ready || INDEX.building) return;
  WATCH.busy = true;
  try {
    let changed = false;
    for (const r of LIB.roots) {
      if (!r.handle || !(S.watch || []).includes(r.name)) continue;
      const sig = (await folderSig(r.handle, r.name, [])).sort().join('\n');
      if (WATCH.sig.has(r.name) && WATCH.sig.get(r.name) !== sig) changed = true;
      WATCH.sig.set(r.name, sig);
    }
    if (changed) {
      const before = new Set(LIB.files.map(f => f.path));
      CACHE.clear(); await scanLibrary(); afterScanQuiet();
      const added = LIB.files.filter(f => f.supported && !before.has(f.path));
      toast(added.length ? `נקלטו ${added.length} ספרים חדשים: ${added.slice(0, 3).map(f => f.title).join(', ')}${added.length > 3 ? '…' : ''}` : 'הספרייה עודכנה', 5000);
      if (INDEX.ready || S.autoIndex) buildIndex(true);
      if (ST.bookId == null && location.hash.length < 2) renderHome();
    }
  } catch(e) { console.warn('watch', e); }
  WATCH.busy = false;
}
function startWatch(){
  clearInterval(WATCH.timer); WATCH.sig.clear();
  if (!(S.watch || []).length) return;
  watchTick(); WATCH.timer = setInterval(watchTick, Math.max(10, S.watchSec || 20) * 1000);
}

/* =====================================================================
   יישור מקור ותרגום בתוך כל משנה/פסקה (רווח ריק בצד שאין לו מקבילה)
   ===================================================================== */
function alignParagraphs(A, B){
  // A, B: arrays of {html, text, mtext}
  const tok = s => new Set(idxWords(s).map(w => looseW(normW(w))).filter(w => w.length > 1));
  const TA = A.map(x => tok(x.text)), TB = B.map(x => tok(x.text));
  const LA = A.map(x => x.text.length + 1), LB = B.map(x => x.text.length + 1);
  const R = (LA.reduce((a, b, i) => a + (A[i].mtext ? 0 : b), 0) + 1) / (LB.reduce((a, b, i) => a + (B[i].mtext ? 0 : b), 0) + 1);
  const union = (T, i, n) => { const u = new Set(); for (let k = i; k < i + n; k++) for (const w of T[k]) u.add(w); return u; };
  const sum = (L, i, n) => { let s = 0; for (let k = i; k < i + n; k++) s += L[k]; return s; };
  const score = (i, n, j, m) => {
    const ua = union(TA, i, n), ub = union(TB, j, m); let inter = 0; for (const w of ua) if (ub.has(w)) inter++;
    const lex = inter / Math.sqrt(Math.max(1, Math.min(ua.size, ub.size)));
    const r = (sum(LA, i, n) / sum(LB, j, m)) / R; const lp = -Math.abs(Math.log(r));
    let mt = 0; for (let k = i; k < i + n; k++) if (A[k].mtext) mt++; for (let k = j; k < j + m; k++) if (B[k].mtext) mt--;
    return lex * 2 + lp * 1.5 - Math.abs(mt) * 1.5 - (n + m - 2) * 0.08 + 0.5;
  };
  const GAP = -0.9;
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(-Infinity)), bk = Array.from({ length: n + 1 }, () => new Array(m + 1));
  dp[0][0] = 0;
  const moves = [[1, 0], [0, 1], [1, 1], [2, 2], [2, 3], [3, 2]]; for (let k = 2; k <= 7; k++) moves.push([k, 1], [1, k]);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (dp[i][j] === -Infinity) continue;
    for (const [a, b] of moves) {
      const i2 = i + a, j2 = j + b; if (i2 > n || j2 > m) continue;
      const s = dp[i][j] + (a === 0 || b === 0 ? GAP * (a + b) + (a ? (A[i].mtext ? 0.6 : 0) : (B[j].mtext ? 0.6 : 0)) : score(i, a, j, b));
      if (s > dp[i2][j2]) { dp[i2][j2] = s; bk[i2][j2] = [a, b]; }
    }
  }
  const rows = []; let i = n, j = m;
  while (i > 0 || j > 0) { const [a, b] = bk[i][j]; rows.push([A.slice(i - a, i), B.slice(j - b, j)]); i -= a; j -= b; }
  return rows.reverse();
}

/* =====================================================================
   כלים למהדיר: ערבית־יהודית באותיות ערביות, מחברת מחקר, ציטוט עם עמוד,
   ממיר תאריכים, גימטריה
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
function isJA(f){ return !!f && (/ערבית|ערבי|Peirush|arab/i.test(f.path) || f.ext === 'json'); }
function jaTransform(root){
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode);
  for (const n of nodes) { if (n.parentElement && n.parentElement.closest('.hw,.pg,.cn,th')) continue; n.nodeValue = ja2ar(n.nodeValue); }
}
/* printed page of the current place, for citations */
function pageOf(b, idx){ for (let i = idx; i >= 0; i--) { const m = String(b.E[i].html || '').match(/<span class="pg">\[עמ׳ ([^\]]+)\]<\/span>(?![\s\S]*<span class="pg">)/); if (m) return m[1]; } return null; }
function citeOf(f, b, idx){ const e = b.E[idx]; const ui = unitIndexOfEntry(b, idx); const u = b.units[ui]; const pg = pageOf(b, idx); return `${f.title}${u && u.title ? ', ' + u.title : ''}${e && e.ord && lineKey(b, e) ? ':' + heb(e.ord) : ''}${pg ? ', עמ׳ ' + pg : ''}`; }
/* research notebook */
function notebook(){ S.nb = S.nb || { cur: 'מחברת ראשית', books: { 'מחברת ראשית': [] } }; if (!S.nb.books[S.nb.cur]) S.nb.books[S.nb.cur] = []; return S.nb; }
function addClip(text, src){ const nb = notebook(); nb.books[nb.cur].push({ text, src, t: Date.now(), note: '' }); save(); toast('נוסף למחברת "' + nb.cur + '"'); }
function openNotebook(){
  const nb = notebook(); const clips = nb.books[nb.cur];
  const body = openPanel('📓 מחברת מחקר', `<div class="row"><select id="nbSel" style="flex:1">${Object.keys(nb.books).map(k => `<option ${k === nb.cur ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select><button class="pbtn" id="nbNew">מחברת חדשה</button></div>
   <div class="notice">סמנו טקסט בכל ספר ← לחיצה ימנית ← "📎 הוספה למחברת". כל קטע נשמר עם המקור המדויק (כולל עמוד הדפוס, אם יש). אפשר לכתוב הערה לכל קטע, לשנות סדר, ולייצא לוורד – המקורות יוצאים כהערות שוליים.</div>
   <div id="nbList">${clips.map((c, i) => `<div class="clip"><div class="clipsrc"><a data-go="${i}">${esc(c.src.cite)}</a><span><button class="pbtn" data-u="${i}">▲</button><button class="pbtn" data-d="${i}">▼</button><button class="pbtn" data-x="${i}">✕</button></span></div><div class="cliptxt">${esc(c.text)}</div><textarea data-n="${i}" placeholder="הערה / תרגום / ביאור…">${esc(c.note || '')}</textarea></div>`).join('') || '<div class="empty">המחברת ריקה</div>'}</div>
   <div class="row"><button class="pbtn pri" id="nbWord">ייצוא לוורד (עם הערות שוליים)</button><button class="pbtn" id="nbCopy">העתקת הכל</button><button class="pbtn" id="nbDel">מחיקת המחברת</button></div>`);
  $('#nbSel').onchange = e => { nb.cur = e.target.value; save(); openNotebook(); };
  $('#nbNew').onclick = () => { const n = prompt('שם המחברת (למשל: מהדורת תשובות הגאונים)'); if (n) { nb.books[n] = nb.books[n] || []; nb.cur = n; save(); openNotebook(); } };
  $$('[data-n]', body).forEach(t => t.oninput = () => { clips[+t.dataset.n].note = t.value; save(); });
  $$('[data-u]', body).forEach(b => b.onclick = () => { const i = +b.dataset.u; if (i > 0) { [clips[i - 1], clips[i]] = [clips[i], clips[i - 1]]; save(); openNotebook(); } });
  $$('[data-d]', body).forEach(b => b.onclick = () => { const i = +b.dataset.d; if (i < clips.length - 1) { [clips[i + 1], clips[i]] = [clips[i], clips[i + 1]]; save(); openNotebook(); } });
  $$('[data-x]', body).forEach(b => b.onclick = () => { clips.splice(+b.dataset.x, 1); save(); openNotebook(); });
  $$('[data-go]', body).forEach(a => a.onclick = () => { const c = clips[+a.dataset.go]; go({ p: c.src.p, u: c.src.u, k: c.src.k }); });
  $('#nbCopy').onclick = () => navigator.clipboard.writeText(clips.map(c => `${c.text} (${c.src.cite})${c.note ? '\n' + c.note : ''}`).join('\n\n')).then(() => toast('הועתק'));
  $('#nbDel').onclick = () => { if (Object.keys(nb.books).length > 1 && confirm('למחוק את המחברת "' + nb.cur + '"?')) { delete nb.books[nb.cur]; nb.cur = Object.keys(nb.books)[0]; save(); openNotebook(); } };
  $('#nbWord').onclick = () => {
    const fns = []; const paras = clips.map((c, i) => { fns.push(c.src.cite); return `<p style="text-align:justify">${esc(c.text)}<a style="mso-footnote-id:ftn${i + 1}" href="#_ftn${i + 1}" name="_ftnref${i + 1}"><span class="MsoFootnoteReference"><span style="mso-special-character:footnote">[${i + 1}]</span></span></a></p>${c.note ? `<p style="text-align:justify;color:#444">${esc(c.note)}</p>` : ''}`; });
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{font-family:David;font-size:13pt;direction:rtl}p{direction:rtl}</style></head><body dir="rtl"><h2>${esc(nb.cur)}</h2>${paras.join('')}<div style="mso-element:footnote-list"><hr align="right" width="33%">${fns.map((s, i) => `<div style="mso-element:footnote" id="ftn${i + 1}"><p class="MsoFootnoteText"><a style="mso-footnote-id:ftn${i + 1}" href="#_ftnref${i + 1}" name="_ftn${i + 1}"><span class="MsoFootnoteReference"><span style="mso-special-character:footnote">[${i + 1}]</span></span></a> ${esc(s)}.</p></div>`).join('')}</div></body></html>`;
    downloadBlob(html, nb.cur + '.doc', 'application/msword');
  };
}
/* calendar & gematria tools */
function hebYearToCE(am){ return am - 3760; }
function hijriToCE(h){ return Math.round(h * 0.970229 + 621.5643); }
function ceToHijri(ce){ return Math.round((ce - 621.5643) / 0.970229); }
function openTools(){
  const body = openPanel('🧮 כלים', `<h4>המרת שנים</h4>
   <div class="row"><label>שנה לבריאה</label><input id="tAM" type="number" placeholder="4750" style="width:90px"><label>או באותיות</label><input id="tAMh" placeholder='ד"תשנ' style="width:90px"></div>
   <div class="row"><label>שנה לספירה</label><input id="tCE" type="number" style="width:90px"></div>
   <div class="row"><label>שטרות (לסלבקוס)</label><input id="tSel" type="number" style="width:90px"></div>
   <div class="row"><label>שנת ההג׳רה</label><input id="tHij" type="number" style="width:90px"></div>
   <div class="notice" style="font-size:12px">השנה העברית מתחילה בסתיו, ולכן כל שנה עברית חופפת לשתי שנים לועזיות; שנות השטרות מתחילות בתשרי (לפי מנהג הגאונים); המרת ההג׳רה משוערת (שנת ירח) – הדיוק ±1.</div>
   <div id="tOut" class="notice"></div>
   <h4>גימטריה</h4><div class="row"><input id="tG" placeholder="מילה או מספר" style="flex:1"><span id="tGo" style="font-weight:bold"></span></div>
   <h4>ערבית־יהודית ← ערבית</h4><textarea id="tJA" style="width:100%;height:70px" placeholder="הדביקו טקסט בערבית־יהודית"></textarea><div id="tAR" class="notice" dir="rtl" style="font-size:18px;font-family:'Traditional Arabic','Arabic Typesetting','Segoe UI',serif"></div>`);
  const show = (am) => { if (!(am > 0)) { $('#tOut').textContent = ''; return; } const ce = hebYearToCE(am); $('#tOut').innerHTML = `שנת <b>${heb(am % 1000 || 1000)}</b> (${am}) לבריאה = <b>${ce - 1}/${ce}</b> לספירה · <b>${am - 3449}</b> לשטרות · כ־<b>${ceToHijri(ce - 1)}/${ceToHijri(ce)}</b> להג׳רה`; };
  $('#tAM').oninput = e => show(+e.target.value);
  $('#tAMh').oninput = e => { const t = e.target.value.replace(/["'׳״\s]/g, ''); let k = 0, s = t; if (/^[א-ט]/.test(t) && t.length >= 3 && gem(t.slice(1)) > 0) { k = gem(t[0]) * 1000; s = t.slice(1); } const g = gem(s); if (g > 0) show((k || 5000) + g); };
  $('#tCE').oninput = e => { const ce = +e.target.value; if (ce) show(ce + 3760); };
  $('#tSel').oninput = e => { const s = +e.target.value; if (s) show(s + 3449); };
  $('#tHij').oninput = e => { const h = +e.target.value; if (h) show(hijriToCE(h) + 3760); };
  $('#tG').oninput = e => { const v = e.target.value.trim(); if (/^\d+$/.test(v)) $('#tGo').textContent = heb(+v); else { let sum = 0; for (const ch of v) sum += HV[ch] || 0; $('#tGo').textContent = sum || ''; } };
  $('#tJA').oninput = e => { $('#tAR').textContent = ja2ar(e.target.value); };
}

/* =====================================================================
   מדריך לתוכנה
   ===================================================================== */
function renderGuide(){
  const sec = (id, t, h) => `<section id="g-${id}"><h2>${t}</h2>${h}</section>`;
  const toc = [['start','התחלה'],['lib','הספרייה והמאגרים'],['add','הוספת ספרים ותיקיית קליטה'],['read','קריאה ומקראות גדולות'],['par','מקור ותרגום'],['syn','כתבי יד וסינופסיס'],['cmp','השוואת נוסחים'],['search','חיפוש'],['editor','כלים למהדיר'],['nav','ניווט וקיצורים'],['set','הגדרות']];
  $('#view').innerHTML = `<div class="guide"><div class="ghead">${LOGO_IMG('64px')}<div><h1>מדריך לתוכנת אהלי קדם</h1><div>ספריית המקורות האישית – אופליין · <a href="${SITE}" target="_blank">${SITE.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></div></div></div>
  <nav class="gtoc">${toc.map(([i, t]) => `<a href="#" data-g="${i}">${t}</a>`).join('')}</nav>
  ${sec('start','התחלה',`<p>"אהלי קדם" היא תוכנה שרצה כולה מהמחשב שלכם, בלי אינטרנט. היא קוראת את הספרים ישירות מהתיקיות שלכם – בפורמט אוצריא (txt), Word (doc/docx), PDF עם טקסט, ODT ו־JSON של פרויקט פרידברג – ומציגה אותם עם מקראות גדולות, קישורים, השוואות וחיפוש.</p><ol><li>פתחו את הקובץ <b>אהלי קדם.html</b> ב־Edge או Chrome (או דרך קיצור הדרך שנוצר ב"התקנת אהלי קדם.bat").</li><li>בפעם הראשונה בחרו את תיקיית הספרים הראשית. בהמשך התוכנה זוכרת אותה ומבקשת רק אישור בלחיצה.</li><li>להוספת תיקיות נוספות: <b>⚙ ספרייה ← הוספת תיקייה</b>.</li></ol>`)}
  ${sec('lib','הספרייה והמאגרים',`<p>בצד ימין מופיעה רשימת הספרים. אפשר להציג אותה <b>לפי מאגרים</b> (תנ״ך, מפרשי המקרא, ספרות הגאונים, ערבית־יהודית, מילונים, ספרות מחקר…) או <b>לפי תיקיות</b> כפי שהן במחשב.</p><ul><li>כל ספר משויך אוטומטית למאגר לפי שם התיקייה שלו.</li><li>לשינוי שיוך: בתצוגת תיקיות – לחיצה ימנית על תיקייה או ספר ← בחירת מאגר. השיוך חל על כל מה שבתוך התיקייה.</li><li><b>ניהול מאגרים</b> (בכפתור שבראש הרשימה): שינוי סדר, הסתרה, הוספת מאגר חדש. הקבצים במחשב לא זזים.</li><li>תיבת הסינון שבראש הרשימה מוצאת ספר לפי חלק משמו.</li></ul>`)}
  ${sec('add','הוספת ספרים ותיקיית קליטה',`<ul><li><b>➕ הוספת ספרים</b> – בחירת קבצים או גרירה לחלון. אפשר לציין שהספר הוא פירוש על ספר אחר, או תרגום/מקור של ספר אחר.</li><li><b>תיקיית קליטה</b> (⚙ ספרייה): סמנו תיקייה כ"תיקיית קליטה". מעתה, כל קובץ שתעתיקו אליה (txt, Word, PDF…) נקלט לבד תוך כחצי דקה – נכנס לרשימה, משויך למאגר ומתווסף לאינדקס החיפוש, בלי שום פעולה נוספת (כל עוד התוכנה פתוחה; אם הייתה סגורה – בפתיחה הבאה).</li><li>ספר ששמו "X על Y", או שנמצא בתיקייה ששמה מתחיל ב"מפרשי"/"פרשני"/"תרגומים", מתחבר אוטומטית לספר Y.</li><li>חלוקה לפרקים: בקובצי txt בפורמט אוצריא – &lt;h2&gt;, &lt;h3&gt;. בקובצי Word/PDF/טקסט רגיל התוכנה מזהה לבד שורות כמו "מסכת שבת", "פרק ראשון", "משנה [א]" או "[א]".</li></ul>`)}
  ${sec('read','קריאה ומקראות גדולות',`<ul><li><b>▤ מקראות גדולות</b>: הפסוק/המשנה מוגדל למעלה, ומתחתיו כל המפרשים בשני טורים. ↑↓ מעבירים פסוק, ←→ פרק.</li><li><b>✔ מפרשים</b> – בחירת המפרשים המוצגים; <b>★ כל המפרשים</b> – כולם בלחיצה אחת; <b>＋ מפרשים נוספים לפסוק</b> – מי עוד מפרש את הפסוק הזה.</li><li>בכל תיבה: ⋮ (אודות, חיפוש במפרש, העתקה, תיקון קישור), מזעור, הרחבה, פתיחה במקום, הסרה.</li><li><b>▦ פרק</b> – כל הפרק עם טורי מפרשים; <b>☰ פסוק־פסוק</b>; <b>¶ טקסט</b> – הספר בלבד.</li><li>הפניות כמו "(בראשית א׳:ג׳)" הן קישורים; מעבר עכבר מציג את הפסוק.</li><li><b>📎 מצוטט ב…</b> – כל המקומות בספרייה שמפנים לפסוק (אחרי בניית אינדקס).</li></ul>`)}
  ${sec('par','מקור ותרגום',`<p>הכפתור <b>⇆ מקור ותרגום</b> מציג שני ספרים טור מול טור – למשל פירוש המשנה לרמב״ם בערבית ובתרגום העברי.</p><ul><li>הטקסטים מכוונים לפי המבנה (מסכת ← פרק ← משנה, או פרק ← פסוק), ובתוך כל משנה – פסקה מול פסקה. כשבצד אחד יש קטע שאין לו מקבילה (למשל נוסח המשנה המועתק רק בתרגום), נשאר מולו מקום ריק, כך שההמשך שוב מקביל.</li><li><b>אותיות ערביות</b> – הצגת הערבית־היהודית בכתב ערבי (לבדיקה במילונים ערביים).</li><li>את הספר המקביל בוחרים פעם אחת ("ספר מקביל אחר"); לפירוש המשנה לרמב״ם הזיווג אוטומטי.</li></ul>`)}
  ${sec('syn','כתבי יד וסינופסיס',`<p>אם תיקיית הסינופסיס של פרויקט פרידברג נמצאת בספרייה, הכפתור <b>📜 כ״י</b> מציג בבבלי ובמשנה תורה טבלה: כל שורה – כתב יד או דפוס, כל טור – מילה. כחול = כתיב אחר, אדום = מילה אחרת או תוספת, נקודה = חסר. "בחירת עדי נוסח" קובע אילו כתבי יד יוצגו.</p>`)}
  ${sec('cmp','השוואת נוסחים',`<p><b>⇄ השוואה</b> – שני נוסחים או שני מפרשים זה מול זה, וההבדלים מסומנים (מחוק = רק בימני, מודגש = רק בשמאלי). אפשר להתעלם מניקוד ומכתיב מלא/חסר.</p>`)}
  ${sec('search','חיפוש',`<ul><li><b>🔍 חיפוש</b> בסרגל העליון פותח את מסך החיפוש: <b>בסיסי</b> – מילים; <b>מתקדם</b> – כל מילה בנפרד עם חלופות (א | ב) ועם הגדרות: <b>ק</b>=קידומות (ו, ה, ב, כ, ל, מ, ש…), <b>מ</b>=מלא וחסר, <b>ס</b>=סיומות; "ללא המילים"; <b>מקבילות</b> – הדבקת קטע ומציאת ציטוטים ומקבילות שלו בכל הספרייה.</li><li>אפשר להשתמש ב־* (כל רצף אותיות) וב־? (אות אחת).</li><li>"מרחק מרבי" – כמה מילים מותר בין מילות החיפוש; "לפי הסדר" – רק בסדר שהוקלד.</li><li>"בחר מאגרים" – חיפוש רק במאגרים מסוימים. התוצאות מקובצות לפי מאגר וספר, עם "קפוץ לחיבור". ייצוא לוורד או לאקסל.</li><li><b>אינדקס</b> (⚙ ספרייה ← בניית אינדקס) מאיץ את החיפוש פי כמה וכמה. הוא מתעדכן לבד כשנוספים ספרים.</li></ul>`)}
  ${sec('editor','כלים למהדיר',`<ul><li><b>לחיצה ימנית על טקסט מסומן</b>: העתקה עם מקור (כולל עמוד הדפוס), העתקה לוורד, חיפוש בספרייה, חיפוש מקבילות, מילון, הדגשה בצבע, הערה אישית, <b>📎 הוספה למחברת</b>.</li><li><b>📓 מחברת מחקר</b> – אוסף קטעים עם מקורותיהם והערותיכם, בכמה מחברות נפרדות (למשל לכל מהדורה), עם ייצוא לוורד שבו המקורות הם הערות שוליים.</li><li><b>🧮 כלים</b> – המרת שנים (בריאה, ספירה, שטרות, הג׳רה), גימטריה, ותעתיק ערבית־יהודית לאותיות ערביות.</li></ul>`)}
  ${sec('nav','ניווט וקיצורים',`<ul><li>לשוניות (Ctrl+T, Ctrl+לחיצה), שורת מיקום לחיצה, ספר קודם/הבא, 🧭 ניווט מהיר (G), חזרה לספר הראשי (M), אחורה/קדימה (Alt+חצים), תיבת "מעבר למקום" (/) – למשל "בראשית יב ג", "בבלי ביצה ב.".</li><li>הכפתור <b>?</b> מציג את כל קיצורי המקלדת.</li></ul>`)}
  ${sec('set','הגדרות',`<p><b>Aא תצוגה</b>: גודל וגופן, ערכת צבעים (קלף/ספיה/לילה), ניקוד, טעמים, כינוי לשם השם, גופן רש״י, הערות שוליים, מספרי עמודים, יישור טקסט, מספר טורים במקראות גדולות ועוד. <b>⚙ ספרייה</b>: תיקיות, תיקיית קליטה, אינדקס, גיבוי הגדרות.</p><p>כל ההגדרות, הסימניות, ההערות והמחברות נשמרים במחשב שלכם. מומלץ לגבות מדי פעם ב"שמירת הגדרות לקובץ".</p>`)}
  <p style="text-align:center;margin-top:30px"><a href="${SITE}" target="_blank">🌐 לאתר אהלי קדם</a></p></div>`;
  $$('.gtoc a').forEach(a => a.onclick = ev => { ev.preventDefault(); $('#g-' + a.dataset.g).scrollIntoView({ block: 'start' }); });
}

/* =====================================================================
   נתונים: מחברים, תאריכים ומקומות (סדר הדורות) + נתוני הספרים של אוצריא
   ===================================================================== */
const COMM_DATES = [["תורה שלמה", 1895, 1983, "ישראל", "", "1895 – 1983, ישראל"], ["ר׳ שמואל בן חפני גאון", 953, 1013, "בבל", "", "? – 1013, בבל"], ["ר׳ חננאל", 980, 1057, "תוניסיה", "", "980 – 1057, תוניסיה"], ["רש״י", 1040, 1105, "צרפת", "", "1040 – 1105, צרפת"], ["ר׳ יוסף קרא הגהות על פירוש רש״י", 1050, 1130, "צרפת", "", "1050 בערך – 1130 בערך, צרפת"], ["ר׳ יוסף קרא", 1050, 1130, "צרפת", "", "1050 בערך – 1130 בערך, צרפת"], ["רשב״ם", 1085, 1174, "צרפת", "", "1085 בערך – 1174 בערך, צרפת"], ["דייקות לרשב״ם", 1085, 1174, "צרפת", "", "1085 בערך – 1174 בערך, צרפת"], ["רשב״ם המשוחזר", 1085, 1174, "צרפת", "", "1085 בערך – 1174 בערך, צרפת"], ["מיוחס לרשב״ם", 1100, 1200, "צרפת", "", "המאה הי״ב, צרפת"], ["אבן עזרא פירוש ראשון", 1140, 1145, "איטליה", "", "1140 – 1145, איטליה"], ["אבן עזרא פירוש שני", 1153, 1157, "צרפת", "", "1153 – 1157, צרפת"], ["אבן עזרא דקדוק המלים", 1092, 1167, "צרפת", "", "1092 – 1167, צרפת"], ["אבן עזרא", 1092, 1167, "אנדלוסיה, איטליה, צרפת", "", "1092 – 1167, אנדלוסיה, איטליה, צרפת"], ["ר׳ יוסף בכור שור", 1100, 1200, "צרפת", "", "המאה הי״ב, צרפת"], ["ר׳ אברהם בן הרמב״ם", 1186, 1237, "מצרים", "", "1186 – 1237, מצרים"], ["רמב״ן", 1194, 1270, "ספרד הנוצרית", "", "1194 בערך – 1270 בערך, ספרד הנוצרית"], ["שד״ל", 1800, 1865, "איטליה", "", "1800 – 1865, איטליה"], ["שד״ל תרגום", 1800, 1865, "איטליה", "", "1800 – 1865, איטליה"], ["ר׳ דוד צבי הופמן", 1843, 1921, "גרמניה", "", "1843 – 1921, גרמניה"], ["ר׳ סעדיה גאון פירוש", 882, 942, "בבל", "", "882 – 942, בבל"], ["ר׳ סעדיה גאון תפסיר", 882, 942, "בבל", "", "882 – 942, בבל"], ["ר׳ סעדיה גאון", 882, 942, "בבל", "", "882 – 942, בבל"], ["ר׳ אליעזר מבלגנצי", 1100, 1200, "צרפת", "", "המאה הי״ב, צרפת"], ["מאירי", 1249, 1315, "פרובנס", "", "1249 – 1315, פרובנס"], ["ספורנו", 1470, 1550, "איטליה", "", "1470 בערך – 1550 בערך, איטליה"], ["שיעורי ר׳ עובדיה ספורנו", 1470, 1550, "איטליה", "", "1470 בערך – 1550 בערך, איטליה"], ["ליקוטי ספורנו", 1470, 1550, "איטליה", "", "1470 בערך – 1550 בערך, איטליה"], ["מלבי״ם", 1809, 1879, "רומניה", "", "1809 – 1879, רומניה"], ["הואיל משה", 1821, 1898, "איטליה", "", "1821 – 1898, איטליה"], ["בראשית רבה", 400, 500, "ישראל", "מדרשים", "המאה הה׳, ישראל"], ["תנחומא", 600, 700, "ישראל", "מדרשים", "המאה הז׳, ישראל"], ["בראשית רבתי", 1000, 1100, "", "מדרשים", "המאה הי״א"], ["מדרש אגדה", 1100, 1200, "", "מדרשים", "המאה הי״ב"], ["ילקוט שמעוני", 1200, 1300, "אשכנז", "מדרשים", "המאה הי״ג, אשכנז"], ["מדרש תהלים", 900, 1000, "", "מדרשים", "המאה הי׳"], ["זוהר", 1200, 1300, "", "מדרשים", "המאה הי״ג"], ["תורת הגאונים", 600, 1100, "בבל", "מדרשים", "המאה הז׳–י״א, בבל"], ["תרגום אונקלוס", 100, 200, "", "תרגומים", "המאה הב׳"], ["פרשגן", 1942, 2016, "ישראל", "תרגומים", "1942 – 2016, ישראל"], ["תרגום ירושלמי (ניאופיטי)", 0, 200, "ישראל", "תרגומים", "המאה הא׳–ב׳, ישראל"], ["תרגום ירושלמי (יונתן)", 600, 700, "ישראל", "תרגומים", "המאה הז׳, ישראל"], ["תרגום ירושלמי (קטעים)", 600, 700, "ישראל", "תרגומים", "המאה הז׳, ישראל"], ["תרגום יונתן", 600, 700, "ישראל", "תרגומים", "המאה הז׳, ישראל"], ["תוספתות תרגום", 200, 700, "ישראל", "תרגומים", "המאה הג׳–ז׳, ישראל"], ["תרגום כתובים", null, null, "ישראל", "תרגומים", "ישראל"], ["תרגום השבעים", -300, -200, "מצרים", "תרגומים", "המאה הג׳ לפנה״ס, מצרים"], ["פשיטתא", 100, 200, "", "תרגומים", "המאה הב׳"], ["הנוסח השומרוני", -200, -100, "", "תרגומים", "המאה הב׳ לפנה״ס"], ["נוה שלום", 1872, 1952, "תימן", "גאונים", "1872 – 1952, תימן"], ["הערות הרב קאפח על תפסיר רס״ג", 1917, 2000, "ישראל", "גאונים", "1917 – 2000, ישראל"], ["הלכות גדולות", 800, 900, "בבל", "גאונים", "המאה הט׳, בבל"], ["ליקוט מר׳ יונה אבן ג׳נאח", 990, 1055, "ארצות האסלאם", "ראשונים", "990 – 1055, ארצות האסלאם"], ["ר׳ יונה אבן ג׳נאח", 990, 1055, "אנדלוסיה", "ראשונים", "990 – 1055, אנדלוסיה"], ["ר׳ משה אבן ג׳יקטילה", 1000, 1100, "אנדלוסיה", "ראשונים", "המאה הי״א, אנדלוסיה"], ["ר׳ יהודה אבן בלעם", 1000, 1100, "אנדלוסיה", "ראשונים", "המאה הי״א, אנדלוסיה"], ["לקח טוב", 1000, 1200, "יוון", "ראשונים", "המאה הי״א–י״ב, יוון"], ["שכל טוב", 1100, 1200, "איטליה", "ראשונים", "המאה הי״ב, איטליה"], ["ליקוט מכתבי רמב״ם", 1138, 1204, "ארצות האסלאם", "ראשונים", "1138 – 1204, ארצות האסלאם"], ["רמב״ם ליקוט", 1138, 1204, "ארצות האסלאם", "ראשונים", "1138 – 1204, ארצות האסלאם"], ["ליקוט מחכמי צרפת", 1100, 1300, "צרפת", "ראשונים", "המאה הי״ב–י״ג, צרפת"], ["פירוש מחכמי צרפת", 1100, 1300, "צרפת", "ראשונים", "המאה הי״ב–י״ג, צרפת"], ["ר׳ יהודה החסיד", 1150, 1217, "אשכנז", "ראשונים", "1150 – 1217, אשכנז"], ["רד״ק", 1160, 1235, "פרובנס", "ראשונים", "1160 – 1235, פרובנס"], ["רי״ד", 1165, 1240, "איטליה", "ראשונים", "1165 – 1240, איטליה"], ["חזקוני", 1100, 1300, "צרפת", "ראשונים", "המאה הי״ב–י״ג, צרפת"], ["פענח רזא", 1200, 1300, "צרפת", "ראשונים", "המאה הי״ג, צרפת"], ["קיצור פענח רזא", 1500, 1600, "בוהמיה", "ראשונים", "המאה הט״ז, בוהמיה"], ["ר׳ בחיי", 1255, 1340, "ספרד הנוצרית", "ראשונים", "1255 – 1340, ספרד הנוצרית"], ["מנחת יהודה", 1200, 1400, "צרפת", "ראשונים", "המאה הי״ג–י״ד, צרפת"], ["הדר זקנים", 1200, 1400, "צרפת", "ראשונים", "המאה הי״ג–י״ד, צרפת"], ["דעת זקנים", 1200, 1400, "צרפת", "ראשונים", "המאה הי״ג–י״ד, צרפת"], ["מיוחס לרא״ש", 1200, 1400, "צרפת", "ראשונים", "המאה הי״ג–י״ד, צרפת"], ["טור", 1275, 1340, "ספרד הנוצרית", "ראשונים", "1275 – 1340, ספרד הנוצרית"], ["מושב זקנים", 1300, 1400, "אשכנז", "ראשונים", "המאה הי״ד, אשכנז"], ["ר׳ יוסף אבן כספי", 1280, 1340, "פרובנס", "ראשונים", "1280 – 1340, פרובנס"], ["רלב״ג", 1288, 1344, "פרובנס", "ראשונים", "1288 – 1344, פרובנס"], ["ר״ן", 1320, 1376, "ספרד הנוצרית", "ראשונים", "1320 – 1376, ספרד הנוצרית"], ["ר׳ מנחם ציוני", 1300, 1400, "אשכנז", "ראשונים", "המאה הי״ד, אשכנז"], ["עקדת יצחק", 1420, 1494, "ספרד הנוצרית", "ראשונים", "1420 – 1494, ספרד הנוצרית"], ["ר׳ אליהו מזרחי", 1435, 1526, "ביזנטיון", "ראשונים", "1435 – 1526, ביזנטיון"], ["אברבנאל", 1437, 1508, "ספרד הנוצרית", "ראשונים", "1437 – 1508, ספרד הנוצרית"], ["צרור המור", 1440, 1508, "ספרד הנוצרית", "ראשונים", "1440 – 1508, ספרד הנוצרית"], ["ר׳ אלעזר הרוקח", 1165, 1230, "אשכנז", "ראשונים", "1165 – 1230, אשכנז"], ["ר׳ ברכיה הנקדן", 1100, 1300, "אנגליה", "ראשונים", "המאה הי״ב–י״ג, אנגליה"], ["ר׳ יוסף קמחי", 1105, 1170, "פרובנס", "ראשונים", "1105 – 1170, פרובנס"], ["ר׳ משה קמחי", 1100, 1200, "פרובנס", "ראשונים", "המאה הי״ב, פרובנס"], ["ר׳ זרחיה בן יצחק בן שאלתיאל", 1200, 1300, "ספרד", "ראשונים", "המאה הי״ג, ספרד"], ["ר׳ תנחום הירושלמי", 1220, 1291, "ארצות האסלאם", "ראשונים", "1220 – 1291, ארצות האסלאם"], ["ר׳ יוסף נחמיאש", 1300, 1400, "ספרד הנוצרית", "ראשונים", "המאה הי״ד, ספרד הנוצרית"], ["עמנואל הרומי", 1261, 1335, "איטליה", "ראשונים", "1261 – 1335, איטליה"], ["ר׳ בנימין ב״ר יהודה", 1300, 1400, "איטליה", "ראשונים", "המאה הי״ד, איטליה"], ["ר׳ דוד ב״ר יהושע הנגיד", 1335, 1415, "מצרים", "ראשונים", "1335 – 1415, מצרים"], ["ר׳ יוסף אבן שושן", 1300, 1400, "ספרד", "ראשונים", "המאה הי״ד, ספרד"], ["ר׳ אברהם בר שלמה", 1400, 1500, "תימן", "ראשונים", "המאה הט״ו, תימן"], ["ר׳ יצחק אבן גיאת", 1038, 1089, "אנדלוסיה", "ראשונים", "1038 – 1089, אנדלוסיה"], ["מאירי", 1249, 1315, "פרובנס", "ראשונים", "1249 – 1315, פרובנס"], ["ספר הנר", 1120, 1195, "ארצות האסלאם", "ראשונים", "1120 – 1195, ארצות האסלאם"], ["ר״י מלוניל", 1130, 1215, "פרובנס", "ראשונים", "1130 – 1215, פרובנס"], ["ההשלמה", 1175, 1250, "פרובנס", "ראשונים", "1175 – 1250, פרובנס"], ["רשב״א", 1235, 1310, "ספרד הנוצרית", "ראשונים", "1235 – 1310, ספרד הנוצרית"], ["תוספות", 1100, 1300, "צרפת", "ראשונים", "המאה הי״ב–י״ג, צרפת"], ["רי״ף", 1013, 1103, "ארצות האסלאם", "ראשונים", "1013 – 1103, ארצות האסלאם"], ["ר׳ אברהם סבע", 1440, 1508, "ספרד הנוצרית", "ראשונים", "1440 – 1508, ספרד הנוצרית"], ["ר׳ מאיר עראמה", 1460, 1545, "ספרד", "ראשונים", "1460 – 1545, ספרד"], ["ר׳ חננאל", 980, 1057, "תוניסיה", "ראשונים", "980 – 1057, תוניסיה"], ["ר׳ עובדיה מברטנורא", 1450, 1510, "איטליה", "ראשונים", "1450 – 1510, איטליה"], ["פירוש המשנה לרמב״ם", 1138, 1204, "ארצות האסלאם", "ראשונים", "1138 – 1204, ארצות האסלאם"], ["רמב״ם", 1138, 1204, "ארצות האסלאם", "ראשונים", "1138 – 1204, ארצות האסלאם"], ["תולדות אהרן", 1400, 1600, "איטליה", "אחרונים", "המאה הט״ו–ט״ז, איטליה"], ["תולדות יצחק", 1458, 1535, "טורקיה", "אחרונים", "1458 – 1535, טורקיה"], ["ר׳ משה אלשיך", 1508, 1593, "טורקיה", "אחרונים", "1508 – 1593, טורקיה"], ["מעשי ה׳", 1513, 1586, "פולין", "אחרונים", "1513 – 1586, פולין"], ["ר׳ אליעזר אשכנזי", 1513, 1586, "פולין", "אחרונים", "1513 – 1586, פולין"], ["גור אריה", 1520, 1609, "בוהמיה", "אחרונים", "1520 – 1609, בוהמיה"], ["מהר״ל", 1520, 1609, "בוהמיה", "אחרונים", "1520 – 1609, בוהמיה"], ["כלי יקר", 1550, 1619, "פולין", "אחרונים", "1550 בערך – 1619, פולין"], ["מנחת שי", 1560, 1626, "איטליה", "אחרונים", "1560 בערך – 1626 בערך, איטליה"], ["שפתי חכמים", 1641, 1718, "פולין", "אחרונים", "1641 – 1718, פולין"], ["מלאכת מחשבת", 1663, 1711, "איטליה", "אחרונים", "1663 – 1711, איטליה"], ["אור החיים", 1696, 1743, "ישראל", "אחרונים", "1696 – 1743, ישראל"], ["הגאון מוילנא (הגר״א)", 1720, 1797, "ליטא", "אחרונים", "1720 – 1797, ליטא"], ["ר׳ אברהם בן הגר״א", 1765, 1808, "ליטא", "אחרונים", "1765 – 1808, ליטא"], ["ר׳ נ״ה וויזל", 1725, 1805, "גרמניה", "אחרונים", "1725 – 1805, גרמניה"], ["הרכסים לבקעה", 1743, 1836, "גרמניה", "אחרונים", "1743 – 1836, גרמניה"], ["הכורם", 1764, 1845, "גרמניה", "אחרונים", "1764 – 1845, גרמניה"], ["המעמר", 1778, 1854, "גרמניה", "אחרונים", "1778 – 1854, גרמניה"], ["באור", 1729, 1786, "גרמניה", "אחרונים", "1729 – 1786, גרמניה"], ["ר׳ י״ש ריגייו", 1784, 1855, "איטליה", "אחרונים", "1784 – 1855, איטליה"], ["הכתב והקבלה", 1785, 1865, "גרמניה", "אחרונים", "1785 – 1865, גרמניה"], ["רש״ר הירש", 1808, 1888, "גרמניה", "אחרונים", "1808 – 1888, גרמניה"], ["נצי״ב", 1816, 1893, "ליטא", "אחרונים", "1816 – 1893, ליטא"], ["אם למקרא", 1823, 1900, "איטליה", "אחרונים", "1823 – 1900, איטליה"], ["משך חכמה", 1843, 1926, "ליטא", "אחרונים", "1843 – 1926, ליטא"], ["תורה תמימה", 1860, 1941, "ליטא", "אחרונים", "1860 – 1941, ליטא"], ["חומש מסורת הרב", 1903, 1993, "ארצות הברית", "אחרונים", "1903 – 1993, ארצות הברית"], ["פשט ועומק במקרא", 2000, 2100, "ישראל", "אחרונים", "המאה הכ״א, ישראל"], ["מקראות שלובות", 2000, 2100, "ישראל", "אחרונים", "המאה הכ״א, ישראל"], ["מצודות", 1753, 1782, "פולין", "אחרונים", "1753 – 1782, פולין"], ["מצודת ציון", 1753, 1782, "פולין", "אחרונים", "1753 – 1782, פולין"], ["מצודת דוד", 1753, 1782, "פולין", "אחרונים", "1753 – 1782, פולין"], ["קדושת לוי", 1740, 1809, "פולין", "אחרונים", "1740 – 1809, פולין"], ["שפת אמת", 1847, 1905, "פולין", "אחרונים", "1847 – 1905, פולין"], ["אהבת יונתן", 1690, 1764, "גרמניה", "אחרונים", "1690 – 1764, גרמניה"], ["שיעורי הרב אלחנן סמט", 2000, 2100, "ישראל", "אחרונים", "המאה הכ״א, ישראל"], ["תוספות יום טוב", 1579, 1654, "פולין", "אחרונים", "1579 – 1654, פולין"], ["מלאכת שלמה", 1567, 1624, "ישראל", "אחרונים", "1567 – 1624, ישראל"], ["תפארת ישראל", 1782, 1860, "גרמניה", "אחרונים", "1782 – 1860, גרמניה"], ["משנת ארץ ישראל", 2000, 2100, "ישראל", "אחרונים", "המאה הכ״א, ישראל"], ["עין משפט נר מצוה", 1500, 1600, "איטליה", "אחרונים", "המאה הט״ז, איטליה"], ["מהרש״ל", 1510, 1573, "פולין", "אחרונים", "1510 – 1573, פולין"], ["מהרש״א", 1555, 1632, "פולין", "אחרונים", "1555 – 1632, פולין"], ["מהר״ם מלובלין", 1558, 1616, "פולין", "אחרונים", "1558 בערך – 1616, פולין"], ["פני יהושע", 1680, 1756, "", "אחרונים", "1680 – 1756"], ["חתם סופר", 1762, 1839, "בוהמיה", "אחרונים", "1762 – 1839, בוהמיה"], ["ביאור שטיינזלץ", 1937, 2020, "ישראל", "אחרונים", "1937 – 2020, ישראל"], ["קובץ שיטות קמאי", 2000, 2100, "ישראל", "אחרונים", "המאה הכ״א, ישראל"], ["אבני התרגום", 2000, 2100, "ישראל", "אחרונים", "המאה הכ״א, ישראל"], ["תורה תמימה – הרב שמואל נבון", 2000, 2100, "ישראל", "אחרונים", "המאה הכ״א, ישראל"], ["רב שרירא גאון", 906, 1006, "בבל", "גאונים", "906 – 1006, בבל"], ["רב האי גאון", 939, 1038, "בבל", "גאונים", "939 – 1038, בבל"], ["רב נסים גאון", 990, 1062, "תוניסיה", "גאונים", "990 – 1062, תוניסיה"], ["רב עמרם גאון", 815, 875, "בבל", "גאונים", "? – 875, בבל"], ["רב נטרונאי גאון", 800, 900, "בבל", "גאונים", "המאה הט׳, בבל"], ["רב יהודאי גאון", 700, 800, "בבל", "גאונים", "המאה הח׳, בבל"], ["רב אחאי משבחא", 700, 800, "בבל", "גאונים", "המאה הח׳, בבל"], ["שאילתות", 700, 800, "בבל", "גאונים", "המאה הח׳, בבל"], ["בה״ג", 800, 900, "בבל", "גאונים", "המאה הט׳, בבל"], ["רב שמואל בן עלי", 1100, 1200, "בבל", "גאונים", "המאה הי״ב, בבל"], ["רב נתן אב הישיבה", 1000, 1100, "ארץ ישראל", "גאונים", "המאה הי״א, ארץ ישראל"], ["רב חפץ בן יצליח", 900, 1000, "בבל", "גאונים", "המאה הי׳, בבל"], ["רב דוד אלמקמץ", 800, 1000, "ארצות האסלאם", "גאונים", "המאה הט׳–י׳, ארצות האסלאם"], ["רב יהודה אבן קריש", 800, 1000, "צפון אפריקה", "גאונים", "המאה הט׳–י׳, צפון אפריקה"], ["ר״י מיגש", 1077, 1141, "אנדלוסיה", "ראשונים", "1077 – 1141, אנדלוסיה"], ["ר׳ יוסף אבן עקנין", 1150, 1220, "צפון אפריקה", "ראשונים", "1150 – 1220, צפון אפריקה"], ["ר׳ יהודה הלוי", 1075, 1141, "אנדלוסיה", "ראשונים", "1075 – 1141, אנדלוסיה"], ["ר׳ בחיי אבן פקודה", 1000, 1100, "אנדלוסיה", "ראשונים", "המאה הי״א, אנדלוסיה"], ["ר׳ יהודה חיוג׳", 945, 1000, "אנדלוסיה", "ראשונים", "945 – 1000, אנדלוסיה"], ["דונש בן לברט", 920, 990, "אנדלוסיה", "ראשונים", "920 – 990, אנדלוסיה"], ["מנחם בן סרוק", 920, 970, "אנדלוסיה", "ראשונים", "920 – 970, אנדלוסיה"], ["ר׳ משה אבן עזרא", 1055, 1138, "אנדלוסיה", "ראשונים", "1055 – 1138, אנדלוסיה"], ["ר׳ דוד הנגיד", 1222, 1300, "מצרים", "ראשונים", "1222 – 1300, מצרים"], ["ר׳ עובדיה מימוני", 1228, 1265, "מצרים", "ראשונים", "1228 – 1265, מצרים"], ["ר׳ יהושע הנגיד", 1310, 1355, "מצרים", "ראשונים", "1310 – 1355, מצרים"], ["ר׳ נתנאל בן ישעיה", 1300, 1400, "תימן", "ראשונים", "המאה הי״ד, תימן"], ["ר׳ סעדיה בן דוד", 1400, 1500, "תימן", "ראשונים", "המאה הט״ו, תימן"], ["ר׳ נתנאל בן פיומי", 1100, 1200, "תימן", "ראשונים", "המאה הי״ב, תימן"], ["ר׳ זכריה אגמתי", 1100, 1200, "צפון אפריקה", "ראשונים", "המאה הי״ב, צפון אפריקה"], ["ר׳ יהודה אלחריזי", 1165, 1225, "ספרד", "ראשונים", "1165 – 1225, ספרד"], ["ר׳ יהודה אבן תבון", 1120, 1190, "פרובנס", "ראשונים", "1120 – 1190, פרובנס"], ["ר׳ שמואל אבן תבון", 1150, 1230, "פרובנס", "ראשונים", "1150 – 1230, פרובנס"], ["ר׳ אברהם אבן דאוד", 1110, 1180, "אנדלוסיה", "ראשונים", "1110 – 1180, אנדלוסיה"], ["ר׳ משה בן חנוך", 900, 1000, "אנדלוסיה", "ראשונים", "המאה הי׳, אנדלוסיה"], ["ר׳ שמואל הנגיד", 993, 1056, "אנדלוסיה", "ראשונים", "993 – 1056, אנדלוסיה"], ["ר׳ שלמה אבן גבירול", 1021, 1058, "אנדלוסיה", "ראשונים", "1021 – 1058, אנדלוסיה"], ["ר׳ יצחק אלפסי", 1013, 1103, "ארצות האסלאם", "ראשונים", "1013 – 1103, ארצות האסלאם"]];
const OTZ_B64 = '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';
const META = { ready: false, byTitle: new Map(), list: [] };
async function loadMeta(){
  try {
    const bin = Uint8Array.from(atob(OTZ_B64), c => c.charCodeAt(0));
    const txt = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    META.list = JSON.parse(txt).map(r => ({ title: r[0], author: r[1], year: r[2], compPlace: r[3], pubPlace: r[4], pubDate: r[5], desc: r[6] }));
    for (const m of META.list) { const k = norm(m.title); if (!META.byTitle.has(k)) META.byTitle.set(k, m); }
    META.ready = true;
  } catch(e) { console.warn('meta', e); }
}
function metaFor(f){
  if (!META.ready) return null;
  if (f._meta !== undefined) return f._meta;
  let m = null;
  if (f.target != null) { const t = LIB.files[f.target]; const lab = (f.label || '').replace(/\s*[–(].*$/, ''); if (t) m = META.byTitle.get(norm(lab + ' על ' + t.title)) || META.byTitle.get(norm(lab + ' ' + t.title)); }
  else if (!(typeof TANAKH_N !== 'undefined' && (TANAKH_N.has(norm(f.title)) || TANAKH_N.has(norm(f.name))))) m = META.byTitle.get(norm(f.title)) || META.byTitle.get(norm(f.name));
  return (f._meta = m || null);
}
const stripRav = s => norm(s).replace(/^(ר|רבי|רבינו|רבנו|רב|מהר|הרב)\s+/, '').trim();
const CD = COMM_DATES.map(([name, y1, y2, place, group, text]) => ({ name, y1, y2, place, group, text, k: stripRav(name) }));
const CD_BY = new Map(); for (const c of CD) if (!CD_BY.has(c.k)) CD_BY.set(c.k, c);
const ALIAS_AUTH = { 'רסג': 'סעדיה גאון', 'רבינו חננאל': 'חננאל', 'רשבח': 'שמואל בנ חפני גאונ', 'ראבמ': 'אברהמ בנ הרמבמ', 'ראבש': 'אברהמ בנ שלמה', 'ריבג': 'יונה אבנ גנאח', 'ריהל': 'יהודה הלוי', 'רמבע': 'משה אבנ עזרא', 'רזה': 'זכריה הרופא', 'ריצ גיאת': 'יצחק אבנ גיאת', 'רבנו חננאל': 'חננאל' };
function dateInfo(f){
  if (!f) return null;
  if (f._date !== undefined) return f._date;
  let r = null;
  const tryK = s => { if (!s) return null; let k = stripRav(s); k = ALIAS_AUTH[k] ? norm(ALIAS_AUTH[k]) : k; if (CD_BY.has(k)) return CD_BY.get(k); for (let n = k.split(' ').length - 1; n >= 1; n--) { const sub = k.split(' ').slice(0, n).join(' '); if (CD_BY.has(sub) && sub.length > 2) return CD_BY.get(sub); } return null; };
  r = tryK(f.label) || tryK((f.label || '').replace(/\s*[–(·].*$/, '')) || tryK(f.dirs[f.commRoot + 1]);
  // Friedberg corpus file names: "מחבר - שם"
  if (!r) { const m = f.name.match(/^(.+?)\s+-\s+/); if (m) r = tryK(m[1]); }
  if (!r && META.ready) {
    const m = metaFor(f);
    if (m && m.year) r = { y1: m.year, y2: m.year, place: m.compPlace || '', group: '', text: `${m.year}${m.compPlace ? ', ' + m.compPlace : ''}`, author: m.author };
    else if (m && m.author) r = tryK(m.author);
  }
  return (f._date = r);
}
function eraOf(d, f){
  if (f && (f.role === 'trans' || /תרגום/.test(f.label || ''))) return 'תרגומים';
  if (d && d.group) return d.group;
  if (f && /מדרש|רבה|תנחומא|ילקוט/.test(f.label || '')) return 'מדרשים';
  if (!d || d.y1 == null) return 'שונות';
  const y = d.y1;
  if (y < 600) return 'תקופת חז״ל'; if (y < 1040) return 'גאונים'; if (y < 1500) return 'ראשונים'; if (y < 1900) return 'אחרונים'; return 'מחברי זמננו';
}
const ERA_ORDER = ['נוסחים','תרגומים','תקופת חז״ל','מדרשים','גאונים','ראשונים','אחרונים','מחברי זמננו','שונות'];
function chronoKey(f){ if (f.role === 'version') return -9999; const d = dateInfo(f); const e = ERA_ORDER.indexOf(eraOf(d, f)); return (e < 0 ? 8 : e) * 100000 + (d && d.y1 != null ? d.y1 + 5000 : 99999); }
function dateBadge(f){ const d = dateInfo(f); return d ? `<small class="dbadge">(${esc(d.text)})</small>` : ''; }

/* =====================================================================
   ספרייה שלמה, איתור ספר (כותר / מחבר), סרגל צד
   ===================================================================== */
function authorOf(f){
  if (f._author !== undefined) return f._author;
  let a = '';
  const m = f.name.match(/^(.+?)\s+-\s+/); if (m) a = m[1];
  if (!a) { const x = metaFor(f); if (x && x.author) a = x.author; }
  if (!a && f.target != null && f.label) a = f.label.replace(/\s*[–(·].*$/, '');
  if (!a) { const d = dateInfo(f); if (d && d.author) a = d.author; }
  return (f._author = a);
}
function renderLibPage(){
  const cats = catOrder().filter(c => !c.hidden);
  const by = new Map(); for (const f of LIB.files) if (f.supported) { const c = categoryOf(f); if (!by.has(c)) by.set(c, []); by.get(c).push(f); }
  $('#view').innerHTML = `<div class="libpage"><div class="lphead"><h2>📚 הספרייה השלמה</h2><input id="lpq" placeholder="סינון לפי שם ספר או מחבר…" class="sbig" style="min-width:320px"><label class="chk"><input type="checkbox" id="lpBase" ${S.lpBase ? 'checked' : ''}> ספרי יסוד בלבד (בלי פירושים)</label></div>
   <nav class="gtoc">${cats.filter(c => by.has(c.name)).map(c => `<a href="#" data-c="${esc(c.name)}">${esc(c.name)} <small>${by.get(c.name).length}</small></a>`).join('')}</nav><div id="lpb"></div></div>`;
  const draw = () => {
    const q = norm($('#lpq').value || ''); const base = $('#lpBase').checked; S.lpBase = base; save();
    $('#lpb').innerHTML = cats.filter(c => by.has(c.name)).map(c => {
      let fs = by.get(c.name).filter(f => (!base || f.target == null) && (!q || norm(f.title + ' ' + f.name + ' ' + authorOf(f)).includes(q)));
      if (!fs.length) return '';
      const sub = new Map(); for (const f of fs) { const s = f.dirs[f.dirs.length - 1] || ''; if (!sub.has(s)) sub.set(s, []); sub.get(s).push(f); }
      return `<section id="lpc-${esc(c.name)}" class="lpcat"><h3>${esc(c.name)} <small>(${fs.length})</small></h3>${[...sub].sort((a, b) => a[0].localeCompare(b[0], 'he')).map(([s, arr]) => `<div class="lpsub"><div class="lpsubh">${esc(s)}</div><div class="lpgrid">${arr.sort((a, b) => a.name.localeCompare(b.name, 'he', { numeric: true })).slice(0, 400).map(f => { const d = dateInfo(f); const a = authorOf(f); return `<a class="lpbook" data-p="${esc(f.path)}" title="${esc(f.path)}"><b>${esc(f.title)}</b>${a ? `<span>${esc(a)}</span>` : ''}${d ? `<span class="dbadge">${esc(d.text)}</span>` : ''}</a>`; }).join('')}${arr.length > 400 ? `<span class="empty">ועוד ${arr.length - 400}…</span>` : ''}</div></div>`).join('')}</section>`;
    }).join('') || '<div class="empty">לא נמצא</div>';
    $$('.lpbook').forEach(a => a.onclick = ev => { const prm = { p: a.dataset.p }; (ev.ctrlKey || ev.metaKey) ? openInNewTab(prm) : go(prm); });
  };
  $('#lpq').oninput = () => { clearTimeout(draw._t); draw._t = setTimeout(draw, 200); }; $('#lpBase').onchange = draw;
  $$('.gtoc a').forEach(a => a.onclick = ev => { ev.preventDefault(); const el = document.getElementById('lpc-' + a.dataset.c); if (el) el.scrollIntoView({ block: 'start' }); });
  draw();
}
function renderFind(){
  const q = S.findQ || { t: '', a: '' };
  $('#view').innerHTML = `<div class="libpage"><div class="lphead"><h2>🔎 איתור ספר</h2></div>
   <div class="findbox"><label>שם הספר<input id="fT" class="sbig" value="${esc(q.t)}" placeholder="למשל: אגרת רב שרירא"></label><label>מחבר<input id="fA" class="sbig" value="${esc(q.a)}" placeholder="למשל: רב סעדיה גאון"></label>
   <label>מאגר<select id="fC"><option value="">הכל</option>${catOrder().filter(c => !c.hidden).map(c => `<option ${q.c === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
   <label>מתקופה (לספירה)<input id="fY1" type="number" style="width:80px" value="${q.y1 || ''}"></label><label>עד<input id="fY2" type="number" style="width:80px" value="${q.y2 || ''}"></label></div>
   <div id="fStat" class="sstat"></div><div id="fRes"></div>
   ${META.ready ? `<div class="notice">האיתור משתמש גם בנתוני הספרים של אוצריא (מחבר, זמן ומקום חיבור) – ${META.list.length.toLocaleString()} ספרים. ספר שקיים באוצריא ולא בספרייה שלך יופיע באפור.</div>` : ''}</div>`;
  const run = () => {
    const t = norm($('#fT').value), a = norm($('#fA').value), c = $('#fC').value, y1 = +$('#fY1').value || null, y2 = +$('#fY2').value || null;
    S.findQ = { t: $('#fT').value, a: $('#fA').value, c, y1, y2 }; save();
    if (!t && !a && !c && !y1 && !y2) { $('#fRes').innerHTML = ''; $('#fStat').textContent = ''; return; }
    const tt = t.split(' ').filter(Boolean), at = a.split(' ').filter(Boolean);
    const okY = d => (!y1 || (d && d.y2 != null && d.y2 >= y1)) && (!y2 || (d && d.y1 != null && d.y1 <= y2));
    const res = LIB.files.filter(f => f.supported).filter(f => {
      if (c && categoryOf(f) !== c) return false;
      const h = norm(f.title + ' ' + f.name); if (tt.length && !tt.every(w => h.includes(w))) return false;
      if (at.length) { const au = norm(authorOf(f) + ' ' + (f.label || '')); if (!at.every(w => au.includes(w) || h.includes(w))) return false; }
      if (y1 || y2) { if (!okY(dateInfo(f))) return false; }
      return true;
    }).slice(0, 500);
    const have = new Set(res.map(f => norm(f.title)));
    const extra = META.ready && (tt.length || at.length) ? META.list.filter(m => !have.has(norm(m.title)) && (!tt.length || tt.every(w => norm(m.title).includes(w))) && (!at.length || at.every(w => norm(m.author || '').includes(w))) && (!y1 || (m.year && m.year >= y1)) && (!y2 || (m.year && m.year <= y2))).slice(0, 100) : [];
    $('#fStat').textContent = `${res.length} ספרים בספרייה שלך${extra.length ? ` · ${extra.length} נוספים באוצריא` : ''}`;
    $('#fRes').innerHTML = res.sort((x, y) => chronoKey(x) - chronoKey(y)).map(f => { const d = dateInfo(f); return `<div class="res" data-p="${esc(f.path)}"><span class="rt">${esc(f.title)}</span> ${authorOf(f) ? '· ' + esc(authorOf(f)) : ''} ${d ? `<small class="dbadge">(${esc(d.text)})</small>` : ''}<br><small>${esc(categoryOf(f))} · ${esc(f.dirs.slice(1).join(' › '))}</small></div>`; }).join('') + extra.map(m => `<div class="res dim"><span class="rt">${esc(m.title)}</span> · ${esc(m.author || '')} ${m.year ? `<small class="dbadge">(${m.year}${m.compPlace ? ', ' + esc(m.compPlace) : ''})</small>` : ''}<br><small>באוצריא – לא בספרייה שלך</small></div>`).join('');
    $$('#fRes .res[data-p]').forEach(d => d.onclick = ev => { const prm = { p: d.dataset.p }; (ev.ctrlKey || ev.metaKey) ? openInNewTab(prm) : go(prm); });
  };
  ['fT', 'fA', 'fY1', 'fY2'].forEach(id => $('#' + id).oninput = () => { clearTimeout(run._t); run._t = setTimeout(run, 180); });
  $('#fC').onchange = run; $('#fT').focus(); run();
}
function drawRail(){
  const items = [['home','🏠','בית',() => go({})],['lib','📚','ספרייה',() => go({ libpage: 1 })],['find','🔎','איתור',() => go({ find: 1 })],['read','📖','עיון',() => { const t = S.lastPlace; t ? go(t) : go({ libpage: 1 }); }],['search','🔍','חיפוש',() => go({ search: 1 })],['links','🔗','קישורים',() => openOtzPanel()],['nb','📓','מחברת',() => openNotebook()],['ed','✍','מהדורה',() => go({ editor: 1 })],['study','📅','לימוד',() => openStudy()],['tools','🧮','כלים',() => openTools()],['guide','❔','מדריך',() => go({ guide: 1 })],['set','⚙','הגדרות',() => openView()]];
  $('#rail').innerHTML = items.map(([k, ic, t]) => `<a data-r="${k}" title="${t}"><span>${ic}</span>${t}</a>`).join('');
  $$('#rail a').forEach((a, i) => a.onclick = items[i][3]);
}
function markRail(){ const p = parseHash(); const k = p.libpage ? 'lib' : p.find ? 'find' : p.search ? 'search' : p.editor ? 'ed' : p.guide ? 'guide' : p.p ? 'read' : 'home'; $$('#rail a').forEach(a => a.classList.toggle('on', a.dataset.r === k)); }

/* =====================================================================
   ביבליוגרפיה – ציטוט אקדמי של המהדורה
   ===================================================================== */
const BIBMETA = {}; // filled from Friedberg JSON files when they are read
const EDITIONS = [
  [/רמב״ן|רמבן/, /^(בראשית|שמות|ויקרא|במדבר|דברים)/, 'פירוש התורה', 'מהדורת הלל נובצקי, על פי כ״י פרמא 3255, בהשלמות מכ״י מינכן 137, מינכן 138, פולדה 2 ודפוס ליסבון'],
  [/רמב״ן|רמבן/, /קהלת/, 'פירוש קהלת', 'על פי מהדורת זכריה שווארץ (פרנקפורט, תרע״ג)'],
  [/רש״י.*דפוס רומא/, /./, 'פירוש רש״י', 'מהדורה ביקורתית של יוסף מורגנשטרן (על פי דפוס רומא)'],
  [/רש״י/, /^(בראשית|שמות|ויקרא|במדבר|דברים)/, 'פירוש רש״י על התורה', 'מהדורת אביבה נובצקי והלל נובצקי, על פי כ״י לייפציג 1'],
  [/אבן עזרא/, /שמות.*ראשון/, 'פירוש התורה (הפירוש הראשון)', 'מהדורת הלל נובצקי, על פי כ״י פריס 182'],
  [/אבן עזרא/, /(בראשית|ויקרא|במדבר|דברים).*ראשון|^(ויקרא|במדבר|דברים)$/, 'פירוש התורה (הפירוש הראשון)', 'מהדורת הלל נובצקי, על פי כ״י פריס 177, פרנקפורט 150'],
  [/אבן עזרא/, /שמות.*שני/, 'פירוש התורה (הפירוש השני)', 'מהדורת הלל נובצקי, על פי כ״י פריס 176, פריס 177'],
  [/אבן עזרא/, /בראשית.*שני|דקדוק/, 'פירוש התורה (הפירוש השני)', 'על פי מהדורת מיכאל פרידלנדר (לונדון, תרל״ז), בתיקונים מכ״י לונדון 27038'],
  [/אבן עזרא/, /ישעיהו/, 'פירוש ישעיהו', 'על פי מהדורת מיכאל פרידלנדר (לונדון, תרל״ו) וכ״י לונדון 24896'],
  [/אבן עזרא/, /הושע|יואל|עמוס/, 'פירוש תרי עשר', 'מהדורת אוריאל סימון (רמת גן, תשמ״ט)'],
  [/סעדיה גאון|רס״ג|רסג/, /תפסיר|תרגום/, 'תפסיר התורה', 'מהדורת יהודה זייבלד, על פי כ״י סנקט פטרבורג EVR II C 1'],
  [/סעדיה גאון|רס״ג|רסג/, /בראשית.*פירוש|^בראשית$/, 'פירוש בראשית', 'מהדורת משה צוקר (ניו יורק – ירושלים, תשמ״ד)'],
  [/סעדיה גאון|רס״ג|רסג/, /שמות/, 'פירוש שמות', 'מהדורת יהודה רצהבי (ירושלים, תשנ״ח)'],
  [/סעדיה גאון|רס״ג|רסג/, /תהלים|משלי|איוב|שיר השירים|דניאל/, 'פירוש', 'מהדורת יוסף קאפח'],
  [/סעדיה גאון|רס״ג|רסג/, /ספר המצוות|כתאב אלשראיע/, 'ספר המצוות (כתאב אלשראיע)', 'ההדיר ותרגם נסים סבתו, העיר ופירש חיים סבתו, ערך אייל פישלר (ירושלים, תשפ״ה)'],
  [/סעדיה גאון|רס״ג|רסג/, /קורות הזמן/, 'ספר קורות הזמן', 'מהדורת ישי רונן'],
  [/שמואל בן חפני|רשבח/, /בראשית/, 'פירוש בראשית', 'מהדורת אהרן גרינבאום (ירושלים, תשל״ט)'],
  [/שמואל בן חפני|רשבח/, /השמות והתארים/, 'ספר השמות והתארים', 'מהדורת אליעזר שלוסברג, דעת 67'],
  [/שמואל בן חפני|רשבח/, /הבגרות/, 'ספר הבגרות', 'מהדורת תרצה מיטשם לבית יורה, תרגמה מרים פרנקל (ירושלים, תשנ״ט)'],
  [/שמואל בן חפני|רשבח/, /ציצית/, 'ספר דיני מצות ציצית', 'מהדורת אליהו טבגר (ירושלים, תשנ״ג)'],
  [/יהודה אבן בלעם|בן בלעם/, /ישעיהו/, 'פירוש ישעיהו', 'תירגם וההדיר משה גושן־גוטשטיין, בסיוע מערבי פרץ'],
  [/יהודה אבן בלעם|בן בלעם/, /ירמיהו|יחזקאל/, 'פירוש', 'תירגם וההדיר מערבי פרץ'],
  [/יהודה אבן בלעם|בן בלעם/, /במדבר|דברים/, 'פירוש התורה', 'תירגם וההדיר מערבי פרץ (רמת גן, תש״ל)'],
  [/יצחק אבן גיאת|ריצ גיאת/, /קהלת/, 'פירוש קהלת', 'מהדורת יוסף קאפח'],
  [/תנחום הירושלמי/, /מלכים/, 'פירוש מלכים', 'מהדורת אבי טל (רמת גן, תשס״ז)'],
  [/תנחום הירושלמי/, /שיר השירים/, 'פירוש שיר השירים', 'מהדורת אריה צורף (ירושלים, תשע״ב)'],
  [/תנחום הירושלמי/, /קהלת/, 'פירוש קהלת', 'מהדורת אריה צורף (ירושלים, תשע״ג)'],
  [/תנחום הירושלמי/, /דניאל/, 'פירוש דניאל', 'מהדורת יוסף קאפח'],
  [/אברהם בן הרמב״ם|ראבם/, /בראשית|שמות/, 'פירוש התורה', 'מהדורת משה במהר״א מיימון'],
  [/רד״ק/, /הנסתר/, 'הפירוש הנסתר לבראשית', 'מהדורת יצחק ברגר (ניו יורק, תשע״ט)'],
  [/רד״ק/, /דברי הימים/, 'פירוש דברי הימים', 'מהדורת יצחק ברגר (ניו יורק, תשס״ג–תשע״ו)'],
  [/רד״ק/, /שופטים/, 'פירוש שופטים', 'על פי מהדורת מיכאל צלניקר (טורונטו, תשמ״ג)'],
  [/רלב״ג/, /^(בראשית|שמות|ויקרא|במדבר|דברים)/, 'פירוש התורה', 'מהדורת ברוך ברנר, כרמיאל כהן ואלי פריימן (מעלה אדומים, תשנ״ג–תשפ״ג)'],
  [/ספורנו/, /^(בראשית|שמות|ויקרא|במדבר|דברים)/, 'פירוש התורה', 'מהדורת יהודה קופרמן (ירושלים, תשע״ו)'],
  [/אבן כספי/, /בראשית/, 'מצרף לכסף', 'מהדורת אביגיל ראק (רמת גן, תשס״ז)'],
  [/פענח רזא/, /./, 'פענח רזא', 'מהדורת שמואל גרשום דיקסלער, על פי כ״י אוקספורד אופנהיים 103'],
  [/חננאל/, /בבא בתרא/, 'פירוש רבנו חננאל לבבא בתרא', 'מהדורת יקותיאל כהן'],
  [/חננאל/, /סנהדרין|מכות|שבועות|נדה/, 'פירוש רבנו חננאל', 'מהדורת ישראל ברוך הלוי סאלאווייציק'],
  [/מיגש/, /בבא בתרא/, 'חידושי ר״י מיגש לבבא בתרא', 'מהדורת יהושע פוליטנסקי ויעקב דהן'],
  [/רי״ף|ריף/, /./, 'הלכות רב אלפס', 'מהדורת מכון המאור, בעריכת עזרא שבט, על פי כתבי היד וקטעי הגניזה'],
  [/ספר הנר/, /ברכות/, 'ספר הנר לר׳ זכריה אגמתי, ברכות', 'מהדורת מאיר דוד בן־שם (ירושלים, תשי״ח)'],
  [/ספר הנר/, /שבת/, 'ספר הנר לר׳ זכריה אגמתי, שבת', 'מהדורת שניאור אידנסון (ירושלים, תש״ע)'],
  [/נתן אב הישיבה/, /./, 'המאסף מפירוש ר׳ נתן אב הישיבה', 'מהדורת מרדכי י״ל זק״ש, תרגם יוסף קאפח (ירושלים, תשט״ו)'],
  [/פירוש הגאונים/, /טהרות/, 'פירוש הגאונים לסדר טהרות', 'מהדורת עזרא קרח'],
  [/תוספתא/, /./, 'תוספתא', 'מהדורת שאול ליברמן, על פי כ״י וינה 20'],
  [/קאופמן/, /./, 'משנה', 'כ״י קאופמן (בודפשט A50)'],
  [/משנה תורה|הלכות /, /./, 'משנה תורה', 'רמב״ם מדויק, מהדורת יצחק שילת (ירושלים, תשפ״א)'],
  [/פירוש המשנה|פיהמש|רמב״ם על משנה|רמבם על משנה/, /שבת|פסחים|אבות|הוריות/, 'פירוש המשנה', 'מהדורת יצחק שילת, על פי כתב יד קודשו של הרמב״ם'],
  [/פירוש המשנה|פיהמש|רמב״ם על משנה|רמבם על משנה/, /./, 'פירוש המשנה', 'מהדורת יוסף קאפח, על פי כתב יד קודשו של הרמב״ם'],
];
function bibOf(f){
  const o = (S.biblio || {})[f.path]; const auto = autoBib(f);
  return Object.assign({}, auto, o || {});
}
function autoBib(f){
  const b = { author: '', title: '', edition: '', place: '', year: '', publisher: '', series: '' };
  const fm = BIBMETA[f.path];
  if (fm) Object.assign(b, fm);
  const hay = (f.label || '') + ' ' + f.path + ' ' + f.title;
  if (!b.edition) for (const [re1, re2, title, ed] of EDITIONS) if (re1.test(hay) && re2.test(f.title + ' ' + f.name)) { b.edition = ed; if (!b.title) b.title = title; break; }
  if (!b.author) { const a = authorOf(f); if (a) b.author = a; }
  if (!b.title) { let t = f.title; if (b.author) t = t.replace(new RegExp('^' + b.author.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[-–]?\\s*'), ''); b.title = t; }
  if (!b.edition && (!b.place || !b.year)) { const m = metaFor(f); if (m) { if (!b.place) b.place = m.pubPlace || ''; if (!b.year) b.year = m.pubDate || ''; } }
  return b;
}
function bibString(f, locus){
  const b = bibOf(f);
  const parts = [];
  if (b.author) parts.push(b.author);
  parts.push(b.title || f.title);
  if (b.edition) parts.push(b.edition);
  const py = [b.place, b.publisher, b.year].filter(Boolean).join(', ');
  if (py && !(b.edition || '').includes(b.year || '###')) parts.push(`(${py})`);
  if (b.series) parts.push(b.series);
  let s = parts.join(', ').replace(/,\s*\(/g, ' (');
  if (locus) s += ', ' + locus;
  return s;
}
function locusOf(f, b, idx){
  const e = b.E[idx]; const ui = unitIndexOfEntry(b, idx); const u = b.units[ui]; const pg = pageOf(b, idx);
  let loc = '';
  if (f.target != null) { const t = LIB.files[f.target]; loc = (t ? t.title + ' ' : '') + (u && u.title ? u.title : ''); }
  else loc = u && u.title ? u.title : '';
  if (e && e.ord && lineKey(b, e)) loc += ':' + heb(e.ord);
  if (pg) loc += (loc ? ', ' : '') + 'עמ׳ ' + pg;
  return loc.trim();
}
function openBiblio(f){
  const b = bibOf(f); const a = autoBib(f);
  const fld = (k, t, ph) => `<div class="row"><label>${t}</label><input data-b="${k}" value="${esc(b[k] || '')}" placeholder="${esc(a[k] || ph || '')}" style="flex:1"></div>`;
  const body = openPanel('📖 פרטי מהדורה – ' + f.title, `<div class="notice">הפרטים משמשים ל"העתקה עם ציטוט ביבליוגרפי". חלקם מולאו אוטומטית (ממטא־נתונים של הקובץ, מנתוני אוצריא, או מרשימת מהדורות מוכרות). אפשר לתקן ולהשלים; התיקונים נשמרים.</div>
   ${fld('author','מחבר')}${fld('title','כותר')}${fld('edition','מהדורה / מהדיר','מהדורת …')}${fld('place','מקום')}${fld('publisher','הוצאה')}${fld('year','שנה')}${fld('series','סדרה / כתב עת')}
   <h4>תצוגה מקדימה</h4><div class="notice" id="bPrev">${esc(bibString(f, 'פרק א:א'))}</div>
   <div class="row"><button class="pbtn pri" id="bSave">שמירה</button><button class="pbtn" id="bReset">חזרה לאוטומטי</button></div>`);
  const upd = () => { const o = {}; $$('[data-b]', body).forEach(i => { if (i.value.trim()) o[i.dataset.b] = i.value.trim(); }); S.biblio = S.biblio || {}; S.biblio[f.path] = o; $('#bPrev').textContent = bibString(f, 'פרק א:א'); };
  $$('[data-b]', body).forEach(i => i.oninput = upd);
  $('#bSave').onclick = () => { upd(); save(); toast('נשמר'); closePanel(); };
  $('#bReset').onclick = () => { delete S.biblio[f.path]; save(); openBiblio(f); };
}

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

/* =====================================================================
   מילון אישי (ערבית־יהודית ← עברית)
   ===================================================================== */
function glossary(){ S.gl = S.gl || {}; return S.gl; }
function addGloss(word){
  const k = normW(word).replace(/^ו?אל/, ''); const g = glossary(); const cur = g[k] || {};
  const v = prompt(`תרגום / משמעות של "${word}":`, cur.he || ''); if (v == null) return;
  g[k] = { w: word, he: v, t: Date.now(), n: (cur.n || 0) + 1 }; save(); toast('נשמר במילון האישי');
}
function glossLookup(word){ const g = glossary(); const w = normW(word); return g[w] || g[w.replace(/^ו?אל/, '')] || g[w.replace(/^[ופבל]/, '').replace(/^אל/, '')] || null; }
function openGlossary(){
  const g = glossary(); const arr = Object.entries(g).sort((a, b) => a[1].w.localeCompare(b[1].w, 'he'));
  const body = openPanel('📕 המילון האישי', `<div class="notice">מילים שתרגמתם נשמרות כאן. בטקסט ערבי, מעבר עכבר על מילה שבמילון מציג את תרגומה. הוספה: סימון מילה ← לחיצה ימנית ← "הוספה למילון האישי".</div><div class="row"><input id="glq" placeholder="חיפוש…" style="flex:1"></div><table class="links" id="glT">${arr.map(([k, v]) => `<tr data-s="${esc(norm(v.w + ' ' + v.he))}"><td><b>${esc(v.w)}</b></td><td>${esc(v.he)}</td><td><a data-x="${esc(k)}">✕</a></td></tr>`).join('') || '<tr><td class="empty">ריק</td></tr>'}</table><div class="row"><button class="pbtn" id="glExp">ייצוא (CSV)</button></div>`);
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

/* =====================================================================
   לימוד יומי: דף יומי ותכנית אישית; מסלולי לימוד; מצב מצגת; הקראה
   ===================================================================== */
const DAF_SEQ = [['ברכות',2,64],['שבת',2,157],['ערובין',2,105],['פסחים',2,121],['שקלים',2,22],['יומא',2,88],['סוכה',2,56],['ביצה',2,40],['ראש השנה',2,35],['תענית',2,31],['מגילה',2,32],['מועד קטן',2,29],['חגיגה',2,27],['יבמות',2,122],['כתובות',2,112],['נדרים',2,91],['נזיר',2,66],['סוטה',2,49],['גיטין',2,90],['קידושין',2,82],['בבא קמא',2,119],['בבא מציעא',2,119],['בבא בתרא',2,176],['סנהדרין',2,113],['מכות',2,24],['שבועות',2,49],['עבודה זרה',2,76],['הוריות',2,14],['זבחים',2,120],['מנחות',2,110],['חולין',2,142],['בכורות',2,61],['ערכין',2,34],['תמורה',2,34],['כריתות',2,28],['מעילה',2,21],['קנים',22,25],['תמיד',26,33],['מדות',34,37],['נדה',2,73]];
function dafYomi(date){
  const start = Date.UTC(2020, 0, 5); const d = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  let n = Math.floor((d - start) / 864e5); const total = DAF_SEQ.reduce((a, [, s, e]) => a + e - s + 1, 0); n = ((n % total) + total) % total;
  for (const [t, s, e] of DAF_SEQ) { const len = e - s + 1; if (n < len) return { t, daf: s + n }; n -= len; }
  return null;
}
function openStudy(){
  const dy = dafYomi(new Date()); const plans = S.plans || [];
  const body = openPanel('📅 לימוד יומי', `<h4>דף יומי – היום</h4><div class="row"><b>${dy ? `${dy.t} ${heb(dy.daf)}` : ''}</b> <button class="pbtn pri" id="dyGo">פתח</button></div>
   <h4>התכניות שלי</h4>${plans.map((p, i) => { const days = Math.floor((Date.now() - p.start) / 864e5); const u = p.from + days * p.per; return `<div class="res" data-pl="${i}"><span class="rt">${esc(p.title)}</span> – היום: ${p.per > 1 ? `יחידות ${u + 1}–${u + p.per}` : `יחידה ${u + 1}`} <button class="pbtn" data-plx="${i}" style="float:left">✕</button></div>`; }).join('') || '<div class="empty">אין תכניות</div>'}
   <div class="row"><button class="pbtn" id="plAdd">＋ תכנית לימוד לספר הפתוח</button></div>
   <h4>מסלולי לימוד</h4><div class="notice" style="font-size:12px">מסלול = רשימת מקומות לשיעור או למחקר, שעוברים עליה בכפתורים "הבא/הקודם".</div>${Object.keys(S.paths || {}).map(n => `<div class="res" data-path="${esc(n)}"><span class="rt">${esc(n)}</span> (${S.paths[n].length} מקומות)</div>`).join('') || '<div class="empty">אין מסלולים</div>'}
   <div class="row"><button class="pbtn" id="paAdd">＋ הוספת המקום הנוכחי למסלול</button></div>`);
  $('#dyGo').onclick = () => { const id = LIB.keyMap.get(norm('בבלי ' + dy.t)); if (id == null) { toast('מסכת ' + dy.t + ' לא נמצאה בספרייה'); return; } loadBook(id).then(b => go({ p: LIB.files[id].path, u: b.unitOfVal.get(String(dy.daf * 2)) ?? 0 })); };
  $('#plAdd').onclick = () => { const f = ST.bookId != null && LIB.files[ST.bookId]; if (!f) { toast('פתחו קודם ספר'); return; } const per = +prompt('כמה פרקים/דפים ליום?', '1') || 1; S.plans = plans.concat([{ path: f.path, title: f.title, per, from: ST.unit, start: Date.now() }]); save(); openStudy(); };
  $$('[data-pl]', body).forEach(d => d.onclick = ev => { if (ev.target.dataset.plx) return; const p = plans[+d.dataset.pl]; const u = p.from + Math.floor((Date.now() - p.start) / 864e5) * p.per; go({ p: p.path, u }); });
  $$('[data-plx]', body).forEach(b => b.onclick = () => { plans.splice(+b.dataset.plx, 1); S.plans = plans; save(); openStudy(); });
  $('#paAdd').onclick = () => { if (ST.bookId == null) { toast('פתחו קודם ספר'); return; } const names = Object.keys(S.paths || {}); const n = prompt('שם המסלול' + (names.length ? ' (קיימים: ' + names.join(', ') + ')' : ''), names[0] || 'שיעור'); if (!n) return; S.paths = S.paths || {}; (S.paths[n] = S.paths[n] || []).push({ params: place(), title: tabTitle(place()) }); S.curPath = { n, i: S.paths[n].length - 1 }; save(); toast('נוסף למסלול ' + n); drawPathBar(); };
  $$('[data-path]', body).forEach(d => d.onclick = () => { S.curPath = { n: d.dataset.path, i: 0 }; save(); go(S.paths[d.dataset.path][0].params); drawPathBar(); closePanel(); });
}
function drawPathBar(){
  const el = $('#pathbar'); if (!el) return; const cp = S.curPath; const P = cp && (S.paths || {})[cp.n];
  if (!P || !P.length) { el.style.display = 'none'; return; }
  el.style.display = 'flex';
  el.innerHTML = `<b>🧭 מסלול: ${esc(cp.n)}</b> <button class="pbtn" id="pbPrev">‹ הקודם</button><span>${cp.i + 1} / ${P.length}: ${esc(P[cp.i].title || '')}</span><button class="pbtn" id="pbNext">הבא ›</button><button class="pbtn" id="pbX">✕ סגור</button>`;
  $('#pbPrev').onclick = () => { if (cp.i > 0) { cp.i--; save(); go(P[cp.i].params); drawPathBar(); } };
  $('#pbNext').onclick = () => { if (cp.i < P.length - 1) { cp.i++; save(); go(P[cp.i].params); drawPathBar(); } };
  $('#pbX').onclick = () => { S.curPath = null; save(); drawPathBar(); };
}
function togglePresent(){
  const on = !document.body.classList.contains('present'); document.body.classList.toggle('present', on);
  if (on) { document.documentElement.requestFullscreen?.().catch(() => {}); toast('מצב מצגת: ↑↓ פסוק, ←→ פרק, Esc ליציאה'); } else document.exitFullscreen?.().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('present'); });
function speak(text){
  if (!window.speechSynthesis) { toast('הקראה אינה נתמכת בדפדפן זה'); return; }
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); const v = speechSynthesis.getVoices().find(v => /^he|iw/i.test(v.lang)); if (v) u.voice = v; u.lang = 'he-IL'; u.rate = S.speakRate || 0.9; speechSynthesis.speak(u);
  if (!v) toast('לא נמצא קול עברי במחשב – אפשר להתקין "עברית" בהגדרות הדיבור של Windows');
}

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

/* =====================================================================
   סינופסיס לכל שני טקסטים (בתצוגת ההשוואה)
   ===================================================================== */
async function renderCmpSyn(f, b, token){
  const u = b.units[ST.unit]; const kids = childMetas(f).filter(k => k.role === 'version' || k.role === 'trans' || S.cmpSynAll);
  const wit = [f].concat(kids.slice(0, 12));
  const maps = await Promise.all(wit.map(async (w, i) => { if (i === 0) { const m = new Map(); for (let j = u.start; j < u.end; j++) { const e = b.E[j]; const k = lineKey(b, e); if (k) m.set(k, plainOfHtml(e.html)); } return m; } const c = await loadBook(w.id); const m = new Map(); for (const bl of mapOnto(c, b).get(u.val) || []) m.set(bl.key, (m.get(bl.key) ? m.get(bl.key) + ' ' : '') + bl.idx.map(i2 => plainOfHtml(c.E[i2].html)).join(' ')); return m; }));
  if (token !== ST.loadingToken) return;
  const keys = [...maps[0].keys()];
  const out = keys.map(k => { const texts = maps.map(m => m.get(k) || ''); const al = alignRows(texts); return al ? synTableHtml(wit.map(w => w === f ? (f.title) : w.label), al.cols, al.extra, k.includes('#') ? heb(+k.split('#')[1]) : '') : ''; }).join('');
  $('#cmpBody').innerHTML = synLegend() + (out || '<div class="empty">אין טקסטים מקבילים להצגה</div>');
}
document.addEventListener('click', ev => { if (ev.target && ev.target.id === 'cmpSyn' && ST.bookId != null) { const f = LIB.files[ST.bookId]; const b = CACHE.get(f.id); $('#cmpBody').innerHTML = '<div class="loading">מיישר…</div>'; renderCmpSyn(f, b, ST.loadingToken); } });

/* =====================================================================
   קישורי אוצריא: קריאת תיקיית links של אוצריא, אינדקס, קישור פירושים
   ===================================================================== */
const OTZ = { ready: false, pairs: [], bySrc: new Map(), byTgt: new Map(), stat: null, valid: new Map() };
const OTZ_TYPES = ['commentary', 'targum', 'source', 'footnotes', 'reference', 'other'];
const OTZ_TYPE_HE = { commentary: 'פירוש', targum: 'תרגום', source: 'מקור', footnotes: 'הערות', reference: 'הפניה', other: 'קישור' };
const otzBase = s => String(s || '').split(/[\\/]/).pop().replace(/\.(txt|docx?|pdf|json)$/i, '').replace(/_links$/, '').trim();
function otzTypeCode(t){ const i = OTZ_TYPES.indexOf(String(t || '').toLowerCase()); return i < 0 ? 5 : i; }
function otzIndexPairs(){
  OTZ.bySrc = new Map(); OTZ.byTgt = new Map();
  for (const p of OTZ.pairs) {
    p.ns = norm(p.src); p.nt = norm(p.tgt);
    if (!OTZ.bySrc.has(p.ns)) OTZ.bySrc.set(p.ns, new Map()); OTZ.bySrc.get(p.ns).set(p.nt, p);
    if (!OTZ.byTgt.has(p.nt)) OTZ.byTgt.set(p.nt, []); OTZ.byTgt.get(p.nt).push(p);
  }
  OTZ.ready = OTZ.pairs.length > 0; OTZ.valid.clear();
}
async function otzLoadSaved(){
  try { const d = await IDB.get('otzLinks'); if (d && d.pairs) { OTZ.pairs = d.pairs; OTZ.stat = d.stat; otzIndexPairs(); } } catch(e) { console.warn('otz', e); }
}
async function otzBuildFromFiles(list){ // list: [{name, text()}]
  const files = list.filter(x => /_links\.json$/i.test(x.name));
  if (!files.length) { toast('לא נמצאו קובצי ‎_links.json בתיקייה שנבחרה'); return false; }
  const pairs = new Map(); let n = 0, links = 0;
  for (const fl of files) {
    let arr; try { arr = JSON.parse(await fl.text()); } catch(e) { continue; }
    const src = otzBase(fl.name);
    if (Array.isArray(arr)) for (const L of arr) {
      const tgt = otzBase(L.path_2); if (!tgt || !(L.line_index_1 > 0) || !(L.line_index_2 > 0)) continue;
      const k = src + '\u0001' + tgt; let p = pairs.get(k);
      if (!p) { p = { src, tgt, l1: [], l2: [], ty: [], he: [] }; pairs.set(k, p); }
      p.l1.push(L.line_index_1); p.l2.push(L.line_index_2); p.ty.push(otzTypeCode(L['Conection Type'] || L['Connection Type'] || L.type)); p.he.push(String(L.heRef_2 || '')); links++;
    }
    if (++n % 10 === 0) { setProg(100 * n / files.length); $('#otzStat') && ($('#otzStat').textContent = `נקראו ${n}/${files.length} קבצים · ${links.toLocaleString()} קישורים`); await sleep(0); }
  }
  setProg(0);
  OTZ.pairs = [...pairs.values()].map(p => ({ src: p.src, tgt: p.tgt, l1: Int32Array.from(p.l1), l2: Int32Array.from(p.l2), ty: Uint8Array.from(p.ty), he: p.he }));
  OTZ.stat = { files: files.length, links, t: Date.now() };
  otzIndexPairs();
  try { await IDB.set('otzLinks', { pairs: OTZ.pairs, stat: OTZ.stat }); } catch(e) { console.warn('otz save', e); }
  otzApply();
  return true;
}
async function otzFilesFromHandle(dir){
  // accept the links folder itself, or the Otzaria folder above it
  for (const name of ['links', 'otzaria_latest']) { try { const sub = await dir.getDirectoryHandle(name); if (name === 'links') return otzFilesFromHandle0(sub); dir = sub; const l = await dir.getDirectoryHandle('links'); return otzFilesFromHandle0(l); } catch(e) {} }
  return otzFilesFromHandle0(dir);
}
async function otzFilesFromHandle0(dir){ const out = []; for await (const [name, h] of dir.entries()) if (h.kind === 'file' && /_links\.json$/i.test(name)) out.push({ name, text: async () => (await h.getFile()).text() }); return out; }
async function otzPick(){
  if (window.showDirectoryPicker) {
    let dir; try { dir = await window.showDirectoryPicker({ id: 'otzlinks', mode: 'read' }); } catch(e) { return; }
    await IDB.set('otzDir', dir);
    await otzBuildFromFiles(await otzFilesFromHandle(dir)); openOtzPanel();
  } else {
    const inp = document.createElement('input'); inp.type = 'file'; inp.webkitdirectory = true; inp.multiple = true;
    inp.onchange = async () => { await otzBuildFromFiles([...inp.files].map(f => ({ name: f.name, text: () => f.text() }))); openOtzPanel(); };
    inp.click();
  }
}
async function otzRefresh(){
  const dir = await IDB.get('otzDir'); if (!dir) return otzPick();
  try { if ((await dir.queryPermission({ mode: 'read' })) !== 'granted' && (await dir.requestPermission({ mode: 'read' })) !== 'granted') { toast('לא ניתנה הרשאה'); return; } } catch(e) { return otzPick(); }
  await otzBuildFromFiles(await otzFilesFromHandle(dir)); openOtzPanel();
}

/* --- matching Otzaria book names to library files --- */
function otzFilesNamed(nm){
  const out = []; for (const f of LIB.files) if (f.supported && (norm(f.name) === nm || norm(f.title) === nm)) out.push(f);
  // books that came from Otzaria itself first
  return out.sort((a, b) => (/אוצריא|otzaria/i.test(b.path) ? 1 : 0) - (/אוצריא|otzaria/i.test(a.path) ? 1 : 0) || (a.name.length - b.name.length));
}
function otzPickTarget(p){
  const c = otzFilesNamed(p.nt); if (c.length <= 1) return c[0] || null;
  const daf = p.he.slice(0, 20).some(h => /\s[א-ת]{1,3}[.:](\s|,|$)/.test(h));
  if (daf) { const t = c.find(f => /בבלי|תלמוד/.test(f.path)); if (t) return t; }
  return c[0];
}
function rawToIdx(b){ if (b._r2i) return b._r2i; const m = new Map(); b.E.forEach((e, i) => { if (e.raw != null) m.set(e.raw, i); }); return (b._r2i = m); }
/* check that the line numbers of a pair really fit this edition of the target book */
function otzValid(p, b){
  const key = p.src + '\u0001' + p.tgt + '\u0001' + b.id; if (OTZ.valid.has(key)) return OTZ.valid.get(key);
  const r2i = rawToIdx(b); let ok = 0, n = 0; const step = Math.max(1, Math.floor(p.l2.length / 40));
  for (let j = 0; j < p.l2.length; j += step) {
    n++; const i = r2i.get(p.l2[j] - 1); const e = i != null ? b.E[i] : null; if (!e || e.h) continue;
    const he = p.he[j]; const m = he && he.match(/\s([א-ת]{1,3})([.:])(?:\s|,|$)/);
    if (m && b.kind0 === 'daf' && e.addr) { const v = gem(m[1]) * 2 + (m[2] === ':' ? 1 : 0); if (e.addr[0] !== v) continue; }
    ok++;
  }
  const res = n > 0 && ok / n >= 0.75; OTZ.valid.set(key, res); return res;
}

function otzIsTitleLine(e){ const t = plainOfHtml(e.html).trim(); return t.length < 40 && /(^|\s)(פרק|הדרן)\s/.test(t); }
function otzHeIdx(b, he){
  // "ביצה ב., א" (daf + n-th paragraph) or "בראשית א, ג" (chapter + verse)
  const m = String(he || '').match(/\s([א-ת]{1,4})([.:])?,\s*([א-ת]{1,4})\s*$/); if (!m) return null;
  const a = gem(m[1]), n = gem(m[3]); if (!(a > 0) || !(n > 0)) return null;
  if (!b._he) b._he = new Map(); const ck = he.slice(-14); if (b._he.has(ck)) return b._he.get(ck);
  let res = null;
  if (b.kind0 === 'daf') { const u = b.unitOfVal.get(String(a * 2 + (m[2] === ':' ? 1 : 0))); if (u != null) { const U = b.units[u]; let c = 0; for (let i = U.start; i < U.end; i++) if (!b.E[i].h && lineKey(b, b.E[i]) && !otzIsTitleLine(b.E[i]) && ++c === n) { res = i; break; } } }
  else { for (let i = 0; i < b.E.length; i++) { const e = b.E[i]; if (!e.h && e.addr && e.addr[0] === a && e.ord === n && lineKey(b, e)) { res = i; break; } } }
  b._he.set(ck, res); return res;
}
function otzMode(p, b){
  if (otzValid(p, b)) return 'line';
  const key = 'he\u0001' + p.src + '\u0001' + p.tgt + '\u0001' + b.id; if (OTZ.valid.has(key)) return OTZ.valid.get(key);
  let ok = 0, n = 0; const step = Math.max(1, Math.floor(p.he.length / 30));
  for (let j = 0; j < p.he.length; j += step) { n++; if (otzHeIdx(b, p.he[j]) != null) ok++; }
  const r = n && ok / n >= 0.7 ? 'he' : null; OTZ.valid.set(key, r); return r;
}
function otzTgtIdx(p, j, b, mode){ if (mode === 'line') { const i = rawToIdx(b).get(p.l2[j] - 1); return i != null && !b.E[i].h ? i : null; } return otzHeIdx(b, p.he[j]); }
/* --- 1. link Otzaria commentaries to their base books --- */
function otzApply(){
  if (!OTZ.ready || !LIB.ready) return;
  for (const b of CACHE.values()) b.mapCache.clear();
  buildLinks(); buildTree(); if (typeof updateLibStat === 'function') updateLibStat(); if (ST.bookId != null && typeof rerender === 'function') rerender();
}
function otzAugment(){
  if (!OTZ.ready || S.otzOff) return;
  let added = 0;
  for (const p of OTZ.pairs) {
    const cnt = p.ty.length; if (cnt < 3) continue;
    let comm = 0, targ = 0; for (let j = 0; j < cnt; j++) { const t = p.ty[j]; if (t === 0 || t === 2 || t === 3) comm++; else if (t === 1) targ++; }
    if ((comm + targ) / cnt < 0.6) continue;
    const srcs = otzFilesNamed(p.ns); const src = srcs[0]; if (!src || src.role === 'version' || (S.overrides || {})[src.path] !== undefined) continue;
    const tgt = otzPickTarget(p); if (!tgt || tgt === src || tgt.target === src.id || src.target === tgt.id) continue;
    if (src.target != null) { const old = LIB.files[src.target]; old.children = old.children.filter(x => x !== src.id); }
    src.target = tgt.id; src.role = targ > comm ? 'trans' : 'comm'; src.otz = true;
    let lab = src.title.replace(new RegExp('\\s+על\\s+' + tgt.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '').replace(new RegExp('\\s+על\\s+' + tgt.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '');
    src.label = lab || src.title; src.group = src.group && src.group !== 'פירושים' ? src.group : 'קישורי אוצריא';
    tgt.children.push(src.id); added++;
  }
  OTZ.added = added;
}
const _buildLinks0 = buildLinks;
buildLinks = function(){ _buildLinks0(); try { otzAugment(); } catch(e) { console.warn('otzAugment', e); } };

/* --- 2. map a commentary onto its base text by the Otzaria line links --- */
const _mapOnto0 = mapOnto;
mapOnto = function(c, b){
  if (c.mapCache.has(b.id)) return c.mapCache.get(b.id);
  if (OTZ.ready && !S.otzOff && c.meta.role !== 'version') {
    const m = OTZ.bySrc.get(norm(c.meta.name)) || OTZ.bySrc.get(norm(c.meta.title));
    const p = m && (m.get(norm(b.meta.name)) || m.get(norm(b.meta.title)));
    const mode = p && otzMode(p, b);
    if (mode) {
      const cr = rawToIdx(c); const at = new Map();
      for (let j = 0; j < p.l1.length; j++) { const ci = cr.get(p.l1[j] - 1); if (ci == null || c.E[ci].h) continue; const bi = otzTgtIdx(p, j, b, mode); if (bi == null) continue; const be = b.E[bi]; const k = lineKey(b, be); if (!k || !be.addr) continue; if (!at.has(ci)) at.set(ci, { key: k, uv: be.addr.slice(0, b.ud || 1).join('.') }); }
      if (at.size) {
        const res = new Map(); let cur = null, last = null, pend = [];
        for (let i = 0; i < c.E.length; i++) {
          const e = c.E[i];
          if (e.h) { if (e.h <= 2) pend = []; else pend.push(i); cur = null; last = null; continue; }
          const hit = at.get(i); if (hit) cur = hit; if (!cur) continue;
          if (!res.has(cur.uv)) res.set(cur.uv, []); const arr = res.get(cur.uv);
          if (last && last.key === cur.key && arr[arr.length - 1] === last) last.idx.push(i);
          else { last = { key: cur.key, label: '', idx: pend.concat([i]), v1: null }; arr.push(last); }
          pend = [];
        }
        c.mapCache.set(b.id, res); return res;
      }
    }
  }
  return _mapOnto0(c, b);
};

/* --- 3. "cited in" / related links of one line --- */
function otzLinksFor(f, b, e){
  if (!OTZ.ready || !e || e.raw == null) return [];
  const out = []; const line = e.raw + 1;
  for (const p of OTZ.byTgt.get(norm(f.name)) || OTZ.byTgt.get(norm(f.title)) || []) {
    const mode = otzMode(p, b); if (!mode) continue;
    const src = otzFilesNamed(p.ns)[0]; if (!src) continue;
    const me = b.E.indexOf(e);
    for (let j = 0; j < p.l2.length; j++) if (mode === 'line' ? p.l2[j] === line : otzHeIdx(b, p.he[j]) === me) out.push({ id: src.id, raw: p.l1[j] - 1, type: OTZ_TYPES[p.ty[j]] });
  }
  const m = OTZ.bySrc.get(norm(f.name)) || OTZ.bySrc.get(norm(f.title));
  if (m) for (const p of m.values()) { const t = otzPickTarget(p); if (!t) continue; for (let j = 0; j < p.l1.length; j++) if (p.l1[j] === line) out.push({ id: t.id, raw: p.l2[j] - 1, type: OTZ_TYPES[p.ty[j]], he: p.he[j] }); }
  return out;
}
const _refsFor0 = refsFor;
refsFor = function(f, b, e){
  const base = _refsFor0(f, b, e); if (!OTZ.ready || S.otzOff) return base;
  const seen = new Set(base.map(([id, raw]) => id + ':' + raw)); const add = [];
  for (const x of otzLinksFor(f, b, e)) { const k = x.id + ':' + x.raw; if (!seen.has(k)) { seen.add(k); add.push([x.id, x.raw]); } }
  return add.length ? base.concat(add) : base;
};

/* --- panel --- */
function openOtzPanel(){
  const st = OTZ.stat;
  const body = openPanel('🔗 קישורים בין ספרים', `<h4>קישורי אוצריא</h4>
   <div class="notice">אוצריא מגיעה עם קובצי קישורים מוכנים: איזה פירוש שייך לאיזו שורה בספר, ואיזה ספר מצטט שורה מסוימת. התוכנה קוראת אותם פעם אחת ושומרת אינדקס. אחר כך:<br>• פירושים מאוצריא (למשל "קובץ שיטות קמאי על ביצה") מתחברים במקראות גדולות לשורה המדויקת;<br>• הכפתור "מצוטט ב…" ליד כל פסוק או שורה מציג גם את ההפניות של אוצריא.<br>הקישורים מדויקים לספרים במהדורת אוצריא. התוכנה בודקת לכל ספר שמספרי השורות מתאימים, ואם לא – משתמשת בקישור הרגיל.</div>
   <div id="otzStat" class="sstat">${st ? `באינדקס: ${st.files.toLocaleString()} קבצים · ${st.links.toLocaleString()} קישורים · ${OTZ.pairs.length.toLocaleString()} זוגות ספרים · ${OTZ.added || 0} פירושים חוברו לספרייה · עודכן ${new Date(st.t).toLocaleDateString('he-IL')}` : 'עדיין לא נטענו קישורים.'}</div>
   <div class="row"><button class="pbtn pri" id="otzPick">📁 בחירת תיקיית הקישורים של אוצריא</button>${st ? '<button class="pbtn" id="otzRe">🔄 עדכון מהתיקייה</button>' : ''}</div>
   <div class="notice" style="font-size:12px">התיקייה במחשב שלך: <b dir="ltr">C:\\Otzaria\\otzaria_latest\\links</b> (אפשר לבחור גם את C:\\Otzaria – התוכנה תמצא את links בעצמה).<br>כדי שהקישורים יעבדו על כל ספרי אוצריא, הוסיפו גם את תיקיית הספרים <b dir="ltr">C:\\Otzaria\\otzaria_latest\\אוצריא</b> לספרייה (⚙ ספרייה ← הוספת תיקייה).</div>
   <label class="chk"><input type="checkbox" id="otzOff" ${S.otzOff ? 'checked' : ''}> השבתת קישורי אוצריא</label>
   <h4>קישורים ידניים</h4><div class="row"><button class="pbtn" id="otzMan">ניהול קישורים ידני…</button></div>`);
  $('#otzPick').onclick = otzPick; if ($('#otzRe')) $('#otzRe').onclick = otzRefresh;
  $('#otzOff').onchange = e => { S.otzOff = e.target.checked; save(); otzApply(); };
  $('#otzMan').onclick = () => openLinks();
}

/* ---------------- start ---------------- */
function afterScan(){ otzLoadSaved().then(() => { if (OTZ.ready) otzApply(); }); buildRefRe(); REFC.clear(); buildSynIndex(); loadIndex().then(() => { if ((INDEX.ready || S.autoIndex) && INDEX.stale) buildIndex(true); }); startWatch(); if (location.hash.length > 1) route(); else if (S.lastPlace) go(S.lastPlace, false); else renderHome(); }
async function start(){
  applySettings();
  if (LOGO_SRC) $('#logoImg').innerHTML = LOGO_IMG('36px');
  drawTabs(); drawRail(); drawPathBar(); await loadMeta();
  const hasAdded = (await addedFiles()).length > 0;
  const addIdb = () => { if (hasAdded && !LIB.roots.some(r => r.idb)) LIB.roots.push({ name: ADDED_ROOT, idb: true }); };
  const handles = (await IDB.get('roots')) || [];
  if (handles.length) {
    const ok = [];
    for (const h of handles) { try { if ((await h.queryPermission({ mode: 'read' })) === 'granted') ok.push(h); } catch(e){} }
    if (ok.length === handles.length) { LIB.roots = handles.map(h => ({ name: h.name, handle: h })); addIdb(); await scanLibrary(); afterScan(); return; }
    $('#view').innerHTML = `<div id="welcome"><h1>אהלי קדם</h1><p>ברוכים השבים. הדפדפן מבקש אישור מחדש לקרוא את תיקיות הספרים:</p><p>${handles.map(h => '📁 ' + esc(h.name)).join('<br>')}</p><button class="big" id="reperm">פתח את הספרייה</button> <button class="big sec" id="newroot">בחירת תיקייה אחרת</button></div>`;
    $('#reperm').onclick = async () => { const got = []; for (const h of handles) { try { if ((await h.requestPermission({ mode: 'read' })) === 'granted') got.push(h); } catch(e){} } if (!got.length) { toast('לא ניתנה הרשאה'); return; } LIB.roots = got.map(h => ({ name: h.name, handle: h })); addIdb(); await scanLibrary(); afterScan(); };
    $('#newroot').onclick = async () => { await IDB.set('roots', []); LIB.roots = []; addRoot(); };
    return;
  }
  $('#view').innerHTML = `<div id="welcome"><h1>אהלי קדם</h1>
    <p>ברוכים הבאים! התוכנה מציגה את הספרים <b>מהמחשב שלך</b>, בלי אינטרנט: מקראות גדולות, מפרשי המשנה והגמרא, קישורים בין מקומות, חיפוש וסימניות.</p>
    <p>כדי להתחיל, בחרו את התיקייה הראשית של הספרים (למשל <b>ספרים אישיים לאוצריא</b>). אפשר להוסיף עוד תיקיות אחר כך.</p>
    <button class="big" id="pick">📁 בחירת תיקיית הספרים</button>
    <p style="font-size:13px;color:var(--muted)">הכי טוב לפתוח את הקובץ ב־Microsoft Edge או ב־Google Chrome – שם התוכנה זוכרת את התיקייה בין הפעלות. בדפדפנים אחרים תתבקשו לבחור את התיקייה בכל פתיחה. שום דבר לא נשלח החוצה; הכל נקרא ישירות מהדיסק.</p></div>`;
  $('#pick').onclick = addRoot;
  if (hasAdded) { addIdb(); await scanLibrary(); afterScan(); }
}
// test hook: load a list of File objects as a library root
window.__OK_loadFiles = async (name, files) => { LIB.roots = [{ name, files }]; await scanLibrary(); afterScan(); };
window.__OK = { LIB, ST, S, CACHE, loadBook, mapOnto, parseHeading, norm, gem, heb };
start();
