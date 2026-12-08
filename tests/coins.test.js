import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,nextState,score} from '../supabase/functions/_shared/game.js';
import {request} from '../supabase/functions/_shared/rooms.js';
const players=['Blue','Yellow','Green','Red'].map(name=>({name}));
const balances=g=>score(g).rows.map(r=>r.coins);
function move(g,p,from,targets){
 g.player=p;g.die=1;g.pieces=players.map(()=>[-1,-1,-1,-1]);g.pieces[p][0]=from;
 for(const [other,step,count=1] of targets)g.pieces[other].fill(step,0,count);
 return nextState(g,{type:'move',pawn:0,seq:g.seq,match:g.id});
}
test('capture transfers coins, negative balances recover, multiple victims, protected stacks, zero rate and reset',()=>{
 let g=newMatch(players,10);
 assert.deepEqual(balances(g),[0,0,0,0]);
 // Blue lands on square 15, Yellow step 2.
 g=move(g,0,14,[[1,2]]);assert.deepEqual(balances(g),[10,-10,0,0]);
 // Yellow retaliates against Blue on the same ordinary square.
 g=move(g,1,1,[[0,15]]);assert.deepEqual(balances(g),[0,0,0,0]);
 g=move(g,0,27,[[1,15],[2,2]]);assert.deepEqual(balances(g),[20,-10,-10,0]);
 g=move(g,0,27,[[1,15,2],[2,2]]);assert.deepEqual(balances(g),[30,-10,-20,0]);
 g=move(g,0,12,[[1,0]]);assert.deepEqual(balances(g),[30,-10,-20,0]);
 g=move(g,0,14,[]);assert.deepEqual(balances(g),[30,-10,-20,0]);
 assert.equal(balances(g).reduce((a,b)=>a+b),0);
 assert.deepEqual(balances(move(newMatch(players,0),0,14,[[1,2]])),[0,0,0,0]);
 assert.deepEqual(balances(newMatch(players,10)),[0,0,0,0]);
});
test('online clients see identical negative balances, concurrent replay transfers exactly once',async()=>{
 let row;
 const store={async insert(r){row=r;return true;},async read(){return row;},async write(r,v){if(row.version!==v)return false;row=r;return true;}};
 const cmd=(uid,op,extra={})=>request(store,uid,{code:row?.code,id:crypto.randomUUID(),op,...extra});
 await cmd('host','create',{name:'Host',rate:25});await cmd('guest','join',{name:'Guest'});await cmd('host','start');
 // Deterministic legal capture fixture; two seats are Blue and Green.
 row.game.player=0;row.game.die=1;row.game.pieces[0][0]=27;row.game.pieces[2][0]=2;
 const action={match:row.game.id,seq:row.game.seq,pawn:0,id:crypto.randomUUID()};
 const [a,b]=await Promise.all([cmd('host','move',action),cmd('host','move',action)]);
 assert.deepEqual(balances(a.game),[25,0,-25,0]);assert.deepEqual(balances(b.game),balances(a.game));
 assert.equal(row.game.captures.length,1);
 const guest=await cmd('guest','sync');assert.deepEqual(balances(guest.game),balances(a.game));
 await assert.rejects(cmd('host','move',{...action,id:crypto.randomUUID()}));
 assert.equal(row.game.captures.length,1);
});
