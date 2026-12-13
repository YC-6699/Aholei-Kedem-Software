/* =====================================================================
   בדיקה חוזרת כל 6 שעות, כל עוד התוכנה פתוחה: אם יצאה גרסה חדשה של התוכנה,
   ואם הספריות התעדכנו. בפתיחה הבדיקות נעשות כמו קודם (37-updates.js,
   43-pack-setup.js); כאן רק החזרה עליהן למי שהתוכנה פתוחה אצלו ימים.
   כל בדיקה היא קובץ קטן (כמה קילובייט); מה שיורד הוא רק מה שחדש באמת.
   החלון הראשי בלבד, ולפי אותן הגדרות (S.updAuto, S.packAuto).
   ===================================================================== */
const CHECK_EVERY = 6 * 3600e3;
async function checksPeriodic(){
  if (!DESK || !DESK.T || !isMainWin()) return;
  if (S.updAuto !== false && !UPD.busy) {
    try { const u = await updCheck(); if (u && u.version) updBanner(u); } catch(e) { console.warn('update check', e); }
  }
  // the libraries: the same check as at start (it does nothing while one runs, or when turned off)
  if (S.packAuto !== false && typeof PKS !== 'undefined' && PKS.autoUpdate) {
    try { await PKS.autoUpdate(); } catch(e) { console.warn('pack check', e); }
  }
}
// one timer, every six hours (a computer that slept: the timer goes on when it wakes)
if (typeof DESK !== 'undefined' && DESK && DESK.T) setInterval(checksPeriodic, CHECK_EVERY);
