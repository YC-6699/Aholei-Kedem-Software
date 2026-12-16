import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// בית המקדש - הצופה של המודל האחד: המזבח (ובית המטבחיים והטבעות), ההיכל, בית המוקד.
// כולם באותן קואורדינטות: אמות, ראשית במרכז המזבח. ב-three: X = מזרח, Y = גובה, Z = דרום (צפון = מינוס Z).
const b64 = (s) => { const b = atob(s); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const wrap = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
let dirty = true;                       // מציירים רק כשמשהו השתנה
const redraw = (shadows) => { dirty = true; if (shadows) renderer.shadowMap.needsUpdate = true; };
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;   // הצל מחושב מחדש רק כשמציגים או מסתירים חלק
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2500);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minDistance = 0.5;
controls.maxDistance = 420;
controls.enableZoom = false;            // הזום בגלגלת נעשה למטה - לכיוון העכבר
controls.addEventListener('change', () => redraw(false));

// סביבת השתקפות - רק לזהב ולשיש של ההיכל ובית המוקד (המזבח נשאר לבן כסיד, בלי בוהק)
const envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// ----- sky -----
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#4f7fc4'); gr.addColorStop(0.45, '#a9c3e4'); gr.addColorStop(0.5, '#f0dcc4'); gr.addColorStop(1, '#f0dcc4');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1200, 24, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, toneMapped: false })));
}

// ----- light -----
scene.add(new THREE.HemisphereLight(0xeef2fa, 0xd6d3cc, 1.5));   // אור שמיים כמעט ניטרלי - שהסיד ייראה לבן
const sun = new THREE.DirectionalLight(0xfff8ee, 2.6);
// הצל מכסה את כל המתחם: מן ההיכל במערב (138-) עד הכבש בדרום ובית המוקד בצפון
const SHADOW_C = new THREE.Vector3(-70, 0, -30);
sun.position.copy(SHADOW_C).add(new THREE.Vector3(55, 60, 38).multiplyScalar(2.2));
sun.target.position.copy(SHADOW_C); scene.add(sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 1, far: 480 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
scene.add(sun);

// ----- procedural textures (המזבח) -----
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const barkTex = canvasTex(512, (g, n) => {
  const r = rnd(11); g.fillStyle = '#6e4322'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) {
    const x = r() * n, y = r() * n, len = 30 + r() * 160, w = 0.6 + r() * 2.2, d = r();
    g.strokeStyle = d < 0.5 ? `rgba(28,14,6,${0.25 + r() * 0.45})` : `rgba(150,96,52,${0.12 + r() * 0.3})`;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + (r() - .5) * 6, y + len / 3, x + (r() - .5) * 6, y + 2 * len / 3, x + (r() - .5) * 4, y + len); g.stroke();
  }
});
const ringTex = canvasTex(512, (g, n) => {
  const r = rnd(5); g.fillStyle = '#b98a55'; g.fillRect(0, 0, n, n);
  for (const cx of [0.25, 0.75]) for (const cy of [0.25, 0.75]) {
    const ox = (r() - .5) * 10, oy = (r() - .5) * 10;
    for (let k = 26; k >= 1; k--) {
      const rad = k / 26 * n * 0.262;
      g.beginPath(); g.ellipse(cx * n + ox * (1 - k / 26), cy * n + oy * (1 - k / 26), rad, rad * (0.96 + r() * 0.06), r() * 3, 0, 7);
      g.fillStyle = k % 2 ? `rgb(${188 + r() * 20},${142 + r() * 16},${90 + r() * 14})` : `rgb(${128 + r() * 22},${86 + r() * 16},${46 + r() * 12})`;
      g.fill();
    }
    g.strokeStyle = 'rgba(60,34,14,.55)'; g.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) { const a = r() * 6.28, l = n * (0.08 + r() * 0.16); g.beginPath(); g.moveTo(cx * n, cy * n); g.lineTo(cx * n + Math.cos(a) * l, cy * n + Math.sin(a) * l); g.stroke(); }
  }
});
const ashTex = canvasTex(512, (g, n) => {
  const r = rnd(3); g.fillStyle = '#2b2a28'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 26000; i++) { const v = r(); const c = v < 0.6 ? 8 + r() * 22 : v < 0.93 ? 40 + r() * 40 : 110 + r() * 70; g.fillStyle = `rgb(${c},${c * 0.98},${c * 0.95})`; const s = 0.6 + r() * 2.2; g.fillRect(r() * n, r() * n, s, s); }
});
ashTex.repeat.set(5, 3);
const plasterTex = canvasTex(512, (g, n) => {
  const r = rnd(9); g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 500; i++) { const c = r() < 0.5 ? '160,160,155' : '255,255,255'; g.fillStyle = `rgba(${c},${0.005 + r() * 0.009})`; g.beginPath(); g.arc(r() * n, r() * n, 6 + r() * 46, 0, 7); g.fill(); }
});
const erezTex = canvasTex(512, (g, n) => {
  const r = rnd(21); g.fillStyle = '#5b4a33'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 900; i++) {
    const y = r() * n, w = 0.5 + r() * 1.8, d = r(), amp = 1 + r() * 4, ph = r() * 6.28;
    g.strokeStyle = d < 0.55 ? `rgba(30,22,12,${0.18 + r() * 0.4})` : `rgba(140,118,84,${0.1 + r() * 0.25})`;
    g.lineWidth = w; g.beginPath(); const x0 = r() * n, len = 80 + r() * 420;
    for (let x = 0; x <= len; x += 16) g.lineTo(x0 + x, y + Math.sin(ph + x / 90) * amp);
    g.stroke();
  }
});
const altarMats = {
  Sid: new THREE.MeshStandardMaterial({ color: 0xffffff, map: plasterTex, roughness: 0.95 }),
  Sikra: new THREE.MeshStandardMaterial({ color: 0xb01410, roughness: 0.7 }),
  Efer: new THREE.MeshStandardMaterial({ color: 0xffffff, map: ashTex, roughness: 1 }),
  Etz_Klipa: new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTex, roughness: 0.9 }),
  Etz_Chatach: new THREE.MeshStandardMaterial({ color: 0xffffff, map: ringTex, roughness: 0.8 }),
  BM_Erez: new THREE.MeshStandardMaterial({ color: 0xffffff, map: erezTex, roughness: 0.85 }),
};

const pickables = [];                   // מה שהזום יכול "לפגוע" בו
// ----- ground -----
// רצפת העזרה: שיש לבן אמיתי, עד הכותל הצפוני (76.5 אמות צפונה). מצפון לו - החיל, נמוך 16 אמה (כבבית המוקד).
const KOTEL_TZAFON = 76.5;
const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
{
  const W = 520, S = 200, L = S + KOTEL_TZAFON;
  const img = new Image();
  img.onload = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 3.1, L / 3.1); t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true; floorMat.map = t; floorMat.needsUpdate = true; redraw(false); };
  img.src = 'data:image/jpeg;base64,' + window.MARBLE_B64;
  const f = new THREE.Mesh(new THREE.PlaneGeometry(W, L), floorMat);
  f.rotation.x = -Math.PI / 2; f.position.set(-60, 0, (S - KOTEL_TZAFON) / 2); f.receiveShadow = true; scene.add(f); pickables.push(f);
  const ch = new THREE.Mesh(new THREE.PlaneGeometry(W, 160), new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: 0.9 }));
  ch.rotation.x = -Math.PI / 2; ch.position.set(-60, -16, -KOTEL_TZAFON - 80); ch.receiveShadow = true; scene.add(ch); pickables.push(ch);
}

// ----- compass labels -----
const labels = new THREE.Group(); scene.add(labels);
function label(text, x, z) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 200; const g = c.getContext('2d');
  g.fillStyle = 'rgba(60,42,24,.88)'; g.beginPath(); g.roundRect(26, 30, 460, 140, 70); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 96px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText(text, 256, 104);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, toneMapped: false })); s.scale.set(7, 2.73, 1); s.position.set(x, 1.6, z); s.renderOrder = 10; labels.add(s);
}
label('מזרח', 25, -10); label('מערב', -146, -9); label('צפון', 0, -74); label('דרום', 0, 54);

// ----- הצגה והסתרה -----
// לכל גוף רשימת מפתחות; הוא נראה רק אם כולם דלוקים. "!x" = נראה רק כש-x כבוי.
const tagged = [];                      // [object, tags]
const tag = (o, tags) => tagged.push([o, tags]);
const isOn = (k) => { const b = document.querySelector(`[data-toggle="${k}"]`); return !b || b.classList.contains('on'); };
function applyVis() {
  for (const [o, tags] of tagged) o.visible = tags.every((t) => (t[0] === '!' ? !isOn(t.slice(1)) : isOn(t)));
  labels.visible = isOn('kivunim');
  for (const l of hkLights) l.visible = isOn('heichal');
  for (const l of mkLights) l.visible = isOn('moked');
  redraw(true);
}

// אורות פנים (בלי צל - רחוקים מספיק מן החוץ): ההיכל
const hkLights = [];
for (const [x, y, d, i] of [[-48, 30, 40, 260], [-80, 26, 34, 320], [-111, 16, 22, 140]]) {
  const l = new THREE.PointLight(0xfff1dc, i, d, 2); l.position.set(x, y, -9); scene.add(l); hkLights.push(l);
}
// בית המוקד: האש, ואור ממלא בתוך הקמרון (עם צל, שלא יאיר את החוץ דרך הגג)
const MK = { x: -74, n: KOTEL_TZAFON };
const P = (e, n, h) => [MK.x + e, h, -(MK.n + n)];
const mkLights = [];
{
  const fire = new THREE.PointLight(0xff9a4a, 45, 40, 2); fire.position.set(...P(0, -1.3, 2.6)); scene.add(fire); mkLights.push(fire);
  const fill = new THREE.PointLight(0xf2f4ff, 170, 60, 2); fill.position.set(...P(0, 0, 22)); fill.castShadow = true;
  fill.shadow.mapSize.set(512, 512); fill.shadow.bias = -0.002; fill.shadow.camera.near = 0.5; fill.shadow.camera.far = 60; scene.add(fill); mkLights.push(fill);
}

// ----- the model: ONE file (beit_hamikdash.py → model.glb) with every part in its place -----
const shiny = (m) => { if (m && m.isMeshStandardMaterial && !m.__env) { m.envMap = envTex; m.envMapIntensity = 0.55; m.__env = true; if (m.map) m.map.anisotropy = 4; } };

const HK_KELIM = ['HK_Menora', 'HK_Even_Menora', 'HK_Shulchan', 'HK_Mizbeach_Zahav', 'HK_Even_Shtiya'];
// המזבח (ובית המטבחיים והטבעות)
function partMizbeach(o, nm) {
  const m = altarMats[o.material && o.material.name]; if (m) o.material = m;
  const T = ['mizbeach'];
  if (nm.startsWith('Kevesh_Im_Katanim')) tag(o, [...T, 'kevesh', 'katanim']);
  else if (nm.startsWith('Kevesh')) tag(o, [...T, 'kevesh', '!katanim']);
  else if (nm.startsWith('MG_')) tag(o, [...T, 'gedola']);
  else if (nm.startsWith('MK_')) tag(o, [...T, 'ketoret']);
  else if (nm.startsWith('MT_')) tag(o, [...T, 'tamid']);
  else if (nm.startsWith('BM_')) tag(o, ['mitbach']);
  else if (nm.startsWith('TB_')) tag(o, ['tabaot']);
  else if (nm.startsWith('Tapuach')) tag(o, [...T, 'tapuach']);
  else if (nm.startsWith('Chut')) { tag(o, [...T, 'sikra']); o.castShadow = false; }
  else tag(o, T);
}
// ההיכל: HK_
function partHeichal(o, nm) {
  shiny(o.material);
  const T = ['heichal'];
  if (nm.startsWith('HK_Elyon') || nm === 'HK_Kale_Orev' || nm === 'HK_Sharsharot') tag(o, [...T, 'hk_elyon']);
  else if (nm.startsWith('HK_Delatot')) tag(o, [...T, 'hk_delatot']);
  else if (nm.startsWith('HK_Parochet')) tag(o, [...T, 'hk_parochet']);
  else if (HK_KELIM.includes(nm) || nm.startsWith('HK_Shulchan')) tag(o, [...T, 'hk_kelim']);
  else tag(o, T);
}
// בית המוקד: MOK_ (גם שמות החומרים)
function partMoked(o, nm) {
  const m = o.material; shiny(m);
  o.castShadow = !/MOK_(Esh|Ner|Or_|Gachelet)/.test(m.name);
  if (m.name === 'MOK_Esh') { m.emissive.set(0xff5a00); m.emissiveIntensity = 0.85; m.color.set(0x000000); }
  if (m.name === 'MOK_Gachelet') m.emissiveIntensity = 0.9;
  if (m.name === 'MOK_Ner') m.emissiveIntensity = 1.2;
  if (m.name === 'MOK_Or_Chutz' || m.name === 'MOK_Or_Pnim') m.emissiveIntensity = 0.9;
  const T = ['moked'];
  const map = { MOK_Gag: 'mk_gag', MOK_Shearim: 'mk_shearim', MOK_Vilon: 'mk_shearim', MOK_Lishkot: 'mk_lishkot', MOK_Rovdin: 'mk_rovdin',
    MOK_Kotel_Azara: 'mk_kotel', MOK_Maalot_Cheil: 'mk_maalot' };
  if (nm === 'MOK_Matzaim') tag(o, [...T, 'mk_rovdin', 'mk_matzaim']);
  else if (map[nm]) tag(o, [...T, map[nm]]);
  else tag(o, T);
}
new Promise((res, rej) => new GLTFLoader().parse(b64(window.MODEL), '', (gltf) => {
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    let top = o; while (top.parent && top.parent !== gltf.scene) top = top.parent;
    o.castShadow = true; o.receiveShadow = true;
    const nm = top.name;
    if (nm.startsWith('HK_')) partHeichal(o, nm);
    else if (nm.startsWith('MOK_')) partMoked(o, nm);
    else partMizbeach(o, nm);
  });
  scene.add(gltf.scene); pickables.push(gltf.scene); res();
}, rej)).then(() => {
  applyVis();
  document.getElementById('loading').style.display = 'none';
  window.__ready = true;
}, (e) => { document.getElementById('loading').textContent = 'שגיאה בטעינת המודל: ' + e; });

// ----- views: [מקום המצלמה, נקודת המבט, (מה להדליק/לכבות)] -----
const VIEWS = {
  // המקדש כולו
  kol: [[110, 150, 230], [-50, 10, -5]],
  kol_lemala: [[-55, 360, 2], [-55, 0, -8]],
  // המזבח
  klali: [[40, 27, 46], [0, 5, 6], { mizbeach: true }],
  lemala: [[0, 78, 6.4], [0, 5, 6], { mizbeach: true }],
  chazit: [[25, 12.2, -1.5], [6, 10.4, 0], { mizbeach: true }],
  darom: [[0, 15, 62], [0, 6, 0], { mizbeach: true }],
  katanim: [[36, 17, 46], [5, 4, 17], { mizbeach: true }],
  ketoret: [[-17.5, 12.6, 15.5], [-9.8, 9.2, 7.8], { mizbeach: true }],
  tamid: [[-17.5, 12.6, -15.5], [-9.8, 9.2, -7.8], { mizbeach: true }],
  mitbach: [[22, 11, -40], [0, 2, -59], { mitbach: true }],
  mitbach_amud: [[8.4, 4.3, -53.6], [3.5, 2.4, -59.25], { mitbach: true }],
  tabaot: [[17, 8, -16], [0, 0.3, -36], { tabaot: true }],
  keren: [[27, 5.5, 27], [15, 1.5, 15], { mizbeach: true }],
  tapuach: [[1, 27, 13], [3.5, 9, 0], { mizbeach: true }],
  // ההיכל (ציר ההיכל: 9 אמות צפונה = Z -9; חזית האולם X -38, הכותל המערבי X -138)
  hk_chazit: [[95, 45, 55], [-50, 46, -9], { heichal: true }],
  hk_ulam: [[14, 14, 34], [-45, 24, -9], { heichal: true }],
  hk_tzad: [[-40, 60, 175], [-88, 45, -9], { heichal: true }],
  hk_kodesh: [[-62, 15, -9], [-100, 12, -9], { heichal: true, hk_elyon: true }],
  hk_kodesh_lemala: [[-84, 125, 10], [-84, 6, -9], { heichal: true, hk_elyon: false }],
  hk_kk: [[-102.3, 20, -2], [-121, 3, -10], { heichal: true, hk_elyon: true }],
  // בית המוקד (ביחס למרכזו: מזרח, צפון, גובה)
  mk_cheil: [P(-42, 60, -9), P(2, 0, 9), { moked: true }],
  mk_lemala: [P(40, 48, 48), P(0, 4, 10), { moked: true }],
  mk_azara: [P(38, -58, 14), P(0, 0, 13), { moked: true, heichal: false }],
  mk_tochnit: [P(0, -0.01, 62), P(0, 0, 0), { moked: true, mk_gag: false }],
  mk_pnim_tz: [P(0.5, -8.5, 3.0), P(0, 12.5, 12), { moked: true, mk_gag: true }],
  mk_pnim_dr: [P(0.5, 8.5, 3.0), P(0, -12.5, 12), { moked: true, mk_gag: true }],
  mk_gavoha: [P(12, -9, 19.5), P(-3, 6.5, 1.5), { moked: true, mk_gag: true }],
  mk_rovdin: [P(7, 9, 9.5), P(-9.5, -2.5, 1.0), { moked: true, mk_gag: true, mk_rovdin: true, mk_matzaim: true }],
  mk_medura: [P(5, -8, 4.5), P(0, -1.3, 0.8), { moked: true, mk_gag: true }],
  mk_maftechot: [P(1.5, 5.5, 4.5), P(-4, 8.3, 0.2), { moked: true, mk_gag: true }],
};
let anim = null;
function goto(name, instant) {
  const [p, t, set] = VIEWS[name];
  if (set) { for (const k in set) { const b = document.querySelector(`[data-toggle="${k}"]`); if (b) b.classList.toggle('on', set[k]); } applyVis(); }
  const p1 = new THREE.Vector3(...p), t1 = new THREE.Vector3(...t);
  if (instant) { camera.position.copy(p1); controls.target.copy(t1); controls.update(); redraw(false); return; }
  anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1, t1, s: performance.now() };
}
goto('kol', true);
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => goto(b.dataset.view)));
document.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => { b.classList.toggle('on'); applyVis(); }));
document.getElementById('hide').addEventListener('click', () => document.body.classList.toggle('nopanel'));
window.__goto = (n) => goto(n, true);

// ----- zoom toward the mouse -----
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let zoomAnim = null;
renderer.domElement.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const vis = pickables.filter((o) => o.visible);
  const hit = ray.intersectObjects(vis, true).find((h) => { for (let o = h.object; o; o = o.parent) if (!o.visible) return false; return true; });
  const P0 = hit ? hit.point : ray.ray.at(camera.position.distanceTo(controls.target), new THREE.Vector3());
  const notch = Math.max(-3, Math.min(3, (ev.deltaMode === 1 ? ev.deltaY / 3 : ev.deltaY / 100)));
  const prev = zoomAnim ? zoomAnim.left : 0;
  zoomAnim = { P: P0, left: prev + notch * Math.log(1.18) };
  anim = null; redraw(false);
}, { passive: false });
function stepZoom() {
  if (!zoomAnim) return;
  let d = zoomAnim.left * 0.3; if (Math.abs(zoomAnim.left) < 1e-3) d = zoomAnim.left;
  zoomAnim.left -= d;
  const dist = camera.position.distanceTo(controls.target);
  const s0 = Math.exp(d);
  const s = Math.max(controls.minDistance / dist, Math.min(controls.maxDistance / dist, s0));
  if (s !== s0) zoomAnim.left = 0;
  const Pz = zoomAnim.P;
  camera.position.sub(Pz).multiplyScalar(s).add(Pz);
  controls.target.sub(Pz).multiplyScalar(s).add(Pz);
  if (camera.position.z < -KOTEL_TZAFON ? camera.position.y < -15.7 : camera.position.y < 0.3) camera.position.y = camera.position.z < -KOTEL_TZAFON ? -15.7 : 0.3;
  if (zoomAnim.left === 0 || Math.abs(zoomAnim.left) < 1e-3) zoomAnim = null;
  dirty = true;
}

function resize() { const w = wrap.clientWidth, h = wrap.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); redraw(false); }
window.addEventListener('resize', resize); resize();
// ----- save picture -----
document.getElementById('savepic').addEventListener('click', () => {
  const w = wrap.clientWidth, h = wrap.clientHeight, pr = renderer.getPixelRatio();
  const k = Math.max(1, Math.min(3840 / w, 4));
  renderer.setPixelRatio(1); renderer.setSize(Math.round(w * k), Math.round(h * k), false);
  renderer.render(scene, camera);
  renderer.domElement.toBlob((blob) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'beit_hamikdash.png'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, 'image/png');
  renderer.setPixelRatio(pr); renderer.setSize(w, h); redraw(false);
});

window.__frames = 0;
function tick() {
  requestAnimationFrame(tick);
  if (anim) { let k = (performance.now() - anim.s) / 900; if (k >= 1) k = 1; const e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(anim.p0, anim.p1, e); controls.target.lerpVectors(anim.t0, anim.t1, e); if (k === 1) anim = null; dirty = true; }
  stepZoom();
  controls.update();
  if (!dirty) return;
  dirty = false; window.__frames++;
  renderer.render(scene, camera);
}
tick();
