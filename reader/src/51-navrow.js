/* =====================================================================
   שורת הניווט של הלשונית: אחורה / קדימה, ואחריהם הנתיב של הספר בספרייה,
   כמו בסייר הקבצים: כל שלב לחיץ ופותח את מה שיש באותה רמה (ואפשר לרדת בו פנימה).
   השלב האחרון (הפרק / הדף / הסימן) נושא את החצים של הקודם והבא; בספר שיש בו גם
   רמה שנייה (סעיף, הלכה) יש חצים גם לה, והשלב שלפניו שומר את שלו.
   ===================================================================== */
const NAV = { f: null, b: null, subs: [], sub: -1 };
const crSep = () => `<span class="crsep">${ICON('sep')}</span>`;

function navPlain(){
  NAV.f = null; NAV.b = null; NAV.subs = []; NAV.sub = -1;
  const p = parseHash();
  const t = p.fpv ? p.fpv.split(/[\\/]/).pop() : p.libx ? 'הספרייה' : p.search ? 'חיפוש' : p.guide ? 'מדריך' : p.dups ? 'ספרים כפולים' : p.sec ? String(p.sec) : 'דף הבית';
  $('#crumbs2').innerHTML = `<span class="crhere">${esc(t)}</span>`;
  $('#nvTools').innerHTML = '';
  navArrows();
}
function navArrows(){ /* back / forward are always there; the browser knows if there is somewhere to go */ }

// the sub-sections (סעיף, הלכה …) of the current unit, when the book has a second level
function navSubs(b){
  const u = b && b.units[ST.unit]; const out = [];
  if (!u || !(b.depth >= 2)) return out;
  for (let i = u.start + 1; i < u.end; i++) { const e = b.E[i]; if (e.h && e.h > 1) out.push(i); }
  return out;
}
function navSubEl(i){
  const a = document.getElementById('e' + i); if (a) return a;
  for (let j = i + 1; j < i + 8; j++) { const x = $(`#content [data-i="${j}"]`); if (x) return x; }
  return null;
}
function navSubTitle(b, i){ return stripTags(b.E[i].html || b.E[i].text || '').trim(); }

function navCrumbs(f, b){
  NAV.f = f; NAV.b = b || null; NAV.subs = b ? navSubs(b) : []; NAV.sub = NAV.subs.length ? 0 : -1;
  const steps = libTrail(f);
  let h = steps.map((s, i) => `<button class="cr" data-ci="${i}" title="${esc(s.label)}">${esc(s.label)}</button>`).join(crSep());
  h += (steps.length ? crSep() : '') + `<button class="cr crbook" data-cb="1" title="${esc(f.title)}">${esc(f.title)}</button>`;
  const u = b && b.units[ST.unit];
  if (b && (b.units.length > 1 || (u && u.title))) {
    const lbl = (u && u.title) || ('חלק ' + heb(ST.unit + 1));
    h += crSep() + `<span class="crstep"><button class="crar" data-cs="-1" title="הקודם (→)" ${ST.unit <= 0 ? 'disabled' : ''}>${ICON('prev')}</button><button class="cr crhere" data-cu="1">${esc(lbl)}</button><button class="crar" data-cs="1" title="הבא (←)" ${ST.unit >= b.units.length - 1 ? 'disabled' : ''}>${ICON('next')}</button></span>`;
  }
  if (NAV.subs.length) h += crSep() + `<span class="crstep" id="crSubStep"><button class="crar" data-ss="-1" title="הקודם">${ICON('prev')}</button><button class="cr crhere" data-csub="1" id="crSub"></button><button class="crar" data-ss="1" title="הבא">${ICON('next')}</button></span>`;
  const el = $('#crumbs2'); el.innerHTML = h;
  navSubShow();
  $$('[data-ci]', el).forEach(x => x.onclick = () => { const i = +x.dataset.ci; crPop(x, i ? steps[i - 1].key : '', steps[i].key, f); });
  $('[data-cb]', el).onclick = e => crPop(e.currentTarget, steps.length ? steps[steps.length - 1].key : '', null, f);
  $$('[data-cs]', el).forEach(x => x.onclick = () => stepUnit(+x.dataset.cs));
  const cu = $('[data-cu]', el); if (cu) cu.onclick = () => crUnits(cu, b);
  $$('[data-ss]', el).forEach(x => x.onclick = () => navSubStep(+x.dataset.ss));
  const cs = $('[data-csub]', el); if (cs) cs.onclick = () => crSubs(cs, b);
}
function navSubShow(){
  const x = $('#crSub'); if (!x || !NAV.b || NAV.sub < 0) return;
  x.textContent = navSubTitle(NAV.b, NAV.subs[NAV.sub]);
  const st = $('#crSubStep'); if (!st) return;
  $('[data-ss="-1"]', st).disabled = NAV.sub <= 0 && ST.unit <= 0;
  $('[data-ss="1"]', st).disabled = NAV.sub >= NAV.subs.length - 1 && ST.unit >= NAV.b.units.length - 1;
}
function navSubGo(k){
  const el = navSubEl(NAV.subs[k]); if (!el) return;
  NAV.sub = k; navSubShow(); NAV.lock = performance.now();
  const m = $('#main'), r = el.getBoundingClientRect(), r0 = m.getBoundingClientRect();
  m.scrollTop += r.top - r0.top - 8;
}
function navSubStep(d){
  const k = NAV.sub + d;
  if (k >= 0 && k < NAV.subs.length) { navSubGo(k); return; }
  // past the edge of the unit: the next one (or the last section of the previous one)
  if (d > 0) stepUnit(1); else { NAV.wantLast = true; stepUnit(-1); }
}
// which section is at the top of the page now
$('#main').addEventListener('scroll', () => {
  if (!NAV.subs.length || NAV.ticking) return;
  NAV.ticking = true;
  requestAnimationFrame(() => {
    NAV.ticking = false;
    if (NAV.lock && performance.now() - NAV.lock < 400) return;
    const top = $('#main').getBoundingClientRect().top + 60; let k = 0;
    for (let j = 0; j < NAV.subs.length; j++) { const el = navSubEl(NAV.subs[j]); if (el && el.getBoundingClientRect().top <= top) k = j; else if (el) break; }
    if (k !== NAV.sub) { NAV.sub = k; navSubShow(); }
  });
}, { passive: true });

/* ---------- the drop-down lists of the path ---------- */
function crClose(){ const p = $('#crPop'); if (p) p.remove(); }
function crOpen(anchor, html){
  crClose();
  const p = document.createElement('div'); p.id = 'crPop'; p.className = 'crpop'; p.innerHTML = html; document.body.appendChild(p);
  const r = anchor.getBoundingClientRect();
  p.style.top = Math.round(r.bottom + 4) + 'px';
  p.style.right = Math.round(Math.max(8, window.innerWidth - r.right)) + 'px';
  const cur = $('.on', p); if (cur) cur.scrollIntoView({ block: 'center' });
  return p;
}
document.addEventListener('mousedown', e => { if ($('#crPop') && !e.target.closest('#crPop') && !e.target.closest('#crumbs2')) crClose(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#crPop')) { e.stopPropagation(); crClose(); } }, true);
// what lies in one step of the library: folders open inside the list, books open
function crPop(anchor, parentKey, curKey, f, trail){
  trail = trail || [];
  const k = libKids(parentKey);
  const back = trail.length ? `<button class="crit crback" data-back="1">${ICON('prev')}<span>${esc(trail[trail.length - 1].label)}</span></button>` : '';
  const html = back + k.dirs.map((d, i) => `<button class="crit dir ${d.key === curKey ? 'on' : ''}" data-d="${i}">${ICON('folder')}<span>${esc(d.label)}</span>${ICON('next', 'go')}</button>`).join('')
    + k.files.map((x, i) => `<button class="crit ${f && x.id === f.id ? 'on' : ''}" data-f="${i}">${ICON('book')}<span>${esc(x.title)}</span></button>`).join('')
    || '<div class="crnone">ריק</div>';
  const p = crOpen(anchor, html);
  $$('[data-d]', p).forEach(x => x.onclick = () => { const d = k.dirs[+x.dataset.d]; crPop(anchor, d.key, null, f, trail.concat([{ label: x.textContent, key: parentKey }])); });
  $$('[data-f]', p).forEach(x => x.onclick = ev => { crClose(); const b = k.files[+x.dataset.f]; ST.hl = null; (ev.ctrlKey || ev.metaKey) ? openInNewTab({ p: b.path }) : go({ p: b.path }); });
  const bk = $('[data-back]', p); if (bk) bk.onclick = () => { const t = trail.slice(0, -1); const prev = trail[trail.length - 1]; crPop(anchor, prev.key, null, f, t); };
}
function crUnits(anchor, b){
  const p = crOpen(anchor, b.units.map((u, i) => `<button class="crit ${i === ST.unit ? 'on' : ''}" data-u="${i}"><span>${esc(u.title || ('חלק ' + heb(i + 1)))}</span></button>`).join(''));
  p.classList.add('cols');
  $$('[data-u]', p).forEach(x => x.onclick = () => { crClose(); go(place({ u: +x.dataset.u, k: null, l: null })); $('#main').scrollTop = 0; });
}
function crSubs(anchor, b){
  const p = crOpen(anchor, NAV.subs.map((i, k) => `<button class="crit ${k === NAV.sub ? 'on' : ''}" data-k="${k}"><span>${esc(navSubTitle(b, i))}</span></button>`).join(''));
  p.classList.add('cols');
  $$('[data-k]', p).forEach(x => x.onclick = () => { crClose(); navSubGo(+x.dataset.k); });
}

/* ---------- a book: the path, and the book's own buttons beside it ---------- */
function navStar(){
  const s = $('#nvStar'); if (!s) return; const f = NAV.f; const on = isFav(f);
  s.classList.toggle('on', on); s.title = on ? 'במועדפים (לחיצה מסירה)' : 'הוספה למועדפים';
}
{
  const rb1 = renderBar;
  renderBar = function(f, b, hasMG){
    rb1(f, b, hasMG);
    const bar = $('#bar'), tools = $('#nvTools');
    tools.innerHTML = '';
    const star = document.createElement('button'); star.className = 'nvb'; star.id = 'nvStar'; star.innerHTML = ICON('star'); star.onclick = () => favToggle(NAV.f || f);
    const par = $('#bParent'); if (par) { par.classList.add('nvpar'); tools.appendChild(par); }
    const grp = $('#bMore5') && $('#bMore5').parentNode; if (grp && grp !== bar) tools.appendChild(grp);
    tools.prepend(star);
    const more = $('#barMore'); if (more) tools.appendChild(more);
    navCrumbs(f, b);
    const ps = $('#selParsha'); if (ps) { $('#crumbs2').appendChild(ps); }
    navStar();
    bar.hidden = true;
    if (NAV.wantLast) { NAV.wantLast = false; if (NAV.subs.length) requestAnimationFrame(() => navSubGo(NAV.subs.length - 1)); }
    frameApply();
  };
}
{
  const st1 = syncTab;
  syncTab = function(){
    st1();
    if (ST.bookId == null) navPlain();
    else if (!NAV.f || NAV.f.id !== ST.bookId) { const f = LIB.files[ST.bookId]; if (f) { navCrumbs(f, null); $('#nvTools').innerHTML = ''; } }
  };
}

// the frame's styles come last, after every style the other parts added
document.head.appendChild($('#framecss'));
frameApply();
