import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from '../supabase/functions/_shared/rooms.js';
test('host bot seats, opponent seating, and a server-owned bot turn',async()=>{
 let row;
 const store={async insert(r){row=r;return true;},async read(){return row;},async write(r,v){
  if(row.version!==v)return false;row=r;return true;
 }};
 let time=100000;
 const command=(uid,op,extra={})=>request(store,uid,{code:row?.code,id:crypto.randomUUID(),op,...extra},time);
 await command('host','create',{name:'Rob',rate:0});
 await command('host','addBot',{level:'smart'});
 await command('guest','join',{name:'Bob'});
 await assert.rejects(command('guest','addBot',{level:'easy'}));
 await command('host','removeBot');assert.equal((await command('guest','sync')).me,2);
 await command('host','addBot',{level:'easy'});const originalRandom=Math.random;Math.random=()=>0;try{await command('host','start');}finally{Math.random=originalRandom;}
 await assert.rejects(command('host','removeBot'));
 // Bot is Yellow. Roll and, if necessary, move for Blue until it passes.
 for(let i=0;row.game.player===0&&i<100;i++){
  const g=row.game;
  await command('host',g.die?'move':'roll',{match:g.id,seq:g.seq,pawn:0});
 }
 assert.equal(row.game.player,1);
 const seq=row.game.seq;
 await assert.rejects(command('guest','roll',{match:row.game.id,seq}));
 time+=3000;
 await Promise.all([command('host','sync'),command('guest','sync')]);
 assert.equal(row.game.seq,seq+1);assert.equal(row.game.last.actor,1);
});
