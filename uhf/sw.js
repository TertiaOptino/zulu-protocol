/* The Federation's Edge. Scope is /uhf/ only. Never fall back to the parent game. */
const CACHE = "edge-b7e41d90";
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
  "./js/modules/registry.js",
  "./js/graphics.js",
  "./vendor/three.module.js",
  "./vendor/VENDOR.json",
];

function uhfOwn(pathname) {
  return pathname.includes("/uhf/") || pathname.endsWith("/uhf");
}
async function looksLikeZulu(res) {
  if (!res) return false;
  try {
    const text = await res.clone().text();
    return text.includes("__ZULU_BUILD") || text.includes("<title>Zulu Protocol</title>");
  } catch (_) {
    return false;
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  const precache = caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).catch(() => {});
  event.waitUntil(Promise.race([precache, new Promise((resolve) => setTimeout(resolve, 400))]));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("edge-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()).then(() => {
    // A Zulu page served at this URL registers ./sw.js, which is THIS worker.
    // Replace that document. navigate() must not be awaited inside waitUntil.
    setTimeout(replaceZuluDocument, 40);
  }));
});

function replaceZuluDocument() {
  self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((all) => {
    for (const client of all) {
      let path = "";
      try { path = new URL(client.url).pathname; } catch (_) { continue; }
      if (!uhfOwn(path)) continue;
      const channel = new MessageChannel();
      let settled = false;
      const finish = (isEdge) => {
        if (settled) return;
        settled = true;
        if (isEdge || !client.navigate) return;
        const next = new URL(client.url);
        if (next.searchParams.get("uhf-sw") === "1") return;
        next.searchParams.set("uhf-sw", "1");
        client.navigate(next.href).catch(() => {});
      };
      const timer = setTimeout(() => finish(false), 300);
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        finish(!!(event.data && event.data.uhf));
      };
      try { client.postMessage({ type: "zulu-uhf-ping" }, [channel.port2]); }
      catch (_) { clearTimeout(timer); finish(false); }
    }
  }).catch(() => {});
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!uhfOwn(url.pathname)) return;
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      let res = await fetch(req, { cache: "no-store" }).catch(() => null);
      if (!res || !res.ok || await looksLikeZulu(res)) {
        const bust = new URL(req.url);
        bust.searchParams.set("uhf-fresh", String(Date.now()));
        res = await fetch(bust.href, { cache: "no-store" }).catch(() => null);
      }
      if (!res || !res.ok || await looksLikeZulu(res)) {
        return new Response("<!doctype html><meta charset=utf-8><title>The Federation's Edge</title><p>Opening the game…</p><script>location.replace(location.pathname)</script>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
        });
      }
      return res;
    })());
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
