import { test, expect } from '@playwright/test';

const lib = JSON.parse(process.env.OK_E2E);

test('the file search indexes a folder and finds a word with prefixes and without niqqud', async ({ page }) => {
  await page.goto('/search.html');
  await page.evaluate(async dir => {
    const api = async (cmd, args) => (await fetch('/api/' + cmd, { method: 'POST', body: JSON.stringify(args || {}) })).json();
    const st = await api('settings');
    st.roots = [{ path: dir, name: 'בדיקה' }];
    await api('save_settings', { settings: st });
    await api('scan');
  }, lib.lib);
  await expect.poll(async () => page.evaluate(async () => {
    const r = await (await fetch('/api/search', { method: 'POST', body: JSON.stringify({ q: 'שמים', prefixes: true }) })).json();
    return r.total || (r.hits || []).length || 0;
  }), { timeout: 30_000 }).toBeGreaterThan(0);
});

test("the preview marks the found words where the engine says (no Hebrew rules in the window), the PDF viewer gets the query's words from the engine", async ({ page }) => {
  const path = lib.lib + '/תנך/בראשית.txt';
  await page.goto('/search.html?mode=view&q=' + encodeURIComponent('שמים -חושך') + '&path=' + encodeURIComponent(path));
  await expect(page.locator('#pvbody mark.hit')).toHaveCount(2);
  expect(await page.locator('#pvbody mark.hit').allTextContents()).toEqual(['הַשָּׁמַיִם', 'הַשָּׁמַיִם']);
  await expect(page.locator('#pCount')).toHaveText('1/2');
  const r = await page.evaluate(async () => (await fetch('/api/search', { method: 'POST', body: JSON.stringify({ q: 'שמים -חושך "בראשית ברא" OR ארץ* NEAR/3 x', prefixes: true }) })).json());
  expect(r.highlight.raw).toEqual(['שמים', 'בראשית', 'ברא', 'ארץ']);
});
