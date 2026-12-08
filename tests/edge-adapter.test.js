import test from 'node:test';
import assert from 'node:assert/strict';
import {roomAPI} from '../supabase/functions/_shared/supabase-room-api.js';

test('Edge HTTP adapter validates Auth and retries a failed conditional database write',async()=>{
 let row,failOnce=true;
 async function transport(endpoint,options){
  const url=new URL(endpoint);
  if(url.pathname==='/auth/v1/user'){
   const uid=options.headers.Authorization.slice(7);
   return ['host','guest'].includes(uid)?Response.json({id:uid}):new Response(null,{status:401});
  }
  assert.equal(url.pathname,'/rest/v1/ludo_rooms');assert.equal(options.headers.apikey,'sb_secret_test');
  if(options.method==='POST'){row=JSON.parse(options.body);return new Response(null,{status:201});}
  assert.equal(url.searchParams.get('code'),'eq.'+row.code);
  if(options.method==='PATCH'){
   assert.equal(options.headers.Prefer,'return=representation');
   assert.equal(url.searchParams.get('version'),'eq.'+row.version);
   if(failOnce){failOnce=false;return Response.json([]);}
   row={...row,...JSON.parse(options.body)};return Response.json([{version:row.version}]);
  }
  return Response.json([{document:row.document}]);
 }
 const api=roomAPI('https://example.invalid','sb_secret_test',transport);
 const call=(user,payload)=>api(new Request('http://localhost/rooms',{method:'POST',headers:{Authorization:'Bearer '+user},body:JSON.stringify(payload)}));
 assert.equal((await call('invalid',{op:'create'})).status,401);
 const created=await (await call('host',{op:'create',name:'Rob',rate:10})).json();
 const joined=await (await call('guest',{op:'join',name:'Min',code:created.code})).json();
 assert.equal(joined.me,2);assert.equal(joined.version,1);assert.equal(joined.host,false);
 assert.equal(joined.players[0].uid,undefined);
});
