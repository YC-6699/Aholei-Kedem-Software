
/* =====================================================================
   עדכון בסגירת התוכנה (בחירת ידידיה): כשהבדיקה האוטומטית מוצאת גרסה חדשה,
   היא יורדת ברקע (החתימה נבדקת), ומותקנת כשסוגרים את התוכנה – בלי לחיצה
   ובלי לפתוח את התוכנה מחדש. ההגדרה: הגדרות ← עזרה ואודות ← עדכוני התוכנה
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
    if (v && updOnClose()) toast(`גרסה ${v} של @@APP_NAME@@ ירדה, ותותקן כשתסגור את התוכנה`);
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
