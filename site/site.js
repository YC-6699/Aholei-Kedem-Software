// The site's motion and the download button. No libraries: plain browser code.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- download: open, or the "being set up" notice ----
  const soon = $('#soon');
  let open = false;
  const showSoon = () => { soon.hidden = false; $('#soonX').focus(); };
  const hideSoon = () => { soon.hidden = true; };
  $('#soonX').addEventListener('click', hideSoon);
  soon.addEventListener('click', (e) => { if (e.target === soon) hideSoon(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideSoon(); });
  $$('a.dl').forEach((a) => a.addEventListener('click', (e) => {
    if (open) return;
    e.preventDefault();
    // still counted, apart, as interest ("closed"); never waits for it
    try { fetch('/download?src=' + (a.closest('.hero') ? 'hero' : a.closest('.top') ? 'top' : 'cta'), { redirect: 'manual', keepalive: true }); } catch {}
    showSoon();
  }));
  if (/[?&]soon=1/.test(location.search)) { showSoon(); history.replaceState(null, '', location.pathname + location.hash); }
  fetch('/api/version', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !j.open || !j.version) return;
    open = true;
    const d = new Date(j.date);
    $('#ver').textContent = 'גרסה ' + j.version + ' · ' + d.toLocaleDateString('he-IL') + ' · Windows 10 ו-11 · חינם';
  }).catch(() => {});

  // ---- header: progress bar, shadow, current section ----
  const bar = $('#progress'), top = $('.top');
  const links = $$('nav a[href^="#"]');
  const onScroll = () => {
    const h = document.documentElement;
    bar.style.width = (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) * 100 + '%';
    top.classList.toggle('scrolled', h.scrollTop > 10);
    let cur = null;
    for (const a of links) { const s = $(a.getAttribute('href')); if (s && s.getBoundingClientRect().top < 140) cur = a; }
    links.forEach((a) => a.classList.toggle('act', a === cur));
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ---- reveal on scroll, a little one after another ----
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const el = e.target, sibs = [...el.parentElement.children].filter((x) => x.classList.contains('rv'));
    el.style.transitionDelay = still ? '0s' : Math.min(sibs.indexOf(el), 8) * 0.07 + 's';
    el.classList.add('in'); io.unobserve(el);
    if (el.classList.contains('tool')) $$('.count', el).forEach(countUp);
  }), { threshold: 0.15 });
  $$('.rv').forEach((el) => io.observe(el));

  function countUp(el) {
    const to = +el.dataset.to, t0 = performance.now(), dur = still ? 0 : 1400;
    const f = (t) => { const k = dur ? Math.min(1, (t - t0) / dur) : 1; el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }

  // ---- the story: the drawing follows the step being read ----
  const stage = $('#stage');
  $$('.grid-nums span').forEach((s, i) => s.style.setProperty('--i', i));
  let typing = 0;
  function setStep(n) {
    if (stage.dataset.step === String(n)) return;
    stage.dataset.step = n;
    $$('.step').forEach((s) => s.classList.toggle('on', s.dataset.s === String(n)));
    const l4 = $('.l4'), t = $('.typed');
    l4.classList.remove('shown'); clearTimeout(typing); t.textContent = '';
    if (n === 4) {
      const txt = t.dataset.text; let i = 0;
      const tick = () => { t.textContent = txt.slice(0, ++i); if (i < txt.length) typing = setTimeout(tick, still ? 0 : 110); else typing = setTimeout(() => l4.classList.add('shown'), 250); };
      typing = setTimeout(tick, 300);
    }
  }
  const so = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setStep(+e.target.dataset.s); }), { rootMargin: '-45% 0px -45% 0px' });
  $$('.step').forEach((s) => so.observe(s));
  $('.step').classList.add('on');

  // ---- the library's shelves fill up ----
  const sh = $('.shelves');
  new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { sh.classList.add('in'); $$('.sh i', sh).forEach((b, i) => (b.style.transitionDelay = (still ? 0 : i * 0.03) + 's')); o.disconnect(); } }), { threshold: 0.3 }).observe(sh);

  // ---- the taskbar date: today's Hebrew date, live ----
  try {
    const now = new Date();
    const hd = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long' }).format(now);
    $('#hdate').textContent = hebDay(hd);
    $('#clk').textContent = now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  } catch {}
  // "6 בטבת" → "ו׳ בטבת" (the day of the month in letters, as in the program)
  function hebDay(s) {
    return s.replace(/^(\d+)/, (m) => {
      const n = +m, ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], tens = ['', 'י', 'כ', 'ל'];
      let r = n === 15 ? 'טו' : n === 16 ? 'טז' : tens[Math.floor(n / 10)] + ones[n % 10];
      return r.length > 1 ? r.slice(0, -1) + '״' + r.slice(-1) : r + '׳';
    });
  }
})();
