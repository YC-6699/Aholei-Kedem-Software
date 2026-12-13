// The user guide as a PDF, from the same text and pictures as the guide inside the program.
//
//   node scripts/guide-pdf.mjs [<out.pdf>] [--version 4.1.0]      (default: ./guide.pdf; the version: the last release tag)
//
// Text: reader/guide/guide.html, style: reader/guide/guide.css, pictures: ui/public/guide/*.webp
// (scripts/guide-shots.mjs). Uses the Playwright of ui/ (cd ui && npm ci).
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fillName } from './apply-name.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(join(repo, 'ui', 'package.json'))('playwright');
const argv = process.argv.slice(2);
const vi = argv.indexOf('--version'); const vArg = vi >= 0 ? argv.splice(vi, 2)[1] : null;
const out = resolve(argv[0] || 'guide.pdf');
const read = p => readFileSync(join(repo, p), 'utf8').replace(/\r\n/g, '\n');
// the version the guide describes: given, or the last release (the version in tauri.conf.json is set only when a release is built)
let version = vArg;
if (!version) try { version = execFileSync('git', ['describe', '--tags', '--abbrev=0', '--match', 'v*'], { cwd: repo, encoding: 'utf8' }).trim().replace(/^v/, ''); } catch(e) {}
const pub = pathToFileURL(join(repo, 'ui', 'public') + '/').href;

let body = read('reader/guide/guide.html').replace(/<!--[\s\S]*?-->/g, '');
body = body.replace(/<figure([^>]*) data-shot="([^"]+)"([^>]*)>/g, (m, a, name, b) => {
  const f = join(repo, 'ui', 'public', 'guide', name + '.webp');
  if (!existsSync(f)) console.warn('no picture: ' + name);
  return `<figure${a}${b}><img src="${pub}guide/${name}.webp" alt="">`;
});
const toc = [...body.matchAll(/<section id="([^"]+)">\s*<h2>([^<]+)<\/h2>/g)].map(([, id, t], i) => `<li><span class="n">${i + 1}</span><a href="#${id}">${t}</a></li>`).join('');
// the fonts of the program (the menus' font)
const fonts = [400, 600, 700].map(w => ['hebrew', 'latin'].map(s => `@font-face{font-family:"Noto Sans Hebrew";font-weight:${w};src:url(${pub}fonts/noto-sans-hebrew-${s}-${w}-normal.woff2) format("woff2")}`).join('')).join('');
const logo = pathToFileURL(join(repo, 'ui', 'public', 'logo.png')).href;

const html = fillName(`<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>מדריך לתוכנת @@APP_NAME@@</title>
<style>${fonts}
:root{--bg:#fff;--paper:#fff;--box:#f6f7f9;--ink:#1d2025;--muted:#5f646d;--line:#dcdfe5;--accent:#7a2e1f;--accent2:#2f5d62;--ui:"Noto Sans Hebrew",Arial,sans-serif}
@page{size:A4;margin:16mm 15mm 18mm}
html,body{margin:0;background:#fff}
${read('reader/guide/guide.css')}
.guide{max-width:none;padding:0;font-size:11pt;line-height:1.7}
.guide section{border:0;border-radius:0;padding:0;margin:0 0 10mm}
.guide h2{font-size:19pt;border-bottom:2px solid var(--accent);padding-bottom:4px;margin:0 0 10px;break-after:avoid}
.guide h3{font-size:13pt;break-after:avoid}
.guide figure{break-inside:avoid}
.guide figure img{cursor:auto;box-shadow:none;max-height:150mm;width:auto}
.guide .grow2 figure img{max-height:110mm}
.guide figure.gsmall img{max-width:70mm}
.guide li,.guide dd{break-inside:avoid}
.cover{height:250mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10mm}
.cover img{width:42mm;height:42mm;border-radius:50%}
.cover h1{font-size:30pt;color:var(--accent);margin:0;font-weight:700}
.cover .sub{font-size:14pt;color:var(--muted)}
.ctoc{break-before:page}
.ctoc h2{font-size:19pt;color:var(--accent);border-bottom:2px solid var(--accent);padding-bottom:4px}
.ctoc ol{font-size:13pt;line-height:2.1;list-style:none;padding:0}
.ctoc .n{display:inline-block;width:10mm;color:var(--accent);font-weight:600}
.ctoc + section{break-before:page}
.ctoc a{color:var(--ink);text-decoration:none}
</style></head><body><div class="guide">
<div class="cover"><img src="${logo}" alt=""><h1>מדריך לתוכנת @@APP_NAME@@</h1>${version ? `<div class="sub">גרסה ${version}</div>` : ''}<div class="sub">@@APP_SITE_SHORT@@</div></div>
<div class="ctoc"><h2>תוכן העניינים</h2><ol>${toc}</ol></div>
${body}</div></body></html>`);

const tmp = mkdtempSync(join(tmpdir(), 'ok-guide-'));
const page0 = join(tmp, 'guide.html'); writeFileSync(page0, html);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(page0).href, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
  headerTemplate: '<span></span>',
  footerTemplate: '<div style="width:100%;font-size:8pt;color:#888;text-align:center;font-family:Arial"><span class="pageNumber"></span></div>' });
await browser.close();
rmSync(tmp, { recursive: true, force: true });
console.log('guide: ' + out);
