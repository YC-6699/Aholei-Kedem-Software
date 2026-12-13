
/* =====================================================================
   עדכון התוכנה: בדיקה אם יצאה גרסה חדשה, הודעה, והתקנה בלחיצה אחת.
   שום דבר לא יורד למחשב עד שהמשתמש לוחץ "עדכון"; קובץ העדכון חתום, והתוכנה
   מתקינה אותו רק אם החתימה נכונה.
   ===================================================================== */
const UPD = { info: null, busy: false, checked: 0 };
async function updCheck(){
  if (!DESK || !DESK.T) return null;
  UPD.info = await DESK.T.invoke('update_check');
  UPD.checked = Date.now();
  return UPD.info;
}
const updNotes = s => s ? `<div class="notice" style="white-space:pre-wrap;max-height:180px;overflow:auto">${esc(String(s).slice(0, 3000))}</div>` : '';
// the notice at the top of the window, when a new version is found
function updBanner(u){
  if ($('#updBar') || S.updSkip === u.version) return;
  const d = document.createElement('div'); d.id = 'updBar'; d.setAttribute('role', 'status');
  d.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:99998;max-width:720px;background:var(--paper);color:var(--ink);border:1px solid var(--gold);border-radius:10px;padding:10px 14px;box-shadow:0 6px 22px rgba(0,0,0,.22);font-size:15px;display:flex;gap:10px;align-items:center;direction:rtl';
  d.innerHTML = `<span>יצאה גרסה חדשה של @@APP_NAME@@: <b>${esc(u.version)}</b> <small style="color:var(--muted)">(מותקנת: ${esc(u.current)})</small></span><button class="pbtn pri" id="updNow">עדכון עכשיו</button><button class="pbtn" id="updWhat">מה חדש?</button><button class="pbtn" id="updLater">אחר כך</button>`;
  document.body.appendChild(d);
  $('#updNow').onclick = () => { d.remove(); openUpdatePanel(true); };
  $('#updWhat').onclick = () => { d.remove(); openUpdatePanel(); };
  $('#updLater').onclick = () => d.remove();
}
async function openUpdatePanel(startNow){
  const body = openPanel('עדכון התוכנה', `<div id="updBody"><div class="notice">בודק אם יצאה גרסה חדשה…</div></div>`);
  const box = $('#updBody', body);
  let u;
  try { u = await updCheck(); }
  catch(e) { box.innerHTML = `<div class="notice">לא ניתן היה לבדוק עדכונים (אין חיבור לאינטרנט?).<br><small>${esc(String(e.message || e))}</small></div><div class="row"><button class="pbtn" id="updRetry">ניסיון נוסף</button></div>`; $('#updRetry').onclick = () => openUpdatePanel(); return; }
  const auto = `<label class="chk"><input type="checkbox" id="updAuto" ${S.updAuto === false ? '' : 'checked'}> לבדוק לבד בכל הפעלה אם יצאה גרסה חדשה</label>`;
  if (!u || !u.version) {
    box.innerHTML = `<div class="notice">התוכנה מעודכנת. הגרסה המותקנת: <b>${esc(u ? u.current : '')}</b></div>${auto}`;
  } else {
    box.innerHTML = `<div class="notice">יצאה גרסה חדשה: <b>${esc(u.version)}</b> · מותקנת אצלך: ${esc(u.current)}</div>${updNotes(u.notes)}
      <div class="notice" style="font-size:13px">העדכון מוריד את הגרסה החדשה, מתקין אותה ופותח את התוכנה מחדש. הספרים, הסימניות, ההערות וההגדרות נשארים כמו שהם.</div>
      <div id="updProg" style="display:none"><div style="height:10px;border:1px solid var(--line);border-radius:6px;overflow:hidden"><div id="updFill" style="height:100%;width:0;background:var(--accent)"></div></div><div id="updTxt" style="font-size:13px;color:var(--muted);margin-top:4px"></div></div>
      <div class="row"><button class="pbtn pri" id="updGo">עדכון עכשיו</button><button class="pbtn" id="updSkip">לדלג על הגרסה הזאת</button></div>${auto}`;
    $('#updGo').onclick = () => updInstall();
    $('#updSkip').onclick = () => { S.updSkip = u.version; save(); closePanel(); toast('לא תוצג שוב הודעה על גרסה ' + u.version); };
    if (startNow) updInstall();
  }
  $('#updAuto').onchange = e => { S.updAuto = e.target.checked; save(); };
}
window.__okUpdateProgress = function(done, total){
  const f = $('#updFill'), t = $('#updTxt'); if (!f) return;
  const mb = n => (n / 1048576).toFixed(1);
  if (total) { f.style.width = Math.min(100, done * 100 / total).toFixed(1) + '%'; t.textContent = done >= total ? 'מתקין… התוכנה תיפתח מחדש בעוד רגע' : `מוריד: ${mb(done)} מתוך ${mb(total)} מ״ב`; }
  else t.textContent = `מוריד: ${mb(done)} מ״ב`;
};
async function updInstall(){
  if (UPD.busy) return; UPD.busy = true;
  $('#updProg').style.display = ''; $('#updGo').disabled = true; $('#updSkip').disabled = true; $('#updTxt').textContent = 'מתחיל להוריד…';
  try { await DESK.T.invoke('update_install'); }
  catch(e) { UPD.busy = false; $('#updGo').disabled = false; $('#updSkip').disabled = false; $('#updTxt').textContent = 'העדכון נכשל: ' + String(e.message || e) + ' – התוכנה נשארה כמו שהייתה.'; }
}
// a quiet check a little after the program starts (never in the way, never when there is no internet)
if (DESK && DESK.T) setTimeout(async () => {
  if (S.updAuto === false || !isMainWin()) return;
  try { const u = await updCheck(); if (u && u.version) updBanner(u); } catch(e) { console.warn('update check', e); }
}, 8000);
