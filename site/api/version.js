// /api/version: the version the download button gives now, for the page's
// version line. Never cached by the browser or a filter on the way.
import { latest } from './_latest.js';

export default async function handler(req, res) {
  const rel = await latest();
  res.setHeader('Cache-Control', 'no-store');
  if (!rel) { res.statusCode = 503; res.end('{}'); return; }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ version: rel.version, date: rel.date }));
}
