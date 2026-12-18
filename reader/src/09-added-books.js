/* =====================================================================
   ספרים שהוספתי – שמירה בתוך התוכנה (בלי צורך לגעת בתיקיות)
   ===================================================================== */
const ADDED_ROOT = 'ספרים שהוספתי';
/** the files an older version kept in the window's own storage (09-added-store.ts sends them to the engine, once) */
async function addedFiles(){ try { const db = await IDB.open(); return await new Promise(res => { const out = []; const rq = db.transaction('files').objectStore('files').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(out); out.push({ key: c.key, ...c.value }); c.continue(); }; rq.onerror = () => res(out); }); } catch(e) { return []; } }
function openAddBooks(preFiles){
  const body = openPanel('הוספת ספרים', `
   <div id="drop" class="drop">גררו לכאן קבצים של ספרים<br><small>Word (doc/docx), PDF, ODT, טקסט, JSON, Excel של סינופסיס</small><br><button class="pbtn pri" id="abPick">בחירת קבצים מהמחשב</button><input type="file" id="abIn" multiple accept=".txt,.doc,.docx,.pdf,.odt,.json,.xlsx" style="display:none"></div>
   <div id="abList"></div>
   <div id="abOpts" hidden>
    <div class="row"><button class="pbtn pri" id="abSave" disabled>הוספה לספרייה</button></div>
   </div>
   <div class="notice">הספרים נשמרים בתוך התוכנה, בתיקייה "${ADDED_ROOT}" ברשימת הספרים. הקבצים שלכם לא משתנים.<br>קובץ ספרייה (okpack) או קובץ עדכון (okdelta) מוסיפים בהגדרות ← מקומות הספרייה ← "קובץ ספרייה".</div>
   <h4>ספרים שהוספתם</h4><div id="abMine" class="loading">…</div>`);
  let files = [];
  const take = list => { const r = packFilesSplit(list); files.push(...r.books); if (r.packs.length) packFilesDropped(r.packs); };
  const draw = () => { $('#abList').innerHTML = files.map((f, i) => `<div class="res">${esc(f.name)} <small>(${Math.round(f.size / 1024).toLocaleString()} KB)</small> <a href="#" data-x="${i}">הסר</a></div>`).join(''); $('#abSave').disabled = !files.length; $('#abOpts').hidden = !files.length; $$('[data-x]', body).forEach(a => a.onclick = ev => { ev.preventDefault(); files.splice(+a.dataset.x, 1); draw(); }); };
  if (preFiles) take(preFiles);
  draw();
  $('#abPick').onclick = () => $('#abIn').click();
  $('#abIn').onchange = ev => { take(ev.target.files); draw(); };
  const dz = $('#drop');
  dz.ondragover = ev => { ev.preventDefault(); dz.classList.add('over'); };
  dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = ev => { ev.preventDefault(); dz.classList.remove('over'); take(ev.dataTransfer.files); draw(); };
  $('#abSave').onclick = async () => {
    const btn = $('#abSave'), paths = []; btn.disabled = true;
    // the engine keeps a copy of each file (09-added-store.ts); no settings in this window: the owner's decision
    for (const [i, f] of files.entries()) {
      btn.textContent = files.length > 1 ? `מוסיף ${i + 1}/${files.length}…` : 'מוסיף…';
      try { await addedSend(f, f.name); paths.push(ADDED_ROOT + '/' + f.name); }
      catch(e) { toast(`"${f.name}" לא נוסף: ${e && e.message || e}`, 8000); }
    }
    if (!paths.length) { btn.disabled = false; btn.textContent = 'הוספה לספרייה'; return; }
    await addedPlace(); await scanLibrary(); afterScanQuiet();
    toast(paths.length === 1 ? 'נוסף ספר אחד' : `נוספו ${paths.length} ספרים`);
    closePanel();
    go({ p: paths[0] });
  };
  DESK.call('added_info', {}).then(info => { const el = $('#abMine'); if (!el) return; el.className = ''; el.innerHTML = info.files.length ? info.files.map(x => `<div class="res" data-open="${esc(ADDED_ROOT + '/' + x.name)}">${esc(x.name)} <a href="#" data-del="${esc(x.name)}" style="float:left">מחק</a></div>`).join('') : '<div class="empty">עדיין לא הוספתם ספרים</div>';
    $$('[data-del]', el).forEach(a => a.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); if (!(await okConfirm('למחוק את "' + a.dataset.del + '" מהתוכנה?\nהקובץ המקורי במחשב לא יימחק.', { ok: 'מחיקה', danger: true }))) return; await DESK.call('added_remove', { name: a.dataset.del }); await addedPlace(); await scanLibrary(); afterScanQuiet(); openAddBooks(); });
    $$('[data-open]', el).forEach(d => d.onclick = () => go({ p: d.dataset.open })); });
}
/** after a scan that only added or removed books while the program is open (afterScan: after a whole one) */
function afterScanQuiet(){
  refsRefresh(); buildSynIndex(); loadIndex();
  libShowAgain();                  // the books' numbers changed: the view is drawn again where it was (09-renumber.ts)
  setTimeout(corpBooksPrep, 2500); // the lists of the "choose a text" window (34-clean-look.js)
  setTimeout(fastSync, 2000);      // the engine's index keeps in step with the library (40-fast-search.js)
}
document.addEventListener('dragover', ev => { if (ev.dataTransfer && [...ev.dataTransfer.types].includes('Files')) ev.preventDefault(); });
// a library file (app.json → packExt, ".eshkolot": a whole library or an update to one, told apart by what is inside;
// the older .okpack / .okdelta are still taken) is never a book: dropped anywhere, it goes to the library's import
// (the window gets no path for a dropped file, so the user picks it once more in the import's own file window)
const PACK_EXT = '@@PACK_EXT@@';
const PACK_EXTS = [PACK_EXT, 'okpack', 'okdelta'];
const PACK_FILE_RE = new RegExp('\\.(' + PACK_EXTS.join('|') + ')$', 'i');
function packFilesSplit(list){ const all = [...(list || [])]; return { packs: all.filter(f => PACK_FILE_RE.test(f.name)), books: all.filter(f => !PACK_FILE_RE.test(f.name)) }; }
async function packFilesDropped(packs){
  const f = packs[0], upd = /\.okdelta$/i.test(f.name) || /^עדכון/.test(f.name), nm = f.name.replace(PACK_FILE_RE, '');
  const size = f.size >= 1073741824 ? (f.size / 1073741824).toFixed(1) + ' ג׳יגה' : Math.max(1, Math.round(f.size / 1048576)) + ' מגה';
  const ok = await okConfirm(upd
    ? `"${nm}" הוא קובץ עדכון לספרייה שכבר מותקנת, ולא ספר.\nבחלון שייפתח בחרו אותו שוב, והתוכנה תעדכן את הספרייה.`
    : `"${nm}" הוא קובץ ספרייה (${size}), ולא ספר.\nבחלון שייפתח בחרו אותו שוב, והתוכנה תעתיק אותו אליה ותוסיף את הספרים שבו לרשימה.`,
    { title: upd ? 'עדכון ספרייה' : 'ייבוא ספרייה', ok: 'בחירת הקובץ' });
  if (!ok) return;
  if (document.getElementById('abPick')) closePanel();
  setOpenAt(['lib', 'places']);
  for (let i = 0; i < 50; i++) { const b = document.getElementById('pkAddFile'); if (b && !b.disabled) { b.click(); return; } await new Promise(r => setTimeout(r, 100)); }
}
document.addEventListener('drop', ev => {
  if (ev.target.closest && ev.target.closest('#drop')) return;
  if (!(ev.dataTransfer && ev.dataTransfer.files.length)) return;
  ev.preventDefault();
  const r = packFilesSplit(ev.dataTransfer.files);
  if (r.books.length) openAddBooks(r.books);
  if (r.packs.length) packFilesDropped(r.packs);
});

