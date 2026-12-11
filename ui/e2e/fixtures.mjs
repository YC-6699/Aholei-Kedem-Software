// A small library in a temporary folder, in the Otzaria text format, for the tests.
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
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
  return { openPack, privatePack };
}
