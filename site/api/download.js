// /download: sends the visitor to the newest installer of the program on GitHub,
// and counts the visit (no cookies, no address kept: only a daily hash of it,
// to count different people). Counting never holds up or breaks the download.
import { createHash } from 'node:crypto';
import { latest, FALLBACK, DOWNLOAD_OPEN } from './_latest.js';

const BOTS = /bot|crawl|spider|slurp|preview|fetch|curl|wget|python|httpclient|headless|monitor|scan|facebookexternalhit|whatsapp|telegram/i;

async function installerUrl() {
  const rel = await latest();
  return rel ? rel.url : FALLBACK;
}

function redis() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function count(req) {
  const db = redis();
  if (!db) return;
  const h = req.headers;
  const ua = h['user-agent'] || '';
  const day = new Date().toISOString().slice(0, 10);
  // Only a person's own click counts: a browser marks it as a navigation
  // (Sec-Fetch-Mode: navigate). A filter's or a scanner's own copy of the
  // request (NetFree checks every page and file first), a link preview, a
  // prefetch or a bot carries no such mark, and is kept apart as "skipped".
  const prefetch = /prefetch|prerender/i.test(`${h['sec-purpose'] || ''} ${h['purpose'] || ''} ${h['x-purpose'] || ''}`);
  const why = !DOWNLOAD_OPEN ? 'closed' : req.method === 'HEAD' ? 'head' : !ua || BOTS.test(ua) ? 'bot' : prefetch ? 'prefetch'
    : h['sec-fetch-mode'] !== 'navigate' ? 'not-browser' : '';
  if (why) {
    await fetch(`${db.url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${db.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([['HINCRBY', `dl:${day}:skipped`, why, 1], ['SADD', 'dl:days', day]]),
      signal: AbortSignal.timeout(1500),
    });
    return;
  }
  const ip = String(h['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || '';
  const who = createHash('sha256').update(`${process.env.STATS_SALT || db.token}|${day}|${ip}|${ua}`).digest('hex').slice(0, 20);
  // The same person again within two minutes is the same download: NetFree
  // (and some browsers) send a person's one click twice, both as navigations.
  const first = await fetch(`${db.url}/set/dl:seen:${who}/1/EX/120/NX`, {
    headers: { Authorization: `Bearer ${db.token}` },
    signal: AbortSignal.timeout(1500),
  }).then((r) => r.json()).catch(() => ({ result: 'OK' }));
  if (first && first.result === null) {
    await fetch(`${db.url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${db.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([['HINCRBY', `dl:${day}:skipped`, 'repeat', 1], ['SADD', 'dl:days', day]]),
      signal: AbortSignal.timeout(1500),
    });
    return;
  }
  const country = req.headers['x-vercel-ip-country'] || '??';
  const host = String(req.headers['host'] || '').toLowerCase();
  const src = String(req.query?.src || '').slice(0, 20) || '-';
  await fetch(`${db.url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${db.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([
      ['INCR', `dl:${day}:hits`],
      ['PFADD', `dl:${day}:people`, who],
      ['HINCRBY', `dl:${day}:country`, country, 1],
      ['HINCRBY', `dl:${day}:host`, host, 1],
      ['HINCRBY', `dl:${day}:src`, src, 1],
      ['SADD', 'dl:days', day],
    ]),
    signal: AbortSignal.timeout(1500),
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!DOWNLOAD_OPEN) {
    // Not offered yet: the page explains (the click is kept apart as "closed").
    await count(req).catch(() => {});
    res.writeHead(302, { Location: '/?soon=1' });
    res.end();
    return;
  }
  const [url] = await Promise.all([installerUrl(), count(req).catch(() => {})]);
  res.writeHead(302, { Location: url });
  res.end();
}
