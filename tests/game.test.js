import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,nextState,score} from '../supabase/functions/_shared/game.js';
const players=['Rob','Bob','Min','Red'].map(name=>({name}));
test('Red captures Yellow twice, Green once; protected stack and stars are shared',()=>{
 let g=newMatch(players,10);
 const place=(color,count,step=14)=>{
   g.player=3;g.die=1;g.pieces[3][0]=step-1;
   g.pieces[color]=[-1,-1,-1,-1];
   const target=(39+step+52-13*color)%52;
   g.pieces[color].fill(target,0,count);
   const action={match:g.id,seq:g.seq,type:'move',pawn:0};
   g=nextState(g,action);
   assert.throws(()=>nextState(g,action));
 };
 place(1,1);place(1,1);place(2,1);place(1,2);place(1,1,13);
 g=JSON.parse(JSON.stringify(g));
 assert.deepEqual(score(g).rows[3],{home:0,made:3,lost:0,coins:30});
 assert.equal(score(g).rows[1].lost,2);assert.equal(score(g).rows[2].lost,1);
 assert.deepEqual(score(g).rows.map(r=>r.coins),[0,-20,-10,30]);
 assert.equal(new Set(g.captures.map(c=>c.id)).size,3);
 assert.deepEqual(score(newMatch(players,0)).rows[3],{home:0,made:0,lost:0,coins:0});
});
test('full four-player acceptance match from the first roll through victory',()=>{
 let g=newMatch(players,10,undefined,{randomStartingPlayer:false,threeSixesPenalty:false,extraRollAfterCapture:false,extraRollAfterHome:false}); const perform=(p,d,i)=>{
  assert.equal(g.player,p);const action=(type,params)=>{g=nextState(g,{type,match:g.id,seq:g.seq,...params});};
  action('roll',{value:d});if(g.die)action('move',{pawn:i});
 };
 const bluePass=()=>perform(0,1);
 bluePass();perform(1,6,0);perform(1,1,0);perform(2,6,0);perform(2,1,0);
 perform(3,6,0);for(let i=0;i<4;i++)perform(3,6,0);perform(3,3,0);
 bluePass();perform(1,6,0);perform(1,2,0);perform(2,1,0);perform(3,1,0);
 bluePass();
 perform(1,6,0);perform(1,6,1);perform(1,6,0);perform(1,6,1);perform(1,6,2);perform(1,1,2);
 perform(2,1,0);perform(3,4,0);
 assert.equal(g.last.captures.length,0);assert.equal(g.pieces[1][0],g.pieces[1][1]);
 bluePass();perform(1,1,2);perform(2,1,0);perform(3,6,0);perform(3,5,0);
 for(let pawn=0;pawn<4;pawn++){
  bluePass();perform(1,1,pawn===3?1:0);perform(2,1);
  if(pawn>0)perform(3,6,pawn);
  while(g.pieces[3][pawn]+6<=56)perform(3,6,pawn);
  perform(3,56-g.pieces[3][pawn],pawn);
 }
 assert.equal(g.winner,3);assert.deepEqual(score(g).rows.map(r=>r.lost),[0,2,1,0]);
 assert.deepEqual(score(g).rows[3],{home:4,made:3,lost:0,coins:30});
 assert.deepEqual(score(g).rows.map(r=>r.coins),[0,-20,-10,30]);
 assert.deepEqual(score(JSON.parse(JSON.stringify(g))),score(g));
});
