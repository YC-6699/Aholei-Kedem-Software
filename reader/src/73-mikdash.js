/* =====================================================================
   מודל בית המקדש – a tool of כלים: a 3D model of the Temple (the altar, the heichal, the beit hamoked…),
   ONE self-contained page (the model, three.js and its own controls), shown in a tab of its own (#mikdash=1)
   inside a frame that stays alive while its tab exists.
   The model is not part of the program: it is downloaded only when the user turns the tool on (it is off
   at first), and it is published APART from the program (app.json → mikdashManifest), so a new version of
   the model comes at once, without a new version of the program: it is checked whenever the tool is opened,
   at the start of the program, and by the button "בדיקת עדכון". The download, the check of the file and
   keeping the version are the engine's (crates/okcore/src/mikdash.rs); the old model stays in use until
   the new one is downloaded and checked.
   S.mikdashSeen = the tool was offered once (it starts off); S.mikdashAuto === false = no automatic checks.
   ===================================================================== */
const MK = { frame: null, st: null, poll: 0, shown: '', checking: false };
const MK_NAME = 'מודל בית המקדש';
ICONS.cube = '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>';

if (DESK) {
  // off until the user turns it on: nothing is downloaded before that
  if (!S.mikdashSeen) { S.mikdashSeen = 1; if (!S.toolsOff.includes('mikdash')) S.toolsOff.push('mikdash'); save(); }

  const st = document.createElement('style');
  st.textContent = `body.mikdash #main{position:relative;overflow:hidden}body.mikdash #view{display:none}
#mkFrame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#d9cfc0}
#mkMsg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:var(--bg)}
#mkMsg>div{max-width:440px;text-align:center;display:grid;gap:14px;justify-items:center;color:var(--ink)}
#mkMsg b{font-size:20px;color:var(--brand)}#mkMsg p{margin:0;color:var(--muted);line-height:1.6}
#mkMsg .pkbar{width:280px}
#mkNew{position:absolute;bottom:14px;left:14px;display:flex;gap:10px;align-items:center;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px 12px;box-shadow:0 4px 16px rgba(0,0,0,.18);font-size:13.5px}
#mkNew[hidden]{display:none}
.mkinfo{display:grid;gap:4px;width:100%}.mkinfo small{color:var(--muted)}`;
  document.head.appendChild(st);

  const mkPct = b => b && b.total ? Math.floor(100 * b.done / b.total) + '%' : (b ? fmtSize(b.done) : '');
  const mkUrl = p => DESK.T ? DESK.T.convertFileSrc(p) : '/file?path=' + encodeURIComponent(p);
  async function mkStatus(){ try { MK.st = await DESK.call('mikdash_status', {}); } catch(e) { MK.st = { error: String(e.message || e) }; } return MK.st; }

  // a download under way is watched (only then: no timer while nothing waits)
  function mkWatch(){
    if (MK.poll) return;
    const step = async () => {
      const s = await mkStatus();
      MK.poll = s.busy ? setTimeout(step, 1000) : 0;
      mkDraw();
      if (!s.busy) MK.checking = false;
    };
    MK.poll = setTimeout(step, 600);
  }
  // reads the manifest and downloads a newer model; `loud`: the user asked, so the answer is said
  async function mkCheck(loud){
    let r;
    try { r = MK.st = await DESK.call('mikdash_check', { url: localStorage['ok-desk-mikdashManifest'] || '' }); }
    catch(e) { await mkStatus(); mkDraw(); if (loud) toast('בדיקת העדכון נכשלה: ' + (e.message || e), 6000); return; }
    if (r.busy) { MK.checking = true; mkWatch(); if (loud) toast('מוריד את הגרסה החדשה של המודל…', 3000); }
    else if (loud) toast(r.installed ? 'המודל מעודכן' + (r.installed.version != null ? ` (גרסה ${r.installed.version})` : '') : 'המודל לא הורד');
    mkDraw();
  }

  /* ---------- the tab ---------- */
  const mkTabIdx = () => (S.tabs || []).findIndex(t => t && t.params && t.params.mikdash);
  function mkOpen(){
    const i = mkTabIdx();
    if (i >= 0) { S.tabIdx = i; save(); ST.hl = null; go(S.tabs[i].params); }
    else if (Object.keys(parseHash()).length) openInNewTab({ mikdash: 1 }); else go({ mikdash: 1 });
    if (S.mikdashAuto !== false) mkCheck(false);
  }
  function mkShow(){
    ST.bookId = null; markTree();
    document.body.classList.remove('fpv');
    $('#view').innerHTML = '';
    mkStatus().then(mkDraw);
    mkSync();
    setTimeout(syncTab, 0);
  }
  // what the tab shows: the model, or why it is not there yet
  function mkDraw(){
    if (document.body.classList.contains('set-open') && SETW.cur === 'tool-mikdash') setRedraw();
    if (!parseHash().mikdash && !MK.frame) return;
    const s = MK.st || {}, inst = s.installed;
    let msg = $('#mkMsg');
    if (inst && inst.path) {
      if (msg) msg.remove();
      if (!MK.frame) {
        const f = document.createElement('iframe');
        f.id = 'mkFrame'; f.title = MK_NAME;
        f.setAttribute('sandbox', 'allow-scripts allow-downloads allow-pointer-lock');
        f.setAttribute('allow', 'fullscreen');
        $('#main').appendChild(f); MK.frame = f;
      }
      if (!MK.shown) { MK.frame.src = mkUrl(inst.path); MK.shown = inst.path; }
      // a newer version arrived while the model is shown: it replaces it only when the user says
      let n = $('#mkNew');
      if (MK.shown !== inst.path) {
        if (!n) { n = document.createElement('div'); n.id = 'mkNew'; $('#main').appendChild(n); }
        n.hidden = false;
        n.innerHTML = `<span>גרסה חדשה של המודל הורדה${inst.version != null ? ` (גרסה ${esc(String(inst.version))})` : ''}</span><button class="setbtn pri" id="mkLoad">הצגה</button>`;
        $('#mkLoad', n).onclick = () => { MK.shown = inst.path; MK.frame.src = mkUrl(inst.path); n.hidden = true; };
      } else if (n) n.hidden = true;
      mkSync();
      return;
    }
    if (!parseHash().mikdash) return;
    if (!msg) { msg = document.createElement('div'); msg.id = 'mkMsg'; $('#main').appendChild(msg); }
    const busy = s.busy;
    msg.innerHTML = `<div>${ICON('cube')}<b>${MK_NAME}</b>`
      + (busy ? `<p>מוריד את המודל…</p><div class="pkbar"><div class="pkfill" style="width:${busy.total ? Math.round(100 * busy.done / busy.total) : 0}%"></div><span>${mkPct(busy)}</span></div>`
        : `<p>${s.error ? 'המודל לא הורד: ' + esc(s.error) : 'המודל עוד לא הורד למחשב.'}</p><button class="setbtn pri" id="mkGet">הורדת המודל</button>`)
      + '</div>';
    const g = $('#mkGet', msg); if (g) g.onclick = () => mkCheck(true);
  }
  // the frame is shown only in its own tab; when that tab is closed, it goes
  function mkSync(){
    const on = !!parseHash().mikdash;
    document.body.classList.toggle('mikdash', on);
    for (const id of ['#mkMsg', '#mkNew']) { const el = $(id); if (el && !on) el.remove(); }
    if (!MK.frame) return;
    MK.frame.style.display = on ? '' : 'none';
    if (on) { try { MK.frame.contentWindow.focus(); } catch(e) {} return; }
    if (mkTabIdx() < 0) { MK.frame.remove(); MK.frame = null; MK.shown = ''; }
  }
  {
    const rh = renderHome;
    renderHome = function(msg){
      if (parseHash().mikdash) return mkShow();
      mkSync();
      return rh(msg);
    };
    window.addEventListener('hashchange', mkSync);
    const rt = route;
    route = async function(){ if (!parseHash().mikdash) mkSync(); return rt.apply(this, arguments); };
    const np = navPlain;
    navPlain = function(){ np(); if (parseHash().mikdash) $('#crumbs2').innerHTML = `<span class="crhere">${esc(MK_NAME)}</span>`; };
    const sy = syncTab;
    syncTab = function(){
      sy();
      const t = S.tabs && S.tabs[S.tabIdx];
      if (t && parseHash().mikdash && t.title !== MK_NAME) { t.title = MK_NAME; save(); drawTabs(); }
    };
    const dt = drawTabs;
    drawTabs = function(){
      for (const t of S.tabs || []) if (t && t.params && t.params.mikdash && t.title !== MK_NAME) t.title = MK_NAME;
      const r = dt.apply(this, arguments);
      if (MK.frame && mkTabIdx() < 0) mkSync();
      return r;
    };
  }

  // turned on in the settings: the model is downloaded at once; turned off: it stays (removal is a button)
  {
    const ts = TOOLS.set.bind(TOOLS);
    TOOLS.set = function(id, on){
      ts(id, on);
      if (id === 'mikdash' && on) mkStatus().then(s => { if (!s.installed && !s.busy) mkCheck(false); });
    };
  }
  // at the start of the program, when the tool is on: a newer model is downloaded quietly
  setTimeout(() => { if (TOOLS.on('mikdash') && S.mikdashAuto !== false) mkCheck(false); }, 20000);

  /* ---------- the settings (הגדרות ← כלים ← מודל בית המקדש) ---------- */
  async function mkRemove(){
    if (!(await okConfirm('להסיר את המודל מהמחשב? אפשר להוריד אותו שוב בכל עת.', { ok: 'הסרה', danger: true }))) return;
    if (MK.frame) { MK.frame.remove(); MK.frame = null; MK.shown = ''; }
    await DESK.call('mikdash_remove', {}).catch(() => {});
    await mkStatus(); mkDraw(); setRedraw(); toast('המודל הוסר מהמחשב');
  }
  function mkInfoRow(){
    return { kind: 'html', t: 'המודל במחשב', d: '', kw: 'גרסה עדכון',
      html: () => {
        if (!MK.st) { mkStatus().then(() => { if (document.body.classList.contains('set-open')) setRedraw(); }); return '<span class="setmuted">בודק…</span>'; }
        const s = MK.st, i = s.installed;
        const busy = s.busy ? `<small>מוריד גרסה חדשה… ${mkPct(s.busy)}</small>` : '';
        const err = s.error ? `<small>הבדיקה האחרונה נכשלה: ${esc(s.error)}</small>` : '';
        if (!i) return `<div class="mkinfo"><span>${s.busy ? 'מוריד את המודל' : 'המודל עוד לא הורד'}</span>${busy}${err}</div>`;
        return `<div class="mkinfo"><span>${i.version != null ? 'גרסה ' + esc(String(i.version)) : 'מותקן'}${i.date ? ' · ' + esc(String(i.date)) : ''}${i.size ? ' · ' + fmtSize(i.size) : ''}</span>`
          + (i.notes ? `<small>${esc(String(i.notes))}</small>` : '') + busy + err + '</div>';
      } };
  }
  function mkSettingsGroups(){
    return [
      { name: 'המודל', rows: [
        mkInfoRow(),
        act('בדיקת עדכון', 'המודל מתעדכן בנפרד מהתוכנה: גרסה חדשה שלו מורדת מיד, בלי לחכות לגרסה חדשה של התוכנה', 'בדיקה עכשיו', () => mkCheck(true), { pri: true }),
        { kind: 'toggle', k: 'mikdashAuto', t: 'בדיקת עדכון אוטומטית', d: 'בפתיחת התוכנה ובכל פתיחה של הכלי', on: () => S.mikdashAuto !== false, set: v => { S.mikdashAuto = v; } },
        act('הסרת המודל מהמחשב', 'הקובץ נמחק מהמחשב. אפשר להוריד אותו שוב בכל עת', 'הסרה', mkRemove),
      ] },
      { name: 'אודות', rows: [{ kind: 'html', t: '', d: '', wideRow: true,
        html: () => '<span class="setmuted">מודל תלת־ממדי של בית המקדש להמחשה בשיעור: המזבח, ההיכל ובית המוקד, לפי הרמב"ם בהלכות בית הבחירה. סיבוב בגרירה, קירוב בגלגלת, הזזה בגרירה בלחצן הימני. הלוח שבצד בוחר מבטים, ומציג או מסתיר חלקים.</span>' }] },
    ];
  }

  TOOLS.add({ id: 'mikdash', icon: 'cube', name: MK_NAME, about: 'מודל תלת־ממדי: המזבח, ההיכל ובית המוקד', open: mkOpen, settings: mkSettingsGroups });
}
