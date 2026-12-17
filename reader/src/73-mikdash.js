/* =====================================================================
   מודל בית המקדש – a tool of כלים: 3D models of the Temple, each ONE self-contained page (the model,
   three.js and its own controls), shown in a tab of its own (#mikdash=1) inside a frame that stays alive
   while its tab exists. The models are listed in app.json → mikdashModels: the program's own (the altar,
   the heichal, the beit hamoked) and Yoni Meir's (both Temples, downloaded from its authors' own place,
   exactly as they publish it). With more than one model in use, a row at the top of the tab chooses.
   No model is part of the program: one is downloaded only when the tool is on and that model is in use
   (S.mikdashOff = the models not in use), and each is published APART from the program, so a new version
   comes at once, without a new version of the program: it is checked whenever the tool is opened, at the
   start of the program, and by the button "בדיקה עכשיו". The download, the check of the file and keeping
   the version are the engine's (crates/okcore/src/mikdash.rs); the old model stays in use until the new
   one is downloaded and checked.
   S.mikdashSeen = the tool was offered once (it starts off); S.mikdashAuto === false = no automatic checks;
   S.mikdashCur = the model the tab shows. localStorage['ok-desk-mikdashSource'] = {id: another source}, for tests.
   ===================================================================== */
const MK = { frame: null, st: null, poll: 0, shown: null, checking: false, asking: false, res: {} };
const MK_NAME = 'מודל בית המקדש';
ICONS.cube = '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>';

if (DESK) {
  // off until the user turns it on: nothing is downloaded before that
  if (!S.mikdashSeen) { S.mikdashSeen = 1; if (!S.toolsOff.includes('mikdash')) S.toolsOff.push('mikdash'); save(); }
  if (!Array.isArray(S.mikdashOff)) S.mikdashOff = [];

  const mkStyle = document.createElement('style');
  mkStyle.textContent = `body.mikdash #main{position:relative;overflow:hidden}body.mikdash #view{display:none}
body.mikdash{--mkTop:0px}body.mkbar #navrow>.grow{display:none}
#mkBar{flex:1;min-width:0;display:flex;align-items:center;gap:6px;margin-inline-start:14px;font-size:13.5px}
#mkBar button{flex:none;border:1px solid var(--line);background:var(--paper);color:var(--ink);border-radius:8px;padding:3px 11px;cursor:pointer;font:inherit}
#mkBar button.on{background:var(--brandSoft);border-color:var(--brand);color:var(--brand);font-weight:600}
#mkBar small{min-width:0;margin-inline-start:auto;padding-inline-start:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mkFrame{position:absolute;inset:var(--mkTop) 0 0 0;width:100%;height:calc(100% - var(--mkTop));border:0;background:#d9cfc0}
#mkMsg{position:absolute;inset:var(--mkTop) 0 0 0;display:flex;align-items:center;justify-content:center;background:var(--bg)}
#mkMsg>div{max-width:460px;text-align:center;display:grid;gap:14px;justify-items:center;color:var(--ink)}
#mkMsg b{font-size:20px;color:var(--brand)}#mkMsg p{margin:0;color:var(--muted);line-height:1.6}
#mkMsg .pkbar{width:280px}
#mkNew{position:absolute;bottom:14px;left:14px;display:flex;gap:10px;align-items:center;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px 12px;box-shadow:0 4px 16px rgba(0,0,0,.18);font-size:13.5px}
#mkNew[hidden]{display:none}
.mkinfo{display:grid;gap:4px;width:100%}.mkinfo small{color:var(--muted)}.mkinfo small.mknow{color:var(--brand);font-weight:600}.mkinfo .pkbar{display:block;height:6px;padding:0;border-radius:3px;background:var(--line);overflow:hidden;max-width:320px}.mkinfo .pkfill{height:100%;background:var(--brand);transition:width .3s}`;
  document.head.appendChild(mkStyle);

  const mkPct = b => b && b.total ? Math.floor(100 * b.done / b.total) + '%' : (b ? fmtSize(b.done) : '');
  const mkUrl = p => DESK.T ? DESK.T.convertFileSrc(p) : '/file?path=' + encodeURIComponent(p);
  const mkModels = () => (MK.st && MK.st.models) || [];
  const mkModel = id => mkModels().find(m => m.id === id);
  // the models in use: those of the program the user did not turn off
  const mkInUse = () => mkModels().filter(m => m.known && !S.mikdashOff.includes(m.id));
  const mkCur = () => { const u = mkInUse(); return u.find(m => m.id === S.mikdashCur) || u.find(m => m.installed) || u[0] || null; };
  async function mkStatus(){ try { MK.st = await DESK.call('mikdash_status', {}); } catch(e) { MK.st = { models: [], error: String(e.message || e) }; } return MK.st; }

  // a download under way is watched (only then: no timer while nothing waits)
  function mkWatch(){
    if (MK.poll) return;
    const step = async () => {
      const s = await mkStatus();
      const busy = s.models.some(m => m.busy);
      MK.poll = busy ? setTimeout(step, 1000) : 0;
      for (const m of s.models) if (MK.res[m.id] === 'down' && !m.busy) MK.res[m.id] = m.error ? 'err' : 'done';
      mkDraw();
      if (!busy) MK.checking = false;
    };
    MK.poll = setTimeout(step, 600);
  }
  // reads each model's announcement and downloads a newer one (`ids`: those models only, else all in use);
  // `loud`: the user asked, so the answer is said
  async function mkCheck(loud, ids){
    if (!MK.st) await mkStatus();
    let src = {}; try { src = JSON.parse(localStorage['ok-desk-mikdashSource'] || '{}'); } catch(e) {}
    const list = ids || mkInUse().map(m => m.id);
    const said = [];
    let busy = false;
    // the user asked: the settings show at once that it is checking, and then what came of it (the owner's wish)
    if (loud) { MK.asking = true; for (const id of list) delete MK.res[id]; mkDraw(); }
    for (const id of list) {
      const m = mkModel(id), name = m ? m.name : id;
      try {
        const r = await DESK.call('mikdash_check', src[id] ? { id, source: src[id] } : { id });
        if (loud) MK.res[id] = r.busy ? 'down' : 'ok';
        if (r.busy) { busy = true; said.push('מוריד את ' + name); }
        else said.push(name + ': ' + (r.installed ? 'מעודכן' + (r.installed.version != null ? ` (גרסה ${r.installed.version})` : '') : 'לא הורד'));
      } catch(e) { if (loud) MK.res[id] = 'err'; said.push(name + ': הבדיקה נכשלה – ' + (e.message || e)); }
    }
    await mkStatus();
    MK.asking = false;
    if (busy) { MK.checking = true; mkWatch(); }
    if (loud && said.length) toast(said.join(' · '), 6000);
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
  function mkFrameShow(m){
    if (!MK.frame) {
      const f = document.createElement('iframe');
      f.id = 'mkFrame'; f.title = MK_NAME;
      // the model keeps its own settings (its last place, the notes it showed): its own origin, the asset
      // protocol's, which is not the program's, so it reaches nothing of the program
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-downloads allow-pointer-lock');
      f.setAttribute('allow', 'fullscreen');
      $('#main').appendChild(f); MK.frame = f;
    }
    MK.frame.title = m.name;
    MK.frame.src = mkUrl(m.installed.path);
    MK.shown = { id: m.id, path: m.installed.path };
  }
  // the row that chooses the model, when more than one is in use
  function mkBarDraw(cur){
    const use = mkInUse();
    let bar = $('#mkBar');
    const on = use.length > 1;
    document.body.classList.toggle('mkbar', on);
    if (!on) { if (bar) bar.remove(); return; }
    // in the row under the tabs, beside the tool's name (the owner's wish: no row of its own)
    if (!bar) { bar = document.createElement('div'); bar.id = 'mkBar'; }
    const cr = $('#crumbs2');
    if (cr && bar.previousElementSibling !== cr) cr.after(bar);
    bar.innerHTML = use.map(m => `<button data-m="${esc(m.id)}" class="${cur && m.id === cur.id ? 'on' : ''}">${esc(m.name)}</button>`).join('')
      + (cur && cur.credit ? `<small title="${esc(cur.credit)}">${esc(cur.credit)}</small>` : '');
    for (const b of bar.querySelectorAll('button')) b.onclick = () => { S.mikdashCur = b.dataset.m; save(); mkDraw(); };
  }
  // what the tab shows: the chosen model, or why it is not there yet
  function mkDraw(){
    if (document.body.classList.contains('set-open') && SETW.cur === 'tools' && SETW.path.includes('tool-mikdash')) setRedraw();
    if (!parseHash().mikdash && !MK.frame) return;
    const cur = mkCur(), inst = cur && cur.installed;
    const here = !!parseHash().mikdash;
    if (here) mkBarDraw(cur);
    let msg = $('#mkMsg');
    if (inst && inst.path) {
      if (msg) msg.remove();
      if (!MK.shown || MK.shown.id !== cur.id || !MK.frame) mkFrameShow(cur);
      // a newer version arrived while the model is shown: it replaces it only when the user says
      let n = $('#mkNew');
      if (MK.shown.path !== inst.path) {
        if (!n) { n = document.createElement('div'); n.id = 'mkNew'; $('#main').appendChild(n); }
        n.hidden = false;
        n.innerHTML = `<span>גרסה חדשה של המודל הורדה${inst.version != null ? ` (גרסה ${esc(String(inst.version))})` : ''}</span><button class="setbtn pri" id="mkLoad">הצגה</button>`;
        $('#mkLoad', n).onclick = () => { mkFrameShow(cur); n.hidden = true; };
      } else if (n) n.hidden = true;
      if (MK.frame) MK.frame.style.display = here ? '' : 'none';
      mkSync();
      return;
    }
    if (!here) return;
    // the chosen model is not downloaded: its frame (another model's) is hidden meanwhile
    if (MK.frame) MK.frame.style.display = 'none';
    if (!msg) { msg = document.createElement('div'); msg.id = 'mkMsg'; $('#main').appendChild(msg); }
    const busy = cur && cur.busy;
    msg.innerHTML = `<div>${ICON('cube')}<b>${esc(cur ? cur.name : MK_NAME)}</b>`
      + (!cur ? `<p>${mkModels().length ? 'אין מודל בשימוש. בהגדרות של הכלי בוחרים אילו מודלים להוריד.' : (MK.st && MK.st.error ? esc(MK.st.error) : 'טוען…')}</p>${mkModels().length ? '<button class="setbtn pri" id="mkSet">ההגדרות של הכלי</button>' : ''}`
        : busy ? `<p>מוריד את המודל…</p><div class="pkbar"><div class="pkfill" style="width:${busy.total ? Math.round(100 * busy.done / busy.total) : 0}%"></div><span>${mkPct(busy)}</span></div>`
        : `${cur.about ? `<p>${esc(cur.about)}</p>` : ''}<p>${cur.error ? 'המודל לא הורד: ' + esc(cur.error) : 'המודל עוד לא הורד למחשב.'}</p><button class="setbtn pri" id="mkGet">הורדת המודל</button>`)
      + '</div>';
    const g = $('#mkGet', msg); if (g) g.onclick = () => mkCheck(true, [cur.id]);
    const so = $('#mkSet', msg); if (so) so.onclick = () => openSettings(['tools', 'tool-mikdash']);
  }
  // the frame is shown only in its own tab; when that tab is closed, it goes
  function mkSync(){
    const on = !!parseHash().mikdash;
    document.body.classList.toggle('mikdash', on);
    for (const id of ['#mkMsg', '#mkNew', '#mkBar']) { const el = $(id); if (el && !on) el.remove(); }
    if (!on) document.body.classList.remove('mkbar');
    if (!MK.frame) return;
    const cur = on && mkCur();
    MK.frame.style.display = on && (!cur || !MK.shown || cur.id === MK.shown.id) ? '' : 'none';
    if (on) { try { MK.frame.contentWindow.focus(); } catch(e) {} return; }
    if (mkTabIdx() < 0) { MK.frame.remove(); MK.frame = null; MK.shown = null; }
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
      if (id === 'mikdash' && on) mkStatus().then(() => { const ids = mkInUse().filter(m => !m.installed && !m.busy).map(m => m.id); if (ids.length) mkCheck(false, ids); });
    };
  }
  // at the start of the program, when the tool is on: a newer model is downloaded quietly
  setTimeout(() => { if (TOOLS.on('mikdash') && S.mikdashAuto !== false) mkCheck(false); }, 20000);

  /* ---------- the settings (הגדרות ← כלים ← מודל בית המקדש) ---------- */
  async function mkRemove(m){
    if (!(await okConfirm(`להסיר את המודל "${m.name}" מהמחשב? אפשר להוריד אותו שוב בכל עת.`, { ok: 'הסרה', danger: true }))) return;
    if (MK.frame && MK.shown && MK.shown.id === m.id) { MK.frame.remove(); MK.frame = null; MK.shown = null; }
    await DESK.call('mikdash_remove', { id: m.id }).catch(() => {});
    await mkStatus(); mkDraw(); setRedraw(); toast('המודל הוסר מהמחשב');
  }
  function mkInfoRow(id){
    return { kind: 'html', t: 'במחשב', d: '', kw: 'גרסה עדכון',
      html: () => {
        const s = mkModel(id);
        if (!s) return '<span class="setmuted">בודק…</span>';
        const i = s.installed;
        const busy = s.busy ? `<small class="mknow">מוריד${i ? ' גרסה חדשה' : ''}… ${mkPct(s.busy)}</small><div class="pkbar"><div class="pkfill" style="width:${s.busy.total ? Math.round(100 * s.busy.done / s.busy.total) : 0}%"></div></div>` : '';
        const err = s.error ? `<small>הבדיקה האחרונה נכשלה: ${esc(s.error)}</small>` : '';
        const res = MK.res[id];
        const now = s.busy ? '' : MK.asking && !res ? '<small class="mknow">בודק אם יש גרסה חדשה…</small>'
          : res === 'ok' ? '<small class="mknow">נבדק עכשיו: זו הגרסה האחרונה</small>'
          : res === 'done' ? '<small class="mknow">הגרסה החדשה הורדה</small>' : '';
        if (!i) return `<div class="mkinfo"><span>${s.busy ? 'מוריד את המודל' : 'המודל עוד לא הורד'}</span>${busy}${now}${err}</div>`;
        return `<div class="mkinfo"><span>${i.version != null ? 'גרסה ' + esc(String(i.version)) : 'מותקן'}${i.date ? ' · ' + esc(String(i.date)) : ''}${i.size ? ' · ' + fmtSize(i.size) : ''}</span>`
          + (i.notes ? `<small>${esc(String(i.notes))}</small>` : '') + busy + now + err + '</div>';
      } };
  }
  function mkModelGroup(m){
    const rows = [
      { kind: 'toggle', k: 'mikdash:' + m.id, t: 'בשימוש', d: m.about || '', kw: 'מודל',
        on: () => !S.mikdashOff.includes(m.id),
        set: v => {
          S.mikdashOff = S.mikdashOff.filter(x => x !== m.id).concat(v ? [] : [m.id]);
          if (v && TOOLS.on('mikdash') && !m.installed) mkCheck(false, [m.id]);
          setTimeout(mkDraw, 0);
        } },
      mkInfoRow(m.id),
    ];
    if (m.installed) rows.push(act('הסרת המודל מהמחשב', 'הקובץ נמחק מהמחשב. אפשר להוריד אותו שוב בכל עת', 'הסרה', () => mkRemove(m)));
    if (m.credit || m.license) rows.push({ kind: 'html', t: '', d: '', wideRow: true,
      html: () => `<span class="setmuted">${m.credit ? 'מאת ' + esc(m.credit) + '. ' : ''}המודל מוצג כפי שבעליו מפרסמים אותו, בלי שום שינוי, ומתעדכן מהמקום שלהם.${m.license ? ' <a href="#" class="mklic">רישיון ותנאי שימוש</a>' : ''}</span>`,
      wire: el => { const l = el.querySelector('.mklic'); if (l) l.onclick = e => { e.preventDefault(); okOpenUrl(m.license); }; } });
    return { name: m.name, rows };
  }
  function mkSettingsGroups(){
    if (!MK.st) mkStatus().then(() => { if (document.body.classList.contains('set-open')) setRedraw(); });
    return [
      ...mkModels().filter(m => m.known).map(mkModelGroup),
      { name: 'עדכונים', rows: [
        act('בדיקת עדכון', 'כל מודל מתעדכן בנפרד מהתוכנה: גרסה חדשה שלו מורדת מיד, בלי לחכות לגרסה חדשה של התוכנה', MK.asking || mkModels().some(m => m.busy) ? (MK.asking ? 'בודק…' : 'מוריד…') : 'בדיקה עכשיו',
          () => { if (!MK.asking && !mkModels().some(m => m.busy)) mkCheck(true); }, { pri: true }),
        { kind: 'toggle', k: 'mikdashAuto', t: 'בדיקת עדכון אוטומטית', d: 'בפתיחת התוכנה ובכל פתיחה של הכלי', on: () => S.mikdashAuto !== false, set: v => { S.mikdashAuto = v; } },
      ] },
      { name: 'אודות', rows: [{ kind: 'html', t: '', d: '', wideRow: true,
        html: () => '<span class="setmuted">מודלים תלת־ממדיים של בית המקדש להמחשה בשיעור. כשיותר ממודל אחד בשימוש, בוחרים ביניהם בשורה שבראש הלשונית. בכל מודל הלוח שלו בוחר מבטים, ומציג או מסתיר חלקים.</span>' }] },
    ];
  }

  TOOLS.add({ id: 'mikdash', icon: 'cube', name: MK_NAME, about: 'מודלים תלת־ממדיים של בית המקדש, מתעדכנים בנפרד מהתוכנה', open: mkOpen, settings: mkSettingsGroups });
}
