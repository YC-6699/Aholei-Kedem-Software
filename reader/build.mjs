// Builds the reader page (ui/public/index.html) from reader/shell.html and reader/src/*.js, and puts PDF.js (the npm package) beside it.
// Runs before every UI build (`npm run build` in ui/). Usage: node reader/build.mjs [--check]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { fillName } from '../scripts/apply-name.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(here, p), 'utf8').replace(/\r\n/g, '\n');

// the parts of the program, in the order of their numbers
const parts = readdirSync(join(here, 'src')).filter(f => f.endsWith('.js')).sort();
const app = parts.map(f => read(join('src', f))).join('');
try { new vm.Script(app, { filename: 'reader/src (joined)' }); }
catch (e) { console.error('The reader does not compile:\n' + (e.stack || e)); process.exit(1); }
// The parts are one script, so a function written twice under one name is legal and the later one silently wins,
// everywhere: a function has one body, in one file (a top-level function begins its line).
{
  const at = new Map(), twice = [];
  for (const f of parts) for (const m of read(join('src', f)).matchAll(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/gm)) {
    if (at.has(m[1])) twice.push(`  ${m[1]}: ${at.get(m[1])} and ${f}`); else at.set(m[1], f);
  }
  if (twice.length) { console.error('The reader has a function written twice (the later one would replace the first everywhere):\n' + twice.join('\n')); process.exit(1); }
}

const fill = {
  APP: app,
  DESIGN_CSS: read('design.css'),
  FRAME_CSS: read('frame.css'),
};
let html = read('shell.html');
for (const [k, v] of Object.entries(fill)) {
  if (/<\/script/i.test(v)) { console.error(k + ' contains a closing script tag'); process.exit(1); }
  const mark = `/*@@${k}@@*/`;
  if (html.split(mark).length !== 2) { console.error('shell.html must contain ' + mark + ' exactly once'); process.exit(1); }
  html = html.split(mark).join(v);
}
// the user guide: its text (reader/guide/guide.html) as a string in 17-guide.js, and its style
const guideHtml = read('guide/guide.html').replace(/<!--[\s\S]*?-->/g, '').trim();
const guideMark = '"@@GUIDE_HTML@@"';
if (html.split(guideMark).length !== 2) { console.error('the reader must contain ' + guideMark + ' exactly once'); process.exit(1); }
html = html.split(guideMark).join(JSON.stringify(guideHtml).replace(/<\//g, '<\\/'));
html = html.split('/*@@GUIDE_CSS@@*/').join(read('guide/guide.css'));
html = fillName(html); // the program's name comes from app.json
// the program's version (set by scripts/set-version.mjs before a release build)
const version = JSON.parse(read('../src-tauri/tauri.conf.json')).version;
html = html.split('@@APP_VERSION@@').join(version);
// where the list of the book packs that can be downloaded is published (app.json → packsIndex; empty = none yet)
html = html.split('@@APP_PACKS_INDEX@@').join(JSON.parse(read('../app.json')).packsIndex || '');
// the extension of the library files the user sees (app.json → packExt; a whole library and an update alike)
html = html.split('@@PACK_EXT@@').join(JSON.parse(read('../app.json')).packExt || 'eshkolot');
if (!process.argv.includes('--check')) {
  writeFileSync(join(here, '..', 'ui', 'public', 'index.html'), html);
  // PDF.js is not part of the page: it is loaded only when a PDF is shown (ensurePdfJs in 05-word-pdf.js). There is ONE
  // PDF.js in the program, the npm package at the version ui/package-lock.json locks, for the reader and the files search
  // alike (ui/src/preview.js loads this very copy): its `legacy` build, which brings along what an older WebView2 lacks,
  // and `wasm`, its decoders of scanned pages (JBIG2, JPEG 2000) and of colour profiles, without which such pages stay empty.
  const pkg = join(here, '..', 'ui', 'node_modules', 'pdfjs-dist');
  if (!existsSync(join(pkg, 'legacy', 'build', 'pdf.min.mjs'))) { console.error('PDF.js is not installed: run `npm ci` in ui/ first'); process.exit(1); }
  const vend = join(here, '..', 'ui', 'public', 'vendor');
  rmSync(vend, { recursive: true, force: true }); // only what this build puts there (an older build left pdf.js of 2023)
  mkdirSync(join(vend, 'pdfjs', 'wasm'), { recursive: true });
  for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) copyFileSync(join(pkg, 'legacy', 'build', f), join(vend, 'pdfjs', f));
  copyFileSync(join(pkg, 'LICENSE'), join(vend, 'pdfjs', 'LICENSE'));
  for (const f of readdirSync(join(pkg, 'wasm'))) if (!/quickjs/i.test(f)) copyFileSync(join(pkg, 'wasm', f), join(vend, 'pdfjs', 'wasm', f)); // (QuickJS runs a form's scripts: never used here)
}
console.log(`reader: ${parts.length} parts, ${(html.length / 1048576).toFixed(1)} MB` + (process.argv.includes('--check') ? ' (checked only)' : ' -> ui/public/index.html'));
