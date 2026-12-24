// ボド雀 v0.22 CPU版と同じ牌構成・20役判定。オンラインは秘密状態をサーバーだけで管理。
const NAMES=['雄大','松','もも','じゅり','ゆみ','けんすけ','トミー','ぶち','いーだー','もえ','りおな','えりぬ','舞','みおりん','リスト'];
const COLORS=['#e34444','#36a7c5','#ef87b5','#9861cb','#d9b52c','#38a064','#3064ce','#ed9136','#8c2748','#969696'];
const C=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9];
const TYPES=NAMES.map((_,i)=>({n:i,c:C[i]}));
const W=14;
const roles=[['独壇場',600,'同色9枚'],['フェアリー会',420,'ゆみ・もえ・りおな'],['雄大の右腕左腕',300,'雄大・けんすけ・トミー'],['イージーパンツの会',300,'松・ゆみ・ぶち'],['ゴリラ系女子',300,'じゅり・舞・もも'],['スキー旅行',300,'いーだー・えりぬ・自由'],['おしゃべりが過ぎる',300,'同色6枚＋別色3枚'],['サプライズパーティー',300,'親の最初の9枚で上がり成立'],['謎解き会',300,'もえ・えりぬ・別色自由'],['F&M',240,'雄大・もも・じゅり'],['師弟コンビ',240,'雄大・ゆみ・自由'],['デリカシーは大事',240,'松・ゆみ・自由'],['仲良しだね',240,'もも・みおりん・自由'],['相棒',180,'雄大・松・自由'],['サウナ旅行',180,'雄大・けんすけ・自由'],['なんだかんだお似合い',180,'もも・松・自由'],['エチゴリ',180,'もも・じゅり・自由'],['雄大沼',180,'雄大の実牌3枚＋別のリスト入り1組＋自由1組'],['ボドキャン',120,'異なる3色を各3枚'],['ボドゲ会',60,'異なる9色を各1枚']];
const patterns=[[1,[4,9,10]],[2,[0,5,6]],[3,[1,4,7]],[4,[3,12,2]],[5,[8,11]],[8,[9,11]],[9,[0,2,3]],[10,[0,4]],[11,[1,4]],[12,[2,13]],[13,[0,1]],[14,[0,5]],[15,[2,1]],[16,[2,3]]];
const copies=TYPES.map((t,i)=>i===W?1:i<6?9:3);
function nextSeat(i,steps,n){return (i-(steps%n)+n)%n}
function deck(){return copies.flatMap((k,t)=>Array(k).fill(t))}
function sortHand(a){return a.sort((a,b)=>TYPES[a].c-TYPES[b].c||TYPES[a].n-TYPES[b].n||a-b)}
const cache=new Map();
function evaluate(hand,initial=false){if(hand.length!==9)return null;let key=hand.slice().sort((a,b)=>a-b).join(',');let best;if(cache.has(key))best=cache.get(key);else{
  let real=hand.filter(t=>t!==W),w=9-real.length, counts=Array(9).fill(0);for(let t of real)counts[TYPES[t].c]++;
  let rank=-1,score=0,groups=null;function offer(i,g){let p=roles[i][1],named=i!==0&&i!==6&&i!==18&&i!==19;let old=rank!==0&&rank!==6&&rank!==18&&rank!==19;if(p>score||(p===score&&named&&!old)){rank=i;score=p;groups=g?.map(x=>x.tiles.slice())||null}}
  if(new Set(real.map(t=>TYPES[t].c)).size===real.length&&w<=copies[W])offer(19,null);
  // Every ordinary set contains at least two real tiles of a single colour.
  if(w<=copies[W]&&counts.every(x=>x===0||x>=2)){
    function walk(a,j,gs){if(!a.length){if(j||gs.length!==3)return;let cs=gs.map(g=>g.c),distinct=new Set(cs).size;
      if(distinct===1)offer(0,gs);if(distinct===2)offer(6,gs);if(distinct===3)offer(18,gs);
      for(let [i,ns] of patterns){if(ns.every(n=>gs.some(g=>g.n===n))){if(i===8&&!(cs.filter(c=>c===7).length===2&&cs.some(c=>c!==7)))continue;offer(i,gs)}}
      if(gs.some((g,i)=>g.n===0&&gs.some((h,k)=>k!==i&&h.w)))offer(17,gs);return;}
      let t=a[0],c=TYPES[t].c;for(let k=1;k<a.length;k++){if(TYPES[a[k]].c!==c)continue;let pair=[t,a[k]];
        function next(indices,ts,wild){let arr=a.filter((_,i)=>!indices.includes(i));let n=ts.every(v=>TYPES[v].n===TYPES[t].n)?TYPES[t].n:-1;walk(arr,j-wild,gs.concat({c,n,w:!!wild,tiles:wild?ts.concat(W):ts}))}
        if(j)next([0,k],pair,1);for(let l=k+1;l<a.length;l++)if(TYPES[a[l]].c===c)next([0,k,l],pair.concat(a[l]),0);
      }
    }walk(real,w,[]);
  }
  best=rank<0?null:{i:rank,name:roles[rank][0],score,groups};if(cache.size>80000)cache.clear();cache.set(key,best);
}return initial&&best&&best.score<=300?{...best,i:7,name:roles[7][0],score:300}:best}
function waits(h){if(h.length!==8)return [];let ct=Array(TYPES.length).fill(0);h.forEach(t=>ct[t]++);return TYPES.map((_,t)=>ct[t]<copies[t]?evaluate(h.concat(t)):null).map((r,t)=>r?{t,...r}:null).filter(Boolean)}
// Furiten: any current winning colour in one's own discards blocks ALL ron waits.
// List has its own colour; named roles still require the actual winning tile.
function isFuriten(p,winning=waits(p.h.length===9&&p.reach?p.h.slice(0,8):p.h)){
 if(p.furitenPassed)return true;
 const colors=new Set(winning.map(w=>TYPES[w.t].c));
 return p.d.some(d=>colors.has(TYPES[d.t].c));
}
function ronWin(p,t,furiten=true){
 if(!p.reach||p.h.length!==8||(furiten&&p.furitenPassed))return null;
 const winning=waits(p.h),actual=winning.find(w=>w.t===t);
 return actual&&(!furiten||!isFuriten(p,winning))?evaluate(p.h.concat(t)):null;
}

function choices(h){return h.map((_,i)=>waits(h.filter((_,j)=>i!==j)))}
function cpuChoice(h,visible=[]){let opts=choices(h),best=-Infinity,idx=0,counts=Array(TYPES.length).fill(0);h.concat(visible).forEach(t=>counts[t]++);for(let i=0;i<h.length;i++){let r=h.filter((_,j)=>j!==i),cs=Array(9).fill(0),ns=Array(15).fill(0),w=0;for(let t of r){if(t===W)w++;else{cs[TYPES[t].c]++;ns[TYPES[t].n]++}}let value=opts[i].length?500+opts[i].reduce((a,x)=>a+Math.max(0,copies[x.t]-counts[x.t])*(10+x.score/90),0):w*5+cs.reduce((s,n)=>s+Math.floor(n/3)*7+(n%3===2?4:n%3===1?0.5:0),0)+ns.reduce((s,n)=>s+Math.floor(n/3)*1.1+(n%3===2?.8:0),0)+new Set(r.filter(t=>t!==W).map(t=>TYPES[t].c)).size*.45;
 if(value>best){best=value;idx=i}}
 return {i:idx,ready:opts[idx].length>0};}

export const BODO_ID='bodojan', BODO_MAX=4;
// v0.41: each role retains its existing strength key; these are actual mahjong-style payouts.
// [child ron, dealer ron, other child's tsumo payment, dealer's payment, dealer tsumo all]
const POINT_TABLE={60:[1600,2400,400,800,800],120:[2600,3900,700,1300,1300],180:[3900,5800,1000,2000,2000],240:[5200,7700,1300,2600,2600],300:[8000,12000,2000,4000,4000],420:[12000,18000,3000,6000,6000],600:[16000,24000,4000,8000,8000]};
const START_POINTS=25000, RIICHI_POINTS=1000;
const initialPoints=state=>state?.scoreVersion===2?START_POINTS:1000;
const reachCost=state=>state?.scoreVersion===2?RIICHI_POINTS:10;
function winPayments({n,dealer,honba=0,scoreVersion},winner,score,from){
 const payments=Array(n).fill(0);
 if(scoreVersion!==2){
  if(from!==null)payments[from]=score;
  else for(let i=0;i<n;i++)if(i!==winner)payments[i]=score/(n-1);
  return payments;
 }
 const [childRon,dealerRon,childPay,dealerPay,all]=POINT_TABLE[score];
 const parent=winner===dealer;
 if(from!==null){payments[from]=(parent?dealerRon:childRon)+honba*300;return payments}
 if(n===4){for(let i=0;i<n;i++)if(i!==winner)payments[i]=(parent?all:i===dealer?dealerPay:childPay)+honba*100;return payments}
 // 2/3-player games retain the full four-player tsumo value (no tsumo loss).
 // Split it proportionately, in 100-point units, with the dealer paying double.
 const units=(parent?all*3:dealerPay+childPay*2)/100+honba*3;
 const seats=Array.from({length:n-1},(_,k)=>(winner-k-1+n)%n).map(i=>({i,weight:!parent&&i===dealer?2:1}));
 const weight=seats.reduce((a,x)=>a+x.weight,0);
 for(const x of seats){const share=units*x.weight/weight;x.units=Math.floor(share);x.rem=share-x.units}
 let remaining=units-seats.reduce((a,x)=>a+x.units,0);
 for(const x of seats.slice().sort((a,b)=>b.rem-a.rem))if(remaining>0){x.units++;remaining--}
 for(const x of seats)payments[x.i]=x.units*100;
 return payments;
}
function winAmount(state,winner,score,from){return winPayments(state,winner,score,from).reduce((a,v)=>a+v,0)}

// IDs of the eight sub-tiles. The chosen ID is a marker, not a tile drawn from the wall.
const DORA_TILES=Object.freeze([6,7,8,9,10,11,12,13]);
function doraCount(hand,dora,ronTile){
 return DORA_TILES.includes(dora)?hand.reduce((n,t)=>n+(t===dora),Number(ronTile===dora)):0;
}
function doraPayout(state,winner,score,from,hand,ronTile){
 const payments=winPayments(state,winner,score,from);
 const baseAmount=payments.reduce((a,v)=>a+v,0);
 const count=doraCount(hand,state.dora,from==null?null:ronTile);
 if(count){
  // Apply 10% per actual tile to the role payment, not honba or riichi deposits.
  const rolePayments=winPayments({...state,honba:0},winner,score,from);
  for(let i=0;i<payments.length;i++)payments[i]+=Math.round(rolePayments[i]*count/10);
 }
 const amount=payments.reduce((a,v)=>a+v,0);
 return {payments,amount,baseAmount,doraCount:count,doraBonus:amount-baseAmount};
}

// Shared CPU/server round progression. Scores are after ordinary win payments.
function endRoundPlan({n,length,moves,honba,dealer,scores,pot},winnerSeats,tenpai=[]){
 const draw=winnerSeats.length===0;
 const repeat=winnerSeats.includes(dealer)||(draw&&tenpai.includes(dealer));
 const last=length>0&&moves>=n*length-1;
 const top=Math.max(...scores);
 const nextMoves=moves+(repeat?0:1);
 const finishReason=scores.some(s=>s<=0)?'bust':length===0?'single':last&&repeat&&scores[dealer]===top?(draw?'tenpai-stop':'win-stop'):nextMoves>=n*length?'scheduled':'';
 // Final unclaimed riichi deposits go to the leader. Ties use the initial
 // dealer and normal counterclockwise turn order only for this award.
 let finalPot=null;
 if(finishReason&&pot>0){
  const first=(dealer+moves)%n;
  for(let k=0;k<n;k++){const i=(first-k+n)%n;if(scores[i]===top){finalPot={i,amount:pot};break}}
 }
 return {repeat,dealer:repeat?dealer:(dealer+n-1)%n,moves:nextMoves,honba:repeat||draw?(honba??0)+1:0,finished:!!finishReason,finishReason,finalPot};
}
export {NAMES,roles,deck,DORA_TILES,doraCount,doraPayout,evaluate,waits,sortHand,isFuriten,ronWin,endRoundPlan,winPayments,winAmount,POINT_TABLE,START_POINTS,RIICHI_POINTS,initialPoints,reachCost};
const SETUP_DEFAULT={length:1,multi:true,limit:15,furiten:false};
// Rooms started under v0.36 keep their original rule for the rest of the match.
const furitenEnabled=g=>g.settings.furiten??(g.phase!=='setup');
const RESERVE=20000, OPENING=4500, AUTO_TSUMOGIRI=850;
const player=(g,id)=>g.players.find(p=>p.id===id);
const randomIndex=n=>{const a=new Uint32Array(1);const max=2**32-2**32%n;do{crypto.getRandomValues(a)}while(a[0]>=max);return a[0]%n};
function secureShuffle(a){for(let i=a.length-1;i>0;i--){let j=randomIndex(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function validSettings(s){return !!s&&[0,1,2].includes(s.length)&&typeof s.multi==='boolean'&&[5,10,15,30,60,300].includes(s.limit)&&(s.furiten===undefined||typeof s.furiten==='boolean')}
export function createBodojan(members,hostId,now=Date.now()){
 if(members.length<2||members.length>BODO_MAX)throw Error('2〜4人専用');
 const g={hostId,scoreVersion:2,phase:'setup',stamp:0,phaseStart:now,deadline:null,players:members.map((m,i)=>({id:m.id,name:m.name,avatar:i,score:START_POINTS,h:[],d:[],reach:false,reserve:RESERVE})),settings:{...SETUP_DEFAULT,seats:BODO_MAX},dealer:0,turn:0,moves:0,honba:0,roundHonba:0,roundMoves:0,serial:0,pot:0,wall:[],last:null,initialDealer:false,result:null,finished:false,ron:null};
 resizeCpuSeats(g,BODO_MAX);return g;
}
function resizeCpuSeats(g,seats){
 const people=g.players.filter(p=>!p.cpu),target=seats??g.players.length;
 if(!Number.isInteger(target)||target<people.length||target>BODO_MAX)return false;
 const bots=g.players.filter(p=>p.cpu).slice(0,target-people.length),used=new Set(people.concat(bots).map(p=>p.avatar));
 while(people.length+bots.length<target){
  const number=bots.length+1,available=NAMES.map((_,i)=>i).filter(i=>i!==W&&!used.has(i));
  const avatar=available[randomIndex(available.length)];used.add(avatar);
  bots.push({id:'cpu:'+number,cpu:true,name:'CPU '+number,avatar,score:initialPoints(g),h:[],d:[],reach:false,reserve:RESERVE});
 }
 g.players=people.concat(bots);return true;
}
const BODO_CVS=['ichika','kiho','yudai','momo','juri'];
// Presentation-only: reserve all active human voices before assigning CPU voices.
function assignCpuCVs(g){
 const humanVoices=new Set(g.players.filter(p=>!p.cpu).map(p=>p.cv||'ichika'));
 const voices=secureShuffle(BODO_CVS.filter(id=>id!=='juri'&&!humanVoices.has(id)));
 g.players.filter(p=>p.cpu).forEach((p,i)=>{p.cv=voices[i]});
}
function stage(g,phase,now,delay=null){g.phase=phase;g.stamp++;g.phaseStart=now;g.deadline=delay===null?null:now+delay}
function opening(g,now){
 g.serial++;g.roundMoves=g.moves;g.roundHonba=g.honba??0;g.turn=g.dealer;g.wall=secureShuffle(deck());g.dora=g.scoreVersion===2?DORA_TILES[randomIndex(DORA_TILES.length)]:null;g.last=null;g.result=null;g.ron=null;g.initialDealer=true;
 for(const p of g.players){p.h=g.wall.splice(0,8);p.d=[];p.reach=false;p.furitenPassed=false;p.first=true;p.initial=waits(p.h).length>0;p.drawn=false;p.reserve=g.settings.limit>=60?0:RESERVE}
 g.players[g.dealer].h.push(g.wall.pop());g.players[g.dealer].drawn=true;
 stage(g,'opening',now,OPENING);
}
function ownWin(g,i){const p=g.players[i];if(p.h.length!==9)return null;const initial=g.initialDealer&&i===g.dealer;return initial||p.reach||(p.first&&p.initial)?evaluate(p.h,initial):null}
// An authoritative short turn after riichi, including when the human socket is offline.
function autoTsumogiri(g,i){const p=g.players[i];return p.reach&&p.h.length===9&&!ownWin(g,i)}
function turn(g,now){const p=g.players[g.turn];stage(g,'turn',now,p.cpu?750:autoTsumogiri(g,g.turn)?AUTO_TSUMOGIRI:g.settings.limit*1000+p.reserve)}
function charge(g,p,now){p.reserve=Math.max(0,p.reserve-Math.max(0,now-g.phaseStart-g.settings.limit*1000))}
function skipToDraw(g,from,now,delay=350){
 g.ron=null;
 if(!g.wall.length){settle(g,[],null,null,now);return}
 g.turn=nextSeat(from,1,g.players.length);stage(g,'draw',now,delay);
}
function settle(g,wins,from,t,now){
 const before=g.players.map(p=>p.score),n=g.players.length;
 g.roundMoves=g.moves;g.roundHonba=g.honba??0;
 const roundDealer=g.dealer,winPot=wins.length?g.pot:0;
 wins=wins.map(w=>{const {payments,...payout}=doraPayout({...g,n},w.i,w.r.score,from,g.players[w.i].h,t);payments.forEach((v,i)=>g.players[i].score-=v);g.players[w.i].score+=payout.amount;return {...w,...payout}});
 if(wins.length){g.players[wins[0].i].score+=g.pot;g.pot=0}
 const tenpai=wins.length?[]:g.players.flatMap((p,i)=>waits(p.h).length?[i]:[]);
 const plan=endRoundPlan({n,length:g.settings.length,moves:g.moves,honba:g.honba,dealer:g.dealer,scores:g.players.map(p=>p.score),pot:g.pot},wins.map(w=>w.i),tenpai);
 const {repeat,finishReason,finalPot}=plan;
 g.dealer=plan.dealer;g.moves=plan.moves;g.honba=plan.honba;g.finished=plan.finished;
 if(finalPot){g.players[finalPot.i].score+=finalPot.amount;g.pot=0}
 g.result={wins:wins.map(w=>({i:w.i,r:w.r,amount:w.amount,baseAmount:w.baseAmount,doraCount:w.doraCount,doraBonus:w.doraBonus,hand:g.players[w.i].h.slice()})),from,t,before,tenpai,repeat,finishReason,finalPot,roundDealer,winPot,word:!wins.length?'流局':from===null?'ツモ！':wins.length===3?'トリプルロン！':wins.length===2?'ダブロン！':'ロン！'};
 g.ron=null;stage(g,'result',now);
 // Do not let even the host jump over the shared win reveal.
 g.resultReadyAt=now+(!wins.length?1200:(wins.some(w=>w.r.score===600)?3100:2500)+(from===null?0:1000)+2400)+1000;
}
function finishRon(g,now){
 const ron=g.ron;if(!ron)return;
 let wins=ron.offers.filter(o=>o.answer===true).map(o=>({i:o.i,r:o.r}));
 if(wins.length){if(!g.settings.multi)wins=wins.slice(0,1);settle(g,wins,ron.from,ron.t,now)}
 else skipToDraw(g,ron.from,now);
}
function updateRonDeadline(g){
 const open=g.ron.offers.filter(o=>o.answer===null);
 g.deadline=open.length?Math.min(...open.map(o=>o.deadline)):null;
}
function drop(g,idx,reach,now){
 const n=g.players.length,i=g.turn,p=g.players[i];
 if(!Number.isInteger(idx)||idx<0||idx>=p.h.length||p.h.length!==9||typeof reach!=='boolean'||(p.reach&&idx!==8))return false;
 if(reach&&(p.reach||p.score<reachCost(g)||!waits(p.h.filter((_,j)=>j!==idx)).length))return false;
 if(!autoTsumogiri(g,i))charge(g,p,now);const t=p.h.splice(idx,1)[0];sortHand(p.h);p.drawn=false;p.first=false;g.initialDealer=false;
 if(reach){p.score-=reachCost(g);g.pot+=reachCost(g);p.reach=true}
 p.d.push({t,riichi:reach});g.last={i,t,riichi:reach};
 const offers=[];
 for(let j=1;j<n;j++){const k=nextSeat(i,j,n),q=g.players[k];const r=ronWin(q,t,furitenEnabled(g));if(r)offers.push({i:k,r,answer:null,deadline:null})}
 if(offers.length){g.ron={from:i,t,offers};stage(g,'resolve',now,reach?1800:350)}
 else skipToDraw(g,i,now,reach?1800:650);
 return true;
}
// Advance only authoritative time-driven stages. DO alarms call this at the
// earliest deadline, including the independent ron response deadlines.
export function advanceBodojan(g,now=Date.now()){
 if(!g||g.deadline===null||now<g.deadline)return false;
 if(g.phase==='opening'){for(const p of g.players)p.h=sortHand(p.h.slice(0,8)).concat(p.h.slice(8));turn(g,now);return true}
 if(g.phase==='draw'){const p=g.players[g.turn];p.h.push(g.wall.pop());p.drawn=true;turn(g,now);return true}
 if(g.phase==='turn'){
  const i=g.turn,p=g.players[i];
  if(!p.cpu)return drop(g,8,false,now);
  const r=ownWin(g,i);if(r){settle(g,[{i,r}],null,null,now);return true}
  const choice=p.reach?{i:8,ready:false}:cpuChoice(p.h,g.players.flatMap(q=>q.d.map(d=>d.t)));
  return drop(g,choice.i,choice.ready&&!p.reach&&p.score>=reachCost(g),now);
 }
 if(g.phase==='resolve'){
  stage(g,'ron',now);
  for(const o of g.ron.offers){const p=g.players[o.i];if(p.cpu)o.answer=true;else o.deadline=now+g.settings.limit*1000+p.reserve}
  if(g.ron.offers.every(o=>o.answer!==null))finishRon(g,now);else updateRonDeadline(g);
  return true;
 }
 if(g.phase==='ron'){
  for(const o of g.ron.offers)if(o.answer===null&&now>=o.deadline){o.answer=false;if(furitenEnabled(g))g.players[o.i].furitenPassed=true;charge(g,g.players[o.i],o.deadline)}
  if(g.ron.offers.every(o=>o.answer!==null))finishRon(g,now);else updateRonDeadline(g);
  return true;
 }
 return false;
}
export function bodojanAction(g,id,data,now=Date.now(),allConnected=true){
 if(!g||!data||typeof data!=='object')return false;
 const p=player(g,id);if(!p||p.cpu)return false;
 if(data.stamp!==g.stamp)return false;
 if(g.phase==='setup'){
  if(data.action==='cv'&&BODO_CVS.includes(data.cv)){p.cv=data.cv;return true}
  if(data.action==='avatar'||data.action==='cpu-avatar'){
   const target=data.action==='avatar'?p:(id===g.hostId?player(g,data.cpuId):null);
   if(!target||(data.action==='cpu-avatar'&&!target.cpu)||!Number.isInteger(data.avatar)||data.avatar<0||data.avatar>=NAMES.length)return false;
   const displaced=g.players.find(q=>q!==target&&q.avatar===data.avatar);
   if(displaced&&!displaced.cpu)return false;
   target.avatar=data.avatar;
   if(displaced){const available=NAMES.map((_,i)=>i).filter(i=>i!==W&&!g.players.some(q=>q!==displaced&&q.avatar===i));displaced.avatar=available[randomIndex(available.length)]}
   return true;
  }
  if(data.action==='settings'&&id===g.hostId&&validSettings(data.settings)){
   const seats=data.settings.seats??g.players.length;
   if(!resizeCpuSeats(g,seats))return false;
   g.settings={length:data.settings.length,multi:data.settings.multi,limit:data.settings.limit,furiten:data.settings.furiten??g.settings.furiten??false,seats};return true;
  }
  if(data.action==='begin'&&id===g.hostId&&allConnected){g.settings.furiten=furitenEnabled(g);g.dealer=randomIndex(g.players.length);assignCpuCVs(g);opening(g,now);return true}
  return false;
 }
 // Replay is a new match in the existing room, not a continuation of its scores.
 // Keep the stamp monotonic so delayed messages from the previous match cannot apply.
 if(g.phase==='end'&&data.action==='rematch'&&g.finished&&id===g.hostId&&allConnected){
  Object.assign(g,{scoreVersion:2,dealer:randomIndex(g.players.length),moves:0,honba:0,roundHonba:0,roundMoves:0,serial:0,pot:0,finished:false,resultReadyAt:null});
  for(const q of g.players)q.score=START_POINTS;
  assignCpuCVs(g);opening(g,now);return true;
 }
 if(g.deadline!==null&&now>=g.deadline)return false;
 if(g.phase==='turn'&&g.players[g.turn].id===id){
  if(data.action==='discard')return drop(g,data.index,data.reach,now);
  if(data.action==='tsumo'){const r=ownWin(g,g.turn);if(!r)return false;charge(g,p,now);settle(g,[{i:g.turn,r}],null,null,now);return true}
 }
 if(g.phase==='ron'&&data.action==='ron'&&typeof data.accept==='boolean'){
  const o=g.ron.offers.find(o=>g.players[o.i].id===id&&o.answer===null);if(!o||now>=o.deadline)return false;
  o.answer=data.accept;if(furitenEnabled(g)&&!data.accept)p.furitenPassed=true;charge(g,p,now);
  if(g.ron.offers.every(o=>o.answer!==null))finishRon(g,now);else updateRonDeadline(g);return true;
 }
 if(g.phase==='result'&&data.action==='next'&&id===g.hostId&&now>=g.resultReadyAt){if(g.finished)stage(g,'end',now);else opening(g,now);return true}
 return false;
}
// Only the viewer's hand and publicly revealed winning hands leave the server.
export function bodojanView(g,id,now=Date.now()){
 if(!g)return null;const i=g.players.findIndex(p=>p.id===id);if(i<0)return null;
 const p=g.players[i],offer=g.phase==='ron'?g.ron.offers.find(o=>o.i===i&&o.answer===null):null;
 const mine=g.phase==='turn'&&g.turn===i,won=new Map((g.result?.wins||[]).map(w=>[w.i,w.hand]));
 const myWin=mine?ownWin(g,i):null;
 const clock=mine&&!autoTsumogiri(g,i)?{start:g.phaseStart,deadline:g.deadline,reserve:p.reserve}:offer?{start:g.phaseStart,deadline:offer.deadline,reserve:p.reserve}:null;
 return {rematchSupported:true,phase:g.phase,stamp:g.stamp,phaseStart:g.phaseStart,serverNow:now,deadline:g.phase==='opening'||g.phase==='draw'?g.deadline:null,
  scoreVersion:g.scoreVersion??1,settings:{...g.settings,furiten:furitenEnabled(g)},dealer:g.dealer,turn:g.turn,moves:g.moves,honba:g.honba??0,roundHonba:g.roundHonba??0,roundMoves:g.roundMoves,serial:g.serial,dora:g.dora??null,pot:g.pot,wallCount:g.wall.length,initialDealer:g.initialDealer,finished:g.finished,last:g.last?{...g.last}:null,
  players:g.players.map((q,j)=>({id:q.id,name:q.name,cpu:!!q.cpu,avatar:q.avatar,cv:q.cv||'ichika',score:q.score,count:q.h.length,d:q.d.map(x=>({...x})),reach:q.reach,drawn:q.drawn, ...(j===i?{hand:q.h.slice(),first:!!q.first,initial:!!q.initial}:won.has(j)?{hand:won.get(j).slice()}: {})})),
  myReserve:p.reserve,myFuritenPassed:furitenEnabled(g)&&!!p.furitenPassed,myClock:clock,myWin,myRon:offer?offer.r:null,result:g.result?{wins:g.result.wins.map(({i,r,amount,baseAmount,doraCount,doraBonus})=>({i,r,amount,baseAmount,doraCount,doraBonus})),from:g.result.from,t:g.result.t,before:g.result.before.slice(),word:g.result.word,roundDealer:g.result.roundDealer,winPot:g.result.winPot,tenpai:g.result.tenpai?.slice(),repeat:g.result.repeat,finishReason:g.result.finishReason,finalPot:g.result.finalPot?{...g.result.finalPot}:null}:null,resultReadyAt:g.resultReadyAt||null};
}
