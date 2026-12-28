import {CARDS,isAction,isTreasure,isVictory} from './cards.mjs';
import {actor,owned,emptyPiles,random,command} from './engine.mjs';
const quality={copper:1,silver:4,gold:7,estate:0,duchy:0,province:0,curse:-5,cellar:3,chapel:4,moat:3.5,harbinger:4,merchant:4.5,vassal:4,village:5,workshop:4,bureaucrat:5,gardens:0,militia:7,moneylender:5,poacher:5.5,remodel:5,smithy:6,throne:6,bandit:7,council:6,festival:7,laboratory:8,library:6,market:8,mine:6,sentry:8,witch:8,artisan:7};
function deckInfo(g,i){const all=owned(g.players[i]),counts={};all.forEach(id=>counts[id]=(counts[id]||0)+1);return {n:all.length,counts,term:all.filter(id=>isAction(id)&&!(CARDS[id].actions>0)).length,villages:(counts.village||0)+(counts.festival||0)+(counts.throne||0)*0.5,late:g.supply.province<=3||emptyPiles(g)>=2}}
function buyValue(g,i,id){const {counts,n,term,villages,late}=deckInfo(g,i),k=counts[id]||0,c=CARDS[id];if(id==='curse')return -100;if(id==='province')return 120;
 if(id==='duchy')return late?85:g.supply.province<=5?18:-6;
 if(id==='estate')return g.supply.province<=2||emptyPiles(g)>=2?48:-8;
 if(id==='gardens')return late&&n>=20?76+Math.floor(n/10):n>=25?36:-3;
 if(id==='copper')return n>=22&&(counts.gardens||0)>0?1:-15;
 if(id==='gold')return 42+((counts.gold||0)<3?3:0);
 if(id==='silver')return 18+(n<18?9:0)-k*1.9;
 if(id==='chapel')return k===0&&n<23&&((counts.copper||0)+(counts.estate||0)+(counts.curse||0))>=5?41:4-k*6;
 if(id==='witch')return g.supply.curse>0&&k<1?52:23-k*7;
 if(id==='sentry')return 46-k*5;if(id==='laboratory')return 43-k*1.5;if(id==='market')return 36-k*1.4;
 if(id==='village'||id==='festival')return 23+Math.min(15,Math.max(0,term-villages)*8)-k*2+(id==='festival'?8:0);
 const terminal=isAction(id)&&!c.actions;
 let value=quality[id]*5+7-k*8;
 if(terminal&&term>villages+1)value-=(term-villages)*8;
 if(id==='moneylender'&&!(counts.copper||0))value-=35;
 if(id==='moat'&&g.kingdom.some(k=>CARDS[k].type==='attack')&&!k)value+=10;
 if(id==='mine'&&((counts.copper||0)+(counts.silver||0))===0)value-=20;
 if(id==='remodel'&&late)value+=18;
 if(id==='workshop'&&late&&g.supply.gardens>0)value+=15;
 return value
}
function disciplinedBuyValue(g,i,id){
 const info=deckInfo(g,i),count=info.counts[id]||0;
 if(!isAction(id))return buyValue(g,i,id);
 // Hard opponents favor a disciplined treasure deck with a few useful actions.
 if(id==='witch'&&g.supply.curse>0&&count===0)return 44;
 if(id==='smithy'&&count===0)return 30;
 if(id==='militia'&&count===0)return 32;
 if(id==='village'&&info.term>=2&&count===0)return 27;
 if(id==='laboratory')return 34-count*5;
 if(id==='market'||id==='festival')return 32-count*7;
 if(id==='sentry')return 34-count*9;
 if(id==='chapel')return info.n<17&&count===0?28:0;
 return Math.max(-5,quality[id]*4+3-count*12-(info.term>=3&&!(CARDS[id].actions>0)?15:0))
}
function playableValue(g,i,id){const h=g.players[i].hand;
 if(id==='throne')return h.filter(isAction).length>=2?22:0;
 if(id==='chapel')return h.some(x=>['curse','estate','copper'].includes(x))?11:0;
 if(id==='library')return h.length<7?11:1;
 if(id==='mine')return h.some(isTreasure)?15:1;
 if(id==='moneylender')return h.includes('copper')?14:1;
 if(id==='village'||id==='festival')return 30;
 if(CARDS[id].actions)return 24+(CARDS[id].draw||0);
 if(id==='witch'&&g.supply.curse>0)return 20;
 return quality[id]+(CARDS[id].draw||0)
}
function selectPrompt(g,i,hard){const q=g.prompt,o=q.options;let opts=[...o],count=q.max;
 const value=id=>quality[id]||0;const select=(criteria,n)=>opts.filter(criteria).slice(0,n).map(x=>x.key);
 switch(q.kind){
 case 'protect':case 'vassal':return [opts[0].key];
 case 'gain':return [opts.sort((a,b)=>buyValue(g,i,b.id)-buyValue(g,i,a.id))[0].key];
 case 'trash':case 'sentryTrash':{
  const early=g.supply.province>4;return select(x=>x.id==='curse'||(early&&x.id==='estate')||(x.id==='copper'&&g.players[i].hand.filter(isTreasure).length>3&&owned(g.players[i]).filter(isTreasure).length>5),count)}
 case 'cellar':return select(x=>isVictory(x.id)||x.id==='curse'||(isAction(x.id)&&g.actions===0),count);
 case 'discard':opts.sort((a,b)=>value(a.id)-value(b.id));return opts.slice(0,count).map(x=>x.key);
 case 'sentryDiscard':return select(x=>isVictory(x.id)||x.id==='curse'||x.id==='copper',count);
 case 'sentryOrder':case 'harbinger':opts.sort((a,b)=>value(b.id)-value(a.id));return opts.length&&value(opts[0].id)>0?[opts[0].key]:[];
 case 'topHand':opts.sort((a,b)=>value(b.id)-value(a.id));return [q.data.hidden?opts[0].key:opts.at(-1).key];
 case 'moneylender':return [opts[0].key];
 case 'mine':opts.sort((a,b)=>CARDS[b.id].cost-CARDS[a.id].cost);{let x=opts.find(x=>x.id==='silver'&&g.supply.gold>0)||opts.find(x=>x.id==='copper'&&g.supply.silver>0);return x?[x.key]:[]}
 case 'remodel':opts.sort((a,b)=>{const v=x=>x.id==='gold'&&g.supply.province>0&&g.supply.province<=5?100:x.id==='curse'?95:x.id==='estate'?85:x.id==='copper'?65:-value(x.id);return v(b)-v(a)});return [opts[0].key];
 case 'throne':opts.sort((a,b)=>playableValue(g,i,b.id)-playableValue(g,i,a.id));return opts.length&&playableValue(g,i,opts[0].id)>0?[opts[0].key]:[];
 case 'banditTrash':opts.sort((a,b)=>CARDS[a.id].cost-CARDS[b.id].cost);return [opts[0].key];
 case 'libraryChoice':return [g.actions>0?'take':'skip'];
 default:return opts.slice(0,q.min).map(x=>x.key)
 }
}
export function cpuCommand(g,i=actor(g),level=g.players[i]?.difficulty||'normal'){
 if(i==null)return null;const pl=g.players[i],hard=level==='hard',easy=level==='easy';
 if(g.prompt){let keys=selectPrompt(g,i,hard);if(keys.length<g.prompt.min)keys=g.prompt.options.slice(0,g.prompt.min).map(o=>o.key);return {kind:'choose',keys}}
 if(g.phase==='action'){
 const a=pl.hand.flatMap((id,index)=>isAction(id)?[{id,index}]:[]);if(g.actions&&a.length){a.sort((a,b)=>playableValue(g,i,b.id)-playableValue(g,i,a.id));if(easy&&a.length>1&&random(g)<.28)return {kind:'play',index:a[Math.floor(random(g)*a.length)].index};return {kind:'play',index:a[0].index}}return {kind:'buyPhase'}
 }
 if(!g.bought&&pl.hand.some(isTreasure))return {kind:'allTreasure'};
 if(g.buys>0){const evaluate=id=>hard?disciplinedBuyValue(g,i,id):buyValue(g,i,id);const opts=Object.keys(g.supply).filter(id=>g.supply[id]>0&&CARDS[id].cost<=g.coins&&id!=='curse').sort((a,b)=>evaluate(b)-evaluate(a));
 if(opts.length&&evaluate(opts[0])>0){let id=opts[0];
  if(easy&&id!=='province'&&opts.length>1&&random(g)<.55){const alternatives=opts.filter(id=>evaluate(id)>0);id=alternatives[Math.floor(random(g)*Math.min(4,alternatives.length))]||id}
  // Hard CPU avoids buying a third empty pile if doing so would hand the victory to an opponent.
  if(hard&&g.supply[id]===1&&emptyPiles(g)===2&&id!=='province'){
   const score=x=>owned(x).reduce((s,c)=>s+(CARDS[c].vp||0)+(c==='gardens'?Math.floor(owned(x).length/10):0),0);
   // Opponents' actual deck contents are not used for decisions: estimate from public gained cards.
   const my=score(pl),seen=g.log.filter(e=>e.msg.includes('を獲得')).length;
   if(my<Math.min(15,seen/3)&&opts.length>1)id=opts.find(id=>g.supply[id]>1&&buyValue(g,i,id)>0)||id;
  }
  return {kind:'buy',id}
 }}
 return {kind:'end'}
}
export function cpuStep(g){const i=actor(g);if(i===null||!g.players[i].cpu)return false;command(g,i,cpuCommand(g,i));return true}
export function driveCpu(g,limit=300){let steps=0;while(steps<limit&&cpuStep(g))steps++;return steps}
