// Writes today's download counters of every release into <dir>:
//   downloads.csv – every file of every release, one row per day:
//                   date,tag,published,kind,file,count
//   daily.csv     – the day's totals by kind: date,installer,update_check,pack,pack_update,pack_index,other
// A day already recorded is replaced (a second run the same day only refreshes it).
// kind: installer (the program's setup .exe), update_check (latest.json, read by
// every installed copy when it checks for updates), pack / pack_update /
// pack_index (the library files), other.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || '.';
const repo = process.env.REPO;
const token = process.env.GH_TOKEN;
const today = new Date().toISOString().slice(0, 10);

async function page(n) {
  const r = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100&page=${n}`, {
    headers: { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${await r.text()}`);
  return r.json();
}

function kindOf(name) {
  if (/-setup\.exe$/i.test(name) || /\.msi$/i.test(name)) return 'installer';
  if (name === 'latest.json') return 'update_check';
  if (/\.okpack(\.part\d+)?$/i.test(name) || /\.okpack\.\d+$/i.test(name)) return 'pack';
  if (/\.okdelta/i.test(name)) return 'pack_update';
  if (/\.okindex/i.test(name)) return 'pack_index';
  return 'other';
}

const csv0 = (r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',');

if (process.argv.includes('--site')) {
  // the site's own counter (site/api/stats.js): every day it has, replacing the old rows
  const r = await fetch(`${process.env.SITE_URL.replace(/\/$/, '')}/api/stats?key=${encodeURIComponent(process.env.SITE_STATS_KEY || '')}`);
  if (!r.ok) throw new Error(`site ${r.status}: ${await r.text()}`);
  const { days } = await r.json();
  const fmt = (o) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' ');
  const lines = ['date,clicks,people,countries,hosts,sources,skipped', ...days.map((d) => csv0([d.date, d.hits, d.people, fmt(d.country), fmt(d.host), fmt(d.src), fmt(d.skipped)]))];
  fs.writeFileSync(path.join(dir, 'site.csv'), lines.join('\n') + '\n');
  console.log('site:', days.length, 'days');
  process.exit(0);
}

const rows = [];
for (let n = 1; ; n++) {
  const list = await page(n);
  for (const rel of list) {
    if (rel.draft) continue;
    for (const a of rel.assets || []) {
      rows.push([today, rel.tag_name, (rel.published_at || '').slice(0, 10), kindOf(a.name), a.name, a.download_count]);
    }
  }
  if (list.length < 100) break;
}

const csv = (r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',');

function rewrite(file, header, newRows) {
  const p = path.join(dir, file);
  let old = fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').filter(Boolean) : [];
  if (old[0] === header) old.shift();
  old = old.filter((l) => !l.startsWith(today + ','));
  fs.writeFileSync(p, [header, ...old, ...newRows.map(csv)].join('\n') + '\n');
}

rewrite('downloads.csv', 'date,tag,published,kind,file,count', rows);

const kinds = ['installer', 'update_check', 'pack', 'pack_update', 'pack_index', 'other'];
const tot = Object.fromEntries(kinds.map((k) => [k, 0]));
for (const r of rows) tot[r[3]] += r[5];
rewrite('daily.csv', 'date,' + kinds.join(','), [[today, ...kinds.map((k) => tot[k])]]);

const readme = path.join(dir, 'README.md');
{
  fs.writeFileSync(readme, `# מוני הורדות

נרשם אוטומטית כל לילה (\`.github/workflows/stats.yml\` בענף main).
GitHub שומר רק מספר מצטבר לכל קובץ, ולכן כאן נשמרת ההיסטוריה.

- \`daily.csv\` – סיכום יומי מצטבר לפי סוג: קובצי התקנה (installer; גם עדכון מתוך התוכנה מוריד אותו), בדיקות עדכון (update_check, latest.json, כל עותק מותקן קורא אותו כשהוא בודק עדכונים), מאגרים (pack), עדכוני מאגרים (pack_update), אינדקסים (pack_index).
- \`downloads.csv\` – כל קובץ של כל גרסה, שורה לכל יום.
- \`site.csv\` – קישור ההורדה של האתר (/download): לחיצות ואנשים שונים בכל יום, לפי מדינה, כתובת ומקור.

המספרים סופרים הורדות ולא אנשים, וכוללים גם הורדות של המפתח ובדיקות.
`);
}
console.log(today, JSON.stringify(tot), rows.length, 'files');
