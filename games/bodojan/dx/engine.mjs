// Bodojan DX: deterministic, UI-independent 11-tile mahjong engine.
export const WINDS=['東','南','西','北'],HONORS=[...WINDS,'白','發','中'],SUITS=['萬','筒','索'];
export const TYPES=34,BASE_HAND=10,START_SCORE=25000,SEATS=4;
// Physical IDs 34–36 are the one red five of each suit. Shape/rank
// comparisons always canonicalize to 4, 13, 22; never lose the physical ID.
export const isRed=t=>Number.isInteger(t)&&t>=34&&t<=36;
export const type=t=>isRed(t)?(t-34)*9+4:t;
export const label=t=>{const n=type(t);return n>=27?HONORS[n-27]:(isRed(t)?'赤':'')+(n%9+1)+SUITS[Math.floor(n/9)]};
export const isHonor=t=>type(t)>=27,terminal=t=>{const n=type(t);return n<27&&(n%9===0||n%9===8)},edge=t=>isHonor(t)||terminal(t);
export const group=t=>{const n=type(t);return n<27?Math.floor(n/9):n-24};
export const counts=ts=>{const a=Array(34).fill(0);for(const t of ts)a[type(t)]++;return a};
export const sort=ts=>ts.sort((a,b)=>type(a)-type(b)||a-b);
export const nextDora=t=>{const n=type(t);return n<27?Math.floor(n/9)*9+(n%9+1)%9:n<31?27+(n-27+1)%4:31+(n-31+1)%3};
const physical=(hand,t,n)=>hand.filter(x=>type(x)===t).sort((a,b)=>Number(isRed(b))-Number(isRed(a))).slice(0,n);
export const PRESETS={practice:{role:false,furiten:false,assist:'full'},standard:{role:true,furiten:true,assist:'full'},authentic:{role:true,furiten:true,assist:'none'}};
export function shuffled(rng=Math.random){let a=Array.from({length:136},(_,i)=>{const t=i>>2;return i%4===0&&[4,13,22].includes(t)?34+Math.floor(t/9):t});for(let i=135;i;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function sequenceAt(t,a){return t<27&&t%9<=6&&a[t+1]&&a[t+2]}
function take(a,ts,fn){for(const t of ts)a[t]--;fn();for(const t of ts)a[t]++}
const tiles=m=>m.tiles|| (m.kind==='seq'?[m.t,m.t+1,m.t+2]:Array(m.kind==='kan'?4:3).fill(m.t));
export const meldTiles=tiles;
export function shapes(hand,melds=[]){
 const needed=3-melds.length;if(hand.length!==needed*3+2||needed<0)return [];
 const a=counts(hand),out=[];
 const search=(sets,pair)=>{
  const t=a.findIndex(n=>n>0);
  if(t<0){if(pair!==null&&sets.length===needed)out.push({pair,sets:[...sets,...melds]});return}
  if(pair===null&&a[t]>=2)take(a,[t,t],()=>search(sets,t));
  if(sets.length>=needed)return;
  if(a[t]>=3)take(a,[t,t,t],()=>search([...sets,{kind:'trip',t,open:false}],pair));
  if(sequenceAt(t,a))take(a,[t,t+1,t+2],()=>search([...sets,{kind:'seq',t,open:false}],pair));
 };search([],null);return out
}
export function waits(hand,melds=[]){if(hand.length!==(3-melds.length)*3+1)return [];const c=counts([...hand,...melds.flatMap(tiles)]);return Array.from({length:34},(_,t)=>t).filter(t=>c[t]<4&&shapes([...hand,t],melds).length)}
// Recursive compact shanten (3 melds + pair). The recursion includes all
// complete sets, incomplete sets, pairs, and isolated tiles.
const shCache=new Map();
export function shanten(hand,melds=[]){
 const a=counts(hand),open=melds.length,key=open+':'+a.join('');
 const cached=shCache.get(key);if(cached!==undefined)return cached;
 let best=6;
 const dfs=(m,k,p)=>{
  const t=a.findIndex(x=>x>0);
  if(t<0){best=Math.min(best,6-2*m-Math.min(k,3-m)-p);return}
  if(m<3){
   if(a[t]>=3)take(a,[t,t,t],()=>dfs(m+1,k,p));
   if(sequenceAt(t,a))take(a,[t,t+1,t+2],()=>dfs(m+1,k,p))
  }
  if(a[t]>=2){if(!p)take(a,[t,t],()=>dfs(m,k,1));if(m+k<3)take(a,[t,t],()=>dfs(m,k+1,p))}
  if(m+k<3&&t<27){
   if(t%9<=7&&a[t+1])take(a,[t,t+1],()=>dfs(m,k+1,p));
   if(t%9<=6&&a[t+2])take(a,[t,t+2],()=>dfs(m,k+1,p))
  }
  take(a,[t],()=>dfs(m,k,p))
 };dfs(open,0,0);
 if(shCache.size>70000)shCache.clear();shCache.set(key,best);return best
}
export function visibleCounts(state,seat){
 const a=counts([...state.players[seat].hand,...state.indicators]);
 for(const p of state.players){for(const r of p.river)if(!r.called)a[r.t]++;for(const m of p.melds)for(const t of tiles(m))a[t]++}
 return a
}
export function ukeire(hand,melds,visible){
 const s=shanten(hand,melds),c=visible||counts([...hand,...melds.flatMap(tiles)]);
 const types=[];let total=0;
 for(let t=0;t<34;t++)if(c[t]<4&&shanten([...hand,t],melds)<s){types.push({t,n:4-c[t]});total+=4-c[t]}
 return {s,types,total}
}
export function advice(hand,melds,visible){
 const distinct=[...new Set(hand)];let best=Infinity;const rows=[];
 for(const t of distinct){const next=hand.slice();next.splice(next.indexOf(t),1);const s=shanten(next,melds);best=Math.min(best,s);rows.push({t,s,next})}
 return rows.map(r=>({...r,...(r.s===best?ukeire(r.next,melds,visible):{total:0,types:[]})})).sort((a,b)=>a.s-b.s||b.total-a.total||Number(isRed(a.t))-Number(isRed(b.t))||type(a.t)-type(b.t))
}
export function yakuCandidates(hand,melds,seatWind=27,roundWind=27){
 const a=[...hand,...melds.flatMap(tiles)].map(type),c=counts(a),r=[];
 if(!melds.some(m=>m.open))r.push('リーチ（門前テンパイ）');
 if(a.filter(edge).length<=2&&!melds.some(m=>tiles(m).some(edge)))r.push('タンヤオ');
 for(const t of new Set([seatWind,roundWind,31,32,33]))if(c[t]>=2)r.push('役牌・'+label(t));
 const numeric=a.filter(t=>t<27);for(let i=0;i<3;i++)if(numeric.filter(t=>Math.floor(t/9)===i).length>=Math.max(3,numeric.length-2))r.push(SUITS[i]+'のホンイツ');
 if(melds.every(m=>m.kind!=='seq')&&c.filter(n=>n>=2).length>=2)r.push('トイトイ');
 return r
}
function scoreOne(shape,all,{riichi=false,double=false,ippatsu=false,tsumo=false,rinshan=false,chankan=false,last=false,seatWind=27,roundWind=27,winning,winSet,indicators=[],ura=[],role=true,redCount=0}={}){
 const {pair,sets}=shape,closed=!sets.some(m=>m.open),seq=sets.filter(m=>m.kind==='seq'),trip=sets.filter(m=>m.kind!=='seq'),tripTypes=new Set(trip.map(m=>m.t)),seqTypes=new Set(seq.map(m=>m.t)),yakuman=[],roles=[];
 const add=(name,han)=>roles.push({name,han});
 if([31,32,33].every(t=>tripTypes.has(t)))yakuman.push('ダイサンゲン');
 if(trip.length===3&&trip.every(m=>m.t>=27&&m.t<31)&&pair>=27&&pair<31&&!tripTypes.has(pair))yakuman.push('ショウスーシー');
 if(all.every(terminal))yakuman.push('チンロウトウ');
 if(all.every(isHonor))yakuman.push('ツーイーソー');
 if(yakuman.length)return {roles:yakuman.map(name=>({name,han:13})),han:13*yakuman.length,base:8000*yakuman.length,yakuman:yakuman.length,legal:true,dora:0,ura:0};
 if(closed&&riichi)add(double?'ダブルリーチ':'リーチ',double?2:1);
 if(closed&&riichi&&ippatsu)add('イッパツ',1);
 if(closed&&tsumo)add('メンゼンツモ',1);
 if(all.every(t=>!edge(t)))add('タンヤオ',1);
 if(closed&&seq.length===3&&![seatWind,roundWind,31,32,33].includes(pair)&&winSet?.kind==='seq'&&winning!==winSet.t+1&&!(winSet.t%9===0&&winning===winSet.t+2)&&!(winSet.t%9===6&&winning===winSet.t))add('ピンフ',1);
 if(closed&&seq.some((m,i)=>seq.slice(i+1).some(n=>m.t===n.t)))add('イーペーコー',1);
 for(const t of [31,32,33])if(tripTypes.has(t))add('役牌・'+label(t),1);
 if(tripTypes.has(seatWind))add('自風・'+label(seatWind),1);
 if(tripTypes.has(roundWind))add('場風・'+label(roundWind),1);
 if(last&&!rinshan&&!chankan)add(tsumo?'ハイテイ':'ホウテイ',1);
 if(rinshan)add('リンシャンカイホウ',1);
 if(chankan)add('チャンカン',1);
 if(trip.length===3)add('トイトイ',2);
 if(trip.length===3&&trip.every(m=>!m.open&&(tsumo||winSet!==m)))add('サンアンコー',2);
 for(let n=0;n<7;n++)if([n,n+9,n+18].every(t=>seqTypes.has(t))){add('サンショクドウジュン',closed?2:1);break}
 for(let n=0;n<9;n++)if([n,n+9,n+18].every(t=>tripTypes.has(t))){add('サンショクドウコー',2);break}
 for(let n=0;n<27;n+=9)if([n,n+3,n+6].every(t=>seqTypes.has(t))){add('イッツー',closed?2:1);break}
 const allOutside=sets.every(m=>tiles(m).some(edge))&&edge(pair);
 if(all.every(edge))add('ホンロウトウ',2);
 else if(allOutside&&seq.length){if(all.some(isHonor))add('チャンタ',closed?2:1);else add('ジュンチャン',closed?3:2)}
 if(sets.filter(m=>m.kind==='kan').length===3)add('サンカンツ',2);
 if([31,32,33].filter(t=>tripTypes.has(t)).length===2&&pair>=31&&!tripTypes.has(pair))add('ショウサンゲン',2);
 const suits=new Set(all.filter(t=>t<27).map(t=>Math.floor(t/9)));
 if(suits.size===1)add(all.some(isHonor)?'ホンイツ':'チンイツ',all.some(isHonor)?(closed?3:2):(closed?6:5));
 const hasRole=roles.length>0;if(role&&!hasRole)return null;
 if(!hasRole)add('練習・基本和了',1);
 const dora=indicators.reduce((n,i)=>n+all.filter(t=>t===nextDora(i)).length,0),u=riichi?ura.reduce((n,i)=>n+all.filter(t=>t===nextDora(i)).length,0):0;
 if(dora)add('ドラ',dora);if(redCount)add('赤ドラ',redCount);if(u)add('裏ドラ',u);
 const han=roles.reduce((n,r)=>n+r.han,0);return {roles,han,base:basePoints(han),legal:true,dora,redDora:redCount,ura:u,yakuman:0}
}
export function basePoints(han){return han>=13?8000:han>=11?6000:han>=8?4000:han>=6?3000:han>=5?2000:Math.min(2000,30*2**(han+2))}
export const round100=n=>Math.ceil(n/100)*100;
export function payment(base,dealer,tsumo,honba=0){if(!tsumo)return {ron:round100(base*(dealer?6:4))+300*honba};if(dealer)return {all:round100(base*2)+100*honba};return {dealer:round100(base*2)+100*honba,other:round100(base)+100*honba}}
export function evaluate(hand,melds,opts){
 const physicalAll=[...hand,...melds.flatMap(tiles)],all=physicalAll.map(type),redCount=physicalAll.filter(isRed).length;opts={...opts,winning:type(opts.winning),redCount};let best=null;
 for(const shape of shapes(hand,melds)){
  const local=shape.sets.slice(0,3-melds.length).filter(m=>tiles(m).includes(opts.winning));
  const placements=[...local,...(opts.winning===shape.pair?[null]:[])];if(!placements.length)placements.push(null);
  for(const winSet of placements){const r=scoreOne(shape,all,{...opts,winSet});if(r&&(!best||r.base>best.base||r.base===best.base&&r.han>best.han))best=r}
 }return best
}
export function createGame({rng=Math.random,preset='standard',difficulty='normal',length=4}={}){
 const s={rng,rules:PRESETS[preset]||PRESETS.standard,preset,difficulty,length,round:0,honba:0,sticks:0,dealer:0,players:Array.from({length:4},(_,id)=>({id,score:START_SCORE})),log:[],phase:'init',result:null};startRound(s);return s
}
export function startRound(s,deck){
 const a=deck?deck.slice():shuffled(s.rng);if(a.length!==136)throw Error('invalid deck');
 s.dead=a.splice(0,14);s.wall=a;s.indicators=[s.dead[4]];s.ura=[s.dead[5]];s.kanCount=0;s.calls=0;s.turn=s.dealer;s.phase='turn';s.result=null;s.pending=null;s.drawn=null;s.rinshan=false;s.afterCall=false;s.log=[];
 for(const p of s.players){p.hand=sort(s.wall.splice(0,10));p.river=[];p.melds=[];p.riichi=false;p.double=false;p.ippatsu=false;p.tempFuriten=false;p.riichiFuriten=false}
 draw(s,s.turn);return s
}
export const wind=(s,i)=>27+(i-s.dealer+4)%4;
export const roundWind=s=>27+Math.floor(s.round/4)%4;
const closed=p=>!p.melds.some(m=>m.open);
function draw(s,i,rinshan=false){
 const p=s.players[i];s.turn=i;s.afterCall=false;s.rinshan=rinshan;s.phase='turn';s.pending=null;p.tempFuriten=false;
 if(!s.wall.length&&!rinshan)return exhaust(s);
 const t=rinshan?s.dead[s.kanCount-1]:s.wall.shift();if(rinshan)s.dead[s.kanCount-1]=s.wall.pop();
 p.hand.push(t);s.drawn=t;return s
}
function opts(s,i,t,tsumo,chankan=false){const p=s.players[i];return {riichi:p.riichi,double:p.double,ippatsu:p.ippatsu,tsumo,rinshan:tsumo&&s.rinshan,chankan,last:!s.wall.length,seatWind:wind(s,i),roundWind:roundWind(s),winning:t,indicators:s.indicators,ura:s.ura,role:s.rules.role}}
export function winValue(s,i,t,tsumo=false,chankan=false){const p=s.players[i];return evaluate(tsumo?p.hand:[...p.hand,t],p.melds,opts(s,i,t,tsumo,chankan))}
export function furiten(s,i){const p=s.players[i];if(!s.rules.furiten)return false;const w=waits(p.hand,p.melds);return p.tempFuriten||p.riichiFuriten||p.river.some(r=>w.includes(type(r.t)))}
export function legalRon(s,i,t,chankan=false){return !furiten(s,i)&&winValue(s,i,t,false,chankan)}
export function legalTsumo(s){return s.phase==='turn'&&!s.afterCall&&s.drawn!==null?winValue(s,s.turn,s.drawn,true):null}
export function reachChoices(s,i=s.turn){
 const p=s.players[i];if(s.phase!=='turn'||i!==s.turn||p.riichi||!closed(p)||p.score<1000||s.wall.length<4||s.afterCall)return [];
 return [...new Set(p.hand)].filter(t=>{const h=p.hand.slice();h.splice(h.indexOf(t),1);return waits(h,p.melds).length})
}
export function kanChoices(s){
 if(s.phase!=='turn'||s.afterCall||s.kanCount>=4||s.wall.length<1)return [];
 const p=s.players[s.turn];if(p.riichi)return [];// conservative first version: no post-reach kan
 const c=counts(p.hand),out=[];
 for(let t=0;t<34;t++)if(c[t]===4)out.push({kind:'ankan',t});else if(c[t]&&p.melds.some(m=>m.kind==='trip'&&m.open&&m.t===t))out.push({kind:'kakan',t});
 return out
}
function cancelIppatsu(s){for(const p of s.players)p.ippatsu=false;s.calls++}
function extract(p,ts){for(const t of ts){const i=p.hand.indexOf(t);if(i<0)throw Error('missing tile');p.hand.splice(i,1)}}
function log(s,text){s.log.unshift(text);s.log=s.log.slice(0,12)}
function kanDraw(s,i){cancelIppatsu(s);s.kanCount++;s.indicators.push(s.dead[4+s.kanCount*2]);s.ura.push(s.dead[5+s.kanCount*2]);return draw(s,i,true)}
export function declareKan(s,choice){
 const i=s.turn,p=s.players[i];if(!kanChoices(s).some(x=>x.kind===choice.kind&&x.t===choice.t))throw Error('illegal kan');
 const {kind,t}=choice;
 if(kind==='ankan'){const use=physical(p.hand,t,4);extract(p,use);p.melds.push({kind:'kan',t,tiles:sort(use),open:false});log(s,windName(s,i)+' 暗カン');return kanDraw(s,i)}
 s.pending={from:i,t:physical(p.hand,t,1)[0],chankan:true,choices:{}};s.phase='claim';return s
}
function windName(s,i){return HONORS[wind(s,i)-27]}
export function discard(s,t,{reach=false}={}){
 if(s.phase!=='turn')throw Error('not turn');const i=s.turn,p=s.players[i];
 if(p.riichi&&t!==s.drawn)throw Error('riichi requires tsumogiri');if(!p.hand.includes(t))throw Error('not held');
 if(reach&&!reachChoices(s).includes(t))throw Error('illegal riichi');
 if(reach){p.double=!s.calls&&!p.river.length;p.riichi=true;p.ippatsu=true;p.score-=1000;s.sticks++;log(s,windName(s,i)+' リーチ！')}else if(p.riichi)p.ippatsu=false;
 extract(p,[t]);sort(p.hand);p.river.push({t,reach,called:false});s.pending={from:i,t,chankan:false,choices:{}};s.phase='claim';s.drawn=null;return s
}
export function claimOptions(s,i){
 if(s.phase!=='claim'||i===s.pending.from)return [];
 const {from,t:raw,chankan}=s.pending,t=type(raw),p=s.players[i],c=counts(p.hand),out=[{kind:'skip'}],ron=legalRon(s,i,raw,chankan);
 if(ron)out.push({kind:'ron',value:ron});
 if(chankan||p.riichi||!s.wall.length)return out;
 if(c[t]>=2)out.push({kind:'pon',t,use:physical(p.hand,t,2)});
 if(c[t]>=3&&s.kanCount<4)out.push({kind:'kan',t,use:physical(p.hand,t,3)});
 if(i===(from+1)%4&&t<27)for(let start=t-2;start<=t;start++){
  if(start<0||start>=27||start%9>6||Math.floor(start/9)!==Math.floor(t/9))continue;
  const use=[start,start+1,start+2].filter(n=>n!==t);if(use.every(n=>c[n]))out.push({kind:'chi',t:start,use:use.map(n=>physical(p.hand,n,1)[0])})
 }return out
}
const optionKey=o=>o.kind+':'+(o.t??'');
export function chooseClaim(s,i,choice){
 if(s.phase!=='claim'||s.pending.choices[i])throw Error('claim not pending');
 const opts=claimOptions(s,i);const found=opts.find(o=>optionKey(o)===optionKey(choice));if(!found)throw Error('illegal claim');
 if(found.kind!=='ron'&&opts.some(x=>x.kind==='ron')){const p=s.players[i];if(p.riichi)p.riichiFuriten=true;else p.tempFuriten=true}
 s.pending.choices[i]=found;
 if(Object.keys(s.pending.choices).length===3)resolveClaims(s);return s
}
function resolveClaims(s){
 const {from,t,chankan,choices}=s.pending;const ordered=[1,2,3].map(n=>(from+n)%4);
 const rons=ordered.filter(i=>choices[i]?.kind==='ron');
 if(rons.length){if(chankan)extract(s.players[from],[t]);return win(s,rons[0],false,t,from,chankan)}
 if(chankan){const p=s.players[from];extract(p,[t]);const meld=p.melds.find(m=>m.kind==='trip'&&m.open&&m.t===type(t));meld.tiles=sort([...tiles(meld),t]);meld.kind='kan';log(s,windName(s,from)+' 加カン');return kanDraw(s,from)}
 const i=ordered.find(j=>['pon','kan'].includes(choices[j].kind))??ordered.find(j=>choices[j].kind==='chi');
 if(i===undefined)return draw(s,(from+1)%4);
 const o=choices[i],p=s.players[i];extract(p,o.use);s.players[from].river.at(-1).called=true;
 p.melds.push({kind:o.kind==='chi'?'seq':o.kind==='kan'?'kan':'trip',t:o.t,tiles:sort([...o.use,t]),open:true,called:t,from});cancelIppatsu(s);s.turn=i;s.phase='turn';s.pending=null;s.drawn=null;s.rinshan=false;s.afterCall=true;log(s,windName(s,i)+' '+({pon:'ポン',chi:'チー',kan:'カン'}[o.kind]));
 if(o.kind==='kan'){s.calls--;return kanDraw(s,i)}return s
}
export function tsumo(s){if(!legalTsumo(s))throw Error('illegal tsumo');return win(s,s.turn,true,s.drawn)}
function win(s,i,self,t,from=null,chankan=false){
 const val=winValue(s,i,t,self,chankan);if(!val)throw Error('not win');
 const delta=[0,0,0,0],pay=payment(val.base,i===s.dealer,self,s.honba);
 for(let j=0;j<4;j++)if(j!==i){const n=self?(pay.all??(j===s.dealer?pay.dealer:pay.other)):(j===from?pay.ron:0);delta[j]-=n;delta[i]+=n}
 const points=delta[i];delta[i]+=1000*s.sticks;s.sticks=0;for(let j=0;j<4;j++)s.players[j].score+=delta[j];
 s.result={kind:self?'ツモ':'ロン',winner:i,from,t,hand:self?s.players[i].hand.slice():[...s.players[i].hand,t],melds:s.players[i].melds.slice(),...val,points,delta,repeat:i===s.dealer};s.phase='result';return s
}
function exhaust(s){
 const ready=s.players.map(p=>waits(p.hand,p.melds).length>0),n=ready.filter(Boolean).length,delta=[0,0,0,0];
 if(n>0&&n<4)for(let i=0;i<4;i++){delta[i]=ready[i]?3000/n:-3000/(4-n);s.players[i].score+=delta[i]}
 s.result={kind:'流局',ready,delta,repeat:ready[s.dealer]};s.phase='result';return s
}
export function nextRound(s){
 if(s.phase!=='result')throw Error('not result');
 const finish=()=>{s.phase='end';if(s.sticks){const p=s.players.slice().sort((a,b)=>b.score-a.score||a.id-b.id)[0];p.score+=s.sticks*1000;s.sticks=0}return s};
 if(s.players.some(p=>p.score<0)||s.length===1)return finish();
 // Agari-yame: a final-round dealer win with a leading score terminates
 // instead of indefinitely repeating the last hand.
 if(s.round===s.length-1&&s.result.winner===s.dealer&&s.players[s.dealer].score>=Math.max(...s.players.map(p=>p.score)))return finish();
 if(s.result.repeat){s.honba++}else{s.round++;s.dealer=(s.dealer+1)%4;s.honba=s.result.kind==='流局'?s.honba+1:0}
 if(s.round>=s.length)return finish()
 return startRound(s)
}
export function cpuDiscard(s){
 const p=s.players[s.turn];if(p.riichi)return {t:s.drawn};
 const candidates=advice(p.hand,p.melds,visibleCounts(s,s.turn));
 const min=candidates[0].s,top=candidates.filter(c=>c.s===min);
 const safe=new Set(s.players.filter((o,i)=>i!==s.turn&&o.riichi).flatMap(o=>o.river.map(r=>type(r.t))));
 const dora=new Set(s.indicators.map(nextDora));
 const value=c=>c.total-(dora.has(type(c.t))?4:0)-(isRed(c.t)?5:0)+(safe.has(type(c.t))?(s.difficulty==='hard'?3:1):0);
 top.sort((a,b)=>value(b)-value(a));
 const row=s.difficulty==='easy'&&s.rng()<.22?candidates[Math.floor(s.rng()*candidates.length)]:top[0];
 return {t:row.t,reach:reachChoices(s).includes(row.t)&&(s.difficulty!=='easy'||s.rng()<.65)}
}
export function cpuClaim(s,i){
 const options=claimOptions(s,i),p=s.players[i];if(options.some(o=>o.kind==='ron'))return s.difficulty==='easy'&&s.wall.length>20&&s.rng()<.25?{kind:'skip'}:{kind:'ron'};
 // Prefer keeping a closed hand unless a call is a clear improvement and
 // a visible yakuhai is already available or likely to be formed.
 const before=shanten(p.hand,p.melds),c=counts(p.hand),valueTiles=new Set([wind(s,i),roundWind(s),31,32,33]);
 let best={kind:'skip'},bestS=before;
 for(const o of options){
  if(!['pon','chi','kan'].includes(o.kind))continue;
  const h=p.hand.slice();for(const t of o.use)h.splice(h.indexOf(t),1);
  const m={kind:o.kind==='chi'?'seq':o.kind==='kan'?'kan':'trip',t:o.t,open:true};
  let a=shanten(h,[...p.melds,m]);if(o.kind!=='kan')a=Math.min(...[...new Set(h)].map(t=>{const a=h.slice();a.splice(a.indexOf(t),1);return shanten(a,[...p.melds,m])}));
  const yakuhai=m.kind!=='seq'&&valueTiles.has(m.t)||p.melds.some(m=>m.kind!=='seq'&&valueTiles.has(m.t))||[...valueTiles].some(t=>c[t]>=2);
  if(a<bestS&&(!s.rules.role||yakuhai||[...h,...p.melds.flatMap(tiles),...tiles(m)].every(t=>!edge(t)))){best=o;bestS=a}
 }return best
}
export function cpuStep(s){if(s.phase==='turn'){if(legalTsumo(s)&&!(s.difficulty==='easy'&&s.wall.length>20&&s.rng()<.18))return tsumo(s);const kan=kanChoices(s).find(k=>k.kind==='ankan');if(kan&&s.difficulty==='hard')return declareKan(s,kan);const d=cpuDiscard(s);return discard(s,d.t,d)}
 if(s.phase==='claim'){for(let i=0;i<4&&s.phase==='claim';i++)if(i!==s.pending.from&&!s.pending.choices[i])chooseClaim(s,i,cpuClaim(s,i))}return s}
export function assertState(s){
 const a=[...s.wall,...s.dead];for(const p of s.players){a.push(...p.hand,...p.melds.flatMap(tiles),...p.river.filter(r=>!r.called).map(r=>r.t))}
 // Chankan winning tile is transferred to the result, not to a river.
 if(s.phase==='result'&&s.pending?.chankan&&s.result.kind==='ロン')a.push(s.result.t);
 const c=counts(a);if(a.length!==136||c.some(n=>n!==4)||[34,35,36].some(t=>a.filter(x=>x===t).length!==1)||[4,13,22].some(t=>a.filter(x=>x===t).length!==3))throw Error('tile conservation '+a.length+' '+c.join(','));
 if(s.players.reduce((n,p)=>n+p.score,0)+s.sticks*1000!==100000)throw Error('point conservation');
 if(s.phase==='turn'){for(const p of s.players){const n=10-3*p.melds.length+(p.id===s.turn?1:0);if(p.hand.length!==n)throw Error('hand count '+p.id+' '+p.hand.length+' '+n)}}
 return true
}
