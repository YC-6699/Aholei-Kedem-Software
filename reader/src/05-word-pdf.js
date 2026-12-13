/* =====================================================================
   קובצי Word ו־PDF
   ===================================================================== */
const CONV = new Map();
const CONV_VER = 1; // raise when a converter changes, to refresh the stored texts
async function getBookText(meta){
  const file = await meta.getFile();
  let quick = null;
  if (meta.ext === 'txt') { quick = await file.text(); if (/<h[1-6][\s>]/i.test(quick.slice(0, 20000))) return quick; }
  const ck = meta.path + '|' + file.size + '|' + file.lastModified;
  if (CONV.has(ck)) return CONV.get(ck);
  // converted Word/PDF/ODT/JSON texts are kept on disk (IndexedDB), so each file is converted only once
  const pck = CONV_VER + '|' + file.size + '|' + file.lastModified;
  if (quick == null) { const rec = await IDB.getFrom('conv', meta.path); if (rec && rec.ck === pck && typeof rec.t === 'string') { CONV.set(ck, rec.t); if (CONV.size > 30) CONV.delete(CONV.keys().next().value); return rec.t; } }
  let t, ok = true;
  try { t = quick != null ? plainTxtToText(quick, meta) : await anyToText(file, meta); }
  catch(e) { ok = false; console.warn(e); t = `<h1>${esc(meta.name)}</h1>\nלא ניתן היה לקרוא את הקובץ: ${esc(e.message || e)}`; }
  CONV.set(ck, t); if (CONV.size > 30) CONV.delete(CONV.keys().next().value);
  if (ok && quick == null) IDB.put('conv', meta.path, { ck: pck, t });
  return t;
}
async function unzipEntry(buf, name){
  const dv = new DataView(buf); const dec = new TextDecoder();
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('קובץ Word פגום');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const fn = dec.decode(new Uint8Array(buf, p + 46, nl));
    if (fn === name) {
      const lnl = dv.getUint16(lho + 26, true), lel = dv.getUint16(lho + 28, true);
      const data = new Uint8Array(buf, lho + 30 + lnl + lel, csize);
      if (method === 0) return dec.decode(data);
      const out = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      return dec.decode(out);
    }
    p += 46 + nl + el + cl;
  }
  return null;
}
async function docxToText(file, meta){
  const buf = await file.arrayBuffer();
  const xml = await unzipEntry(buf, 'word/document.xml'); if (!xml) throw new Error('לא נמצא תוכן במסמך');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const styleName = new Map();
  try { const sx = await unzipEntry(buf, 'word/styles.xml'); if (sx) { const sd = new DOMParser().parseFromString(sx, 'application/xml'); for (const s of sd.getElementsByTagNameNS(W, 'style')) { const id = s.getAttributeNS(W, 'styleId') || s.getAttribute('w:styleId'); const nm = s.getElementsByTagNameNS(W, 'name')[0]; if (id && nm) styleName.set(id, (nm.getAttributeNS(W, 'val') || nm.getAttribute('w:val') || '').toLowerCase()); } } } catch(e) {}
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const at = (el, a) => el ? (el.getAttributeNS(W, a) || el.getAttribute('w:' + a)) : null;
  const out = [`<h1>${esc(meta.name)}</h1>`];
  for (const p of doc.getElementsByTagNameNS(W, 'p')) {
    const ps = p.getElementsByTagNameNS(W, 'pStyle')[0]; const sid = at(ps, 'val') || '';
    const sname = styleName.get(sid) || sid.toLowerCase();
    const ol = p.getElementsByTagNameNS(W, 'outlineLvl')[0];
    let lvl = null; const hm = sname.match(/heading\s*(\d)|כותרת\s*(\d)/); if (hm) lvl = +(hm[1] || hm[2]); else if (sname === 'title') lvl = 0; else if (ol) lvl = +at(ol, 'val') + 1;
    let html = '';
    for (const r of p.getElementsByTagNameNS(W, 'r')) {
      let t = '';
      for (const ch of r.childNodes) { if (ch.localName === 't') t += esc(ch.textContent); else if (ch.localName === 'tab') t += ' '; else if (ch.localName === 'br') t += '<br>'; }
      if (!t) continue;
      const rp = r.getElementsByTagNameNS(W, 'rPr')[0];
      const bold = rp && rp.getElementsByTagNameNS(W, 'b')[0] && at(rp.getElementsByTagNameNS(W, 'b')[0], 'val') !== '0';
      html += bold ? `<b>${t}</b>` : t;
    }
    if (!html.trim()) continue;
    if (lvl != null && lvl <= 5) out.push(`<h${Math.min(6, lvl + 2)}>${stripTags(html)}</h${Math.min(6, lvl + 2)}>`);
    else out.push(html);
  }
  return out.join('\n');
}
async function ensurePdfJs(){ // PDF.js is a file beside the page, loaded the first time a PDF is shown
  if (window.pdfjsLib) return window.pdfjsLib;
  if (!PDFW.load) PDFW.load = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'vendor/pdf.js';
    s.onload = res; s.onerror = () => { PDFW.load = null; rej(new Error('רכיב ה־PDF לא נטען')); };
    document.head.appendChild(s);
  });
  await PDFW.load;
  const lib = window.pdfjsLib;
  try { // PDF work runs in a background worker
    const url = new URL('vendor/pdf.worker.js', location.href).href;
    lib.GlobalWorkerOptions.workerSrc = url; lib.GlobalWorkerOptions.workerPort = new Worker(url);
    PDFW.url = url;
  } catch(e) {}
  return lib;
}
const PDFW = { url: null, load: null };
function pdfWorker(kind){
  const lib = window.pdfjsLib; if (!lib || !PDFW.url || !lib.PDFWorker) return undefined;
  if (!PDFW[kind] || PDFW[kind].destroyed) { try { PDFW[kind] = new lib.PDFWorker({ port: new Worker(PDFW.url) }); } catch(e) { return undefined; } }
  return PDFW[kind];
}
const PDF_GATE = { n: 0, q: [] }; // at most two PDFs are converted at a time
async function pdfToText(file, meta){
  if (PDF_GATE.n >= 2) await new Promise(r => PDF_GATE.q.push(r));
  PDF_GATE.n++;
  try { return await pdfToText0(file, meta); } finally { PDF_GATE.n--; const nx = PDF_GATE.q.shift(); if (nx) nx(); }
}
async function pdfToText0(file, meta){
  const lib = await ensurePdfJs(); if (!lib) throw new Error('רכיב ה־PDF לא נטען');
  const base = { isEvalSupported: false, disableFontFace: true, useSystemFonts: false };
  const pw = pdfWorker('text'); if (pw) base.worker = pw;
  let task;
  if (file.size > 48 * 1048576 && lib.PDFDataRangeTransport) { // big files: read only the parts that are needed, never the whole file at once
    const first = new Uint8Array(await file.slice(0, 1048576).arrayBuffer());
    const tr = new lib.PDFDataRangeTransport(file.size, first);
    tr.requestDataRange = (b, e) => { file.slice(b, e).arrayBuffer().then(buf => tr.onDataRange(b, new Uint8Array(buf))); };
    task = lib.getDocument(Object.assign({ range: tr, length: file.size, rangeChunkSize: 1048576, disableAutoFetch: true, disableStream: true }, base));
  } else task = lib.getDocument(Object.assign({ data: new Uint8Array(await file.arrayBuffer()) }, base));
  const pdf = await task.promise;
  const out = [`<h1>${esc(meta.name)}</h1>`]; let chars = 0;
  for (let pn = 1; pn <= pdf.numPages; pn++) {
    if (pn > 8 && chars < 20) { out.push(`<h2>עמוד ${heb(pn)}</h2>`); break; } // a scan of images: no text layer to read
    await maybeYield();
    const page = await pdf.getPage(pn); const tc = await page.getTextContent();
    const rows = [];
    for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const y = it.transform[5], x = it.transform[4]; let r = rows.find(r => Math.abs(r.y - y) < Math.max(2, (it.height || 10) * 0.4)); if (!r) { r = { y, items: [] }; rows.push(r); } r.items.push({ x, s: it.str, rtl: it.dir === 'rtl' || /[א-ת]/.test(it.str) }); }
    rows.sort((a, b) => b.y - a.y);
    out.push(`<h2>עמוד ${heb(pn)}</h2>`);
    for (const r of rows) { const rtl = r.items.filter(i => i.rtl).length >= r.items.length / 2; r.items.sort((a, b) => rtl ? b.x - a.x : a.x - b.x); const line = r.items.map(i => esc(i.s)).join(' ').replace(/\s+/g, ' ').trim(); if (line) { out.push(line); chars += line.length; } }
    page.cleanup();
  }
  try { pdf.destroy(); } catch(e) {}
  if (chars < 20) out.push('בקובץ ה־PDF הזה אין שכבת טקסט (כנראה סריקה של תמונות), ולכן אי אפשר להציג אותו כטקסט או לחפש בו. אפשר לפתוח את הקובץ המקורי במחשב.');
  return out.join('\n');
}

