/* =====================================================================
   ההגדרות של המסגרת: רוחב הספר (בתצוגת הספרים ← כתב), פתיחת ספרים בלשונית חדשה ונעיצת החלונית (בכללי);
   (המדריך נמצא ב"הגדרות מערכת", ב־39-settings.js.)
   ===================================================================== */
{
  const ss0 = setSections;
  setSections = function(){
    const secs = ss0();
    // the width of the book goes with the font (as in Otzaria); the tabs and the library panel are the program's, in כללי
    const text = secs.find(s => s.id === 'text'), app = secs.find(s => s.id === 'app');
    const kt = text && text.groups.find(g => g.name === 'כתב');
    if (kt) kt.rows.push(
      Object.assign(seg('pageW', 'רוחב הספר', 'מקצה לקצה, או ברוחב מוגבל', [['full', 'כל הרוחב'], ['a4', 'דף A4'], ['cm', 'רוחב אחר']]), {
        subOn: () => S.pageW === 'cm', sub: () => [rng('pageCm', 'רוחב בס״מ', '', 10, 60)] }));
    if (text) text.groups.push({ name: 'מסמכי PDF', rows: [
      Object.assign(seg('pdfBar', 'סרגל הניווט והתצוגה', 'מעבר בין עמודים, גודל התצוגה והכלים של מסמך PDF', [['bottom', 'מתחת לספר'], ['top', 'מעל הספר']]), { after: () => { if (typeof pdfBarPlace === 'function') pdfBarPlace(); } }),
    ] });
    if (app) app.groups.push({ name: 'חלון ולשוניות', rows: [
      Object.assign(seg('startAt', 'בפתיחת התוכנה', 'להמשיך מהמקום שבו עצרתם, עם כל הלשוניות, או להתחיל בלשונית אחת של דף הבית', [['last', 'המקום האחרון'], ['home', 'דף הבית']]), { get: () => S.startAt === 'home' ? 'home' : 'last' }),
      Object.assign(sw('bookNewTab', 'כל ספר בלשונית חדשה', 'ספר שנבחר נפתח בלשונית משלו. כשכבוי, הוא מחליף את הספר שבלשונית הנוכחית'), { on: () => S.bookNewTab !== false }),
      Object.assign(seg('histMax', 'ספרים אחרונים בהיסטוריה', 'כמה מקומות אחרונים נשמרים ומוצגים בהיסטוריה של חלונית הספרייה', [[30, '30'], [60, '60'], [100, '100'], [150, '150'], [200, '200']]), {
        get: () => histMax(),
        after: () => { S.history = (S.history || []).slice(0, histMax()); save(); if (typeof sideDraw === 'function') sideDraw(); } }),
      Object.assign(sw('sidePin', 'חלונית הספרייה נעוצה', 'נשארת פתוחה כשבוחרים ספר. כשאינה נעוצה, היא נסגרת והספר נפרס על כל הרוחב'), { on: () => !!S.sidePin }),
    ] });
    return secs;
  };
}
