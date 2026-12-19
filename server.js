// Local development server. The deployed PWA uses the Supabase Edge Function.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { request } from "./supabase/functions/_shared/rooms.js";
const rooms = new Map(),
  sessions = new Set();
const store = {
  async insert(r) {
    if (rooms.has(r.code)) return false;
    rooms.set(r.code, r);
    return true;
  },
  async read(c) {
    return rooms.get(c);
  },
  async write(r, v) {
    if (rooms.get(r.code)?.version !== v) return false;
    rooms.set(r.code, r);
    return true;
  },
};
const publicFiles = new Set([
  "index.html",
  "style.css",
  "manifest.webmanifest",
  "sw.js",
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
  "icon-192.png",
  "icon-512.png",
  ...["game", "reactions", "bots"].map(
    (n) => "supabase/functions/_shared/" + n + ".js",
  ),
]);
const mime = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  png: "image/png",
  wav: "audio/wav",
  webmanifest: "application/manifest+json",
};
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const json = (v, status = 200) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(v));
  };
  try {
    if (req.method === "POST" && path === "/api/session") {
      const token = crypto.randomUUID();
      sessions.add(token);
      return json({ token });
    }
    if (req.method === "POST" && path === "/api/rooms") {
      const token = req.headers.authorization?.replace(/^Bearer /, "");
      if (!sessions.has(token))
        return json({ error: "Local session expired." }, 401);
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 90000) return json({ error: "Too large." }, 413);
      }
      return json(await request(store, token, JSON.parse(raw)));
    }
    const f = path === "/" ? "index.html" : path.slice(1);
    if (!publicFiles.has(f)) return json({ error: "Not found" }, 404);
    const bytes = await readFile(new URL("./" + f, import.meta.url));
    res.writeHead(200, {
      "Content-Type": mime[f.split(".").pop()],
      "Cache-Control": "no-cache",
    });
    res.end(bytes);
  } catch (e) {
    json({ error: e.message }, e.status || 400);
  }
});
export { server };
if (process.argv[1] === fileURLToPath(import.meta.url))
  server.listen(
    Number(process.env.PORT || 8008),
    process.env.HOST || "127.0.0.1",
    () => console.log("Ludo Club: http://localhost:" + server.address().port),
  );
