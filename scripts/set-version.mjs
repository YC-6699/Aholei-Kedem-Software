// Writes one version number into the three files that carry it.  Usage: node scripts/set-version.mjs 2.1.0
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const v = (process.argv[2] || '').replace(/^v/, '');
if (!/^\d+\.\d+\.\d+$/.test(v)) { console.error('A version looks like 2.1.0 (three numbers). Got: ' + JSON.stringify(process.argv[2])); process.exit(1); }
const edit = (file, re, to) => {
  const p = join(root, file), s = readFileSync(p, 'utf8');
  if (!re.test(s)) { console.error('No version found in ' + file); process.exit(1); }
  writeFileSync(p, s.replace(re, to));
};
edit('src-tauri/tauri.conf.json', /("version":\s*")[^"]+(")/, `$1${v}$2`);
edit('src-tauri/Cargo.toml', /(\[package\][^[]*?\nversion\s*=\s*")[^"]+(")/, `$1${v}$2`);
edit('ui/package.json', /("version":\s*")[^"]+(")/, `$1${v}$2`);
console.log('version ' + v);
