// A small library in a temporary folder, in the Otzaria text format, for the tests.
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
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
  return { base, lib, second, data };
}
