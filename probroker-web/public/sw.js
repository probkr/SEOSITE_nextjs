// Minimal service worker so AllFlats can be installed as an app (registered by
// components/PwaSetup.js). It caches nothing: every request still goes to the network,
// so listings and prices are always fresh. The only extra is a small "you're offline"
// page when a page can't be loaded at all.

const OFFLINE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>You're offline - AllFlats</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#fff;color:#0F1324;text-align:center;padding:24px}
img{width:72px;height:72px;border-radius:50%}h1{font-size:20px;margin:16px 0 6px}p{margin:0 0 20px;color:#6b7280;font-size:14px}
button{background:#EA6A1F;color:#fff;border:0;border-radius:999px;padding:10px 22px;font-size:14px;font-weight:600;cursor:pointer}</style></head>
<body><div><img src="/icon-192.png" alt=""><h1>You're offline</h1><p>Check your internet connection and try again.</p>
<button onclick="location.reload()">Try again</button></div></body></html>`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Lets page loads start while the worker boots, so it adds no delay.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  // Only page loads; images, scripts and API calls are left to the browser untouched.
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(event.request);
      } catch {
        return new Response(OFFLINE_HTML, {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }
    })()
  );
});
