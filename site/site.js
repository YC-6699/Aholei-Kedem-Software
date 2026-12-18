// The site's motion and the download button. Plain browser code, no libraries.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x) => Math.max(0, Math.min(1, x));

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
    // still counted, apart, as interest ("closed"); never waited for
    try { fetch('/download?src=' + (a.classList.contains('dl-fixed') ? 'top' : a.closest('.hero') ? 'hero' : 'end'), { redirect: 'manual', keepalive: true }); } catch {}
    showSoon();
  }));
  if (/[?&]soon=1/.test(location.search)) { showSoon(); history.replaceState(null, '', location.pathname + location.hash); }
  fetch('/api/version', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !j.open || !j.version) return;
    open = true;
    $('#ver').textContent = 'גרסה ' + j.version + ' · ' + new Date(j.date).toLocaleDateString('he-IL') + ' · Windows 10 ו-11 · חינם';
  }).catch(() => {});

  // ---- scroll-driven scenes ----
  const hero = $('.hero'), learn = $('.learn'), tilt = $('#tilt'), heroTwo = $('.hero-two');
  const caps = $$('.cap'), shots = $$('.learn-shot img'), dots = $$('.steps-dots i'), frame = $('.learn-shot');
  const rail = $$('.rail a[href^="#"]'), lights = $$('.learn, .library, .faq');
  const prog = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };
  let step = -1;
  function frameTick() {
    // hero: the logo in the dark, then the light comes up and the words come in
    const p = prog(hero);
    hero.style.setProperty('--p', p.toFixed(3));
    hero.style.setProperty('--light', clamp((p - .3) * 2.6).toFixed(3));
    heroTwo.classList.toggle('live', p > .6);
    // the story: the frame is drawn, then the screens follow the step
    const q = prog(learn);
    frame.style.setProperty('--draw', clamp(q * 14).toFixed(3));
    const s = q < .04 ? -1 : Math.min(3, Math.floor((q - .04) / .24));
    if (s !== step) {
      step = s;
      caps.forEach((c, i) => c.classList.toggle('on', i === Math.max(0, s)));
      shots.forEach((c, i) => c.classList.toggle('on', i === s));
      dots.forEach((c, i) => c.classList.toggle('on', i === Math.max(0, s)));
    }
    // the window lies back and rises into place
    const r = tilt.getBoundingClientRect();
    tilt.style.setProperty('--tilt', clamp((r.top - innerHeight * .12) / (innerHeight * .75)).toFixed(3));
    // the rail: which section, and on light or dark
    let cur = rail[0];
    for (const a of rail) { const sec = $(a.getAttribute('href')); if (sec && sec.getBoundingClientRect().top < innerHeight * .45) cur = a; }
    rail.forEach((a) => a.classList.toggle('act', a === cur));
    const mid = innerHeight / 2;
    document.body.classList.toggle('on-light', p > .55 && hero.getBoundingClientRect().bottom > mid || lights.some((l) => { const b = l.getBoundingClientRect(); return b.top < mid && b.bottom > mid; }));
  }
  let ticking = false;
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; frameTick(); }); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  frameTick();
  if (still || matchMedia('(max-width:900px)').matches) shots.forEach((c) => c.classList.add('on'));

  // ---- light / dark window ----
  $$('.toggle button').forEach((b) => b.addEventListener('click', () => {
    $$('.toggle button').forEach((x) => x.classList.toggle('on', x === b));
    tilt.classList.toggle('darkmode', b.dataset.t === 'dark');
  }));

  // ---- reveal on scroll, one after another ----
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const el = e.target, sibs = [...el.parentElement.children].filter((x) => x.classList.contains('rv'));
    el.style.transitionDelay = still ? '0s' : Math.min(sibs.indexOf(el), 6) * 0.08 + 's';
    el.classList.add('in'); io.unobserve(el);
    $$('.count', el).forEach(countUp);
  }), { threshold: 0.12 });
  $$('.rv').forEach((el) => io.observe(el));
  function countUp(el) {
    const to = +el.dataset.to, t0 = performance.now(), dur = still ? 0 : 1500;
    const f = (t) => { const k = dur ? Math.min(1, (t - t0) / dur) : 1; el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('en-US') + (k >= 1 && el.dataset.suf ? el.dataset.suf : ''); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }

  // ---- gold dust around the logo (only while the hero is on the screen) ----
  const cv = $('#dust'), cx = cv.getContext('2d');
  let W = 0, H = 0, motes = [], seen = true;
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); };
  size(); addEventListener('resize', size);
  for (let i = 0; i < 90; i++) motes.push({ x: Math.random(), y: Math.random(), r: .4 + Math.random() * 1.6, v: .00015 + Math.random() * .0005, ph: Math.random() * 6.28 });
  new IntersectionObserver((es) => { seen = es[0].isIntersecting; if (seen) requestAnimationFrame(draw); }).observe(cv);
  function draw(t) {
    if (!seen) return;
    cx.clearRect(0, 0, W, H);
    const fade = 1 - clamp((parseFloat(hero.style.getPropertyValue('--p')) || 0) * 2.2);
    for (const m of motes) {
      if (!still) { m.y -= m.v; if (m.y < -.02) { m.y = 1.02; m.x = Math.random(); } }
      const tw = .5 + .5 * Math.sin(t / 900 + m.ph);
      cx.globalAlpha = (.25 + .6 * tw) * fade;
      cx.fillStyle = '#e8c27e';
      cx.beginPath(); cx.arc(m.x * W + Math.sin(t / 3000 + m.ph) * 12, m.y * H, m.r, 0, 6.29); cx.fill();
    }
    if (!still) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  // ---- the taskbar date: today's Hebrew date, live ----
  try {
    const now = new Date();
    $('#hdate').textContent = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long' }).format(now).replace(/^(\d+)/, (m) => heb(+m));
    $('#clk').textContent = now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  } catch {}
  function heb(n) {
    const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], tens = ['', 'י', 'כ', 'ל'];
    const r = n === 15 ? 'טו' : n === 16 ? 'טז' : tens[Math.floor(n / 10)] + ones[n % 10];
    return r.length > 1 ? r.slice(0, -1) + '״' + r.slice(-1) : r + '׳';
  }
})();
