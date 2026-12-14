// The program's icon (taskbar, Start menu, installer, window) is drawn from two SVG files in branding/:
//   app-icon.svg        – the full mark (dome, cluster, open book on the brand tile), for 32 px and up
//   app-icon-small.svg  – the same, simplified and heavier, for 16–24 px, where the full mark would blur
// This script renders them with the browser of the tests and writes src-tauri/icons/*.png and icon.ico
// (an .ico of PNG images). Run it after changing either SVG:   node scripts/make-icons.mjs
// (needs ui's node_modules: cd ui && npm ci)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(join(root, 'ui/node_modules/playwright/index.mjs'));
const big = readFileSync(join(root, 'branding/app-icon.svg'), 'utf8');
const small = readFileSync(join(root, 'branding/app-icon-small.svg'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
async function png(size){
  const svg = (size <= 24 ? small : big).replace('<svg ', `<svg width="${size}" height="${size}" `);
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
const icons = join(root, 'src-tauri/icons');
writeFileSync(join(icons, '32x32.png'), await png(32));
writeFileSync(join(icons, '128x128.png'), await png(128));
writeFileSync(join(icons, '128x128@2x.png'), await png(256));
writeFileSync(join(icons, 'icon.png'), await png(512));
// the .ico: a header, one directory entry per size, then the PNG images
const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
const imgs = []; for (const s of sizes) imgs.push(await png(s));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(s >= 256 ? 0 : s, e); head.writeUInt8(s >= 256 ? 0 : s, e + 1);
  head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
  off += imgs[i].length;
});
writeFileSync(join(icons, 'icon.ico'), Buffer.concat([head, ...imgs]));
await browser.close();
console.log('icons written:', sizes.join(', '));
