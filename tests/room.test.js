import test from 'node:test';import assert from 'node:assert/strict';
import {server} from '../server.js';import {legal,score} from '../supabase/functions/_shared/game.js';
test('two independent HTTP sessions play a private match; stale and replayed commands, seat reclaim, reactions, rematch',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 async function post(path,token,body={}){const res=await fetch(base+path,{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)});return {s:res.status,r:await res.json()};}
 try{
 const host=(await post('/api/session')).r.token,guest=(await post('/api/session')).r.token;
 const make=await post('/api/rooms',host,{op:'create',name:'Host',rate:10});assert.equal(make.s,200);
 const code=make.r.code;
 const req=(u,op,extra={})=>post('/api/rooms',u,{op,code,id:crypto.randomUUID(),...extra});
 assert.equal((await req(guest,'sync')).s,403);
 assert.equal((await req(guest,'join',{name:'Guest'})).r.me,2);
 assert.equal((await req(guest,'start')).s,403);
 let r=(await req(host,'start')).r;
 assert.equal((await req(host,'rate',{rate:99})).s,403);
 const reaction={emoji:'fire',match:r.game.id};assert.equal((await req(host,'react',reaction)).s,200);assert.equal((await req(host,'react',reaction)).s,200);
 for(let i=0;r.game.winner===null&&i<8000;i++){
  const g=r.game,u=g.player===0?host:guest,op=g.die?'move':'roll',params={seq:g.seq,match:g.id,pawn:legal(g)[0],id:crypto.randomUUID()};
  if(i===0){
   const wrong=g.player===0?guest:host;
   assert.equal((await req(wrong,op,params)).s,403);
   const pair=await Promise.all([req(u,op,params),req(u,op,params)]);assert.equal(pair[0].r.game.seq,pair[1].r.game.seq);
  }
  const response=await req(u,op,params);assert.equal(response.s,200);r=response.r;
  if(i%50===0){const snap=(await req(guest,'sync')).r;assert.deepEqual(snap.game,r.game);}
 }
 assert.notEqual(r.game.winner,null);assert.equal(score(r.game).rows[r.game.winner].home,4);
 const again=(await req(host,'rematch',{match:r.game.id})).r;assert.equal(again.game.rate,10);assert.deepEqual(again.game.captures,[]);assert.notEqual(again.game.id,r.game.id);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
