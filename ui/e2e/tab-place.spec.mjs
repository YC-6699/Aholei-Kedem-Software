import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// a tab keeps its place (86-tab-place.js): to another tab and back, the book is where it was —
// scrolled as it was, the verse chosen, each commentary's window scrolled as it was
const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';
const dir = join(lib.base, 'לשוניות');

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  mkdirSync(join(dir, 'תורה'), { recursive: true });
  const n = 160, words = 'מילה '.repeat(30);
  const lines = [...Array(n)].map((_, i) => `שורה מספר ${i + 1} ${words}`);
  writeFileSync(join(dir, 'תורה', 'במדבר.txt'), '<h1>במדבר</h1>\n<h2>פרק א</h2>\n' + lines.join('\n') + '\n');
  // a commentary on every verse, a long one on the 40th
  const comm = [...Array(n)].map((_, i) => `<h3>פסוק ${i + 1}</h3>\n<b>שורה.</b> פירוש לפסוק ${i + 1}` + (i === 39 ? ('\nעוד פירוש ארוך ' + words).repeat(40) : ''));
  writeFileSync(join(dir, 'תורה', 'רשי על במדבר.txt'), '<h1>רש"י על במדבר</h1>\n<h2>פרק א</h2>\n' + comm.join('\n') + '\n');
  writeFileSync(join(dir, 'ספר עם הערות.txt'),
    '<h1>ספר עם הערות</h1>\n<h2>סימן א</h2>\nשורה ראשונה<sup class="footnote-marker">א</sup><i class="footnote">הערה ראשונה לשורה</i> של הספר\nשורה שנייה בלי הערה\n');
});

async function openLibrary(page) {
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(dir) : d.accept());
  await page.goto('/search.html');
  await page.evaluate(() => localStorage.setItem('ok-desk-places2', 'true'));
  await page.goto(READER);
  await expect(page.locator('#welcome h1')).toContainText('ברוכים הבאים');
  await page.locator('#fxAdd').click();
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.some(f => f.title === 'במדבר' && f.children.length === 1));
}
// the line at the top of a scrolled part
const topLine = (page, sel) => page.evaluate(s => {
  const el = document.querySelector(s), top = el.getBoundingClientRect().top;
  return [...el.querySelectorAll('[data-i]')].find(l => l.getBoundingClientRect().bottom > top + 2)?.dataset.i;
}, sel);

test('a tab shown again is where it was left: the text, the verse chosen, a commentary\'s window', async ({ page }) => {
  await openLibrary(page);
  const path = await page.evaluate(() => { const f = LIB.files.find(f => f.title === 'במדבר'); S.sel[corpusOf(f)] = [norm('רש"י')]; S.mgPos = 'below'; save(); return f.path; });
  // the text alone, scrolled far down
  await page.goto(READER + '#p=' + encodeURIComponent(path) + '&m=plain');
  await expect(page.locator('#content .plain')).toContainText('שורה מספר 160');
  await page.locator('#main').hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 900);
  await expect.poll(() => page.evaluate(() => $('#main').scrollTop)).toBeGreaterThan(3000);
  await page.waitForTimeout(300);
  const line = await topLine(page, '#main');
  expect(+line).toBeGreaterThan(20);
  // another tab, and back
  await page.locator('#tabAdd').click();
  await expect(page.locator('#tabs .tab[data-t]')).toHaveCount(2);
  await page.locator('#tabs .tab[data-t="0"]').click();
  await expect(page.locator('#content .plain')).toContainText('שורה מספר 160');
  await expect.poll(() => topLine(page, '#main')).toBe(line);
  // the view of many: a verse chosen, the text scrolled, the commentary's window scrolled
  await page.evaluate(() => go(place({ m: 'mg' })));
  await expect(page.locator('#mg2cb .mgc')).toHaveCount(1);
  await page.locator('#baseText .v', { hasText: 'שורה מספר 40 ' }).click();
  await expect(page.locator('#mg2cb')).toContainText('עוד פירוש ארוך');
  // a long commentary comes in pieces that are laid out only when seen
  expect(await page.locator('#mg2cb .mgc .mgck').count()).toBeGreaterThan(1);
  const tb =page.locator('#mg2cb .mgc .mgtb').first();
  await tb.evaluate(el => { el.scrollTop = 300; });
  await page.locator('#baseText').evaluate(el => { el.scrollTop = el.scrollTop + 150; });
  await page.waitForTimeout(300);
  const was = await page.evaluate(() => ({ k: parseHash().k, cur: MG.cur, base: $('#baseText').scrollTop, tile: $('#mg2cb .mgc .mgtb').scrollTop }));
  expect(was.k).toBeTruthy(); expect(was.tile).toBe(300);
  await page.locator('#tabs .tab[data-t="1"]').click();
  await expect(page.locator('#mg2')).toHaveCount(0);
  await page.locator('#tabs .tab[data-t="0"]').click();
  await expect(page.locator('#mg2cb')).toContainText('עוד פירוש ארוך');
  await expect.poll(() => page.evaluate(() => ({ k: parseHash().k, cur: MG.cur, base: $('#baseText').scrollTop, tile: $('#mg2cb .mgc .mgtb').scrollTop }))).toEqual(was);
  // a place opened inside the tab is a new place: a chapter's spot is not carried to another book
  const other = await page.evaluate(() => LIB.files.find(f => f.title === 'ספר עם הערות').path);
  await page.evaluate(p => go({ p, m: 'plain' }), other);
  await expect(page.locator('#content .plain')).toContainText('שורה ראשונה');
  expect(await page.evaluate(() => S.tabs[S.tabIdx].view)).toBeUndefined();
});

test('the text view shows the text: a note is its mark, and the mark shows the note', async ({ page }) => {
  await openLibrary(page);
  expect(await page.evaluate(() => S.fnMode)).toBe('popup');
  const path = await page.evaluate(() => LIB.files.find(f => f.title === 'ספר עם הערות').path);
  await page.goto(READER + '#p=' + encodeURIComponent(path) + '&m=plain');
  await expect(page.locator('#content .plain')).toContainText('שורה ראשונה');
  await expect(page.locator('#content i.footnote').first()).toBeHidden();
  await expect(page.locator('#content .fni')).toHaveCount(0);
  await page.locator('#content sup.footnote-marker').first().click();
  await expect(page.getByText('הערה ראשונה לשורה').filter({ visible: true })).toHaveCount(1);
});
