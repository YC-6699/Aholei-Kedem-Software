// Side-panel preview: PDF (pdf.js), Word .docx (docx-preview), and the extracted text of every other format.
// Each view marks the searched words and supports next / previous.

import { call, readBytes, readFile, fileSize } from './api.ts';
import { $, esc, errText } from './util.ts';

/** a file to show: a result of the search, or a file known only by its path */
export type FileRef = Pick<Engine.Hit, 'path' | 'name' | 'root' | 'dir' | 'ext' | 'mtime' | 'size' | 'status'>;
/** which words to mark in the file: what the search answered (nothing, for a file opened with no search) */
export type Marks = { highlight: Partial<Engine.Highlight>; prefixes: boolean };
/** hears which of the found places is the current one, and how many there are */
type OnCount = (cur: number, tot: number) => void;
/** the file shown now, as the buttons of the page use it */
type Shown = { destroy(): void; next(): void; prev(): void };
/** one showing of a file: where, what, and whether another file was asked for meanwhile */
type View = { body: HTMLElement; hit: FileRef; search: Marks; onCount: OnCount; shown: Shown; stale: () => boolean };

type PdfLib = typeof import('pdfjs-dist');
type PdfViewerLib = typeof import('pdfjs-dist/legacy/web/pdf_viewer.mjs');

// PDF.js is ONE copy in the program, beside the pages (reader/build.mjs puts the npm package's files in `vendor/pdfjs`),
// loaded from there by the reader and by this page alike; only its viewer (the page view with find) is part of this page.
const PDFJS_AT = new URL('vendor/pdfjs/', document.baseURI).href;
/** what every document is opened with: `wasmUrl` = the decoders of scanned pages (JBIG2, JPEG 2000) */
const PDF_OPEN = { rangeChunkSize: 1 << 20, disableAutoFetch: true, disableStream: true, isEvalSupported: false, wasmUrl: PDFJS_AT + 'wasm/' };
/** loaded once, both parts together: whoever asks while they load waits for the same loading */
let pdfLoad: Promise<{ pdfjsLib: PdfLib; V: PdfViewerLib }> | null = null;
function pdfjs() {
  pdfLoad ??= (async () => {
    const pdfjsLib: PdfLib = await import(/* @vite-ignore */ PDFJS_AT + 'pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_AT + 'pdf.worker.min.mjs';
    globalThis.pdfjsLib = pdfjsLib; // the viewer looks for it there
    const V = await import('pdfjs-dist/legacy/web/pdf_viewer.mjs');
    await import('pdfjs-dist/legacy/web/pdf_viewer.css');
    return { pdfjsLib, V };
  })().catch((e) => { pdfLoad = null; throw e; });
  return pdfLoad;
}

let current: Shown | null = null;

function clearPreview(body: HTMLElement) {
  if (current) try { current.destroy(); } catch {}
  current = null;
  body.innerHTML = '';
}

/** what pdf.js needs to open a file: small files whole, big ones part by part – always read by the program itself */
async function pdfSource(pdfjsLib: PdfLib, path: string) {
  const size = await fileSize(path);
  if (size <= 48 * 1024 * 1024) return { data: new Uint8Array(await readBytes(path, 0, size)) };
  const first = new Uint8Array(await readBytes(path, 0, 1 << 20));
  const tr = new pdfjsLib.PDFDataRangeTransport(size, first);
  tr.requestDataRange = (b, e) => { readBytes(path, b, e).then((buf) => tr.onDataRange(b, new Uint8Array(buf))); };
  return { range: tr, length: size };
}

/** wraps the found words inside an element in <mark class="hit">; returns the marks. Which words, and where, the
    engine says (snippet.rs, mark_ranges: the same Hebrew rules as the index); the window only draws them */
async function markDom(root: Node, search: Marks): Promise<HTMLElement[]> {
  const hl = search.highlight;
  if (!(hl.words?.length || hl.wild?.length)) return [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement && /^(SCRIPT|STYLE|MARK)$/.test(n.parentElement.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n instanceof Text && n.data.trim()) nodes.push(n);
  if (!nodes.length) return [];
  const ranges = await call('mark_ranges', { texts: nodes.map((n) => n.data), highlight: { words: hl.words || [], wild: hl.wild || [] }, prefixes: search.prefixes !== false });
  const marks: HTMLElement[] = [];
  nodes.forEach((n, k) => {
    const r = ranges[k];
    if (!r || !r.length) return;
    const text = n.data, frag = document.createDocumentFragment();
    let p = 0;
    for (let i = 0; i < r.length; i += 2) {
      const from = r[i], to = r[i + 1];
      if (from === undefined || to === undefined) break;
      if (from > p) frag.appendChild(document.createTextNode(text.slice(p, from)));
      const m = document.createElement('mark');
      m.className = 'hit';
      m.textContent = text.slice(from, to);
      frag.appendChild(m);
      marks.push(m);
      p = to;
    }
    if (p < text.length) frag.appendChild(document.createTextNode(text.slice(p)));
    n.replaceWith(frag);
  });
  return marks;
}

/** a controller over a list of <mark> elements */
function markNav(marks: HTMLElement[], onChange: OnCount) {
  let i = -1;
  const go = (k: number) => {
    const to = (k + marks.length) % marks.length, m = marks[to];
    if (!m) return;
    marks[i]?.classList.remove('cur');
    i = to;
    m.classList.add('cur');
    m.scrollIntoView({ block: 'center', behavior: 'instant' });
    onChange(i + 1, marks.length);
  };
  return { next: () => go(i + 1), prev: () => go(i - 1), first: () => (marks.length ? go(0) : onChange(0, 0)) };
}

export async function showPreview(body: HTMLElement, hit: FileRef, search: Marks, onCount: OnCount) {
  clearPreview(body);
  const shown: Shown = { destroy() {}, next() {}, prev() {} };
  current = shown;
  const v: View = { body, hit, search, onCount, shown, stale: () => current !== shown };
  const ext = (hit.ext || '').toLowerCase();
  body.innerHTML = '<div class="pv-loading">טוען…</div>';
  try {
    if (ext === 'pdf') {
      await showPdf(v);
    } else if (ext === 'docx') {
      const buf = await readFile(hit.path);
      if (v.stale()) return;
      if (!buf) return showText(v, 'המסמך גדול מאוד – מוצג הטקסט שלו');
      const { renderAsync } = await import('docx-preview');
      body.innerHTML = '<div class="docx-host" dir="rtl"></div>';
      const host = $('.docx-host', body);
      try {
        await renderAsync(buf, host, undefined, { inWrapper: true, ignoreLastRenderedPageBreak: true, breakPages: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, useBase64URL: true });
      } catch (err) {
        // a document the viewer cannot draw: show its text instead
        if (v.stale()) return;
        return showText(v, 'לא ניתן להציג את עיצוב המסמך – מוצג הטקסט שלו');
      }
      if (v.stale()) return;
      const marks = await markDom(host, search);
      if (v.stale()) return;
      const nav = markNav(marks, onCount);
      Object.assign(shown, nav);
      nav.first();
    } else {
      await showText(v);
    }
  } catch (e) {
    if (!v.stale()) body.innerHTML = `<div class="pv-note err">לא ניתן להציג את הקובץ: ${esc(errText(e))}</div>`;
  }
}

async function showText({ body, hit, search, onCount, shown, stale }: View, note?: string) {
  const text = await call('text', { path: hit.path });
  if (stale()) return;
  const cut = text.length > 3_000_000 ? text.slice(0, 3_000_000) : text;
  body.innerHTML = `<div class="textview" dir="auto"></div>${text.length > cut.length ? '<div class="pv-note">הקובץ ארוך – מוצגים 3 מיליון התווים הראשונים</div>' : ''}`;
  const host = $('.textview', body);
  // paragraphs, with the page markers of extracted PDFs shown as small headers
  const frag = document.createDocumentFragment();
  for (const para of cut.split(/\n/)) {
    const m = para.match(/^\f\[(.*)\]$/);
    const el = document.createElement(m ? 'h4' : 'p');
    el.textContent = m?.[1] ?? para;
    if (!para.trim() && !m) el.className = 'empty';
    frag.appendChild(el);
  }
  host.appendChild(frag);
  const marks = await markDom(host, search);
  if (stale()) return;
  const nav = markNav(marks, onCount);
  Object.assign(shown, nav);
  nav.first();
  if (note) body.insertAdjacentHTML('afterbegin', `<div class="pv-note">${esc(note)}</div>`);
  if (!text.trim()) body.insertAdjacentHTML('afterbegin', `<div class="pv-note">${hit.status === 'scanned' ? 'קובץ סרוק – אין בו שכבת טקסט.' : 'לא נמצא טקסט בקובץ.'}</div>`);
}

async function showPdf({ body, hit, search, onCount, shown, stale }: View) {
  const { pdfjsLib, V } = await pdfjs();
  const src = await pdfSource(pdfjsLib, hit.path);
  if (stale()) return;
  body.innerHTML = '<div class="pdf-outer"><div class="pdfViewer"></div></div>';
  const container = $<HTMLDivElement>('.pdf-outer', body);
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
  const terms = search.highlight.raw || [];   // the query's plain words, from the engine
  const base = { caseSensitive: false, entireWord: false, highlightAll: true, matchDiacritics: false, query: terms };
  /** what the viewer's find says with its events: the current place and how many there are */
  type Found = { matchesCount?: { current: number; total: number } };
  eventBus.on('updatefindmatchescount', ({ matchesCount }: Found) => { if (matchesCount) onCount(matchesCount.current, matchesCount.total); });
  eventBus.on('updatefindcontrolstate', ({ matchesCount }: Found) => { if (matchesCount) onCount(matchesCount.current, matchesCount.total); });
  // the find controller gets the document only after the first page is drawn
  if (terms.length) {
    (async () => {
      for (let k = 0; k < 200 && findController._pdfDocument !== doc; k++) await new Promise((r) => setTimeout(r, 50));
      if (!stale()) eventBus.dispatch('find', { source: null, type: '', findPrevious: false, ...base });
    })();
  } else onCount(0, 0);
  Object.assign(shown, {
    destroy: () => { try { viewer.setDocument(null); } catch {} doc.loadingTask.destroy(); },
    next: () => eventBus.dispatch('find', { source: null, type: 'again', findPrevious: false, ...base }),
    prev: () => eventBus.dispatch('find', { source: null, type: 'again', findPrevious: true, ...base }),
  } satisfies Shown);
  if (hit.status === 'scanned') body.insertAdjacentHTML('afterbegin', '<div class="pv-note">קובץ סרוק – אפשר לקרוא אותו כאן, אבל אין בו טקסט לחיפוש (אלא אם הופעל זיהוי טקסט – OCR).</div>');
}

export const previewNav = { next: () => current?.next(), prev: () => current?.prev() };

/** draw the pages of a PDF, one by one, each as a PNG (for OCR) */
export async function renderPdfPages(path: string, onPage: (page: number, pages: number, png: string) => Promise<void>, stop: () => boolean) {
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
      const canvasContext = canvas.getContext('2d');
      if (!canvasContext) throw new Error('לא ניתן לצייר את העמוד');
      await page.render({ canvas, canvasContext, viewport: vp }).promise;
      await onPage(p, doc.numPages, canvas.toDataURL('image/png'));
      page.cleanup();
    }
  } finally {
    doc.loadingTask.destroy();
  }
}
