import {request, RoomError} from './rooms.js';

// Supabase Auth establishes the seat identity. Only server credentials reach
// PostgREST. The same room command handler is used by the local server.
export function roomAPI(base, key, send = fetch) {
  const table = base + '/rest/v1/ludo_rooms';
  const headers = {apikey:key, 'Content-Type':'application/json'};
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  const cors = {
    'Access-Control-Allow-Origin':'*',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type',
    'Access-Control-Allow-Methods':'POST, OPTIONS'
  };

  // Remember tokens Supabase Auth already validated for 60s so most requests
  // skip the extra /auth/v1/user round trip.
  const known = new Map();
  async function userId(authorization) {
    const hit = known.get(authorization);
    if (hit && hit.until > Date.now()) return hit.id;
    known.delete(authorization);
    const user = await send(base + '/auth/v1/user', {headers:{apikey:key, Authorization:authorization}});
    if (!user.ok) return null;
    const {id} = await user.json();
    if (known.size > 500) known.clear();
    known.set(authorization, {id, until:Date.now() + 60000});
    return id;
  }

  async function checked(response) {
    if (!response.ok) throw Error('Room storage unavailable.');
    return response;
  }

  const store = {
    async insert(room) {
      const body = {code:room.code, version:room.version, document:room};
      const response = await send(table, {method:'POST', headers, body:JSON.stringify(body)});
      if (response.status === 409) return false;
      await checked(response);
      return true;
    },
    async read(code) {
      const response = await checked(await send(table + '?code=eq.' + code + '&select=document', {headers}));
      const [row] = await response.json();
      return row?.document;
    },
    async write(room, expectedVersion) {
      const query = '?code=eq.' + room.code + '&version=eq.' + expectedVersion + '&select=version';
      const response = await checked(await send(table + query, {
        method:'PATCH',
        headers:{...headers, Prefer:'return=representation'},
        body:JSON.stringify({version:room.version, document:room, updated_at:new Date().toISOString()})
      }));
      const updated = await response.json();
      return updated.length === 1;
    }
  };

  return async function handle(req) {
    const reply = (value, status = 200) => Response.json(value, {status, headers:cors});
    if (req.method === 'OPTIONS') return new Response(null, {headers:cors});
    if (req.method !== 'POST') return reply({error:'POST required.'}, 405);
    try {
      const authorization = req.headers.get('Authorization');
      if (!authorization?.startsWith('Bearer ')) return reply({error:'Sign in required.'}, 401);
      const id = await userId(authorization);
      if (!id) return reply({error:'Session expired.'}, 401);
      let command;
      try { const body=await req.text();if(body.length>90000)return reply({error:'Too large.'},413);command=JSON.parse(body); } catch { return reply({error:'Invalid JSON.'}, 400); }
      if (!command || typeof command !== 'object') return reply({error:'Invalid command.'}, 400);
      return reply(await request(store, id, command));
    } catch (error) {
      if (error instanceof RoomError) return reply({error:error.message}, error.status);
      return reply({error:'Room request failed.'}, 500);
    }
  };
}
