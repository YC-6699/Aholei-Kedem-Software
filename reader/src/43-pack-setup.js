/* =====================================================================
   הספרייה בנויה מחבילות ספרים: מסך הפתיחה מציע להוריד את הספרייה
   הפתוחה, להוסיף קובץ של ספרייה פרטית, ולצרף (לא חובה) תיקיות מהמחשב.
   כל חבילה מתעדכנת מעצמה: בכל פתיחה התוכנה בודקת אם יש גרסה חדשה,
   מורידה רק את השינויים (או את כל החבילה), בודקת את החתימה ומחליפה.
   קובץ ספרייה שהמשתמש קיבל מיובא: התוכנה מעתיקה אותו אליה (לתיקיית
   החבילות שלה) ומשתמשת ומעדכנת רק את העותק שלה; הקובץ שקיבל נשאר
   כמו שהוא, ואינו נחוץ עוד. חבילה שנוספה בגרסה קודמת (במקומה) מיובאת
   מעצמה בפתיחה הבאה.
   בגרסה השולחנית בלבד.
   ===================================================================== */
const PKS = {
  index: null,       // the list of packs that can be downloaded: [{ id, name, kind, about, manifest, size }]
  indexErr: '',
  info: new Map(),   // path -> pack_version answer
  jobs: new Map(),   // pack id -> { job, done, total, state }
  checking: false,
};
// the open libraries' list (app.json → packsIndex); on the test server only what a test sets, never the real list on the internet
const PKS_INDEX_URL = () => (DESK && DESK.store.get('packsIndex')) || (DESK && DESK.dev ? '' : '@@APP_PACKS_INDEX@@');
// the private libraries' list: read with the user's library key (one key gives every private library it opens)
const PKS_PRIVATE_URL = () => (DESK && DESK.store.get('privateIndex')) || '@@APP_PRIVATE_INDEX@@';
Object.assign(ICONS, { export: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>' });
const fmtSize = n => !n ? '' : n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? Math.round(n / 1048576) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

if (DESK) {
  const deskFile2 = async p => { try { const st = await DESK.call('fs_stat', { path: p }); return st.exists && st.kind === 'file' ? new DESK.DFileHandle(p, null, st.size, st.mtime) : null; } catch(e) { return null; } };
  const tokens = () => DESK.store.get('packTokens') || {};
  const tokenFor = id => tokens()[id] || null;
  // the token a private pack carries inside (read only, set by whoever made the pack); the user's own wins
  const libKey = () => DESK.store.get('libKey') || '';
  // the keys to try for a pack, in order: the one the user typed for it, the pack's own, the library key
  const tokensOf = v => [...new Set([tokenFor(v.id), v.update_token, libKey()].filter(Boolean))];
  // a whole pack file of a manifest: one url, or parts joined in their order
  const fileArgs = f => ({ url: f.url, parts: f.parts, sha256: f.sha256, size: f.size });
  const fileOk = f => f && (f.url || (Array.isArray(f.parts) && f.parts.length)) && f.sha256;
  const setToken = (id, t) => { const all = tokens(); if (t) all[id] = t; else delete all[id]; DESK.store.set('packTokens', all); };
  const needsToken = url => /api\.github\.com/.test(url || '');

  async function pksLoadIndex(){
    const url = PKS_INDEX_URL();
    PKS.index = []; PKS.indexErr = ''; PKS.keyErr = '';
    if (url) {
      try { const j = await DESK.call('net_json', { url }); PKS.index = Array.isArray(j.packs) ? j.packs : []; }
      catch(e) { PKS.indexErr = String(e.message || e); }
    }
    // with a library key, the private libraries are offered too (a library in both lists comes from the open one)
    const key = libKey(), purl = PKS_PRIVATE_URL();
    if (key && purl) {
      try {
        const j = await DESK.call('net_json', { url: purl, token: key });
        const have = new Set(PKS.index.map(p => p.id));
        for (const p of Array.isArray(j.packs) ? j.packs : []) if (p && p.id && !have.has(p.id)) PKS.index.push({ ...p, byKey: true });
      } catch(e) {
        const m = String(e.message || e);
        PKS.keyErr = /הרשאה/.test(m) ? 'מפתח הספרייה אינו תקף (או שתוקפו פג). בדקו את המפתח שקיבלתם, או פנו למי שנתן לכם אותו.' : 'לא ניתן היה לבדוק כרגע את הספריות של מפתח הספרייה (' + m + ').';
      }
    }
  }
  async function pksInfo(h){
    try { const v = await DESK.call('pack_version', { path: h.path }); PKS.info.set(h.path, v); return v; } catch(e) { return null; }
  }
  const installedIds = () => new Set([...PKS.info.values()].map(v => v && v.id).filter(Boolean));

  // ---- a download (a new pack, or an update) with its progress on the screen
  async function pksRun(key, args, onTick){
    const { job } = await DESK.call('pack_download', args);
    return pksWatch(key, job, args.size || 0, onTick, 'ההורדה');
  }
  async function pksWatch(key, job, total, onTick, what){
    const J = { job, done: 0, total, state: 'running' }; PKS.jobs.set(key, J);
    for (;;) {
      await new Promise(r => setTimeout(r, 400));
      const s = await DESK.call('pack_download_status', { job });
      Object.assign(J, s); onTick && onTick(J);
      if (s.state !== 'running') break;
    }
    PKS.jobs.delete(key);
    if (J.state === 'error') throw new Error(J.error || what + ' נכשלה');
    if (J.state === 'stopped') throw new Error(what + ' הופסקה');
    return J;
  }
  // ---- a pack's ready search index (the manifest's `index`): it comes once, with the pack, so this computer does
  // not index the pack's books itself. After an update of the pack it stays: only the books that changed are indexed
  // here. A new one is downloaded only when it no longer holds most of the pack's books, or for a new version of the
  // program's index (corpus_version).
  async function pksIndexEnsure(h, man, token, onTick){
    const x = man && man.index; if (!x || !fileOk(x) || !isMainWin()) return false;
    const v = PKS.info.get(h.path) || await pksInfo(h); if (!v || !v.id) return false;
    const st = await DESK.call('corpus_status', {});
    if (String(x.corpus_version) !== String(st.corpus_version)) return false; // made for another version of the program: the books are indexed here
    const have = (st.packs || []).find(p => p.id === v.id);
    if (have && (!have.total || have.covered >= 0.7 * have.total)) return false;
    if (x.books_hash && x.books_hash !== v.books_hash) return false; // made for another set of the pack's books
    const key = 'index:' + v.id; if (PKS.jobs.has(key)) return false;
    const { job } = await DESK.call('pack_index_download', { ...fileArgs(x), token, id: v.id });
    await pksWatch(key, job, x.size || 0, onTick, 'הורדת אינדקס החיפוש');
    if (LIB.ready && typeof fastSync === 'function') await fastSync(); // (before the library is open, its opening does it)
    return true;
  }
  // in the background: the library can be used meanwhile (its books are searched as before until the index is in)
  function pksIndexLater(h, man, token){
    pksIndexEnsure(h, man, token).then(ok => { if (ok) toast(`אינדקס החיפוש של ${(PKS.info.get(h.path) || {}).name || h.name} מוכן`, 4000); })
      .catch(e => console.warn('pack index', e));
  }
  PKS.indexEnsure = pksIndexEnsure; // the tests wait for it

  async function pksDownloadNew(p, onTick){
    const token = p.byKey ? libKey() : tokenFor(p.id);
    const man = await DESK.call('net_json', { url: p.manifest, token });
    if (!fileOk(man.file)) throw new Error('קובץ העדכונים של החבילה אינו שלם');
    const dir = await DESK.call('pack_dir', {});
    const out = DESK.join(dir, man.file.name || (p.id + '.okpack'));
    await pksRun(p.id, { ...fileArgs(man.file), out, token, swap: true }, onTick);
    const h = await deskFile2(out); if (!h) throw new Error('הקובץ שהורד לא נמצא');
    if (!PACKS.list.some(x => x.path === out)) PACKS.list.push(h);
    await fxSave(); await pksInfo(h);
    pksIndexLater(h, man, token);
    return h;
  }

  // ---- the update of one installed pack: the changes only when there is a delta from our version, else the whole pack
  async function pksUpdate(h, opts = {}){
    const v = PKS.info.get(h.path) || await pksInfo(h);
    if (!v || !v.update_url) return { state: 'none' };
    const cands = tokensOf(v);
    if (needsToken(v.update_url) && !cands.length) {
      if (!opts.ask) return { state: 'token' };
      const t = await pksAskToken(v); if (!t) return { state: 'token' };
      cands.push(t);
    }
    let man, token = cands[0] || null;
    // each key in turn; when all are refused, the user is asked (only when they pressed the button)
    for (let i = 0, asked = false; ; ) {
      try { man = await DESK.call('net_json', { url: v.update_url, token }); break; }
      catch(e) {
        const msg = String(e.message || e);
        if (!/הרשאה/.test(msg)) throw e;
        if (token && tokenFor(v.id) === token) setToken(v.id, null);
        if (++i < cands.length) { token = cands[i]; continue; }
        if (!opts.ask || asked) return { state: 'token', error: msg };
        asked = true; token = await pksAskToken(v, true); if (!token) return { state: 'token', error: msg };
      }
    }
    if (!man.version || man.version === v.version || (man.books_hash && man.books_hash === v.books_hash)) { pksIndexLater(h, man, token); return { state: 'current', version: v.version }; }
    if (opts.checkOnly) return { state: 'available', version: man.version, man };
    // this version was already downloaded and waits for the next start (Windows held the old file open):
    // not downloaded again (the check every few hours would otherwise bring the whole pack each time)
    const note = pksNoteOf(h);
    if (note && note.pending === man.version && await deskFile2(h.path.replace(/\.[^.\\/]*$/, '') + '.okpack.next')) return { state: 'pending', version: man.version, again: true };
    if (opts.onStart) opts.onStart(man);
    const tick = opts.onTick;
    // a delta is made from one exact set of books: from our version, or from another version with the same books
    // (its name says which: "<id>-from-<books_hash>.okdelta")
    const hash = v.books_hash || '';
    const d = (man.deltas || []).find(x => x.from && (x.from === hash || x.from === v.version || (hash && (x.from_hash === hash || (x.name || '').includes('-from-' + hash.slice(0, 12))))));
    let done = false, now = true;
    if (d && d.url && d.sha256) {
      try {
        const tmp = h.path + '.delta', out = h.path + '.new';
        await pksRun(v.id, { url: d.url, sha256: d.sha256, size: d.size, out: tmp, token, swap: true }, tick);
        await DESK.call('pack_apply_delta', { old: h.path, delta: tmp, out });
        const r = await DESK.call('pack_swap', { target: h.path, new: out });
        now = !(r && r.now === false);
        done = true;
      } catch(e) { console.warn('pack delta', e); }
    }
    if (!done) {
      if (!fileOk(man.file)) throw new Error('קובץ העדכונים של החבילה אינו שלם');
      const J = await pksRun(v.id, { ...fileArgs(man.file), out: h.path, token, swap: true }, tick);
      now = !J.deferred;
    }
    // Windows did not let the new file take the place of the open pack: it does so at the next start
    if (!now) return { state: 'pending', version: man.version };
    PKS.info.delete(h.path); await pksInfo(h);
    pksIndexLater(h, man, token);
    return { state: 'updated', version: man.version };
  }
  function pksAskToken(v, refused){
    return new Promise(res => {
      const body = openPanel('מפתח גישה לספרייה', `<div class="notice">הספרייה <b>${esc(v.name || v.id)}</b> מתעדכנת מאתר פרטי${refused ? ', והאתר לא אישר את הגישה' : ''}. כדי לקבל את העדכונים יש להזין את מפתח הגישה שקיבלתם עם הספרייה. המפתח נשמר רק במחשב הזה.</div>
        <div class="row"><input id="pkTok" type="password" style="width:100%" placeholder="מפתח הגישה" dir="ltr"></div>
        <div class="row"><button class="pbtn pri" id="pkTokOk">שמירה</button><button class="pbtn" id="pkTokNo">לא עכשיו</button></div>`);
      $('#pkTokOk', body).onclick = () => { const t = $('#pkTok', body).value.trim(); if (t) setToken(v.id, t); closePanel(); res(t || null); };
      $('#pkTokNo', body).onclick = () => { closePanel(); res(null); };
    });
  }
  // ---- importing a pack file: the program copies it into its own folder and uses only the copy
  const handleAt = async p => { const h = await deskFile2(p); if (!h) throw new Error('הקובץ לא נמצא: ' + p); return h; };
  async function pksImport(src, onTick){
    const v = await DESK.call('pack_version', { path: src }).catch(() => { throw new Error('הקובץ אינו חבילת ספרים'); });
    for (const h of PACKS.list) if (!PKS.info.has(h.path)) await pksInfo(h);
    const same = PACKS.list.find(h => h.path !== src && (PKS.info.get(h.path) || {}).id === v.id && v.id);
    const sameV = same && PKS.info.get(same.path);
    if (sameV && sameV.version === v.version && sameV.books_hash === v.books_hash) {
      if (PACKS.list.some(x => x.path === src)) { PACKS.list = PACKS.list.filter(x => x.path !== src); PKS.info.delete(src); await fxSave(); }
      return { h: same, v, already: true };
    }
    const out = same && await DESK.call('pack_is_ours', { path: same.path }) ? same.path : '';
    const r = await DESK.call('pack_import', { src, out });
    if (r.job) await pksWatch('import:' + src, r.job, 0, onTick, 'העתקת הקובץ');
    const h = await handleAt(r.out);
    // the copy takes the place of the file it came from, and of an older copy of the same pack
    const at = PACKS.list.findIndex(x => x.path === src || x === same);
    PACKS.list = PACKS.list.filter(x => x.path !== src && x !== same && x.path !== r.out);
    PACKS.list.splice(at < 0 ? PACKS.list.length : Math.min(at, PACKS.list.length), 0, h);
    PKS.info.delete(src); PKS.info.delete(r.out); if (same) PKS.info.delete(same.path);
    await fxSave(); await pksInfo(h);
    return { h, v };
  }
  // ---- an update file the user received by hand (a library that is never online: only what changed is sent).
  // The engine finds the installed library it was made for, builds the new version beside it and puts it in place.
  async function pksUpdateFromFile(src){
    const b = $('#pkAddFile'); if (b) { b.disabled = true; b.textContent = 'מעדכן…'; }
    try {
      const r = await DESK.call('pack_update_file', { src, packs: PACKS.list.map(h => h.path) });
      if (r.already) { toast(`הספרייה ${r.name} כבר מעודכנת לגרסה הזו`, 5000); return; }
      const J = await pksWatch('update:' + r.out, r.job, 0, null, 'העדכון');
      const h = PACKS.list.find(x => x.path === r.out);
      if (J.deferred) { if (h) pksNote(h, { pending: r.version }); toast(`העדכון של ${r.name} מוכן, ויושלם בהפעלה הבאה של התוכנה`, 7000); return; }
      if (h) { PKS.info.delete(h.path); await pksInfo(h); pksNote(h, null); }
      toast(`הספרייה ${r.name} עודכנה`, 5000);
      if (LIB.ready) await pksReload();
    } catch(e) { toast('העדכון לא הוחל: ' + (e.message || e), 10000); }
  }
  PKS.updateFromFile = pksUpdateFromFile; // the tests use it

  // packs added by an earlier version were used where the user kept them: they are imported now, once
  async function pksAdopt(){
    const moved = [];
    for (const h of PACKS.list.slice()) {
      try {
        if (await DESK.call('pack_is_ours', { path: h.path })) continue;
        const r = await pksImport(h.path);
        moved.push((PKS.info.get(r.h.path) || {}).name || h.name);
      } catch(e) { console.warn('pack import', h.path, e); toast(`לא ניתן היה להעתיק לתוכנה את הספרייה ${h.name}: ${e.message || e}`, 8000); }
    }
    return moved;
  }

  // after an update the library is read again (the reader reopens a changed pack by itself)
  // (the library's places are read again: a pack added or removed while the library is open joins it or leaves it at once)
  async function pksReload(){ CACHE.clear(); await fxOpenLibrary(); }

  // ---- every start: check the packs, update them in the background, tell the user when done
  async function pksAutoUpdate(){
    if (PKS.checking || !PACKS.list.length || !isMainWin()) return;
    PKS.checking = true; const done = [], pending = [], failed = [];
    try {
      const moved = await pksAdopt();
      if (moved.length) { await pksReload(); toast(`הספרייה הועתקה לתוכנה: ${moved.join(', ')}. הקובץ המקורי אינו נחוץ עוד לתוכנה.`, 9000); }
      if (S.packAuto === false) return;
      for (const h of PACKS.list.slice()) {
        const name = (PKS.info.get(h.path) || {}).name || h.name;
        try {
          // the update runs in the background; the user is told it has begun (it may take some minutes)
          const r = await pksUpdate(h, { onStart: man => toast(`מוריד עדכון לספרייה ${name} (גרסה ${man.version}). אפשר להמשיך לעבוד כרגיל.`, 6000) });
          pksNote(h, r.state === 'pending' ? { pending: r.version } : null);
          if (r.state === 'updated') done.push(name);
          else if (r.state === 'pending' && !r.again) pending.push(name);
        } catch(e) {
          // the user is told, quietly, and the reason stays beside the library in "מקומות הספרייה"
          const msg = String(e.message || e); console.warn('pack update', h.path, e);
          pksNote(h, { err: msg }); failed.push(name + ': ' + msg);
        }
      }
    } finally { PKS.checking = false; }
    if (done.length) { await pksReload(); toast(`הספרייה עודכנה: ${done.join(', ')}`, 6000); }
    if (pending.length) toast(`העדכון של ${pending.join(', ')} הורד, ויושלם בהפעלה הבאה של התוכנה`, 8000);
    if (failed.length) toast(`עדכון הספרייה לא הצליח. ${failed.join('; ')}`, 10000);
  }
  /** what happened to the last automatic update of a pack (kept, so it is shown beside the pack) */
  function pksNote(h, note){
    const all = JSON.parse(localStorage.getItem('ok-desk-packNote') || '{}');
    if (note) all[h.path] = Object.assign({ t: Date.now() }, note); else delete all[h.path];
    localStorage.setItem('ok-desk-packNote', JSON.stringify(all));
  }
  const pksNoteOf = h => JSON.parse(localStorage.getItem('ok-desk-packNote') || '{}')[h.path] || null;
  PKS.autoUpdate = pksAutoUpdate; // the tests start it at once
  { const op0 = fxOpened; fxOpened = function(){ const r = op0.apply(this, arguments); setTimeout(pksAutoUpdate, 15000); return r; }; }

  // ---- the welcome screen, and later "מקומות הספרייה"
  const fxSetupOld = fxSetup;
  fxSetup = async function(){
    const first = !LIB.ready;
    if (PKS.index == null) { await pksLoadIndex(); }
    if (PKS.dir == null) PKS.dir = await DESK.call('pack_dir', {}).catch(() => '');
    const ours = p => !!PKS.dir && p.startsWith(PKS.dir);
    for (const h of PACKS.list) if (!PKS.info.has(h.path)) await pksInfo(h);
    const have = installedIds();
    const offer = (PKS.index || []).filter(p => p.manifest && !have.has(p.id) && (p.byKey || p.kind !== 'private'));
    const job = id => PKS.jobs.get(id);
    const bar = (id, J) => `<div class="pkbar" id="pkbar-${esc(id)}" ${J ? '' : 'hidden'}><div class="pkfill" style="width:${J && J.total ? Math.round(100 * J.done / J.total) : 0}%"></div><span>${J ? (J.total ? Math.round(100 * J.done / J.total) + '%' : fmtSize(J.done)) : ''}</span></div>`;
    // one plain screen: what the library has, what can be added (big tiles), and one button to open it
    const item = (ic, name, meta, acts, cls = '', extra = '') => `<div class="lbitem ${cls}"><span class="lbic">${ICON(ic)}</span><div class="lbname"><b>${name}</b>${meta ? `<small>${meta}</small>` : ''}${extra}</div><div class="lbacts">${acts}</div></div>`;
    const iconBtn = (ic, title, attr) => `<button class="lbbtn" title="${title}" aria-label="${title}" ${attr}>${ICON(ic)}</button>`;
    const noteHtml = h => { const n = pksNoteOf(h); if (!n) return '';
      return n.err ? `<div class="lberr pknote">העדכון האחרון לא הצליח: ${esc(n.err)}</div>` : n.pending ? `<div class="lbnote pknote">גרסה ${esc(n.pending)} הורדה, ותיכנס בהפעלה הבאה של התוכנה</div>` : ''; };
    const packItems = PACKS.list.map((h, i) => { const v = PKS.info.get(h.path) || {}; return item('book', esc(v.name || h.name), [v.version ? 'גרסה ' + esc(v.version) : '', ours(h.path) ? '' : `<bdi dir="ltr">${esc(h.path)}</bdi>`].filter(Boolean).join(' · '),
      (v.update_url ? iconBtn('backup', 'בדיקת עדכון', `data-pkupd="${i}"`) : '') + (ours(h.path) ? iconBtn('export', 'ייצוא המאגר לקובץ (להעברה למחשב אחר)', `data-pkexp="${i}"`) : '') + iconBtn('close', 'הסרה', `data-pkrm2="${i}"`), '', bar(v.id || h.path, job(v.id) || job('export:' + h.path)) + noteHtml(h)); }).join('')
      + PACKS.gone.map((p, i) => item('book', esc(DESK.baseName(p)), 'לא נמצא', iconBtn('close', 'הסרה', `data-pkgone2="${i}"`), 'gone')).join('');
    const dirItems = FX.dirs.map((h, i) => item('folder', esc(h.name), h.path ? `<bdi dir="ltr">${esc(h.path)}</bdi>` : '', iconBtn('close', 'הסרה', `data-fxrm="${i}"`))).join('')
      + (FX.gone || []).map((p, i) => item('folder', esc(DESK.baseName(p)), 'לא נמצאה', iconBtn('close', 'הסרה', `data-fxgone="${i}"`), 'gone')).join('');
    const otzItems = FIXED.filter(s => FX.handles[s.key]).map(s => item(s.kind === 'file' ? 'database' : 'folder', esc(s.label), `<bdi dir="ltr">${esc(fxWhere(FX.handles[s.key]))}</bdi>`, iconBtn('close', 'הסרה', `data-fxoff="${s.key}"`))).join('');
    const offerItems = offer.map(p => item('download', esc(p.name), p.size ? fmtSize(p.size) : '',
      `<button class="lbget" data-pkget="${esc(p.id)}" title="${esc(p.about || '')}" ${job(p.id) ? 'disabled' : ''}>${job(p.id) ? 'מוריד…' : 'הורדה'}</button>`, 'offer', bar(p.id, job(p.id)))).join('');
    const noOffer = !offer.length && !PACKS.list.length;
    const has = PACKS.list.length || PACKS.gone.length || FX.dirs.length || (FX.gone || []).length || otzItems;
    const key = libKey();
    // on the first start the main view; later, inside the settings (61-settings-moved.js)
    const host = typeof fxHostEl === 'function' ? fxHostEl() : $('#view'); if (!host) return;
    host.innerHTML = `<div id="welcome" class="lb"><div class="lbhead">${LOGO_IMG('56px')}<h1>${first ? 'ברוכים הבאים' : 'הספרייה שלי'}</h1></div>
     ${has ? `<div class="lblist"><div id="pkHave">${packItems}</div><div id="fxDirs">${dirItems}</div>${otzItems}</div>` : ''}
     ${offerItems ? `<div class="lblabel">להורדה</div><div class="lblist" id="pkOffer">${offerItems}</div>` : ''}
     ${PKS.keyErr ? `<div class="lberr" id="pkKeyErr">${esc(PKS.keyErr)}</div>` : ''}
     ${noOffer && PKS.indexErr ? `<div class="lbnote" id="pkSoon" title="${esc(PKS.indexErr)}">אין כרגע חיבור לרשימת הספריות</div>` : ''}
     <div class="lblabel">הוספה</div>
     <div class="lbtiles">
       <button class="lbtile" id="pkAddFile" title="קובץ ספרייה ‎(.okpack)‎ שקיבלתם, או קובץ עדכון ‎(.okdelta)‎ לספרייה שכבר מותקנת. התוכנה שומרת עותק משלה ומעדכנת אותו." ${job('import') ? 'disabled' : ''}>${ICON('file')}<span>קובץ ספרייה</span></button>
       <button class="lbtile" id="fxAdd" title="Word, PDF וטקסט מהמחשב. התוכנה רק קוראת, ולא משנה שום קובץ.">${ICON('folder')}<span>תיקייה מהמחשב</span></button>
       <button class="lbtile ${key ? 'on' : ''}" id="pkKeyBtn" title="מפתח שקיבלתם פותח ספריות פרטיות להורדה">${ICON('key')}<span>מפתח ספרייה</span></button>
     </div>
     ${bar('import', job('import'))}
     <div class="lbkey" id="pkKeyRow" ${key || PKS.keyOpen ? '' : 'hidden'}>${key ? `<span id="pkKeyHave">${ICON('key')} מפתח ספרייה שמור</span><button class="lbbtn" id="pkKeyOff" title="הסרת המפתח" aria-label="הסרת המפתח">${ICON('close')}</button>` : `<input id="pkKey" type="password" dir="ltr" placeholder="מפתח הספרייה"><button class="lbget" id="pkKeySave">שמירה</button>`}</div>
     <button class="lbgo" id="fxGo" ${fxPlaces().length ? '' : 'disabled'}>פתיחת הספרייה</button></div>`;
    $('#pkKeyBtn').onclick = () => { PKS.keyOpen = true; $('#pkKeyRow').hidden = false; const i = $('#pkKey'); if (i) i.focus(); };
    if ($('#pkKey')) $('#pkKey').onkeydown = e => { if (e.key === 'Enter') $('#pkKeySave').click(); };
    $$('[data-fxgone]').forEach(b => b.onclick = async () => { FX.gone.splice(+b.dataset.fxgone, 1); await fxSave(); fxRedraw(); });
    const tickOf = id => J => { const el = document.getElementById('pkbar-' + id); if (!el) return; el.hidden = false; el.querySelector('.pkfill').style.width = (J.total ? Math.round(100 * J.done / J.total) : 0) + '%'; el.querySelector('span').textContent = J.total ? Math.round(100 * J.done / J.total) + '%' : fmtSize(J.done); };
    $$('[data-pkget]').forEach(b => b.onclick = async () => {
      const p = offer.find(x => x.id === b.dataset.pkget); b.disabled = true; b.textContent = 'מוריד…';
      try { const h = await pksDownloadNew(p, tickOf(p.id)); toast(`הורדה הושלמה: ${(PKS.info.get(h.path) || {}).name || p.name}`, 5000); if (LIB.ready) await pksReload(); }
      catch(e) { toast('ההורדה נכשלה: ' + (e.message || e), 8000); }
      fxRedraw();
    });
    $$('[data-pkupd]').forEach(b => b.onclick = async () => {
      const h = PACKS.list[+b.dataset.pkupd]; b.disabled = true; b.textContent = 'בודק…';
      try {
        const v = PKS.info.get(h.path) || {};
        const r = await pksUpdate(h, { ask: true, onTick: tickOf(v.id || h.path) });
        pksNote(h, r.state === 'pending' ? { pending: r.version } : null);
        if (r.state === 'current') toast('הספרייה מעודכנת');
        else if (r.state === 'pending') toast('העדכון הורד, ויושלם בהפעלה הבאה של התוכנה', 6000);
        else if (r.state === 'updated') { toast('הספרייה עודכנה לגרסה ' + r.version, 5000); if (LIB.ready) await pksReload(); }
        else if (r.state === 'token') toast(r.error || 'בלי מפתח גישה אי אפשר לקבל עדכונים לספרייה הזו', 6000);
      } catch(e) { pksNote(h, { err: String(e.message || e) }); toast('העדכון נכשל: ' + (e.message || e), 8000); }
      fxRedraw();
    });
    $('#pkAddFile').onclick = async () => {
      const p = await DESK.pick(false, 'ייבוא קובץ ספרייה או קובץ עדכון', ['okpack', 'okdelta']); if (!p) return;
      if (/\.okdelta$/i.test(p)) { await pksUpdateFromFile(p); fxRedraw(); return; }
      if (PACKS.list.some(h => h.path === p)) { toast('הקובץ כבר בספרייה'); return; }
      const b = $('#pkAddFile'); b.disabled = true; b.textContent = 'מעתיק…';
      PKS.jobs.set('import', { done: 0, total: 0 }); tickOf('import')({ done: 0, total: 0 });
      try {
        const r = await pksImport(p, J => { PKS.jobs.set('import', J); tickOf('import')(J); });
        const info = await DESK.call('pack_open', { path: r.h.path });
        if (r.already) toast(`הספרייה ${info.meta.name || r.h.name} כבר בתוכנה, באותה גרסה`, 5000);
        else { toast(`יובאה הספרייה ${info.meta.name || r.h.name}: ${info.books.length.toLocaleString()} ספרים. הקובץ שבחרתם אינו נחוץ עוד לתוכנה.`, 7000); if (LIB.ready) await pksReload(); }
      } catch(e) { toast('הייבוא נכשל: ' + (e.message || e), 8000); }
      PKS.jobs.delete('import');
      fxRedraw();
    };
    if ($('#pkKeySave')) $('#pkKeySave').onclick = async () => {
      const k = $('#pkKey').value.trim(); if (!k) return;
      DESK.store.set('libKey', k); PKS.index = null; await fxRedraw();
      if (!PKS.keyErr) toast('מפתח הספרייה נשמר', 4000);
    };
    if ($('#pkKeyOff')) $('#pkKeyOff').onclick = async () => { DESK.store.set('libKey', ''); PKS.index = null; fxRedraw(); };
    $$('[data-pkrm2]').forEach(b => b.onclick = async () => {
      const h = PACKS.list[+b.dataset.pkrm2]; if (!h) return;
      const mine = await DESK.call('pack_is_ours', { path: h.path }).catch(() => false);
      const nm = (PKS.info.get(h.path) || {}).name || h.name;
      if (mine && !(await okConfirm(`להסיר את הספרייה "${nm}"?\nהעותק שלה יימחק מהתוכנה, ואפשר יהיה להוריד או לייבא אותה שוב.`, { ok: 'הסרה', danger: true }))) return;
      PACKS.list = PACKS.list.filter(x => x !== h); PKS.info.delete(h.path); await fxSave();
      if (mine) { try { await DESK.call('pack_remove', { path: h.path }); } catch(e) { toast('לא ניתן היה למחוק את הקובץ: ' + (e.message || e), 7000); } }
      if (LIB.ready) await pksReload();
      fxRedraw();
    });
    // export: the program's copy of a pack to a file the user chooses (a disk on key for a computer without the
    // internet; there it is added with "קובץ ספרייה"). Only the program's own copy is read; it is never changed.
    $$('[data-pkexp]').forEach(b => b.onclick = async () => {
      const h = PACKS.list[+b.dataset.pkexp]; if (!h) return;
      const v = PKS.info.get(h.path) || {};
      const nm = String(v.name || h.name || 'מאגר').replace(/[\\/:*?"<>|]+/g, ' ').trim();
      const dest = await DESK.saveAs(`${nm}${v.version ? ' ' + v.version : ''}.okpack`); if (!dest) return;
      const key = 'export:' + h.path, tick = tickOf(v.id || h.path);
      b.disabled = true;
      try {
        const r = await DESK.call('pack_export', { path: h.path, dest });
        await pksWatch(key, r.job, 0, J => tick(J), 'הייצוא');
        toast(`המאגר "${v.name || h.name}" יוצא לקובץ. במחשב האחר מוסיפים אותו בהגדרות ← מקומות הספרייה ← קובץ ספרייה.`, 8000);
      } catch(e) { toast('הייצוא נכשל: ' + (e.message || e), 8000); }
      fxRedraw();
    });
    $$('[data-pkgone2]').forEach(b => b.onclick = async () => { PACKS.gone.splice(+b.dataset.pkgone2, 1); await fxSave(); fxRedraw(); });
    $('#fxAdd').onclick = async () => { if (await fxAddDir()) fxRedraw(); };
    $$('[data-fxrm]').forEach(b => b.onclick = async () => { await fxRemoveDir(+b.dataset.fxrm); fxRedraw(); });
    $$('[data-fxoff]').forEach(b => b.onclick = async () => { FX.handles[b.dataset.fxoff] = null; await fxSave(); fxRedraw(); });
    $('#fxGo').onclick = async () => { if (typeof setClose === 'function') setClose(); CACHE.clear(); await fxOpenLibrary(); fxOpened(); };
    fxSetupExtras(); // folders that are not found now, the restore button after a wipe
  };
  window.fxSetupOld = fxSetupOld; // the older screen (folders and Otzaria), kept for reference
}
