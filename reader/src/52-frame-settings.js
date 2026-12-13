/* =====================================================================
   ההגדרות של המסגרת: פתיחת ספרים בלשונית חדשה, רוחב הספר, נעיצת החלונית;
   המדריך עובר ל"עזרה ואודות".
   ===================================================================== */
{
  const ss0 = setSections;
  setSections = function(){
    const secs = ss0();
    const read = secs.find(s => s.id === 'read');
    if (read) read.groups.unshift({ name: 'פתיחה ופריסה', rows: [
      Object.assign(sw('bookNewTab', 'כל ספר בלשונית חדשה', 'ספר שנבחר נפתח בלשונית משלו. כשכבוי, הוא מחליף את הספר שבלשונית הנוכחית'), { on: () => S.bookNewTab !== false }),
      Object.assign(seg('pageW', 'רוחב הספר', 'מקצה לקצה, או ברוחב מוגבל', [['full', 'כל הרוחב'], ['a4', 'דף A4'], ['cm', 'רוחב אחר']]), { after: () => setShow('read') }),
      ...(S.pageW === 'cm' ? [rng('pageCm', 'רוחב בס״מ', '', 10, 60)] : []),
      Object.assign(sw('sidePin', 'חלונית הספרייה נעוצה', 'נשארת פתוחה כשבוחרים ספר. כשאינה נעוצה, היא נסגרת והספר נפרס על כל הרוחב'), { on: () => !!S.sidePin }),
    ] });
    const about = secs.find(s => s.id === 'about');
    if (about) {
      about.name = 'עזרה ואודות';
      // the guide first, in place of the old row that opened it in the same tab (and only once)
      const old = about.groups.findIndex(g => g.name === 'עזרה');
      const rest = old >= 0 ? about.groups.splice(old, 1)[0].rows.slice(1) : [];
      about.groups.splice(1, 0, { name: 'עזרה', rows: [act('מדריך לתוכנה', 'הסבר על כל חלקי התוכנה, עם תמונות', 'פתיחה', () => { setClose(); openInNewTab({ guide: 1 }); }), ...rest] });
    }
    return secs;
  };
}
