/* =====================================================================
   ספרים שהוספתי – שמירה בתוך התוכנה (בלי צורך לגעת בתיקיות)
   ===================================================================== */
const ADDED_ROOT = 'ספרים שהוספתי';
async function addedFiles(){ try { const db = await IDB.open(); return await new Promise(res => { const out = []; const rq = db.transaction('files').objectStore('files').openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(out); out.push({ key: c.key, ...c.value }); c.continue(); }; rq.onerror = () => res(out); }); } catch(e) { return []; } }
function openAddBooks(preFiles){
  const folders = [...new Set(LIB.files.filter(f => f.dirs[0] === ADDED_ROOT).map(f => f.dirs.slice(1).join('/')).filter(Boolean))];
  const titles = LIB.files.filter(f => f.supported && f.role == null).slice(0, 5000);
  const body = openPanel('הוספת ספרים', `
   <div id="drop" class="drop">גררו לכאן קבצים<br><small>Word (doc/docx), PDF, ODT, טקסט, JSON, Excel של סינופסיס</small><br><button class="pbtn pri" id="abPick">בחירת קבצים מהמחשב</button><input type="file" id="abIn" multiple accept=".txt,.doc,.docx,.pdf,.odt,.json,.xlsx" style="display:none"></div>
   <div id="abList"></div>
   <div class="row"><label>תיקייה בספרייה</label><input id="abFolder" list="abFl" placeholder="למשל: פירושים על המשנה" style="flex:1"><datalist id="abFl">${folders.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
   <div class="row"><label>זהו פירוש על</label><input id="abOn" list="abTl" placeholder="(לא חובה) שם הספר שעליו נכתב" style="flex:1"><datalist id="abTl">${titles.map(x => `<option value="${esc(x.title)}">`).join('')}</datalist></div>
   <div class="row"><label>זהו תרגום/מקור של</label><input id="abPair" list="abTl" placeholder="(לא חובה) יוצג טור מול טור" style="flex:1"></div>
   <div class="row"><button class="pbtn pri" id="abSave" disabled>הוספה לספרייה</button></div>
   <div class="notice">הקבצים נשמרים בתוך התוכנה (בתיקייה "${ADDED_ROOT}" ברשימת הספרים), ולא משנים דבר בתיקיות שלכם. אפשר גם פשוט להעתיק קבצים לתיקיית הספרייה וללחוץ "סריקה מחדש".</div>
   <h4>ספרים שהוספתם</h4><div id="abMine" class="loading">…</div>`);
  let files = preFiles ? [...preFiles] : [];
  const draw = () => { $('#abList').innerHTML = files.map((f, i) => `<div class="res">${esc(f.name)} <small>(${Math.round(f.size / 1024)} KB)</small> <a href="#" data-x="${i}">הסר</a></div>`).join(''); $('#abSave').disabled = !files.length; $$('[data-x]', body).forEach(a => a.onclick = ev => { ev.preventDefault(); files.splice(+a.dataset.x, 1); draw(); }); };
  draw();
  $('#abPick').onclick = () => $('#abIn').click();
  $('#abIn').onchange = ev => { files.push(...ev.target.files); draw(); };
  const dz = $('#drop');
  dz.ondragover = ev => { ev.preventDefault(); dz.classList.add('over'); };
  dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = ev => { ev.preventDefault(); dz.classList.remove('over'); files.push(...ev.dataTransfer.files); draw(); };
  $('#abSave').onclick = async () => {
    const folder = $('#abFolder').value.trim().replace(/[\\/]+/g, '/').replace(/^\/|\/$/g, '');
    const paths = [];
    for (const f of files) { const key = ADDED_ROOT + '/' + (folder ? folder + '/' : '') + f.name; await IDB.put('files', key, { name: f.name, blob: f, t: Date.now() }); paths.push(key); }
    if (!LIB.roots.some(r => r.idb)) LIB.roots.push({ name: ADDED_ROOT, idb: true });
    await scanLibrary(); afterScanQuiet();
    const on = $('#abOn').value.trim(), pr = $('#abPair').value.trim();
    const findT = t => LIB.files.find(x => x.title === t) || LIB.files.find(x => norm(x.title) === norm(t));
    if (on) { const t = findT(on); if (t) for (const p of paths) S.overrides[p] = { path: t.path, label: LIB.byPath.get(p)?.name || '', role: 'comm' }; }
    if (pr) { const t = findT(pr); if (t && paths[0]) { S.pairs = S.pairs || {}; S.pairs[paths[0]] = t.path; S.pairs[t.path] = paths[0]; } }
    save(); if (on) { buildLinks(); buildTree(); }
    toast(`נוספו ${files.length} ספרים`);
    closePanel();
    if (paths[0]) go({ p: paths[0] });
  };
  addedFiles().then(list => { const el = $('#abMine'); if (!el) return; el.className = ''; el.innerHTML = list.length ? list.map(x => `<div class="res" data-open="${esc(x.key)}">${esc(x.key.slice(ADDED_ROOT.length + 1))} <a href="#" data-del="${esc(x.key)}" style="float:left">מחק</a></div>`).join('') : '<div class="empty">עדיין לא הוספתם ספרים</div>';
    $$('[data-del]', el).forEach(a => a.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); if (!(await okConfirm('למחוק את "' + a.dataset.del + '" מהתוכנה?\nהקובץ המקורי במחשב לא יימחק.', { ok: 'מחיקה', danger: true }))) return; await IDB.del('files', a.dataset.del); await scanLibrary(); afterScanQuiet(); openAddBooks(); });
    $$('[data-open]', el).forEach(d => d.onclick = () => go({ p: d.dataset.open })); });
}
function afterScanQuiet(){ refsRefresh(); buildSynIndex(); loadIndex(); }
document.addEventListener('dragover', ev => { if (ev.dataTransfer && [...ev.dataTransfer.types].includes('Files')) ev.preventDefault(); });
document.addEventListener('drop', ev => { if (ev.target.closest && ev.target.closest('#drop')) return; if (ev.dataTransfer && ev.dataTransfer.files.length) { ev.preventDefault(); openAddBooks(ev.dataTransfer.files); } });

