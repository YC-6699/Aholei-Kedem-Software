// A small library in a temporary folder, in the Otzaria text format, for the tests.
import { mkdirSync, writeFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function makeLibrary() {
  const base = mkdtempSync(join(tmpdir(), 'ok-e2e-'));
  const lib = join(base, 'ספרייה לבדיקה');
  const second = join(base, 'תיקייה שנייה');
  const data = join(base, 'data');
  for (const d of [join(lib, 'תנך'), join(lib, 'חיבורים'), second, data]) mkdirSync(d, { recursive: true });
  writeFileSync(join(lib, 'תנך', 'בראשית.txt'),
    '<h1>בראשית</h1>\n<h2>פרק א</h2>\n(א) בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ\n(ב) וְהָאָרֶץ הָיְתָה תֹהוּ וָבֹהוּ וְחֹשֶׁךְ עַל פְּנֵי תְהוֹם\n<h2>פרק ב</h2>\n(א) וַיְכֻלּוּ הַשָּׁמַיִם וְהָאָרֶץ וְכָל צְבָאָם\n');
  writeFileSync(join(lib, 'חיבורים', 'קונטרס הבדיקה.txt'),
    '<h1>קונטרס הבדיקה</h1>\n<h2>שער ראשון</h2>\nדבר ראשון שנכתב כאן לצורך בדיקת התוכנה, ובו המילה אבטיחון.\n<h2>שער שני</h2>\nדבר שני, ובו ציטוט: בראשית ברא אלהים את השמים ואת הארץ.\n');
  writeFileSync(join(second, 'ספר נוסף.txt'), '<h1>ספר נוסף</h1>\n<h2>פתיחה</h2>\nטקסט בתיקייה השנייה, ובו המילה רימונית.\n');
  return { base, lib, second, data, ...makePacks(base) };
}

// two book packs built by the program's own pack tool: an open one, and a private one with a more exact text of one of its books
function makePacks(base) {
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  const src = (name, books, meta) => {
    const dir = join(base, 'pack-src', name);
    for (const [rel, text] of Object.entries(books)) { const f = join(dir, 'books', rel); mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f, text); }
    writeFileSync(join(dir, 'metadata.json'), JSON.stringify(meta));
    return dir;
  };
  const build = (dir, out, args) => execFileSync('cargo', ['run', '--release', '-q', '-p', 'packtool', '--', 'build-otzaria', join(dir, 'books'), out, '--metadata', join(dir, 'metadata.json'), '--prefix', 'test', ...args], { cwd: repo, stdio: 'inherit' });
  const openPack = join(base, 'פתוחה.okpack'), privatePack = join(base, 'פרטית.okpack');
  build(src('open', {
    'תנך/תורה/בראשית.txt': '<h1>בראשית</h1>\n<h2>פרק א</h2>\nבראשית ברא, בנוסח של החבילה הפתוחה\n',
    'משנה/ברכות.txt': '<h1>ברכות</h1>\n<h2>פרק א</h2>\nמאימתי קורין את שמע, ובו המילה תפוזית\n',
  }, [{ title: 'תנך', order: 1 }, { title: 'משנה', order: 2 }]), openPack, ['--id', 'open', '--name', 'חבילה פתוחה', '--priority', '10']);
  build(src('private', {
    'תנך/תורה/בראשית.txt': '<h1>בראשית</h1>\n<h2>פרק א</h2>\nבראשית ברא, בנוסח המדויק של החבילה הפרטית\n',
  }, []), privatePack, ['--id', 'private', '--name', 'חבילה פרטית', '--priority', '50', '--kind', 'private']);
  // a pack in the library's own order (packtool order): a renamed category, a book before a folder, a bold folder
  const orderedPack = join(base, 'מסודרת.okpack');
  build(src('ordered', {
    'תנך/תורה/בראשית.txt': '<h1>בראשית</h1>\n<h2>פרק א</h2>\nבראשית ברא\n',
    'תנך/הקדמה למקרא.txt': '<h1>הקדמה למקרא</h1>\nהקדמה\n',
  }, []), orderedPack, ['--id', 'ordered', '--name', 'חבילה מסודרת', '--priority', '10']);
  const rules = join(base, 'order.json');
  writeFileSync(rules, JSON.stringify({ cats: [{ from: ['תנך'], to: ['מקרא'] }], books: [], order: [{ path: ['מקרא'], seq: ['w:test:תנך/הקדמה למקרא', 'c:תורה'] }], bold: [['מקרא', 'תורה']] }));
  execFileSync('cargo', ['run', '--release', '-q', '-p', 'packtool', '--', 'order', orderedPack, rules], { cwd: repo, stdio: 'inherit' });
  // a pack with categories inside categories, for the user's own order and the user's own מאגרים (settings.spec)
  const nestedPack = join(base, 'מקוננת.okpack');
  const bk = t => `<h1>${t}</h1>\n<h2>פרק א</h2>\nטקסט של ${t}\n`;
  build(src('nested', {
    'מקרא/תורה/בראשית.txt': bk('בראשית'), 'מקרא/תורה/שמות.txt': bk('שמות'), 'מקרא/נביאים/יהושע.txt': bk('יהושע'),
    'מקרא/כתובים/תהלים.txt': bk('תהלים'), 'משנה/זרעים/ברכות.txt': bk('ברכות'),
  }, [{ title: 'מקרא', order: 1 }, { title: 'משנה', order: 2 }]), nestedPack, ['--id', 'nested', '--name', 'חבילה מקוננת', '--priority', '10']);
  // a library offered for download, and a second version of it (an update), served by pack-setup.spec's own small web server
  // (not by the development server: it answers one request at a time, and the download is a request it makes itself)
  const served = f => `http://127.0.0.1:8792/file?path=${encodeURIComponent(f)}`;
  const manifest = join(base, 'manifest.json'), index = join(base, 'packs-index.json');
  const dl1 = join(base, 'dl-1.okpack'), dl2 = join(base, 'dl-2.okpack');
  const dlSrc = (extra) => src('dl' + (extra ? '2' : '1'), Object.assign({ 'משנה/פאה.txt': '<h1>פאה</h1>\n<h2>פרק א</h2>\nאלו דברים שאין להם שיעור, ובו המילה אגסית\n' }, extra || {}), []);
  const dlArgs = v => ['--id', 'dl', '--name', 'ספרייה להורדה', '--priority', '10', '--version', v, '--update-url', served(manifest)];
  build(dlSrc(null), dl1, dlArgs('1'));
  build(dlSrc({ 'משנה/דמאי.txt': '<h1>דמאי</h1>\n<h2>פרק א</h2>\nהקלין שבדמאי, ובו המילה שזיפית\n' }), dl2, dlArgs('2'));
  writeFileSync(index, JSON.stringify({ packs: [{ id: 'dl', name: 'ספרייה להורדה', kind: 'open', about: 'ספרייה לבדיקה', manifest: served(manifest) }] }));
  writeManifest(manifest, '1', dl1);
  // version 2 as the pack tool publishes it: the whole pack, and the changes from version 1 only
  const delta = join(base, 'dl-1-2.okdelta'), manifest2 = join(base, 'manifest-2.json');
  const tool = (...a) => execFileSync('cargo', ['run', '--release', '-q', '-p', 'packtool', '--', ...a], { cwd: repo, stdio: 'inherit' });
  tool('diff', dl1, dl2, delta);
  tool('manifest', dl2, 'http://127.0.0.1:8792', manifest2, '--delta', delta);
  // the ready search index of version 1, as the books repository publishes it beside the pack
  const okindex = join(base, 'dl-1.okindex');
  const ix = JSON.parse(execFileSync('cargo', ['run', '--release', '-q', '-p', 'packtool', '--', 'index', dl1, join(base, 'dl-1-index'), '--okindex', okindex], { cwd: repo }).toString().trim().split('\n').pop());
  const indexInfo = { name: 'dl.okindex', url: served(okindex), size: ix.okindex.size, sha256: ix.okindex.sha256, corpus_version: ix.corpus_version };
  return { openPack, privatePack, orderedPack, nestedPack, dl1, dl2, manifest, manifest2, index, indexUrl: served(index), okindex, indexInfo };
}

/** the update file of the library offered for download: its version, and the file of that version */
export function writeManifest(manifest, version, file) {
  const b = readFileSync(file);
  const url = `http://127.0.0.1:8792/file?path=${encodeURIComponent(file)}`;
  writeFileSync(manifest, JSON.stringify({ format: 1, id: 'dl', name: 'ספרייה להורדה', kind: 'open', version, file: { name: 'dl.okpack', url, size: b.length, sha256: createHash('sha256').update(b).digest('hex') }, deltas: [] }));
}
