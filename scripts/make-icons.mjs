// The program's icon (taskbar, Start menu, installer, window): the logo itself, without the word,
// in white and gold on a blue-green tile, so it stands out in the taskbar as boldly as the icons beside it.
//   branding/logo-mark.png        – the logo without the word, in its own colours (made from
//                                   ui/public/brand/eshkolot.webp: the word removed, the frame shortened,
//                                   the book narrowed while the dome and the clusters keep their proportions)
//   branding/logo-mark-light.png  – the same with the blue-green parts in cream, for dark backgrounds (the tile)
// This script draws the tile with the browser of the tests and writes src-tauri/icons/*.png and icon.ico
// (an .ico of PNG images). Run it after changing either file:   node scripts/make-icons.mjs
// (needs ui's node_modules: cd ui && npm ci)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(join(root, 'ui/node_modules/playwright/index.mjs'));
const mark = 'data:image/png;base64,' + readFileSync(join(root, 'branding/logo-mark-light.png')).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');
await page.evaluate(async src => {
  const img = new Image(); img.src = src; await img.decode(); window.MARK = img;
}, mark);
async function png(size){
  const url = await page.evaluate(n => {
    // drawn at 4x, then halved twice: smooth edges at every size
    const S = n * 4, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, S); grad.addColorStop(0, '#00708f'); grad.addColorStop(1, '#004d64');
    g.fillStyle = grad; g.beginPath(); g.roundRect(0, 0, S, S, S * 0.22); g.fill();
    const m = window.MARK, k = S * 0.88 / Math.max(m.width, m.height);
    const w = m.width * k, h = m.height * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(m, (S - w) / 2, (S - h) / 2 + S * 0.01, w, h);
    let cur = c;
    for (let s = S / 2; s >= n; s /= 2) {
      const d = document.createElement('canvas'); d.width = d.height = s;
      const dg = d.getContext('2d'); dg.imageSmoothingQuality = 'high'; dg.drawImage(cur, 0, 0, s, s); cur = d;
    }
    return cur.toDataURL('image/png');
  }, size);
  return Buffer.from(url.split(',')[1], 'base64');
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
