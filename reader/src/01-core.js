"use strict";
/* =====================================================================
   @@APP_NAME@@ — קורא ספרים אופליין לספריית טקסטים בפורמט אוצריא
   קובץ יחיד; אין צורך באינטרנט. נבדק בכרום ובאדג'.
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const yieldUI = () => (window.scheduler && typeof scheduler.yield === 'function') ? scheduler.yield() : new Promise(r => setTimeout(r, 0));
const SLICE = { t: 0 };
async function maybeYield(ms = 30){ const now = performance.now(); if (now - SLICE.t > ms) { await yieldUI(); SLICE.t = performance.now(); } }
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
  // the books' and the commentaries' fonts: any font of the computer, or those that come with the program (the default)
  const fam = f => `"${String(f).replace(/["\\]/g, '')}"`;
  if (S.font) r.setProperty('--font', `${fam(S.font)},"Noto Serif Hebrew",serif`); else r.removeProperty('--font');
  if (S.cfont) r.setProperty('--cfont', `${fam(S.cfont)},"Frank Ruehl CLM",serif`); else r.removeProperty('--cfont');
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
const CACHE_STORES = new Set(['idx', 'bloom', 'conv']);
const IDB = {
  db: null,
  cdb: null,
  // index + converted texts live in a separate database, so the older version of the program keeps working unchanged
  async open(st){ if (st && CACHE_STORES.has(st)) return this.openC(); return this.open0(); },
  async openC(){ if (this.cdb) return this.cdb; this.cdb = await new Promise((res, rej) => { const r = indexedDB.open('ohalei-kedem-cache', 1); r.onupgradeneeded = () => { const d = r.result; for (const st of CACHE_STORES) if (!d.objectStoreNames.contains(st)) d.createObjectStore(st); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); return this.cdb; },
  async open0(){ if (this.db) return this.db; this.db = await new Promise((res, rej) => { const r = indexedDB.open('ohalei-kedem', 3); r.onupgradeneeded = () => { const d = r.result; for (const st of ['kv', 'idx', 'files']) if (!d.objectStoreNames.contains(st)) d.createObjectStore(st); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); return this.db; },
  async get(k){ try { const db = await this.open(); return await new Promise((res) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); }); } catch(e){ return undefined; } },
  async set(k, v){ return this.put('kv', k, v); },
  async getFrom(st, k){ try { const db = await this.open(st); return await new Promise((res) => { const r = db.transaction(st).objectStore(st).get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); }); } catch(e){ return undefined; } },
  async keys(st){ try { const db = await this.open(st); return await new Promise((res) => { const r = db.transaction(st).objectStore(st).getAllKeys(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }); } catch(e){ return []; } },
  async put(st, k, v){ try { const db = await this.open(st); await new Promise((res) => { const tx = db.transaction(st, 'readwrite'); tx.objectStore(st).put(v, k); tx.oncomplete = res; tx.onerror = res; }); } catch(e){} },
  async del(st, k){ try { const db = await this.open(st); await new Promise((res) => { const tx = db.transaction(st, 'readwrite'); tx.objectStore(st).delete(k); tx.oncomplete = res; tx.onerror = res; }); } catch(e){} },
  async clear(st){ try { const db = await this.open(st); await new Promise((res) => { const tx = db.transaction(st, 'readwrite'); tx.objectStore(st).clear(); tx.oncomplete = res; tx.onerror = res; }); } catch(e){} }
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
async function scanLibrary(opts = {}){
  setProg(2); $('#libstat').textContent = 'סורק את התיקיות…';
  const raw = [];
  for (const r of LIB.roots) {
    if (opts.keepRaw && r.raw) { raw.push(...r.raw); continue; } // unchanged folders are not walked again
    const part = [];
    try {
      if (r.handle && r.handle.kind === 'file' || r.dbFile) await dbRootEntries(r, part);
      else if (r.idb) { for (const x of await addedFiles()) part.push({ path: x.key, name: x.name, getFile: async () => new File([x.blob], x.name, { lastModified: x.t }) }); }
      else if (r.handle) await walkHandle(r.handle, r.name, part);
      else for (const f of r.files) part.push({ path: r.name + '/' + f.webkitRelativePath.split('/').slice(1).join('/'), name: f.name, getFile: async () => f });
    } catch(e) { console.warn('scan failed', r.name, e); toast('לא ניתן לקרוא את התיקייה ' + r.name); }
    for (const x of part) x.mine = r.mine !== false;
    r.raw = part; raw.push(...part);
  }
  const cache = (await IDB.get('titles')) || {};
  const files = [];
  let i = 0;
  for (const f of raw) {
    i++;
    if (i % 50 === 0) { setProg(2 + 90 * i / raw.length); $('#libstat').textContent = `קורא כותרות ${i}/${raw.length}…`; await maybeYield(); }
    if (JUNK.test(f.name)) continue; // Word lock files (~$…), temp files, install logs
    const ext = (f.name.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
    const parts = f.path.split('/');
    const rec = { path: f.path, name: f.name.replace(/\.[^.]+$/, ''), ext, dirs: parts.slice(0, -1), getFile: f.getFile, supported: SUPPORTED.test(f.name), title: '', mine: f.mine !== false, cloud: !!f.cloud };
    if (rec.supported && f.db) { rec.size = f.size; rec.mtime = f.mtime; rec.title = f.title; rec.db = true; rec.dbPath = f.dbPath; rec.dbId = f.dbId; rec.dbLines = f.dbLines; if (f.author) rec._author = f.author; if (f.pack) { rec.pack = f.pack; rec.packCat = f.packCat; rec.ord = f.ord; } }
    else if (rec.supported) {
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
  // books hidden by the duplicates tool stay on disk, they are only left out of the program
  const hid = S.dupHidden || {}; LIB.allFiles = files;
  const shown = files.filter(f => !hid[f.path]);
  shown.forEach((f, idx) => f.id = idx);
  LIB.files = shown; LIB.byPath = new Map(shown.map(f => [f.path, f]));
  await prepareLinks();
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
/** the engine's answer for buildLinks (desktop: 45-library-engine.js); false = work it out here */
function linkCoreEngine(F){ return false; }
async function prepareLinks(){}
/** bases, editions and commentaries, from the names, titles and folders (the user's own links come after) */
function linkCoreJS(F){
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
}
function buildLinks(){
  const F = LIB.files.filter(f => f.supported);
  LIB.keyMap = new Map(); LIB.shortMap = new Map(); LIB.titleMap = new Map();
  if (!linkCoreEngine(F)) linkCoreJS(F);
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
  const b = await bookData(meta);
  CACHE.set(id, b);
  let total = 0; for (const x of CACHE.values()) total += x.size;
  for (const [k, x] of CACHE) { if (total < 60e6 || CACHE.size < 4) break; if (k !== id) { CACHE.delete(k); total -= x.size; } }
  return b;
}
/** a book ready to show (on the desktop the engine does all of it: 44-book-engine.js) */
async function bookData(meta){ return parseBook(await getBookText(meta), meta); }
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
/** mapOnto, after the engine had its say (48-map-engine.js); in the browser simply mapOnto */
async function mapOntoReady(c, b){ return mapOnto(c, b); }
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
  if (push) { if ((location.hash || '#') === h) route(); else location.hash = h; } else { history.replaceState(null, '', h); route(); }
}
function parseHash(){ const o = {}; location.hash.slice(1).split('&').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); }); return o; }
async function route(){
  const p = parseHash();
  if (!LIB.ready) return;
  pdfTeardown();
  if (ST.hl && ST.hl.path !== p.p) ST.hl = null;
  if (p.search) { ST.bookId = null; markTree(); setTimeout(markRail, 0); const run = SRCH.pendingRun; SRCH.pendingRun = false; renderSearchPage(run); syncTab(); return; }
  if (p.guide) { ST.bookId = null; markTree(); renderGuide(); syncTab(); markRail(); return; }
  if (p.libpage) { ST.bookId = null; markTree(); renderLibPage(); syncTab(); markRail(); return; }
  if (p.find) { ST.bookId = null; markTree(); renderFind(); syncTab(); markRail(); return; }
  if (p.sec) { ST.bookId = null; markTree(); renderSection(p.sec); syncTab(); markRail(); return; }
  if (p.dups) { ST.bookId = null; markTree(); renderDups(); syncTab(); markRail(); return; }
  if (p.editor) { go({}, false); return; } // (the edition editor was removed: an old tab of it shows the home page)
  markRail();
  if (!p.p) { ST.bookId = null; renderHome(); return; }
  const f = LIB.byPath.get(p.p);
  if (!f) { renderHome('הספר לא נמצא בספרייה: ' + p.p); return; }
  if ($('#panel').classList.contains('open') && $('#panel').dataset.book != f.id && $('.vcpanel, .toc', $('#panelbody'))) closePanel();
  ST.bookId = f.id; ST.unit = +p.u || 0; ST.sel = p.k || null; ST.line = p.l != null ? +p.l : null;
  ST.mode = p.m || (f.ext === 'pdf' ? (S.pdfMode || 'pdf') : null) || S.mode[corpusOf(f)] || 'mg';
  if (ST.mode === 'pdf' && f.ext !== 'pdf') ST.mode = S.mode[corpusOf(f)] || 'mg';
  // "source and translation" belongs to a book that has a paired book; it is never the default of other books
  if (!p.m && (ST.mode === 'par' || ST.mode === 'syn') && !(ST.mode === 'par' && pairOf(f))) ST.mode = 'mg';
  ST.pg = p.pg != null ? +p.pg : null;
  await showBook();
}
function place(extra = {}){ const f = LIB.files[ST.bookId]; return Object.assign({ p: f.path, u: ST.unit, m: ST.mode !== 'mgv' ? ST.mode : null, k: ST.sel, pg: ST.mode === 'pdf' && ST.pg ? ST.pg : null }, extra); }

/* ---------------- views ---------------- */
function setProg(p){ $('#prog').style.width = p ? p + '%' : '0'; }
function renderHome(msg){
  markTree(); setTimeout(syncTab, 0);
  const recent = (S.history || []).slice(0, 12);
  $('#view').innerHTML = `<div id="welcome">
    <div style="display:flex;gap:16px;align-items:center">${LOGO_IMG('84px')}<div><h1>@@APP_NAME@@</h1>
    <div style="color:var(--muted)">ספריית המקורות שלך — אופליין, עם מקראות גדולות וקישורים בין הספרים</div>
    <div style="margin-top:4px"><a href="${SITE}" target="_blank">@@APP_SITE_SHORT@@</a> · <a href="#guide=1">מדריך לתוכנה</a> · <a href="#search=1">חיפוש בכל הספרייה</a></div></div></div><br>
    ${msg ? `<div class="notice">${esc(msg)}</div>` : ''}
    ${LIB.ready ? `<div class="notice"><b>${LIB.files.filter(f=>f.supported).length.toLocaleString()}</b> ספרים בספרייה, מתוכם <b>${LIB.files.filter(f=>f.role==='comm'||f.role==='trans').length.toLocaleString()}</b> פירושים ותרגומים ו־<b>${LIB.files.filter(f=>f.role==='version').length.toLocaleString()}</b> נוסחים מקבילים שקושרו אוטומטית.</div>` : ''}
    ${LIB.ready ? homeTilesHtml() : ''}
    <h3>התחלה מהירה</h3>
    <div class="row">${['בראשית א','שמות כ','תהלים כג','משנה ברכות א','משנה ביצה א','בבלי ביצה ב.'].map(r=>`<button class="pbtn" data-go="${r}">${r}</button>`).join('')}</div>
    ${S.lastPlace && LIB.byPath.get(S.lastPlace.p) ? `<div class="row"><button class="big" id="hCont">▶ המשך מהמקום שבו הפסקתי: ${esc(LIB.byPath.get(S.lastPlace.p).title)}</button> <button class="big sec" id="hAdd">הוספת ספרים</button> <button class="big sec" id="hNav">ניווט מהיר</button></div>` : ''}
    ${recent.length ? `<h3>נקראו לאחרונה</h3>${recent.map((h,i)=>`<div class="res" data-hist="${i}"><span class="rt">${esc(h.title)}</span> ${esc(h.label||'')}</div>`).join('')}` : ''}
    <h3>טיפים</h3>
    <ul>
      <li>הקלידו מקום בתיבה שלמעלה (למשל <b>בראשית יב ג</b>) ולחצו Enter.</li>
      <li>במקראות גדולות: לחיצה על פסוק מסמנת אותו בכל המפרשים; הכפתור <b>כל המפרשים</b> מציג בלחיצה אחת את כל הפירושים לפסוק.</li>
      <li>חיצים ← → מעבירים פרק, ↑ ↓ מעבירים פסוק. <b>/</b> קופץ לתיבת המעבר.</li>
      <li><b>השוואה</b> מציגה שני נוסחים (או שני מפרשים) זה מול זה, וההבדלים מסומנים בצבע.</li>
      <li>אחרי בניית אינדקס (ספרייה) החיפוש מהיר, וליד כל פסוק מופיע <b>מצוטט ב…</b>.</li>
      <li>גם קובצי Word ‏(docx) ו־PDF עם טקסט מוצגים בספרייה.</li>
      <li>להוספת חיבורים: שימו קובצי txt בפורמט אוצריא (או Word / PDF) בתוך תיקיית הספרייה ולחצו <b>ספרייה ← סריקה מחדש</b>. ספר ששמו "X על Y" או שנמצא בתיקיית "מפרשי…" יתחבר אוטומטית לספר Y.</li>
    </ul></div>`;
  $$('[data-go]').forEach(b => b.onclick = () => gotoRef(b.dataset.go));
  $$('[data-hist]').forEach(d => d.onclick = () => { const h = S.history[+d.dataset.hist]; go(h.params); });
  if ($('#hCont')) { $('#hCont').onclick = () => go(S.lastPlace); $('#hAdd').onclick = () => openAddBooks(); $('#hNav').onclick = openNavigator; }
}

async function showBook(){
  const token = ++ST.loadingToken;
  const f = LIB.files[ST.bookId];
  markTree(f);
  if (ST.mode === 'pdf' && f.ext === 'pdf') { await renderPdfView(f, token); return; } // the original document, page by page
  // a book already in memory (the next chapter) is drawn at once, without a "loading" flash
  if (!CACHE.has(f.id)) $('#view').innerHTML = `<div id="content"><div class="loading">טוען את ${esc(f.title)}…</div></div>`;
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
    ${hasMG ? `<button class="bt ${ST.mode==='mgv'?'on':''}" data-mode="mgv" title="פסוק מוגדל וכל המפרשים בשני טורים מתחתיו (↑ ↓ למעבר פסוק)">מקראות גדולות</button>
    <button class="bt ${ST.mode==='mg'?'on':''}" data-mode="mg" title="כל הפרק עם טורי מפרשים">פרק</button>
    <button class="bt ${ST.mode==='cmp'?'on':''}" data-mode="cmp" title="השוואת נוסחים ומפרשים – ההבדלים מסומנים">השוואה</button>
    <button class="bt ${ST.mode==='verse'?'on':''}" data-mode="verse" title="פסוק אחר פסוק עם פירושיו">פסוק-פסוק</button>
    <button class="bt ${ST.mode==='plain'?'on':''}" data-mode="plain" title="טקסט בלבד">טקסט</button>
    <button class="bt" id="bComms" title="בחירת מפרשים">מפרשים (${f.children.length + f.versions.length})</button>
    <button class="bt" id="bAll" title="הצג את כל המפרשים בלחיצה אחת">כל המפרשים</button>` : ''}
    <button class="bt ${ST.mode==='par'?'on':''}" data-mode="par" title="מקור ותרגום זה מול זה (למשל ערבית ועברית)">מקור ותרגום</button>
    ${synInfoFor(f, b, b.units[ST.unit]) || (SYN.size && (f.coll === 'בבלי' || /משנה תורה|רמב/.test(f.path))) ? `<button class="bt ${ST.mode==='syn'?'on':''}" data-mode="syn" title="כתבי יד ודפוסים – סינופסיס">כ״י</button>` : ''}
    ${parent ? `<button class="bt" id="bParent" title="חזרה לספר הראשי שעליו נכתב הפירוש (M)">${esc(parent.title)}</button>` : ''}
    <button class="bt" id="bPrevBook" title="הספר הקודם בסדרה (Ctrl+→)">ספר קודם</button><button class="bt" id="bNextBook" title="הספר הבא בסדרה (Ctrl+←)">ספר הבא</button>
    <button class="bt" id="bNav" title="ניווט מהיר: ספר ← פרק ← פסוק (G)">${ICON('compass')}</button>
    <button class="bt" id="bNewWin" title="פתח בלשונית חדשה">${ICON('plus')}</button>
    <button class="bt" id="bToc" title="תוכן עניינים">תוכן</button>
    <button class="bt" id="bFind" title="חיפוש בספר זה">בספר</button>
    <button class="bt" id="bMark" title="הוסף סימניה">${ICON('bookmark')}</button>
    <button class="bt" id="bPrint" title="הדפסה">${ICON('printer')}</button>`;
  $('#view').innerHTML = ''; $('#view').appendChild(bar);
  const c = document.createElement('div'); c.id = 'content'; $('#view').appendChild(c);
  $('#selUnit').onchange = e => go(place({ u: +e.target.value, k: null }));
  $('#uPrev').onclick = () => stepUnit(-1); $('#uNext').onclick = () => stepUnit(1);
  if ($('#selParsha')) $('#selParsha').onchange = e => { const p = b.parsha[+e.target.value]; if (p) go(place({ u: p.u, k: p.k })); };
  $$('[data-mode]', bar).forEach(x => x.onclick = () => { ST.mode = x.dataset.mode; if (!['par', 'syn'].includes(ST.mode)) S.mode[corpusOf(f)] = ST.mode; save(); go(place({ m: ST.mode })); });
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
function stepUnit(d){ if (ST.mode === 'pdf' && $('.pdfv')) { pdfGoPage(PDFV.cur + d); return; } const b = CACHE.get(ST.bookId); if (!b) return; const u = ST.unit + d; if (u < 0 || u >= b.units.length) return; go(place({ u, k: null, l: null })); $('#main').scrollTop = 0; }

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
      content.innerHTML = baseDiv + (kids.length ? `<div class="mg">${boxes.join('')}</div>` : `<div class="notice">לא נבחרו מפרשים. לחצו על <b>מפרשים</b> או <b>כל המפרשים</b>.</div>`);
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
      const blocks = ((await mapOntoReady(c, b)).get(u.val)) || [];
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
    await pool(kids, 4, async k => { try { const c = await loadBook(k.id); maps.push({ k, c, m: (await mapOntoReady(c, b)).get(u.val) || [] }); } catch(e){} setProg(5 + 95 * (++done) / Math.max(1, kids.length)); });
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
    layoutRest($('#vm'));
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
    t.innerHTML = `<button data-a="all">כל המפרשים</button>${nr ? `<button data-a="src">מצוטט ב־${nr}</button>` : ''}<button data-a="copy">העתק</button><button data-a="bm">סימניה</button>`;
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
/** A long chapter is shown at once: the screen draws only the paragraphs it shows (content-visibility in
    shell.html), and right after that the rest are laid out in the background, a small part every frame, so
    that scrolling fast later never meets text that is not ready and the scroll bar soon has its true length */
function layoutRest(root){
  if (!root) return;
  const items = root.children; let i = 0;
  const step = () => {
    if (!root.isConnected) return;
    const t = performance.now();
    while (i < items.length && performance.now() - t < 4) { for (const end = Math.min(i + 10, items.length); i < end; i++) items[i].classList.add('laid'); items[i - 1].offsetHeight; }
    if (i < items.length) requestAnimationFrame(() => setTimeout(step, 0));
  };
  requestAnimationFrame(() => setTimeout(step, 0));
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
  layoutRest($('.plain'));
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
  if (pb.depth > 0) { const m = (await mapOntoReady(b, pb)).get(uk) || []; const bl = m.find(x => x.idx.includes(i)); if (bl) k = bl.key.includes('#') ? bl.key : null; }
  if (!S.sel[corpusOf(p)]) S.sel[corpusOf(p)] = defaultSel(p);
  const nl = norm(f.label); if (!S.sel[corpusOf(p)].includes(nl)) { S.sel[corpusOf(p)].unshift(nl); save(); }
  go({ p: p.path, u, k });
}
async function openParentAt(f, b){ const u = b.units[ST.unit]; const i = u ? u.start : 0; let j = i; while (j < b.E.length && (b.E[j].h || !b.E[j].addr || !b.E[j].addr.length)) j++; openParentAtEntry(f, b, j < b.E.length ? j : i); }
async function openChildAt(cid, b){
  const c = LIB.files[cid]; const cb = await loadBook(cid); const u = b.units[ST.unit];
  const ui = cb.unitOfVal.get(String(u.val));
  let idx = null;
  const m = (await mapOntoReady(cb, b)).get(u.val) || [];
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
      const c = await loadBook(kid.id); const m = (await mapOntoReady(c, b)).get(u.val) || [];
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
  const body = openPanel('סימניות והיסטוריה', `<h4>סימניות</h4>${bm.length ? bm.map((x, i) => `<div class="res" data-b="${i}"><span class="rt">${esc(x.title)}</span> ${esc(x.label || '')} <button class="pbtn" data-del="${i}" style="float:left;font-size:11px">מחק</button></div>`).join('') : '<div class="empty">אין סימניות עדיין (כפתור בסרגל הספר)</div>'}
   <h4 style="margin-top:16px">הערות והדגשות אישיות</h4>${Object.entries(S.notes || {}).flatMap(([p, o]) => Object.entries(o).flatMap(([k, arr]) => arr.map(m => ({ p, k, m })))).sort((a, b) => b.m.t - a.m.t).slice(0, 200).map(x => `<div class="res" data-np="${esc(x.p)}" data-nk="${esc(x.k)}"><span class="rt">${esc((LIB.byPath.get(x.p) || { title: x.p }).title)} ${esc(x.k.replace('#', ':'))}</span> ${x.m.note ? '' + esc(x.m.note.slice(0, 120)) : `<mark style="background:${x.m.color}">${esc(x.m.text.slice(0, 80))}</mark>`}</div>`).join('') || '<div class="empty">אין עדיין (סמנו טקסט ולחצו לחיצה ימנית)</div>'}
   <h4 style="margin-top:16px">היסטוריה</h4>${hi.map((x, i) => `<div class="res" data-h="${i}"><span class="rt">${esc(x.title)}</span> ${esc(x.label || '')}</div>`).join('') || '<div class="empty">ריק</div>'}
   <div class="row"><button class="pbtn" id="bmExp">ייצוא סימניות</button><button class="pbtn" id="hiClr">ניקוי היסטוריה</button></div>`);
  $$('[data-b]', body).forEach(d => d.onclick = ev => { if (ev.target.dataset.del) return; go(bm[+d.dataset.b].params); });
  $$('[data-del]', body).forEach(d => d.onclick = () => { S.bookmarks.splice(+d.dataset.del, 1); save(); openBookmarks(); });
  $$('[data-h]', body).forEach(d => d.onclick = () => go(hi[+d.dataset.h].params));
  $$('[data-np]', body).forEach(d => d.onclick = async () => { const f = LIB.byPath.get(d.dataset.np); if (!f) return; const b = await loadBook(f.id); const e = b.E.find(x => !x.h && lineKey(b, x) === d.dataset.nk); go({ p: f.path, u: e ? unitIndexOfEntry(b, b.E.indexOf(e)) : 0, k: d.dataset.nk }); });
  $('#hiClr').onclick = () => { S.history = []; save(); openBookmarks(); };
  $('#bmExp').onclick = () => { const blob = new Blob([JSON.stringify({ bookmarks: S.bookmarks, notes: S.notes }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'סימניות @@APP_NAME@@.json'; a.click(); };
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
    ${LIB.roots.map((r, i) => `<div class="res">${r.handle && r.handle.kind === 'file' || r.dbFile ? '' : ''} ${esc(r.name)} ${r.handle ? '' : '<small>(נטענה באופן זמני)</small>'} <button class="pbtn" data-rm="${i}" style="float:left">הסר</button></div>`).join('') || '<div class="empty">אין תיקיות</div>'}
    <div class="row"><button class="pbtn pri" id="lsFixed">מקומות הספרייה</button><button class="pbtn" id="lsDups">ניקוי כפולים</button></div>
    <div class="row"><button class="pbtn" id="lsAdd">הוספת תיקייה נוספת</button><button class="pbtn" id="lsAddDb">הוספת מאגר אוצריא (‎.db‎)</button><button class="pbtn" id="lsRescan">⟳ סריקה מחדש</button></div>
    <h4>תיקיית קליטה (קליטה אוטומטית)</h4>
    <div class="notice">סמנו תיקייה אחת או יותר. כל קובץ שיועתק אליהן (טקסט, Word, PDF…) ייקלט לבד, ישויך למאגר ויתווסף לאינדקס – בלי לחיצה נוספת. הבדיקה נעשית כל ${S.watchSec || 20} שניות כשהתוכנה פתוחה. מומלץ ליצור תיקייה קטנה ייעודית (למשל "קליטה") ולהוסיף אותה כתיקייה בספרייה.</div>
    ${LIB.roots.filter(r => r.handle && r.handle.kind !== 'file').map(r => `<label class="chk"><input type="checkbox" data-watch="${esc(r.name)}" ${(S.watch || []).includes(r.name) ? 'checked' : ''}> ${esc(r.name)}</label>`).join('') || '<div class="empty">אין תיקיות שנבחרו מהמחשב</div>'}
    <label class="chk"><input type="checkbox" id="lsAutoIdx" ${S.autoIndex ? 'checked' : ''}> לאנדקס אוטומטית כל ספר חדש או שהשתנה</label>
    <h4>אינדקס חיפוש ומקורות מצטטים</h4>
    <div class="notice">האינדקס מאיץ מאוד את החיפוש בכל הספרייה ומאפשר לראות ליד כל פסוק <b>"מצוטט ב…"</b> – כל המקומות בספרייה שמפנים אליו. בנייה ראשונה לוקחת כמה דקות (אפשר להמשיך לקרוא בינתיים); אחר כך מתעדכנים רק ספרים חדשים או שהשתנו.<br>מצב: <b>${INDEX.ready ? `מוכן (${INDEX.blooms.size.toLocaleString()} ספרים${INDEX.stale ? `, ${INDEX.stale} ממתינים לעדכון` : ''})` : 'לא נבנה'}</b> <span id="idxProg"></span></div>
    <div class="row"><button class="pbtn pri" id="lsIdx">${INDEX.building ? 'עצור בנייה' : INDEX.ready ? 'עדכון האינדקס' : 'בניית אינדקס'}</button><button class="pbtn" id="lsIdxRe">בנייה מחדש מאפס</button></div>
    <h4>הפעלה כאפליקציה</h4>
    <div class="notice">לפתיחה בחלון נפרד בלי סרגלי דפדפן: הריצו פעם אחת את הקובץ <b>"התקנת @@APP_NAME@@.bat"</b> שנמצא ליד הקובץ הזה. הוא יוצר קיצור דרך בשולחן העבודה ובתפריט התחל, עם סמל משלו.</div>
    <div class="row"><button class="pbtn" id="lsExport">שמירת הגדרות לקובץ</button><label class="pbtn">טעינת הגדרות<input type="file" id="lsImport" accept=".json" style="display:none"></label></div>`);
  $('#lsAdd').onclick = addRoot; $('#lsFixed').onclick = () => { closePanel(); fxSetup(); }; $('#lsDups').onclick = () => { closePanel(); go({ dups: 1 }); }; $('#lsAddDb').onclick = () => { closePanel(); addDbRoot(); };
  $$('[data-watch]', body).forEach(c => c.onchange = () => { S.watch = $$('[data-watch]', body).filter(x => x.checked).map(x => x.dataset.watch); save(); startWatch(); toast(S.watch.length ? 'תיקיית הקליטה פעילה' : 'הקליטה האוטומטית כבויה'); });
  $('#lsAutoIdx').onchange = e => { S.autoIndex = e.target.checked; save(); if (S.autoIndex) buildIndex(true); };
  $('#lsIdx').onclick = () => { buildIndex(true); setTimeout(openLibSettings, 300); };
  $('#lsIdxRe').onclick = async () => { if (INDEX.building) return; await IDB.clear('idx'); await IDB.clear('bloom'); buildIndex(false); setTimeout(openLibSettings, 300); };
  $('#lsRescan').onclick = async () => { CACHE.clear(); await scanLibrary(); afterScan(); toast('הספרייה עודכנה'); };
  $$('[data-rm]', body).forEach(b => b.onclick = async () => { await removeRoot(LIB.roots[+b.dataset.rm]); openLibSettings(); });
  $('#lsExport').onclick = () => { const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'הגדרות @@APP_NAME@@.json'; a.click(); };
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
      : `<table class="links">${list.map(f => `<tr><td><b>${esc(f.title)}</b><br><small style="color:var(--muted)">${esc(f.path)}</small><br>${f.target != null ? `${esc(LIB.files[f.target].title)} · <i>${esc(f.label)}</i> · ${f.role === 'version' ? 'נוסח' : f.role === 'trans' ? 'תרגום' : 'פירוש'}` : '<span style="color:var(--muted)">לא מקושר</span>'}</td><td style="width:60px"><button class="pbtn" data-edit="${f.id}">ערוך</button></td></tr>`).join('')}</table>`;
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
    <label class="chk"><input type="checkbox" id="sidx" ${S.useIndex ? 'checked' : ''} ${INDEX.ready ? '' : 'disabled'}> חיפוש מהיר באינדקס ${INDEX.ready ? '<small>(מילים שלמות, כולל אותיות השימוש)</small>' : '<small>(האינדקס עוד לא נבנה – ספרייה)</small>'}</label>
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
    await ensureBlooms();
    const qw = idxWords(q);
    if (qw.length) list = list.filter(bk => { const bl = INDEX.blooms.get(bk.path); if (!bl) return true; const ok = qw.every(w => bloomHas(bl, w)); if (!ok) skipped++; return ok; });
  }
  SEARCH.running = true; SEARCH.stop = false; $('#sgo').textContent = 'עצור';
  const res = $('#sres'); res.innerHTML = ''; let count = 0, filesDone = 0; const MAX = 3000;
  const t0 = performance.now();
  for (const bk of list) {
    if (SEARCH.stop || count >= MAX) break;
    filesDone++;
    if (filesDone % 10 === 0 && $('#sstat')) $('#sstat').textContent = `נסרקו ${filesDone}/${list.length} ספרים · ${count} תוצאות`;
    await maybeYield();
    let text; try { text = await getBookText(bk); } catch(e) { continue; }
    const lines = text.split(/\r?\n/); let head = '', head3 = '';
    const frag = [];
    for (let i = 0; i < lines.length && count < MAX; i++) {
      if ((i & 63) === 0) await maybeYield();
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
      for (const d of [...n.dirs.values()].sort(treeDirCmp)) {
        const open = openDirs.has(d.path);
        h += `<div class="tn dir ${open ? 'open' : ''}" data-dir="${esc(d.path)}" title="${esc(d.path)}">${esc(d.name)}</div>`;
        if (open) h += `<div class="kids">${rec(d)}</div>`;
      }
      for (const f of n.files.slice().sort(treeFileCmp)) h += fileNode(f);
      return h;
    };
    tree.innerHTML = rec(LIB.tree || { dirs: new Map(), files: [] });
  }
  markTree(ST.bookId != null ? LIB.files[ST.bookId] : null);
}
// the order of folders and books in the folder view (book packs give their own order)
function treeDirCmp(a, b){ return a.name.localeCompare(b.name, 'he'); }
function treeFileCmp(a, b){ return a.name.localeCompare(b.name, 'he'); }
function fileNode(f, showPath){
  const n = (f.children || []).length + (f.versions || []).length;
  return `<div class="tn file ${f.supported ? '' : 'unsupported'}" data-file="${f.id}" title="${esc(f.path)}${f.supported ? '' : ' – סוג קובץ שאינו נתמך'}">${esc(showPath ? f.title : f.name)}${n ? `<span class="badge">(${n})</span>` : ''}${showPath ? `<div style="font-size:11px;color:var(--muted)">${esc(f.dirs.slice(-2).join(' / '))}</div>` : ''}</div>`;
}
$('#tree').onclick = e => {
  const d = e.target.closest('[data-dir]');
  if (d) { const p = d.dataset.dir; openDirs.has(p) ? openDirs.delete(p) : openDirs.add(p); localStorage.setItem('ok-open', JSON.stringify([...openDirs])); SEARCH.folder = p; drawTree(); return; }
  const fl = e.target.closest('[data-file]');
  if (fl) { const f = LIB.files[+fl.dataset.file]; if (!f.supported) { toast(f.synKey ? 'זהו קובץ סינופסיס – הוא מוצג בכפתור כ״י בתוך הספר עצמו' : 'סוג הקובץ אינו נתמך'); return; } ST.hl = null; if (e.ctrlKey || e.metaKey) openInNewTab({ p: f.path }); else go({ p: f.path }); }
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
const zoom = d => { if (ST.mode === 'pdf' && $('.pdfv')) { pdfZoomStep(d > 0 ? 1 : -1); return; } S.fs = Math.max(12, Math.min(44, S.fs + d)); S.cfs = Math.max(11, Math.min(34, S.cfs + d * 0.75)); applySettings(); save(); };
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

