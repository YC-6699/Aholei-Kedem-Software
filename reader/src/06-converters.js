/* =====================================================================
   המרת פורמטים: Word ישן (doc), ODT, JSON של פרויקט פרידברג, טקסט רגיל
   ===================================================================== */
/* Word 97-2003 (.doc) text extraction: compound file + piece table */
function cfbRead(buf){
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0xE011CFD0) throw new Error('לא קובץ Word תקין');
  const ss = 1 << dv.getUint16(30, true), mss = 1 << dv.getUint16(32, true);
  const nFat = dv.getUint32(44, true), dirStart = dv.getUint32(48, true), miniCut = dv.getUint32(56, true);
  const miniFatStart = dv.getUint32(60, true), difatStart = dv.getUint32(68, true);
  const secOff = s => (s + 1) * ss;
  const difat = [];
  for (let i = 0; i < 109; i++) { const v = dv.getUint32(76 + i * 4, true); if (v < 0xFFFFFFFA) difat.push(v); }
  let d = difatStart, guard = 0;
  while (d < 0xFFFFFFFA && guard++ < 100000) { for (let i = 0; i < ss / 4 - 1; i++) { const v = dv.getUint32(secOff(d) + i * 4, true); if (v < 0xFFFFFFFA) difat.push(v); } d = dv.getUint32(secOff(d) + ss - 4, true); }
  const fat = new Uint32Array(difat.length * ss / 4);
  difat.forEach((s, i) => { for (let j = 0; j < ss / 4; j++) fat[i * ss / 4 + j] = dv.getUint32(secOff(s) + j * 4, true); });
  const chain = (start) => { const out = []; let s = start, g = 0; while (s < 0xFFFFFFFA && g++ < 1e7) { out.push(s); s = fat[s]; } return out; };
  const readChain = (start, size) => { const secs = chain(start); const out = new Uint8Array(secs.length * ss); secs.forEach((s, i) => out.set(new Uint8Array(buf, secOff(s), Math.min(ss, buf.byteLength - secOff(s))), i * ss)); return size != null ? out.subarray(0, size) : out; };
  const dirBytes = readChain(dirStart);
  const ddv = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  const entries = [];
  for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
    const nl = ddv.getUint16(o + 64, true); if (!nl) { entries.push(null); continue; }
    let name = ''; for (let i = 0; i < nl / 2 - 1; i++) name += String.fromCharCode(ddv.getUint16(o + i * 2, true));
    entries.push({ name, type: dirBytes[o + 66], start: ddv.getUint32(o + 116, true), size: ddv.getUint32(o + 120, true) });
  }
  const root = entries[0];
  let mini = null, miniFat = null;
  const get = (name) => {
    const e = entries.find(x => x && x.name === name && x.type === 2); if (!e) return null;
    if (e.size >= miniCut) return readChain(e.start, e.size);
    if (!mini) { mini = readChain(root.start, root.size); const mf = readChain(miniFatStart); const mdv = new DataView(mf.buffer, mf.byteOffset, mf.byteLength); miniFat = new Uint32Array(mf.length / 4); for (let i = 0; i < miniFat.length; i++) miniFat[i] = mdv.getUint32(i * 4, true); }
    const out = new Uint8Array(Math.ceil(e.size / mss) * mss); let s = e.start, i = 0;
    while (s < 0xFFFFFFFA && i * mss < out.length) { out.set(mini.subarray(s * mss, s * mss + mss), i * mss); s = miniFat[s]; i++; }
    return out.subarray(0, e.size);
  };
  return { get };
}
function docBinaryToText(buf){
  const cf = cfbRead(buf);
  const wd = cf.get('WordDocument'); if (!wd) throw new Error('חסר תוכן במסמך');
  const w = new DataView(wd.buffer, wd.byteOffset, wd.byteLength);
  const flags = w.getUint16(0x0A, true);
  if (flags & 0x0100) throw new Error('המסמך מוצפן');
  const tbl = cf.get((flags & 0x0200) ? '1Table' : '0Table'); if (!tbl) throw new Error('חסרה טבלת המסמך');
  const t = new DataView(tbl.buffer, tbl.byteOffset, tbl.byteLength);
  let p = 32; const csw = w.getUint16(p, true); p += 2 + csw * 2;
  const cslw = w.getUint16(p, true); const lw = p + 2; p += 2 + cslw * 4;
  const ccpText = w.getInt32(lw + 3 * 4, true);
  p += 2; // cbRgFcLcb
  const fcClx = w.getUint32(p + 33 * 8, true), lcbClx = w.getUint32(p + 33 * 8 + 4, true);
  let o = fcClx; const end = fcClx + lcbClx;
  while (o < end && tbl[o] === 0x01) { const cb = t.getUint16(o + 1, true); o += 3 + cb; }
  if (tbl[o] !== 0x02) throw new Error('מבנה Word לא מוכר');
  const lcb = t.getUint32(o + 1, true); const plc = o + 5; const n = (lcb - 4) / 12;
  const cps = []; for (let i = 0; i <= n; i++) cps.push(t.getUint32(plc + i * 4, true));
  const dec1252 = new TextDecoder('windows-1252'), dec16 = new TextDecoder('utf-16le');
  let out = '';
  for (let i = 0; i < n && cps[i] < ccpText; i++) {
    const pcd = plc + (n + 1) * 4 + i * 8;
    let fc = t.getUint32(pcd + 2, true);
    const len = Math.min(cps[i + 1], ccpText) - cps[i];
    if (fc & 0x40000000) { fc = (fc & 0x3FFFFFFF) / 2; out += dec1252.decode(wd.subarray(fc, fc + len)); }
    else out += dec16.decode(wd.subarray(fc, fc + len * 2));
  }
  // fields: drop the instruction part, keep the result
  out = out.replace(/\x13[^\x13\x14\x15]*\x14([^\x13\x15]*)\x15/g, '$1').replace(/\x13[^\x13\x15]*\x15/g, '');
  out = out.replace(/[\x01\x02\x05\x08\x13\x14\x15]/g, '').replace(/\x07/g, '\t').replace(/[\x0B\x0C]/g, '\r').replace(/ /g, ' ');
  return out.split('\r').map(s => s.replace(/\s+$/, '')).filter(s => s.trim());
}


async function odtToLines(buf){
  const xml = await unzipEntry(buf, 'content.xml'); if (!xml) throw new Error('לא נמצא תוכן בקובץ');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const out = [];
  const txt = (n) => { let s = ''; for (const c of n.childNodes) { if (c.nodeType === 3) s += c.nodeValue; else if (c.nodeType === 1) { const ln = c.localName; if (ln === 's') s += ' '.repeat(+(c.getAttribute('text:c') || 1)); else if (ln === 'tab' || ln === 'line-break') s += ' '; else if (ln === 'note') { const b = c.getElementsByTagNameNS('*', 'note-body')[0]; const cit = c.getElementsByTagNameNS('*', 'note-citation')[0]; if (b) s += '\u0001' + (cit ? cit.textContent : '*') + '\u0002' + txt(b).trim() + '\u0003'; } else s += txt(c); } } return s; };
  const fin = t => esc(t.replace(/\s+/g, ' ').trim()).replace(/\u0001([^\u0002]*)\u0002([^\u0003]*)\u0003/g, '<sup class="footnote-marker">$1</sup><i class="footnote">$2</i>');
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType !== 1) continue;
      if (c.localName === 'h') { const lvl = +(c.getAttribute('text:outline-level') || 1); const t = txt(c).replace(/[\u0001-\u0003][^\u0003]*\u0003?/g, '').replace(/\s+/g, ' ').trim(); if (t) out.push(`<h${Math.min(6, lvl + 1)}>${esc(t)}</h${Math.min(6, lvl + 1)}>`); }
      else if (c.localName === 'p') { const t = fin(txt(c)); if (t) out.push(t); }
      else walk(c);
    }
  };
  walk(doc.documentElement);
  return out;
}
const STRUCT_MARK = /^(?:\[?\s*(?:מסכת|מסכתא)\s|\[?\s*פרק\s|משנה\s+\[|\[[א-ת]{1,3}\]\s)/;
/* lines that were broken like a printed page are joined into paragraphs */
function joinPrinted(lines){
  const plain = lines.map(l => stripTags(l).trim());
  const lens = plain.filter(Boolean).map(l => l.length).sort((a, b) => a - b);
  if (lens.length < 40) return lines;
  const med = lens[lens.length >> 1];
  if (med > 75) return lines;
  const out = []; let cur = '';
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i], P = plain[i];
    if (!P) { if (cur) { out.push(cur); cur = ''; } continue; }
    if (/^<h\d/.test(L) || STRUCT_MARK.test(P) || /^<span class="pg">/.test(L) && !cur) { if (cur) out.push(cur); cur = ''; if (/^<h\d/.test(L)) { out.push(L); continue; } }
    cur = cur ? cur + ' ' + L : L;
    if (P.length < med * 0.6 && /[.:״"!?]$/.test(P)) { out.push(cur); cur = ''; }
  }
  if (cur) out.push(cur);
  return out;
}
/* find מסכת / פרק / משנה structure in plain lines and turn it into headings */
function structurize(lines, title){
  const out = [`<h1>${esc(title)}</h1>`];
  const plainOf = l => stripTags(l).trim();
  const perekLines = lines.filter(l => /^\[?\s*פרק\s+[^\[\]]{1,90}\]?\s*$/.test(plainOf(l))).length;
  const brLines = lines.filter(l => /^\[[א-ת]{1,3}\]\s+\S/.test(plainOf(l))).length;
  // bracketed letters count as mishna numbers only if each chapter starts again from [א]
  let starts = 0, startsA = 0, afterPerek = false;
  for (const l of lines) { const t = plainOf(l); if (/^\[?\s*פרק\s/.test(t)) { afterPerek = true; continue; } const bm = t.match(/^\[([א-ת]{1,3})\]\s/); if (bm && afterPerek) { starts++; if (bm[1] === 'א') startsA++; afterPerek = false; } }
  const mishnaBr = perekLines >= 1 && brLines >= 3 && starts > 0 && startsA >= 0.7 * starts;
  let pending = '';
  const push = (h) => { if (pending && !/^<h\d/.test(h)) { h = pending + ' ' + h; pending = ''; } out.push(h); };
  for (let L of lines) {
    if (/^<h\d/i.test(L)) { const ht = plainOf(L); if (!/^\[?\s*(פרק|מסכת|מסכתא)\s/.test(ht)) { out.push(L); continue; } L = esc(ht); }
    const t = plainOf(L); if (!t) continue;
    if (/^<span class="pg">[^<]*<\/span>$/.test(L.trim())) { pending += L.trim(); continue; }
    let m = t.match(/^(?:מסכת\s+(.+?)\s+(?=פרק\s|משנה\s))?(?:פרק\s+(.+?)\s+(?=משנה\s))?משנה\s+\[([א-ת]{1,3})\]\s*/);
    if (m) {
      if (m[1]) out.push(`<h2>מסכת ${esc(m[1])}</h2>`);
      if (m[2]) out.push(`<h3>פרק ${esc(m[2])}</h3>`);
      out.push(`<h4>משנה ${m[3]}</h4>`);
      const rest = L.replace(/^[\s\S]*?משנה\s+\[[א-ת]{1,3}\]\s*/, '');
      if (stripTags(rest).trim()) push(rest);
      continue;
    }
    if ((m = t.match(/^\[?\s*(?:מסכת|מסכתא)\s+([^\[\]]{1,30}?)\s*\]?$/))) { out.push(`<h2>מסכת ${esc(m[1])}</h2>`); continue; }
    if ((m = t.match(/^\[?\s*פרק\s+([^\[\]]{1,90}?)\s*\]?$/))) {
      const parts = m[1].split(/\s*[–—:-]\s*/); const num = parts[0].trim();
      if (parseHeading('פרק ' + num).kind === 'num') { out.push(`<h3>פרק ${esc(num)}</h3>`); if (parts.length > 1) push(`<span class="mtext">${esc(parts.slice(1).join(' – '))}</span>`); continue; }
    }
    if (mishnaBr && (m = t.match(/^\[([א-ת]{1,3})\]\s+/)) && gem(m[1]) > 0) { out.push(`<h4>משנה ${m[1]}</h4>`); push(`<span class="mtext">${L.replace(/^\s*\[[א-ת]{1,3}\]\s+/, '')}</span>`); continue; }
    push(L);
  }
  if (pending) out.push(pending);
  return out.join('\n');
}
const PG = (n) => `<span class="pg">[עמ׳ ${n}]</span>`;
function plainTxtToText(text, meta){
  let lines = text.replace(/^﻿/, '').split(/\r?\n/);
  let title = meta.name;
  // header of the Friedberg Judeo-Arabic corpus files
  const sep = lines.findIndex((l, i) => i < 15 && /^[─━—_=-]{10,}$/.test(l.trim()));
  if (sep > 0) { title = lines[0].trim() || title; const by = (lines[1] || '').trim(); if (by && by.length < 40) title = title + ' – ' + by; lines = lines.slice(sep + 1); }
  lines = lines.map(l => { const m = l.trim().match(/^\[עמ['׳]?\s*([^\]]{1,8})\]$/); return m ? PG(m[1]) : esc(l); });
  return structurize(joinPrinted(lines), title);
}
function friedbergJsonToText(obj, meta){
  try { if (meta && meta.path) { const g = k => obj[k] ? String(obj[k]).trim() : ''; const bm = { author: g('AuthorName') || g('FullName'), title: g('TitleName') || g('OriginalName'), edition: g('Editor') ? 'מהדורת ' + g('Editor') : g('Edition'), place: g('PublisherCity'), publisher: g('Publisher'), year: g('PublisherYear') }; for (const k in bm) if (!bm[k]) delete bm[k]; if (Object.keys(bm).length) BIBMETA[meta.path] = bm; } } catch(e) {}
  const title = (obj.TitleName || meta.name) + (obj.AuthorName ? ' – ' + obj.AuthorName : '');
  const lines = [];
  for (const pg of obj.Content || []) {
    lines.push(PG(heb(pg.PageNumber) || pg.PageNumber));
    for (const r of pg.rows || []) {
      let t = esc(String(r.Text || ''));
      t = t.replace(/\+([^~+]*)~/g, '$1').replace(/\{([^{}]*)\}/g, '<span class="hw">$1</span>');
      lines.push(t);
    }
  }
  return structurize(joinPrinted(lines), title);
}
async function anyToText(file, meta){
  const ext = meta.ext;
  if (ext === 'txt') {
    const t = await file.text();
    if (/<h[1-6][\s>]/i.test(t.slice(0, 20000))) return t;
    return plainTxtToText(t, meta);
  }
  if (ext === 'json') {
    const o = JSON.parse(await file.text());
    if (o && Array.isArray(o.Content)) return friedbergJsonToText(o, meta);
    if (o && (o.text || o.chapter)) return sefariaJsonToText(o, meta);
    throw new Error('מבנה JSON לא מוכר');
  }
  const buf = await file.arrayBuffer();
  if (ext === 'doc') return structurize(docBinaryToText(buf).map(esc), meta.name);
  if (ext === 'odt') return structurize(await odtToLines(buf), meta.name);
  if (ext === 'docx') { const t = await docxToText(file, meta); return /<h[2-6]>/.test(t) ? t : structurize(t.split('\n').slice(1), meta.name); }
  if (ext === 'pdf') return await pdfToText(file, meta);
  throw new Error('סוג קובץ לא נתמך');
}
function sefariaJsonToText(o, meta){
  const out = [`<h1>${esc(o.heTitle || o.title || meta.name)}</h1>`];
  const t = o.text || o.chapter;
  const walk = (x, path) => {
    if (typeof x === 'string') { if (x.trim()) out.push(x); return; }
    if (Array.isArray(x)) x.forEach((y, i) => { if (Array.isArray(y) && path.length < 4) out.push(`<h${Math.min(6, path.length + 2)}>${heb(i + 1)}</h${Math.min(6, path.length + 2)}>`); walk(y, path.concat(i)); });
    else if (x && typeof x === 'object') for (const k in x) { out.push(`<h2>${esc(k)}</h2>`); walk(x[k], path.concat(k)); }
  };
  if (Array.isArray(t) && t.length && Array.isArray(t[0])) t.forEach((ch, i) => { out.push(`<h2>${heb(i + 1)}</h2>`); walk(ch, [i]); });
  else walk(t, []);
  return out.join('\n');
}

