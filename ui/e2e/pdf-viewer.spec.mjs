// The PDF viewer: everything a good PDF program shows — layouts, sizes, turning, the side panel (pages and the
// document's own table of contents), its links, find (the engine finds the pages), the hand and the area picture,
// page colours, the document's details and the keys.
import { test, expect } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { textPdf } from './fixtures.mjs';

const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';
test.describe.configure({ mode: 'serial' });

const WORDS = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'];
function makeDoc() {
  const dir = mkdtempSync(join(tmpdir(), 'ok-pdfv-'));
  // page 1 has a link to page 5; the table of contents points at pages 1, 3 and 6
  writeFileSync(join(dir, 'מסמך לבדיקה.pdf'), textPdf(WORDS.map((w, i) => `${w} page ${i + 1}`), { outline: [['Opening', 0], ['Middle', 2], ['Closing', 5]], links: [[0, 4]] }));
  return dir;
}

async function openDoc(page) {
  const dir = makeDoc();
  const answers = [lib.lib, dir];
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift() ?? '') : d.accept());
  await page.goto('/search.html');
  await page.evaluate(() => localStorage.setItem('ok-desk-places2', 'true'));
  await page.goto(READER);
  await expect(page.locator('#welcome h1')).toContainText('ברוכים הבאים');
  await page.locator('#fxAdd').click(); await page.locator('#fxAdd').click();
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.some(x => /מסמך לבדיקה/.test(x.path)));
  await page.evaluate(() => { const f = LIB.files.find(x => /מסמך לבדיקה/.test(x.path)); go({ p: f.path }); });
  await page.waitForFunction(() => PDFV.doc && PDFV.doc.numPages === 6 && document.querySelector('.pdfp canvas'), null, { timeout: 30_000 });
}
// the folders added here also go into the files search's settings, which the engine keeps for every test after
test.afterEach(async ({ page }) => {
  await page.evaluate(async () => { const st = await DESK.call('settings', {}); st.roots = []; await DESK.call('save_settings', { settings: st }); }).catch(() => {});
});
const cur = page => page.evaluate(() => PDFV.cur);
const box = (page, n) => page.evaluate(n => { const r = PDFV.pages[n - 1].getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), shown: r.width > 0 }; }, n);

test('moving in the document, and its sizes: percent of the real size, fit width, whole page, Ctrl+wheel', async ({ page }) => {
  await openDoc(page);
  await expect(page.locator('#bar.pdfbar')).toBeVisible();
  // pages
  await page.locator('#pNext').click(); expect(await cur(page)).toBe(2);
  await page.locator('#pLast').click(); await expect.poll(() => cur(page)).toBe(6);
  await page.locator('#pFirst').click(); await expect.poll(() => cur(page)).toBe(1);
  await page.locator('#pdfPg').fill('4'); await page.locator('#pdfPg').press('Enter');
  await expect.poll(() => cur(page)).toBe(4);
  await page.keyboard.press('Home'); await expect.poll(() => cur(page)).toBe(1);
  await page.keyboard.press('End'); await expect.poll(() => cur(page)).toBe(6);
  // 100% = the printed size: a page of 400 pt is 533 px
  await page.locator('#pZoom').selectOption('100');
  expect((await box(page, 6)).w).toBe(533);
  await page.locator('#pZi').click(); expect((await box(page, 6)).w).toBe(Math.round(400 * 96 / 72 * 1.25));
  await page.locator('#pZo').click(); await page.locator('#pZo').click(); expect((await box(page, 6)).w).toBe(Math.round(400 * 96 / 72 * 0.85));
  // whole page: the page's height fits the window; fit width: wider than that
  await page.keyboard.press('Control+0');
  const main = await page.evaluate(() => ({ h: $('#main').clientHeight, w: $('#main').clientWidth }));
  const pg = await box(page, 6); expect(pg.h).toBeLessThanOrEqual(main.h);
  await page.keyboard.press('Control+2');
  expect((await box(page, 6)).w).toBeGreaterThan(pg.w);
  expect(await page.evaluate(() => S.pdfZoom)).toBe('fit');
  // Ctrl + the wheel: smooth, around the mouse; then drawn again sharp at the new size
  await page.keyboard.press('Control+1');
  const before = (await box(page, 6)).w;
  const at = await box(page, 6);
  await page.mouse.move(at.x + 100, Math.max(200, at.y + 100));
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -300); await page.keyboard.up('Control');
  await expect.poll(async () => (await box(page, 6)).w).toBeGreaterThan(before);
  await page.waitForFunction(() => { const r = PDFV.rendered.get(PDFV.cur); return r && r.scale === PDFV.scale && !r.busy; });
  // the picture is as sharp as the screen: its pixels follow the page's size
  const sharp = await page.evaluate(() => { const c = PDFV.pages[PDFV.cur - 1].querySelector('canvas'); return c.width / PDFV.pages[PDFV.cur - 1].clientWidth; });
  expect(sharp).toBeGreaterThan(0.95);
});

test('layouts: one page at a time, continuous, two pages right to left, and with the cover alone', async ({ page }) => {
  await openDoc(page);
  const menu = async item => { await page.locator('#pViewMenu').click(); await page.locator(`#pdfMenu [data-pm="${item}"]`).click(); };
  await menu('l:single');
  await page.locator('#pdfPg').fill('3'); await page.locator('#pdfPg').press('Enter');
  expect((await box(page, 3)).shown).toBe(true);
  expect((await box(page, 2)).shown).toBe(false);
  await page.keyboard.press('PageDown'); await expect.poll(() => cur(page)).toBe(4);
  expect((await box(page, 3)).shown).toBe(false);
  // two pages a row, the first on the right (a Hebrew book)
  await menu('l:two');
  expect(await page.locator('.pdfrow').count()).toBe(3);
  const [a, b] = [await box(page, 1), await box(page, 2)];
  expect(a.y).toBe(b.y); expect(a.x).toBeGreaterThan(b.x);
  await menu('rtl');
  const [a2, b2] = [await box(page, 1), await box(page, 2)];
  expect(a2.x).toBeLessThan(b2.x);
  await menu('rtl');
  // the cover alone, then pairs
  await menu('l:twoCover');
  expect(await page.locator('.pdfrow').count()).toBe(4);
  expect(await page.evaluate(() => [...document.querySelectorAll('.pdfrow')].map(r => r.children.length))).toEqual([1, 2, 2, 1]);
  await menu('l:cont');
  expect(await page.locator('.pdfrow').count()).toBe(0);
  // kept for next time
  expect(await page.evaluate(() => S.pdfv.layout)).toBe('cont');
});

test('turning the document, kept for that document; page colours', async ({ page }) => {
  await openDoc(page);
  await page.locator('#pRot').click();
  await page.waitForFunction(() => { const t = PDFV.pages[PDFV.cur - 1].querySelector('.textLayer'); return t && t.getAttribute('data-main-rotation') === '90'; });
  expect(await page.evaluate(() => PDFV.rot)).toBe(90);
  const path = await page.evaluate(() => LIB.files[ST.bookId].path);
  expect(await page.evaluate(p => S.pdfRot[p], path)).toBe(90);
  // the text is still where its words are on the turned page: the selection layer is inside the page
  const inside = await page.evaluate(() => { const p = PDFV.pages[PDFV.cur - 1].getBoundingClientRect(); const s = PDFV.pages[PDFV.cur - 1].querySelector('.textLayer span:not(.markedContent)').getBoundingClientRect(); return s.left >= p.left - 1 && s.right <= p.right + 1 && s.top >= p.top - 1 && s.bottom <= p.bottom + 1 && s.height > s.width; });
  expect(inside).toBe(true);
  await page.keyboard.press('Control+Shift+Minus');
  await expect.poll(() => page.evaluate(() => PDFV.rot)).toBe(0);
  expect(await page.evaluate(p => S.pdfRot[p], path)).toBeUndefined();
  // colours
  await page.locator('#pViewMenu').click(); await page.locator('#pdfMenu [data-pm="c:dark"]').click();
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.pdfp canvas')).filter)).toContain('invert');
  await page.locator('#pViewMenu').click(); await page.locator('#pdfMenu [data-pm="c:normal"]').click();
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.pdfp canvas')).filter)).toBe('none');
});

test('the side panel: pages as pictures and the document\'s own table of contents; the document\'s links', async ({ page }) => {
  await openDoc(page);
  await page.locator('#pSide').click();
  await expect(page.locator('.pdfside')).toBeVisible();
  await expect(page.locator('.pdfth')).toHaveCount(6);
  await page.waitForFunction(() => document.querySelectorAll('.pdfth canvas').length >= 3);
  await page.locator('.pdfth[data-n="4"]').click();
  await expect.poll(() => cur(page)).toBe(4);
  await expect(page.locator('.pdfth.on')).toHaveAttribute('data-n', '4');
  // the table of contents
  await page.locator('[data-side="outline"]').click();
  await expect(page.locator('.pdfol button')).toHaveText(['Opening', 'Middle', 'Closing']);
  await page.locator('.pdfol button', { hasText: 'Closing' }).click();
  await expect.poll(() => cur(page)).toBe(6);
  await page.locator('.pdfol button', { hasText: 'Middle' }).click();
  await expect.poll(() => cur(page)).toBe(3);
  await page.locator('#pSide').click();
  await expect(page.locator('.pdfside')).toBeHidden();
  // the link on page 1 goes to page 5
  await page.locator('#pFirst').click();
  await page.waitForFunction(() => PDFV.pages[0].querySelector('.pdflink'));
  await page.locator('.pdfp[data-n="1"] .pdflink').click();
  await expect.poll(() => cur(page)).toBe(5);
});

test('find in the document: the engine finds the pages, Enter goes from one to the next, the words are marked', async ({ page }) => {
  await openDoc(page);
  await page.keyboard.press('Control+f');
  await expect(page.locator('#pFind')).toBeFocused();
  await page.locator('#pFind').fill('Delta');
  await page.locator('#pFind').press('Enter');
  await expect(page.locator('#pFindN')).toHaveText('1 / 1 עמוד');
  await expect.poll(() => cur(page)).toBe(4);
  await expect(page.locator('.pdfp[data-n="4"] mark.pdfhit')).toHaveText('Delta');
  // a word on every page: Enter moves on, Shift+Enter back
  await page.locator('#pFind').fill('page');
  await page.locator('#pFind').press('Enter');
  await expect(page.locator('#pFindN')).toHaveText(/^\d \/ 6 עמודים$/);
  const p1 = await cur(page);
  await page.locator('#pFind').press('Enter');
  await expect.poll(() => cur(page)).toBe(p1 % 6 + 1);
  await page.locator('#pFind').press('Shift+Enter');
  await expect.poll(() => cur(page)).toBe(p1);
  await page.locator('#pFind').fill('Zulu');
  await page.locator('#pFind').press('Enter');
  await expect(page.locator('#pFindN')).toHaveText('לא נמצא');
  await page.locator('#pFind').press('Escape');
  await expect(page.locator('mark.pdfhit')).toHaveCount(0);
});

test('the hand drags the page, the area picture is copied, the details of the document', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openDoc(page);
  await page.locator('#pZoom').selectOption('200');
  await page.locator('#pTool-hand').click();
  await expect(page.locator('#pdfv')).toHaveClass(/tool-hand/);
  const y0 = await page.evaluate(() => $('#main').scrollTop);
  const b = await box(page, 1);
  const sx = b.x + 200, sy = Math.max(250, b.y + 300);
  await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx, sy - 150, { steps: 5 }); await page.mouse.up();
  expect(await page.evaluate(() => $('#main').scrollTop)).toBeGreaterThan(y0 + 100);
  // the area picture
  await page.locator('#pViewMenu').click(); await page.locator('#pdfMenu [data-pm="t:snap"]').click(); // (the area picture is in the menu only)
  // a point on a page, away from the bar
  const { x, y } = await page.evaluate(() => { const m = $('#main').getBoundingClientRect(); for (let y = m.top + 160; y < m.bottom; y += 20) { const el = document.elementFromPoint(m.left + m.width / 2, y); if (el && el.closest('.pdfp') && !el.closest('.pdflink')) return { x: m.left + m.width / 2 - 60, y }; } return {}; });
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 120, y + 80, { steps: 4 }); await page.mouse.up();
  await expect(page.locator('#toast, .toast').first()).toContainText('צילום האזור הועתק');
  const types = await page.evaluate(async () => (await navigator.clipboard.read())[0].types);
  expect(types).toContain('image/png');
  await page.locator('#pTool-select').click();
  // the details
  await page.locator('#pViewMenu').click(); await page.locator('#pdfMenu [data-pm="props"]').click();
  await expect(page.locator('.pdfprops')).toContainText('מספר עמודים');
  await expect(page.locator('.pdfprops')).toContainText('14.1 × 14.1 ס״מ');
});

test('the bar: under the pages by default, above them by the setting; find opens with Ctrl+F and closes with Esc', async ({ page }) => {
  await openDoc(page);
  const where = () => page.evaluate(() => { const b = $('#bar').getBoundingClientRect(), m = $('#main').getBoundingClientRect(); return { bottom: Math.abs(b.bottom - m.bottom) < 2, top: Math.abs(b.top - m.top) < 2 }; });
  expect(await where()).toEqual({ bottom: true, top: false });
  await expect(page.locator('#bar .title')).toHaveCount(0);
  await expect(page.locator('#pMark, #pTool-snap')).toHaveCount(0);
  await expect(page.locator('#pFindBox')).toBeHidden();
  await page.keyboard.press('Control+f');
  await expect(page.locator('#pFind')).toBeFocused();
  await page.locator('#pFind').press('Escape');
  await expect(page.locator('#pFindBox')).toBeHidden();
  // the setting moves it above the pages at once
  await page.evaluate(() => { S.pdfBar = 'top'; save(); pdfBarPlace(); });
  expect(await where()).toEqual({ bottom: false, top: true });
  await page.evaluate(() => { delete S.pdfBar; save(); pdfBarPlace(); });
  expect(await where()).toEqual({ bottom: true, top: false });
});
