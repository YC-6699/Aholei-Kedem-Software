/* תרגום טור מול טור – a translation attached to a paragraph, shown in two columns.
   Links (source word ↔ translation word) start a new row on both sides, so linked words always
   sit on the same line, whatever the text size or width.
   Data per masechet (user/trans/NN.json): { "<pid>": { text: "...", links: [[srcWord, trWord], ...] } }
   The paragraph carries data-tr="<pid>". */
const Trans = (() => {
  let A = null; // helpers from app.js
  const isLetterOrDigit = c => (c >= 'א' && c <= 'ת') || (c >= '0' && c <= '9') || /[A-Za-z]/.test(c);

  // words of a source paragraph: [{node, start, end, text}] on the displayed text
  function srcTokens(p) {
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentElement.closest('.daf, .mnum, .pir') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const out = []; let n, curTok = null;
    while ((n = w.nextNode())) {
      const d = n.data;
      for (let i = 0; i <= d.length; i++) {
        const c = d[i];
        const space = i === d.length || /\s/.test(c);
        if (!space) {
          if (!curTok) curTok = { node: n, start: i, endNode: n, end: i + 1, text: c, letter: isLetterOrDigit(c) };
          else { curTok.endNode = n; curTok.end = i + 1; curTok.text += c; if (isLetterOrDigit(c)) curTok.letter = true; }
        } else if (curTok && i < d.length) {
          if (curTok.letter) out.push(curTok); curTok = null;
        }
      }
      // a word may continue into the next text node (e.g. a note span inside a word)
    }
    if (curTok && curTok.letter) out.push(curTok);
    return out;
  }
  const trTokens = text => (text || '').split(/\s+/).filter(Boolean);
  function cleanLinks(links, ns, nt) {
    const L = (links || []).filter(([s, t]) => s > 0 && t > 0 && s < ns && t < nt).sort((a, b) => a[0] - b[0]);
    const out = []; let lt = 0;
    for (const [s, t] of L) if (t > lt && (!out.length || s > out[out.length - 1][0])) { out.push([s, t]); lt = t; }
    return out;
  }

  // ---------- the two-column view ----------
  // The source stays one flowing paragraph. Its lines are measured as they wrap at the current width,
  // and each line gets, beside it, exactly the translation words linked to the words on that line.
  // When the width or the text size changes, the lines are measured again.
  function buildView(p, tr) {
    const view = document.createElement('div');
    view.className = 'trview'; view.contentEditable = 'false'; view.dataset.for = p.dataset.tr || '';
    view._p = p; view._tr = tr;
    return view;
  }
  function cloneRange(r) {
    const f = r.cloneContents();
    f.querySelectorAll('[id]').forEach(e => { e.dataset.cloneId = e.id; e.removeAttribute('id'); });
    f.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable'));
    return f;
  }
  function layout(view) {
    const p = view._p, tr = view._tr; if (!p || !tr || !view.isConnected) return;
    const toks = srcTokens(p), words = trTokens(tr.text);
    const links = [[0, 0], ...cleanLinks(tr.links, toks.length, words.length)];
    // 1. the whole paragraph in the source column, to see where its lines break
    view.innerHTML = '';
    const whole = document.createElement('div'); whole.className = 'src measure last';
    const all = document.createRange(); all.setStart(p, 0); all.setEnd(p, p.childNodes.length);
    whole.appendChild(cloneRange(all));
    view.append(whole, Object.assign(document.createElement('div'), { className: 'tgt' }));
    const width = whole.clientWidth;
    if (!width || !toks.length) return; // hidden (edit mode) – measured when shown
    view._w = width;
    const mt = srcTokens(whole), lineOf = []; let line = -1, lastTop = -Infinity;
    const lh = parseFloat(getComputedStyle(whole).lineHeight) || 40;
    mt.forEach((t, i) => {
      const r = document.createRange(); r.setStart(t.node, t.start); r.setEnd(t.endNode, t.end);
      const rect = r.getClientRects()[0] || r.getBoundingClientRect();
      if (rect.top > lastTop + lh * 0.5) { line++; lastTop = rect.top; }
      lineOf[i] = line;
    });
    const nLines = line + 1;
    const lineStart = []; lineOf.forEach((l, i) => { if (lineStart[l] == null) lineStart[l] = i; });
    // 2. translation words for each line: a linked piece goes to the line of its first word;
    //    a piece that runs over several lines is shared out by the number of its words on each line
    const perLine = Array.from({ length: nLines }, () => []);
    for (let k = 0; k < links.length; k++) {
      const [s0, t0] = links[k], s1 = links[k + 1] ? links[k + 1][0] : toks.length, t1 = links[k + 1] ? links[k + 1][1] : words.length;
      const seg = words.slice(t0, t1);
      const counts = new Map(); for (let i = s0; i < s1; i++) counts.set(lineOf[i], (counts.get(lineOf[i]) || 0) + 1);
      const ls = [...counts.keys()], total = s1 - s0;
      let used = 0, acc = 0;
      ls.forEach((l, j) => {
        acc += counts.get(l);
        const upto = j === ls.length - 1 ? seg.length : Math.round(seg.length * acc / total);
        perLine[l].push(...seg.slice(used, upto)); used = upto;
      });
    }
    // 3. one row per line
    view.innerHTML = '';
    for (let l = 0; l < nLines; l++) {
      const r = document.createRange();
      if (l === 0) r.setStart(p, 0); else r.setStart(toks[lineStart[l]].node, toks[lineStart[l]].start);
      if (l === nLines - 1) r.setEnd(p, p.childNodes.length); else r.setEnd(toks[lineStart[l + 1]].node, toks[lineStart[l + 1]].start);
      const src = document.createElement('div'); src.className = 'src' + (l === nLines - 1 ? ' last' : '');
      src.appendChild(cloneRange(r));
      const tgt = document.createElement('div'); tgt.className = 'tgt'; tgt.textContent = perLine[l].join(' ');
      view.append(src, tgt);
    }
  }
  const ro = new ResizeObserver(entries => {
    for (const e of entries) {
      const v = e.target, c = v.querySelector(':scope > .src');
      if (c && c.clientWidth && c.clientWidth !== v._w) requestAnimationFrame(() => { layout(v); window.afterTransLayout?.(); });
    }
  });
  function show(view) { layout(view); ro.observe(view); }
  function relayout() { document.querySelectorAll('.trview').forEach(v => layout(v)); }

  function renderAll() {
    const text = A.textEl;
    text.querySelectorAll('.trview, .trbar').forEach(e => { ro.unobserve(e); e.remove(); });
    const views = [];
    for (const p of text.querySelectorAll('p[data-tr]')) {
      const tr = A.cur().trans[p.dataset.tr];
      if (!tr) continue;
      const view = buildView(p, tr);
      p.after(view); views.push(view);
      const bar = document.createElement('div');
      bar.className = 'trbar'; bar.contentEditable = 'false';
      bar.innerHTML = `<span>תרגום טור מול טור לפסקה שלמעלה</span><button class="tb small" data-act="edit" data-i="columns" data-isize="16">עריכת התרגום והקישורים</button><button class="tb small" data-act="del" data-i="trash" data-isize="16">הסרת התרגום</button>`;
      bar.querySelector('[data-act=edit]').onclick = () => openEditor(p);
      bar.querySelector('[data-act=del]').onclick = () => removeTr(p);
      p.after(bar);
    }
    views.forEach(show);
    applyIcons(text);
  }
  async function removeTr(p) {
    if (!(await Host.confirm('להסיר את התרגום של הפסקה הזאת?', 'הסרה'))) return;
    delete A.cur().trans[p.dataset.tr];
    p.removeAttribute('data-tr');
    A.setDirty('text'); A.setDirty('trans');
    renderAll();
  }

  // ---------- editor ----------
  let edP = null, edTr = null, pickedSrc = null;
  const ov = () => document.getElementById('transOv');
  function create(p) {
    if (!p.dataset.tr) {
      p.dataset.tr = 't' + Date.now().toString(36);
      A.setDirty('text');
    }
    if (!A.cur().trans[p.dataset.tr]) A.cur().trans[p.dataset.tr] = { text: '', links: [] };
    openEditor(p);
  }
  function openEditor(p) {
    edP = p;
    const tr = A.cur().trans[p.dataset.tr] || { text: '', links: [] };
    edTr = { text: tr.text || '', links: (tr.links || []).map(x => [...x]) };
    pickedSrc = null;
    ov().querySelector('#trText').value = edTr.text;
    ov().classList.add('show');
    drawEditor();
    setTimeout(() => ov().querySelector('#trText').focus(), 30);
  }
  function drawEditor() {
    const toks = srcTokens(edP), words = trTokens(edTr.text);
    edTr.links = cleanLinks(edTr.links, toks.length, words.length);
    const sMap = new Map(edTr.links.map(([s, t], i) => [s, i + 1])), tMap = new Map(edTr.links.map(([s, t], i) => [t, i + 1]));
    const box = ov();
    box.querySelector('#trSrc').innerHTML = toks.map((t, i) => {
      const k = sMap.get(i);
      return `<span class="tok${k ? ' linked' : ''}${pickedSrc === i ? ' picked' : ''}" data-s="${i}">${k ? `<sup>${k}</sup>` : ''}${A.esc(t.text)}</span>`;
    }).join(' ');
    box.querySelector('#trWords').innerHTML = words.length ? words.map((w, i) => {
      const k = tMap.get(i);
      return `<span class="tok${k ? ' linked' : ''}" data-t="${i}">${k ? `<sup>${k}</sup>` : ''}${A.esc(w)}</span>`;
    }).join(' ') : '<span class="hint">כתוב או הדבק את התרגום בתיבה שלמעלה – המילים שלו יופיעו כאן לקישור.</span>';
    box.querySelectorAll('#trSrc .tok').forEach(el => el.onclick = () => {
      const s = +el.dataset.s;
      if (sMap.has(s)) { edTr.links = edTr.links.filter(l => l[0] !== s); pickedSrc = null; }
      else pickedSrc = pickedSrc === s ? null : s;
      drawEditor();
    });
    box.querySelectorAll('#trWords .tok').forEach(el => el.onclick = () => {
      const t = +el.dataset.t;
      if (pickedSrc == null) {
        if (tMap.has(t)) { edTr.links = edTr.links.filter(l => l[1] !== t); drawEditor(); }
        else A.toast('קודם לחץ על מילה במקור (בצד ימין), ואחר כך על המילה המקבילה בתרגום');
        return;
      }
      if (pickedSrc === 0 || t === 0) { A.toast('המילה הראשונה כבר מקושרת לתחילת התרגום'); pickedSrc = null; drawEditor(); return; }
      const others = edTr.links.filter(l => l[0] !== pickedSrc && l[1] !== t);
      const crosses = others.some(([s2, t2]) => (s2 < pickedSrc) !== (t2 < t));
      if (crosses) { A.toast('הקישור הזה חוצה קישור אחר – הסדר במקור ובתרגום חייב להיות זהה'); return; }
      edTr.links = [...others, [pickedSrc, t]];
      pickedSrc = null;
      drawEditor();
    });
    box.querySelector('#trInfo').textContent = `${edTr.links.length + 1} שורות · ${edTr.links.length} קישורים`;
    // live preview
    const prev = box.querySelector('#trPreview');
    prev.innerHTML = '';
    const pv = buildView(edP, edTr); prev.appendChild(pv); show(pv);
  }
  // automatic links at sentence ends (. : ? !) on both sides, in order
  function autoLink() {
    const toks = srcTokens(edP), words = trTokens(edTr.text);
    const full = t => {
      if (!A.TF.active()) return t.text;
      const a = A.TF.fullOffset(t.node, t.start), b = A.TF.fullOffset(t.endNode, t.end);
      return t.node === t.endNode ? A.TF.origOf(t.node).slice(a, b) : t.text;
    };
    const END = /[.:?!׃]["״”']?$/;
    const sb = [], tb = [];
    toks.forEach((t, i) => { if (i + 1 < toks.length && END.test(full(t))) sb.push(i + 1); });
    words.forEach((w, i) => { if (i + 1 < words.length && /[.:?!;]["״”']?$/.test(w)) tb.push(i + 1); });
    const n = Math.min(sb.length, tb.length);
    if (!n) { A.toast('לא נמצאו סופי משפטים מתאימים בשני הצדדים'); return; }
    edTr.links = [];
    for (let i = 0; i < n; i++) edTr.links.push([sb[i], tb[i]]);
    drawEditor();
    A.toast(sb.length === tb.length ? `נוצרו ${n} קישורים לפי סופי המשפטים` : `נוצרו ${n} קישורים – מספר המשפטים במקור (${sb.length}) ובתרגום (${tb.length}) שונה, כדאי לבדוק`, 5000);
  }
  function saveEditor() {
    const tr = A.cur().trans;
    tr[edP.dataset.tr] = { text: edTr.text.trim(), links: edTr.links };
    A.setDirty('trans');
    ov().classList.remove('show');
    renderAll();
  }
  function init(api) {
    A = api;
    const box = ov();
    box.querySelector('#trText').addEventListener('input', e => { edTr.text = e.target.value; drawEditor(); });
    box.querySelector('#trAuto').onclick = autoLink;
    box.querySelector('#trClear').onclick = () => { edTr.links = []; pickedSrc = null; drawEditor(); };
    box.querySelector('#trSave').onclick = saveEditor;
    box.querySelector('#trCancel').onclick = () => box.classList.remove('show');
  }
  return { init, renderAll, relayout, create, openEditor };
})();
