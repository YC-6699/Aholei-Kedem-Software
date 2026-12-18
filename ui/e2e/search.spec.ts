// The files search (ui/src), by itself as the reader shows it in its frames: the index, the page's own list and
// preview, its drawers, a PDF in the preview and the OCR of scanned files.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { textPdf, scanPdf } from './fixtures.mjs';

const lib: { base: string; lib: string } = JSON.parse(process.env.OK_E2E ?? '');

/** a command of the engine, held to the contract like the program's own calls */
async function api<K extends keyof Engine.Commands>(request: APIRequestContext, cmd: K, args?: Engine.Commands[K]['args']): Promise<Engine.Commands[K]['answer']> {
  return (await request.post('/api/' + cmd, { data: args ?? {} })).json();
}
/** how many files the index finds for these words */
const found = async (request: APIRequestContext, q: string) => (await api(request, 'search', { q, prefixes: true })).total;
/** the folders the search reads, set anew, and read into the index */
async function folders(request: APIRequestContext, roots: Engine.Root[]) {
  const st = await api(request, 'settings');
  await api(request, 'save_settings', { settings: { ...st, roots } });
  await api(request, 'scan');
}
/** the page with a word typed, and its results there */
async function searched(page: Page, q: string) {
  await page.goto('/search.html');
  await page.locator('#q').fill(q);
  await expect(page.locator('#rlist .hit').first()).toBeVisible();
}

const BOOKS = { path: lib.lib, name: 'בדיקה' };
/** a folder of PDF files: one with text, one scanned (two pictures and no text) */
const pdfDir = join(lib.base, 'מסמכים לחיפוש');
const PDFS = { path: pdfDir, name: 'מסמכים' };
const scan = join(pdfDir, 'סריקה.pdf');

test('the file search indexes a folder and finds a word with prefixes and without niqqud', async ({ request }) => {
  await folders(request, [BOOKS]);
  await expect.poll(() => found(request, 'שמים'), { timeout: 30_000 }).toBeGreaterThan(0);
});

test("the preview marks the found words where the engine says (no Hebrew rules in the window), the PDF viewer gets the query's words from the engine", async ({ page, request }) => {
  const path = lib.lib + '/תנך/בראשית.txt';
  await page.goto('/search.html?mode=view&q=' + encodeURIComponent('שמים -חושך') + '&path=' + encodeURIComponent(path));
  await expect(page.locator('#pvbody mark.hit')).toHaveCount(2);
  expect(await page.locator('#pvbody mark.hit').allTextContents()).toEqual(['הַשָּׁמַיִם', 'הַשָּׁמַיִם']);
  await expect(page.locator('#pCount')).toHaveText('1/2');
  const r = await api(request, 'search', { q: 'שמים -חושך "בראשית ברא" OR ארץ* NEAR/3 x', prefixes: true });
  expect(r.highlight.raw).toEqual(['שמים', 'בראשית', 'ברא', 'ארץ']);
});

test('a word typed lists the files, the first one is shown with its marks, and the keys move between the places and the files', async ({ page, request }) => {
  await searched(page, 'שמים');
  const total = await found(request, 'שמים');
  await expect(page.locator('#rhead b')).toHaveText(String(total));
  await expect(page.locator('#rlist .hit')).toHaveCount(total);
  // the first file is chosen and shown, the first place in it marked
  await expect(page.locator('#rlist .hit.sel')).toHaveAttribute('data-i', '0');
  const name = await page.locator('#rlist .hit.sel .nm').innerText();
  await expect(page.locator('#pvtitle b')).toHaveText(name);
  await expect(page.locator('#pvbody mark.hit.cur')).toHaveCount(1);
  const marks = await page.locator('#pvbody mark.hit').count();
  await expect(page.locator('#pCount')).toHaveText('1/' + marks);
  // F3 goes to the next place, and round to the first after the last
  for (let k = 2; k <= marks + 1; k++) {
    await page.keyboard.press('F3');
    await expect(page.locator('#pCount')).toHaveText((k > marks ? 1 : k) + '/' + marks);
  }
  await page.keyboard.press('Shift+F3');
  await expect(page.locator('#pCount')).toHaveText(marks + '/' + marks);
  // a word nothing has: the list says so
  await page.locator('#q').fill('מילהשאיננה');
  await expect(page.locator('#rlist .empty')).toContainText('לא נמצאו תוצאות');
  // Esc empties the search
  await page.keyboard.press('Escape');
  await expect(page.locator('#q')).toHaveValue('');
  await expect(page.locator('#rhead')).toBeEmpty();
});

test('a favourite file and the history of the searches: kept by the engine, opened from their lists, and cleared', async ({ page, request }) => {
  await searched(page, 'שמים');
  const name = await page.locator('#rlist .hit.sel .nm').innerText();
  // a favourite: the star in the preview and beside the file in the list
  await page.locator('#pFav').click();
  await expect(page.locator('#pFav')).toHaveText('★');
  await expect(page.locator('#rlist .hit.sel .fav')).toHaveCount(1);
  expect((await api(request, 'list', { which: 'favorites' })).length).toBe(1);
  // its list opens it, also after the search was emptied
  await page.keyboard.press('Escape');
  await page.locator('[data-drawer="favorites"]').click();
  await expect(page.locator('#dTitle')).toHaveText('מועדפים');
  await expect(page.locator('#dBody .ditem b')).toHaveText([name]);
  await page.locator('#dBody .ditem').click();
  await expect(page.locator('#pvtitle b')).toHaveText(name);
  await expect(page.locator('#pFav')).toHaveText('★');
  await expect(page.locator('#pCount')).toHaveText('0');
  await page.locator('#dClear').click();
  await expect(page.locator('#dBody .empty')).toContainText('אין מועדפים');
  // the list emptied: the file shown is no favourite any more
  await expect(page.locator('#pFav')).toHaveText('☆');
  // the same button closes its drawer
  await page.locator('[data-drawer="favorites"]').click();
  await expect(page.locator('#drawer')).toBeHidden();
  // the history: Enter keeps the search, with its choices
  await page.locator('#oPfx').uncheck();
  await page.locator('#q').fill('ארץ');
  await page.locator('#q').press('Enter');
  await page.locator('#oPfx').check();
  await page.locator('#q').fill('');
  await page.locator('[data-drawer="history"]').click();
  await expect(page.locator('#dBody .ditem b').first()).toHaveText('ארץ');
  await page.locator('#dBody .ditem').first().click();
  await expect(page.locator('#drawer')).toBeHidden();
  await expect(page.locator('#q')).toHaveValue('ארץ');
  await expect(page.locator('#oPfx')).not.toBeChecked();
  await expect(page.locator('#rhead')).toContainText('בלי תחיליות');
  await page.locator('[data-drawer="history"]').click();
  await page.locator('#dClear').click();
  await expect(page.locator('#dBody .empty')).toContainText('אין עדיין חיפושים');
  expect(await api(request, 'list', { which: 'history' })).toEqual([]);
});

test('the page by itself has its own settings: the folders, the size of the letters, the prefixes', async ({ page, request }) => {
  await page.goto('/search.html');
  await page.locator('[data-drawer="settings"]').click();
  await expect(page.locator('#dBody .root b')).toHaveText([BOOKS.name]);
  await expect(page.locator('#dBody .root small')).toContainText(BOOKS.path);
  const size = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--fs'));
  expect(await size()).toBe('15px');
  await page.locator('#sFont').fill('18');
  expect(await size()).toBe('18px');
  await expect(page.locator('#sFontV')).toHaveText('18');
  await expect.poll(async () => (await api(request, 'settings')).ui.fontSize).toBe(18);
  // Ctrl and − make them smaller from anywhere in the page
  await page.keyboard.press('Control+-');
  await expect.poll(size).toBe('17px');
  await page.locator('#sFont').fill('15');
  await expect.poll(async () => (await api(request, 'settings')).ui.fontSize).toBe(15);
  // the default of "with prefixes" is the box of the search too
  await page.locator('#sPfx').uncheck();
  await expect(page.locator('#oPfx')).not.toBeChecked();
  await expect.poll(async () => (await api(request, 'settings')).prefixes).toBe(false);
  await page.locator('#sPfx').check();
  await expect.poll(async () => (await api(request, 'settings')).prefixes).toBe(true);
  // the help is a drawer of its own
  await page.locator('#sHelp').click();
  await expect(page.locator('#dTitle')).toHaveText('תחביר החיפוש');
  await page.locator('#dClose').click();
  await expect(page.locator('#drawer')).toBeHidden();
});

test('a PDF in the preview: its pages, the found word counted, and a scanned page drawn whichever way it is packed', async ({ page, request }) => {
  mkdirSync(pdfDir, { recursive: true });
  writeFileSync(join(pdfDir, 'ספר מודפס.pdf'), textPdf(['Zebrafinch on the first page', 'Kingfisher on the second page']));
  writeFileSync(scan, scanPdf());
  await folders(request, [BOOKS, PDFS]);
  await expect.poll(() => found(request, 'Kingfisher'), { timeout: 30_000 }).toBe(1);
  await searched(page, 'Kingfisher');
  // two folders: each is a chip to search in
  await expect(page.locator('#fRoots .chip')).toHaveText([BOOKS.name, PDFS.name]);
  await expect(page.locator('#pvbody .pdfViewer .page')).toHaveCount(2);
  await expect(page.locator('#pCount')).toHaveText('1/1');
  // only the books' folder: the file is not found there
  await page.locator('#fRoots .chip').first().click();
  await expect(page.locator('#rlist .empty')).toContainText('לא נמצאו תוצאות');
  // a scanned file: no text to find, and its pages are drawn (JBIG2, then JPEG 2000: each needs PDF.js's own decoder)
  await page.goto('/search.html?mode=view&path=' + encodeURIComponent(scan));
  await expect(page.locator('#pvbody .pv-note')).toContainText('קובץ סרוק');
  for (const n of [1, 2]) {
    const canvas = page.locator(`#pvbody .page[data-page-number="${n}"] canvas`);
    await canvas.scrollIntoViewIfNeeded();
    // the picture's top-left quarter is dark, the quarter beside it white
    await expect.poll(() => canvas.evaluate((c: HTMLCanvasElement) => {
      const light = (x: number, y: number) => { const [r = 255, g = 255, b = 255] = c.getContext('2d')?.getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data ?? []; return (r + g + b) / 3; };
      return { dark: light(0.25, 0.25) < 90, white: light(0.75, 0.25) > 200 };
    }), { timeout: 15_000 }).toEqual({ dark: true, white: true });
  }
});

test('the OCR of the scanned files reads every page and keeps the text, so the file is found by its words', async ({ page, request }) => {
  expect(await api(request, 'scanned')).toEqual([scan]);
  // the reading itself is Windows': here each page's picture is taken and a text answered in its place
  const pictures: string[] = [];
  await page.route('**/api/ocr_image', async (route) => {
    const { png }: Engine.Commands['ocr_image']['args'] = route.request().postDataJSON();
    pictures.push(png.slice(0, 22));
    await route.fulfill({ json: `אפרסמונית ${pictures.length}` });
  });
  await page.goto('/search.html');
  await expect(page.locator('#sText')).toContainText('קבצים באינדקס');
  await page.evaluate(() => window.__okRunOcr?.());
  await expect(page.locator('#toast')).toHaveText('זיהוי הטקסט הסתיים');
  expect(pictures).toEqual(['data:image/png;base64,', 'data:image/png;base64,']);
  // the text was kept: the file is no longer a scanned one, and the search finds it by a page's words
  expect(await api(request, 'scanned')).toEqual([]);
  expect(await api(request, 'text', { path: scan })).toBe('\f[עמוד 1]\nאפרסמונית 1\n\f[עמוד 2]\nאפרסמונית 2');
  await expect.poll(() => found(request, '"אפרסמונית 2"')).toBe(1);
  // the folders as the other tests expect them
  await folders(request, [BOOKS]);
});
