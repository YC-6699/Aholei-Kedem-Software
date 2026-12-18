/* =====================================================================
   PDF: התצוגה של עמודי המקור (PDF.js), וקריאת הטקסט כשהמנוע לא הצליח
   ===================================================================== */
async function ensurePdfJs(){ // PDF.js is a module beside the page (the one copy the files search loads too), loaded the first time a PDF is shown
  if (PDFW.lib) return PDFW.lib;
  if (!PDFW.load) PDFW.load = import(PDFW.at + 'pdf.min.mjs').catch(() => { PDFW.load = null; throw new Error('רכיב ה־PDF לא נטען'); });
  const lib = await PDFW.load;
  if (!PDFW.lib) {
    try { // PDF work runs in a background worker
      const url = PDFW.at + 'pdf.worker.min.mjs';
      lib.GlobalWorkerOptions.workerSrc = url; lib.GlobalWorkerOptions.workerPort = new Worker(url, { type: 'module' });
      PDFW.url = url;
    } catch(e) {}
    PDFW.lib = lib;
  }
  return lib;
}
/** `at` = where PDF.js is (reader/build.mjs puts it there); `wasm` = its decoders of scanned pages, for `getDocument` */
/** @type {{url: string | null, load: Promise<typeof import('pdfjs-dist')> | null, lib: typeof import('pdfjs-dist') | null, at: string, wasm: string, view?: import('pdfjs-dist').PDFWorker, text?: import('pdfjs-dist').PDFWorker}} */
const PDFW = { url: null, load: null, lib: null, at: new URL('vendor/pdfjs/', location.href).href, wasm: new URL('vendor/pdfjs/wasm/', location.href).href };
function pdfWorker(kind){
  const lib = PDFW.lib; if (!lib || !PDFW.url) return undefined;
  if (!PDFW[kind] || PDFW[kind].destroyed) { try { PDFW[kind] = new lib.PDFWorker({ port: new Worker(PDFW.url, { type: 'module' }) }); } catch(e) { return undefined; } }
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
  /** @type {import('pdfjs-dist').PDFDocumentLoadingTask} */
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
    for (const it of tc.items) { if (!('str' in it) || !it.str.trim()) continue; const y = it.transform[5], x = it.transform[4]; let r = rows.find(r => Math.abs(r.y - y) < Math.max(2, (it.height || 10) * 0.4)); if (!r) { r = { y, items: [] }; rows.push(r); } r.items.push({ x, s: it.str, rtl: it.dir === 'rtl' || /[א-ת]/.test(it.str) }); }
    rows.sort((a, b) => b.y - a.y);
    out.push(`<h2>עמוד ${heb(pn)}</h2>`);
    for (const r of rows) { const rtl = r.items.filter(i => i.rtl).length >= r.items.length / 2; r.items.sort((a, b) => rtl ? b.x - a.x : a.x - b.x); const line = r.items.map(i => esc(i.s)).join(' ').replace(/\s+/g, ' ').trim(); if (line) { out.push(line); chars += line.length; } }
    page.cleanup();
  }
  pdf.loadingTask.destroy().catch(() => {});
  if (chars < 20) out.push('בקובץ ה־PDF הזה אין שכבת טקסט (כנראה סריקה של תמונות), ולכן אי אפשר להציג אותו כטקסט או לחפש בו. אפשר לפתוח את הקובץ המקורי במחשב.');
  return out.join('\n');
}

