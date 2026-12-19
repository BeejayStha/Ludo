import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";

const root = new URL("./", import.meta.url);

// Load .env (if present) without overriding variables already set, e.g. by Cloudflare.
try {
  for (const line of (await readFile(new URL(".env", root), "utf8")).split(
    /\r?\n/,
  )) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env))
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const worker = await readFile(new URL("sw.js", root), "utf8");
const assetMatch = worker.match(/const\s+assets\s*=\s*(\[[\s\S]*?\]);/);

if (!assetMatch) {
  throw new Error(
    "Could not find the assets array in the generated service worker. Check the worker file format.",
  );
}

const assetList = assetMatch[1];
const assets = JSON.parse(
  assetList.replaceAll("'", '"').replace(/,\s*]/g, "]"),
);
const hash = createHash("sha256");
// Optional: TURN_URLS="turn:host:80,turns:host:443?transport=tcp" TURN_USERNAME=... TURN_CREDENTIAL=...
const turnUrls = (process.env.TURN_URLS || "")
  .split(",")
  .map((u) => u.trim())
  .filter(Boolean);
const turn = turnUrls.length
  ? [
      {
        urls: turnUrls,
        username: process.env.TURN_USERNAME || "",
        credential: process.env.TURN_CREDENTIAL || "",
      },
    ]
  : [];
const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const key = process.env.SUPABASE_PUBLIC_KEY;
if (Boolean(url) !== Boolean(key))
  throw Error("Provide both Supabase public settings.");
if (key && !key.startsWith("sb_publishable_")) {
  let role;
  try {
    role = JSON.parse(Buffer.from(key.split(".")[1], "base64url")).role;
  } catch {}
  if (role !== "anon")
    throw Error("Use a publishable key or legacy anon key for the frontend.");
}

for (const file of assets) {
  let bytes = await readFile(new URL(file, root));
  if (file === "config.js" && (url || turn.length)) {
    if (url && new URL(url).protocol !== "https:")
      throw Error("Use your HTTPS Supabase project URL.");
    bytes = Buffer.from(
      "export const SUPABASE_URL = " +
        JSON.stringify(url || "") +
        ";\nexport const SUPABASE_PUBLIC_KEY = " +
        JSON.stringify(key || "") +
        ";\nexport const TURN_SERVERS = " +
        JSON.stringify(turn) +
        ";\n",
    );
  }
  const destination = join("dist", file);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  hash.update(file).update(bytes);
}
const version = hash.digest("hex").slice(0, 14);
await writeFile(
  "dist/sw.js",
  worker.replace("multiplayer-rules-2", "multiplayer-" + version),
);
console.log(
  url
    ? "Static PWA ready in dist/ (online rooms -> " + url + ")"
    : "WARNING: built WITHOUT Supabase settings. Private rooms will not work on a deployed site.",
);
