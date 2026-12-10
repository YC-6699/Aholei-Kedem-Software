// The program's name lives in ONE place: app.json at the top of the repository.
// Everything else takes it from there:
//   - the reader and the search window: the text @@APP_NAME@@ / @@APP_SITE@@ in their sources is filled in when they are built
//   - the desktop program (src-tauri/build.rs) reads app.json when it is compiled
//   - this script writes the name into src-tauri/tauri.conf.json (installer name, window title, publisher)
// Run after changing app.json:   node scripts/apply-name.mjs      (the build workflows run it too)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function appInfo() {
  const a = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
  for (const k of ['name', 'nameEn', 'site']) if (!a[k] || typeof a[k] !== 'string') throw new Error(`app.json: "${k}" is missing`);
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(a.nameEn)) throw new Error('app.json: "nameEn" may hold only English letters, digits, spaces, dots and hyphens (Windows uses it for the installation folder)');
  // the name of the installer file: lower case, hyphens
  a.slug = a.nameEn.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return a;
}
/** fills the name into a text of the user interface */
export function fillName(text, a = appInfo()) {
  return text.split('@@APP_NAME_EN@@').join(a.nameEn).split('@@APP_NAME@@').join(a.name).split('@@APP_SITE_SHORT@@').join(a.site.replace(/^https?:\/\//, '').replace(/\/$/, '')).split('@@APP_SITE@@').join(a.site);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = appInfo();
  const p = join(root, 'src-tauri/tauri.conf.json');
  const c = JSON.parse(readFileSync(p, 'utf8'));
  c.productName = a.nameEn;
  c.app.windows[0].title = a.name;
  c.bundle.publisher = a.nameEn;
  c.bundle.copyright = a.nameEn;
  c.bundle.shortDescription = `${a.nameEn} - Torah library reader and Hebrew full-text search`;
  writeFileSync(p, JSON.stringify(c, null, 2) + '\n');
  console.log(`name: ${a.name} / ${a.nameEn} (installer file: ${a.slug}_<version>_x64-setup.exe)`);
}
