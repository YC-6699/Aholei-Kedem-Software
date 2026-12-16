// The lesson tool "ירוץ קורא" (reader/src/71-yk.js, ui/public/yk, the engine's yk.rs): a tool of כלים shown in a tab,
// its text made from the library's Bavli, the user's files kept by the engine, its settings in the program's settings.
import { test, expect } from '@playwright/test';

const lib = JSON.parse(process.env.OK_E2E);
const READER = '/index.html?desk=1';

test.describe.configure({ mode: 'serial' });

async function openWithBavli(page) {
  const answers = [lib.bavliPack];
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift() ?? '') : d.accept());
  await page.goto('/search.html');
  await page.evaluate(() => localStorage.setItem('ok-desk-places2', 'true'));
  await page.goto(READER);
  await expect(page.locator('#welcome h1')).toContainText('ברוכים הבאים');
  await page.locator('#pkAddFile').click();
  await expect(page.locator('#pkHave .lbitem')).toHaveCount(1);
  await page.locator('#fxGo').click();
  await page.waitForFunction(() => LIB.ready && LIB.files.length > 0);
}
// the tool's own data and the pack go when the test ends: the tests share one engine
async function cleanUp(page) {
  await page.evaluate(async () => {
    for (const rel of ['user/notes/36.json', 'user/text/36.html', 'user/trans/36.json', 'user/state.json']) await DESK.call('yk_remove', { rel }).catch(() => {});
    // pictures last: one an explanation still shows is not removed
    for (const m of await DESK.call('yk_list', { rel: 'user/media' })) await DESK.call('yk_remove_media', { rel: 'user/media/' + m }).catch(() => {});
    for (const m of (await DESK.call('yk_index', {})).models || []) await DESK.call('yk_remove_model', { name: m });
    for (const h of PACKS.list) await DESK.call('pack_remove', { path: h.path });
    localStorage.clear();
  });
}
const ykFrame = page => page.frames().find(f => /\/yk\/index\.html/.test(f.url()));

test('the tool opens from כלים in a tab of its own, with the masechtot of the library', async ({ page }) => {
  await openWithBavli(page);
  await page.locator('#tbTools').click();
  await page.locator('#toolsPop [data-t="yk"]').click();
  const fr = page.frameLocator('#ykFrame');
  // only the masechet the library has can be opened
  await expect(fr.locator('#home .mcard')).toHaveCount(37);
  await expect(fr.locator('#home .mcard:not([disabled])')).toHaveText(['תמיד']);
  expect(await page.evaluate(() => S.tabs[S.tabIdx].title)).toBe('ירוץ קורא');
  await fr.locator('#home .mcard[data-id="36"]').click();
  // the engine made the tool's form from the pack's text: a chapter heading named by its הדרן, labels, daf marks
  await expect(fr.locator('#text h2.perek')).toHaveCount(2);
  await expect(fr.locator('#text h2.perek').first()).toContainText('פרק א');
  await expect(fr.locator('#text .lbl').first()).toHaveText('מתניתין');
  expect(await fr.locator('#text .daf').evaluateAll(l => l.map(d => d.dataset.daf))).toEqual(['כה:', 'כו.', 'כח:']);
  await expect.poll(() => page.evaluate(() => S.tabs[S.tabIdx].title)).toContain('ירוץ קורא – תמיד');
  // the letters are one of the program's own fonts, never a font that is not shipped
  const font = await fr.locator('#text').evaluate(e => getComputedStyle(e).fontFamily);
  expect(font).toContain('Frank Ruehl CLM');
  // another tab hides the tool without closing it; opening it again returns to the same tab and place
  await page.evaluate(() => openInNewTab({}));
  await expect(page.locator('#ykFrame')).toBeHidden();
  await page.evaluate(() => TOOLS.list.find(t => t.id === 'yk').open());
  await expect(page.locator('#ykFrame')).toBeVisible();
  expect(await page.evaluate(() => S.tabs.filter(t => t.params && t.params.yk).length)).toBe(1);
  await expect(fr.locator('#text h2.perek')).toHaveCount(2);
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/yk-reading.png' });
  // closing its tab removes the frame
  await page.evaluate(() => { const i = S.tabs.findIndex(t => t.params && t.params.yk); document.querySelector(`#tabs [data-close="${i}"]`).click(); });
  await expect(page.locator('#ykFrame')).toHaveCount(0);
  await cleanUp(page);
});

test('the search is the engine\'s, the measures tool opens over the page; a setting changed in the settings reaches the open tool', async ({ page }) => {
  await openWithBavli(page);
  await page.evaluate(() => { S.yk = { openMode: 'home' }; save(); TOOLS.list.find(t => t.id === 'yk').open(); });
  const fr = page.frameLocator('#ykFrame');
  await fr.locator('#home .mcard[data-id="36"]').click();
  await expect(fr.locator('#text h2.perek')).toHaveCount(2);
  const F = ykFrame(page);
  // search without niqqud and punctuation
  await F.evaluate(() => openSearch());
  await fr.locator('#searchInput').fill('מנא הני, מילי');
  await fr.locator('#searchGo').click();
  await expect(fr.locator('#searchResults li')).toHaveCount(1);
  await expect(fr.locator('#searchResults li .ref')).toHaveText('תמיד כו.');
  await expect(fr.locator('#searchResults li mark')).toHaveText('מנא הני מילי');
  await fr.locator('#searchResults li').click();
  await expect(fr.locator('#searchOv')).not.toHaveClass(/show/);
  // the measures are a part of the tool חשבון ושיעורים (a tab of its own), opened from the lesson tool's bar:
  // between Chazal's units one answer, to today's units an answer for each opinion left on in its settings
  await F.evaluate(() => document.getElementById('convertBtn').click());
  const mw = page.locator('.measbox');
  await expect(mw.locator('.mop')).toHaveCount(6);
  await expect(mw.locator('.mop').nth(1)).toContainText('8');
  await page.evaluate(() => { S.measOff = { 'אורך': ['רמב"ם', 'חתם סופר'] }; save(); measDraw(); });
  await expect(mw.locator('.mop')).toHaveCount(4);
  await mw.locator('.mto [data-to="אמות"]').click();
  await expect(mw.locator('.mbig')).toContainText('0.1667');
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/measures.png' });
  await page.evaluate(() => { S.measOff = {}; save(); });
  expect(await page.evaluate(() => !!TOOLS.list.find(t => t.id === 'calc').settings)).toBe(true);
  // back to the lesson's tab
  await page.evaluate(() => TOOLS.list.find(t => t.id === 'yk').open());
  // the settings of the tool are a page of the program's settings
  await F.evaluate(() => document.getElementById('settingsBtn').click());
  await expect(page.locator('body')).toHaveClass(/set-open/);
  expect(await page.evaluate(() => SETW.cur + '/' + SETW.path.join('/'))).toBe('tools/tool-yk');
  await page.locator('.setrow', { hasText: 'הסתרת הניקוד' }).locator('.setsw').click();
  await expect.poll(() => F.evaluate(() => document.querySelector('#text p').textContent)).not.toMatch(/[ְ-ּ]/);
  // רִבִּי: the engine gives the text again with the other niqqud
  await page.locator('.setrow', { hasText: 'הסתרת הניקוד' }).locator('.setsw').click();
  await page.locator('.setrow', { hasText: 'רִבִּי במקום' }).locator('.setsw').click();
  await expect.poll(() => F.evaluate(() => document.querySelector('#text').textContent.includes('רִבִּי'))).toBe(true);
  if (process.env.OK_SHOTS) await page.screenshot({ path: process.env.OK_SHOTS + '/yk-settings.png' });
  // the width is the bar's alone, the model's button is a switch, the headings and labels have a font of their own
  expect(await page.locator('.setrow', { hasText: 'רוחב השורה' }).count()).toBe(0);
  await expect(page.locator('.setrow', { hasText: 'כתב התוויות' })).toHaveCount(1);
  await expect(page.locator('.setrow', { hasText: 'צבעי ערכת הצבעים של התוכנה' })).toHaveCount(1);
  await page.locator('.setrow', { hasText: 'כפתור המודל בסרגל' }).locator('.setsw').click();
  expect(await page.evaluate(() => S.yk.modelBtn)).toBe(false);
  await page.keyboard.press('Escape');
  // as in the old tool: the chapter names and the opening words in the text's own font (bold), the labels in theirs,
  // and the tool's own colours (the old brown headings), not the program theme's
  expect(await F.evaluate(() => getComputedStyle(document.querySelector('#text h2.perek')).fontFamily)).toMatch(/^"?Frank Ruehl/);
  expect(await F.evaluate(() => getComputedStyle(document.querySelector('#text .open')).fontFamily)).toMatch(/^"?Frank Ruehl/);
  expect(await F.evaluate(() => { const l = document.querySelector('#text .lbl'); return !l || /Noto Sans Hebrew/.test(getComputedStyle(l).fontFamily); })).toBe(true);
  expect(await F.evaluate(() => document.body.classList.contains('dark') || getComputedStyle(document.querySelector('#text h2.perek')).color === 'rgb(122, 46, 18)')).toBe(true);
  // the opening words keep the old tool's own colour (not the labels' blue-green); a label's box hugs its letters on the text's line
  expect(await F.evaluate(() => document.body.classList.contains('dark') || getComputedStyle(document.querySelector('#text .open')).color === 'rgb(122, 46, 18)')).toBe(true);
  expect(await F.evaluate(() => { const l = document.querySelector('#text .lbl'); return !l || getComputedStyle(l).textBoxTrim === 'trim-both'; })).toBe(true);
  expect(await F.evaluate(() => getComputedStyle(document.querySelector('#text p')).fontFamily)).toMatch(/Frank Ruehl/);
  // a width wider than the window shows: one press of "narrower" narrows at once, and "wider" stops at what fits
  const w = await F.evaluate(() => {
    const t = document.getElementById('text'), out = {};
    settings.width = 4000; applyLook(false);
    const full = t.getBoundingClientRect().width;
    document.getElementById('narrow').click();
    out.narrowed = full - t.getBoundingClientRect().width;
    for (let i = 0; i < 40; i++) document.getElementById('wide').click();
    out.wideOff = document.getElementById('wide').disabled;
    out.fits = settings.width <= widthMax();
    return out;
  });
  expect(w).toEqual({ narrowed: 150, wideOff: true, fits: true });
  await cleanUp(page);
});

test('an explanation is kept by the engine; a copy of the tool\'s files is loaded from a folder', async ({ page }) => {
  await openWithBavli(page);
  await page.evaluate(() => { S.yk = { openMode: 'home' }; save(); TOOLS.list.find(t => t.id === 'yk').open(); });
  const fr = page.frameLocator('#ykFrame');
  await fr.locator('#home .mcard[data-id="36"]').click();
  await expect(fr.locator('#text h2.perek')).toHaveCount(2);
  const F = ykFrame(page);
  // edit mode: a word becomes an explanation, and leaving edit mode saves the text and the notes
  await F.evaluate(() => document.getElementById('editBtn').click());
  await F.evaluate(() => {
    const p = [...document.querySelectorAll('#text > p')].find(x => x.textContent.includes('מְקוֹמוֹת'));
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const i = n.data.indexOf('מְקוֹמוֹת'); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 'מְקוֹמוֹת'.length); getSelection().removeAllRanges(); getSelection().addRange(r); break; } }
    document.dispatchEvent(new Event('selectionchange'));
  });
  await fr.locator('#addNoteBtn').click();
  // the explained word at the panel's head is shown without niqqud
  await expect(fr.locator('#notesWord')).toHaveText('מקומות');
  await fr.locator('#noteText').fill('ביאור לבדיקה');
  // leaving edit mode, an explanation with no words hides its empty line (the picture comes right under the head)
  expect(await F.evaluate(() => { const t = document.getElementById('noteText'), h = t.innerHTML; t.innerHTML = ''; document.body.classList.remove('editing'); const d = getComputedStyle(t).display; document.body.classList.add('editing'); t.innerHTML = h; return d; })).toBe('none');
  await F.evaluate(() => document.getElementById('editBtn').click());
  await expect.poll(async () => await page.evaluate(() => DESK.call('yk_read', { rel: 'user/notes/36.json' }))).toContain('ביאור לבדיקה');
  expect(await page.evaluate(() => DESK.call('yk_read', { rel: 'user/text/36.html' }))).toContain('class="note"');
  expect((await page.evaluate(() => DESK.call('yk_index', {}))).edited).toEqual(['36']);
  // loading a folder of the tool's files (a copy made by "העתקת כל הנתונים לתיקייה"), from the tool's settings page:
  // after the user agrees, its files replace those here; nothing else of the settings changes
  await page.evaluate(() => openSettings(['tools', 'tool-yk']));
  await expect(page.locator('.setrow', { hasText: 'ייבוא חד־פעמי' })).toHaveCount(0);
  const answers = [lib.ykOld];
  page.removeAllListeners('dialog');
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift() ?? '') : d.accept());
  await page.locator('.setrow', { hasText: 'טעינת נתונים מתיקייה' }).locator('.setbtn').click();
  await page.locator('.okdlg-ok').click();
  await expect.poll(() => page.evaluate(() => DESK.call('yk_read', { rel: 'user/notes/36.json' })), { timeout: 20000 }).toContain('ביאור שיובא');
  expect(await page.evaluate(() => !!S.yk.ribi)).toBe(false);
  // an old copy of a model brought with the files is not kept: the models are only those of the tool מודל בית המקדש
  await expect.poll(async () => (await page.evaluate(() => DESK.call('yk_index', {}))).models).toEqual([]);
  expect(await page.evaluate(() => DESK.call('yk_list', { rel: 'user/media' }))).toEqual(['pic.png']);
  // the model's button appears in the open tool, and the picture is served from the tool's folder
  await page.keyboard.press('Escape');
  await expect.poll(() => F.evaluate(() => document.body.classList.contains('no-model'))).toBe(false);
  const url = await F.evaluate(() => Host.url('user/media/pic.png'));
  expect((await page.request.get(url)).status()).toBe(200);
  // with no model installed there, the button opens the settings where that tool is turned on
  await page.evaluate(() => { YKHOST.mikdash = async () => []; });
  await F.evaluate(() => document.getElementById('modelBtn').click());
  await expect(page.locator('body.set-open')).toHaveCount(1);
  await page.keyboard.press('Escape');
  // with the tool מודל בית המקדש installed, the model button shows ITS model (the newest version), not the old copy
  await page.evaluate(() => { YKHOST.mikdash = async () => [{ id: 'eshkolot', name: 'מודל בית המקדש חלקי', url: '/mk-test.html' }]; });
  await F.evaluate(() => document.getElementById('modelBtn').click());
  await expect.poll(() => F.evaluate(() => document.getElementById('modelFrame').getAttribute('src'))).toBe('/mk-test.html');
  expect(await F.evaluate(() => document.getElementById('modelTitle').textContent)).toBe('מודל בית המקדש חלקי');
  await F.evaluate(() => document.getElementById('modelClose').click());
  await cleanUp(page);
});

test('the program\'s backup holds the tool\'s files and puts them back', async ({ page }) => {
  await page.goto('/search.html');
  await page.goto(READER);
  await page.waitForFunction(() => typeof DESK !== 'undefined' && typeof bkKeep === 'function' && BK_EXTRA.length > 0);
  const r = await page.evaluate(async () => {
    const rel = 'user/notes/36.json';
    await DESK.call('yk_write', { rel, text: '{"w1":{"html":"first"}}' });
    const kept = await bkKeep('בדיקה', false);
    const o = bkCheck(JSON.parse((await DESK.call('settings_backup_read', { name: kept.name })).text));
    await DESK.call('yk_write', { rel, text: '{"w1":{"html":"later"}}' });
    await DESK.call('yk_write', { rel: 'user/trans/36.json', text: '{}' });
    const has = bkHas(o).map(h => [h.part.id, h.n]).filter(h => h[0] === 'yk');
    await BK_EXTRA.find(x => x.id === 'yk').apply(o.extra.yk);
    const back = await DESK.call('yk_read', { rel }), trans = await DESK.call('yk_read', { rel: 'user/trans/36.json' });
    // a file the user saves holds the text itself
    const file = await bkMakeAll(new Set(['yk']), false);
    await DESK.call('settings_backup_remove', { name: kept.name });
    await DESK.call('yk_remove', { rel });
    return { keys: Object.keys(o.extra.yk.files), has, back, trans, inline: file.extra.yk.inline, reader: Object.keys(file.reader).length };
  });
  expect(r.keys).toEqual(['user/notes/36.json']);
  expect(r.has).toEqual([['yk', 1]]);
  expect(r.back).toBe('{"w1":{"html":"first"}}');
  expect(r.trans).toBeNull();
  expect(r.inline).toEqual({ 'user/notes/36.json': '{"w1":{"html":"first"}}' });
  expect(r.reader).toBe(0);
  await page.evaluate(() => localStorage.clear());
});
