import { test, expect } from '@playwright/test';
import { writeManifest } from './fixtures.mjs';
import { createServer } from 'node:http';
import { readFileSync, copyFileSync } from 'node:fs';
import { join, basename } from 'node:path';

const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';
test.describe.configure({ mode: 'serial' });

// the "internet" of these tests: files by their path
let server; const asked = [];
test.beforeAll(async () => {
  server = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const p = u.searchParams.get('path') || join(lib.base, decodeURIComponent(u.pathname.slice(1)));
    asked.push(p);
    try { const b = readFileSync(p); res.writeHead(200, { 'Content-Length': b.length }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(8792, '127.0.0.1', r));
});
test.afterAll(() => server && server.close());

async function fresh(page, index) {
  page.on('dialog', d => d.accept());
  await page.goto('/search.html');
  await page.evaluate(i => { localStorage.clear(); localStorage.setItem('ok-desk-places2', 'true'); if (i) localStorage.setItem('ok-desk-packsIndex', JSON.stringify(i)); }, index);
  await page.goto(READER);
  await expect(page.locator('#welcome h1')).toContainText('ברוכים הבאים');
}

test('the welcome screen is built around the libraries, with no Otzaria pickers', async ({ page }) => {
  await fresh(page, null);
  await expect(page.locator('#welcome')).toContainText('הספרייה המוכנה להורדה תהיה זמינה כאן בקרוב');
  await expect(page.locator('#pkAddFile')).toBeVisible();
  await expect(page.locator('#fxAdd')).toBeVisible();
  await expect(page.locator('#welcome')).not.toContainText('אוצריא');
  await expect(page.locator('#fxGo')).toBeDisabled();
});

test('the open library is downloaded from the welcome screen, opened, and updated to a new version', async ({ page }) => {
  writeManifest(lib.manifest, '1', lib.dl1);
  await fresh(page, lib.indexUrl);
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/welcome-packs.png' });
  await page.locator('[data-pkget="dl"]').click();
  await expect(page.locator('#pkHave')).toContainText('ספרייה להורדה', { timeout: 30_000 });
  await expect(page.locator('#pkHave')).toContainText('גרסה 1');
  // once installed it is not offered again
  await expect(page.locator('[data-pkget="dl"]')).toHaveCount(0);
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.some(f => f.title === 'פאה'));
  // and after a restart it is still the library
  await page.reload();
  await page.waitForFunction(() => LIB.ready && LIB.files.some(f => f.title === 'פאה'));
  // a new version is published: the library updates itself to it
  expect(await page.evaluate(() => LIB.files.some(f => f.title === 'דמאי'))).toBe(false);
  copyFileSync(lib.manifest2, lib.manifest);
  asked.length = 0;
  await page.evaluate(() => fxSetup());
  await page.locator('[data-pkupd="0"]').click();
  await expect(page.locator('#pkHave')).toContainText('גרסה 2', { timeout: 30_000 });
  await page.waitForFunction(() => LIB.ready && LIB.files.some(f => f.title === 'דמאי'), null, { timeout: 30_000 });
  // only the changes were downloaded, not the whole library
  expect(asked.map(p => basename(p))).toContain('dl-1-2.okdelta');
  expect(asked.map(p => basename(p))).not.toContain('dl-2.okpack');
});
