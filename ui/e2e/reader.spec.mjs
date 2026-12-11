import { test, expect } from '@playwright/test';

const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';

// in the browser the folder chooser is a prompt for a path
async function answerPrompts(page, answers) {
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift() ?? '') : d.accept());
}
async function openLibrary(page, dirs) {
  const answers = [...dirs];
  await answerPrompts(page, answers);
  // a new installation (not an upgrade that brings the folders of the file search with it)
  await page.goto('/search.html');
  await page.evaluate(() => localStorage.setItem('ok-desk-places2', 'true'));
  await page.goto(READER);
  await expect(page.locator('#welcome h1')).toContainText('ברוכים הבאים');
  for (const _ of dirs) await page.locator('#fxAdd').click();
  await expect(page.locator('#fxDirs .lbitem')).toHaveCount(dirs.length);
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.length > 0);
}

test.describe.configure({ mode: 'serial' });

test('a new installation asks for the folders and has no folder of its own', async ({ page }) => {
  await page.goto(READER);
  await expect(page.locator('#welcome')).toBeVisible();
  await expect(page.locator('#fxDirs .lbitem')).toHaveCount(0);
  await expect(page.locator('#fxGo')).toBeDisabled();
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/setup.png' });
  expect(await page.evaluate(() => LIB.roots.length)).toBe(0);
});

test('the chosen folders open as the library and are remembered', async ({ page }) => {
  await openLibrary(page, [lib.lib, lib.second]);
  const titles = await page.evaluate(() => LIB.files.filter(f => f.supported).map(f => f.title).sort());
  expect(titles).toEqual(['בראשית', 'ספר נוסף', 'קונטרס הבדיקה']);
  // after a restart the library opens by itself
  await page.reload();
  await page.waitForFunction(() => LIB.ready && LIB.files.length === 3);
  await expect(page.locator('#welcome')).toHaveCount(0);
  // and the file search got the same folders
  const roots = await page.evaluate(async () => (await DESK.call('settings', {})).roots.map(r => r.path));
  expect(roots.sort()).toEqual([lib.lib, lib.second].sort());
});

test('after an upgrade, the folders the file search already had become the library', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => LIB.ready && LIB.files.length === 3);
  expect(await page.evaluate(() => FX.dirs.map(h => h.path).sort())).toEqual([lib.lib, lib.second].sort());
});

test('a book opens and shows its text', async ({ page }) => {
  await openLibrary(page, [lib.lib]);
  const path = await page.evaluate(() => LIB.files.find(f => f.title === 'קונטרס הבדיקה').path);
  await page.goto(READER + '#p=' + encodeURIComponent(path));
  await expect(page.locator('#view')).toContainText('אבטיחון');
});

test('the next chapter of an open book is drawn at once: no waiting for the engine, no "loading"', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => LIB.ready && LIB.files.length > 0);
  const path = await page.evaluate(() => LIB.files.find(f => f.title === 'קונטרס הבדיקה').path);
  await page.goto(READER + '#p=' + encodeURIComponent(path) + '&m=plain');
  await expect(page.locator('#view')).toContainText('אבטיחון');
  const r = await page.evaluate(async () => {
    const calls = []; const c0 = DESK.call;
    DESK.call = function(cmd, a){ calls.push(cmd); return c0.call(this, cmd, a); };
    let loading = false; const mo = new MutationObserver(() => { if (document.querySelector('#view .loading')) loading = true; });
    mo.observe(document.querySelector('#view'), { childList: true, subtree: true });
    const u0 = ST.unit; document.querySelector('#uNext').click();
    for (let i = 0; i < 50 && ST.unit === u0; i++) await new Promise(r => setTimeout(r, 10));
    await new Promise(r => setTimeout(r, 300));
    mo.disconnect(); DESK.call = c0;
    const css = [...document.styleSheets].flatMap(ss => [...ss.cssRules].map(r => r.cssText)).join('\n');
    return { calls, loading, moved: ST.unit !== u0, cv: /\.plain\s*>\s*p[^{]*\{[^}]*content-visibility:\s*auto/.test(css), laid: [...document.querySelectorAll('.plain > p')].every(p => p.classList.contains('laid')) };
  });
  expect(r.moved).toBe(true);
  expect(r.loading).toBe(false);
  expect(r.calls.filter(c => c !== 'corpus_status' && c !== 'update_check')).toEqual([]);
  expect(r.cv).toBe(true); // the first frame lays out only the paragraphs on the screen,
  expect(r.laid).toBe(true); // and the rest right after it, in the background
  await expect(page.locator('#view')).toContainText('דבר שני');
});

test('a folder can be removed, and its books leave the library', async ({ page }) => {
  await openLibrary(page, [lib.lib, lib.second]);
  await page.evaluate(() => removeRoot(LIB.roots.find(r => r.name === 'תיקייה שנייה')));
  await page.waitForFunction(() => LIB.ready && LIB.files.filter(f => f.supported).length === 2);
  await page.reload();
  await page.waitForFunction(() => LIB.ready && LIB.files.filter(f => f.supported).length === 2);
});

test('search in the library finds a word', async ({ page }) => {
  await openLibrary(page, [lib.lib, lib.second]);
  await page.goto(READER + '#search=1');
  await page.getByPlaceholder('הקלידו מילים לחיפוש').fill('רימונית');
  await page.getByRole('button', { name: 'חפש!' }).click();
  await expect(page.locator('#view')).toContainText('ספר נוסף', { timeout: 30_000 });
});

test('the engine finds exactly the lines the page finds, in every kind of search', async ({ page }) => {
  await openLibrary(page, [lib.lib, lib.second]);
  await page.waitForFunction(() => FAST.st && FAST.st.ready && FAST.st.ok === 3, null, { timeout: 60_000 });
  await page.goto(READER + '#search=1');
  await page.waitForFunction(() => FAST.st && FAST.st.ready, null, { timeout: 60_000 });
  const run = async (q) => {
    await page.evaluate(q => { SRCH.stat = ''; SRCH.q = q; runCorpusSearch(); }, q);
    await page.waitForFunction(() => !SRCH.running && SRCH.stat);
    return page.evaluate(() => ({ stat: SRCH.stat, hits: [...SRCH.groups.values()].flatMap(g => [...g].flatMap(([id, a]) => a.map(x => [LIB.files[id].title, x.i, x.ref, x.snip, x.score].join('|')))).sort() }));
  };
  const T = (text, pre = true, plene = true, suf = true) => ({ text, pre, plene, suf });
  const basic = (...w) => ({ mode: 'basic', terms: w.map(x => T(x)), not: '', dist: 5, order: false, notes: false, cats: null });
  const cases = [
    basic('ארץ'), basic('השמים', 'הארץ'), basic('אבטיחון'), basic('רימונית'), basic('בראשית', 'ברא'),
    { mode: 'adv', terms: [T('ארץ', false, false, false)], not: '', dist: 5, order: false, notes: false },
    { mode: 'adv', terms: [T('שמים | ארץ')], not: '', dist: 5, order: false, notes: false },
    { mode: 'adv', terms: [T('ב*ת', false, false, false)], not: '', dist: 5, order: false, notes: false },
    { mode: 'adv', terms: [T('ארץ')], not: 'תהו', dist: 5, order: false, notes: false },
    { mode: 'adv', terms: [T('הארץ'), T('השמים')], not: '', dist: 2, order: true, notes: false },
    { mode: 'adv', terms: [T('הארץ'), T('השמים')], not: '', dist: 0, order: false, notes: false },
    { mode: 'par', terms: [], par: 'בראשית ברא אלהים את השמים ואת הארץ', dist: 5, notes: false },
  ];
  let found = 0;
  for (const q of cases) {
    const fast = await run(q);
    expect(fast.stat, JSON.stringify(q)).toContain('אינדקס מהיר');
    await page.evaluate(() => { FAST.off = true; });
    const slow = await run(q);
    await page.evaluate(() => { FAST.off = false; });
    expect(slow.stat).not.toContain('אינדקס מהיר');
    expect(fast.hits, JSON.stringify(q)).toEqual(slow.hits);
    // before the index is ready, the engine reads the books itself (corpus_scan): the same lines
    const st = await page.evaluate(() => { const s = FAST.st; FAST.st = Object.assign({}, s, { ready: false }); return s; });
    const scan = await run(q);
    await page.evaluate(s => { FAST.st = s; }, st);
    expect(scan.stat).toContain('אינדקס מהיר');
    expect(scan.hits, JSON.stringify(q)).toEqual(slow.hits);
    found += fast.hits.length;
  }
  expect(found).toBeGreaterThan(10);
});

test('a new version is announced, and one click installs it', async ({ page }) => {
  await openLibrary(page, [lib.lib]);
  // the desktop program's update commands, played by the test
  await page.evaluate(() => {
    window.__installed = false;
    DESK.T = { invoke: async cmd => {
      if (cmd === 'update_check') return { current: '2.0.0', version: '2.1.0', notes: 'חיפוש מהיר יותר' };
      if (cmd === 'update_install') { window.__okUpdateProgress(5 * 1048576, 10 * 1048576); window.__installed = true; return null; }
    } };
    return updCheck().then(u => updBanner(u));
  });
  await expect(page.locator('#updBar')).toContainText('2.1.0');
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/update-banner.png' });
  await page.locator('#updWhat').click();
  await expect(page.locator('#updBody')).toContainText('חיפוש מהיר יותר');
  await page.locator('#updGo').click();
  await expect(page.locator('#updTxt')).toContainText('5.0 מתוך 10.0');
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/update-panel.png' });
  expect(await page.evaluate(() => window.__installed)).toBe(true);
});

test('one clean top row: the tabs sit in it, the side bar has line icons, no emoji, themes switch', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => LIB.ready);
  // the tabs are inside the top row, and the row is a single line
  await expect(page.locator('#top #tabs .tab').first()).toBeVisible();
  expect(await page.locator('#top').evaluate(e => e.getBoundingClientRect().height)).toBeLessThanOrEqual(44);
  // line icons, no pictures
  await expect(page.locator('#rail a svg.ic').first()).toBeVisible();
  const text = await page.evaluate(() => document.querySelector('#top').innerText + document.querySelector('#rail').innerText + document.querySelector('#view').innerText);
  expect(text).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  // every theme in the list applies
  for (const t of ['clear', 'dark', 'navy']) {
    await page.evaluate(t => { S.theme = t; applySettings(); }, t);
    expect(await page.evaluate(() => document.body.className)).toContain('theme-' + t);
  }
});

test('the settings window: a side bar of sections, switches that save at once, search in the settings', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => LIB.ready);
  await page.locator('#rail a[data-r="set"]').click();
  await expect(page.locator('#okSet .setwin')).toBeVisible();
  await expect(page.locator('#okSet .setbody h2')).toHaveText('מראה');
  // a theme is chosen with one click
  await page.locator('#okSet [data-theme="slate"]').click();
  expect(await page.evaluate(() => document.body.classList.contains('theme-slate'))).toBe(true);
  // a switch saves at once
  await page.locator('#okSet .setnav button[data-sec="text"]').click();
  const before = await page.evaluate(() => S.nikud);
  await page.locator('#okSet .setsw[aria-label="ניקוד"]').click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ohalei-kedem')).nikud)).toBe(!before);
  // search across all sections
  await page.locator('#okSet .setq input').fill('מילון');
  await expect(page.locator('#okSet .setrow')).toContainText(['מילון בלחיצה כפולה']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('#okSet .setwin')).toBeHidden();
});

test('a side-bar item is one button (the word too), and a tab closes with its X', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => LIB.ready);
  // a click on the word under the icon opens the item
  const item = page.locator('#rail a[data-r="lib"]');
  const box = await item.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 6);
  await expect(page).toHaveURL(/libpage=1/);
  await expect(item).toHaveClass(/on/);
  // a new tab, then its X closes it
  const n = await page.locator('#tabs .tab[data-t]').count();
  await page.locator('#tabAdd').click();
  await expect(page.locator('#tabs .tab[data-t]')).toHaveCount(n + 1);
  await page.locator('#tabs .tab.cur b[data-close]').click();
  await expect(page.locator('#tabs .tab[data-t]')).toHaveCount(n);
  // a click on the X's line itself (the svg inside) closes it too
  await page.locator('#tabAdd').click();
  const x = await page.locator('#tabs .tab.cur b[data-close] svg').boundingBox();
  await page.mouse.click(x.x + x.width / 2, x.y + x.height / 2);
  await expect(page.locator('#tabs .tab[data-t]')).toHaveCount(n);
});

test('the fonts: the program brings its own, and the books and commentaries can use any Hebrew font of the computer', async ({ page }) => {
  await page.goto(READER);
  await page.waitForFunction(() => LIB.ready);
  // the defaults come with the program: they load from its own files, on any computer
  const loaded = await page.evaluate(async () => {
    await Promise.all(['Noto Serif Hebrew', 'Frank Ruehl CLM', 'Noto Sans Hebrew'].map(f => document.fonts.load(`20px "${f}"`, 'אבג')));
    const cs = getComputedStyle(document.documentElement);
    return { ok: ['Noto Serif Hebrew', 'Frank Ruehl CLM', 'Noto Sans Hebrew'].map(f => document.fonts.check(`20px "${f}"`, 'אבג')), font: cs.getPropertyValue('--font'), cfont: cs.getPropertyValue('--cfont'), ui: getComputedStyle(document.body).fontFamily };
  });
  expect(loaded.ok).toEqual([true, true, true]);
  expect(loaded.font).toMatch(/^"Noto Serif Hebrew"/);
  expect(loaded.cfont).toMatch(/^"Frank Ruehl CLM"/);
  expect(loaded.ui).toMatch(/^"Noto Sans Hebrew"/);
  // the choice lists the computer's Hebrew fonts, read by the engine
  const sys = await page.evaluate(() => DESK.call('fonts_list', {}));
  await page.locator('#rail a[data-r="set"]').click();
  const books = page.locator('#okSet select[data-font="font"]'), comm = page.locator('#okSet select[data-font="cfont"]');
  await expect(books).toBeVisible();
  await expect(books.locator('optgroup[label="מובנים בתוכנה"] option')).toHaveText(['Frank Ruehl CLM', 'Noto Rashi Hebrew']);
  if (sys.length) {
    await expect(books.locator('optgroup[label="מותקנים במחשב"] option').first()).toHaveAttribute('value', sys.find(f => !['Noto Serif Hebrew', 'Frank Ruehl CLM', 'Noto Rashi Hebrew'].includes(f.family)).family);
    const pick = sys[0].family;
    await books.selectOption(pick);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font'))).toMatch(new RegExp('^"' + pick));
  }
  // the commentaries have their own choice
  await comm.selectOption('Noto Rashi Hebrew');
  expect(await page.evaluate(() => [S.cfont, getComputedStyle(document.documentElement).getPropertyValue('--cfont')])).toEqual(['Noto Rashi Hebrew', '"Noto Rashi Hebrew","Frank Ruehl CLM",serif']);
  // back to the defaults
  await books.selectOption(''); await comm.selectOption('');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font'))).toMatch(/^"Noto Serif Hebrew"/);
  await page.keyboard.press('Escape');
});
