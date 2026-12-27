/* High Command service worker. Scope is /ww3/ only. It never answers another game. */
const CACHE = "high-command-v3";
const ASSETS = [
  "./", "./index.html", "./favicon.svg", "./manifest.webmanifest", "./css/game.css",
  "./js/main.js", "./js/ui.js", "./js/world3d.js", "./js/models.js", "./js/proj.js",
  "./js/sim.js", "./js/ai.js", "./js/units.js", "./js/save.js", "./js/economy.js", "./js/research.js",
  "./data/sources.js", "./data/world.json", "./vendor/three.module.js",
];

function own(pathname) {
  return pathname.includes("/ww3/") || pathname.endsWith("/ww3");
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("high-command-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !own(url.pathname)) return;
  if (/\/sw\.js$/.test(url.pathname)) return;
  event.respondWith(fetch(req).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
    }
    return res;
  }).catch(() => caches.match(req)));
});
