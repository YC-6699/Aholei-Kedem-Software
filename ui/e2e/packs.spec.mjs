import { test, expect } from '@playwright/test';

const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';

test.describe.configure({ mode: 'serial' });

// the file chooser is a prompt for a path in the browser
async function openPacks(page, packs) {
  const answers = [...packs];
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift() ?? '') : d.accept());
  await page.goto('/search.html');
  await page.evaluate(() => localStorage.setItem('ok-desk-places2', 'true'));
  await page.goto(READER);
  await expect(page.locator('#welcome h1')).toContainText('ברוכים הבאים');
  for (const _ of packs) await page.locator('#fxPackAdd').click();
  await expect(page.locator('#fxPacks tr')).toHaveCount(packs.length);
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.length > 0);
}

test('book packs open as a library, with the tree and the order the packs define', async ({ page }) => {
  await openPacks(page, [lib.openPack]);
  const titles = await page.evaluate(() => LIB.files.filter(f => f.supported).map(f => f.title).sort());
  expect(titles).toEqual(['בראשית', 'ברכות']);
  // the order comes from the pack (תנך before משנה), not from the alphabet
  await page.evaluate(() => { S.treeMode = 'cat'; drawTree(); });
  const top = await page.locator('#tree > .tn.dir.cat').allInnerTexts();
  expect(top.map(t => t.replace(/\s*\d+$/, '').trim())).toEqual(['תנך', 'משנה']);
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/packs-tree.png' });
  // a book opens and shows its text
  const path = await page.evaluate(() => LIB.files.find(f => f.title === 'ברכות').path);
  await page.goto(READER + '#p=' + encodeURIComponent(path));
  await expect(page.locator('#view')).toContainText('תפוזית');
  // and after a restart the packs are still there
  await page.reload();
  await page.waitForFunction(() => LIB.ready && LIB.files.filter(f => f.supported).length === 2);
});

test('the same book in two packs is shown from the pack with the higher priority', async ({ page }) => {
  await openPacks(page, [lib.openPack, lib.privatePack]);
  const books = await page.evaluate(() => LIB.files.filter(f => f.supported).map(f => ({ title: f.title, pack: f.pack.name, alts: f.pack.alts.length })));
  expect(books.filter(b => b.title === 'בראשית')).toEqual([{ title: 'בראשית', pack: 'חבילה פרטית', alts: 1 }]);
  const path = await page.evaluate(() => LIB.files.find(f => f.title === 'בראשית').path);
  await page.goto(READER + '#p=' + encodeURIComponent(path));
  await expect(page.locator('#view')).toContainText('בנוסח המדויק');
});
