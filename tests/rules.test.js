import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_RULES,newMatch,nextState,legal,score} from '../supabase/functions/_shared/game.js';

const players=['Blue','Yellow','Green','Red'].map(name=>({name}));
const action=(g,type,extra={})=>nextState(g,{type,match:g.id,seq:g.seq,...extra});

test('requested rule configuration is the default and the starting seat is randomized among occupied seats',()=>{
 const two=[players[0],null,players[2],null];
 const g=newMatch(two,10,undefined,{},1000,()=>0.99);
 assert.equal(g.player,2);
 assert.deepEqual(g.settings,DEFAULT_RULES);
 assert.equal(g.turnDeadline,31000);
 assert.equal(g.settings.turnDurationSeconds,30);
});

test('third consecutive six forfeits the third roll and passes the turn',()=>{
 let g=newMatch(players,10,undefined,{randomStartingPlayer:false},1000,()=>0);
 g=action(g,'roll',{value:6});g=action(g,'move',{pawn:0});
 assert.equal(g.player,0);assert.equal(g.sixStreak,1);
 g=action(g,'roll',{value:6});g=action(g,'move',{pawn:1});
 assert.equal(g.player,0);assert.equal(g.sixStreak,2);
 g=action(g,'roll',{value:6});
 assert.equal(g.player,1);assert.equal(g.die,0);assert.equal(g.sixStreak,0);
 assert.equal(g.last.penalty,'three-sixes');
 assert.equal(g.pieces[0][0],0);assert.equal(g.pieces[0][1],0);
});

test('capture and reaching home each grant a bonus roll even without rolling six',()=>{
 let g=newMatch(players,10,undefined,{randomStartingPlayer:false},1000,()=>0);
 g.player=0;g.die=1;g.pieces[0][0]=14;g.pieces[1][0]=2;
 g=action(g,'move',{pawn:0});
 assert.equal(g.last.captures.length,1);assert.equal(g.player,0);
 assert.deepEqual(score(g).rows.slice(0,2).map(r=>r.coins),[10,-10]);

 g=newMatch(players,10,undefined,{randomStartingPlayer:false},1000,()=>0);
 g.player=0;g.die=1;g.pieces[0][0]=55;
 g=action(g,'move',{pawn:0});
 assert.equal(g.pieces[0][0],56);assert.equal(g.player,0);
});

test('safe stars protect pawns; same-color pairs are protected and opponents may share them',()=>{
 let g=newMatch(players,10,undefined,{randomStartingPlayer:false},1000,()=>0);
 g.player=0;g.die=1;g.pieces[0][0]=7;g.pieces[1][0]=47;
 g=action(g,'move',{pawn:0});
 assert.equal(g.last.captures.length,0);assert.equal(g.pieces[1][0],47);

 g=newMatch(players,10,undefined,{randomStartingPlayer:false},1000,()=>0);
 g.player=0;g.die=1;g.pieces[0][0]=14;g.pieces[1][0]=2;g.pieces[1][1]=2;
 assert(legal(g).includes(0));
 g=action(g,'move',{pawn:0});
 assert.equal(g.pieces[0][0],15);assert.equal(g.pieces[1][0],2);assert.equal(g.pieces[1][1],2);
 assert.equal(g.last.captures.length,0);
});

test('six-to-enter, exact home, no home-lane capture prerequisite, and passing stacks is allowed',()=>{
 let g=newMatch(players,10,undefined,{randomStartingPlayer:false},1000,()=>0);
 g.player=0;g.die=5;assert.deepEqual(legal(g),[]);
 g.die=2;g.pieces[0][0]=55;assert(!legal(g).includes(0));
 g.die=1;g.pieces[0][0]=50;assert(legal(g).includes(0));
 g.die=3;g.pieces[0][0]=13;g.pieces[1][0]=1;g.pieces[1][1]=1;
 assert(legal(g).includes(0));
});
