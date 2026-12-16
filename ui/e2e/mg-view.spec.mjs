import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// תצוגת טקסטים מרובים (82-mg-view.js): a book with two commentaries, and a book with its own notes
const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';
const dir = join(lib.base, 'מקראות');

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  mkdirSync(join(dir, 'תורה'), { recursive: true });
  writeFileSync(join(dir, 'תורה', 'בראשית.txt'),
    '<h1>בראשית</h1>\n<h2>פרק א</h2>\nבראשית ברא אלהים את השמים ואת הארץ\nוהארץ היתה תהו ובהו\nויאמר אלהים יהי אור\n');
  writeFileSync(join(dir, 'תורה', 'רש"י על בראשית.txt'),
    '<h1>רש"י על בראשית</h1>\n<h2>פרק א</h2>\n<h3>פסוק א</h3>\n<b>בראשית.</b> פירוש ראשון של המפרש הראשון\n<h3>פסוק ג</h3>\n<b>יהי אור.</b> פירוש שלישי של המפרש הראשון\n');
  writeFileSync(join(dir, 'תורה', 'רמב"ן על בראשית.txt'),
    '<h1>רמב"ן על בראשית</h1>\n<h2>פרק א</h2>\n<h3>פסוק ב</h3>\n<b>והארץ.</b> פירוש שני של המפרש השני\n');
  writeFileSync(join(dir, 'ספר עם הערות.txt'),
    '<h1>ספר עם הערות</h1>\n<h2>סימן א</h2>\nשורה ראשונה<sup class="footnote-marker">א</sup><i class="footnote">הערה ראשונה לשורה</i> של הספר\nשורה שנייה בלי הערה\nשורה שלישית<sup class="footnote-marker">ב</sup><i class="footnote">הערה שנייה לשורה</i>\n');
});

async function openLibrary(page) {
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(dir) : d.accept());
  await page.goto('/search.html');
  await page.evaluate(() => localStorage.setItem('ok-desk-places2', 'true'));
  await page.goto(READER);
  await expect(page.locator('#welcome h1')).toContainText('ברוכים הבאים');
  await page.locator('#fxAdd').click();
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.some(f => f.title === 'בראשית' && f.children.length === 2));
}

test('the text and what each commentary says on the verse at hand, chosen in one list', async ({ page }) => {
  await openLibrary(page);
  const path = await page.evaluate(() => { const f = LIB.files.find(f => f.title === 'בראשית'); S.sel[corpusOf(f)] = ['רש"י', 'רמב"ן'].map(norm); save(); return f.path; });
  await page.goto(READER + '#p=' + encodeURIComponent(path) + '&m=mg');
  await expect(page.locator('#mg2 #baseText')).toContainText('יהי אור');
  // the first verse: only the first commentary speaks on it, and the other is named as silent
  await expect(page.locator('#mg2cb .mgc')).toHaveCount(1);
  await expect(page.locator('#mg2cb')).toContainText('פירוש ראשון של המפרש הראשון');
  await expect(page.locator('#mg2cb .mg2more')).toContainText('רמב');
  // a click on the second verse: the second commentary
  await page.locator('#baseText .v', { hasText: 'והארץ היתה' }).click();
  await expect(page.locator('#mg2cb')).toContainText('פירוש שני של המפרש השני');
  await expect(page.locator('#mg2cb')).not.toContainText('פירוש ראשון');
  await expect(page.locator('#baseText .v.cur')).toContainText('והארץ היתה');
  expect(decodeURIComponent(await page.evaluate(() => location.hash))).toContain('k=');
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/mg-view.png' });
  // the chooser: every commentary of the book, ticked as shown; taking one away takes it out of the view
  await page.locator('#mg2pick').click();
  await expect(page.locator('.mgpop .mgpr')).toHaveCount(2);
  await expect(page.locator('.mgpop .mgpr.on')).toHaveCount(2);
  await page.locator('.mgpop .mgpr', { hasText: 'רמב' }).locator('input').uncheck();
  await expect(page.locator('#mg2cb')).not.toContainText('פירוש שני');
  await expect(page.locator('#mg2pick b')).toHaveText('1');
  expect(await page.evaluate(() => S.sel[corpusOf(LIB.files[ST.bookId])])).toEqual([await page.evaluate(() => norm('רש"י'))]);
  // and back
  await page.locator('.mgpop .mgpr', { hasText: 'רמב' }).locator('input').check();
  await expect(page.locator('#mg2cb')).toContainText('פירוש שני של המפרש השני');
  await page.keyboard.press('Escape');
  // the splitter keeps its place
  await expect(page.locator('.mgpop')).toHaveCount(0);
  const g = await page.locator('#mg2gut').boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down();
  await expect(page.locator('#mg2.drag')).toHaveCount(1);
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + 80, { steps: 8 }); await page.mouse.up();
  await expect.poll(() => page.evaluate(() => S.mgSplit)).toBeGreaterThan(44);
  // beside the text instead of under it (the settings)
  await page.evaluate(() => { S.mgPos = 'side'; save(); rerender(); });
  await expect(page.locator('#mg2.side')).toBeVisible();
  const [t, c] = [await page.locator('#mg2 .mg2t').boundingBox(), await page.locator('#mg2 .mg2c').boundingBox()];
  expect(t.x).toBeGreaterThan(c.x); // right to left: the text on the right
  await page.evaluate(() => { S.mgPos = 'below'; save(); });
});

test("a book's own notes are shown beside it, and its mark shows the note", async ({ page }) => {
  await openLibrary(page);
  const path = await page.evaluate(() => LIB.files.find(f => f.title === 'ספר עם הערות').path);
  await page.goto(READER + '#p=' + encodeURIComponent(path));
  // a book with notes and no commentaries opens with the notes beside it
  await expect(page.locator('#mg2')).toBeVisible();
  await expect(page.locator('#mg2cb .mgnotes')).toContainText('הערה ראשונה לשורה');
  // the notes are not repeated inside the text
  await expect(page.locator('#baseText i.footnote').first()).toBeHidden();
  await page.locator('#baseText sup.footnote-marker', { hasText: 'ב' }).click();
  await expect(page.locator('#mg2cb .mgnotes')).toContainText('הערה שנייה לשורה');
  await expect(page.locator('#tip')).toBeHidden();
  await page.locator('#baseText .v', { hasText: 'שורה שנייה' }).click();
  await expect(page.locator('#mg2cb .mgnotes')).toHaveCount(0);
  // the views: text alone, and back
  await page.locator('#nvTools [data-m5="plain"]').click();
  await expect(page.locator('#mg2')).toHaveCount(0);
  await page.locator('#nvTools [data-m5="mg"]').click();
  await expect(page.locator('#mg2')).toBeVisible();
});
