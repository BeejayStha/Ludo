import "@supabase/functions-js/edge-runtime.d.ts";
import { roomAPI } from "../_shared/supabase-room-api.js";

const base = Deno.env.get("SUPABASE_URL");
const secrets = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
const key = secrets.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!key || !base) {
  throw new Error("Missing server-side Supabase configuration.");
}

Deno.serve(roomAPI(base, key));
