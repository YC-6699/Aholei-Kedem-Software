/* =====================================================================
   חלון ההגדרות: חלון גדול עם סרגל צד (מראה, טקסט, קריאה, מקראות גדולות,
   ספרייה, חיפוש, קיצורי מקשים, גיבוי ואיפוס, אודות), חיפוש בהגדרות,
   ומתגים / בוררים במקום תיבות סימון.  כל הגדרה נשמרת מיד.
   ===================================================================== */
Object.assign(ICONS, {
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20 2 2 0 0 0 2-2v-.5a2 2 0 0 1 2-2h1.5A4.5 4.5 0 0 0 22 13 10 10 0 0 0 12 2z"/>',
  type: '<path d="M4 7V5h16v2"/><path d="M12 5v14"/><path d="M9 19h6"/>',
  text: '<path d="M4 6h16M4 10h16M4 14h10M4 18h7"/>',
  reading: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M8 16h8"/>',
  backup: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
});

const SET_THEMES = [ // id, name, frame, page, text, accent
  ['clear', 'בהיר', '#eceef1', '#ffffff', '#1d2025', '#7a2e1f'],
  ['light', 'קלף', '#ebe3d3', '#fffdf8', '#2a2119', '#7b2d1e'],
  ['sepia', 'ספיה', '#e2d4b3', '#f8eed6', '#2a2119', '#7b2d1e'],
  ['slate', 'אפור', '#dce2e9', '#f8fafc', '#1e293b', '#1e4f7a'],
  ['dark', 'כהה', '#151619', '#232428', '#e4e4e6', '#e39b7d'],
  ['brown', 'חום כהה', '#100d0a', '#221d17', '#e9dfcd', '#e0906f'],
  ['navy', 'לילה כחול', '#0b1220', '#162033', '#dfe6f0', '#f0b37e'],
];
const SET_FONTS = ['Taamey Frank CLM', 'SBL Hebrew', 'Frank Ruehl CLM', 'FrankRuehl', 'David', 'Narkisim', 'Miriam', 'Times New Roman', 'Arial', 'Segoe UI'];
// the fonts that come with the program (reader/shell.html, ui/public/fonts), and the default of each choice
const SET_FONTS_OWN = ['Noto Serif Hebrew', 'Frank Ruehl CLM', 'Noto Rashi Hebrew'];
const SET_FONT_DEF = { font: 'Noto Serif Hebrew', cfont: 'Frank Ruehl CLM' };
// the Hebrew fonts installed on the computer, from the engine: [{family, niqqud, teamim}] (null = not read yet)
const SETF = { sys: null, loading: false };
function setFontOpts(k){
  const cur = S[k] || '', books = k === 'font';
  const opt = (v, n) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(n || v)}</option>`;
  const own = SET_FONTS_OWN.filter(f => f !== SET_FONT_DEF[k]);
  let sys;
  if (!DESK) sys = SET_FONTS.filter(f => !SET_FONTS_OWN.includes(f)).map(f => opt(f)).join('');
  else if (!SETF.sys) sys = `<option disabled>טוען את הגופנים של המחשב…</option>`;
  else sys = SETF.sys.filter(f => !SET_FONTS_OWN.includes(f.family)).map(f => opt(f.family, f.family + (books && !f.teamim ? (f.niqqud ? ' (בלי טעמים)' : ' (בלי ניקוד)') : ''))).join('') || `<option disabled>לא נמצאו במחשב גופנים עבריים נוספים</option>`;
  const known = !cur || SET_FONTS_OWN.includes(cur) || (DESK ? (SETF.sys || []).some(f => f.family === cur) || !SETF.sys : SET_FONTS.includes(cur));
  return opt('', `ברירת מחדל (${SET_FONT_DEF[k]})`) + (known ? '' : opt(cur, cur + ' (לא נמצא במחשב)'))
    + `<optgroup label="מובנים בתוכנה">${own.map(f => opt(f)).join('')}</optgroup><optgroup label="מותקנים במחשב">${sys}</optgroup>`;
}
async function setFontsLoad(){
  if (!DESK || SETF.sys || SETF.loading) return;
  SETF.loading = true;
  try { SETF.sys = await DESK.call('fonts_list', {}); } catch(e) { SETF.sys = []; console.warn('fonts', e); }
  SETF.loading = false;
  $$('select[data-font]').forEach(el => { el.innerHTML = setFontOpts(el.dataset.font); });
}
// settings that need the open book drawn again
const SET_REDRAW = new Set(['nikud', 'teamim', 'vn', 'flow', 'vtools', 'showEmpty', 'boxChapter', 'hashem', 'layout', 'fnMode', 'vcols']);

/* ---------- row kinds ---------- */
const sw = (k, t, d) => ({ kind: 'toggle', k, t, d });
const seg = (k, t, d, opts) => ({ kind: 'seg', k, t, d, opts });
const rng = (k, t, d, min, max, step = 1) => ({ kind: 'range', k, t, d, min, max, step });
const act = (t, d, btn, run, opt = {}) => Object.assign({ kind: 'action', t, d, btn, run }, opt);
const htm = (t, d, html, wire) => ({ kind: 'html', t, d, html, wire });

function setSections(){
  const desk = typeof DESK !== 'undefined' && DESK;
  const app = desk && DESK.T;
  const close = () => setClose();
  return [
    { id: 'look', name: 'מראה', icon: 'palette', groups: [
      { name: 'ערכת נושא', rows: [{ kind: 'themes', t: 'ערכת נושא', d: 'צבעי החלון, הדף והטקסט' }] },
      { name: 'כתב', rows: [
        { kind: 'font', k: 'font', t: 'גופן הספרים', d: 'הטקסט של הספרים עצמם. אפשר לבחור כל גופן עברי שמותקן במחשב' },
        { kind: 'font', k: 'cfont', t: 'גופן המפרשים', d: 'המפרשים שליד הטקסט ובמקראות גדולות' },
        rng('fs', 'גודל הטקסט', '', 14, 40),
        rng('cfs', 'גודל המפרשים', '', 12, 30),
        rng('lh', 'מרווח שורות', '', 1.2, 2.6, 0.05),
        Object.assign(sw('justify', 'יישור לשני הצדדים', 'שורות ישרות משני צידי העמוד'), { on: () => S.justify !== false }),
        sw('rashi', 'כתב רש״י למפרשים', ''),
      ] },
    ] },
    { id: 'text', name: 'טקסט', icon: 'text', groups: [
      { name: 'ניקוד וטעמים', rows: [
        sw('nikud', 'ניקוד', ''), sw('teamim', 'טעמי המקרא', ''),
        sw('shva', 'סימון שווא נע', ''), sw('dagesh', 'סימון דגש חזק', ''),
      ] },
      { name: 'מספרים וסימונים', rows: [
        sw('vn', 'מספרי פסוקים', ''), sw('aliyah', 'פרשות ועליות', ''),
        sw('par', 'פרשיות פתוחות וסתומות', 'הסימנים {פ} ו־{ס}'),
        sw('pg', 'עמודי הדפוס', 'בספרים מפרויקט פרידברג'),
        sw('emnm', 'עין משפט', 'סימני עין משפט נר מצוה'),
      ] },
      { name: 'נוסח', rows: [
        sw('hashem', 'כינוי לשמות ה׳', 'ה׳, אלקים'),
        sw('abb', 'פתיחת ראשי תיבות', ''),
        sw('censor', 'נוסח הצנזורה', 'במקום הנוסח המקורי'),
      ] },
    ] },
    { id: 'read', name: 'קריאה', icon: 'reading', groups: [
      { name: 'הערות שוליים', rows: [
        sw('fn', 'הערות שוליים', 'מספר קטן בטקסט, ולחיצה עליו מציגה את ההערה'),
        seg('fnMode', 'מקום ההערות', '', [['pane', 'בתחתית'], ['popup', 'בחלון קופץ'], ['bottom', 'ליד הפסוק']]),
        sw('fninline', 'ההערות בתוך הטקסט', ''),
      ] },
      { name: 'פעולות', rows: [
        sw('ctxmenu', 'תפריט בלחיצה ימנית', 'על טקסט מסומן: העתקה, חיפוש, מילון ועוד'),
        sw('dictClick', 'מילון בלחיצה כפולה', ''),
        sw('infinite', 'גלילה רציפה', 'הפרק הבא נטען בסוף הפרק'),
      ] },
    ] },
    { id: 'mg', name: 'מקראות גדולות', icon: 'columns', groups: [
      { name: 'תצוגת פסוק', rows: [
        rng('vcols', 'טורים', '', 1, 4), rng('vboxh', 'גובה תיבת מפרש', '', 15, 120, 5),
        sw('showEmpty', 'גם מפרשים בלי פירוש לפסוק', ''),
        sw('boxChapter', 'כל הפרק בכל תיבה', 'גלול לפסוק הנוכחי'),
      ] },
      { name: 'תצוגת פרק', rows: [
        rng('mgcols', 'טורים', '', 1, 6), rng('boxh', 'גובה תיבת פירוש', '', 25, 150, 5),
        seg('layout', 'פריסה', '', [['below', 'מפרשים מתחת'], ['around', 'צורת הדף']]),
      ] },
      { name: 'כללי', rows: [
        sw('sync', 'גלילת המפרשים עם הפסוק', ''),
        sw('flow', 'טקסט רציף', 'הפסוקים ברצף, כמו בספר'),
        sw('vtools', 'כפתורים ליד פסוק מסומן', ''),
      ] },
    ] },
    { id: 'lib', name: 'ספרייה', icon: 'library', groups: [
      { name: 'תיקיות', rows: [
        act('מקומות הספרייה', 'הספריות להורדה, ספרייה שקיבלתם והתיקיות שלך', 'ניהול', () => { close(); fxSetup(); }),
        act('הוספת ספרים', 'Word, PDF או טקסט, גם בגרירה לחלון', 'הוספה', () => openAddBooks()),
        act('סריקה מחדש', 'קריאה מחדש של כל התיקיות', 'סריקה', async () => { CACHE.clear(); await scanLibrary(); afterScan(); toast('הספרייה עודכנה'); }),
        act('קישורים בין ספרים', 'פירושים ותרגומים שמקושרים לספרים', 'ניהול', () => (typeof openOtzPanel === 'function' ? openOtzPanel() : openLinks())),
        act('ניקוי כפולים', 'הסתרת ספרים כפולים בתוכנה בלבד', 'פתיחה', () => { close(); go({ dups: 1 }); }),
      ] },
      { name: 'קליטה אוטומטית', rows: [
        htm('תיקיית קליטה', 'קובץ שמועתק לתיקייה מסומנת נקלט לבד', () => {
          const rs = LIB.roots.filter(r => r.handle && r.handle.kind !== 'file');
          return rs.length ? `<div class="setchips">${rs.map(r => `<button class="setchip ${(S.watch || []).includes(r.name) ? 'on' : ''}" data-watch="${esc(r.name)}">${esc(r.name)}</button>`).join('')}</div>` : '<span class="setmuted">אין תיקיות</span>';
        }, box => $$('[data-watch]', box).forEach(b => b.onclick = () => {
          b.classList.toggle('on'); S.watch = $$('[data-watch].on', box).map(x => x.dataset.watch); save(); startWatch();
        })),
        ...(desk ? [] : [Object.assign(sw('autoIndex', 'אינדקס לספרים חדשים', 'ספר חדש או שהשתנה נכנס לאינדקס לבד'), { after: () => { if (S.autoIndex) buildIndex(true); } })]),
      ] },
    ] },
    { id: 'search', name: 'חיפוש', icon: 'search', groups: [
      { name: 'אינדקס החיפוש', rows: desk ? [
        htm('מצב האינדקס', 'התוכנה בונה אותו לבד ומעדכנת כל ספר חדש או שהשתנה. ממנו החיפוש בספרייה ו"מצוטט ב…" ליד כל פסוק', () => {
          const s = FAST.st; if (!s || !s.books) return '<span class="setmuted">ממתין לספרייה</span>';
          return `<span class="setmuted">${s.pending ? `בבנייה · ${s.ok.toLocaleString()} מתוך ${(s.books - s.skip.length).toLocaleString()} ספרים` : `מוכן · ${s.ok.toLocaleString()} ספרים`}</span>`;
        }),
      ] : [
        htm('מצב האינדקס', 'מאיץ את החיפוש ומראה ליד כל פסוק היכן הוא מצוטט', () =>
          `<span class="setmuted">${INDEX.building ? 'בבנייה' : INDEX.ready ? `מוכן · ${INDEX.blooms.size.toLocaleString()} ספרים${INDEX.stale ? ` · ${INDEX.stale} ממתינים` : ''}` : 'לא נבנה'} <span id="idxProg"></span></span>`),
        act('עדכון האינדקס', 'רק ספרים חדשים או שהשתנו', INDEX.building ? 'עצירה' : INDEX.ready ? 'עדכון' : 'בנייה', () => { buildIndex(true); setTimeout(() => setShow('search'), 300); }, { pri: true }),
        act('בנייה מחדש', 'מאפס, לכל הספרייה', 'בנייה', async () => { if (INDEX.building) return; await IDB.clear('idx'); await IDB.clear('bloom'); buildIndex(false); setTimeout(() => setShow('search'), 300); }),
      ] },
      ...(desk ? [{ name: 'חיפוש בקבצים', rows: [
        act('חיפוש בקובצי Word ו־PDF', 'החיפוש בכל הקבצים שבתיקיות, בחלונית הצד', 'פתיחה', () => deskSearchWindow()),
      ] }] : []),
    ] },
    { id: 'keys', name: 'קיצורי מקשים', icon: 'keyboard', groups: [
      { name: '', rows: [{ kind: 'keys', t: 'קיצורי מקשים', d: '' }] },
    ] },
    { id: 'backup', name: 'גיבוי ואיפוס', icon: 'backup', groups: [
      { name: 'גיבוי', rows: [
        act('שמירת ההגדרות לקובץ', 'כולל סימניות והערות אישיות', 'שמירה', () => { const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'הגדרות @@APP_NAME@@.json'; a.click(); }),
        htm('טעינת הגדרות מקובץ', 'מחליף את ההגדרות הנוכחיות', () => `<label class="setbtn">טעינה<input type="file" id="setImport" accept=".json" hidden></label>`,
          box => { $('#setImport', box).onchange = async e => { try { const o = JSON.parse(await e.target.files[0].text()); Object.assign(S, o); save(); applySettings(); buildLinks(); buildTree(); toast('ההגדרות נטענו'); setShow('backup'); } catch(err) { toast('קובץ לא תקין'); } }; }),
      ] },
      { name: 'איפוס', rows: [
        act('מחיקת הספרייה מהתוכנה', 'האינדקס ורשימת הספרים. הקבצים במחשב לא נמחקים', 'מחיקה', () => wipeLibrary(), { danger: true }),
      ] },
    ] },
    { id: 'about', name: 'אודות', icon: 'info', groups: [
      { name: '', rows: [{ kind: 'about', t: 'אודות @@APP_NAME@@', d: '' }] },
      { name: 'עדכונים', rows: [
        ...(app ? [
          act('בדיקת עדכונים', 'גרסה מותקנת: @@APP_VERSION@@', 'בדיקה', () => openUpdatePanel(), { pri: true }),
          Object.assign(sw('packAuto', 'עדכון הספריות מעצמן', 'בכל הפעלה התוכנה בודקת אם יש ספרים חדשים או מתוקנים, ומורידה רק את השינויים'), { on: () => S.packAuto !== false }),
          Object.assign(sw('updAuto', 'בדיקה בכל הפעלה', 'הודעה כשיוצאת גרסה חדשה'), { on: () => S.updAuto !== false }),
        ] : [htm('גרסה', '', () => '<span class="setmuted">@@APP_VERSION@@</span>')]),
      ] },
      { name: 'עזרה', rows: [
        act('מדריך לתוכנה', '', 'פתיחה', () => { close(); go({ guide: 1 }); }),
        act('אתר @@APP_NAME@@', '@@APP_SITE_SHORT@@', 'מעבר', () => okOpenUrl(SITE)),
      ] },
    ] },
  ];
}

/* ---------- drawing ---------- */
const SETW = { cur: 'look', q: '' };
function setRowHtml(r, i){
  const head = `<div class="sett"><b>${r.t}</b>${r.d ? `<small>${r.d}</small>` : ''}</div>`;
  const on = r.on ? r.on() : !!S[r.k];
  let ctl = '';
  if (r.kind === 'toggle') ctl = `<button class="setsw ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(r.t)}" data-i="${i}"><i></i></button>`;
  else if (r.kind === 'seg') { const v = S[r.k] || r.opts[0][0]; ctl = `<div class="setseg" data-i="${i}">${r.opts.map(([x, n]) => `<button data-v="${x}" class="${v === x ? 'on' : ''}">${n}</button>`).join('')}</div>`; }
  else if (r.kind === 'range') ctl = `<div class="setrng"><input type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${S[r.k]}" data-i="${i}" aria-label="${esc(r.t)}"><output>${S[r.k]}</output></div>`;
  else if (r.kind === 'action') ctl = `<button class="setbtn ${r.pri ? 'pri' : ''} ${r.danger ? 'danger' : ''}" data-i="${i}">${r.btn}</button>`;
  else if (r.kind === 'html') ctl = `<div class="setctl" data-i="${i}">${r.html()}</div>`;
  else if (r.kind === 'font') { ctl = `<select class="setsel" data-i="${i}" data-font="${r.k}" aria-label="${esc(r.t)}">${setFontOpts(r.k)}</select>`; setFontsLoad(); }
  else if (r.kind === 'themes') return `<div class="setrow wide" data-i="${i}">${head}<div class="setthemes">${SET_THEMES.map(([id, n, fr, pg, ink, ac]) =>
    `<button data-theme="${id}" class="${(S.theme || 'clear') === id ? 'on' : ''}"><span class="prev" style="background:${fr}"><span style="background:${pg};color:${ink}"><b style="background:${ac}"></b><i style="background:${ink}"></i><i style="background:${ink}"></i></span></span>${n}</button>`).join('')}</div></div>`;
  else if (r.kind === 'keys') return `<div class="setrow wide setkeys">${setKeysHtml()}</div>`;
  else if (r.kind === 'about') return `<div class="setrow wide setabout"><span class="logo">${typeof LOGO_SRC !== 'undefined' && LOGO_SRC ? LOGO_IMG('56px') : ''}</span><div><h3>@@APP_NAME@@</h3><div class="setmuted">גרסה @@APP_VERSION@@</div><p>ספרייה תורנית לקריאה, לעיון ולחיפוש, מתוך התיקיות שבמחשב שלך.</p><p class="setmuted">התוכנה רק קוראת את הקבצים. היא לא משנה, לא מזיזה ולא מוחקת שום קובץ.</p></div></div>`;
  return `<div class="setrow">${head}${ctl}</div>`;
}
function setKeysHtml(){
  if (SETW.keys) return SETW.keys;
  // the shortcuts table of the help panel, taken as it is
  const op = openPanel; let h = '';
  openPanel = (t, x) => { h = x; return document.createElement('div'); };
  try { openHelp(); } catch(e) {} finally { openPanel = op; }
  return SETW.keys = h;
}
function setShow(id){
  if (!$('#okSet')) return;
  SETW.cur = id || SETW.cur;
  const secs = setSections(), rows = [];
  const q = SETW.q.trim();
  let html = '';
  const groupHtml = (g) => `${g.name ? `<h4>${g.name}</h4>` : ''}<div class="setcard">${g.rows.map(r => { rows.push(r); return setRowHtml(r, rows.length - 1); }).join('')}</div>`;
  if (q) {
    const m = r => (r.t + ' ' + (r.d || '')).includes(q);
    for (const s of secs) for (const g of s.groups) { const rs = g.rows.filter(r => r.kind !== 'keys' && r.kind !== 'about' && m(r)); if (rs.length) html += groupHtml({ name: s.name + (g.name ? ' · ' + g.name : ''), rows: rs }); }
    html = `<h2>חיפוש: ${esc(q)}</h2>` + (html || '<div class="setmuted" style="padding:20px 0">לא נמצאה הגדרה מתאימה</div>');
  } else {
    const s = secs.find(x => x.id === SETW.cur) || secs[0]; SETW.cur = s.id;
    html = `<h2>${s.name}</h2>` + s.groups.map(groupHtml).join('');
  }
  $$('#okSet .setnav button').forEach(b => b.classList.toggle('on', !q && b.dataset.sec === SETW.cur));
  const body = $('#okSet .setbody'); body.innerHTML = html; body.scrollTop = 0;
  const after = r => { applySettings(); save(); if (SET_REDRAW.has(r.k)) rerender(); if (r.after) r.after(); };
  $$('[data-i]', body).forEach(el => {
    const r = rows[+el.dataset.i]; if (!r) return;
    if (r.kind === 'toggle') el.onclick = () => { const v = !(r.on ? r.on() : !!S[r.k]); S[r.k] = v; el.classList.toggle('on', v); el.setAttribute('aria-checked', v); after(r); };
    else if (r.kind === 'seg') $$('button', el).forEach(b => b.onclick = () => { S[r.k] = b.dataset.v; $$('button', el).forEach(x => x.classList.toggle('on', x === b)); after(r); });
    else if (r.kind === 'range') { el.oninput = () => { S[r.k] = +el.value; el.nextElementSibling.textContent = el.value; applySettings(); save(); }; el.onchange = () => after(r); }
    else if (r.kind === 'action') el.onclick = () => r.run();
    else if (r.kind === 'html' && r.wire) r.wire(el);
    else if (r.kind === 'font') el.onchange = () => { S[r.k] = el.value; after(r); };
    else if (r.kind === 'themes') $$('[data-theme]', el).forEach(b => b.onclick = () => { S.theme = b.dataset.theme; $$('[data-theme]', el).forEach(x => x.classList.toggle('on', x === b)); applySettings(); save(); });
  });
}
function openSettings(sec){
  closePanel();
  let w = $('#okSet');
  if (!w) {
    w = document.createElement('div'); w.id = 'okSet';
    w.innerHTML = `<div class="setwin" role="dialog" aria-label="הגדרות">
      <nav class="setnav"><h1>הגדרות</h1>${setSections().map(s => `<button data-sec="${s.id}">${ICON(s.icon)}<span>${s.name}</span></button>`).join('')}</nav>
      <div class="setmain"><div class="settop"><label class="setq">${ICON('search')}<input type="search" placeholder="חיפוש בהגדרות" aria-label="חיפוש בהגדרות"></label><button class="setx" title="סגירה (Esc)" aria-label="סגירה">${ICON('close')}</button></div><div class="setbody"></div></div>
    </div>`;
    document.body.appendChild(w);
    w.onclick = e => { if (e.target === w) setClose(); };
    $('.setx', w).onclick = setClose;
    $$('.setnav button', w).forEach(b => b.onclick = () => { SETW.q = ''; $('.setq input', w).value = ''; setShow(b.dataset.sec); });
    $('.setq input', w).oninput = e => { SETW.q = e.target.value; setShow(); };
  }
  SETW.q = ''; $('.setq input', w).value = '';
  document.body.classList.add('set-open');
  setShow(sec || SETW.cur);
}
function setClose(){ document.body.classList.remove('set-open'); }
// Esc closes the settings (a window opened above them closes first)
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !document.body.classList.contains('set-open')) return;
  if ($('#panel').classList.contains('open') || (typeof K5 !== 'undefined' && K5.pops.length)) return;
  e.stopPropagation(); setClose();
}, true);

// every way into the settings opens this window
openSettings5 = () => openSettings();
openView = () => openSettings('look');
openLibSettings = () => openSettings('lib');
