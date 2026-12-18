// Esc closes one thing: the window on top. A dialog, "מה חדש", the update window and "כתבו לנו" open above the
// settings; one Esc once closed both the window and the settings under it.
import { test, expect, type Page } from '@playwright/test';

async function reader(page: Page) {
  await page.goto('/index.html?desk=1');
  await page.waitForFunction('typeof openWhatsNew === "function" && typeof openSettings === "function" && typeof okConfirm === "function"');
}
const settingsOpen = (page: Page) => page.evaluate<boolean>('document.body.classList.contains("set-open")');

for (const [name, open, sel] of [
  ['a dialog', 'void (window.__ans = okConfirm("שאלה"))', '.okdlg'],
  ['"מה חדש"', 'openWhatsNew()', '.wnwin'],
  ['"כתבו לנו"', 'feedbackPanel()', '#fbp'],
] as const) {
  test(`Esc with ${name} above the settings closes it, and the settings stay`, async ({ page }) => {
    await reader(page);
    await page.evaluate('openSettings("sys")');
    await page.evaluate(open);
    await expect(page.locator(sel)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator(sel)).toHaveCount(0);
    expect(await settingsOpen(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => settingsOpen(page)).toBe(false);
  });
}

test('Esc in a dialog answers "no"', async ({ page }) => {
  await reader(page);
  await page.evaluate('void (window.__ans = okConfirm("שאלה"))');
  await expect(page.locator('.okdlg')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await page.evaluate('window.__ans')).toBe(false);
});

test('Esc closes the settings from a box inside them', async ({ page }) => {
  await reader(page);
  await page.evaluate('openSettings("sys")');
  await page.locator('#okSet .setq input').fill('גופן');
  await page.keyboard.press('Escape');
  await expect.poll(() => settingsOpen(page)).toBe(false);
});

test('Esc with the update window above the settings closes it, and the settings stay', async ({ page }) => {
  await reader(page);
  await page.evaluate('openSettings("sys")');
  await page.evaluate(`DESK.T = { invoke: async cmd => cmd === 'update_check' ? { current: '5.0.0', version: '99.1.0', notes: 'notes' } : null }; openUpdatePanel();`);
  await expect(page.locator('.updwin')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.updwin')).toHaveCount(0);
  expect(await settingsOpen(page)).toBe(true);
});
