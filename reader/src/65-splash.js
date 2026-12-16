/* the opening animation (#splash in shell.html): the page shows the window only when the
   splash is drawn (the inline script there), and here it goes away once the program is ready:
   the library is open, or the welcome screen waits for the user. It stays at least until the
   animation has played; if the program is not ready by then, a thin loading bar appears under it. */
(function splashEnd() {
  const sp = window.__SPLASH, el = document.getElementById('splash');
  if (!sp || !el) { if (el) el.remove(); return; }
  const MIN = 2300, BAR = 2100, MAX = 12000;
  const ready = () => (typeof LIB !== 'undefined' && LIB.ready)
    || !!document.querySelector('#welcome')
    || document.body.classList.contains('set-open');
  const tick = () => {
    if (!el.classList.contains('go')) { setTimeout(tick, 120); return; }
    const t = performance.now() - sp.t0;
    if ((ready() && t >= MIN) || t >= MAX) {
      el.classList.add('out');
      document.body.classList.add('lines-in'); // the frame's gold lines are drawn now (frame.css)
      setTimeout(() => el.remove(), 450);
      return;
    }
    if (t >= BAR && !ready()) el.classList.add('wait');
    setTimeout(tick, 120);
  };
  tick();
})();
