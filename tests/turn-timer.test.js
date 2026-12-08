import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from '../supabase/functions/_shared/rooms.js';

function storeFixture(){
 let row;
 return {
  get row(){return row;},
  store:{
   async insert(r){row=structuredClone(r);return true;},
   async read(){return structuredClone(row);},
   async write(r,v){if(row.version!==v)return false;row=structuredClone(r);return true;}
  }
 };
}

test('server auto-plays an entire timed-out turn and advances the 30-second deadline',async()=>{
 const fixture=storeFixture();let now=100000;
 const cmd=(uid,op,extra={})=>request(fixture.store,uid,{op,code:fixture.row?.code,id:crypto.randomUUID(),...extra},now);
 await cmd('host','create',{name:'Host',rate:10});await cmd('guest','join',{name:'Guest'});
 const original=Math.random;
 try{
  Math.random=()=>0;await cmd('host','start');
  assert.equal(fixture.row.game.player,0);
  assert.equal(fixture.row.game.turnDeadline,130000);
  now=130000;Math.random=()=>0.999;
  const snapshot=await cmd('guest','sync');
  assert.equal(snapshot.game.seq,2);
  assert.equal(snapshot.game.pieces[0][0],0);
  assert.equal(snapshot.game.player,0); // rolling six grants the same player another turn
  assert.equal(snapshot.game.turnDeadline,160000);
  assert.equal(snapshot.recent.length,2);
  assert(snapshot.recent.every(a=>a.auto===true));
  assert.equal(snapshot.game.last.auto,true);
 }finally{Math.random=original;}
});

test('late manual command is replaced by server auto-play, and manual roll keeps the same deadline until turn resolution',async()=>{
 const fixture=storeFixture();let now=200000;
 const cmd=(uid,op,extra={})=>request(fixture.store,uid,{op,code:fixture.row?.code,id:crypto.randomUUID(),...extra},now);
 await cmd('host','create',{name:'Host',rate:10});await cmd('guest','join',{name:'Guest'});
 const original=Math.random;
 try{
  Math.random=()=>0;await cmd('host','start');
  const startDeadline=fixture.row.game.turnDeadline;
  Math.random=()=>0.999;
  const rolled=await cmd('host','roll',{match:fixture.row.game.id,seq:fixture.row.game.seq});
  assert.equal(rolled.game.die,6);assert.equal(rolled.game.turnDeadline,startDeadline);
  now+=1000;
  const moved=await cmd('host','move',{match:fixture.row.game.id,seq:fixture.row.game.seq,pawn:0});
  assert.equal(moved.game.pieces[0][0],0);
  assert.equal(moved.game.turnDeadline,now+30000);
  now=moved.game.turnDeadline;
  const late=await cmd('host','roll',{match:moved.game.id,seq:moved.game.seq});
  assert.equal(late.game.last.auto,true);
  assert.equal(late.game.seq,moved.game.seq+2);
 }finally{Math.random=original;}
});
