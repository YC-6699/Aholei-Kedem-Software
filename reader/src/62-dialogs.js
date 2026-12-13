/* =====================================================================
   Dialogs in the program's own look (Dec 2026): the central window (#panel)
   gets a line-icon close button, and the browser's own confirm / prompt boxes
   are replaced by okConfirm / okPrompt, which look like the rest of the program.
   The styles are in frame.css ("dialogs").
   ===================================================================== */
{
  const x = $('#pclose');
  if (x) { x.innerHTML = ICON('close'); x.title = 'סגירה (Esc)'; x.setAttribute('aria-label', 'סגירה'); }
  const p = $('#panel'); if (p) { p.setAttribute('role', 'dialog'); p.setAttribute('aria-labelledby', 'ptitle'); }
}

/** A small dialog of the program: a message, an optional text box, and buttons. Resolves with the button's value. */
function okDialog({ msg = '', title = '', input = null, ok = 'אישור', cancel = 'ביטול', danger = false }){
  return new Promise(res => {
    const prev = document.activeElement;
    const bg = document.createElement('div'); bg.className = 'okdlg-bg';
    bg.innerHTML = `<div class="okdlg" role="dialog" aria-modal="true">
      ${title ? `<h3></h3>` : ''}<p></p>
      ${input != null ? `<input type="text" class="okdlg-in">` : ''}
      <div class="okdlg-btns"><button class="okdlg-ok${danger ? ' danger' : ''}"></button>${cancel ? `<button class="okdlg-no"></button>` : ''}</div>
    </div>`;
    if (title) $('h3', bg).textContent = title;
    $('p', bg).textContent = msg;
    $('.okdlg-ok', bg).textContent = ok;
    if (cancel) $('.okdlg-no', bg).textContent = cancel;
    const inp = $('.okdlg-in', bg); if (inp) inp.value = input;
    const done = v => { document.removeEventListener('keydown', key, true); bg.remove(); if (prev && prev.focus) try { prev.focus(); } catch (e) {} res(v); };
    const yes = () => done(inp ? inp.value : true), no = () => done(inp ? null : false);
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); no(); }
      else if (e.key === 'Enter' && (inp ? document.activeElement === inp : true)) { e.preventDefault(); e.stopPropagation(); yes(); }
    };
    document.addEventListener('keydown', key, true);
    $('.okdlg-ok', bg).onclick = yes;
    if (cancel) $('.okdlg-no', bg).onclick = no;
    bg.onmousedown = e => { if (e.target === bg) no(); };
    document.body.appendChild(bg);
    setTimeout(() => { if (inp) { inp.focus(); inp.select(); } else $('.okdlg-ok', bg).focus(); }, 0);
  });
}
/** Instead of confirm(): resolves true or false. */
function okConfirm(msg, o = {}){ return okDialog({ msg, ok: o.ok || 'אישור', cancel: o.cancel || 'ביטול', danger: !!o.danger, title: o.title || '' }); }
/** Instead of prompt(): resolves the text, or null when cancelled. */
function okPrompt(msg, def = '', o = {}){ return okDialog({ msg, input: def == null ? '' : String(def), ok: o.ok || 'אישור', title: o.title || '' }); }
