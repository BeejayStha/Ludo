const prefix = "ludo-club:" + self.registration.scope + ":";
const cacheName = prefix + "multiplayer-rules-1";
const assets = [
  "index.html",
  "style.css",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "app.js",
  "view.js",
  "feedback.js",
  "audio.js",
  "voice.js",
  "sounds/roll-1.wav",
  "sounds/roll-2.wav",
  "sounds/roll-3.wav",
  "sounds/move-1.wav",
  "sounds/move-2.wav",
  "sounds/move-3.wav",
  "sounds/capture.wav",
  "sounds/home.wav",
  "sounds/win.wav",
  "online.js",
  "config.js",
  "supabase/functions/_shared/game.js",
  "supabase/functions/_shared/bots.js",
  "supabase/functions/_shared/reactions.js",
];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(assets))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(prefix) && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url),
    scope = self.registration.scope;
  if (e.request.method !== "GET" || !u.href.startsWith(scope)) return;
  const path = u.pathname.slice(new URL(scope).pathname.length) || "index.html";
  if (!assets.includes(path)) return;
  e.respondWith(
    caches
      .open(cacheName)
      .then(async (c) => (await c.match(path)) || fetch(e.request)),
  );
});
