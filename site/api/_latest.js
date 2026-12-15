// The newest release of the program on GitHub: its version, date and installer.
// Shared by /download and /api/version, so the page always names the very
// version that the button downloads. Kept for 5 minutes per server instance.
const REPO = 'YC-6699/Eshkolot';

// Is the program offered for download now? While false (the owner's decision,
// Dec 2026: the program is still being set up), /download gives no installer
// and the page says a version will be released in the coming days.
export const DOWNLOAD_OPEN = false;
export const FALLBACK = `https://github.com/${REPO}/releases/latest`;

let cache = { rel: null, at: 0 };

export async function latest() {
  if (cache.rel && Date.now() - cache.at < 5 * 60 * 1000) return cache.rel;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'eshkolot-site' },
      signal: AbortSignal.timeout(2500),
    });
    if (r.ok) {
      const j = await r.json();
      const a = (j.assets || []).find((x) => /-setup\.exe$/i.test(x.name));
      if (a) {
        cache = { rel: { version: String(j.tag_name || '').replace(/^v/, ''), date: j.published_at, url: a.browser_download_url }, at: Date.now() };
        return cache.rel;
      }
    }
  } catch {}
  return cache.rel;
}
