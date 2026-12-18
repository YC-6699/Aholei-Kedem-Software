// Side-panel preview: PDF (pdf.js), Word .docx (docx-preview), and the extracted text of every other format.
// Each view marks the searched words and supports next / previous.

import { call, readBytes, readFile } from './api.js';

// PDF.js is ONE copy in the program, beside the pages (reader/build.mjs puts the npm package's files in `vendor/pdfjs`),
// loaded from there by the reader and by this page alike; only its viewer (the page view with find) is part of this page.
const PDFJS_AT = new URL('vendor/pdfjs/', document.baseURI).href;
/** what every document is opened with: `wasmUrl` = the decoders of scanned pages (JBIG2, JPEG 2000) */
const PDF_OPEN = { rangeChunkSize: 1 << 20, disableAutoFetch: true, disableStream: true, isEvalSupported: false, wasmUrl: PDFJS_AT + 'wasm/' };
/** @type {typeof import('pdfjs-dist')} */
let pdfMod = null;
let viewerMod = null;
async function pdfjs() {
  if (!pdfMod) {
    pdfMod = await import(/* @vite-ignore */ PDFJS_AT + 'pdf.min.mjs');
    pdfMod.GlobalWorkerOptions.workerSrc = PDFJS_AT + 'pdf.worker.min.mjs';
    globalThis.pdfjsLib = pdfMod;
    viewerMod = await import('pdfjs-dist/legacy/web/pdf_viewer.mjs');
    await import('pdfjs-dist/legacy/web/pdf_viewer.css');
  }
  return { pdfjsLib: pdfMod, V: viewerMod };
}

let current = null; // { destroy(), next(), prev(), info() }

export function clearPreview(body) {
  if (current) try { current.destroy(); } catch {}
  current = null;
  body.innerHTML = '';
}

/** what pdf.js needs to open a file: small files whole, big ones part by part – always read by the program itself */
async function pdfSource(pdfjsLib, path) {
  const st = await call('fs_stat', { path });
  if (!st.exists) throw new Error('הקובץ לא נמצא');
  if (st.size <= 48 * 1024 * 1024) return { data: new Uint8Array(await readBytes(path, 0, st.size)) };
  const first = new Uint8Array(await readBytes(path, 0, 1 << 20));
  const tr = new pdfjsLib.PDFDataRangeTransport(st.size, first);
  tr.requestDataRange = (b, e) => { readBytes(path, b, e).then((buf) => tr.onDataRange(b, new Uint8Array(buf))); };
  return { range: tr, length: st.size };
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** wraps the found words inside an element in <mark class="hit">; returns the marks. Which words, and where, the
    engine says (snippet.rs, mark_ranges: the same Hebrew rules as the index); the window only draws them */
async function markDom(root, search) {
  const hl = search.highlight || {};
  if (!(hl.words?.length || hl.wild?.length)) return [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement && /^(SCRIPT|STYLE|MARK)$/.test(n.parentElement.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
  if (!nodes.length) return [];
  const ranges = await call('mark_ranges', { texts: nodes.map((n) => n.nodeValue), highlight: { words: hl.words || [], wild: hl.wild || [] }, prefixes: search.prefixes !== false });
  const marks = [];
  nodes.forEach((n, k) => {
    const r = ranges[k];
    if (!r || !r.length) return;
    const text = n.nodeValue, frag = document.createDocumentFragment();
    let p = 0;
    for (let i = 0; i < r.length; i += 2) {
      if (r[i] > p) frag.appendChild(document.createTextNode(text.slice(p, r[i])));
      const m = document.createElement('mark');
      m.className = 'hit';
      m.textContent = text.slice(r[i], r[i + 1]);
      frag.appendChild(m);
      marks.push(m);
      p = r[i + 1];
    }
    if (p < text.length) frag.appendChild(document.createTextNode(text.slice(p)));
    n.parentNode.replaceChild(frag, n);
  });
  return marks;
}

/** a controller over a list of <mark> elements */
function markNav(marks, onChange) {
  let i = -1;
  const go = (k) => {
    if (!marks.length) return;
    if (i >= 0) marks[i].classList.remove('cur');
    i = (k + marks.length) % marks.length;
    marks[i].classList.add('cur');
    marks[i].scrollIntoView({ block: 'center', behavior: 'instant' });
    onChange(i + 1, marks.length);
  };
  return { next: () => go(i + 1), prev: () => go(i - 1), first: () => (marks.length ? go(0) : onChange(0, 0)), count: () => marks.length };
}

export async function showPreview(body, hit, search, onCount) {
  clearPreview(body);
  const token = {};
  current = { destroy() {}, next() {}, prev() {}, token };
  const ext = (hit.ext || '').toLowerCase();
  const stale = () => current?.token !== token;
  body.innerHTML = '<div class="pv-loading">טוען…</div>';
  try {
    if (ext === 'pdf') {
      await showPdf(body, hit, search, onCount, stale);
    } else if (ext === 'docx') {
      const buf = await readFile(hit.path);
      if (stale()) return;
      if (!buf) return showText(body, hit, search, onCount, stale, 'המסמך גדול מאוד – מוצג הטקסט שלו');
      const { renderAsync } = await import('docx-preview');
      body.innerHTML = '<div class="docx-host" dir="rtl"></div>';
      const host = body.firstChild;
      try {
        await renderAsync(buf, host, undefined, { inWrapper: true, ignoreLastRenderedPageBreak: true, breakPages: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, useBase64URL: true });
      } catch (err) {
        // a document the viewer cannot draw: show its text instead
        if (stale()) return;
        return showText(body, hit, search, onCount, stale, 'לא ניתן להציג את עיצוב המסמך – מוצג הטקסט שלו');
      }
      if (stale()) return;
      const marks = await markDom(host, search);
      if (stale()) return;
      const nav = markNav(marks, onCount);
      Object.assign(current, nav);
      nav.first();
    } else {
      await showText(body, hit, search, onCount, stale);
    }
  } catch (e) {
    if (!stale()) body.innerHTML = `<div class="pv-note err">לא ניתן להציג את הקובץ: ${esc(e.message || e)}</div>`;
  }
}

async function showText(body, hit, search, onCount, stale, note) {
  const text = await call('text', { path: hit.path });
  if (stale()) return;
  const shown = text.length > 3_000_000 ? text.slice(0, 3_000_000) : text;
  body.innerHTML = `<div class="textview" dir="auto"></div>${text.length > shown.length ? '<div class="pv-note">הקובץ ארוך – מוצגים 3 מיליון התווים הראשונים</div>' : ''}`;
  const host = body.firstChild;
  // paragraphs, with the page markers of extracted PDFs shown as small headers
  const frag = document.createDocumentFragment();
  for (const para of shown.split(/\n/)) {
    const m = para.match(/^\f\[(.*)\]$/);
    const el = document.createElement(m ? 'h4' : 'p');
    el.textContent = m ? m[1] : para;
    if (!para.trim() && !m) el.className = 'empty';
    frag.appendChild(el);
  }
  host.appendChild(frag);
  const marks = await markDom(host, search);
  if (stale()) return;
  const nav = markNav(marks, onCount);
  Object.assign(current, nav);
  nav.first();
  if (note) body.insertAdjacentHTML('afterbegin', `<div class="pv-note">${esc(note)}</div>`);
  if (!text.trim()) body.insertAdjacentHTML('afterbegin', `<div class="pv-note">${hit.status === 'scanned' ? 'קובץ סרוק – אין בו שכבת טקסט.' : 'לא נמצא טקסט בקובץ.'}</div>`);
}

async function showPdf(body, hit, search, onCount, stale) {
  const { pdfjsLib, V } = await pdfjs();
  const src = await pdfSource(pdfjsLib, hit.path);
  if (stale()) return;
  body.innerHTML = '<div class="pdf-outer"><div class="pdfViewer"></div></div>';
  const container = body.firstChild;
  const eventBus = new V.EventBus();
  const linkService = new V.PDFLinkService({ eventBus });
  const findController = new V.PDFFindController({ eventBus, linkService, updateMatchesCountOnProgress: true });
  const viewer = new V.PDFViewer({ container, eventBus, linkService, findController, removePageBorders: false, textLayerMode: 1 });
  linkService.setViewer(viewer);
  // big files are read in parts (range requests), never all at once
  const task = pdfjsLib.getDocument({ ...src, ...PDF_OPEN });
  const doc = await task.promise;
  if (stale()) { doc.loadingTask.destroy(); return; }
  viewer.setDocument(doc);
  linkService.setDocument(doc, null);
  eventBus.on('pagesinit', () => { viewer.currentScaleValue = 'page-width'; });
  const terms = search.highlight?.raw || [];   // the query's plain words, from the engine
  let total = 0;
  const base = { caseSensitive: false, entireWord: false, highlightAll: true, matchDiacritics: false, query: terms };
  eventBus.on('updatefindmatchescount', ({ matchesCount }) => { total = matchesCount.total; onCount(matchesCount.current, matchesCount.total); });
  eventBus.on('updatefindcontrolstate', ({ matchesCount }) => { if (matchesCount) onCount(matchesCount.current, matchesCount.total); });
  // the find controller gets the document only after the first page is drawn
  if (terms.length) {
    (async () => {
      for (let k = 0; k < 200 && findController._pdfDocument !== doc; k++) await new Promise((r) => setTimeout(r, 50));
      if (!stale()) eventBus.dispatch('find', { source: null, type: '', findPrevious: false, ...base });
    })();
  } else onCount(0, 0);
  const current0 = { destroy: () => { try { viewer.setDocument(null); } catch {} doc.loadingTask.destroy(); },
    next: () => eventBus.dispatch('find', { source: null, type: 'again', findPrevious: false, ...base }),
    prev: () => eventBus.dispatch('find', { source: null, type: 'again', findPrevious: true, ...base }) };
  Object.assign(current, current0);
  if (hit.status === 'scanned') body.insertAdjacentHTML('afterbegin', '<div class="pv-note">קובץ סרוק – אפשר לקרוא אותו כאן, אבל אין בו טקסט לחיפוש (אלא אם הופעל זיהוי טקסט – OCR).</div>');
}

export const previewNav = { next: () => current?.next?.(), prev: () => current?.prev?.() };

/** draw one PDF page to a PNG (for OCR) */
export async function renderPdfPages(path, onPage, stop) {
  const { pdfjsLib } = await pdfjs();
  const src = await pdfSource(pdfjsLib, path);
  const doc = await pdfjsLib.getDocument({ ...src, ...PDF_OPEN }).promise;
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      if (stop()) break;
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(vp.width, 4000);
      canvas.height = Math.min(vp.height, 5600);
      await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      await onPage(p, doc.numPages, canvas.toDataURL('image/png'));
      page.cleanup();
    }
  } finally {
    doc.loadingTask.destroy();
  }
}
