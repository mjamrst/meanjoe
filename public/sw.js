/* Mean Joe service worker.
 *
 * Goal: open instantly and work offline. Writes already survive offline via the app's
 * IndexedDB outbox; this worker only makes the *app shell* available without a network.
 *
 * - Page navigations: network first, fall back to the cached page (or the Today shell).
 * - Hashed build assets (/_next/static): cache first; they never change.
 * - Icons/manifest: stale-while-revalidate.
 * - Everything else (Supabase API, auth, signed photo URLs) is never touched or cached,
 *   so private data and progress photos are never stored by this worker.
 */
const VERSION = "mj-v4";
const SHELL = `${VERSION}-shell`;
const STATIC = `${VERSION}-static`;
const SHELL_PAGES = ["/", "/week", "/month", "/season", "/photos", "/passages", "/settings", "/routines", "/login"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => Promise.allSettled(SHELL_PAGES.map((p) => fetch(p, { credentials: "same-origin" }).then((r) => cacheable(r) && c.put(p, r)))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function cacheable(res) {
  // Only plain successful same-origin responses (no redirects, no opaque responses).
  return res && res.ok && res.type === "basic" && !res.redirected;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, fonts, etc.
  if (url.pathname.startsWith("/auth/")) return; // auth callbacks must hit the network

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (cacheable(res)) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(async () => {
          const c = await caches.open(SHELL);
          // A page renders for its own URL, so never substitute a different page's shell
          // (e.g. Today for an unvisited /day/<date>): show a small offline page instead.
          return (await c.match(url.pathname)) || offlinePage();
        }),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (cacheable(res)) c.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest" || /^\/(apple-)?icon/.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC).then(async (c) => {
        const hit = await c.match(req);
        const fresh = fetch(req)
          .then((res) => {
            if (cacheable(res)) c.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || fresh;
      }),
    );
  }
});

function offlinePage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0c0c0d"><title>Offline · Mean Joe</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#0c0c0d;color:#f3f1ea;font:16px/1.5 -apple-system,system-ui,sans-serif;text-align:center;padding:24px}
h1{font:700 40px/1 Impact,'Arial Narrow',sans-serif;color:#ffb81c;text-transform:uppercase;margin:0 0 8px}p{color:#a09c90;margin:0 0 24px}
a{display:inline-block;background:#ffb81c;color:#15140f;font-weight:600;padding:14px 24px;border-radius:16px;text-decoration:none}</style></head>
<body><main><h1>Rain delay</h1><p>You're offline and this page hasn't been opened on this phone yet.<br>Anything you log on Today still saves and syncs later.</p><a href="/">Back to Today</a></main></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
