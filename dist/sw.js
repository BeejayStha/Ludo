const scope = self.registration.scope;
const scopePath = new URL(scope).pathname;
const prefix = "ludo-club:" + scope + ":";
const cacheName = prefix + "multiplayer-91e3a9d7f91724";

const assets = [
  "index.html",
  "style.css",
  "manifest.webmanifest",
  "icon-180.png",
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
  "sounds/react-laugh.wav",
  "sounds/react-wow.wav",
  "sounds/react-clap.wav",
  "sounds/react-fire.wav",
  "sounds/react-cry.wav",
  "sounds/react-handshake.wav",
  "sounds/react-thumbsup.wav",
  "sounds/react-party.wav",
  "sounds/react-angry.wav",
  "sounds/react-cool.wav",
  "sounds/react-pray.wav",
  "sounds/react-think.wav",
  "online.js",
  "config.js",
  "supabase/functions/_shared/game.js",
  "supabase/functions/_shared/bots.js",
  "supabase/functions/_shared/reactions.js",
];

const cacheAssets = assets.map((path) =>
  path === "index.html" ? scope : new URL(path, scope).href,
);

self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(cacheAssets))
      .then(() => self.skipWaiting()),
  ),
);

self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(prefix) && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => clients.claim()),
  ),
);

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  if (e.request.method !== "GET" || !url.href.startsWith(scope)) return;

  const path = url.pathname.slice(scopePath.length) || "index.html";

  if (!assets.includes(path)) return;

  const cacheKey = path === "index.html" ? scope : new URL(path, scope).href;

  e.respondWith(
    caches.open(cacheName).then(async (cache) => {
      return (await cache.match(cacheKey)) || fetch(cacheKey);
    }),
  );
});
