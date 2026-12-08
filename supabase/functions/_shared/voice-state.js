// Signaling only: bounded, expiring, private messages; audio never reaches this server.
const LEASE=22000, TTL=30000;
const token=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
export function voiceCommand(r,uid,b,now,check){
 const state=r.voice||{members:[],messages:[]};
 const original=JSON.stringify(state);
 state.members=state.members.filter(m=>now-m.seen<LEASE&&r.seats.some(s=>s?.uid===m.uid&&!s.bot));
 const active=s=>state.members.some(m=>m.session===s);
 state.messages=state.messages.filter(m=>now-m.time<TTL&&active(m.from)&&active(m.to));
 check(token(b.session),400,'Invalid voice session.');
 let me=state.members.find(m=>m.uid===uid);
 if(b.op==='voiceLeave'){
  if(me?.session===b.session){state.members=state.members.filter(m=>m!==me);state.messages=state.messages.filter(m=>m.from!==b.session&&m.to!==b.session);}
 }else{
  if(b.op==='voiceJoin'){
   check(!state.members.some(m=>m.uid!==uid&&m.session===b.session),409,'Voice session already used.');
   if(me?.session!==b.session){if(me){state.members=state.members.filter(m=>m!==me);state.messages=state.messages.filter(m=>m.from!==me.session&&m.to!==me.session);}
    me={uid,session:b.session,seen:now,ids:[],muted:true};state.members.push(me);}
  }
  check(me?.session===b.session,409,me?'Voice moved to another tab.':'Voice session expired.');
  if(now-me.seen>=6000)me.seen=now;
  if(typeof b.muted==='boolean')me.muted=b.muted;
  const ack=b.ack??[], sends=b.sends??[];
  check(Array.isArray(ack)&&ack.length<=96&&ack.every(token)&&Array.isArray(sends)&&sends.length<=6,400,'Invalid voice message batch.');
  state.messages=state.messages.filter(m=>m.to!==b.session||!ack.includes(m.id));
  for(const s of sends){
   check(s&&token(s.id)&&token(s.to)&&s.to!==b.session&&['offer','answer','candidate'].includes(s.kind)&&typeof s.data==='string'&&s.data.length<=12000,400,'Invalid voice message.');
   if(me.ids.includes(s.id))continue;
   me.ids.push(s.id);me.ids=me.ids.slice(-128);
   if(!active(s.to))continue;
   check(state.messages.filter(m=>m.to===s.to).length<96,429,'Voice inbox full. Try again.');
   state.messages.push({id:s.id,from:b.session,to:s.to,kind:s.kind,data:s.data,time:now});
  }
 }
 const changed=original!==JSON.stringify(state);if(changed)r.voice=state;
 return {changed,result:{members:state.members.map(m=>({session:m.session,p:r.seats.findIndex(s=>s?.uid===m.uid),muted:m.muted})),messages:state.messages.filter(m=>m.to===b.session).map(({id,from,kind,data})=>({id,from,kind,data}))}};
}
