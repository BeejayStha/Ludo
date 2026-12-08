import test from 'node:test';import assert from 'node:assert/strict';
import {newMatch,nextState,legal,score} from '../supabase/functions/_shared/game.js';
import {choosePawn} from '../supabase/functions/_shared/bots.js';
test('full offline Easy vs Smart match from four pieces in base to a winner',()=>{
 let g=newMatch([{name:'Easy',bot:'easy'},null,{name:'Smart',bot:'smart'},null],10);
 let seed=97;const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32);
 for(let i=0;g.winner===null&&i<10000;i++){
  const pawn=g.die?choosePawn(g,g.players[g.player].bot,random):null;
  if(g.die)assert(legal(g).includes(pawn));
  g=nextState(g,{type:g.die?'move':'roll',seq:g.seq,match:g.id,value:Math.floor(random()*6)+1,pawn});
 }
 assert.notEqual(g.winner,null);assert.equal(score(g).rows[g.winner].home,4);
});
test('Smart prefers finishing, then capturing, then safety',()=>{
 const g=newMatch(['B','Y','G','R'].map(name=>({name})),0,undefined,{randomStartingPlayer:false});g.player=0;g.die=1;
 g.pieces[0]=[55,13,7,1];g.pieces[1][0]=1;
 assert.equal(choosePawn(g,'smart'),0);
 g.pieces[0][0]=56;assert.equal(choosePawn(g,'smart'),1);
 g.pieces[1][0]=-1;assert.equal(choosePawn(g,'smart'),2);
});
