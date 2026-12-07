// The same Hebrew normalisation as the search engine (crates/okcore/src/hebrew.rs),
// used to mark the found words inside the preview.

const isMark = (c) => {
  const u = c.codePointAt(0);
  return (u >= 0x0591 && u <= 0x05c7 && u !== 0x05be && u !== 0x05c0 && u !== 0x05c3 && u !== 0x05c6) || (u >= 0x0300 && u <= 0x036f);
};
const isQuote = (c) => '"\'׳״`’‘”“´'.includes(c);
const isWord = (c) => {
  if (isMark(c)) return false;
  const u = c.codePointAt(0);
  return (u >= 0x05d0 && u <= 0x05ea) || (u >= 0x05f0 && u <= 0x05f2) || /[\p{L}\p{N}]/u.test(c);
};
const FINAL = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
const fold = (c) => FINAL[c] || c.toLowerCase();

/** tokens with offsets into the given string: [{t, from, to}] */
export function tokenize(text) {
  const out = [];
  let cur = '', start = 0, lastEnd = 0;
  const chars = Array.from(text);
  let off = 0;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i], len = c.length;
    if (isWord(c)) {
      if (!cur) start = off;
      cur += c.normalize('NFKD').split('').filter((d) => !isMark(d)).map(fold).join('');
      lastEnd = off + len;
    } else if (isMark(c) && cur) {
      lastEnd = off + len;
    } else if (isQuote(c) && cur && i + 1 < chars.length && isWord(chars[i + 1])) {
      // gershayim inside a word
    } else if (cur) {
      out.push({ t: cur, from: start, to: lastEnd });
      cur = '';
    }
    off += len;
  }
  if (cur) out.push({ t: cur, from: start, to: lastEnd });
  return out;
}

export const PREFIXES = ['ו', 'ה', 'ב', 'כ', 'ל', 'מ', 'ש', 'וה', 'וב', 'וכ', 'ול', 'ומ', 'וש', 'שה', 'שב', 'שכ', 'של', 'שמ', 'מה', 'כש', 'לכש', 'וכש', 'ושה', 'ושב', 'ושכ', 'ושל', 'ושמ', 'ומה', 'ולכש', 'בה', 'כה', 'לה'];

export function variants(w) {
  const v = [w];
  if (Array.from(w).length < 3 || !/^[א-ת]/.test(w)) return v;
  for (const p of PREFIXES) if (w.startsWith(p)) { const r = w.slice(p.length); if (Array.from(r).length >= 2 && !v.includes(r)) v.push(r); }
  return v;
}

/** matcher built from the engine's highlight terms */
export function matcher(hl, prefixes) {
  const words = new Set(hl?.words || []);
  const wild = hl?.wild || [];
  if (!words.size && !wild.length) return null;
  const check = (v) => words.has(v) || wild.some((w) => v.startsWith(w));
  return (tok) => check(tok) || (prefixes && variants(tok).slice(1).some(check));
}

/** plain search words from the query (for the PDF viewer, which searches inside the page text) */
export function rawTerms(q) {
  return (q || '')
    .replace(/\b(AND|OR|NOT|NEAR\/?\d*|W\/\d+)\b/gi, ' ')
    .replace(/(^|\s)(וגם|או|ללא|בלי)(?=\s)/g, ' ')
    .replace(/(^|\s)-\S+/g, ' ')
    .replace(/[()|&!~*]/g, ' ')
    .replace(/(^|\s)["״“”]|["״“”](\s|$)/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/\d+$/, '').trim())
    .filter((w) => w.length > 1);
}

/** wrap matching words inside an element in <mark class="hit">; returns the marks */
export function markDom(root, match) {
  const marks = [];
  if (!match) return marks;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement && /^(SCRIPT|STYLE|MARK)$/.test(n.parentElement.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const text = n.nodeValue;
    if (!text || !text.trim()) continue;
    const toks = tokenize(text).filter((t) => match(t.t));
    if (!toks.length) continue;
    const frag = document.createDocumentFragment();
    let p = 0;
    for (const t of toks) {
      if (t.from > p) frag.appendChild(document.createTextNode(text.slice(p, t.from)));
      const m = document.createElement('mark');
      m.className = 'hit';
      m.textContent = text.slice(t.from, t.to);
      frag.appendChild(m);
      marks.push(m);
      p = t.to;
    }
    if (p < text.length) frag.appendChild(document.createTextNode(text.slice(p)));
    n.parentNode.replaceChild(frag, n);
  }
  return marks;
}
