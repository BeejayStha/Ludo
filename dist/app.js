import {createVoice} from './voice.js';
import {rpc} from './online.js';
import {choosePawn} from './supabase/functions/_shared/bots.js';
import {sound,initFeedback,showReaction,stopAudio} from './feedback.js';
import {newMatch,nextState,score,seatsFor,names,legal,DEFAULT_RULES,matchSettings} from './supabase/functions/_shared/game.js';
import {$,el,draw,description,playback,signedCoins} from './view.js';
const voice=createVoice();
const defaults=['Rob','Bob','Min','Xasxa'];
const localKey='ludo.match.v1';
let game=null,busy=false,mode='pass',generation=0,localTimeout=null,serverOffset=0,menuPausedAt=0;
const gamePanel=document.querySelector('.game');
function screen(id){
 for(const key of ['home','setup','online'])if($(key))$(key).hidden=key!==id;
 gamePanel.hidden=id!=='game';$('gameNav').hidden=id!=='game';$('notice').textContent='';
}
function fields(){
 const list=$('fields');list.replaceChildren();
 for(const p of seatsFor(Number($('count').value))){
  const label=el('label','',names[p]);const input=el('input');input.id='name'+p;input.value=mode==='bot'&&p!==0?names[p]+' Bot':defaults[p];input.maxLength=24;label.append(input);list.append(label);
 }
}
$('count').onchange=fields;
function setup(kind){mode=kind;screen('setup');$('count').value=kind==='bot'?'2':'4';$('setupTitle').textContent=kind==='bot'?'Play vs Bot':'Pass & Play';$('difficulty').hidden=kind!=='bot';if($('setupRules'))$('setupRules').textContent='Rules: roll 6 to enter · bonus rolls on 6, capture and home · third consecutive 6 forfeits the turn · exact home · safe stars and protected stacks · 30-second auto-play timer.';fields();}
$('bots').onclick=()=>setup('bot');
$('pass').onclick=()=>setup('pass');
for(const b of document.querySelectorAll('.backHome'))b.onclick=()=>screen('home');
function localGame(){
 const players=[null,null,null,null];for(const p of seatsFor(Number($('count').value)))players[p]={name:$('name'+p).value.trim()||defaults[p],bot:mode==='bot'&&p!==0?$('level').value:null};
 begin(newMatch(players,Number($('rate').value)));
}
$('play').onclick=()=>{try{localGame();}catch(e){notice(e);}};
function notice(e){$('notice').textContent=e.message||String(e);}
function save(){if(mode==='online')return;localStorage.setItem(localKey,JSON.stringify({mode,game}));}
function begin(g){clearTimeout(localTimeout);stopAudio();$('roomInfo').textContent='';game=g;game.settings=matchSettings(game.settings);if(!Number.isFinite(game.sixStreak))game.sixStreak=0;if(game.turnDeadline===undefined)game.turnDeadline=game.settings.turnTimer?Date.now()+game.settings.turnDurationSeconds*1000:null;busy=false;serverOffset=0;generation++;save();screen('game');render();}
function humanTurn(){return !game.players[game.player].bot&&(mode!=='online'||room?.me===game.player);}
function render(){
 if(!game)return; const allow=!busy&&humanTurn()&&game.winner===null;
 $('pause').textContent=mode==='online'?'Menu':'Pause';
 $('pause').setAttribute('aria-label',mode==='online'?'Match menu':'Pause game');
 draw(game,allow,i=>act('move',i));
 $('roll').disabled=!allow||!!game.die;$('roller').textContent=game.players[game.player].name;
 $('turn').textContent=game.winner!==null?names[game.winner]+' wins!':names[game.player]+'’s turn';
 $('result').textContent=game.lastRoll?names[game.lastRoll.player]+' rolled '+game.lastRoll.value:'';
 $('status').textContent=description(game);
 if(mode==='online'&&game.winner===null&&game.die&&!humanTurn())$('status').textContent='Waiting for '+game.players[game.player].name+' to move.';$('action').textContent=game.die?'Choose pawn':'Roll die';
 if(game.players[game.player].bot&&game.winner===null)$('turn').textContent='Thinking…';
 if($('scoreSheet').open)fillScore();
 updateTurnClock();scheduleLocalTimeout();planBot();
}
async function apply(previous,updated,live){
 const token=generation;game=updated;save();
 if(live&&previous&&previous.id===updated.id&&updated.seq===previous.seq+1){
  busy=true;draw(previous,false,()=>{});$('roll').disabled=true;
  try{await playback(previous,updated,{sound:type=>{if(token===generation)sound(type);}});}finally{if(token===generation){busy=false;render();}}
 }else{busy=false;render();}
 if(token===generation&&game.winner!==null)openScore();
}
let botTimer;
function planBot(){
 clearTimeout(botTimer);
 if(mode==='online'||busy||!game||game.winner!==null||!game.players[game.player].bot)return;
 botTimer=setTimeout(()=>{
  if(document.hidden||document.querySelector('dialog[open]')){planBot();return;}
  const bot=game.players[game.player].bot;
  act(game.die?'move':'roll',game.die?choosePawn(game,bot):undefined,true);
 },650);
}
async function act(type,pawn,botAction=false,timeoutAuto=false){
 if(busy||(!botAction&&!humanTurn())||game.winner!==null)return;
 if(mode==='online')return issue(type,{pawn,match:game.id,seq:game.seq});
 const rules=matchSettings(game.settings);
 if(!botAction&&rules.turnTimer&&rules.autoPlayOnTimeout&&Number.isFinite(game.turnDeadline)&&Date.now()>=game.turnDeadline)return autoLocalTurn();
 const previous=game;
 try{const next=nextState(game,{type,pawn,value:1+Math.floor(Math.random()*6),seq:game.seq,match:game.id,auto:timeoutAuto});if(next.turn!==previous.turn)next.turnDeadline=next.settings.turnTimer?Date.now()+next.settings.turnDurationSeconds*1000:null;await apply(previous,next,true);}catch(e){notice(e);}
}
function updateTurnClock(){
 const clock=$('turnClock');if(!clock)return;
 const rules=game?matchSettings(game.settings):DEFAULT_RULES;
 const active=Boolean(game&&game.winner===null&&rules.turnTimer);
 clock.hidden=!active;
 if(!active)return;
 const duration=Math.max(1,rules.turnDurationSeconds||30);
 const deadline=Number.isFinite(game.turnDeadline)?game.turnDeadline:Date.now()+duration*1000;
 const now=Date.now()+(mode==='online'?serverOffset:0);
 const remainingMs=Math.max(0,deadline-now),seconds=Math.ceil(remainingMs/1000);
 $('turnTime').textContent=seconds+'s';
 clock.classList.toggle('urgent',seconds<=5);
 $('turnProgress').style.width=Math.max(0,Math.min(100,remainingMs/(duration*1000)*100))+'%';
}
function scheduleLocalTimeout(){
 clearTimeout(localTimeout);
 if(mode==='online'||!game||game.winner!==null)return;
 const rules=matchSettings(game.settings);
 if(!rules.turnTimer||!rules.autoPlayOnTimeout||game.players[game.player]?.bot)return;
 if(!Number.isFinite(game.turnDeadline))game.turnDeadline=Date.now()+rules.turnDurationSeconds*1000;
 const token=generation;
 localTimeout=setTimeout(()=>{if(token===generation)autoLocalTurn();},Math.max(0,game.turnDeadline-Date.now()));
}
async function autoLocalTurn(){
 if(!game||mode==='online'||game.winner!==null||game.players[game.player]?.bot||busy)return;
 const token=generation;
 try{
  if(game.die){
   const options=legal(game);if(options.length)await act('move',choosePawn(game,'smart'),true,true);
   return;
  }
  await act('roll',undefined,true,true);
  if(token!==generation||!game||game.winner!==null)return;
  if(game.die&&legal(game).length)await act('move',choosePawn(game,'smart'),true,true);
 }catch(e){notice(e);}
}
setInterval(updateTurnClock,250);

function table(head,rows){
 const t=el('table'),tr=el('tr');head.forEach(x=>tr.append(el('th','',x)));const h=el('thead');h.append(tr);t.append(h);
 const body=el('tbody');for(const cells of rows){const r=el('tr');cells.forEach(x=>r.append(el('td','',x)));body.append(r);}t.append(body);return t;
}
function fillScore(){
 const stats=$('stats'),{rows,matrix}=score(game),seats=game.players.map((x,i)=>x?i:-1).filter(i=>i>=0);
 $('scoreTitle').textContent=game.winner===null?'Match score':game.players[game.winner].name+' wins!';
 stats.replaceChildren(el('p','',game.rate+' coins transferred per capture · balances may go below zero'),table(['Player','Home','Took','Lost','Net coins'],seats.map(p=>[game.players[p].name,rows[p].home+'/4',rows[p].made,rows[p].lost,signedCoins(rows[p].coins)])),el('h3','','Who captured whom?'),table(['Taker ↓ / Lost →',...seats.map(p=>game.players[p].name)],seats.map(p=>[game.players[p].name,...seats.map(q=>p===q?'—':matrix[p][q])])));
 const scoreTable=stats.querySelector('table');
 [...scoreTable.tBodies[0].rows].forEach((row,i)=>{const n=rows[seats[i]].coins;row.cells[4].classList.add(n<0?'coin-negative':n>0?'coin-positive':'coin-zero');});
 const history=el('details'),summary=el('summary','','Capture history ('+game.captures.length+')');history.append(summary);
 for(const c of game.captures.slice().reverse())history.append(el('p','','Turn '+c.turn+' · '+names[c.attacker]+' '+(c.pawn+1)+' captured '+names[c.victim]+' '+(c.pawnLost+1)+' · '+names[c.attacker]+' '+signedCoins(game.rate)+', '+names[c.victim]+' '+signedCoins(-game.rate)+' coins'));
 stats.append(history);$('rematch').hidden=game.winner===null||(mode==='online'&&!room.host);
}
function openScore(){fillScore();if(!$('scoreSheet').open)$('scoreSheet').showModal();}
$('scoreButton').onclick=openScore;$('closeScore').onclick=()=>$('scoreSheet').close();
$('rematch').onclick=()=>{$('scoreSheet').close();if(mode==='online')return issue('rematch',{match:game.id});begin(newMatch(game.players,game.rate,undefined,game.settings));};
$('roll').onclick=()=>act('roll');
let pausedAnimations=[];
$('pause').onclick=()=>{
 $('menuTitle').textContent=mode==='online'?'Match menu':'Game paused';
 if(mode!=='online'){menuPausedAt=Date.now();clearTimeout(localTimeout);}
 if(mode!=='online'){
  pausedAnimations=(document.getAnimations?.()||[]).filter(a=>a.playState==='running');
  pausedAnimations.forEach(a=>a.pause());
 }
 $('menu').showModal();
};
$('menu').addEventListener('close',()=>{pausedAnimations.forEach(a=>{if(a.playState==='paused')a.play();});pausedAnimations=[];if(mode!=='online'&&menuPausedAt&&game?.turnDeadline){game.turnDeadline+=Date.now()-menuPausedAt;menuPausedAt=0;save();render();}});
$('resume').onclick=()=>$('menu').close();
$('reset').onclick=()=>$('confirmLeave').showModal();
$('stayBtn').onclick=()=>$('confirmLeave').close();
$('leaveBtn').onclick=()=>{$('confirmLeave').close();$('menu').close();leave();};
function boot(){try{const saved=JSON.parse(localStorage.getItem(localKey));if(saved?.game){mode=saved.mode;begin(saved.game);if(game.winner!==null)openScore();return;}}catch{}screen('home');}
let silentSync=false,waiting=false,room=null,flight=false,timer,onlineGeneration=0,seen=new Set(),lastSync=0,onlineCode='';
const roomKey='ludo.room.v1';
function leave(){
 clearTimeout(localTimeout);voice.update(null);stopAudio();serverOffset=0;menuPausedAt=0;
 const cleanURL=new URL(location.href);cleanURL.searchParams.delete('room');history.replaceState(null,'',cleanURL);
 onlineGeneration++;generation++;clearTimeout(timer);clearTimeout(botTimer);room=null;game=null;busy=false;flight=false;
 if(mode==='online')localStorage.removeItem(roomKey);else localStorage.removeItem(localKey);
 onlineCode='';mode='pass';screen('home');
}
function enter(code=''){
 mode='online';onlineGeneration++;$('inviteFallback').hidden=true;screen('online');$('door').hidden=false;$('lobby').hidden=true;
 $('code').value=code;$('nickname').value=localStorage.getItem('ludo.name')||'Player';
}
$('friends').onclick=()=>enter();$('leaveRoom').onclick=leave;
function lobbyView(){
 screen('online');$('door').hidden=true;$('lobby').hidden=false;$('roomCode').textContent=room.code;
 const list=$('roster');list.replaceChildren();
 room.players.forEach((s,p)=>list.append(el('li','',names[p]+' · '+(s?s.name+' · '+(s.bot?'Bot':room.serverTime-room.presence[p]<22000?'Connected':'Away'):'Open seat'))));
 if(document.activeElement!==$('roomRate'))$('roomRate').value=room.rate;
 $('botSeats').hidden=!room.host;$('addBot').disabled=room.players.every(Boolean);$('removeBot').disabled=!room.players.some(p=>p?.bot);
 $('roomRate').disabled=!room.host;$('startRoom').hidden=!room.host;$('startRoom').disabled=room.players.filter(Boolean).length<2;
 $('lobbyHint').textContent=room.host?'Share the code or invite link with a friend.':'Waiting for the host to start.';
 if($('roomRules'))$('roomRules').textContent='Rules: roll 6 to enter · bonus rolls on 6, capture and home · third consecutive 6 forfeits the turn · exact home · 30-second timer with automatic play · '+room.rate+' coins per capture.';
}
async function accept(r,live){
 const prior=game,first=!room,stale=Date.now()-lastSync>4500;
 lastSync=Date.now();serverOffset=(r.serverTime||Date.now())-Date.now();room=r;voice.update(r);onlineCode=r.code;localStorage.setItem(roomKey,r.code);
 $('roomInfo').textContent='Room '+r.code+' · You are '+names[r.me];
 const fresh=r.reactions.filter(x=>!seen.has(x.id));seen=new Set(r.reactions.map(x=>x.id));
 if(!first&&live&&!stale)for(const e of fresh){if(r.serverTime-e.time<2000)showReaction(e.p,e.emoji);}
 if(!r.game){lobbyView();return;}
 if(!prior||prior.id!==r.game.id||prior.seq!==r.game.seq){
  if($('scoreSheet').open&&prior?.id!==r.game.id)$('scoreSheet').close();
  screen('game');
  const catchUp=prior?.id===r.game.id&&live&&!first&&!stale;
  const missed=catchUp?(r.recent||[]).filter(a=>a.seq>=prior.seq):[];
  if(missed.length>1&&missed.length===r.game.seq-prior.seq){
   const epoch=generation;
   for(const action of missed){
    if(epoch!==generation)return;
    const previous=game;
    await apply(previous,nextState(previous,action),true);
   }
  }else await apply(prior,r.game,catchUp);
 }else{$('notice').textContent='';}
}
// Poll fast while waiting for another player's move; relax when it is my turn
// (my own actions come back immediately in the response).
function syncDelay(){
 const g=room?.game;
 if(g&&g.winner===null&&room.me!==g.player&&!g.players?.[g.player]?.bot)return 400;
 return g&&g.winner===null?900:1200;
}
function schedule(){
 clearTimeout(timer);if(mode==='online'&&onlineCode)timer=setTimeout(()=>issue('sync'),document.hidden?5000:syncDelay());
}
async function issue(op,fields={}){
 if(flight){
  if(op==='sync'||waiting)return false;
  const epoch=onlineGeneration;waiting=true;
  try{
   while(flight&&onlineGeneration===epoch)await new Promise(r=>setTimeout(r,25));
   if(epoch!==onlineGeneration)return false;
  }finally{waiting=false;}
 }
 flight=true;clearTimeout(timer);const token=onlineGeneration;
 try{
  const r=await rpc(op,{code:onlineCode,id:['sync','join','create'].includes(op)?undefined:crypto.randomUUID(),...fields});
  if(token===onlineGeneration){const live=!silentSync&&!document.hidden;silentSync=false;await accept(r,live);}
  return true;
 }catch(e){
  if(token===onlineGeneration){notice(e);silentSync=true;if(op==='sync'&&(e.status===403||e.status===404)){onlineCode='';voice.update(null);localStorage.removeItem(roomKey);}}
  return false;
 }finally{if(token===onlineGeneration){flight=false;schedule();}}
}
async function connect(op){
 const name=$('nickname').value.trim();if(!name){notice(Error('Enter your name.'));return;}
 localStorage.setItem('ludo.name',name);
 await issue(op,{name,rate:10,code:$('code').value.trim().toUpperCase()});
}
$('join').onclick=()=>connect('join');$('create').onclick=()=>connect('create');
$('roomRate').onchange=()=>issue('rate',{rate:Number($('roomRate').value)});
$('startRoom').onclick=()=>issue('start');
$('addBot').onclick=()=>issue('addBot',{level:$('roomLevel').value});
$('removeBot').onclick=()=>issue('removeBot');
$('invite').onclick=async()=>{
 const link=new URL(location.href);link.search='';link.searchParams.set('room',room.code);
 try{await navigator.clipboard.writeText(link.href);$('lobbyHint').textContent='Invite link copied.';}catch{const input=$('inviteFallback');input.hidden=false;input.value=link.href;input.select();}
};
initFeedback(()=>mode==='online'?room?.me:game?.player,(p,e)=>mode==='online'?issue('react',{match:game.id,emoji:e}):showReaction(p,e));
window.addEventListener('offline',()=>{if(mode==='online'){silentSync=true;notice(Error('Offline. Your seat is saved.'));}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='online')silentSync=true;});
const remembered=localStorage.getItem(roomKey),invited=new URL(location.href).searchParams.get('room');
if(invited&&invited!==remembered)enter(invited);
else if(remembered){enter(remembered);onlineCode=remembered;issue('sync');}
else boot();
// iPhone PWA shell: block pinch-zoom, auto-dismiss toasts, voice chat sheet.
{
 // Lock the app to the exact screen height and stop iOS from dragging or nudging the page.
 const root=document.documentElement,fit=()=>root.style.setProperty('--app-h',window.innerHeight+'px');
 fit();addEventListener('resize',fit);addEventListener('orientationchange',()=>setTimeout(fit,250));
 const scrollable=n=>{for(;n&&n!==document.body;n=n.parentElement){const o=getComputedStyle(n).overflowY;if((o==='auto'||o==='scroll')&&n.scrollHeight>n.clientHeight+1)return true;}return false;};
 document.addEventListener('touchmove',e=>{if(e.touches.length>1||!scrollable(e.target))e.preventDefault();},{passive:false});
 const reset=()=>{scrollTo(0,0);document.documentElement.scrollTop=0;document.body.scrollTop=0;};
 document.addEventListener('focusout',()=>setTimeout(reset,60));addEventListener('scroll',reset);
}
for(const t of ['gesturestart','gesturechange','gestureend'])document.addEventListener(t,e=>e.preventDefault());
{
 const n=$('notice');let t;
 new MutationObserver(()=>{clearTimeout(t);if(n.textContent)t=setTimeout(()=>{n.textContent='';},5000);}).observe(n,{childList:true,characterData:true,subtree:true});
 n.onclick=()=>{n.textContent='';};
}
{
 const panel=$('voicePanel'),toggle=$('voiceToggle'),unlock=$('voiceUnlock');
 const open=on=>{panel.classList.toggle('open',on);toggle.setAttribute('aria-expanded',String(on));};
 toggle.onclick=()=>open(!panel.classList.contains('open'));
 new MutationObserver(()=>{if(panel.hidden)open(false);}).observe(panel,{attributes:true,attributeFilter:['hidden']});
 // iOS needs a tap to start remote audio: surface the sheet when that prompt appears.
 new MutationObserver(()=>{if(!unlock.hidden)open(true);}).observe(unlock,{attributes:true,attributeFilter:['hidden']});
}
if('serviceWorker' in navigator){
 // Pick up new deployments without re-adding the icon: take over at once, reload once, re-check on return.
 const had=Boolean(navigator.serviceWorker.controller);let reloaded=false;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!reloaded){reloaded=true;location.reload();}});
 navigator.serviceWorker.register('./sw.js').then(r=>document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update().catch(()=>{});})).catch(()=>{});
}
