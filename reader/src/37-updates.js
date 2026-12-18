
/* =====================================================================
   עדכון התוכנה: בדיקה אם יצאה גרסה חדשה, הודעה, והתקנה בלחיצה אחת.
   שום דבר לא יורד למחשב עד שהמשתמש לוחץ "עדכון"; קובץ העדכון חתום, והתוכנה
   מתקינה אותו רק אם החתימה נכונה.
   ===================================================================== */
/** @type {{info: Reader.Update | null, busy: boolean, checked: number, [key: string]: any}} */
const UPD = { info: null, busy: false, checked: 0 };
async function updCheck(){
  if (!DESK.T) return null;
  UPD.info = await DESK.T.invoke('update_check');
  UPD.checked = Date.now();
  return UPD.info;
}
// the window and the notice are drawn by 63-update-window.js (updNotice, openUpdatePanel, updInstall); updBanner is in 64-update-auto.js
// a quiet check a little after the program starts (never in the way, never when there is no internet)
if (DESK.T) setTimeout(async () => {
  if (S.updAuto === false || !isMainWin()) return;
  try { const u = await updCheck(); if (u && u.version) updBanner(u); } catch(e) { console.warn('update check', e); }
}, 8000);
