/* Ctrl+F: the search in the open book ("חיפוש בטקסט", this book). A PDF that has no text layer (a scan
   without OCR) cannot be searched: the search window then opens with a notice saying so, instead of
   searching and finding nothing (the owner's request, Dec 2026). */
const PDF_NOTEXT = new Map();   // path -> true when the PDF has no text to search
async function pdfHasNoText(f){
  if (!f || !/\.pdf$/i.test(f.path || f.name || '')) return false;
  if (PDF_NOTEXT.has(f.path)) return PDF_NOTEXT.get(f.path);
  let t = '';
  try { t = await getBookText(f); } catch(e) { t = ''; }
  // the engine converts such a PDF into its own notice (booktext.rs: "…אין שכבת טקסט (כנראה סריקה…");
  // otherwise the converted text has a heading for every page (<h2>עמוד …</h2>): only letters outside them count
  if (/אין שכבת טקסט \(כנראה סריקה/.test(t)) { PDF_NOTEXT.set(f.path, true); return true; }
  const body = String(t || '').replace(/<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>/g, ' ').replace(/<[^>]+>/g, ' ');
  const letters = (body.match(/[א-תA-Za-z]/g) || []).length;
  const none = letters < 30;
  PDF_NOTEXT.set(f.path, none);
  return none;
}
{
  const os0 = openSearch;
  openSearch = function(scope){
    const r = os0.apply(this, arguments);
    const f = ST.bookId != null ? LIB.files[ST.bookId] : null;
    if (f && (scope === 'book' || !scope)) pdfHasNoText(f).then(none => {
      if (!none || !$('#sq') || ($('#ssc') && $('#ssc').value !== 'book')) return;
      const st = $('#sstat');
      if (st) { st.className = 'notext'; st.innerHTML = `<b>בספר הזה אין שכבת טקסט.</b> הוא סרוק כתמונה, ולכן אי אפשר לחפש בו מילים. אפשר לבחור למעלה לחפש בתיקייה או בכל הספרייה.`; }
    });
    return r;
  };
}
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
  if (!(e.key === 'f' || e.key === 'F' || e.key === 'כ' || e.code === 'KeyF')) return;
  if (ST.bookId == null || document.body.classList.contains('set-open')) return;
  e.preventDefault();
  openSearch('book');
});
