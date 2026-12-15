// The tool "מודל בית המקדש" (reader/src/73-mikdash.js, the engine's mikdash.rs): off at first, downloaded only when
// it is turned on, shown in a tab of its own, and updated apart from the program from its own manifest.
import { test, expect } from '@playwright/test';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';
const dir = mkdtempSync(join(tmpdir(), 'ok-mikdash-'));
const url = f => `http://127.0.0.1:8791/file?path=${encodeURIComponent(f)}`;
const MAN = join(dir, 'manifest.json');
// "publishes" a version of the model: its page and the manifest that names it
function publish(v) {
  const body = `<!DOCTYPE html><html lang="he" dir="rtl"><body><h1 id="v">מודל גרסה ${v}</h1></body></html>`;
  const f = join(dir, `model-${v}.html`);
  writeFileSync(f, body);
  writeFileSync(MAN, JSON.stringify({ version: v, date: '2026-12-15', notes: `שינוי ${v}`, file: { url: url(f), size: Buffer.byteLength(body), sha256: createHash('sha256').update(body).digest('hex') } }));
}

test.describe.configure({ mode: 'serial' });

test('off at first; turned on it is downloaded, opens in its own tab, and a new version comes without a new program', async ({ page }) => {
  publish(1);
  const answers = [lib.bavliPack];
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift() ?? '') : d.accept());
  await page.goto('/search.html');
  await page.evaluate(m => { localStorage.clear(); localStorage.setItem('ok-desk-places2', 'true'); localStorage.setItem('ok-desk-mikdashManifest', m); }, url(MAN));
  await page.goto(READER);
  await page.locator('#pkAddFile').click();
  await expect(page.locator('#pkHave .lbitem')).toHaveCount(1);
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.length > 0);
  await page.evaluate(() => DESK.call('mikdash_remove', {}));

  // not in the tools menu, and nothing downloaded
  await page.locator('#tbTools').click();
  await expect(page.locator('#toolsPop [data-t="mikdash"]')).toHaveCount(0);
  await page.locator('#tbTools').click();
  expect(await page.evaluate(async () => (await DESK.call('mikdash_status', {})).installed)).toBeNull();

  // turned on: the model is downloaded
  await page.evaluate(() => TOOLS.set('mikdash', true));
  await expect.poll(() => page.evaluate(async () => { const s = await DESK.call('mikdash_status', {}); return s.installed && s.installed.version; }), { timeout: 20_000 }).toBe(1);

  // the tab
  await page.locator('#tbTools').click();
  await page.locator('#toolsPop [data-t="mikdash"]').click();
  const fr = page.frameLocator('#mkFrame');
  await expect(fr.locator('#v')).toHaveText('מודל גרסה 1');
  expect(await page.evaluate(() => S.tabs[S.tabIdx].title)).toBe('מודל בית המקדש');

  // a new version: downloaded at the user's word, shown when asked, the old one shown until then
  publish(2);
  await page.evaluate(() => TOOLS.list.find(t => t.id === 'mikdash').open());
  await expect(page.locator('#mkNew')).toBeVisible({ timeout: 20_000 });
  await expect(fr.locator('#v')).toHaveText('מודל גרסה 1');
  await page.locator('#mkLoad').click();
  await expect(fr.locator('#v')).toHaveText('מודל גרסה 2');
  await expect(page.locator('#mkNew')).toBeHidden();

  // another tab hides it; closing its tab removes the frame
  await page.evaluate(() => openInNewTab({}));
  await expect(page.locator('#mkFrame')).toBeHidden();
  await page.evaluate(() => { const i = S.tabs.findIndex(t => t.params && t.params.mikdash); S.tabs.splice(i, 1); S.tabIdx = S.tabs.length - 1; save(); drawTabs(); });
  await expect(page.locator('#mkFrame')).toHaveCount(0);

  // the settings: its version, and removing it from the computer
  await page.evaluate(() => openSettings(['tools', 'tool-mikdash']));
  await expect(page.locator('.mkinfo')).toContainText('גרסה 2');
  await page.evaluate(() => DESK.call('mikdash_remove', {}));
  expect(await page.evaluate(async () => (await DESK.call('mikdash_status', {})).installed)).toBeNull();

  await page.evaluate(async () => { for (const h of PACKS.list) await DESK.call('pack_remove', { path: h.path }); localStorage.clear(); });
});
