
/* =====================================================================
   עדכון בסגירת התוכנה (בחירת ידידיה): כשהבדיקה האוטומטית מוצאת גרסה חדשה,
   היא יורדת ברקע (החתימה נבדקת), ומותקנת כשסוגרים את התוכנה – בלי לחיצה
   ובלי לפתוח את התוכנה מחדש. ההגדרה: הגדרות ← הגדרות מערכת ← עדכוני התוכנה
   (S.updClose, פעילה כברירת מחדל). כשהיא כבויה – ההודעה הרגילה (updBanner).
   ===================================================================== */
UPD.pending = null;               // the version downloaded and waiting for the program to close
const updOnClose = () => S.updAuto !== false && S.updClose !== false;
async function updFetch(u){
  if (UPD.fetching || !DESK || !DESK.T) return null;
  UPD.fetching = true;
  try {
    const v = await DESK.T.invoke('update_fetch');
    UPD.pending = v || null;
    if (v && updOnClose()) updReadyCard(v);
    return v;
  } catch(e) { console.warn('update fetch', e); return null; }
  finally { UPD.fetching = false; }
}
// the automatic check (37-updates.js) shows its notice through updBanner: with the setting on, download instead
const updBanner0 = updBanner;
updBanner = function(u){
  if (!u || !u.version || S.updSkip === u.version) return;
  if (updOnClose()) { updFetch(u).then(v => { if (!v) updBanner0(u); }); return; }
  return updBanner0(u);
};
// turned off: the downloaded version is forgotten (nothing is installed on close)
function updCloseChanged(){
  if (!updOnClose() && UPD.pending && DESK && DESK.T) { DESK.T.invoke('update_drop').catch(() => {}); UPD.pending = null; }
}

/* the version is ready: a small card (like the notice of a new version) with a button that opens the program
   again on the new version now; "אחר כך" leaves it to be installed when the program is closed.
   Shown once for each version, also when the check every few hours (65-checks-periodic.js) finds it again. */
function updReadyCard(v){
  if (UPD.readyShown === v || $('#updReady')) return;
  UPD.readyShown = v;
  const d = document.createElement('div'); d.id = 'updReady'; d.className = 'updcard'; d.setAttribute('role', 'status');
  d.innerHTML = `<div class="updcard-ic">${ICON('download')}</div>
    <div class="updcard-t"><b>גרסה ${esc(v)} ירדה</b><small>הפעילו מחדש את התוכנה כדי לעבור אליה. אחרת היא תותקן כשתסגרו את התוכנה.</small></div>
    <button class="updcard-go" id="updRestart">הפעלה מחדש</button>
    <button class="updcard-what" id="updReadyLater">אחר כך</button>`;
  document.body.appendChild(d);
  const gone = () => { d.classList.add('out'); setTimeout(() => d.remove(), 180); };
  // the update window installs the downloaded version at once and opens the program again (its progress shows there)
  $('#updRestart').onclick = () => { d.remove(); try { save(); } catch(e) {} openUpdatePanel(true); };
  $('#updReadyLater').onclick = gone;
}
