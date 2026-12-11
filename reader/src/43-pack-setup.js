/* =====================================================================
   הספרייה בנויה מחבילות ספרים: מסך הפתיחה מציע להוריד את הספרייה
   הפתוחה, להוסיף קובץ של ספרייה פרטית, ולצרף (לא חובה) תיקיות מהמחשב.
   כל חבילה מתעדכנת מעצמה: בכל פתיחה התוכנה בודקת אם יש גרסה חדשה,
   מורידה רק את השינויים (או את כל החבילה), בודקת את החתימה ומחליפה.
   בגרסה השולחנית בלבד.
   ===================================================================== */
const PKS = {
  index: null,       // the list of packs that can be downloaded: [{ id, name, kind, about, manifest, size }]
  indexErr: '',
  info: new Map(),   // path -> pack_version answer
  jobs: new Map(),   // pack id -> { job, done, total, state }
  checking: false,
};
const PKS_INDEX_URL = () => (DESK && DESK.store.get('packsIndex')) || '@@APP_PACKS_INDEX@@';
const fmtSize = n => !n ? '' : n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? Math.round(n / 1048576) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

if (DESK) {
  const deskFile2 = async p => { try { const st = await DESK.call('fs_stat', { path: p }); return st.exists && st.kind === 'file' ? new DESK.DFileHandle(p, null, st.size, st.mtime) : null; } catch(e) { return null; } };
  const tokens = () => DESK.store.get('packTokens') || {};
  const tokenFor = id => tokens()[id] || null;
  const setToken = (id, t) => { const all = tokens(); if (t) all[id] = t; else delete all[id]; DESK.store.set('packTokens', all); };
  const needsToken = url => /api\.github\.com/.test(url || '');

  async function pksLoadIndex(){
    const url = PKS_INDEX_URL();
    if (!url) { PKS.index = []; PKS.indexErr = ''; return; }
    try { const j = await DESK.call('net_json', { url }); PKS.index = Array.isArray(j.packs) ? j.packs : []; PKS.indexErr = ''; }
    catch(e) { PKS.index = []; PKS.indexErr = String(e.message || e); }
  }
  async function pksInfo(h){
    try { const v = await DESK.call('pack_version', { path: h.path }); PKS.info.set(h.path, v); return v; } catch(e) { return null; }
  }
  const installedIds = () => new Set([...PKS.info.values()].map(v => v && v.id).filter(Boolean));

  // ---- a download (a new pack, or an update) with its progress on the screen
  async function pksRun(key, args, onTick){
    const { job } = await DESK.call('pack_download', args);
    const J = { job, done: 0, total: args.size || 0, state: 'running' }; PKS.jobs.set(key, J);
    for (;;) {
      await new Promise(r => setTimeout(r, 400));
      const s = await DESK.call('pack_download_status', { job });
      Object.assign(J, s); onTick && onTick(J);
      if (s.state !== 'running') break;
    }
    PKS.jobs.delete(key);
    if (J.state === 'error') throw new Error(J.error || 'ההורדה נכשלה');
    if (J.state === 'stopped') throw new Error('ההורדה הופסקה');
    return J;
  }
  async function pksDownloadNew(p, onTick){
    const man = await DESK.call('net_json', { url: p.manifest, token: tokenFor(p.id) });
    if (!man.file || !man.file.url || !man.file.sha256) throw new Error('קובץ העדכונים של החבילה אינו שלם');
    const dir = await DESK.call('pack_dir', {});
    const out = DESK.join(dir, man.file.name || (p.id + '.okpack'));
    await pksRun(p.id, { url: man.file.url, sha256: man.file.sha256, size: man.file.size, out, token: tokenFor(p.id), swap: true }, onTick);
    const h = await deskFile2(out); if (!h) throw new Error('הקובץ שהורד לא נמצא');
    if (!PACKS.list.some(x => x.path === out)) PACKS.list.push(h);
    await fxSave(); await pksInfo(h);
    return h;
  }

  // ---- the update of one installed pack: the changes only when there is a delta from our version, else the whole pack
  async function pksUpdate(h, opts = {}){
    const v = PKS.info.get(h.path) || await pksInfo(h);
    if (!v || !v.update_url) return { state: 'none' };
    let token = tokenFor(v.id);
    if (needsToken(v.update_url) && !token) {
      if (!opts.ask) return { state: 'token' };
      token = await pksAskToken(v); if (!token) return { state: 'token' };
    }
    let man;
    try { man = await DESK.call('net_json', { url: v.update_url, token }); }
    catch(e) { if (/הרשאה/.test(String(e.message || e))) { if (opts.ask) setToken(v.id, null); return { state: 'token', error: String(e.message || e) }; } throw e; }
    if (!man.version || man.version === v.version || (man.books_hash && man.books_hash === v.books_hash)) return { state: 'current', version: v.version };
    if (opts.checkOnly) return { state: 'available', version: man.version, man };
    const tick = opts.onTick;
    const d = (man.deltas || []).find(x => x.from && (x.from === v.books_hash || x.from === v.version)); // a delta is made from one exact set of books
    let done = false;
    if (d && d.url && d.sha256) {
      try {
        const tmp = h.path + '.delta', out = h.path + '.new';
        await pksRun(v.id, { url: d.url, sha256: d.sha256, size: d.size, out: tmp, token, swap: true }, tick);
        await DESK.call('pack_apply_delta', { old: h.path, delta: tmp, out });
        await DESK.call('pack_swap', { target: h.path, new: out });
        done = true;
      } catch(e) { console.warn('pack delta', e); }
    }
    if (!done) await pksRun(v.id, { url: man.file.url, sha256: man.file.sha256, size: man.file.size, out: h.path, token, swap: true }, tick);
    PKS.info.delete(h.path); await pksInfo(h);
    return { state: 'updated', version: man.version };
  }
  function pksAskToken(v){
    return new Promise(res => {
      const body = openPanel('מפתח גישה לספרייה', `<div class="notice">הספרייה <b>${esc(v.name || v.id)}</b> מתעדכנת מאתר פרטי. כדי לקבל את העדכונים יש להזין פעם אחת את מפתח הגישה שקיבלתם עם הספרייה. המפתח נשמר רק במחשב הזה.</div>
        <div class="row"><input id="pkTok" type="password" style="width:100%" placeholder="מפתח הגישה" dir="ltr"></div>
        <div class="row"><button class="pbtn pri" id="pkTokOk">שמירה</button><button class="pbtn" id="pkTokNo">לא עכשיו</button></div>`);
      $('#pkTokOk', body).onclick = () => { const t = $('#pkTok', body).value.trim(); if (t) setToken(v.id, t); closePanel(); res(t || null); };
      $('#pkTokNo', body).onclick = () => { closePanel(); res(null); };
    });
  }
  // after an update the library is read again (the reader reopens a changed pack by itself)
  async function pksReload(){ CACHE.clear(); await scanLibrary(); afterScan(); }

  // ---- every start: check the packs, update them in the background, tell the user when done
  async function pksAutoUpdate(){
    if (PKS.checking || !PACKS.list.length || S.packAuto === false) return;
    PKS.checking = true; const done = [];
    try {
      for (const h of PACKS.list.slice()) {
        try { const r = await pksUpdate(h, {}); if (r.state === 'updated') done.push((PKS.info.get(h.path) || {}).name || h.name); }
        catch(e) { console.warn('pack update', h.path, e); }
      }
    } finally { PKS.checking = false; }
    if (done.length) { await pksReload(); toast(`הספרייה עודכנה: ${done.join(', ')}`, 6000); }
  }
  { const op0 = fxOpened; fxOpened = function(){ const r = op0.apply(this, arguments); setTimeout(pksAutoUpdate, 15000); return r; }; }

  // ---- the welcome screen, and later "מקומות הספרייה"
  const fxSetupOld = fxSetup;
  fxSetup = async function(){
    const first = !LIB.ready;
    if (PKS.index == null) { await pksLoadIndex(); }
    for (const h of PACKS.list) if (!PKS.info.has(h.path)) await pksInfo(h);
    const have = installedIds();
    const offer = (PKS.index || []).filter(p => p.manifest && !have.has(p.id) && p.kind !== 'private');
    const job = id => PKS.jobs.get(id);
    const bar = (id, J) => `<div class="pkbar" id="pkbar-${esc(id)}" ${J ? '' : 'hidden'}><div class="pkfill" style="width:${J && J.total ? Math.round(100 * J.done / J.total) : 0}%"></div><span>${J ? (J.total ? Math.round(100 * J.done / J.total) + '%' : fmtSize(J.done)) : ''}</span></div>`;
    const offerRows = offer.map(p => `<tr><td><b>${esc(p.name)}</b>${p.about ? `<br><small>${esc(p.about)}</small>` : ''}${bar(p.id, job(p.id))}</td><td><button class="pbtn ${p.kind === 'open' ? 'pri' : ''}" data-pkget="${esc(p.id)}" ${job(p.id) ? 'disabled' : ''}>הורדה${p.size ? ' (' + fmtSize(p.size) + ')' : ''}</button></td></tr>`).join('');
    const packRows = PACKS.list.map((h, i) => { const v = PKS.info.get(h.path) || {}; return `<tr><td><b>${esc(v.name || h.name)}</b>${v.version ? ` <small>גרסה ${esc(v.version)}</small>` : ''}<br><small><bdi dir="ltr">${esc(h.path)}</bdi></small>${bar(v.id || h.path, job(v.id))}</td><td>${v.update_url ? `<button class="pbtn" data-pkupd="${i}">בדיקת עדכון</button> ` : ''}<button class="pbtn" data-pkrm2="${i}">הסרה</button></td></tr>`; }).join('')
      + PACKS.gone.map((p, i) => `<tr><td style="color:var(--muted)"><b>${esc(DESK.baseName(p))}</b> – לא נמצאה כרגע<br><small><bdi dir="ltr">${esc(p)}</bdi></small></td><td><button class="pbtn" data-pkgone2="${i}">הסרה</button></td></tr>`).join('');
    const dirRows = FX.dirs.map((h, i) => `<tr><td><b>${esc(h.name)}</b>${h.path ? `<br><small><bdi dir="ltr">${esc(h.path)}</bdi></small>` : ''}</td><td><button class="pbtn" data-fxrm="${i}">הסרה</button></td></tr>`).join('');
    const oldOtz = FIXED.filter(s => FX.handles[s.key]);
    const otzRows = oldOtz.map(s => `<tr><td><b>${esc(s.label)}</b> <small>(מההגדרה הקודמת)</small><br><small><bdi dir="ltr">${esc(fxWhere(FX.handles[s.key]))}</bdi></small></td><td><button class="pbtn" data-fxoff="${s.key}">הסרה</button></td></tr>`).join('');
    const noOffer = !offer.length && !PACKS.list.length;
    $('#view').innerHTML = `<div id="welcome"><div style="display:flex;gap:16px;align-items:center">${LOGO_IMG('72px')}<div><h1>${first ? 'ברוכים הבאים ל@@APP_NAME@@' : 'מקומות הספרייה'}</h1><div style="color:var(--muted)">${first ? 'כמה צעדים והספרייה מוכנה' : 'הספרייה, הספרייה הפרטית והתיקיות שלך'}</div></div></div>
     <h3>הספרייה</h3>
     ${PACKS.list.length ? `<table class="links" id="pkHave">${packRows}</table>` : ''}
     ${offerRows ? `<p style="font-size:13px;color:var(--muted);margin:0 0 6px">ספריות מוכנות להורדה. אחרי ההורדה הן מתעדכנות מעצמן.</p><table class="links" id="pkOffer">${offerRows}</table>` : ''}
     ${noOffer ? `<div class="notice" id="pkSoon">${PKS.indexErr ? 'לא ניתן היה לבדוק כרגע אילו ספריות זמינות להורדה (' + esc(PKS.indexErr) + '). אפשר לנסות שוב מאוחר יותר.' : 'הספרייה המוכנה להורדה תהיה זמינה כאן בקרוב. בינתיים אפשר להוסיף קובץ ספרייה שקיבלתם, או תיקיות מהמחשב.'}</div>` : ''}
     <h3>ספרייה שקיבלתם <small style="font-weight:normal;color:var(--muted)">(לא חובה)</small></h3>
     <p style="font-size:13px;color:var(--muted);margin:0 0 6px">קיבלתם קובץ ספרייה (‎.okpack‎), למשל ספרייה פרטית? הוסיפו אותו כאן, והוא יתעדכן מעצמו.</p>
     <div class="row"><button class="big sec" id="pkAddFile">הוספת קובץ ספרייה</button></div>
     <h3>תיקיות מהמחשב שלך <small style="font-weight:normal;color:var(--muted)">(לא חובה)</small></h3>
     <p style="font-size:13px;color:var(--muted);margin:0 0 6px">קובצי טקסט, Word ו־PDF מתיקיות שתבחרו יוצגו גם הם בספרייה. התוכנה רק קוראת מהן, ולא משנה, מוחקת או מזיזה שום קובץ.</p>
     <table class="links" id="fxDirs">${dirRows || '<tr><td style="color:var(--muted)">לא נבחרה תיקייה</td></tr>'}</table>
     <div class="row"><button class="big sec" id="fxAdd">הוספת תיקייה</button></div>
     ${otzRows ? `<h3>אוצריא</h3><table class="links">${otzRows}</table>` : ''}
     <div class="row" style="margin-top:14px"><button class="big" id="fxGo" ${fxPlaces().length ? '' : 'disabled'}>פתיחת הספרייה</button></div></div>`;
    const tickOf = id => J => { const el = document.getElementById('pkbar-' + id); if (!el) return; el.hidden = false; el.querySelector('.pkfill').style.width = (J.total ? Math.round(100 * J.done / J.total) : 0) + '%'; el.querySelector('span').textContent = J.total ? Math.round(100 * J.done / J.total) + '%' : fmtSize(J.done); };
    $$('[data-pkget]').forEach(b => b.onclick = async () => {
      const p = offer.find(x => x.id === b.dataset.pkget); b.disabled = true; b.textContent = 'מוריד…';
      try { const h = await pksDownloadNew(p, tickOf(p.id)); toast(`הורדה הושלמה: ${(PKS.info.get(h.path) || {}).name || p.name}`, 5000); }
      catch(e) { toast('ההורדה נכשלה: ' + (e.message || e), 8000); }
      fxSetup();
    });
    $$('[data-pkupd]').forEach(b => b.onclick = async () => {
      const h = PACKS.list[+b.dataset.pkupd]; b.disabled = true; b.textContent = 'בודק…';
      try {
        const v = PKS.info.get(h.path) || {};
        const r = await pksUpdate(h, { ask: true, onTick: tickOf(v.id || h.path) });
        if (r.state === 'current') toast('הספרייה מעודכנת');
        else if (r.state === 'updated') { toast('הספרייה עודכנה לגרסה ' + r.version, 5000); if (LIB.ready) await pksReload(); }
        else if (r.state === 'token') toast(r.error || 'בלי מפתח גישה אי אפשר לקבל עדכונים לספרייה הזו', 6000);
      } catch(e) { toast('העדכון נכשל: ' + (e.message || e), 8000); }
      fxSetup();
    });
    $('#pkAddFile').onclick = async () => {
      const p = await DESK.pick(false, 'בחירת קובץ ספרייה', ['okpack']); if (!p) return;
      if (PACKS.list.some(h => h.path === p)) { toast('הקובץ כבר בספרייה'); return; }
      let info; try { info = await DESK.call('pack_open', { path: p }); } catch(e) { toast('לא ניתן לפתוח את הקובץ: ' + (e.message || e), 7000); return; }
      const h = await deskFile2(p); if (!h) return;
      PACKS.list.push(h); await fxSave(); await pksInfo(h);
      toast(`נוספה הספרייה ${info.meta.name || DESK.baseName(p)}: ${info.books.length.toLocaleString()} ספרים`, 5000);
      fxSetup();
    };
    $$('[data-pkrm2]').forEach(b => b.onclick = async () => { const h = PACKS.list.splice(+b.dataset.pkrm2, 1)[0]; if (h) PKS.info.delete(h.path); await fxSave(); fxSetup(); });
    $$('[data-pkgone2]').forEach(b => b.onclick = async () => { PACKS.gone.splice(+b.dataset.pkgone2, 1); await fxSave(); fxSetup(); });
    $('#fxAdd').onclick = async () => { if (await fxAddDir()) fxSetup(); };
    $$('[data-fxrm]').forEach(b => b.onclick = async () => { await fxRemoveDir(+b.dataset.fxrm); fxSetup(); });
    $$('[data-fxoff]').forEach(b => b.onclick = async () => { FX.handles[b.dataset.fxoff] = null; await fxSave(); fxSetup(); });
    $('#fxGo').onclick = async () => { CACHE.clear(); await fxOpenLibrary(); fxOpened(); };
    fxSetupExtras(); // folders that are not found now, the restore button after a wipe
  };
  window.fxSetupOld = fxSetupOld; // the older screen (folders and Otzaria), kept for reference
}
