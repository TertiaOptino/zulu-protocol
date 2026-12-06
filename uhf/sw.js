/* The Federation's Edge. Scope is /uhf/ only. Never fall back to the parent game. */
const CACHE = "edge-7a3c91e4";
const ASSETS = [
  "./",
  "./index.html",
  "./build.json",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./css/game.css",
  "./js/main.js",
  "./js/title.js",
  "./js/build.js",
  "./js/world.js",
  "./js/sim.js",
  "./js/soldier.js",
  "./js/materials.js",
  "./js/audio.js",
  "./js/controls.js",
  "./js/bridge.js",
  "./js/battleview.js",
  "./vendor/three.module.js",
  "./vendor/VENDOR.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("edge-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.includes("/uhf/") && !url.pathname.endsWith("/uhf")) return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("./index.html").then((hit) => hit || Response.error())));
    return;
  }
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
    }
    return res;
  })));
});
