import {legal,destination,victims,square,safe,finish} from './game.js';
export function choosePawn(g,level,random=Math.random){
 const options=legal(g);
 if(!options.length)throw Error('No legal bot move.');
 if(level==='easy')return options[Math.floor(random()*options.length)];
 let best=-Infinity,pick=options[0];
 for(const i of options){
  const from=g.pieces[g.player][i],to=destination(from,g.die,g.settings);
  const protectedSquare=to>50||safe(square(g.player,to))||g.pieces[g.player].includes(to);
  const value=(to===finish?1000:0)+victims(g,g.player,to).length*100+(protectedSquare?20:0)+(from<0?6:0)+to/56+random()*.01;
  if(value>best){best=value;pick=i;}
 }
 return pick;
}
