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
function openExportBook(f){
  if (!f) return;
  const src = f.pack ? `מתוך ${esc(f.pack.name)}` : f.db ? 'מתוך מאגר אוצריא' : '';
  const body = openPanel('ייצוא הספר לקובץ', `<div class="notice">הספר <b>${esc(f.title || f.name)}</b> ${src} יישמר כקובץ חדש במקום שתבחרו. הספר עצמו אינו משתנה.</div>
    <div class="row"><button class="pbtn pri" id="exWord">קובץ Word</button><button class="pbtn" id="exTxt">קובץ טקסט</button><button class="pbtn" id="exRaw">טקסט עם סימון (כמו באוצריא)</button></div>
    <div id="exStat" class="sstat"></div>`);
  const run = async kind => {
    $('#exStat', body).textContent = 'קורא את הספר…';
    let text;
    try { text = await getBookText(f); } catch(e) { $('#exStat', body).textContent = 'לא ניתן היה לקרוא את הספר: ' + (e.message || e); return; }
    const nm = exportName(f);
    if (kind === 'word') await downloadBlob(bookToWord(nm, text), nm + '.doc', 'application/msword');
    else if (kind === 'txt') await downloadBlob('﻿' + bookToPlain(text), nm + '.txt', 'text/plain');
    else await downloadBlob(text, nm + '.txt', 'text/plain');
    closePanel();
  };
  $('#exWord', body).onclick = () => run('word');
  $('#exTxt', body).onclick = () => run('txt');
  $('#exRaw', body).onclick = () => run('raw');
}
{ // a button in the book's menu, next to printing
  const rb0 = renderBar;
  renderBar = function(f, b, hasMG){
    const r = rb0.apply(this, arguments);
    const pr = $('#bPrint');
    if (pr && !$('#bExport')) {
      const x = document.createElement('button'); x.className = 'bt'; x.id = 'bExport';
      x.title = 'שמירת הספר כקובץ Word או טקסט';
      x.innerHTML = pr.textContent.trim() && !pr.querySelector('svg') ? 'ייצוא הספר לקובץ' : ICON('download');
      x.onclick = () => openExportBook(f);
      pr.after(x);
    }
    return r;
  };
}
