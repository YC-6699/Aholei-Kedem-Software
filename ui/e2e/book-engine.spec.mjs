// Opening a book in the desktop program: the engine (crates/okcore/src/booktext.rs, bookparse.rs) converts
// the file and finds its structure. These tests hold it to the reader's own converters and parseBook, which
// it replaces: for every kind of file and every kind of book, the result must be exactly the same.
import { test, expect } from '@playwright/test';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';
const dir = mkdtempSync(join(tmpdir(), 'ok-books-'));

// ---- files of every kind
const files = {};
const put = (name, text) => { writeFileSync(join(dir, name), text); files[name] = join(dir, name); };
// a mishna without headings, broken into short lines like a printed page
const mishna = ['מסכת ברכות', 'פרק ראשון'];
for (let p = 1; p <= 3; p++) {
  if (p > 1) mishna.push(`פרק ${['', 'ראשון', 'שני', 'שלישי'][p]}`);
  for (const m of ['א', 'ב', 'ג', 'ד']) {
    mishna.push(`[${m}] מאימתי קורין את שמע בערבית`, 'משעה שהכהנים נכנסים לאכול', 'בתרומתן עד סוף האשמורה הראשונה', 'דברי רבי אליעזר.', '');
  }
}
put('משניות.txt', mishna.join('\n'));
put('פרידברג.txt', ['כתאב אלאמאנאת', 'סעדיה גאון', '──────────────', '[עמ\' 5]', ...mishna.slice(0, 30), '[עמ׳ 6]', 'סוף הדבר.'].join('\r\n'));
put('פרידברג.json', JSON.stringify({ TitleName: 'ספר הבדיקה', AuthorName: 'המחבר', Editor: 'העורך', PublisherYear: 1900,
  Content: [{ PageNumber: 1, rows: [{ Text: 'פרק א' }, { Text: 'שורה +ראשונה~ ובה {מילה} מודגשת' }] }, { PageNumber: '2', rows: [{ Text: 'שורה שנייה' }, { Text: 7 }] }] }));
put('ספריא.json', JSON.stringify({ heTitle: 'ספר מספריא', text: [['פסוק א', 'פסוק ב'], ['פסוק ג', ['עמוק', 'עמוק יותר']]] }));
put('ספריא-עניינים.json', JSON.stringify({ title: 'Book', text: { 'הקדמה': ['א', 'ב'], 'גוף': [['ג'], ['ד']] } }));
// Word and ODT files are built with Python's zip (the same parts Word and LibreOffice write)
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const docx = (name, body, styles) => ({ name, parts: { '[Content_Types].xml': '<Types/>', 'word/document.xml': `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}</w:body></w:document>`, ...(styles ? { 'word/styles.xml': `<?xml version="1.0"?><w:styles ${W}>${styles}</w:styles>` } : {}) } });
const P = (t, o = {}) => `<w:p>${o.style ? `<w:pPr><w:pStyle w:val="${o.style}"/></w:pPr>` : o.ol != null ? `<w:pPr><w:outlineLvl w:val="${o.ol}"/></w:pPr>` : ''}${[].concat(t).map(r => typeof r === 'string' ? `<w:r><w:t xml:space="preserve">${r}</w:t></w:r>` : `<w:r><w:rPr><w:b${r.off ? ' w:val="0"' : ''}/></w:rPr><w:t>${r.b}</w:t><w:tab/><w:t>&amp;סוף</w:t><w:br/></w:r>`).join('')}</w:p>`;
const zips = [
  docx('כותרות.docx', P('ספר בוורד', { style: 'Title' }) + P('פרק א', { style: '1' }) + P(['טקסט ', { b: 'מודגש' }, ' "ועוד"']) + P('פרק ב', { style: 'Heading2' }) + P([{ b: 'לא מודגש', off: true }]) + P('לפי רמה', { ol: 1 }) + P('גוף', { ol: 9 }) + P('') + `<w:tbl><w:tr><w:tc>${P('בתא')}</w:tc></w:tr></w:tbl>`,
    '<w:style w:styleId="1"><w:name w:val="heading 1"/></w:style><w:style w:styleId="Heading2"><w:name w:val="Heading 2"/></w:style><w:style w:styleId="Title"><w:name w:val="Title"/></w:style>'),
  docx('משנה.docx', mishna.slice(0, 25).map(l => P(l)).join('')),
  { name: 'מסמך.odt', parts: { mimetype: 'application/vnd.oasis.opendocument.text', 'content.xml': '<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:text><text:h text:outline-level="1">פרק <text:span>א</text:span></text:h><text:p>שורה<text:s text:c="3"/>ראשונה<text:tab/>ועוד<text:note><text:note-citation>1</text:note-citation><text:note-body><text:p>הערה &lt;קטנה&gt;</text:p></text:note-body></text:note> אחרי</text:p><text:list><text:list-item><text:p>ברשימה</text:p></text:list-item></text:list><text:h text:outline-level="2">פרק ב<text:note><text:note-citation>2</text:note-citation><text:note-body><text:p>לא בכותרת</text:p></text:note-body></text:note></text:h><text:p>  </text:p></office:text></office:body></office:document-content>' } },
];
writeFileSync(join(dir, 'zips.json'), JSON.stringify(zips));
execFileSync('python3', ['-c', `import json,sys,zipfile,os
d=sys.argv[1]
for z in json.load(open(os.path.join(d,'zips.json'),encoding='utf-8')):
    with zipfile.ZipFile(os.path.join(d,z['name']),'w',zipfile.ZIP_DEFLATED) as f:
        for k,v in z['parts'].items(): f.writestr(k,v)
`, dir]);
for (const z of zips) files[z.name] = join(dir, z.name);
rmSync(join(dir, 'zips.json'));

// ---- books in the reader's format, of every structure
const books = {
  'תנך': '<h1>בראשית</h1>\n<h2>פרק א</h2>\n(א) בראשית\n(ב) והארץ\n<h2>פרק ב</h2>\nויכלו\n<h3>פסוקים ג-ה</h3>\nשורה\n',
  'בבלי': '<h1>ברכות</h1>\n<h2>דף ב.</h2>\nמשנה\n<h2>דף ב:</h2>\nגמרא\n<h2>ג עמוד א</h2>\nעוד\n<h3>הערה</h3>\nשורה\n',
  'משנה': '<h1>משנה</h1>\n<h2>מסכת ברכות</h2>\n<h3>פרק ראשון</h3>\n<h4>משנה א</h4>\nמאימתי\n<h4>משנה ב</h4>\nהיה קורא\n<h2>מסכת פאה</h2>\n<h3>פרק א</h3>\nאלו דברים\n',
  'סוגריים': '<h1>ספר</h1>\n<h2>פרק א</h2>\n[א] שורה\nהמשך\n[ב] שורה\n[ג] שורה\n[ד] שורה\n<h2>פרק ב</h2>\n[א] שורה\n[ה] שורה\n',
  'שערים': '<h1>ספר</h1>\nפתיחה בלי כותרת\n<h2>הקדמה</h2>\nטקסט\n<h2>שער ראשון</h2>\nטקסט\n<h3>סימן 12</h3>\nטקסט\n<H2 class="x">שער שני</H2>  \nטקסט\n<h2>שער שני</h2> אחרי\n',
  'שמות': '<h1>הלכות</h1>\n<h2>הלכות שבת</h2>\n<h3>פרק א</h3>\nא\n<h3>פרק ב</h3>\nב\n<h2>הלכות עירובין</h2>\n<h3>פרק א</h3>\nג\n',
  'בלי כותרות': '<h1>ספר ארוך</h1>\n' + Array.from({ length: 900 }, (_, i) => 'שורה ' + i).join('\n'),
  'כותרות אחרות': '<h1>ספר</h1>\n<h3>הקדמה</h3>\nא\n<h3>פתיחה</h3>\nב\n',
  'ריק': '',
  'עם BOM': '﻿<h1>ספר</h1>\r\n<h2>פרק א</h2>\r\nשורה\r\n',
};

test.describe.configure({ mode: 'serial' });

test('the engine converts every kind of file exactly as the reader did', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => typeof BOOKENG !== 'undefined');
  for (const [name, disk] of Object.entries(files)) {
    const r = await page.evaluate(async ({ name, disk }) => {
      const stem = name.replace(/\.[^.]+$/, ''), ext = name.split('.').pop();
      const meta = { path: 'בדיקה/' + name, name: stem, ext, title: stem, getFile: () => new DESK.DFileHandle(disk, name).getFile() };
      const js = await BOOKENG.jsText(meta);
      const eng = await DESK.call('book_text', { path: disk, name: stem });
      return { js, eng: eng.text, bib: eng.bib, jsBib: BIBMETA['בדיקה/' + name] || null };
    }, { name, disk });
    expect(r.eng, name).toBe(r.js);
    expect(r.bib, name).toEqual(r.jsBib);
  }
});

test('the engine finds the structure of every kind of book exactly as the reader did', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => typeof BOOKENG !== 'undefined');
  const all = { ...books };
  // and the converted files too
  for (const [name, disk] of Object.entries(files)) all[name] = (await page.evaluate(({ disk, name }) => DESK.call('book_text', { path: disk, name }), { disk, name: name.replace(/\.[^.]+$/, '') })).text;
  for (const [title, text] of Object.entries(all)) {
    const r = await page.evaluate(async ({ title, text }) => {
      const canon = x => Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter(k => k !== 'lines').sort().map(k => [k, canon(x[k])])) : x;
      const pick = b => canon({ E: b.E, units: b.units, depth: b.depth, ud: b.ud, addrLevels: b.addrLevels, dom: b.dom, kind0: b.kind0, unitOfVal: [...b.unitOfVal] });
      const meta = { id: 0, title };
      const js = parseBook(text, meta);
      const eng = bookFromEngine(await DESK.call('book_parse', { text, title }), meta);
      return { js: JSON.stringify(pick(js)), eng: JSON.stringify(pick(eng)) };
    }, { title, text });
    expect(r.eng, title).toBe(r.js);
  }
});

test('books of a pack and of the disk open through the engine', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => typeof BOOKENG !== 'undefined');
  const r = await page.evaluate(async ({ pack, word }) => {
    const cat = await DESK.call('pack_catalog', { paths: [pack] });
    const b = cat.books[0];
    const p = await DESK.call('book_open', { pack, id: b.id, title: b.title });
    const w = await DESK.call('book_open', { path: word, name: 'כותרות', title: 'כותרות' });
    return { pack: p.units.length, packText: p.E.map(e => e.html).join(' '), word: w.E.map(e => e.html).join(' ') };
  }, { pack: lib.openPack, word: files['כותרות.docx'] });
  expect(r.pack).toBeGreaterThan(0);
  expect(r.packText).toMatch(/תפוזית|בנוסח/);
  expect(r.word).toContain('<b>מודגש ');
});

test('Word, ODT, JSON and texts without headings are searched through the fast index, the same as reading them', async ({ page }) => {
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(dir) : d.accept());
  await page.goto('/search.html');
  await page.evaluate(() => localStorage.setItem('ok-desk-places2', 'true'));
  await page.goto(READER);
  await page.locator('#fxAdd').click();
  await page.locator('#fxGo').click();
  await page.waitForFunction(n => LIB.ready && LIB.files.filter(f => f.supported).length === n, Object.keys(files).length);
  await page.waitForFunction(n => FAST.st && FAST.st.ready && FAST.st.ok === n, Object.keys(files).length, { timeout: 60_000 });
  await page.goto(READER + '#search=1');
  await page.waitForFunction(() => FAST.st && FAST.st.ready, null, { timeout: 60_000 });
  const run = async (q) => {
    await page.evaluate(q => { SRCH.stat = ''; SRCH.q = q; runCorpusSearch(); }, q);
    await page.waitForFunction(() => !SRCH.running && SRCH.stat);
    return page.evaluate(() => ({ stat: SRCH.stat, hits: [...SRCH.groups.values()].flatMap(g => [...g].flatMap(([id, a]) => a.map(x => [LIB.files[id].name, x.i, x.ref, x.snip, x.score].join('|')))).sort() }));
  };
  const T = (text) => ({ text, pre: true, plene: true, suf: true });
  const basic = (...w) => ({ mode: 'basic', terms: w.map(x => T(x)), not: '', dist: 5, order: false, notes: false, cats: null });
  const seen = new Set();
  for (const q of [basic('מאימתי'), basic('קורין', 'שמע'), basic('מודגש'), basic('ראשונה'), basic('עמוק'), basic('מילה'), basic('הכהנים')]) {
    const fast = await run(q);
    expect(fast.stat, JSON.stringify(q)).toContain('אינדקס מהיר');
    const st = await page.evaluate(() => { const s = FAST.st; FAST.st = null; return s; });
    const slow = await run(q);
    await page.evaluate(s => { FAST.st = s; }, st);
    expect(fast.hits, JSON.stringify(q)).toEqual(slow.hits);
    for (const h of fast.hits) seen.add(h.split('|')[0]);
  }
  // the other tests begin with a new installation: the file search forgets this folder
  await page.evaluate(async () => { const st = await DESK.call('settings', {}); st.roots = []; await DESK.call('save_settings', { settings: st }); });
  // every kind of file answered
  expect([...seen].sort()).toEqual([...new Set(Object.keys(files).map(n => n.replace(/\.[^.]+$/, '')))].filter(n => n !== 'ספריא-עניינים').sort());
});
