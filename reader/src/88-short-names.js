/* =====================================================================
   שמות קצרים ברשימת הספרייה (בקשת הבעלים, דצמבר 2026): בתוך תיקייה שכמה
   מספריה הם "X על …" (תרגום אונקלוס על בראשית, רד"ק על יהושע) הרשימה
   כותבת רק את מה שאחרי "על" (בראשית, יהושע): שם התיקייה נשאר למעלה בגלילה,
   והוא אומר של מי הספרים. אם כולם אחר כך "Y, …" (משנה תורה, הלכות …) גם זה
   יורד, וכן "משנה", "תלמוד ירושלמי" או "מסכת" שבראש כולם. רק בתצוגה של
   הרשימה ושל הספרייה המלאה: הלשוניות, שורת הניווט, החיפוש וסינון הרשימה כותבים את השם המלא, והוא גם בתיאור הצף של השורה.
   ===================================================================== */
const SHORT_ON = ' על ';
const SHORT_LEADS = ['תלמוד ירושלמי ', 'תלמוד בבלי ', 'ירושלמי ', 'משנה ', 'מסכת '];
/** the label of each book of ONE folder (Map: book → label); a book that keeps its name is not in it */
function shortNames(files){
  const out = new Map();
  if (!files || files.length < 2) return out;
  const nameOf = f => f.name || f.title || '';
  const by = new Map();
  for (const f of files) {
    const t = nameOf(f), i = t.indexOf(SHORT_ON); if (i <= 0) continue;
    const rest = t.slice(i + SHORT_ON.length).trim(); if (!rest) continue;
    const p = t.slice(0, i); if (!by.has(p)) by.set(p, []); by.get(p).push([f, rest]);
  }
  for (const g of by.values()) {
    if (g.length < 2) continue;
    // all of them "Y, …": Y goes too (משנה תורה, הלכות קריאת שמע → הלכות קריאת שמע)
    // or all of them "משנה …", "תלמוד ירושלמי …", "מסכת …": the name of the base book goes too (משנה עירובין → עירובין)
    const c = g[0][1].indexOf(', ');
    const leads = (c > 0 ? [g[0][1].slice(0, c + 2)] : []).concat(SHORT_LEADS);
    const lead = leads.find(l => g.every(([, r]) => r.startsWith(l) && r.length > l.length)) || '';
    for (const [f, r] of g) out.set(f, r.slice(lead.length));
  }
  // two books never get the same label, and a label never stands for another book of the folder
  const count = new Map(); for (const f of files) { const l = out.get(f) ?? nameOf(f); count.set(l, (count.get(l) || 0) + 1); }
  for (const [f, l] of [...out]) if (count.get(l) > 1) out.delete(f);
  return out;
}
