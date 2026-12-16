// The screenshots of the user guide (reader/guide/guide.html), taken from the program itself.
//
//   node scripts/guide-shots.mjs <work folder> <library file | --download> [<folder of the user's own files>] [--only name,name]
//
// Needs: `cd ui && npm run build` (ui/dist) and `cargo build --release -p devserver`.
// The work folder keeps the program's data and the browser's profile between runs, so the library is
// imported (a library file) or downloaded (--download: every open library of app.json → packsIndex, with their ready
// search indexes; ~3 GB) only the first time. The folder should hold a PDF (the PDF viewer's pictures).
// The tool הכי גרסינן downloads its data the first time it opens. The pictures go to ui/public/guide/*.webp.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(join(repo, 'ui', 'package.json'))('playwright');
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const only = (opt('--only') || '').split(',').filter(Boolean);
const dl = args.indexOf('--download'); if (dl >= 0) args.splice(dl, 1, '');
const [work, pack, folder] = args.map(a => a && resolve(a));
if (!work || (dl < 0 && !pack)) { console.error('usage: node scripts/guide-shots.mjs <work folder> <library file | --download> [<folder>] [--only a,b]'); process.exit(1); }
const out = join(repo, 'ui', 'public', 'guide');
mkdirSync(out, { recursive: true });
const PORT = 8791, BASE = `http://127.0.0.1:${PORT}`;
const W = 1280, H = 800, SCALE = 1.5;

/* ---------- the program: the development server over the work folder ---------- */
function server(data) {
  mkdirSync(data, { recursive: true });
  rmSync(join(data, 'running.marker'), { force: true }); // the last run's server was stopped, not closed: no notice about it
  const exe = join(repo, 'target', 'release', process.platform === 'win32' ? 'devserver.exe' : 'devserver');
  if (!existsSync(exe)) { console.error('build it first: cargo build --release -p devserver'); process.exit(1); }
  const p = spawn(exe, [data, join(repo, 'ui', 'dist'), String(PORT)], { stdio: 'ignore' });
  return p;
}
async function until(f, ms = 600000) { const t0 = Date.now(); for (;;) { try { if (await f()) return; } catch(e) {} if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise(r => setTimeout(r, 500)); } }

async function browser(profile) {
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: W, height: H }, deviceScaleFactor: SCALE, locale: 'he-IL' });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', e => console.log('page error:', e.message));
  return { ctx, page };
}
const ready = page => page.waitForFunction(() => typeof LIB !== 'undefined' && LIB.ready && LIB.files.length > 0, null, { timeout: 900000 });

/* ---------- a picture: the whole window or a part of it, as WebP ---------- */
let cdp = null;
async function snap(page, name, { clip, marks, wait = 700 } = {}) {
  if (only.length && !only.includes(name)) return;
  await page.waitForTimeout(wait);
  if (marks) await mark(page, marks);
  // Page.captureScreenshot directly: Playwright's own screenshot waits for fonts the page never uses
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', clip: clip ? { ...clip, scale: 1 } : undefined });
  if (marks) await page.evaluate(() => document.querySelectorAll('.gshot-mark').forEach(x => x.remove()));
  // to WebP, by the browser itself (no other tool needed)
  const webp = await page.evaluate(async png => {
    const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, r.data);
  writeFileSync(join(out, name + '.webp'), Buffer.from(webp, 'base64'));
  console.log('  ' + name);
}
// numbered marks beside parts of the window: [[selector, number, 'right'|'left'|'below'|'center']]
async function mark(page, marks) {
  await page.evaluate(marks => {
    for (const [sel, n, where] of marks) {
      const el = document.querySelector(sel); if (!el) { console.warn('no ' + sel); continue; }
      const b = el.getBoundingClientRect(), m = document.createElement('div');
      m.className = 'gshot-mark'; m.textContent = n;
      const x = where === 'left' ? b.left - 12 : where === 'right' ? b.right - 12 : b.left + b.width / 2 - 12;
      const y = where === 'below' ? b.bottom - 6 : where === 'center' ? b.top + b.height / 2 - 12 : b.top + b.height / 2 - 12;
      Object.assign(m.style, { position: 'fixed', left: Math.max(2, Math.min(innerWidth - 26, x)) + 'px', top: Math.max(2, Math.min(innerHeight - 26, y)) + 'px', width: '24px', height: '24px', borderRadius: '50%', background: '#c0392b', color: '#fff', font: 'bold 14px/24px "Noto Sans Hebrew",sans-serif', textAlign: 'center', zIndex: 99999, boxShadow: '0 0 0 2px #fff, 0 1px 4px rgba(0,0,0,.4)', pointerEvents: 'none' });
      document.body.appendChild(m);
    }
  }, marks);
}
const box = (page, sel, pad = 0) => page.evaluate(([sel, pad]) => { const b = document.querySelector(sel).getBoundingClientRect(); return { x: Math.max(0, b.left - pad), y: Math.max(0, b.top - pad), width: Math.min(innerWidth, b.width + 2 * pad), height: Math.min(innerHeight, b.height + 2 * pad) }; }, [sel, pad]);
const top = (b, h) => ({ ...b, height: Math.min(b.height, h) });
const union = (...bs) => { const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y)); return { x, y, width: Math.max(...bs.map(b => b.x + b.width)) - x, height: Math.max(...bs.map(b => b.y + b.height)) - y }; };

/* ---------- the welcome screen: a new data folder and profile, nothing added ---------- */
async function welcome() {
  if (only.length && !only.includes('welcome')) return;
  const tmp = join(work, 'welcome'); rmSync(tmp, { recursive: true, force: true });
  const srv = server(join(tmp, 'data'));
  try {
    await until(async () => (await fetch(BASE + '/index.html')).ok);
    const { ctx, page } = await browser(join(tmp, 'profile'));
    cdp = await ctx.newCDPSession(page);
    // the test server offers no libraries by itself: show the real list of open libraries (app.json → packsIndex)
    const app = JSON.parse(readFileSync(join(repo, 'app.json'), 'utf8'));
    if (app.packsIndex) await page.addInitScript(u => localStorage.setItem('ok-desk-packsIndex', JSON.stringify(u)), app.packsIndex);
    await page.goto(BASE + '/index.html?desk=1');
    await page.waitForSelector('#welcome h1');
    if (app.packsIndex) await page.waitForSelector('#pkOffer', { timeout: 20000 }).catch(() => console.log('no libraries offered'));
    await page.evaluate(() => { S.side = null; save(); frameApply(); });
    await page.waitForFunction(() => { const r = document.querySelector('#welcome').getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - innerWidth / 2) < 40; }, null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(800);
    await snap(page, 'welcome', { clip: await box(page, '#welcome', 24) });
    await ctx.close();
  } finally { srv.kill(); rmSync(tmp, { recursive: true, force: true }); }
}

/* ---------- everything else, over a library ---------- */
async function main() {
  await welcome();
  const data = join(work, 'data'), profile = join(work, 'profile');
  const fresh = !existsSync(join(data, 'packs'));
  const srv = server(data);
  try {
    await until(async () => (await fetch(BASE + '/index.html')).ok);
    const { ctx, page } = await browser(profile);
    cdp = await ctx.newCDPSession(page);
    page.on('dialog', d => d.accept());
    if (fresh) {
      // the file chooser is a prompt for a path in a browser
      const answers = [pack, folder].filter(Boolean);
      page.removeAllListeners('dialog'); page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers.shift() ?? '') : d.accept());
      const app = JSON.parse(readFileSync(join(repo, 'app.json'), 'utf8'));
      if (dl >= 0) await page.addInitScript(u => localStorage.setItem('ok-desk-packsIndex', JSON.stringify(u)), app.packsIndex);
      await page.goto(BASE + '/search.html');
      await page.evaluate(() => localStorage.setItem('ok-desk-places2', 'true'));
      await page.goto(BASE + '/index.html?desk=1');
      await page.waitForSelector('#welcome h1');
      let want = 1;
      if (dl >= 0) {
        // every library offered, one after the other (a notice card may ask to confirm)
        await page.waitForSelector('[data-pkget]', { timeout: 60000 });
        const ids = await page.evaluate(() => [...document.querySelectorAll('[data-pkget]')].map(b => b.dataset.pkget));
        for (const id of ids) {
          await page.locator(`[data-pkget="${id}"]`).click(); await page.waitForTimeout(1500);
          const ok = page.locator('.okdlg .okdlg-ok').first();
          if (await ok.count()) { await ok.click().catch(() => {}); await page.waitForTimeout(800); }
        }
        want = ids.length;
      } else await page.locator('#pkAddFile').click();
      await page.waitForFunction(n => document.querySelectorAll('#pkHave .lbitem').length >= n, want, { timeout: 7200000, polling: 5000 });
      if (folder) { await page.locator('#fxAdd').click(); await page.waitForTimeout(1000); }
      await page.locator('#fxGo').click();
      await ready(page);
      console.log('library in place; waiting for the search index');
      page.removeAllListeners('dialog'); page.on('dialog', d => d.accept());
    }
    await page.goto(BASE + '/index.html?desk=1');
    await ready(page);
    // a search index for the whole library takes a while the first time
    await until(() => page.evaluate(async () => { const st = await DESK.call('corpus_status', {}); return st && st.ready === true; }), 1800000).catch(() => console.log('index not finished; going on'));
    await shots(page);
    await ctx.close();
  } finally { srv.kill(); }
}

/* ---------- the pictures ---------- */
const BOOK = { gen: null, ber: null, bavli: null };
async function shots(page) {
  const $ = s => page.locator(s);
  const esc = () => page.keyboard.press('Escape');
  const away = () => page.mouse.click(5, 790);
  // a clean start: one desk, one tab, the clear theme, the panel pinned and open on the books, no tours
  await page.evaluate(() => {
    S.theme = 'clear'; S.sidePin = true; S.side = 'lib'; S.sideView = 'tree'; S.treeMode = 'cat';
    S.desks = [{ id: 'd1', name: 'שולחן א' }]; S.deskCur = 'd1'; S.tabs = [{ params: {}, title: 'דף הבית' }]; S.tabIdx = 0;
    S.history = []; S.favs = []; S.bookmarks = []; S.openDirs = [];
    S.tourSeen = { main: true, book: true, pdf: true };
    S.mode = {}; S.dbl = {}; S.oneHow = 'side'; S.tocSide = false;
    save(); applySettings();
  });
  await page.goto(BASE + '/index.html?desk=1#'); await ready(page);
  const path = (re, t) => page.evaluate(([re, t]) => { const f = LIB.files.find(f => f.supported && f.title === t && new RegExp(re).test(f.path)); return f && f.path; }, [re, t]);
  BOOK.gen = await path('תורה', 'בראשית');
  BOOK.ber = await path('משנה', 'משנה ברכות') || await path('משנה', 'ברכות');
  BOOK.bavli = await path('בבלי', 'ברכות');
  BOOK.rambam = await path('משנה תורה', 'הלכות קריאת שמע') || await path('', 'משנה תורה, הלכות קריאת שמע');
  console.log(BOOK);
  const goP = async (p, wait = 2500) => { await page.evaluate(p => go(typeof p === 'string' ? { p } : p), p); await page.waitForTimeout(wait); };

  // the home page, with a few books already read
  for (const p of [BOOK.bavli, BOOK.ber, BOOK.rambam]) if (p) await goP(p, 1500);
  await goP({}, 2500);
  await snap(page, 'home');

  // the window, with a book open and numbered parts
  await goP(BOOK.gen, 3500);
  await page.locator('#tree .tn.dir', { hasText: /תנ"ך|תנ״ך|מקרא/ }).first().click().catch(() => {}); await page.waitForTimeout(500);
  await snap(page, 'window', { marks: [['#tbLib', 1, 'below'], ['#tbSearch', 2, 'below'], ['#tbBase', 3, 'below'], ['#tbDesk', 4, 'below'], ['#tbFeed', 5, 'below'], ['#tbTools', 6, 'below'], ['#tbSet', 7, 'below'], ['#side', 8, 'center'], ['#tabs .tab.cur', 9, 'below'], ['#crumbs2 .crbook', 10, 'below'], ['#navrow .modes5.lab', 11, 'below'], ['#baseText', 12, 'right']] });
  await snap(page, 'book');

  // the path of the book, and its drop-down lists
  await $('#crumbs2 .crhere').first().click(); await page.waitForTimeout(600);
  await snap(page, 'crumbs', { clip: union(await box(page, '#navrow'), await box(page, '#crPop', 8).catch(() => box(page, '#navrow'))) });
  await esc(); await away();

  // the book's "more" menu, with its export arrow open (a book of Otzaria: the books of אשכולות are printed only)
  if (BOOK.ber) await goP(BOOK.ber, 2500);
  await $('#bMore5').click(); await page.waitForTimeout(500);
  await page.locator('#barMore .bmexp').first().hover().catch(() => {}); await page.waitForTimeout(1200);
  await snap(page, 'book-more', { clip: union(await box(page, '#bMore5', 6), await box(page, '#barMore', 8), await box(page, '#bmSub', 8).catch(() => box(page, '#barMore', 8))) });
  await esc(); await away();
  if (BOOK.ber) await goP(BOOK.gen, 2500);

  // the contents in the side panel
  await $('#tocBtn').click(); await page.waitForTimeout(1200);
  await snap(page, 'toc', { clip: union(await box(page, '#tocSide', 6), await box(page, '#tocBtn', 6)) });
  await $('#tocBtn').click(); await page.waitForTimeout(600);

  // the commentaries chooser
  await $('#mg2pick').click(); await page.waitForTimeout(1000);
  await snap(page, 'mg-pick', { clip: union(await box(page, '#mg2pick', 6), await box(page, '.mgp', 8)) });
  await esc(); await away();

  // one commentary, between the verses
  await page.locator('#navrow .modes5.lab button', { hasText: 'מפרש אחד' }).click(); await page.waitForTimeout(1500);
  await page.locator('#navrow .modes5.sub button', { hasText: 'בין' }).first().click().catch(() => {}); await page.waitForTimeout(1800);
  await snap(page, 'view-one');
  await page.locator('#navrow .modes5.lab button', { hasText: 'מפרשים' }).click(); await page.waitForTimeout(1800);

  // the selection menu: a few words selected, and the menu opened on them
  const r = await page.evaluate(() => {
    const v = document.querySelector('#baseText .v[data-k="1#2"]') || document.querySelectorAll('#baseText .v')[1];
    const w = document.createTreeWalker(v, NodeFilter.SHOW_TEXT); let t, best = null; while ((t = w.nextNode())) if (!best && t.nodeValue.trim().length > 25) best = t;
    const rg = document.createRange(); rg.setStart(best, 4); rg.setEnd(best, Math.min(best.nodeValue.length, 30));
    const s = getSelection(); s.removeAllRanges(); s.addRange(rg);
    const b = rg.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height };
  });
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2, { button: 'right' }); await page.waitForTimeout(800);
  await snap(page, 'select-menu', { clip: union(await box(page, '#ctx', 12), { x: r.x - 40, y: r.y - 16, width: r.width + 80, height: r.height + 32 }) });
  await esc(); await away();

  // the library panel: the filter and the pools
  await $('#libTop [data-sv=tree]').click().catch(() => {});
  await $('#libfilter').fill('קריאת שמע'); await page.waitForTimeout(1500);
  await snap(page, 'lib-filter', { clip: top(await box(page, '#side'), 520) });
  await $('#libfilter').fill(''); await page.waitForTimeout(500);
  await $('#libPools').click(); await page.waitForTimeout(600);
  await snap(page, 'lib-pools', { clip: union(await box(page, '#libPools', 6), await box(page, '#poolPop', 10)) });
  await esc(); await away();

  // the large library (a double click on ספרייה)
  await $('#tbLib').dblclick(); await page.waitForTimeout(2500);
  await snap(page, 'libx');
  await page.evaluate(() => { S.side = 'lib'; save(); frameApply(); });

  // ספרי יסוד
  await goP(BOOK.gen, 2000);
  await $('#tbBase').click(); await page.waitForTimeout(1200);
  await snap(page, 'base', { clip: await box(page, '#bsp', 10) });
  await page.locator('#bsp [data-corp=בבלי]').click(); await page.waitForTimeout(1000);
  await snap(page, 'base-bavli', { clip: await box(page, '#bsp', 10) });
  await esc();

  // the search: in the books
  await page.evaluate(() => { S.side = null; save(); frameApply(); });
  await $('#tbSearch').click(); await page.waitForTimeout(800);
  await $('[data-sm=books]').click(); await page.waitForTimeout(400);
  await page.locator('#srchPane .spmodes [data-smode=basic]').click();
  await page.locator('#srchPane input[type=text], #srchPane input:not([type])').first().fill('מאימתי קורין את שמע');
  await page.keyboard.press('Enter'); await page.waitForTimeout(8000);
  await snap(page, 'search-books', { marks: [['#srchPane [data-sm=books]', 1, 'left'], ['#srchPane .spmodes', 2, 'left'], ['#sCats', 3, 'left']] });
  await $('#sCats').click(); await page.waitForTimeout(1500);
  await page.locator('#pkTree .pktw').first().click().catch(() => {}); await page.waitForTimeout(500);
  await snap(page, 'search-pick', { clip: await box(page, '#panel', 10).catch(() => undefined) });
  await $('#pkCancel').click().catch(() => esc());
  // in the files
  await $('[data-sm=files]').click(); await page.waitForTimeout(3000);
  const fr = page.frameLocator('#spFiles iframe');
  await fr.locator('input').first().fill('ברכות'); await page.keyboard.press('Enter'); await page.waitForTimeout(4000);
  await snap(page, 'search-files');
  await $('[data-sm=books]').click();
  await page.evaluate(() => { S.side = 'lib'; save(); frameApply(); });

  // work desks
  await page.evaluate(() => { if (S.desks.length < 2) S.desks.push({ id: 'd2', name: 'שיעור בברכות' }); save(); });
  await page.goto(BASE + '/index.html?desk=1'); await ready(page);
  await $('#tbDesk').click(); await page.waitForTimeout(600);
  await snap(page, 'desks', { clip: union(await box(page, '#tbDesk', 6), await box(page, '#deskPop', 10)) });
  await esc(); await away();

  // tools: the menu, then each tool in its tab (the side panel closed, as most users keep it while using a tool)
  await $('#tbTools').click(); await page.waitForTimeout(500);
  await snap(page, 'tools', { clip: union(await box(page, '#tbTools', 6), await box(page, '#toolsPop', 10)) });
  await esc(); await away();
  await page.evaluate(() => { S.side = null; save(); frameApply(); });
  const tool = async (id, wait) => { await page.evaluate(id => TOOLS.list.find(t => t.id === id).open(), id); await page.waitForTimeout(wait); };
  await tool('cal', 3000); await snap(page, 'cal');
  await tool('calc', 2500); await snap(page, 'calc');
  await tool('garsinan', 6000);
  await page.waitForFunction(() => !!document.querySelector('#main .gr, #main [class^=gr]'), null, { timeout: 300000 }).catch(() => {});
  await page.waitForTimeout(2000); await snap(page, 'gars');
  await tool('yk', 5000);
  await page.frameLocator('#ykFrame').getByText('ברכות', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(4000);
  await snap(page, 'yk');
  await page.evaluate(() => { S.side = 'lib'; save(); frameApply(); });

  // write to us
  await $('#tbFeed').click(); await page.waitForTimeout(800);
  await snap(page, 'feedback', { clip: await box(page, '.fbwin', 10).catch(() => undefined) });
  await $('#fbCancel').click().catch(() => esc()); await page.waitForTimeout(400);

  // a PDF book (from the user's folder): two pages, the page pictures beside them; and its print window
  await page.evaluate(async () => { if (!LIB.files.some(f => /\.pdf$/i.test(f.path))) { CACHE.clear(); await scanLibrary(); afterScan(); } });
  const pdf = await page.evaluate(() => { const f = LIB.files.find(f => /\.pdf$/i.test(f.path)); return f && f.path; });
  if (pdf) {
    await page.evaluate(() => { S.side = null; S.pdfv = Object.assign(S.pdfv || {}, { side: 'thumbs', two: true, cover: true, rtl: true, gaps: true }); S.pdfZoom = 'fit'; S.pdfBar = 'bottom'; save(); frameApply(); });
    await goP(pdf, 5000);
    if (!(await page.evaluate(() => !!document.querySelector('.pdfside, #pdfSide')))) { await $('#pSide').click().catch(() => {}); await page.waitForTimeout(1200); }
    await page.locator('#pdfPg').fill('4'); await page.keyboard.press('Enter'); await page.waitForTimeout(3000);
    await snap(page, 'pdf');
    await page.evaluate(() => pdfPrint()); await page.waitForTimeout(4000);
    await snap(page, 'pdf-print', { clip: await box(page, '#panel', 10).catch(() => undefined) });
    await esc(); await page.waitForTimeout(500);
    await page.evaluate(() => { S.side = 'lib'; save(); frameApply(); });
  } else console.log('no PDF in the folder: no pdf pictures');

  // settings
  await $('#tbSet').click(); await page.waitForTimeout(1200);
  // the test build carries no version (it is set when a release is built): show the last release's, as the PDF does
  let ver = ''; try { ver = execFileSync('git', ['describe', '--tags', '--abbrev=0', '--match', 'v*'], { cwd: repo, encoding: 'utf8' }).trim().replace(/^v/, ''); } catch(e) {}
  if (!ver) try { ver = JSON.parse(execFileSync('gh', ['api', 'repos/YC-6699/Eshkolot/releases/latest'], { encoding: 'utf8' })).tag_name.replace(/^v/, ''); } catch(e) {}
  const fixVer = () => ver && page.evaluate(([from, to]) => { const w = document.createTreeWalker(document.querySelector('#okSet') || document.body, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) if (n.nodeValue.includes(from)) n.nodeValue = n.nodeValue.split(from).join(to); }, [JSON.parse(readFileSync(join(repo, 'src-tauri', 'tauri.conf.json'), 'utf8')).version, ver]);
  await fixVer();
  await snap(page, 'settings');
  for (const [s, n] of [['תצוגת הספרים', 'settings-text'], ['העתקה', 'settings-copy']]) {
    await page.locator('#okSet button', { hasText: s }).first().click(); await page.waitForTimeout(900);
    await snap(page, n);
  }
  await page.mouse.move(300, 780);
  await page.evaluate(() => openSettings(['lib', 'places'])); await page.waitForTimeout(2000);
  await snap(page, 'settings-library');
  await $('#tbSet').click(); await page.waitForTimeout(600);

  // the guided tour: the step of ספרי יסוד
  await goP({}, 1500);
  await page.evaluate(() => tourStart('main')); await page.waitForTimeout(600);
  for (let k = 0; k < 8 && (await page.locator('#tourCard h3').textContent()) !== 'ספרי יסוד'; k++) { await page.locator('#tourCard .tournext').click(); await page.waitForTimeout(700); }
  await snap(page, 'tour', { wait: 900 });
  await page.evaluate(() => tourEnd());

  // the dark theme
  await page.evaluate(() => { S.theme = 'dark'; save(); applySettings(); });
  await goP(BOOK.gen, 2500);
  await snap(page, 'theme-dark');
  await page.evaluate(() => { S.theme = 'clear'; save(); applySettings(); });
}

main().catch(e => { console.error(e); process.exit(1); });
