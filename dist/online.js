import { SUPABASE_URL as url, SUPABASE_PUBLIC_KEY as key } from "./config.js";
const authKey = "ludo.auth." + (url || "local");
let signing = null;
async function jsonPost(endpoint, body, headers = {}) {
  let res;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw Error("Connection lost. Reconnecting…");
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw Error(
      url
        ? "Supabase rooms are not reachable. Deploy the 'rooms' function and check the project URL."
        : "Online rooms are not configured. Build the site with SUPABASE_URL and SUPABASE_PUBLIC_KEY, or run npm start locally.",
    );
  }
  if (!res.ok) {
    const e = Error(
      data.error_description || data.msg || data.error || "Room unavailable.",
    );
    e.status = res.status;
    throw e;
  }
  return data;
}
async function credentials() {
  let a = JSON.parse(localStorage.getItem(authKey) || "null");
  if (a?.access_token && (!url || a.expires_at > Date.now() / 1000 + 45))
    return a;
  if (!url) {
    const { token } = await jsonPost("./api/session", {});
    a = { access_token: token };
  } else if (a?.refresh_token)
    a = await jsonPost(
      url + "/auth/v1/token?grant_type=refresh_token",
      { refresh_token: a.refresh_token },
      { apikey: key },
    );
  else
    a = await jsonPost(url + "/auth/v1/signup", { data: {} }, { apikey: key });
  localStorage.setItem(authKey, JSON.stringify(a));
  return a;
}
export async function rpc(op, fields = {}) {
  signing ??= credentials().finally(() => {
    signing = null;
  });
  const a = await signing;
  try {
    return await jsonPost(
      url ? url + "/functions/v1/rooms" : "./api/rooms",
      { op, ...fields },
      {
        Authorization: "Bearer " + a.access_token,
        ...(url ? { apikey: key } : {}),
      },
    );
  } catch (e) {
    if (e.status === 401 && !url) localStorage.removeItem(authKey);
    throw e;
  }
}
