/* Hiding niqqud / punctuation in the displayed text without ever losing them.
   Every text node of #text keeps its full original string in `orig`; the page shows a filtered copy.
   Edits made while filtered are merged back into the original string. */
const TF = (() => {
  const orig = new WeakMap();
  let opts = { niqqud: false, punct: false };
  let root = null, observer = null;

  const isNiqqud = c => (c >= '֑' && c <= 'ֽ') || c === 'ֿ' || c === 'ׁ' || c === 'ׂ' || c === 'ׄ' || c === 'ׅ' || c === 'ׇ';
  const isLetter = c => c >= 'א' && c <= 'ת';
  const PUNCT = new Set('.,:;?!–—()[]"…׃'.split(''));
  function isPunctAt(s, i) {
    const c = s[i];
    if (PUNCT.has(c)) return true;
    if (c === '-' ) return true;
    if (c === '״' || c === '”' || c === '“') {
      // keep gershayim inside a word (רש״י), drop it when used as a quotation mark
      let a = i - 1; while (a >= 0 && isNiqqud(s[a])) a--;
      const before = a >= 0 && isLetter(s[a]);
      const after = i + 1 < s.length && isLetter(s[i + 1]);
      return !(before && after);
    }
    return false;
  }
  function active() { return opts.niqqud || opts.punct; }
  function filter(s) {
    let out = '', map = [];
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (opts.niqqud && isNiqqud(c)) continue;
      if (opts.punct && isPunctAt(s, i)) continue;
      out += c; map.push(i);
    }
    map.push(s.length);
    return { out, map };
  }
  // text nodes that belong to the Gemara text (not the daf/mishna badges or the perek label)
  function textNodes(el) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentElement.closest('.daf, .mnum, .pir, h2.perek > span, .trview, .trbar') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const a = []; let n; while ((n = w.nextNode())) a.push(n); return a;
  }
  function applyTo(el) {
    pause();
    for (const n of textNodes(el)) {
      if (!orig.has(n)) orig.set(n, n.data);
      const f = active() ? filter(orig.get(n)).out : orig.get(n);
      if (n.data !== f) n.data = f;
    }
    resume();
  }
  function restoreAll(el) {
    pause();
    for (const n of textNodes(el)) if (orig.has(n)) { if (n.data !== orig.get(n)) n.data = orig.get(n); orig.delete(n); }
    resume();
  }
  // full (unfiltered) html of an element, without touching the live page
  function fullHTML(el) {
    if (!active()) return el.innerHTML;
    const clone = el.cloneNode(true);
    const a = textNodes(el), b = textNodes(clone);
    for (let i = 0; i < a.length && i < b.length; i++) if (orig.has(a[i])) b[i].data = orig.get(a[i]);
    return clone.innerHTML;
  }
  // offset in a displayed text node -> offset in its full text
  function fullOffset(node, off) {
    if (node.nodeType !== 3 || !orig.has(node) || !active()) return off;
    const m = filter(orig.get(node)).map;
    return m[Math.min(off, m.length - 1)];
  }
  function unfilterNode(node) {
    if (node.nodeType !== 3 || !orig.has(node)) return;
    pause(); node.data = orig.get(node); orig.delete(node); resume();
  }

  // ---- keep originals in step with edits made on the filtered text ----
  function onMutations(recs) {
    const first = new Map();
    for (const r of recs) if (r.type === 'characterData' && !first.has(r.target)) first.set(r.target, r.oldValue);
    for (const [n, oldShown] of first) {
      if (!orig.has(n)) continue;
      const o = orig.get(n), now = n.data;
      if (!active()) { orig.set(n, now); continue; }
      const { out, map } = filter(o);
      if (out !== oldShown) { orig.set(n, now); continue; } // unexpected – trust what is shown
      let p = 0; while (p < oldShown.length && p < now.length && oldShown[p] === now[p]) p++;
      let s = 0; while (s < oldShown.length - p && s < now.length - p && oldShown[oldShown.length - 1 - s] === now[now.length - 1 - s]) s++;
      const start = map[p];
      const end = map[oldShown.length - s];
      const inserted = now.slice(p, now.length - s);
      orig.set(n, o.slice(0, start) + inserted + o.slice(end));
    }
  }
  function pause() { if (observer) observer.disconnect(); }
  function resume() { if (observer && root) observer.observe(root, { characterData: true, characterDataOldValue: true, subtree: true }); }

  return {
    get opts() { return { ...opts }; },
    active,
    setRoot(el) { root = el; if (!observer) observer = new MutationObserver(onMutations); resume(); },
    setOptions(o, el) { restoreAll(el); opts = { ...opts, ...o }; applyTo(el); },
    apply: el => applyTo(el),
    fullHTML, fullOffset, unfilterNode, isNiqqud,
    origOf: n => orig.has(n) ? orig.get(n) : n.data,
    flush() { if (observer) onMutations(observer.takeRecords()); },
    // characters that may not be typed while they are hidden
    blocked(ch) { return (opts.niqqud && isNiqqud(ch)) || (opts.punct && PUNCT.has(ch)); },
    strip(s) { let t = ''; for (const c of s) if (!this.blocked(c)) t += c; return t; },
  };
})();
