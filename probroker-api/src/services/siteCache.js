/**
 * Asks the Next.js site to drop its cached property pages (app/api/revalidate), so a listing that
 * is added, approved, edited, hidden or deleted shows on the site right away instead of after the
 * 15-minute revalidate window. No-op unless SITE_URL and REVALIDATE_SECRET are set.
 *
 * Every write to the properties collection calls scheduleRevalidate() (hooks in models/Property.js),
 * whichever route made it: admin panel, owner's own edit, webhook, bulk import, scripts.
 */

let lastWriteAt = 0;
let lastRevalidatedAt = 0;

async function revalidateSiteProperties() {
  const site = (process.env.SITE_URL || '').replace(/\/+$/, '');
  const secret = process.env.REVALIDATE_SECRET || '';
  if (!site || !secret) return false;
  const startedAt = Date.now();
  try {
    const res = await fetch(`${site}/api/revalidate`, {
      method: 'POST',
      headers: { 'x-revalidate-secret': secret },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error(`[siteCache] revalidate failed: HTTP ${res.status}`);
    else lastRevalidatedAt = startedAt;
    return res.ok;
  } catch (e) {
    console.error('[siteCache] revalidate failed:', e.message);
    return false;
  }
}

// Writes come in bursts (a bulk import is hundreds of them), so the site is asked once, a moment
// after the burst ends: DEBOUNCE_MS after the last write, but never later than MAX_WAIT_MS after
// the first one, so a long import still shows its listings while it runs.
const DEBOUNCE_MS = 1500;
const MAX_WAIT_MS = 10000;
let timer = null;
let firstPendingAt = 0;

function scheduleRevalidate() {
  lastWriteAt = Date.now();
  if (!firstPendingAt) firstPendingAt = lastWriteAt;
  if (timer) clearTimeout(timer);
  const wait = Math.max(0, Math.min(DEBOUNCE_MS, firstPendingAt + MAX_WAIT_MS - lastWriteAt));
  timer = setTimeout(() => {
    timer = null;
    firstPendingAt = 0;
    // Already done since the last write (e.g. the webhook asks right away and waits for it).
    if (lastRevalidatedAt >= lastWriteAt) return;
    revalidateSiteProperties();
  }, wait);
  if (timer.unref) timer.unref(); // never keeps the process alive on shutdown
}

module.exports = { revalidateSiteProperties, scheduleRevalidate };
