/* =====================================================================
   מאגרים (קטגוריות) – חלוקה פנימית בלי להזיז קבצים
   ===================================================================== */
const CAT_DEFAULT = ['מכון תורת הגאונים','מקרא','מפרשי המקרא','תרגומים','משנה','תוספתא','מדרשי הלכה','תלמוד בבלי','תלמוד ירושלמי','מפרשי התלמוד','מדרשי אגדה','ספרות הגאונים','הלכה','שו״ת','מחשבה ומוסר','קבלה וחסידות','תפילה ופיוט','בית שני','ערבית־יהודית','מילונים ודקדוק','תעודות, איגרות והיסטוריה','ספרות יפה ושירה','ספרות מחקר','כללי'];
const CAT_RULES = [
  [/ערבית[ ־-]?יהודית|Peirush HaMishnah|פיהמ"?ש|מקור הערבי/, 'ערבית־יהודית'],
  [/מחקר|מחקרים|מבואות|מאמרים|אסופת מאמרים|עיון וחקר|הוראות שימוש|כתבי עת/, 'ספרות מחקר'],
  [/גאונים|(^|\s)גאון(?!\S)|ספרות הגאונים|אוצר הגאונים|תורת הגאונים/, 'ספרות הגאונים'],
  [/מילון|מילונים|דקדוק|^ערוך|הערוך|ערוך השלם|שרשים|השרשים|מחברת|אנציקלופדי|לקסיקון|מסורה|ספרות עזר/, 'מילונים ודקדוק'],
  [/^תרגום|תרגומים|דתרגום|פשיטתא|אונקלוס|השבעים|השומרוני|תפסיר/, 'תרגומים'],
  [/מפרשי הש״ס|מפרשי הש"ס|מפרשי התלמוד|תלמוד\/(בבלי|ירושלמי)\/(ראשונים|אחרונים|מחברי)|^ריף$|ראשונים על התלמוד|אחרונים על התלמוד/, 'מפרשי התלמוד'],
  [/תלמוד ירושלמי|^ירושלמי$|^ירושלמי /, 'תלמוד ירושלמי'],
  [/תלמוד בבלי|^בבלי$|^בבלי |מסכתות קטנות|^תלמוד$|תלמודים/, 'תלמוד בבלי'],
  [/מפרשי המקרא|פרשני על|מפרשי התנ|תנך\/(ראשונים|אחרונים|מחברי זמננו)|תנ״ך\/(ראשונים|אחרונים)/, 'מפרשי המקרא'],
  [/^תנ״ך$|^תנך$|^תנ"ך$|^תורה$|^נביאים$|^כתובים$|^מקרא$|^חמשה חומשי תורה$/, 'מקרא'],
  [/תוספתא/, 'תוספתא'],
  [/^משנה$|משנה ותוספתא|^משניות|^משנה (?!תורה)/, 'משנה'],
  [/מדרשי הלכה|מכילתא|(^| )ספרא( |$)|^ספרי( |$)/, 'מדרשי הלכה'],
  [/מדרש|מדרשים|אגדה|ילקוט/, 'מדרשי אגדה'],
  [/שאלות ותשובות|^שות$|שו"ת|שו״ת|תשובות/, 'שו״ת'],
  [/הלכה|רמב״ם, טור|רמב"ם|משנה תורה|שולחן ערוך|ספרי מצוות|^טור|פוסקים/, 'הלכה'],
  [/קבלה|זהר|זוהר|חסידות|בעל הסולם/, 'קבלה וחסידות'],
  [/מחשבה|מחשבת ישראל|מוסר|פילוסופיה/, 'מחשבה ומוסר'],
  [/תפילה|סידור|סדר התפילה|פיוט|הגדה|שירת ספרד/, 'תפילה ופיוט'],
  [/בית שני|קומראן|פילון|יוספוס|יוסף בן מתתיהו|ספרים חיצונים|מגילות מדבר|מגילות קומראן|מגילות ים המלח/, 'בית שני'],
  [/איגרות|אגרות|תעודות|שטרות|אפיגרפיה|היסטוריה|זכרונות|מכתבים/, 'תעודות, איגרות והיסטוריה'],
  [/ספרות יפה|שירה|פרוזה|מחזות|משלים|בן־יהודה|פרויקט בן/, 'ספרות יפה ושירה'],
];
function catOrder(){ const list = (S.cats && S.cats.length) ? S.cats.slice() : CAT_DEFAULT.map(n => ({ name: n })); for (const n of CAT_DEFAULT) if (!list.some(c => c.name === n)) list.push({ name: n }); for (const n of Object.values(S.catMap || {})) if (!list.some(c => c.name === n)) list.push({ name: n }); return list; }
function categoryOf(f){
  if (f._cat) return f._cat;
  if (f.dirs[0] === MACHON) return (f._cat = MACHON); // the institute folder keeps its own order
  const rules = S.catMap || {};
  // user assignments: the longest matching path prefix wins
  let best = null, bl = -1;
  for (const p in rules) if ((f.path === p || f.path.startsWith(p + '/')) && p.length > bl) { best = rules[p]; bl = p.length; }
  if (best) return (f._cat = best);
  if (f.coll && TANAKH_N.has(norm(f.name)) && f.role == null) return (f._cat = 'מקרא');
  if (f.role === 'trans') return (f._cat = 'תרגומים');
  const segs = f.dirs.slice(1).concat([f.title]);
  for (let i = segs.length - 1; i >= 0; i--) for (const [re, c] of CAT_RULES) if (re.test(segs[i])) return (f._cat = c);
  if (TANAKH_N.has(norm(f.name)) && f.role == null) return (f._cat = 'מקרא');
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
