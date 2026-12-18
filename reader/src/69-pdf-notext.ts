/* Ctrl+F: the search in the open book ("חיפוש בטקסט", this book). A PDF that has no text layer (a scan
   without OCR) cannot be searched: the search window then opens with a notice saying so, instead of
   searching and finding nothing (the owner's request, Dec 2026). */
const PDF_NOTEXT = new Map<string, boolean>();   // path -> true when the PDF has no text to search
async function pdfHasNoText(f: Reader.Book | null | undefined): Promise<boolean> {
  if (!f || !/\.pdf$/i.test(f.path || f.name || '')) return false;
  const known = PDF_NOTEXT.get(f.path);
  if (known !== undefined) return known;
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
// the search panel opened on this book (openSearch, 01-core.js): a scan with no text says so
function searchNoTextNote(scope?: string){
  const f = ST.bookId != null ? LIB.files[ST.bookId] : null;
  if (f && (scope === 'book' || !scope)) pdfHasNoText(f).then(none => {
    const where = $<HTMLSelectElement>('#ssc');
    if (!none || !$('#sq') || (where && where.value !== 'book')) return;
    const st = $('#sstat');
    if (st) { st.className = 'notext'; st.innerHTML = `<b>בספר הזה אין שכבת טקסט.</b> הוא סרוק כתמונה, ולכן אי אפשר לחפש בו מילים. אפשר לבחור למעלה לחפש בתיקייה או בכל הספרייה.`; }
  });
}
// Ctrl+F itself (or the key the user chose): 80-shortcuts.js, the action find
