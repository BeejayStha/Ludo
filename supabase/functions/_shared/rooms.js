import {voiceCommand} from './voice-state.js';
import {choosePawn} from './bots.js';
import {DEFAULT_RULES,matchSettings,newMatch,nextState,legal} from './game.js';
import {reactionOk} from './reactions.js';
export class RoomError extends Error{
 constructor(status,message){super(message);this.status=status;}
}
function check(ok,status,text){if(!ok)throw new RoomError(status,text);}
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%32]).join('');
function displayName(v){check(typeof v==='string'&&v.trim().length>0&&v.trim().length<=24,400,'Enter a name (1–24 characters).');return v.trim();}
function rate(v){check(Number.isInteger(v)&&v>=0&&v<=1000000,400,'Invalid coin amount.');return v;}
const publicPlayers=r=>r.seats.map(s=>s?{name:s.name,bot:s.bot||null}:null);
function snapshot(r,uid,now=Date.now()){
 return {serverTime:now,recent:r.recent||[],code:r.code,version:r.version,me:r.seats.findIndex(s=>s?.uid===uid),host:r.host===uid,players:publicPlayers(r),presence:r.seats.map(s=>s?.seen||0),rate:r.rate,settings:matchSettings(r.settings),game:r.game,reactions:r.reactions};
}
// Store contract: insert is unique, write is a single version-checked row update.
export async function request(store,uid,b,now=Date.now()){
 check(uid,401,'Sign in again to reconnect.');
 if(b.op==='create'){
  const name=displayName(b.name),coins=rate(b.rate);
  for(let i=0;i<8;i++){
   const r={code:code(),version:0,host:uid,rate:coins,settings:{...DEFAULT_RULES},seats:[{uid,name,seen:now},null,null,null],game:null,reactions:[],seenIds:[]};
   if(await store.insert(r))return snapshot(r,uid,now);
  }
  throw new RoomError(503,'Please try creating the room again.');
 }
 check(typeof b.code==='string'&&/^[A-Z2-9]{6}$/.test(b.code),400,'Enter the six-character room code.');
 for(let attempt=0;attempt<12;attempt++){
  const row=await store.read(b.code);check(row,404,'Room not found.');
  const r=structuredClone(row);let p=r.seats.findIndex(s=>s?.uid===uid);
  if(p<0&&b.op==='join'){
   check(!r.game,409,'This match already started.');p=[0,2,1,3].find(i=>!r.seats[i]);
   check(p!==undefined,409,'Room is full.');r.seats[p]={uid,name:displayName(b.name),seen:now};
  }
  check(p>=0,403,'Join this room first.');
  if(!r.settings){r.settings={...DEFAULT_RULES};}
  if(r.game){
   r.game.settings=matchSettings(r.game.settings||r.settings);
   if(!Number.isInteger(r.game.sixStreak))r.game.sixStreak=0;
   if(r.game.turnDeadline===undefined)r.game.turnDeadline=r.game.settings.turnTimer?now+r.game.settings.turnDurationSeconds*1000:null;
  }
  if(['voiceJoin','voiceSync','voiceLeave'].includes(b.op)){
   const {changed,result}=voiceCommand(r,uid,b,now,check);
   if(!changed)return result;
   r.version=row.version+1;if(await store.write(r,row.version))return result;continue;
  }
  const actor=r.seats[p];const duplicate=b.id&&r.seenIds.includes(uid+'/'+b.id);
  if(duplicate)return snapshot(r,uid,now);
  const bot=r.game&&r.game.winner===null?r.seats[r.game.player]?.bot:null;
  const botDue=b.op==='sync'&&bot&&now>=(r.botAfter||0);
  const rules=r.game?matchSettings(r.game.settings):matchSettings(r.settings);
  const timeoutDue=b.op==='sync'&&r.game&&r.game.winner===null&&!bot&&rules.turnTimer&&rules.autoPlayOnTimeout&&Number.isFinite(r.game.turnDeadline)&&now>=r.game.turnDeadline;
  const migrated=Boolean(r.game&&(!row.game?.settings||row.game?.sixStreak===undefined||row.game?.turnDeadline===undefined)||!row.settings);
  if(b.op==='sync'&&!botDue&&!timeoutDue&&!migrated&&now-actor.seen<7000)return snapshot(r,uid,now);
  if(!['join','sync'].includes(b.op))check(typeof b.id==='string'&&/^[\w-]{1,80}$/.test(b.id),400,'Missing action ID.');
  switch(b.op){
   case 'join':break;
   case 'sync':{
    if(botDue){
     const g=r.game;
     const action={type:g.die?'move':'roll',pawn:g.die?choosePawn(g,bot):undefined,seq:g.seq,match:g.id,value:1+Math.floor(Math.random()*6)};
     commitAction(r,action,now);
    }else if(timeoutDue){
     autoPlayTurn(r,now);
    }
    break;
   }
   case 'addBot':case 'removeBot':{
    check(r.host===uid&&!r.game,403,'Only the host can change bot seats in the lobby.');
    if(b.op==='removeBot'){
     const index=r.seats.findLastIndex(s=>s?.bot);check(index>=0,400,'No bot to remove.');r.seats[index]=null;
     if(r.seats.filter(Boolean).length===2&&!r.seats[2]){
      const guest=r.seats.findIndex((seat,i)=>i!==0&&seat);
      r.seats[2]=r.seats[guest];r.seats[guest]=null;
     }
    }else{
     check(['easy','smart'].includes(b.level),400,'Choose a bot level.');
     const index=[0,2,1,3].find(i=>!r.seats[i]);check(index!==undefined,409,'Room is full.');
     r.seats[index]={name:['Blue','Yellow','Green','Red'][index]+' Bot',bot:b.level,seen:now};
    }
    break;
   }
   case 'rate':check(r.host===uid&&!r.game,403,'Only the host can edit lobby settings.');r.rate=rate(b.rate);break;
   case 'start':case 'rematch':{
    check(r.host===uid,403,'Host only.');
    check(b.op==='start'?!r.game:r.game&&r.game.id===b.match&&r.game.winner!==null,409,'Match already changed.');
    check(r.seats.filter(Boolean).length>=2,400,'Invite a second player.');
    r.game=newMatch(publicPlayers(r),r.rate,crypto.randomUUID(),r.settings,now);r.reactions=[];r.recent=[];break;
   }
   case 'react':{
    check(r.game&&b.match===r.game.id,409,'Match changed.');
    check(reactionOk(b.emoji,now,actor.reacted),429,'Wait a moment before reacting again.');
    actor.reacted=now;r.reactions=r.reactions.filter(x=>now-x.time<5000).slice(-15);
    r.reactions.push({id:b.id,p,emoji:b.emoji,time:now});break;
   }
   case 'roll':case 'move':{
    check(r.game&&r.game.id===b.match&&r.game.seq===b.seq,409,'Match already changed.');
    check(r.game.player===p,403,'Wait for your turn.');
    check(r.game.winner===null,409,'Match finished.');
    if(rules.turnTimer&&rules.autoPlayOnTimeout&&Number.isFinite(r.game.turnDeadline)&&now>=r.game.turnDeadline){
     autoPlayTurn(r,now);
     break;
    }
    try{
     const action={type:b.op,pawn:b.pawn,match:b.match,seq:b.seq,value:1+Math.floor(Math.random()*6)};
     commitAction(r,action,now);
    }
    catch(e){throw new RoomError(409,e.message);}
    break;
   }
   default:throw new RoomError(400,'Unknown room action.');
  }
  actor.seen=now;
  if(b.id){r.seenIds.push(uid+'/'+b.id);r.seenIds=r.seenIds.slice(-80);}
  r.version=row.version+1;
  if(await store.write(r,row.version))return snapshot(r,uid,now);
 }
 throw new RoomError(409,'Room changed. Try again.');
}

function commitAction(r,action,now){
 const before=r.game;
 r.game=nextState(before,action);
 if(r.game.turn!==before.turn){
  const rules=matchSettings(r.game.settings);
  r.game.turnDeadline=rules.turnTimer?now+rules.turnDurationSeconds*1000:null;
 }else if(!Number.isFinite(r.game.turnDeadline)){
  const rules=matchSettings(r.game.settings);
  r.game.turnDeadline=rules.turnTimer?now+rules.turnDurationSeconds*1000:null;
 }
 r.recent=[...(r.recent||[]),action].slice(-16);
 r.botAfter=now+(action.type==='roll'?1500:1900);
}

function autoPlayTurn(r,now){
 let g=r.game;
 if(!g||g.winner!==null)return;
 if(g.die){
  const options=legal(g);
  if(options.length)commitAction(r,{type:'move',pawn:choosePawn(g,'smart'),seq:g.seq,match:g.id,auto:true},now);
  return;
 }
 commitAction(r,{type:'roll',seq:g.seq,match:g.id,value:1+Math.floor(Math.random()*6),auto:true},now);
 g=r.game;
 if(g.die&&legal(g).length){
  commitAction(r,{type:'move',pawn:choosePawn(g,'smart'),seq:g.seq,match:g.id,auto:true},now);
 }
}
