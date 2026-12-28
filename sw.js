// Keeps a full copy of the game on the computer, so it starts without internet.
// release.py rewrites VERSION and FILES. A changed version makes browsers fetch the new game in the background.
const VERSION = 'db2fb2b50926';
const FILES = ["./", "icon-192.png", "icon-512.png", "js/ai.js", "js/app.js", "js/audio.js", "js/bench.js", "js/body.js", "js/core.js", "js/env.js", "js/fx.js", "js/guns.js", "js/main.js", "js/player.js", "js/render.js", "js/sculpt.js", "js/tex.js", "js/ui.js", "js/units.js", "js/worker.js", "js/world.js", "manifest.json"];
const LIBS = [
  'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.7.8/build/index.module.js',
];
const FONTS = 'https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@400;500;600;700&family=Saira+Stencil+One&display=swap';
const PREFIX = 'harrow-point-', CACHE = PREFIX + VERSION;

async function store(cache, url) {
  const r = await fetch(url, { cache: 'reload' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  await cache.put(url, r.clone());
  return r;
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  // all or nothing: a half-downloaded update must never replace a working game
  await Promise.all([...FILES, ...LIBS].map(u => store(c, u)));
  // fonts are a nicety, so the game still installs without them
  try {
    const css = await (await store(c, FONTS)).text();
    await Promise.all([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => store(c, m[1])));
  } catch {}
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'update-now') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const own = new URL(e.request.url).origin === location.origin;
    const hit = e.request.mode === 'navigate' ? await c.match('./') : await c.match(e.request.url, { ignoreSearch: own });
    return hit || fetch(e.request);
  })());
});
