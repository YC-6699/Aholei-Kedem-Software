// The tool "מודל בית המקדש" (reader/src/73-mikdash.js, the engine's mikdash.rs): off at first, its models downloaded
// only when it is turned on, shown in a tab of its own with a row choosing the model, and each updated apart from
// the program: ours from its manifest, the other from its authors' version.txt.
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
// the other model, as its authors publish it: the page and version.txt (version, size, sha256)
const VT = join(dir, 'version.txt'), YONI = join(dir, 'yoni.html');
{
  const body = '<!DOCTYPE html><html><body><h1 id="v">המודל של יוני</h1></body></html>';
  writeFileSync(YONI, body);
  writeFileSync(VT, `6.0.2\n${Buffer.byteLength(body)}\n${createHash('sha256').update(body).digest('hex')}\n`);
}
const SOURCES = { eshkolot: { manifest: url(MAN) }, yoni: { versionTxt: url(VT), file: url(YONI) } };

test.describe.configure({ mode: 'serial' });

test('off at first; turned on it is downloaded, opens in its own tab, and a new version comes without a new program', async ({ page }) => {
  publish(1);
  const answers = [lib.bavliPack];
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift() ?? '') : d.accept());
  await page.goto('/search.html');
  await page.evaluate(m => { localStorage.clear(); localStorage.setItem('ok-desk-places2', 'true'); localStorage.setItem('ok-desk-mikdashSource', JSON.stringify(m)); }, SOURCES);
  await page.goto(READER);
  await page.locator('#pkAddFile').click();
  await expect(page.locator('#pkHave .lbitem')).toHaveCount(1);
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.length > 0);
  await page.evaluate(async () => { for (const id of ['eshkolot', 'yoni']) await DESK.call('mikdash_remove', { id }); });
  const inst = id => page.evaluate(async id => { const m = (await DESK.call('mikdash_status', {})).models.find(m => m.id === id); return m && m.installed && m.installed.version; }, id);

  // not in the tools menu, and nothing downloaded
  await page.locator('#tbTools').click();
  await expect(page.locator('#toolsPop [data-t="mikdash"]')).toHaveCount(0);
  await page.locator('#tbTools').click();
  expect(await inst('eshkolot')).toBeFalsy();
  expect(await inst('yoni')).toBeFalsy();

  // turned on: both models are downloaded
  await page.evaluate(() => TOOLS.set('mikdash', true));
  await expect.poll(() => inst('eshkolot'), { timeout: 20_000 }).toBe(1);
  await expect.poll(() => inst('yoni'), { timeout: 20_000 }).toBe('6.0.2');

  // the tab
  await page.locator('#tbTools').click();
  await page.locator('#toolsPop [data-t="mikdash"]').click();
  const fr = page.frameLocator('#mkFrame');
  await page.locator('#mkBar [data-m="eshkolot"]').click();
  await expect(fr.locator('#v')).toHaveText('מודל גרסה 1');
  expect(await page.evaluate(() => S.tabs[S.tabIdx].title)).toBe('מודל בית המקדש');

  // the row at the top chooses the other model, with its authors' names
  await page.locator('#mkBar [data-m="yoni"]').click();
  await expect(fr.locator('#v')).toHaveText('המודל של יוני');
  await expect(page.locator('#mkBar small')).toContainText('יוני מאיר');
  // the row is in the row under the tabs, not a row of its own
  await expect(page.locator('#navrow #mkBar')).toHaveCount(1);
  await page.locator('#mkBar [data-m="eshkolot"]').click();
  await expect(fr.locator('#v')).toHaveText('מודל גרסה 1');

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
  await expect(page.locator('.mkinfo').first()).toContainText('גרסה 2');
  await expect(page.locator('.mkinfo').nth(1)).toContainText('גרסה 6.0.2');
  await expect(page.locator('.mklic')).toHaveCount(1);
  // "בדיקה עכשיו" says what it does: a new version is downloaded and said so; a second check says it is the latest
  publish(3);
  const btn = page.locator('#okSet .setbtn.pri', { hasText: /בדיקה עכשיו|בודק|מוריד/ });
  await btn.click();
  await expect(page.locator('.mkinfo').first()).toContainText('הגרסה החדשה הורדה', { timeout: 20_000 });
  await expect(page.locator('.mkinfo').first()).toContainText('גרסה 3');
  await expect(btn).toHaveText('בדיקה עכשיו');
  await btn.click();
  await expect(page.locator('.mkinfo').first()).toContainText('זו הגרסה האחרונה', { timeout: 20_000 });
  await page.evaluate(async () => { for (const id of ['eshkolot', 'yoni']) await DESK.call('mikdash_remove', { id }); });
  expect(await inst('eshkolot')).toBeFalsy();

  await page.evaluate(async () => { for (const h of PACKS.list) await DESK.call('pack_remove', { path: h.path }); localStorage.clear(); });
});
