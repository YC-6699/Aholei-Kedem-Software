/* =====================================================================
   ייצוא ספר לקובץ: ספרים שבתוך מאגר (חבילות ספרים, מאגר אוצריא) אינם
   קבצים בדיסק, ולכן אפשר לשמור כל ספר כקובץ Word או כקובץ טקסט.
   ===================================================================== */
/** the book as a Word document (HTML that Word opens), headings kept as headings */
function bookToWord(title, text){
  const body = text.split(/\r?\n/).map(L => {
    const hm = L.match(/^\s*<h([1-6])[^>]*>([\s\S]*?)<\/h\1>\s*$/i);
    if (hm) return `<h${hm[1]}>${hm[2]}</h${hm[1]}>`;
    return L.trim() ? `<p>${L}</p>` : '';
  }).join('\n');
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:David;font-size:13pt;direction:rtl}p{direction:rtl;text-align:justify;margin:0 0 6pt}h1,h2,h3,h4,h5,h6{direction:rtl;font-family:David}</style></head><body dir="rtl">\n${body}\n</body></html>`;
}
/** the book as plain text: headings and paragraphs, no tags */
function bookToPlain(text){
  return text.split(/\r?\n/).map(L => stripTags(L).replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim()).join('\r\n').replace(/(\r\n){3,}/g, '\r\n\r\n');
}
const exportName = f => String(f.title || f.name || 'ספר').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'ספר';
let openExportBook; // set in 83-book-menu.js (the book's menu ⋯ → ייצוא → ייצוא לטקסט)
