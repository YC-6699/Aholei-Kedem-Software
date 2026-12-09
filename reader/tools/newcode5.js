
/* =====================================================================
   מראה נקי בסגנון "על התורה": חלונות במרכז המסך, בחירת טקסט,
   שלוש תצוגות (מקראות גדולות / חלונית כפולה / פרשן אחד),
   הערות שוליים בתחתית, ניקוד וטעמים, תפריט סימון, ציוני מקורות
   ===================================================================== */
const K5 = { pops: [], selTimer: null };
if (!S.v5) { S.v5 = 1; S.fnMode = 'pane'; if (!S.globe) S.globe = 'he'; save(); }
if (S.chzVerse == null) S.chzVerse = false;

/* ---------- styles ---------- */
(function(){
  const st = document.createElement('style'); st.id = 'k5css';
  st.textContent = `
#top{flex-wrap:nowrap;gap:6px}
#top #refbox{flex:1;min-width:180px}
#bAdd,#bQuick,#bFileSearch,#bBm,#bView,#bLinks,#bLibSet,#bZoomOut,#bZoomIn,#bSite,#bNb,#bTools,#bGuide{display:none!important}
#bLib{font-size:0}#bLib::before{content:'📚';font-size:15px}
/* central windows instead of the side panel */
#panel{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(900px,94vw);max-height:86vh;z-index:900;border:1px solid var(--line);border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.35);overflow:hidden}
#panel #panelhead{background:var(--box);font-size:17px;color:var(--accent)}
#panel #panelhead .x{font-size:18px;border:0;background:none;cursor:pointer;color:var(--muted)}
#okBackdrop{position:fixed;inset:0;background:rgba(25,20,15,.38);z-index:899;display:none}
body.modal-open #okBackdrop{display:block}
.okpop{position:fixed;z-index:950;background:var(--paper);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 36px rgba(0,0,0,.28);padding:10px;max-height:80vh;overflow:auto;color:var(--ink)}
/* home */
#home5{max-width:1180px;margin:0 auto;padding:18px 22px}
#home5 .hh{display:flex;align-items:center;gap:14px;margin-bottom:12px}
#home5 .hh h1{margin:0;font-size:30px;color:var(--accent);font-family:var(--font)}
#home5 .hh .grow{flex:1}
#home5 .grid5{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:9px;margin:4px 0 14px}
#home5 .t5{display:flex;align-items:center;gap:9px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink);text-decoration:none;cursor:pointer;min-height:44px}
#home5 .t5:hover{border-color:var(--gold);box-shadow:0 3px 10px rgba(0,0,0,.1)}
#home5 .t5 .i{font-size:20px}#home5 .t5 .n{font-family:var(--font);font-weight:bold;font-size:17px;color:var(--accent);line-height:1.15}#home5 .t5 .c{font-size:11px;color:var(--muted)}
#home5 h3{margin:6px 0 4px;font-size:15px;color:var(--accent2)}
#home5 .rec{display:flex;flex-wrap:wrap;gap:6px}
#home5 .rec a{padding:4px 10px;border:1px solid var(--line);border-radius:14px;background:var(--paper);cursor:pointer;font-size:13px;color:var(--ink);text-decoration:none}
#home5 .notice{margin:6px 0}
/* text chooser */
.chz{text-align:center}
.chz .seg{display:inline-flex;flex-wrap:wrap;justify-content:center;gap:4px;margin:6px 0}
.chz .seg button{border:1px solid var(--line);background:var(--box);color:var(--ink);padding:5px 14px;border-radius:4px;cursor:pointer;font-size:15px}
.chz .seg button.on{background:#333;color:#fff;border-color:#333}
.chz .seg.corp button{font-size:13px;padding:3px 10px;border-radius:12px}
.chz .grid{display:flex;flex-wrap:wrap;justify-content:center;gap:4px;margin:10px 0}
.chz .grid button{min-width:42px;padding:6px 6px;border:1px solid var(--line);background:var(--box);border-radius:3px;cursor:pointer;font-family:var(--font);font-size:15px;color:var(--ink)}
.chz .grid button:hover{border-color:var(--gold)}
.chz .grid button.on{background:#333;color:#fff}
.chz .grid .lbl{min-width:42px;padding:6px;font-weight:bold;color:var(--muted)}
.chz .vtog{font-size:13px;color:var(--muted);margin-inline-start:14px;cursor:pointer}
.chz h4{margin:8px 0 2px;color:var(--accent2)}
/* book bar */
#bar.bar5{flex-wrap:nowrap;gap:6px;padding:6px 12px}
#bar.bar5 .title{cursor:pointer;font-family:var(--font);font-size:19px;font-weight:bold;color:var(--accent);white-space:nowrap}
#bar.bar5 .title:hover{text-decoration:underline}
#bar.bar5 .grow{flex:1}
#bar .modes5{display:inline-flex;border:1px solid var(--line);border-radius:6px;overflow:hidden}
#bar .modes5 button{border:0;border-inline-start:1px solid var(--line);background:var(--paper);padding:3px 7px;cursor:pointer;line-height:0}
#bar .modes5 button:first-child{border-inline-start:0}
#bar .modes5 button.on{background:var(--accent);}
#bar .modes5 button.on svg{stroke:#fff}
#bar .modes5 svg{width:24px;height:20px;stroke:var(--accent2);fill:none;stroke-width:1.6}
#bar .bt.tg.off{background:var(--accent);color:#fff;border-color:var(--accent)}
#barMore{display:none;position:absolute;top:100%;left:8px;z-index:20;background:var(--paper);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 30px rgba(0,0,0,.25);padding:8px;min-width:250px;max-height:75vh;overflow:auto}
#barMore.open{display:flex;flex-direction:column;gap:3px}
#barMore .bt{text-align:right;width:100%;border:0!important;background:none!important;padding:5px 8px!important}
#barMore .bt:hover{background:var(--box)!important}
#barMore .bt.on{font-weight:bold;color:var(--accent)}
#barMore .sep5{border-top:1px solid var(--line);margin:4px 0}
#barMore .crumbs,#barMore nav{font-size:12px;padding:4px 8px;color:var(--muted)}
#bar.bar5{position:sticky}
/* panes (double view, single commentator) */
.dbl{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:10px 12px;height:calc(100vh - var(--k5off,150px));min-height:360px}
.pane{display:flex;flex-direction:column;min-height:0;background:var(--paper);border:1px solid var(--line);border-radius:8px;overflow:hidden}
.ph{display:flex;align-items:center;gap:4px;padding:4px 8px;border-bottom:1px solid var(--line);background:var(--box);min-height:36px}
.ph .grow{flex:1}
.ph button{border:1px solid transparent;background:none;cursor:pointer;color:var(--accent2);border-radius:5px;padding:3px 7px;font-size:14px}
.ph button:hover{border-color:var(--line);background:var(--paper)}
.ph button.on{background:var(--accent);color:#fff}
.ph .phn{font-weight:bold;font-size:16px;color:var(--accent);font-family:var(--font)}
.pb{flex:1;overflow:auto;padding:10px 14px;line-height:var(--lh)}
.pane-base .pb{font-family:var(--font);font-size:var(--fs)}
.pane-base .pb .v{display:block;margin-bottom:4px;border-radius:4px;padding:1px 3px}
.pane-comm .pb{font-family:var(--cfont);font-size:var(--cfs)}
.pb .cb{padding:4px 6px;border-radius:5px;margin-bottom:6px;cursor:pointer}
.pb .cb.sel{background:var(--hl,rgba(255,213,79,.28))}
.pb .cbh5{display:block;font-weight:bold;color:var(--accent2);font-size:.82em;margin-top:6px}
.pb .ja2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pb .ja2>div:last-child{border-inline-start:1px dashed var(--line);padding-inline-start:10px}
.one{padding:10px 14px}
.one .orow{border-bottom:1px solid var(--line);padding:8px 2px}
.one .ov{font-family:var(--font);font-size:var(--fs);line-height:var(--lh);font-weight:bold;cursor:pointer}
.one .oc{font-family:var(--cfont);font-size:var(--cfs);line-height:1.65;margin-top:4px}
.one .oc .cb{margin-bottom:4px}
.whoTag{display:inline-block;padding:1px 8px;border-radius:3px;color:#fff;font-weight:bold;font-size:14px;background:hsl(var(--hue,20) 45% 38%);border-inline-end:4px solid hsl(var(--hue,20) 70% 60%)}
/* commentators chooser */
.cmz{width:min(860px,92vw)}
.cmz .cmh{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.cmz .cmh b{flex:1;text-align:center;font-size:18px;color:var(--accent)}
.cmz .cols{columns:4 170px;column-gap:18px}
.cmz label{display:flex;gap:6px;align-items:center;padding:2px 0;break-inside:avoid;cursor:pointer;font-size:14px}
.cmz .gen{border-top:1px solid var(--line);margin-top:10px;padding-top:8px;text-align:center}
.cmz .gen h4{margin:0 0 6px;color:var(--accent)}
.cmz .gen label{display:inline-flex;margin:0 8px}
.cmz .btns{text-align:center;margin:8px 0}
.cmz .btns button{margin:0 4px}
.addc{margin:12px 0;padding:10px;background:var(--box);border:1px solid var(--line);border-radius:10px;text-align:center}
.addc .chip5{display:inline-block;margin:3px;padding:3px 10px;border-radius:4px;cursor:pointer;background:var(--paper);border:1px solid hsl(var(--hue,20) 55% 55%);box-shadow:2px 2px 0 hsl(var(--hue,20) 65% 60%);font-size:14px}
.addc .chip5:hover{background:hsl(var(--hue,20) 70% 92%)}
.addbtn{display:block;margin:12px auto;padding:6px 16px;border:1px dashed var(--accent2);border-radius:8px;background:var(--paper);color:var(--accent2);cursor:pointer;font-size:15px}
.box.min .boxb,.box.min .fnpane{display:none}
.box .boxh .nm{cursor:pointer}
#content>.base#baseText{max-height:44vh;overflow:auto}
#content>.base#baseText+.fnpane{max-height:14vh}
/* footnotes pane */
.fnpane{border-top:1px dashed var(--line);max-height:26vh;overflow:auto;padding:4px 12px 6px;font-size:.8em;line-height:1.55;color:var(--ink);background:var(--paper);font-family:var(--cfont);flex:none}
.fnpane .fni{padding:2px 4px;border-radius:4px}
.fnpane .fni b{color:var(--accent2);margin-inline-end:4px}
.fnpane .fni.flash{background:rgba(255,213,79,.45)}
#content>.fnpane.sticky{position:sticky;bottom:0;box-shadow:0 -4px 10px rgba(0,0,0,.06);z-index:2}
body.fnpanes sup.footnote-marker{cursor:pointer}
body.fnhide .fnpane,body.fnhide sup.footnote-marker{display:none!important}
/* selection menu */
#ctx.selmenu{min-width:0;padding:4px}
#ctx.selmenu a{display:block;padding:4px 10px;white-space:nowrap}
#ctx.selmenu .ctxh{display:none}
/* settings menu */
.setm{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.setm button{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:right;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--paper);cursor:pointer;color:var(--ink)}
.setm button:hover{border-color:var(--gold)}
.setm button b{font-size:15px;color:var(--accent)}.setm button small{color:var(--muted)}
.setm button.danger b{color:#b3261e}
.reftip{max-width:520px}
`;
  document.head.appendChild(st);
})();

/* ---------- small helpers ---------- */
const q5 = s => String(s).replace(/׳/g, "'").replace(/״/g, '"');
const hebQ = n => q5(heb(+n));
function okOpenUrl(url){ if (DESK) DESK.call('open_url', { url }).catch(e => toast('לא ניתן לפתוח את הקישור: ' + e.message)); else window.open(url, '_blank', 'noopener'); }
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]'); if (!a) return;
  const h = a.getAttribute('href') || '';
  if (/^https?:\/\//i.test(h)) { e.preventDefault(); e.stopPropagation(); okOpenUrl(h); }
}, true);
function closePops(){ K5.pops.forEach(p => p.remove()); K5.pops = []; }
function popAt(anchor, html, cls = ''){
  closePops();
  const p = document.createElement('div'); p.className = 'okpop ' + cls; p.innerHTML = html;
  document.body.appendChild(p); K5.pops.push(p);
  const place = () => {
    const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, bottom: 120, top: 120 };
    const w = p.offsetWidth, h = p.offsetHeight;
    let left = Math.min(Math.max(8, r.right - w), innerWidth - w - 8);
    if (!anchor) left = (innerWidth - w) / 2;
    let top = r.bottom + 4; if (top + h > innerHeight - 8) top = Math.max(8, innerHeight - h - 8);
    p.style.left = left + 'px'; p.style.top = top + 'px';
  };
  place(); p._place = place;
  return p;
}
document.addEventListener('mousedown', e => { if (!K5.pops.length) return; if (e.target.closest('.okpop') || e.target.closest('[data-popkeep]')) return; closePops(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && K5.pops.length) { closePops(); e.stopPropagation(); } }, true);

/* ---------- side panel → window in the middle of the screen ---------- */
(function(){
  const bd = document.createElement('div'); bd.id = 'okBackdrop'; document.body.appendChild(bd);
  bd.addEventListener('mousedown', () => closePanel());
  const sync = () => document.body.classList.toggle('modal-open', $('#panel').classList.contains('open'));
  new MutationObserver(sync).observe($('#panel'), { attributes: true, attributeFilter: ['class'] });
})();

/* ---------- canonical books never become "translations" of other books ---------- */
const MAS_PFX = /^(משנה|תוספתא|תלמוד בבלי|תלמוד ירושלמי|בבלי|ירושלמי|מסכת)\s+/;
const masName = f => String(f.name || '').replace(MAS_PFX, '').replace(MAS_PFX, '').trim();
function isCanonBase(f){
  if (!f) return false;
  if (TANAKH_N.has(norm(f.name)) || (TANAKH_N.has(norm(f.title)) && !/ על /.test(f.title))) return true;
  return ['משנה', 'בבלי', 'ירושלמי', 'תוספתא'].includes(f.coll) && MAS_N.includes(norm(masName(f))) && !/ על /.test(f.name);
}
{
  const bl5 = buildLinks;
  buildLinks = function(){
    bl5();
    for (const f of LIB.files) {
      if (f.target == null || !isCanonBase(f)) continue;
      const t = LIB.files[f.target]; if (t) t.children = (t.children || []).filter(x => x !== f.id);
      f.target = null; f.role = undefined; f.otz = false;
    }
  };
}

/* ---------- citations in the accepted Torah style ---------- */
function corpusShortName(t){
  if (TANAKH_N.has(norm(t.name)) || TANAKH_N.has(norm(t.title))) return { name: t.name, kind: 'tanakh' };
  const m = masName(t);
  if (t.coll === 'משנה') return { name: m, kind: 'mishna' };
  if (t.coll === 'בבלי') return { name: m, kind: 'bavli' };
  if (t.coll === 'ירושלמי') return { name: 'ירושלמי ' + m, kind: 'yer' };
  if (t.coll === 'תוספתא') return { name: 'תוספתא ' + m, kind: 'tos' };
  return null;
}
function torahLoc(f, b, idx){
  const e = b.E[idx]; if (!e) return null;
  const t = f.target != null ? LIB.files[f.target] : f;
  const cn = t && corpusShortName(t); if (!cn) return null;
  const ui = unitIndexOfEntry(b, idx); const u = b.units[ui];
  let ch, vs;
  if (f.target != null) { const a = e.addr || []; ch = a[0] != null ? a[0] : (u && u.val); vs = a[1]; }
  else { ch = e.addr && e.addr[0] != null ? e.addr[0] : (u && u.val); vs = lineKey(b, e) ? e.ord : null; }
  ch = +ch; if (!(ch > 0)) return null;
  let loc;
  if (b.kind0 === 'daf' || cn.kind === 'bavli') loc = hebQ(Math.floor(ch / 2)) + ' ע"' + (ch % 2 ? 'ב' : 'א');
  else loc = hebQ(ch) + (vs > 0 ? ', ' + hebQ(vs) : '');
  return { name: cn.name, loc, label: f.target != null ? f.label : '' };
}
{
  const cite0 = citeOf;
  citeOf = function(f, b, idx){ const t = torahLoc(f, b, idx); if (!t) return cite0(f, b, idx); return (t.label ? t.label + ' ' : '') + t.name + ' ' + t.loc; };
  const locus0 = locusOf;
  locusOf = function(f, b, idx){ const t = torahLoc(f, b, idx); if (!t) return locus0(f, b, idx); return (t.label && f.title.includes(t.name) ? '' : t.name + ' ') + t.loc; };
}
copyVerse = function(v){
  const f = LIB.files[ST.bookId]; const b = CACHE.get(ST.bookId); const idx = +v.dataset.i; const e = b.E[idx];
  const txt = stripTags(render(e.html, { links: false }).replace(/<i class="footnote">[\s\S]*?<\/i>/g, '').replace(/<sup[\s\S]*?<\/sup>/g, '')).replace(/\s+/g, ' ').trim();
  const ref = '(' + citeOf(f, b, idx) + ')';
  navigator.clipboard.writeText(txt + ' ' + ref).then(() => toast('הועתק: ' + ref));
};

/* ---------- home page: everything on one screen ---------- */
(function(){
  const want = ['mikra', 'targum', 'mishna', 'bavli', 'tosefta', 'yerushalmi', 'midrashH', 'midrash', 'bayit2', 'geonim', 'rishonim', 'acharonim', 'modern'];
  const extra = { bavli: { id: 'bavli', name: 'תלמוד בבלי', icon: '📚', desc: '' }, tosefta: { id: 'tosefta', name: 'תוספתא', icon: '📘', desc: '' }, yerushalmi: { id: 'yerushalmi', name: 'תלמוד ירושלמי', icon: '📚', desc: '' } };
  const byId = new Map(HOME_SECTIONS.map(s => [s.id, s]));
  if (byId.get('mishna')) byId.get('mishna').name = 'משנה';
  const chrono = want.map(id => byId.get(id) || extra[id]).filter(Boolean);
  const topics = HOME_SECTIONS.filter(s => s.topic);
  HOME_SECTIONS.splice(0, HOME_SECTIONS.length, ...chrono, ...topics);
  Object.assign(CAT2SEC, { 'משנה': 'mishna', 'תוספתא': 'tosefta', 'תלמוד בבלי': 'bavli', 'תלמוד ירושלמי': 'yerushalmi' });
})();
const CHZ_SEC = { mikra: 'tanakh', mishna: 'משנה', bavli: 'בבלי', tosefta: 'תוספתא', yerushalmi: 'ירושלמי' };
renderHome = function(msg){
  markTree(); setTimeout(syncTab, 0);
  const n = LIB.ready ? homeCounts() : {};
  const tile = s => `<a class="t5" data-sec="${s.id}" title="${esc(s.desc || '')}"><span class="i">${s.icon}</span><span><span class="n">${esc(s.name)}</span><br><span class="c">${(n[s.id] || 0).toLocaleString()} ספרים</span></span></a>`;
  const chrono = HOME_SECTIONS.filter(s => !s.topic && n[s.id]), topic = HOME_SECTIONS.filter(s => s.topic && n[s.id]);
  const last = S.lastPlace && LIB.byPath.get(S.lastPlace.p);
  const recent = (S.history || []).slice(0, 8);
  $('#view').innerHTML = `<div id="home5">
    <div class="hh">${LOGO_IMG('54px')}<h1>אהלי קדם</h1><span class="grow"></span>
      ${last ? `<button class="big" id="hCont">▶ המשך: ${esc(last.title)}</button>` : ''}</div>
    ${msg ? `<div class="notice">${esc(msg)}</div>` : ''}
    ${LIB.ready ? `<div class="grid5">${chrono.map(tile).join('')}</div>${topic.length ? `<h3>לפי נושא</h3><div class="grid5">${topic.map(tile).join('')}</div>` : ''}` : '<div class="loading">טוען את הספרייה…</div>'}
    ${recent.length ? `<h3>נקראו לאחרונה</h3><div class="rec">${recent.map((h, i) => `<a data-hist="${i}">${esc(h.title)} ${esc(h.label || '')}</a>`).join('')}</div>` : ''}
  </div>`;
  $$('#home5 [data-sec]').forEach(a => a.onclick = () => { const id = a.dataset.sec; if (CHZ_SEC[id]) openChooser(CHZ_SEC[id]); else go({ sec: id }); });
  $$('#home5 [data-hist]').forEach(d => d.onclick = () => go(S.history[+d.dataset.hist].params));
  if ($('#hCont')) $('#hCont').onclick = () => go(S.lastPlace);
};
{
  const rs0 = renderSection;
  renderSection = function(id){ if (CHZ_SEC[id]) { history.replaceState(null, '', '#'); renderHome(); openChooser(CHZ_SEC[id]); return; } rs0(id); };
}

/* ---------- "choose a text" window (like Al HaTorah) ---------- */
const SEDARIM = [['זרעים', 0, 11], ['מועד', 11, 23], ['נשים', 23, 30], ['נזיקין', 30, 40], ['קדשים', 40, 51], ['טהרות', 51, 63]];
const PARSHIOT = {
  'בראשית': [['בראשית',1,1],['נח',6,9],['לך לך',12,1],['וירא',18,1],['חיי שרה',23,1],['תולדות',25,19],['ויצא',28,10],['וישלח',32,4],['וישב',37,1],['מקץ',41,1],['ויגש',44,18],['ויחי',47,28]],
  'שמות': [['שמות',1,1],['וארא',6,2],['בא',10,1],['בשלח',13,17],['יתרו',18,1],['משפטים',21,1],['תרומה',25,1],['תצוה',27,20],['כי תשא',30,11],['ויקהל',35,1],['פקודי',38,21]],
  'ויקרא': [['ויקרא',1,1],['צו',6,1],['שמיני',9,1],['תזריע',12,1],['מצורע',14,1],['אחרי מות',16,1],['קדושים',19,1],['אמור',21,1],['בהר',25,1],['בחוקותי',26,3]],
  'במדבר': [['במדבר',1,1],['נשא',4,21],['בהעלותך',8,1],['שלח',13,1],['קרח',16,1],['חקת',19,1],['בלק',22,2],['פינחס',25,10],['מטות',30,2],['מסעי',33,1]],
  'דברים': [['דברים',1,1],['ואתחנן',3,23],['עקב',7,12],['ראה',11,26],['שופטים',16,18],['כי תצא',21,10],['כי תבוא',26,1],['נצבים',29,9],['וילך',31,1],['האזינו',32,1],['וזאת הברכה',33,1]],
};
const CORP5 = [['tanakh', 'מקרא'], ['משנה', 'משנה'], ['בבלי', 'תלמוד בבלי'], ['תוספתא', 'תוספתא'], ['ירושלמי', 'תלמוד ירושלמי']];
function corpBooks(c){
  if (c === 'tanakh') {
    const out = [];
    TANAKH.forEach((n, i) => { const cands = LIB.files.filter(f => f.supported && f.role == null && f.target == null && norm(f.name) === norm(n)); const f = cands.find(x => x.mine) || cands[0] || (LIB.keyMap.get(norm(n)) != null ? LIB.files[LIB.keyMap.get(norm(n))] : null); if (f) out.push({ f, nm: n, grp: i < 5 ? 'תורה' : i < 26 ? 'נביאים' : 'כתובים' }); });
    return out;
  }
  const out = [], seen = new Set();
  const fs = LIB.files.filter(x => x.supported && x.coll === c && x.role == null && x.target == null && MAS_N.includes(norm(masName(x))));
  fs.sort((a, b) => MAS_N.indexOf(norm(masName(a))) - MAS_N.indexOf(norm(masName(b))) || (b.mine ? 1 : 0) - (a.mine ? 1 : 0));
  for (const f of fs) { const k = norm(masName(f)); if (seen.has(k)) continue; seen.add(k); const i = MAS_N.indexOf(k); const sd = SEDARIM.find(s => i >= s[1] && i < s[2]); out.push({ f, nm: masName(f), grp: sd ? sd[0] : '' }); }
  return out;
}
function corpOfFile(f){
  if (!f) return null;
  const t = f.target != null ? LIB.files[f.target] : f;
  if (TANAKH_N.has(norm(t.name))) return 'tanakh';
  return ['משנה', 'בבלי', 'תוספתא', 'ירושלמי'].includes(t.coll) ? t.coll : null;
}
async function gotoChapterVerse(f, ch, vs){
  const b = await loadBook(f.id);
  let ui = b.units.findIndex(u => +u.val === ch); if (ui < 0) ui = Math.min(ch, b.units.length - 1);
  const u = b.units[ui]; let k = null;
  if (vs > 1) for (let i = u.start; i < u.end; i++) { const e = b.E[i]; if (!e.h && e.ord === vs && lineKey(b, e)) { k = lineKey(b, e); break; } }
  closePanel(); go({ p: f.path, u: ui, k });
}
function openChooser(corp){
  const curF = ST.bookId != null ? LIB.files[ST.bookId] : null;
  const curT = curF && (curF.target != null ? LIB.files[curF.target] : curF);
  const avail = CORP5.filter(([c]) => corpBooks(c).length);
  if (!avail.length) { toast('לא נמצאו בספרייה ספרי מקרא, משנה או תלמוד'); return; }
  const st = { corp: corp && avail.some(a => a[0] === corp) ? corp : (corpOfFile(curF) && avail.some(a => a[0] === corpOfFile(curF)) ? corpOfFile(curF) : avail[0][0]), grp: null, book: null, mode: 'ch', unit: null };
  const body = openPanel('בחרו טקסט', '<div class="chz" id="chz"></div>');
  const draw = async () => {
    const books = corpBooks(st.corp);
    const groups = [...new Set(books.map(x => x.grp))];
    if (!st.book || !books.includes(st.book)) st.book = books.find(x => curT && x.f.id === curT.id) || books.find(x => x.grp === (st.grp || groups[0])) || books[0];
    st.grp = st.book.grp;
    const isTorah = st.corp === 'tanakh' && PARSHIOT[st.book.nm];
    if (st.mode === 'par' && !isTorah) st.mode = 'ch';
    const isDaf = st.corp === 'בבלי';
    let gridHtml = '<div class="loading">טוען…</div>';
    $('#chz').innerHTML = `
      ${avail.length > 1 ? `<div class="seg corp">${avail.map(([c, n]) => `<button data-corp="${c}" class="${c === st.corp ? 'on' : ''}">${n}</button>`).join('')}</div><br>` : ''}
      ${groups.length > 1 ? `<div class="seg">${groups.map(g => `<button data-grp="${esc(g)}" class="${g === st.grp ? 'on' : ''}">${esc(g)}</button>`).join('')}</div><br>` : ''}
      <div class="seg">${books.filter(x => x.grp === st.grp).map(x => `<button data-bk="${x.f.id}" class="${x === st.book ? 'on' : ''}">${esc(x.nm)}</button>`).join('')}</div><br>
      <div class="seg">${isTorah ? `<button data-mode="par" class="${st.mode === 'par' ? 'on' : ''}">בחרו פרשה</button>` : ''}<button data-mode="ch" class="${st.mode === 'ch' ? 'on' : ''}">בחרו ${isDaf ? 'דף' : 'פרק שלם'}</button><label class="vtog"><input type="checkbox" id="chzV" ${S.chzVerse ? 'checked' : ''}> בחירה גם לפי ${st.corp === 'tanakh' ? 'פסוק' : isDaf ? 'קטע' : st.corp === 'ירושלמי' ? 'הלכה' : st.corp === 'תוספתא' ? 'הלכה' : 'משנה'}</label></div>
      <div class="grid" id="chzG">${gridHtml}</div><div id="chzVs"></div>`;
    $$('#chz [data-corp]').forEach(x => x.onclick = () => { st.corp = x.dataset.corp; st.book = null; st.grp = null; draw(); });
    $$('#chz [data-grp]').forEach(x => x.onclick = () => { st.grp = x.dataset.grp; st.book = books.find(y => y.grp === st.grp); draw(); });
    $$('#chz [data-bk]').forEach(x => x.onclick = () => { st.book = books.find(y => y.f.id === +x.dataset.bk); draw(); });
    $$('#chz [data-mode]').forEach(x => x.onclick = () => { st.mode = x.dataset.mode; draw(); });
    $('#chzV').onchange = e => { S.chzVerse = e.target.checked; save(); $('#chzVs').innerHTML = ''; };
    const f = st.book.f;
    if (st.mode === 'par') {
      $('#chzG').innerHTML = PARSHIOT[st.book.nm].map(([n, c, v]) => `<button data-par="${c},${v}">${esc(n)}</button>`).join('');
      $$('#chzG [data-par]').forEach(x => x.onclick = () => { const [c, v] = x.dataset.par.split(',').map(Number); gotoChapterVerse(f, c, v); });
      return;
    }
    let b; try { b = await loadBook(f.id); } catch(e) { $('#chzG').innerHTML = '<div class="empty">לא ניתן לקרוא את הספר</div>'; return; }
    if (!$('#chzG') || st.book.f !== f) return;
    const curU = curT && curT.id === f.id ? ST.unit : -1;
    const lbl = u => String(u.title || '').replace(/^(פרק|דף|הלכה)\s+/, '').replace(/^.*?פרק[\s-]+/, '');
    $('#chzG').innerHTML = `<span class="lbl">${isDaf ? 'דף:' : 'פרק:'}</span>` + b.units.map((u, i) => `<button data-u="${i}" class="${i === curU ? 'on' : ''}">${esc(lbl(u) || heb(i + 1))}</button>`).join('');
    $$('#chzG [data-u]').forEach(x => x.onclick = () => {
      const ui = +x.dataset.u;
      if (!S.chzVerse) { closePanel(); go({ p: f.path, u: ui }); return; }
      const lines = unitLineIdx(b, b.units[ui]);
      if (lines.length < 2) { closePanel(); go({ p: f.path, u: ui }); return; }
      $$('#chzG [data-u]').forEach(y => y.classList.toggle('on', y === x));
      $('#chzVs').innerHTML = `<h4>${esc(b.units[ui].title || '')}</h4><div class="grid">${lines.map(i => `<button data-k="${esc(lineKey(b, b.E[i]))}">${heb(b.E[i].ord).replace(/[׳״]/g, '')}</button>`).join('')}</div>`;
      $$('#chzVs [data-k]').forEach(y => y.onclick = () => { closePanel(); go({ p: f.path, u: ui, k: y.dataset.k }); });
    });
  };
  draw();
}
openNavigator = function(){ openChooser(corpOfFile(ST.bookId != null ? LIB.files[ST.bookId] : null)); };

/* ---------- the book bar: few buttons, the rest under "⋯" ---------- */
const ICON5 = {
  mg: '<svg viewBox="0 0 24 20"><rect x="1" y="1" width="22" height="18" rx="1"/><path d="M4 5h16M4 8h16M8.5 11v6M15.5 11v6M4 11h16"/></svg>',
  dbl: '<svg viewBox="0 0 24 20"><rect x="1" y="1" width="10" height="18" rx="1"/><rect x="13" y="1" width="10" height="18" rx="1"/><path d="M3 5h6M3 8h6M3 11h6M15 5h6M15 8h6M15 11h6"/></svg>',
  one: '<svg viewBox="0 0 24 20"><rect x="5" y="1" width="14" height="18" rx="1"/><path d="M8 5h8M8 8h8M8 11h8M8 14h5"/></svg>',
  plain: '<svg viewBox="0 0 24 20"><rect x="3" y="1" width="18" height="18" rx="1"/><path d="M6 5h12M6 8h12M6 11h12M6 14h12"/></svg>',
};
const MODE_NAME = { mg: 'מקראות גדולות', dbl: 'חלונית כפולה', one: 'פרשן אחד', plain: 'טקסט בלבד', mgv: 'פסוק מוגדל עם המפרשים', verse: 'פסוק אחר פסוק', cmp: 'השוואת נוסחים', par: 'מקור ותרגום', syn: 'כתבי יד ודפוסים' };
function unitMarks(b){
  const u = b.units[ST.unit]; let s = '';
  if (u) for (let i = u.start; i < u.end && s.length < 20000; i++) s += b.E[i].html;
  return { n: /[ְ-ׇֻּׁׂ]/.test(s), t: /[֑-֯]/.test(s), fn: /class="footnote/.test(s) };
}
{
  const rb0 = renderBar;
  renderBar = function(f, b, hasMG){
    rb0(f, b, hasMG);
    const bar = $('#bar'); bar.classList.add('bar5');
    const title = $('.title', bar);
    const more = document.createElement('div'); more.id = 'barMore';
    const keep = ['uPrev', 'selUnit', 'uNext', 'selParsha', 'bParent'];
    const kids = Array.from(bar.children).filter(x => x !== title && !keep.includes(x.id) && !x.classList.contains('grow'));
    const mk = unitMarks(b);
    const mode = ST.mode;
    const corpNav = corpOfFile(f);
    title.textContent = f.title + ' ▾'; title.title = 'בחירת ספר ופרק';
    title.onclick = () => corpNav ? openChooser(corpNav) : openToc(f, b);
    // the "more" menu
    const sec = (label) => { const d = document.createElement('div'); d.className = 'sep5'; more.appendChild(d); };
    for (const x of kids) {
      if (x.dataset && x.dataset.mode) { if (['mg', 'plain'].includes(x.dataset.mode)) { x.remove(); continue; } x.textContent = MODE_NAME[x.dataset.mode] || x.textContent; }
      if (x.id === 'bNav') { x.remove(); continue; }
      const LBL = { bNewWin: '⧉ פתיחה בלשונית חדשה', bMark: '🔖 הוספת סימניה', bPrint: '🖨 הדפסה', bToc: '☷ תוכן עניינים', bFind: '🔍 חיפוש בספר' };
      if (LBL[x.id]) x.textContent = LBL[x.id];
      more.appendChild(x);
    }
    sec(); more.insertAdjacentHTML('beforeend', `<button class="bt" id="bZo5">הקטנת טקסט (−)</button><button class="bt" id="bZi5">הגדלת טקסט (+)</button>`);
    const tg = (id, on, a, b2, t) => `<button class="bt tg ${on ? '' : 'off'}" id="${id}" title="${t}">${on ? a : b2}</button>`;
    const grp = document.createElement('span'); grp.style.cssText = 'display:inline-flex;gap:6px;align-items:center';
    const modes = hasMG ? ['mg', 'dbl', 'one', 'plain'] : ['plain'];
    grp.innerHTML = `
      ${mk.n || !S.nikud ? tg('bNik5', S.nikud, 'הסרת ניקוד', 'החזרת ניקוד', 'הסרת הניקוד מהטקסט; לחיצה נוספת מחזירה') : ''}
      ${mk.t || !S.teamim ? tg('bTea5', S.teamim, 'הסרת טעמים', 'החזרת טעמים', 'הסרת טעמי המקרא; לחיצה נוספת מחזירה') : ''}
      ${modes.length > 1 ? `<span class="modes5">${modes.map(m => `<button data-m5="${m}" class="${mode === m ? 'on' : ''}" title="${MODE_NAME[m]}">${ICON5[m]}</button>`).join('')}</span>` : ''}
      <button class="bt" id="bMore5" data-popkeep title="עוד פעולות">⋯</button>`;
    const grow = $('.grow', bar) || (() => { const g = document.createElement('span'); g.className = 'grow'; bar.appendChild(g); return g; })();
    grow.after(grp); bar.appendChild(more); bar.style.position = 'sticky';
    $$('[data-m5]', grp).forEach(x => x.onclick = () => { ST.mode = x.dataset.m5; S.mode[corpusOf(f)] = ST.mode; save(); go(place({ m: ST.mode })); });
    if ($('#bNik5')) $('#bNik5').onclick = () => { S.nikud = !S.nikud; save(); rerender(); };
    if ($('#bTea5')) $('#bTea5').onclick = () => { S.teamim = !S.teamim; save(); rerender(); };
    $('#bMore5').onclick = e => { e.stopPropagation(); more.classList.toggle('open'); };
    $('#bZo5').onclick = () => zoom(-1); $('#bZi5').onclick = () => zoom(1);
    more.addEventListener('click', e => { if (e.target.closest('.bt')) more.classList.remove('open'); });
    // buttons added later by the desktop bridge (original file / folder) go into the menu too
    new MutationObserver(() => { ['bOrig', 'bReveal'].forEach(id => { const x = bar.querySelector('#' + id); if (x && x.parentNode === bar) more.appendChild(x); }); }).observe(bar, { childList: true });
    document.documentElement.style.setProperty('--k5off', Math.round(bar.getBoundingClientRect().bottom + 6) + 'px');
  };
}
document.addEventListener('mousedown', e => { const m = $('#barMore'); if (m && m.classList.contains('open') && !e.target.closest('#barMore') && !e.target.closest('#bMore5')) m.classList.remove('open'); });

/* ---------- selected verse ↔ panes ---------- */
{
  const sk0 = selectKey;
  selectKey = function(k, user, scrollBase){
    sk0(k, user, scrollBase);
    const body = $('#dblBody') || null;
    if (body) {
      $$('.cb', body).forEach(x => x.classList.remove('sel'));
      let hits = $$(`.cb[data-k="${CSS.escape(k)}"]`, body);
      if (!hits.length && k.includes('#')) hits = $$(`.cb[data-k="${CSS.escape(k.split('#')[0])}"]`, body);
      hits.forEach(h => h.classList.add('sel'));
      if (hits[0]) body.scrollTop = hits[0].offsetTop - body.offsetTop - 6;
    }
    const pb = $('.pane-base .pb');
    if (pb) { const v = $(`.v[data-k="${CSS.escape(k)}"]`, pb); if (v && (v.offsetTop < pb.scrollTop || v.offsetTop > pb.scrollTop + pb.clientHeight - 40)) pb.scrollTop = v.offsetTop - pb.offsetTop - 30; }
  };
}

/* ---------- commentators: helpers ---------- */
function covers5(key){ const sec = key.split('#')[0], vn = +key.split('#')[1]; return x => x.key === key || x.key === sec || (x.v1 && x.key.split('#')[0] === sec && +x.key.split('#')[1] <= vn && x.v1 >= vn); }
function transOf(k){
  const p = typeof pairOf === 'function' ? pairOf(k) : null; if (p && p !== k) return p;
  const strip = t => norm(t).replace(/\s*-?\s*תרגו[םמ](\s+עברי)?$/, '').trim();
  const base = strip(k.title);
  return childMetas(LIB.files[k.target] || k).find(x => x !== k && norm(x.title) !== norm(k.title) && strip(x.title) === base) || null;
}
const isTransName = k => /תרגום( עברי)?\s*$|\(עברית\)\s*$/.test(k.title || '');
function commList(f){ const kids = childMetas(f).slice().sort((a, c) => chronoKey(a) - chronoKey(c)); return kids.filter(k => !(isTransName(k) && kids.some(o => o !== k && transOf(o) === k))); }
function blockHtml(c, bl){ return bl.idx.map(i => render(c.E[i].html)).join('<br>'); }
function curComm(f){ const corp = corpusOf(f); S.dbl = S.dbl || {}; const list = commList(f); return list.find(k => norm(k.label) === S.dbl[corp]) || selectedKids(f).find(k => list.includes(k)) || list[0] || null; }
async function openWhoList(anchor, f, b, onPick){
  const u = b.units[ST.unit]; const key = ST.sel;
  const list = commList(f);
  const p = popAt(anchor, `<div style="min-width:260px"><div class="loading">בודק ${list.length} מפרשים…</div></div>`);
  const have = [];
  await pool(list, 5, async k => { try { const c = await loadBook(k.id); const m = mapOnto(c, b).get(u.val) || []; if (key ? m.some(covers5(key)) : m.length) have.push(k); } catch(e) {} });
  if (!p.isConnected) return;
  have.sort((a, c) => chronoKey(a) - chronoKey(c));
  const row = k => `<div data-who="${k.id}" style="padding:4px 6px;cursor:pointer;border-radius:5px"><span class="whoTag" style="--hue:${hueOf(k.label)}">${esc(k.label)}</span> <small style="color:var(--muted)">${dateBadge(k)}</small></div>`;
  const others = list.filter(k => !have.includes(k));
  p.innerHTML = `<div style="font-size:12px;color:var(--muted);margin-bottom:4px">${key ? 'מפרשים על ' + (key.includes('#') ? 'הפסוק' : 'המקום') + ' הזה' : 'מפרשים על הפרק'} (${have.length})</div>${have.map(row).join('') || '<div class="empty">אין</div>'}${others.length ? `<details style="margin-top:6px"><summary style="cursor:pointer;font-size:13px;color:var(--accent2)">שאר המפרשים (${others.length})</summary>${others.map(row).join('')}</details>` : ''}`;
  $$('[data-who]', p).forEach(d => { d.onmouseenter = () => d.style.background = 'var(--box)'; d.onmouseleave = () => d.style.background = ''; d.onclick = () => { closePops(); onPick(LIB.files[+d.dataset.who]); }; });
  p._place();
}

/* ---------- double pane view ---------- */
async function renderDbl(f, b, token){
  const content = $('#content'); const u = b.units[ST.unit];
  const corp = corpusOf(f);
  let cur = curComm(f);
  const pair = cur && transOf(cur);
  const g = S.globe || 'he';
  content.innerHTML = `<div class="dbl">
    <section class="pane pane-base"><div class="ph"><button class="phn" id="dblBook" title="בחירת פרק">${esc(f.title)} ${esc(u.title || '')} ▾</button><span class="grow"></span><button id="dblPrevU" title="הפרק הקודם">▲</button><button id="dblNextU" title="הפרק הבא">▼</button></div>
      <div class="pb" id="baseText">${renderBaseUnit(b, u)}</div></section>
    <section class="pane pane-comm"><div class="ph"><button class="phn" id="dblWho" data-popkeep title="בחירת מפרש">${cur ? `<span class="whoTag" style="--hue:${hueOf(cur.label)}">${esc(cur.label)}</span>` : 'בחרו מפרש'} ▾</button><span class="grow"></span>
      <button id="dblUp" title="הפירוש הקודם">▲</button><button id="dblDown" title="הפירוש הבא">▼</button>
      ${pair ? `<button id="dblGlobe" title="שפת התצוגה: ${g === 'he' ? 'עברית' : g === 'both' ? 'ערבית־יהודית מול עברית' : 'ערבית־יהודית'}">🌐</button>` : ''}
      ${cur ? `<button id="dblOpen" title="פתיחת הפירוש כספר">↗</button>` : ''}</div>
      <div class="pb" id="dblBody"><div class="loading">טוען…</div></div></section></div>`;
  $('#dblBook').onclick = () => openNavigator();
  $('#dblPrevU').onclick = () => stepUnit(-1); $('#dblNextU').onclick = () => stepUnit(1);
  wireBase(f, b, $('#baseText'));
  $('#dblWho').onclick = () => openWhoList($('#dblWho'), f, b, k => { S.dbl = S.dbl || {}; S.dbl[corp] = norm(k.label); save(); rerender(); });
  if ($('#dblGlobe')) $('#dblGlobe').onclick = () => { S.globe = g === 'he' ? 'both' : g === 'both' ? 'ja' : 'he'; save(); rerender(); };
  if ($('#dblOpen')) $('#dblOpen').onclick = () => openChildAt(cur.id, b);
  const step = d => { const cbs = $$('#dblBody .cb'); if (!cbs.length) return; let i = cbs.findIndex(x => x.classList.contains('sel')); i = i < 0 ? (d > 0 ? 0 : cbs.length - 1) : i + d; if (i < 0 || i >= cbs.length) { stepUnit(d); return; } selectKey(cbs[i].dataset.k, true, true); };
  $('#dblUp').onclick = () => step(-1); $('#dblDown').onclick = () => step(1);
  if (!cur) { $('#dblBody').innerHTML = '<div class="empty">אין מפרשים לספר זה</div>'; return; }
  let c, c2 = null;
  try { c = await loadBook(cur.id); if (pair && g !== 'he') c2 = await loadBook(pair.id); } catch(e) { $('#dblBody').innerHTML = '<div class="empty">שגיאה בקריאת הפירוש</div>'; return; }
  if (token !== ST.loadingToken) return;
  // which file is Hebrew and which is Judeo-Arabic
  let he = c, ja = c2;
  if (pair) {
    const pb = await loadBook(pair.id).catch(() => null);
    const sample = bk => bk ? stripTags(bk.E.slice(0, 60).map(e => e.html).join(' ')) : '';
    const curJA = isJA(sample(c)) && !isJA(sample(pb)) || (!isTransName(cur) && isTransName(pair));
    if (curJA) { ja = c; he = pb; } else { he = c; ja = pb; }
  }
  const blocks = bk => bk ? (mapOnto(bk, b).get(u.val) || []) : [];
  const vl = (bl) => bl.label ? `<span class="cbh5">${esc(bl.label)}</span>` : '';
  let html;
  if (pair && g === 'both' && he && ja) {
    const hb = new Map(blocks(he).map(x => [x.key, x])), jb = blocks(ja);
    const keys = [...new Set(jb.map(x => x.key).concat([...hb.keys()]))];
    const jm = new Map(jb.map(x => [x.key, x]));
    html = keys.map(k => `<div class="cb" data-k="${esc(k)}">${vl(jm.get(k) || hb.get(k))}<div class="ja2"><div>${jm.get(k) ? blockHtml(ja, jm.get(k)) : ''}</div><div>${hb.get(k) ? blockHtml(he, hb.get(k)) : ''}</div></div></div>`).join('');
  } else {
    const src = pair ? (g === 'ja' ? ja : he) : c;
    html = blocks(src).map(bl => `<div class="cb" data-k="${esc(bl.key)}">${vl(bl)}${blockHtml(src, bl)}</div>`).join('');
  }
  $('#dblBody').innerHTML = html || `<div class="empty">אין ל${esc(cur.label)} פירוש על ${esc(u.title || 'הפרק הזה')}</div>`;
  $$('#dblBody .cb').forEach(cb => cb.onclick = ev => { if (ev.target.closest('a.ref,sup')) return; selectKey(cb.dataset.k, true, true); });
  if (ST.sel) selectKey(ST.sel, false, true);
}

/* ---------- one commentator ---------- */
async function renderOne(f, b, token){
  const content = $('#content'); const u = b.units[ST.unit]; const corp = corpusOf(f);
  const cur = curComm(f);
  content.innerHTML = `<div class="one"><div class="ph" style="border:1px solid var(--line);border-radius:8px"><button class="phn" id="oneWho" data-popkeep>${cur ? `<span class="whoTag" style="--hue:${hueOf(cur.label)}">${esc(cur.label)}</span>` : 'בחרו מפרש'} ▾</button><span class="grow"></span><span style="color:var(--muted);font-size:14px">${esc(f.title)} ${esc(u.title || '')}</span></div><div id="oneBody"><div class="loading">טוען…</div></div></div>`;
  $('#oneWho').onclick = () => openWhoList($('#oneWho'), f, b, k => { S.dbl = S.dbl || {}; S.dbl[corp] = norm(k.label); save(); rerender(); });
  if (!cur) { $('#oneBody').innerHTML = '<div class="empty">אין מפרשים לספר זה</div>'; return; }
  let c; try { c = await loadBook(cur.id); } catch(e) { $('#oneBody').innerHTML = '<div class="empty">שגיאה בקריאת הפירוש</div>'; return; }
  if (token !== ST.loadingToken) return;
  const m = mapOnto(c, b).get(u.val) || [];
  const byKey = new Map(); for (const bl of m) { if (!byKey.has(bl.key)) byKey.set(bl.key, []); byKey.get(bl.key).push(bl); }
  const rows = []; const used = new Set();
  const secBl = m.filter(bl => !bl.key.includes('#')); if (secBl.length) { rows.push(`<div class="orow"><div class="oc">${secBl.map(bl => `<div class="cb" data-k="${esc(bl.key)}">${blockHtml(c, bl)}</div>`).join('')}</div></div>`); secBl.forEach(x => used.add(x)); }
  for (let i = u.start; i < u.end; i++) {
    const e = b.E[i]; if (e.h) continue;
    const key = lineKey(b, e); if (!key) continue;
    const mine = m.filter(bl => !used.has(bl) && covers5(key)(bl) && bl.key.includes('#'));
    mine.forEach(x => used.add(x));
    rows.push(`<div class="orow"><div class="ov v" data-k="${esc(key)}" data-i="${i}">(${heb(e.ord)}) ${render(e.html, { hl: ST.hl })}</div>${mine.length ? `<div class="oc">${mine.map(bl => `<div class="cb" data-k="${esc(bl.key)}">${blockHtml(c, bl)}</div>`).join('')}</div>` : ''}</div>`);
  }
  $('#oneBody').innerHTML = rows.join('') || '<div class="empty">אין טקסט</div>';
  wireBase(f, b, $('#oneBody'));
  if (ST.sel) selectKey(ST.sel, false, true);
}

/* ---------- Mikraot Gedolot: chooser on the commentator's name, "add commentators" ---------- */
function openCommChooser(anchor, f){
  const corp = corpusOf(f);
  const list = commList(f);
  const sel = () => new Set(S.sel[corp] || defaultSel(f));
  const tg = (k, t) => `<label><input type="checkbox" data-gs="${k}" ${S[k] ? 'checked' : ''}> ${t}</label>`;
  const p = popAt(anchor, `<div class="cmz"><div class="cmh"><b>בחרו פרשנים</b></div>
    <div class="cols">${list.map(k => `<label><input type="checkbox" value="${esc(norm(k.label))}" ${sel().has(norm(k.label)) ? 'checked' : ''}> ${esc(k.label)}</label>`).join('')}</div>
    <div class="btns"><button class="pbtn" id="cmzAll">בחר הכל</button><button class="pbtn" id="cmzNone">הסר הכל</button></div>
    <div class="gen"><h4>הגדרות כלליות</h4>${tg('expandAll', 'הרחב הכל')}${tg('nikud', 'ניקוד')}${tg('teamim', 'טעמים')}${tg('hashem', 'כינוי לשמות ה׳ בפסוקים')}${tg('rashi', 'גופן רש״י')}<label><input type="checkbox" data-gs="fnShow" ${!S.fnHide ? 'checked' : ''}> הערות שוליים</label></div></div>`, 'cmzpop');
  let t = null;
  const apply = () => { clearTimeout(t); t = setTimeout(() => rerender(), 350); };
  const syncSel = () => { const on = $$('.cols input', p).filter(c => c.checked).map(c => c.value); const old = (S.sel[corp] || []).filter(x => on.includes(x)); for (const x of on) if (!old.includes(x)) old.push(x); S.sel[corp] = old; save(); apply(); };
  $$('.cols input', p).forEach(c => c.onchange = syncSel);
  $('#cmzAll').onclick = () => { $$('.cols input', p).forEach(c => c.checked = true); syncSel(); };
  $('#cmzNone').onclick = () => { $$('.cols input', p).forEach(c => c.checked = false); syncSel(); };
  $$('[data-gs]', p).forEach(c => c.onchange = () => { const k = c.dataset.gs; if (k === 'fnShow') { S.fnHide = !c.checked; save(); applySettings(); return; } S[k] = c.checked; save(); applySettings(); if (k !== 'rashi') apply(); });
}
openCommPicker = function(f){ openCommChooser($('#bComms') && $('#bComms').offsetParent ? $('#bComms') : null, f); };
function addCommsBox(f, b){
  const corp = corpusOf(f);
  const selN = new Set(S.sel[corp] || []);
  const rest = commList(f).filter(k => !selN.has(norm(k.label)));
  if (!rest.length) return '';
  return `<button class="addbtn" id="addC5">＋ הוספת מפרשים (${rest.length})</button><div class="addc" id="addCbox" style="display:none">${rest.map(k => `<span class="chip5" data-add="${esc(norm(k.label))}" style="--hue:${hueOf(k.label)}">${esc(k.label)}</span>`).join('')} <span class="chip5" data-add="*" style="--hue:40">הכל</span></div>`;
}
function wireAddComms(f){
  const corp = corpusOf(f);
  if (!$('#addC5')) return;
  $('#addC5').onclick = () => { const x = $('#addCbox'); x.style.display = x.style.display === 'none' ? '' : 'none'; };
  $$('#addCbox [data-add]').forEach(ch => ch.onclick = () => {
    S.sel[corp] = S.sel[corp] || selectedKids(f).map(k => norm(k.label));
    if (ch.dataset.add === '*') S.sel[corp] = [...new Set(S.sel[corp].concat(commList(f).map(k => norm(k.label))))];
    else if (!S.sel[corp].includes(ch.dataset.add)) S.sel[corp].push(ch.dataset.add);
    save(); rerender();
  });
}
{
  const rmg0 = renderMG;
  renderMG = async function(f, b, token){
    if (ST.mode === 'dbl') return renderDbl(f, b, token);
    if (ST.mode === 'one') return renderOne(f, b, token);
    await rmg0(f, b, token);
    if (token !== ST.loadingToken || ST.mode !== 'mg') return;
    $$('#content .box').forEach(box => {
      const cid = +box.dataset.cid; const k = LIB.files[cid]; const nm = $('.nm', box); if (!nm || !k) return;
      nm.innerHTML = `<span class="whoTag" style="--hue:${hueOf(k.label)}">${esc(k.label)} ▾</span> ${dateBadge(k)}`;
      nm.setAttribute('data-popkeep', '');
      nm.onclick = e => { e.stopPropagation(); openCommChooser(nm, f); };
      const h = $('.boxh', box);
      if (h && !h.querySelector('[data-act=min5]')) { const mn = document.createElement('button'); mn.dataset.act = 'min5'; mn.title = 'מזער'; mn.textContent = '—'; mn.onclick = () => box.classList.toggle('min'); h.insertBefore(mn, h.querySelector('[data-act=full]')); }
      if (S.expandAll) box.classList.add('full');
    });
    const mg = $('#content .mg') || $('#content .notice');
    if (mg) { mg.insertAdjacentHTML('afterend', addCommsBox(f, b)); wireAddComms(f); }
  };
  const rmgv0 = renderMGV;
  renderMGV = async function(f, b, token){
    await rmgv0(f, b, token);
    if (token !== ST.loadingToken) return;
    $$('#content .cbox .tag').forEach(tag => { tag.style.cursor = 'pointer'; tag.setAttribute('data-popkeep', ''); tag.title = 'בחירת מפרשים'; tag.onclick = e => { e.stopPropagation(); openCommChooser(tag, f); }; });
  };
}

/* ---------- footnotes at the bottom of every text, with their own scrolling ---------- */
let FN5 = 0;
function fnPanes(root){
  document.body.classList.add('fnpanes');
  const targets = $$('.boxb, .cboxb, #dblBody, .pane-base .pb, #baseText, .plain, #oneBody', root || document);
  for (const t of targets) {
    if (t.dataset.fn5) continue;
    if (t.matches('#baseText') && t.closest('.pane')) continue;
    if (targets.some(o => o !== t && o.contains(t) && !o.matches('#baseText'))) continue;
    const fns = $$('i.footnote', t); if (!fns.length) continue;
    t.dataset.fn5 = 1;
    const pane = document.createElement('div'); pane.className = 'fnpane';
    fns.forEach((fn, i) => {
      const id = 'fn5_' + (++FN5);
      const mk = fn.previousElementSibling && fn.previousElementSibling.matches('sup.footnote-marker') ? fn.previousElementSibling : null;
      if (mk) mk.dataset.fn5 = id;
      pane.insertAdjacentHTML('beforeend', `<div class="fni" id="${id}"><b>${esc(mk ? mk.textContent : String(i + 1))}</b>${fn.innerHTML}</div>`);
    });
    if (t.matches('.plain') && t.parentNode && t.parentNode.id === 'content') { pane.classList.add('sticky'); t.parentNode.appendChild(pane); }
    else t.after(pane);
  }
}
window.addEventListener('click', e => {
  const mk = e.target.closest && e.target.closest('sup.footnote-marker[data-fn5]'); if (!mk) return;
  const it = document.getElementById(mk.dataset.fn5); if (!it) return;
  e.stopPropagation(); e.preventDefault();
  const pane = it.parentNode; pane.scrollTop = it.offsetTop - pane.offsetTop - 4;
  $$('.fni.flash').forEach(x => x.classList.remove('flash')); it.classList.add('flash'); setTimeout(() => it.classList.remove('flash'), 1800);
}, true);
{
  const ftb0 = footnotesToBottom;
  footnotesToBottom = function(root){ if (S.fnMode === 'pane' || !S.fnMode) { fnPanes(root); return; } ftb0(root); };
  const as0 = applySettings;
  applySettings = function(){ as0(); document.body.classList.toggle('fnhide', !!S.fnHide); };
}
// the footnotes toggle in the book bar
{
  const rb1 = renderBar;
  renderBar = function(f, b, hasMG){
    rb1(f, b, hasMG);
    const grp = $('#bMore5') && $('#bMore5').parentNode; if (!grp) return;
    const anyFn = unitMarks(b).fn || (f.children || []).length;
    if (!anyFn) return;
    const bt = document.createElement('button'); bt.className = 'bt tg' + (S.fnHide ? ' off' : ''); bt.id = 'bFn5';
    bt.textContent = S.fnHide ? 'הצגת הערות' : 'הסתרת הערות'; bt.title = 'הערות שוליים';
    bt.onclick = () => { S.fnHide = !S.fnHide; save(); applySettings(); bt.textContent = S.fnHide ? 'הצגת הערות' : 'הסתרת הערות'; bt.classList.toggle('off', !!S.fnHide); };
    grp.insertBefore(bt, grp.querySelector('.modes5') || $('#bMore5'));
  };
}

/* ---------- selecting text opens a small menu (like Al HaTorah) ---------- */
document.addEventListener('mouseup', ev => {
  if (ev.button !== 0 || S.selMenu === false) return;
  if (ev.target.closest('#ctx,.okpop,#panel,input,textarea,select,button,#bar')) return;
  if (!ev.target.closest('#view')) return;
  clearTimeout(K5.selTimer);
  K5.selTimer = setTimeout(() => {
    const si = selInfo(); if (!si || si.text.length < 2) return;
    const sel = window.getSelection(); if (!sel.rangeCount) return;
    const r = sel.getRangeAt(0).getBoundingClientRect();
    showCtx(r.left, r.bottom + 6, si);
    const m = $('#ctx'); m.classList.add('selmenu'); K5.lastSi = si;
    m.innerHTML = `<a data-a="copyword">📋 העתק לוורד</a><a data-a="copybib">🎓 העתק עם מידע ביבליוגרפי מלא</a><a data-a="copytitle">📌 העתק עם כותרת</a><hr><a data-a="hlall">🖍 הדגש את כל המופעים</a>${ST.bookId != null && corpOfFile(LIB.files[ST.bookId]) === 'tanakh' ? '<a data-a="conc">📖 קונקורדנציה</a>' : ''}<a data-a="dict">📚 מילון</a><a data-a="search">🔍 חיפוש בכל הספרייה</a>`;
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(6, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 6)) + 'px';
    m.style.top = (r.bottom + h + 10 > innerHeight ? Math.max(6, r.top - h - 6) : r.bottom + 6) + 'px';
  }, 30);
});
document.addEventListener('contextmenu', () => { const m = $('#ctx'); if (m) m.classList.remove('selmenu'); }, true);
$('#ctx').addEventListener('click', async ev => {
  const a = ev.target.closest('[data-a]'); if (!a || a.dataset.a !== 'copytitle') return;
  ev.stopPropagation(); $('#ctx').style.display = 'none';
  const si = K5.lastSi; if (!si) return;
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null; const b = f && CACHE.get(f.id);
  let title = f ? f.title : '';
  if (f && b) {
    let idx = si.i != null ? si.i : (si.k ? b.E.findIndex(x => !x.h && lineKey(b, x) === si.k) : b.units[ST.unit].start); if (idx < 0) idx = b.units[ST.unit].start;
    const box = si.cid != null ? LIB.files[si.cid] : null;
    title = (box ? box.label + ' ' : '') + citeOf(f, b, idx);
  }
  const html = `<div dir="rtl" style="font-family:David,'Times New Roman';font-size:14pt"><b>${esc(title)}</b><br>${esc(si.text)}</div>`;
  try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([title + '\n' + si.text], { type: 'text/plain' }) })]); }
  catch(e) { await navigator.clipboard.writeText(title + '\n' + si.text); }
  toast('הועתק עם כותרת');
}, true);

/* ---------- settings menu, search window explanation, wiping the program's library ---------- */
function openSettings5(){
  const body = openPanel('הגדרות', `<div class="setm">
    <button data-s="view"><b>Aא תצוגה</b><small>גופן, גודל, ערכת צבעים, ניקוד וטעמים, הערות שוליים</small></button>
    <button data-s="lib"><b>📁 תיקיות הספרייה</b><small>המאגר הקבוע, תיקיות נוספות, סריקה מחדש, אינדקס</small></button>
    <button data-s="add"><b>➕ הוספת ספרים</b><small>Word, PDF או טקסט – גם בגרירה לחלון</small></button>
    <button data-s="links"><b>🔗 קישורים בין ספרים</b><small>ניהול פירושים ותרגומים שמקושרים לספרים</small></button>
    <button data-s="bm"><b>🔖 סימניות והיסטוריה</b><small>מקומות שמורים והערות אישיות</small></button>
    ${DESK ? `<button data-s="files"><b>🔎 חיפוש בקובצי Word ו־PDF</b><small>חלון החיפוש המלא בכל הקבצים שבתיקיות</small></button>` : ''}
    <button data-s="site"><b>🌐 אתר אהלי קדם</b><small>aholeikedem.org</small></button>
    <button data-s="help"><b>⌨ קיצורי מקלדת</b><small>כל הקיצורים במקום אחד</small></button>
    <button data-s="wipe" class="danger"><b>🗑 מחיקת האינדקס והספרים מהתוכנה</b><small>הקבצים במחשב לא נמחקים ולא משתנים</small></button>
  </div>`);
  const acts = { view: openView, lib: openLibSettings, add: () => openAddBooks(), links: () => (typeof openOtzPanel === 'function' ? openOtzPanel() : openLinks()), bm: openBookmarks, files: () => deskSearchWindow(), site: () => { closePanel(); okOpenUrl(SITE); }, help: openHelp, wipe: wipeLibrary };
  $$('[data-s]', body).forEach(b => b.onclick = () => acts[b.dataset.s]());
}
async function wipeLibrary(){
  const body = openPanel('מחיקת האינדקס והספרים מהתוכנה', `<div class="notice">הפעולה מוחקת מתוך התוכנה בלבד:
    <ul><li>את האינדקס (של החיפוש בספרייה ושל החיפוש בקבצים)</li><li>את רשימת הספרים והתיקיות שבתוכנה, וטקסטים מומרים שנשמרו</li><li>ספרים שהוספתם לתוכנה בכפתור "הוספת ספרים" (עותקים פנימיים)</li></ul>
    <b>הקבצים שבמחשב שלך לא נמחקים, לא מוזזים ולא משתנים.</b> סימניות, הערות אישיות והגדרות התצוגה נשמרים.<br>
    אחרי המחיקה התוכנה תיפתח בלי ספרים. כדי להחזיר אותם: ⚙ הגדרות ← תיקיות הספרייה ← המאגר הקבוע.</div>
    <label class="chk"><input type="checkbox" id="wpOk"> הבנתי, למחוק מהתוכנה</label>
    <div class="row"><button class="pbtn pri" id="wpGo" disabled>מחיקה</button><button class="pbtn" id="wpNo">ביטול</button></div>`);
  $('#wpOk').onchange = e => $('#wpGo').disabled = !e.target.checked;
  $('#wpNo').onclick = closePanel;
  $('#wpGo').onclick = async () => {
    $('#wpGo').disabled = true; $('#wpGo').textContent = 'מוחק…';
    try { if (typeof WATCH !== 'undefined' && WATCH.timer) { clearInterval(WATCH.timer); WATCH.timer = null; } } catch(e) {}
    try { if (typeof FX !== 'undefined' && FX.timer) { clearInterval(FX.timer); FX.timer = null; } } catch(e) {}
    for (const st of ['idx', 'bloom', 'conv', 'files']) await IDB.clear(st);
    for (const k of ['titles', 'roots', 'fixed', 'otzLinks', 'otzPairs', 'meta', 'index', 'idxMeta']) { try { await IDB.del('kv', k); } catch(e) {} }
    try { await IDB.clear('kv'); } catch(e) {}
    if (DESK) { try { await DESK.call('wipe', {}); } catch(e) { console.warn(e); } DESK.store.set('fixedBak', DESK.store.get('fixed') || {}); DESK.store.set('extraBak', DESK.store.get('extra') || []); DESK.store.set('fixed', {}); DESK.store.set('extra', []); DESK.store.set('cleared', true); }
    S.lastPlace = null; S.tabs = null; save();
    LIB.roots = []; LIB.files = []; LIB.byPath = new Map(); CACHE.clear();
    if (typeof INDEX !== 'undefined') { INDEX.ready = false; INDEX.blooms && INDEX.blooms.clear && INDEX.blooms.clear(); }
    closePanel(); toast('האינדקס והספרים נמחקו מהתוכנה. הקבצים במחשב לא נגעו.', 6000);
    setTimeout(() => location.reload(), 900);
  };
}
if (DESK) {
  const fl0 = fxLoad;
  fxLoad = async function(){
    if (!DESK.store.get('cleared')) return fl0();
    const saved = DESK.store.get('fixed') || {}; FX.handles = {};
    for (const s of FIXED) { const p = saved[s.key]; if (!p) continue; try { const st = await DESK.call('fs_stat', { path: p }); if (st.exists) FX.handles[s.key] = st.kind === 'file' ? new DESK.DFileHandle(p, null, st.size, st.mtime) : new DESK.DDirHandle(p); } catch(e) {} }
    return FX.handles;
  };
  const fs0 = fxSetup;
  fxSetup = function(){
    fs0();
    if (!DESK.store.get('cleared') || $('#fxRestore')) return;
    const w = $('#welcome'); if (!w) return;
    w.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:10px"><button class="big sec" id="fxRestore">↺ החזרת כל המיקומים הקבועים</button></div>`);
    $('#fxRestore').onclick = async () => { DESK.store.set('cleared', false); DESK.store.set('fixed', DESK.store.get('fixedBak') || {}); DESK.store.set('extra', DESK.store.get('extraBak') || []); await fxLoad(); fxSetup(); };
  };
  const fsv0 = fxSave;
  fxSave = async function(){ await fsv0(); if (Object.keys(FX.handles).length) { DESK.store.set('cleared', false); const o = {}; for (const k in FX.handles) o[k] = FX.handles[k].path; DESK.store.set('fixed', o); } };
}
drawRail = function(){
  const items = [['home', '🏠', 'בית', () => go({})], ['nav', '🧭', 'בחירת טקסט', () => openNavigator()], ['lib', '📚', 'ספרייה', () => go({ libpage: 1 })], ['find', '🔎', 'איתור', () => go({ find: 1 })], ['read', '📖', 'עיון', () => { const t = S.lastPlace; t && LIB.byPath.get(t.p) ? go(t) : go({ libpage: 1 }); }], ['bm', '🔖', 'סימניות', () => openBookmarks()], ['nb', '📓', 'מחברת', () => openNotebook()], ['ed', '✍', 'מהדורה', () => go({ editor: 1 })], ['study', '📅', 'לימוד', () => openStudy()], ['tools', '🧮', 'כלים', () => openTools()], ['guide', '❔', 'מדריך', () => go({ guide: 1 })], ['set', '⚙', 'הגדרות', () => openSettings5()]];
  $('#rail').innerHTML = items.map(([k, ic, t]) => `<a data-r="${k}" title="${t}"><span>${ic}</span>${t}</a>`).join('');
  $$('#rail a').forEach((a, i) => a.onclick = items[i][3]);
};
// one search button (top bar); the files search is offered on the search page
{
  const rsp0 = renderSearchPage;
  renderSearchPage = function(run){
    rsp0(run);
    if (!DESK || $('#fs5')) return;
    const v = $('#view').firstElementChild; if (!v) return;
    v.insertAdjacentHTML('afterbegin', `<div class="notice" id="fs5" style="display:flex;align-items:center;gap:10px">החיפוש כאן הוא בספרי הספרייה. לחיפוש מלא בתוך כל קובצי ה־Word וה־PDF שבתיקיות (גם קבצים שאינם ספרים, כולל סריקות):<button class="pbtn pri" id="fs5b">🔎 חיפוש בקבצים</button></div>`);
    $('#fs5b').onclick = () => deskSearchWindow();
  };
}
$('#bSearch').textContent = '🔍 חיפוש';
$('#bNavTop').textContent = '🧭 בחירת טקסט';
$('#bNavTop').onclick = () => openNavigator();
window.addEventListener('hashchange', closePops);
openView = (function(ov){ return function(){ ov(); const sel = $('#panelbody [data-s="fnMode"]'); if (sel && !sel.querySelector('option[value=pane]')) { sel.insertAdjacentHTML('afterbegin', `<option value="pane" ${S.fnMode === 'pane' ? 'selected' : ''}>בתחתית כל טקסט, עם גלילה נפרדת (כמו על התורה)</option>`); if (S.fnMode === 'pane') sel.value = 'pane'; } }; })(openView);
