// The type check of the screen's code (the languages plan, stages 0 and 3).
// A file that is TypeScript (`.ts`) is read by the strictest rules and has NO error: any error in it fails the build.
// A file that is still plain JS is read as it is (`checkJs`, lenient settings) and held to a list of the errors that
// were there when the check was added, scripts/types-baseline.json: the rule there is "no new error".
//
//   cd ui && npm run types            check
//   cd ui && npm run types -- --update   write the list anew (after errors were fixed; not to let a new one in)
//
// New code of the screen is TypeScript (the plan's stage 5): the plain JS files of the reader, of the files search and
// of the browser tests are the ones named in scripts/js-files.json, and a JS file there that the list does not name
// fails the check. The list only gets shorter (`--update` takes out a file that was converted or removed); it is
// changed by hand only when a listed file is renamed, in the same change.
//
// The projects (ui/types/*.json): `reader` (reader/src, joined into one script: its files share one scope, and
// TypeScript reads them so), `reader-ts` (the same script once more, by the strict rules, for its parts that are
// TypeScript: there the plain JS parts only give their names and types), `yk` (the lesson tool's page), `app` (the files search: TypeScript modules), `node` (the
// build scripts), `tests` (the browser tests and the guide's scripts, which run code inside the page: read
// together with the reader's sources so that the names used there are known; only their own errors count),
// `tests-ts` (the browser tests that are TypeScript).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ui = join(root, 'ui');
const listFile = join(root, 'scripts', 'types-baseline.json');
// project → the files whose errors count (a path from the repository's root must begin so, or be of that form)
const projects = { reader: [/^reader\/src\/.*\.js$/], 'reader-ts': [/^reader\/src\/.*\.ts$/], yk: ['ui/public/yk/'], app: ['ui/src/'], node: ['scripts/', 'reader/build.mjs', 'ui/playwright.config.mjs', 'ui/vite.config.js'], tests: ['ui/e2e/', 'scripts/guide-'], 'tests-ts': [/^ui\/e2e\/.*\.ts$/] };

/** a file written in TypeScript: nothing in it is let by, and the list never holds it */
const TS = /\.ts$/;

// Not held yet: what TypeScript says about plain JS that is right as JS. Each group comes into the check when its
// cause is gone (the plan's stage that removes it is named), so nobody is stopped today by a rule the code
// cannot follow yet.
const DOM = /on type '(EventTarget|Element|Node|ChildNode|ParentNode|Document|DocumentFragment|Event|Window|Window & typeof globalThis|typeof globalThis|(HTML|SVG)\w*Element( \| (HTML|SVG)\w*Element)*|\(.*)'/;
// …except where the engine's contract is the type at hand (ui/types/engine.d.ts, made from the Rust types): a
// command that does not exist, an argument left out or of another type, a field the answer does not have are
// always errors: an error that names one of the contract's types, or whose expected type was declared there.
const contractFile = join(ui, 'types', 'engine.d.ts');
const contractNames = existsSync(contractFile) ? [...readFileSync(contractFile, 'utf8').matchAll(/^\s*(?:type|interface) (\w+)/gm)].map(m => m[1]) : [];
// …and where one of the reader's shared things is (ui/types/reader.d.ts: the settings, a tab, a book …): a setting
// or a field that does not exist, a settings row that names no setting, a thing made without a field it must have.
const readerFile = join(ui, 'types', 'reader.d.ts');
const readerNames = existsSync(readerFile) ? [...readFileSync(readerFile, 'utf8').matchAll(/^\s*(?:type|interface) (\w+)/gm)].map(m => m[1]).filter(n => n !== 'Window') : [];
const CONTRACT = new RegExp(`\\b(${contractNames.concat(readerNames).join('|') || '-'})\\b`);
// one fixed name given where another is expected (a command's name among the commands)
const NAME = /^TS2345: Argument of type '"[^"]*"' is not assignable to parameter of type '("[^"]*"( \| )?)+'/;
const quiet = key => !CONTRACT.test(key.replace(/^TS\d+: /, '')) && !NAME.test(key) && quiet0(key);
// (Held since the plan's stage 2, when every function got one body: a function assigned by another file, TS2630, and a
// call with arguments the function does not take, or whose answer it does not give, TS2554 / TS2555 / TS2339 on void.)
const quiet0 = key =>
  // a property of a page element known only as its general kind (`ev.target.closest`, `$(…).value`), of the
  // window, or of a function (`toast._t`): until the file is TypeScript (stage 3)
  (/^TS(2339|2551):/.test(key) && DOM.test(key)) ||
  // a value of one type where another was first seen (a number as an attribute's text, another kind of
  // element in the same variable, an object with more fields): until the file is TypeScript (stage 3)
  /^TS(2322|2345|2353|2488|2739|2740|2741|2769):/.test(key);

/** the errors of one project: [{file, line, col, key}] — key = "TS1234: the message's first line" */
function run(name) {
  let out = '';
  try {
    // the long form: only there does TypeScript also say where the expected type was declared
    out = execFileSync(process.execPath, [join(ui, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', join(ui, 'types', name + '.json'), '--pretty', 'true'], { cwd: ui, encoding: 'utf8', maxBuffer: 1 << 28 });
  } catch (e) {
    // tsc ends with 1 or 2 when it found errors; anything else it wrote is not a list of errors
    out = String(e.stdout || '');
    if (!out.trim()) throw new Error(`tsc did not run for "${name}": ${e.stderr || e.message}`);
  }
  const errs = [];
  let last = null; // the error whose own lines are being read
  for (const l of out.replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/)) {
    const m = /^(\S.*?):(\d+):(\d+) - error (TS\d+): (.*)$/.exec(l);
    if (!m) {
      // "the expected type comes from …, declared here": when that place is the contract, the error is about it
      const r = /^ {2}(\S.*?):\d+:\d+ - /.exec(l);
      if (r && last && resolve(ui, r[1]) === contractFile) last.contract = true;
      continue;
    }
    last = null;
    const file = relative(root, resolve(ui, m[1])).split('\\').join('/');
    if (!projects[name].some(p => typeof p === 'string' ? file.startsWith(p) : p.test(file))) continue;
    errs.push((last = { file, line: +m[2], col: +m[3], key: `${m[4]}: ${m[5].slice(0, 200)}`, contract: false }));
  }
  return errs.filter(e => e.contract || TS.test(e.file) || !quiet(e.key) || !++quieted);
}

// ---- new code of the screen is TypeScript: no plain JS file beyond the list ----
const jsListFile = join(root, 'scripts', 'js-files.json');
/** where the screen's code and its tests live, and what a plain JS file there is called */
const SCREEN = { 'reader/src': /\.js$/, 'ui/src': /\.(js|mjs|jsx)$/, 'ui/e2e': /\.(js|mjs)$/ };
const jsNow = Object.entries(SCREEN).flatMap(([dir, re]) => readdirSync(join(root, dir)).filter(n => re.test(n)).map(n => `${dir}/${n}`)).sort();
const jsListed = JSON.parse(readFileSync(jsListFile, 'utf8'));
const jsNew = jsNow.filter(f => !jsListed.includes(f));
if (jsNew.length) {
  console.error(`types: new code of the screen is written in TypeScript, and ${jsNew.length === 1 ? 'this file is' : 'these files are'} new and plain JS:\n\n  ${jsNew.join('\n  ')}\n\n` +
    'Write it as TypeScript: a part of the reader is reader/src/NN-name.ts, a file of the files search ui/src/name.ts, a browser test ui/e2e/name.spec.ts ' +
    '(CLAUDE.md, "New code of the screen is TypeScript"). If a listed file was only renamed, change its name in scripts/js-files.json in the same change.');
  process.exit(1);
}

const found = {}; // file → key → [places]
let total = 0, quieted = 0;
for (const name of Object.keys(projects)) {
  for (const e of run(name)) {
    ((found[e.file] ??= {})[e.key] ??= []).push(`${e.line}:${e.col}`);
    total++;
  }
}

if (process.argv.includes('--update')) {
  const inTs = Object.keys(found).filter(f => TS.test(f));
  if (inTs.length) {
    console.error(`types: the list is for plain JS only; fix the errors in ${inTs.join(', ')} ("npm run types" shows them)`);
    process.exit(1);
  }
  const list = {};
  for (const f of Object.keys(found).sort()) {
    list[f] = {};
    for (const k of Object.keys(found[f]).sort()) list[f][k] = found[f][k].length;
  }
  writeFileSync(listFile, JSON.stringify(list, null, 1) + '\n');
  // the plain JS files: only those still there stay in their list
  const jsLeft = jsListed.filter(f => jsNow.includes(f));
  if (jsLeft.length < jsListed.length) writeFileSync(jsListFile, JSON.stringify(jsLeft, null, 1) + '\n');
  console.log(`types: the list now holds ${total} errors in ${Object.keys(list).length} files; ${jsLeft.length} files of the screen are still plain JS`);
  process.exit(0);
}

const list = existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : {};
let listed = 0;
for (const f in list) for (const k in list[f]) listed += list[f][k];
const fresh = [];
for (const f of Object.keys(found).sort()) {
  for (const k of Object.keys(found[f]).sort()) {
    const was = TS.test(f) ? 0 : list[f]?.[k] || 0;
    if (found[f][k].length > was) fresh.push({ f, k, places: found[f][k], more: found[f][k].length - was, was });
  }
}
if (fresh.length) {
  console.error(`types: ${fresh.reduce((n, x) => n + x.more, 0)} new error(s). Each is listed with every place it is found at now` + ' (those that were there before too, as the list keeps only how many):\n');
  for (const x of fresh) console.error(`  ${x.f}  (${x.was} before, ${x.places.length} now)  at ${x.places.join(', ')}\n    ${x.k}\n`);
  console.error('Fix the code. Where TypeScript cannot know a type, say it: in a .ts file as a type, in plain JS in a JSDoc comment (/** @type {…} */).');
  process.exit(1);
}
console.log(`types: no new error (${total} now, ${listed} in the list${total < listed ? `; ${listed - total} were fixed: "npm run types -- --update" shortens the list` : ''}; ${quieted} of kinds not held yet); no new plain JS file (${jsNow.length} are left)`);
