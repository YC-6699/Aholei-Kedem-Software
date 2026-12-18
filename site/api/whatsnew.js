// /api/whatsnew: the program's "what is new", for the page /news.
// The text lives in the program's repository (whatsnew/whatsnew.json on main,
// written by the release thread with every version), so the site never keeps
// a copy of its own: a new version's notes show here within minutes.
//   /api/whatsnew            → the JSON file, as it is
//   /api/whatsnew?img=x.webp → a picture of whatsnew/img/, passed through here
//                              (some web filters refuse raw.githubusercontent.com)
const RAW = 'https://raw.githubusercontent.com/YC-6699/Eshkolot/main/whatsnew/';
const KEEP = 3 * 60 * 1000;
const IMG = /^[a-z0-9][a-z0-9._-]{0,80}\.(webp|png|jpg|jpeg|gif)$/i;
const TYPES = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif' };

let cache = { body: null, at: 0 };

async function get(path, ms) {
  return fetch(RAW + path, { headers: { 'User-Agent': 'eshkolot-site' }, signal: AbortSignal.timeout(ms) });
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const img = url.searchParams.get('img');

  if (img !== null) {
    if (!IMG.test(img) || img.includes('..')) { res.statusCode = 400; res.end(); return; }
    try {
      const r = await get('img/' + img, 8000);
      if (!r.ok) { res.statusCode = r.status === 404 ? 404 : 502; res.end(); return; }
      const buf = Buffer.from(await r.arrayBuffer());
      res.setHeader('Content-Type', TYPES[img.split('.').pop().toLowerCase()]);
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
      res.end(buf);
    } catch { res.statusCode = 502; res.end(); }
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  // the browser asks again every visit; Vercel's edge keeps it for 5 minutes
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600');
  if (cache.body && Date.now() - cache.at < KEEP) { res.end(cache.body); return; }
  try {
    const r = await get('whatsnew.json', 5000);
    if (r.ok) {
      const text = await r.text();
      JSON.parse(text); // never pass on a broken file: keep the last good one
      cache = { body: text, at: Date.now() };
      res.end(text);
      return;
    }
    if (r.status === 404 && !cache.body) { res.end('[]'); return; }
  } catch {}
  if (cache.body) { res.end(cache.body); return; }
  res.statusCode = 503;
  res.setHeader('Cache-Control', 'no-store');
  res.end('{"error":"unavailable"}');
}
