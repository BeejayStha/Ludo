export const names = ["Blue","Yellow","Green","Red"];
export const finish = 56;

export const DEFAULT_RULES = Object.freeze({
  rollSixToRelease: true,
  extraRollOnSix: true,
  threeSixesPenalty: true,
  extraRollAfterCapture: true,
  extraRollAfterHome: true,
  mustCaptureBeforeHomeLane: false,
  safeStarSquares: true,
  protectSameColorGroups: true,
  allowOpponentsToShareProtectedSquares: true,
  blockOpponentsFromPassingPawnGroups: false,
  exactRollToHome: true,
  randomStartingPlayer: true,
  playUntilAllPositionsDecided: false,
  allowNegativeCoins: true,
  deductCoinsFromVictim: true,
  turnTimer: true,
  autoPlayOnTimeout: true,
  turnDurationSeconds: 30
});

export const matchSettings = settings => ({...DEFAULT_RULES,...(settings||{})});
export const square = (p,s) => (13*p+s)%52;
export const safe = n => n%13===0 || n%13===8;
export const seatsFor = count => count===2 ? [0,2] : [0,1,2,3].slice(0,count);

export function newMatch(players,rate,id=crypto.randomUUID(),settings={},now=Date.now(),random=Math.random){
  if(!Number.isInteger(rate)||rate<0||rate>1000000) throw Error("Enter a whole coin amount from 0 to 1,000,000.");
  const seats=players.map((p,i)=>p?i:-1).filter(i=>i>=0);
  if(players.length!==4||seats.length<2) throw Error("At least two players are required.");
  const rules=matchSettings(settings);
  const start=rules.randomStartingPlayer
    ? seats[Math.min(seats.length-1,Math.floor(Math.max(0,Math.min(.999999,random()))*seats.length))]
    : seats[0];
  return {
    id,players,rate,settings:rules,pieces:players.map(()=>[-1,-1,-1,-1]),
    player:start,turn:1,seq:0,die:0,sixStreak:0,lastRoll:null,winner:null,
    captures:[],last:null,
    turnDeadline:rules.turnTimer?now+rules.turnDurationSeconds*1000:null
  };
}

function blockedByStack(g,p,from,to){
  const rules=matchSettings(g.settings);
  if(!rules.blockOpponentsFromPassingPawnGroups||from<0)return false;
  for(let step=from+1;step<to;step++){
    if(step>50)break;
    const at=square(p,step);
    for(let other=0;other<4;other++){
      if(other===p||!g.players[other])continue;
      let count=0;
      for(const s of g.pieces[other])if(s>=0&&s<=50&&square(other,s)===at)count++;
      if(count>=2)return true;
    }
  }
  return false;
}

function blockedFromSharing(g,p,to){
  const rules=matchSettings(g.settings);
  if(rules.allowOpponentsToShareProtectedSquares||to>50)return false;
  const at=square(p,to);
  for(let other=0;other<4;other++){
    if(other===p||!g.players[other])continue;
    let count=0;
    for(const s of g.pieces[other])if(s>=0&&s<=50&&square(other,s)===at)count++;
    if(count>=2)return true;
  }
  return false;
}

export const destination = (s,d,settings=DEFAULT_RULES) => {
  if(s<0)return 0;
  const rules=matchSettings(settings);
  return rules.exactRollToHome?s+d:Math.min(finish,s+d);
};

export function legal(g){
  if(!g.die||g.winner!==null)return [];
  const rules=matchSettings(g.settings),p=g.player;
  return g.pieces[p].flatMap((s,i)=>{
    if(s<0)return (!rules.rollSixToRelease||g.die===6)?[i]:[];
    const to=destination(s,g.die,rules);
    if(rules.exactRollToHome&&to>finish)return [];
    if(rules.mustCaptureBeforeHomeLane&&to>50&&!g.captures.some(c=>c.attacker===p))return [];
    if(blockedByStack(g,p,s,to)||blockedFromSharing(g,p,to))return [];
    return [i];
  });
}

export function victims(g,p,to){
  const rules=matchSettings(g.settings),at=square(p,to);
  if(to>50||(rules.safeStarSquares&&safe(at)))return [];
  const list=[];
  g.pieces.forEach((team,other)=>{
    if(other===p||!g.players[other])return;
    const hit=team.flatMap((s,i)=>s>=0&&s<=50&&square(other,s)===at?[i]:[]);
    if(!hit.length)return;
    if(rules.protectSameColorGroups&&hit.length>1)return;
    for(const pawnLost of hit)list.push({victim:other,pawnLost});
  });
  return list;
}

export function nextState(before,action){
  if(action.seq!==before.seq||action.match!==before.id||before.winner!==null)throw Error("Turn already changed.");
  const g=JSON.parse(JSON.stringify(before)),rules=matchSettings(g.settings),p=g.player;
  g.settings=rules;
  g.sixStreak=Number.isInteger(g.sixStreak)?g.sixStreak:0;
  const e={type:action.type,seq:++g.seq,actor:p,turn:g.turn};
  if(action.auto)e.auto=true;
  if(action.type==="roll"){
    if(g.die||!Number.isInteger(action.value)||action.value<1||action.value>6)throw Error("Invalid roll.");
    g.die=e.value=action.value;g.lastRoll={player:p,value:g.die};
    if(g.die===6)g.sixStreak++;
    else g.sixStreak=0;
    if(g.die===6&&rules.threeSixesPenalty&&g.sixStreak>=3){
      e.pass=true;e.penalty="three-sixes";g.die=0;g.sixStreak=0;advance(g,false);
    }else if(!legal(g).length){
      e.pass=true;advance(g,g.die===6&&rules.extraRollOnSix);
    }
  }else if(action.type==="move"){
    if(!legal(g).includes(action.pawn))throw Error("Choose a highlighted pawn.");
    e.pawn=action.pawn;e.from=g.pieces[p][e.pawn];e.to=destination(e.from,g.die,rules);
    g.pieces[p][e.pawn]=e.to;
    e.captures=victims(g,p,e.to).map(c=>({...c,id:[g.id,e.seq,c.victim,c.pawnLost].join("/"),turn:g.turn,attacker:p,pawn:e.pawn}));
    for(const c of e.captures){g.pieces[c.victim][c.pawnLost]=-1;g.captures.push(c);}
    if(g.pieces[p].every(s=>s===finish)){g.winner=p;g.die=0;}
    else{
      const extra=(g.die===6&&rules.extraRollOnSix)
        ||(e.captures.length>0&&rules.extraRollAfterCapture)
        ||(e.to===finish&&rules.extraRollAfterHome);
      advance(g,extra);
    }
  }else throw Error("Unknown move.");
  g.last=e;return g;
}

function advance(g,keepPlayer=false){
  const previous=g.player;
  if(!keepPlayer)do{g.player=(g.player+1)%4;}while(!g.players[g.player]);
  if(g.player!==previous)g.sixStreak=0;
  g.turn++;g.die=0;
}

export function score(g){
  const rules=matchSettings(g.settings),matrix=g.players.map(()=>[0,0,0,0]);
  for(const c of g.captures)matrix[c.attacker][c.victim]++;
  return {matrix,rows:g.players.map((player,p)=>{
    const made=matrix[p].reduce((a,b)=>a+b,0);
    const lost=matrix.reduce((n,row)=>n+row[p],0);
    let coins=g.rate===0?0:(rules.deductCoinsFromVictim?made-lost:made)*g.rate;
    if(!rules.allowNegativeCoins)coins=Math.max(0,coins);
    return {home:g.pieces[p].filter(s=>s===finish).length,made,lost,coins};
  })};
}
