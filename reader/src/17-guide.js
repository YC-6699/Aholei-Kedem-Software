/* =====================================================================
   מדריך לתוכנה. התוכן ב־reader/guide/guide.html (נבנה לתוך הדף, ראו reader/build.mjs),
   והצילומים ב־ui/public/guide (scripts/guide-shots.mjs). מאותו מקור נבנה גם ה־PDF
   (scripts/guide-pdf.mjs).
   ===================================================================== */
const GUIDE_HTML = "@@GUIDE_HTML@@";
function renderGuide(){
  const box = document.createElement('div'); box.innerHTML = GUIDE_HTML;
  // each picture: <figure data-shot="name"> → guide/name.webp
  box.querySelectorAll('figure[data-shot]').forEach(f => {
    const img = document.createElement('img');
    img.src = 'guide/' + f.dataset.shot + '.webp'; img.loading = 'lazy'; img.decoding = 'async';
    const cap = f.querySelector('figcaption'); img.alt = cap ? cap.textContent : '';
    img.onerror = () => f.classList.add('noimg');
    f.insertBefore(img, f.firstChild);
  });
  const secs = [...box.querySelectorAll('section[id]')];
  const toc = secs.map(s => `<a href="#" data-g="${s.id}">${esc(s.querySelector('h2').textContent)}</a>`).join('');
  $('#view').innerHTML = `<div class="guide"><div class="ghead">${LOGO_IMG('56px')}<div><h1>מדריך לתוכנת @@APP_NAME@@</h1><div class="gsub">גרסה @@APP_VERSION@@ · <a href="${SITE}" target="_blank">@@APP_SITE_SHORT@@</a></div></div></div>
    <nav class="gtoc" aria-label="תוכן המדריך">${toc}</nav><div class="gbody"></div></div>`;
  secs.forEach(s => s.id = 'g-' + s.id);
  $('#view .gbody').append(...box.childNodes);
  $$('.gtoc a').forEach(a => a.onclick = ev => { ev.preventDefault(); $('#g-' + a.dataset.g).scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  // a picture opens in its full size
  $$('.guide figure img').forEach(img => img.onclick = () => {
    const o = document.createElement('div'); o.className = 'gzoom'; o.innerHTML = `<img src="${img.src}" alt="">`;
    o.onclick = () => o.remove(); document.body.appendChild(o);
  });
}
document.addEventListener('keydown', e => { const z = document.querySelector('.gzoom'); if (z && e.key === 'Escape') { z.remove(); e.stopPropagation(); } }, true);
