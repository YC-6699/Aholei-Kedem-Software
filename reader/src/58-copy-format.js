/* =====================================================================
   צורת ההעתקה: המקור (citeText, בתבנית שבהגדרות ← העתקה, בדומה לבר אילן),
   ניקוי הטקסט המועתק (ניקוד, טעמים, אותיות ציון, פיסוק בתלמוד, פסוקים),
   ומדור ההגדרות "העתקה". תפריט ההקשר עצמו (56-context.js) קורא לכאן.
   ===================================================================== */
const CITE_DEF = { pos: 'after', br: '()', name: 'full', word: false, gersh: false, sep: ', ', daf: 'dot' };
const COPY_DEF = { nik: true, tea: true, letters: true, tpunct: false, join: true, vnum: false };
S.cite = Object.assign({}, CITE_DEF, S.cite || {});
S.copyOpt = Object.assign({}, COPY_DEF, S.copyOpt || {});

/* ---------- the source of a place, in the chosen form ---------- */
const SHORT_NAMES = { 'בראשית': 'בר׳', 'שמות': 'שמ׳', 'ויקרא': 'ויק׳', 'במדבר': 'במ׳', 'דברים': 'דב׳', 'יהושע': 'יהו׳', 'שופטים': 'שופ׳', 'שמואל א': 'ש״א', 'שמואל ב': 'ש״ב', 'מלכים א': 'מ״א', 'מלכים ב': 'מ״ב', 'ישעיהו': 'יש׳', 'ירמיהו': 'יר׳', 'יחזקאל': 'יח׳', 'תהלים': 'תה׳', 'משלי': 'מש׳', 'איוב': 'איוב', 'שיר השירים': 'שה״ש', 'קהלת': 'קה׳', 'דברי הימים א': 'דה״א', 'דברי הימים ב': 'דה״ב', 'אורח חיים': 'או״ח', 'יורה דעה': 'יו״ד', 'אבן העזר': 'אה״ע', 'חושן משפט': 'חו״מ' };
function citeNum(n){ const h = heb(n); return S.cite.gersh ? h : h.replace(/[׳״]/g, ''); }
function citeLevel(word, n){ return (S.cite.word ? word + ' ' : '') + citeNum(n); }
// the second level of a line: the seif / halacha of a heading inside the unit, or else the line's own number
function citeSub(b, i){ const e = b.E[i]; if (!e) return null; if (b.depth >= 2 && e.addr && e.addr.length >= 2) return e.addr[1]; return e.ord || null; }
function citeText(f, b, i1, i2){
  const c = baseOfFile(f), t = f.target != null ? null : f;
  if (!t || !c) return citeOf(f, b, i1);
  const u = b.units[unitIndexOfEntry(b, i1)]; const n = u ? numOf(u) : null;
  const s1 = citeSub(b, i1), s2 = i2 != null && i2 !== i1 ? citeSub(b, i2) : null;
  const short = S.cite.name === 'short';
  const nm = x => short && SHORT_NAMES[x] ? SHORT_NAMES[x] : x;
  const range = (w, a, z) => citeLevel(w, a) + (z && z !== a ? '–' + citeNum(z) : '');
  const sep = S.cite.word ? ' ' : S.cite.sep;
  const two = (w1, a, w2) => (n != null ? citeLevel(w1, a) : (u && u.title) || '') + (s1 ? sep + range(w2, s1, s2) : '');
  const mas = () => (typeof masName === 'function' ? masName(t) : t.name);
  if (c === 'tanakh') return nm(t.name) + ' ' + two('פרק', n, 'פסוק');
  if (c === 'משנה') return (short ? 'מ׳ ' : 'משנה ') + mas() + ' ' + two('פרק', n, 'משנה');
  if (c === 'תוספתא') return (short ? 'תוספ׳ ' : 'תוספתא ') + mas() + ' ' + two('פרק', n, 'הלכה');
  if (c === 'ירושלמי') return (short ? 'ירו׳ ' : 'ירושלמי ') + mas() + ' ' + two('פרק', n, 'הלכה');
  if (c === 'בבלי') {
    if (n == null) return 'בבלי ' + mas() + ' ' + ((u && u.title) || '');
    const daf = Math.floor(n / 2), b2 = n % 2;
    const amud = S.cite.word ? `דף ${citeNum(daf)} עמוד ${b2 ? 'ב' : 'א'}` : S.cite.daf === 'amud' ? `${citeNum(daf)} ע״${b2 ? 'ב' : 'א'}` : citeNum(daf).replace(/[׳״]/g, '') + (b2 ? ':' : '.');
    return (short ? '' : 'בבלי ') + mas() + ' ' + amud;
  }
  const bk = baseBooks(c).find(x => x.f.id === t.id); const part = bk ? bk.nm : t.title;
  if (c === 'rambam') return (short ? 'רמב״ם ' + part.replace(/^הלכות\s+/, 'הל׳ ') : 'רמב״ם ' + part) + ' ' + two('פרק', n, 'הלכה');
  if (c === 'tur') return 'טור ' + nm(part) + ' ' + two('סימן', n, 'סעיף');
  if (c === 'sa') return (short ? 'שו״ע ' : 'שולחן ערוך ') + nm(part) + ' ' + two('סימן', n, 'סעיף');
  return citeOf(f, b, i1);
}
function citeWrap(s){ const br = S.cite.br; return br === '()' ? `(${s})` : br === '[]' ? `[${s}]` : s; }
function citeJoin(text, cite){
  if (S.cite.pos === 'none' || !cite) return text;
  if (S.cite.pos === 'before') return citeWrap(cite) + ' ' + text;
  return text + (S.cite.pos === 'below' ? '\n' : ' ') + citeWrap(cite);
}

/* ---------- the selected text, as it is copied ---------- */
function copyClean(t, inTalmud){
  if (!S.copyOpt.tea) t = t.replace(/[֑-ֽ֯]/g, '');
  if (!S.copyOpt.nik) t = t.replace(/[ְ-ׇּֿׁׂׅׄ]/g, '');
  if (!S.copyOpt.letters) t = t.replace(/\s?[([][א-ת]{1,2}[)\]](?=\s|$)/g, ' ').replace(/^\s?[([][א-ת]{1,2}[)\]]\s/, '');
  if (S.copyOpt.tpunct && inTalmud) t = t.replace(/[.,:;?!״"]/g, '');
  return t.replace(/[ \t]+/g, ' ').trim();
}
// the selection's lines: [{i, text}] (one entry when it is inside one line)
function selLines(){
  const sel = window.getSelection(); if (!sel || !sel.rangeCount) return [];
  const div = document.createElement('div'); div.appendChild(sel.getRangeAt(0).cloneContents());
  div.querySelectorAll('i.footnote,sup,.vtools,.noteic,.fnpane,.cited,.vc .who').forEach(x => x.remove());
  if (!S.copyOpt.letters) div.querySelectorAll('.vn').forEach(x => x.remove());
  const lines = [...div.querySelectorAll('[data-i]')].filter(x => !x.parentElement.closest('[data-i]'));
  if (!lines.length) return [{ i: null, text: div.textContent }];
  return lines.map(x => ({ i: +x.dataset.i, text: x.textContent }));
}
function selCopyText(si){
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null, b = f && CACHE.get(f.id);
  const c = f && baseOfFile(f), talmud = c === 'בבלי' || c === 'ירושלמי';
  let lines = selLines(); if (!lines.length) lines = [{ i: si.i, text: si.text }];
  const parts = lines.map(l => {
    let t = copyClean(l.text, talmud);
    if (c === 'tanakh') {
      t = t.replace(/^\([א-ת]{1,3}\)\s*/, '');   // a verse number written in the text itself
      if (S.copyOpt.vnum && b && l.i != null && b.E[l.i] && b.E[l.i].ord && lines.length > 1) t = `(${heb(b.E[l.i].ord).replace(/[׳״]/g, '')}) ` + t;
    }
    return t;
  }).filter(Boolean);
  return parts.join(S.copyOpt.join ? ' ' : '\n');
}
function selPlace(si){
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null, b = f && CACHE.get(f.id); if (!f || !b) return null;
  const lines = selLines().filter(l => l.i != null);
  let i1 = lines.length ? lines[0].i : si.i != null ? si.i : (si.k ? b.E.findIndex(x => !x.h && lineKey(b, x) === si.k) : b.units[ST.unit].start);
  if (i1 == null || i1 < 0) i1 = b.units[ST.unit].start;
  const i2 = lines.length > 1 ? lines[lines.length - 1].i : null;
  return { f, b, i1, i2 };
}
function selCite(si){
  const p = selPlace(si); if (!p) return '';
  const box = si.cid != null ? LIB.files[si.cid] : null;
  return (box ? box.label + ' על ' : '') + citeText(p.f, p.b, p.i1, p.i2);
}

/* ---------- the copy settings ---------- */
function setKeep(){ const b = $('#okSet .setbody'), y = b ? b.scrollTop : 0; setShow('copy'); if (b) b.scrollTop = y; }
{
  const ss2 = setSections;
  setSections = function(){
    const secs = ss2();
    const cs = (k, t, d, opts) => ({ kind: 'html', t, d, html: () => `<div class="setseg">${opts.map(([v, n]) => `<button data-cv="${v}" class="${String(S.cite[k]) === v ? 'on' : ''}">${n}</button>`).join('')}</div>`, wire: box => $$('[data-cv]', box).forEach(b => b.onclick = () => { S.cite[k] = b.dataset.cv === 'true' ? true : b.dataset.cv === 'false' ? false : b.dataset.cv; save(); setKeep(); }) });
    const co = (k, t, d) => ({ kind: 'html', t, d, html: () => `<button class="setsw ${S.copyOpt[k] ? 'on' : ''}" role="switch" aria-checked="${!!S.copyOpt[k]}"><i></i></button>`, wire: box => { const b = $('.setsw', box) || box; b.onclick = () => { S.copyOpt[k] = !S.copyOpt[k]; save(); setKeep(); }; } });
    const sample = () => {
      const ex = [['tanakh', 'בראשית', [2, 4], [5]], ['משנה', 'ברכות', [1, 1], [2]], ['בבלי', 'ברכות', [4], null], ['rambam', 'הלכות תשובה', [3, 4], null], ['sa', 'אורח חיים', [1, 2], null]];
      const one = ([c, nm, [a, z], v2]) => {
        const short = S.cite.name === 'short'; const N = citeNum, L = citeLevel; const sep = S.cite.word ? ' ' : S.cite.sep;
        if (c === 'tanakh') return (short && SHORT_NAMES[nm] ? SHORT_NAMES[nm] : nm) + ' ' + L('פרק', a) + sep + L('פסוק', z) + (v2 ? '–' + N(v2[0]) : '');
        if (c === 'משנה') return (short ? 'מ׳ ' : 'משנה ') + nm + ' ' + L('פרק', a) + sep + L('משנה', z);
        if (c === 'בבלי') return (short ? '' : 'בבלי ') + nm + ' ' + (S.cite.word ? `דף ${N(a)} עמוד א` : S.cite.daf === 'amud' ? `${N(a)} ע״א` : N(a).replace(/[׳״]/g, '') + '.');
        if (c === 'rambam') return 'רמב״ם ' + (short ? nm.replace(/^הלכות\s+/, 'הל׳ ') : nm) + ' ' + L('פרק', a) + sep + L('הלכה', z);
        return (short ? 'שו״ע ' + SHORT_NAMES[nm] : 'שולחן ערוך ' + nm) + ' ' + L('סימן', a) + sep + L('סעיף', z);
      };
      return `<div class="citeprev">${ex.map(x => `<div>${esc(citeJoin('…', one(x)).replace(/\n/g, ' ⏎ '))}</div>`).join('')}</div>`;
    };
    const copy = { id: 'copy', name: 'העתקה', icon: 'copy', groups: [
      { name: 'העתקה עם מקור', rows: [
        { kind: 'html', t: 'כך זה ייראה', d: '', html: sample },
        cs('pos', 'מקום המקור', '', [['after', 'אחרי הטקסט'], ['below', 'בשורה שמתחת'], ['before', 'לפני הטקסט'], ['none', 'בלי']]),
        cs('br', 'סוגריים', '', [['()', '( )'], ['[]', '[ ]'], ['', 'בלי']]),
        cs('name', 'שם הספר', 'למשל שמואל א או ש״א, שולחן ערוך אורח חיים או שו״ע או״ח', [['full', 'מלא'], ['short', 'מקוצר']]),
        cs('word', 'המילים פרק, פסוק, סימן, סעיף', '', [['false', 'בלי'], ['true', 'עם']]),
        cs('gersh', 'גרשיים במספרים', 'ט״ו או טו', [['true', 'עם'], ['false', 'בלי']]),
        cs('sep', 'בין פרק לפסוק', '', [[', ', 'פסיק'], [':', 'נקודתיים'], [' ', 'רווח']]),
        cs('daf', 'עמוד בתלמוד', 'דף ב עמוד א: ב.\u200F או ב ע״א', [['dot', 'ב.\u200F ב:\u200F'], ['amud', 'ב ע״א']]),
      ] },
      { name: 'הטקסט המועתק', rows: [
        co('nik', 'עם ניקוד', ''), co('tea', 'עם טעמים', ''),
        co('letters', 'עם אותיות הציון לפרשנים', 'כמו (א) בתוך הטקסט'),
        co('tpunct', 'בלי סימני פיסוק בתלמוד', ''),
        co('join', 'פסוקים ברצף', 'כמה פסוקים בפסקה אחת, ולא כל אחד בשורה'),
        co('vnum', 'עם מספרי הפסוקים', 'כשמעתיקים כמה פסוקים'),
      ] },
      { name: 'תפריט ההקשר', rows: [
        Object.assign(sw('selMenu', 'התפריט נפתח כשמסמנים טקסט', 'בלי לחיצה ימנית'), { on: () => S.selMenu !== false }),
        { kind: 'html', t: 'צבעי ההזרחה', d: 'לחיצה מסתירה או מחזירה צבע', html: () => `<div class="hlpick">${HL_COLORS.map(([c, n], i) => `<button data-hl="${i}" class="${S.hlHide.includes(i) ? 'off' : ''}" title="${n}"><i style="background:${c}"></i></button>`).join('')}</div>`, wire: box => $$('[data-hl]', box).forEach(b => b.onclick = () => { const i = +b.dataset.hl; S.hlHide = S.hlHide.includes(i) ? S.hlHide.filter(x => x !== i) : S.hlHide.concat([i]); save(); setKeep(); }) },
      ] },
    ] };
    const at = secs.findIndex(s => s.id === 'mg'); secs.splice(at >= 0 ? at + 1 : secs.length, 0, copy);
    return secs;
  };
}
