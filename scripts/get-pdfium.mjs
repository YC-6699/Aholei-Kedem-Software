// Brings PDFium, the PDF library the program draws PDF pages with (crates/okcore/src/pdfview.rs), into
// src-tauri/pdfium/: the library itself (pdfium.dll on Windows) and its licenses. Run before building the
// program or running its tests:  node scripts/get-pdfium.mjs
//
// PDFium is Chrome's PDF library (BSD-3-Clause / Apache-2.0). The ready builds are those of the project
// pdfium-binaries, taken here from the pypdfium2 package on PyPI (the same files, one fixed version, each checked
// by its sha256 before anything is used). To move to a newer PDFium: change VERSION and the sha256 of each file
// (https://pypi.org/pypi/pypdfium2/<version>/json), and run the tests.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const VERSION = '5.14.0'; // pypdfium2 5.14.0 = PDFium 156.0.8076.0
const BASE = 'https://files.pythonhosted.org/packages/';
const FILES = {
  'win32-x64': { url: '00/dc/ca7874924c9cfd701ad53f89529968523790e70473e0b71e834668316148/pypdfium2-5.14.0-py3-none-win_amd64.whl', sha256: '149fd5c6397b8df8bf7911a93506eff0be874f877afe7ac936cf5d37d21a6a06', lib: 'pdfium.dll' },
  'win32-arm64': { url: '46/ab/35f2276deeeebb781925e2647dd88a39f8ea1a910104a0dbb28218473502/pypdfium2-5.14.0-py3-none-win_arm64.whl', sha256: 'eb8aeca157808f323e39ea298cc6d6c8e080c192ea2efb1ca81daa0f0ff4d095', lib: 'pdfium.dll' },
  'win32-ia32': { url: '7f/0c/6c21f68a57d0c4c506b9e5f72506ba91d8dde47eef699f3fd9561f7bff0e/pypdfium2-5.14.0-py3-none-win32.whl', sha256: '9fd5cc94a389d50298e4d8cb79af6b9b8e0d785606e2a937725dc6e271c9c6e6', lib: 'pdfium.dll' },
  'linux-x64': { url: '4f/a3/c9cc797fc8bdfb8f37b9b0f8b9d02a5fc196b2015f408d53624cab5b0519/pypdfium2-5.14.0-py3-none-manylinux_2_17_x86_64.manylinux2014_x86_64.whl', sha256: '11f281613fa22313d9c7ab89947665e84eccf8ebe40e1198a84a88352305648d', lib: 'libpdfium.so' },
  'linux-arm64': { url: '92/b4/0c31aa51887cd6cd032191dfe010a6d01ed43cf03204cfbd2184ebe4b715/pypdfium2-5.14.0-py3-none-manylinux_2_17_aarch64.manylinux2014_aarch64.whl', sha256: 'f1b696e6901e16f114a2ec6332e5e3f8f5033a901614ead28499ab18ca6024f5', lib: 'libpdfium.so' },
  'darwin-arm64': { url: 'd1/ea/14673bc9d8b7beeaa1eb46e9951b22543edaf2a4676c586e3b1e032ff6ee/pypdfium2-5.14.0-py3-none-macosx_13_0_arm64.whl', sha256: '2de384df66ba55fcaab0775f30f28ec1090af3dfa60276a07821efc96d993118', lib: 'libpdfium.dylib' },
  'darwin-x64': { url: 'a6/11/b720097b01fa0874854f2f6669cbea4e4ea4e075769687714fac64d68964/pypdfium2-5.14.0-py3-none-macosx_13_0_x86_64.whl', sha256: 'e4e203ea9710fd00e5448edb6f1615dc8587035357f75f40b432dde0c33e8da1', lib: 'libpdfium.dylib' },
};

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'src-tauri', 'pdfium');
const key = `${process.platform}-${process.arch}`;
const f = FILES[key];
if (!f) { console.error(`get-pdfium: no PDFium build is listed for ${key}`); process.exit(1); }
const sha = b => createHash('sha256').update(b).digest('hex');
const stamp = join(out, 'version.txt');
const want = `${VERSION} ${key} ${f.sha256}`;
if (existsSync(join(out, f.lib)) && existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === want) { console.log(`get-pdfium: ${f.lib} is already here (${VERSION})`); process.exit(0); }

async function download(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return Buffer.from(await r.arrayBuffer());
  } catch (e) {
    // (behind a proxy that Node does not use by itself)
    return execFileSync('curl', ['-fsSL', '--retry', '3', url], { maxBuffer: 64 * 1024 * 1024 });
  }
}

/** the files of a zip (a wheel is one): name → bytes */
function unzip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  const n = buf.readUInt16LE(e + 10); let at = buf.readUInt32LE(e + 16);
  const files = new Map();
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('a broken zip file');
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20);
    const nl = buf.readUInt16LE(at + 28), xl = buf.readUInt16LE(at + 30), cl = buf.readUInt16LE(at + 32), local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nl);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files.set(name, method === 0 ? data : inflateRawSync(data));
    at += 46 + nl + xl + cl;
  }
  return files;
}

const whl = await download(BASE + f.url);
if (sha(whl) !== f.sha256) { console.error(`get-pdfium: the downloaded file is not the expected one (sha256 ${sha(whl)})`); process.exit(1); }
const files = unzip(whl);
const lib = files.get('pypdfium2_raw/' + f.lib);
if (!lib) { console.error(`get-pdfium: ${f.lib} is not in the package`); process.exit(1); }
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, f.lib), lib);
// the licenses of PDFium and of what is built into it: one text file, shipped beside the library
let lic = `PDFium (https://pdfium.googlesource.com/pdfium), built by pdfium-binaries (https://github.com/bblanchon/pdfium-binaries).\nThe licenses of PDFium and of the libraries built into it follow.\n`;
for (const [name, data] of [...files].filter(([n]) => /\/BUILD_LICENSES\//.test(n)).sort()) lic += `\n\n==================== ${name.split('/').pop()} ====================\n\n${data.toString('utf8')}`;
writeFileSync(join(out, 'pdfium-licenses.txt'), lic);
writeFileSync(stamp, want + '\n');
console.log(`get-pdfium: ${f.lib} (${(lib.length / 1048576).toFixed(1)} MB) → src-tauri/pdfium`);
