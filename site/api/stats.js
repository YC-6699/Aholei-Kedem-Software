// /api/stats?key=…: the daily counts of /download, for the nightly job that keeps
// them in git (stats.yml). Only totals, nothing about any one visitor; if the
// project sets STATS_KEY, the key is required.
import { timingSafeEqual } from 'node:crypto';

function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

const pairs = (arr) => { const o = {}; for (let i = 0; i + 1 < (arr || []).length; i += 2) o[arr[i]] = Number(arr[i + 1]); return o; };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.STATS_KEY;
  if (key && !same(req.query?.key || '', key)) { res.status(403).json({ error: 'forbidden' }); return; }
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) { res.status(503).json({ error: 'no storage connected' }); return; }
  const call = async (cmds) => {
    const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
    return (await r.json()).map((x) => x.result);
  };
  const [days] = await call([['SMEMBERS', 'dl:days']]);
  days.sort();
  const out = [];
  for (const d of days) {
    const [hits, people, country, host, src, skipped] = await call([
      ['GET', `dl:${d}:hits`], ['PFCOUNT', `dl:${d}:people`],
      ['HGETALL', `dl:${d}:country`], ['HGETALL', `dl:${d}:host`], ['HGETALL', `dl:${d}:src`],
      ['HGETALL', `dl:${d}:skipped`],
    ]);
    out.push({ date: d, hits: Number(hits || 0), people: Number(people || 0), country: pairs(country), host: pairs(host), src: pairs(src), skipped: pairs(skipped) });
  }
  res.status(200).json({ days: out });
}
