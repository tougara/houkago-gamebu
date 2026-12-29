// ボド雀 v0.22 CPU版と同じ牌構成・20役判定。オンラインは秘密状態をサーバーだけで管理。
const NAMES=['雄大','松','もも','じゅり','ゆみ','けんすけ','トミー','ぶち','いーだー','もえ','りおな','えりぬ','舞','みおりん','リスト'];
const COLORS=['#e34444','#36a7c5','#ef87b5','#9861cb','#d9b52c','#38a064','#3064ce','#ed9136','#8c2748','#969696'];
const C=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9];
const TYPES=NAMES.map((_,i)=>({n:i,c:C[i]}));
const W=14;
// Player avatar IDs are independent from the physical deck (15/16 are Plus-only).
const BASE_AVATARS=Object.freeze([...NAMES.map((_,i)=>i),17,18]);
const validBaseAvatar=i=>Number.isInteger(i)&&BASE_AVATARS.includes(i);
// Older cached clients cannot render IDs 17/18. Keep a brand-new room's auto
// CPU roster in the legacy pool until a player explicitly selects an animal.
const baseRandomAvatars=g=>g.players.some(p=>p.avatar>=17)?BASE_AVATARS:BASE_AVATARS.filter(i=>i<17);
const GIRLS=new Set([2,3,4,9,10,11,12,13]);
const roles=[['独壇場',600,'同色9枚'],['フェアリー会',420,'ゆみ・もえ・りおな'],['雄大の右腕左腕',300,'雄大・けんすけ・トミー'],['イージーパンツの会',300,'松・ゆみ・ぶち'],['ゴリラ系女子',300,'じゅり・舞・もも'],['スキー旅行',300,'いーだー・えりぬ・自由'],['おしゃべりが過ぎる',300,'同色6枚＋別色3枚'],['サプライズパーティー',300,'親の最初の9枚で上がり成立'],['謎解き会',300,'もえ・えりぬ・別色自由'],['両手にゴリラ',240,'雄大・もも・じゅり'],['師弟コンビ',240,'雄大・ゆみ・自由'],['デリカシーは大事',240,'松・ゆみ・自由'],['仲良しだね',240,'もも・みおりん・自由'],['相棒',180,'雄大・松・自由'],['サウナ旅行',180,'雄大・けんすけ・自由'],['なんだかんだお似合い',180,'もも・松・自由'],['エチケットゴリラ',180,'もも・じゅり・自由'],['雄大沼',180,'雄大の実牌3枚＋別のリスト入り1組＋自由1組'],['ボドキャン',120,'異なる3色を各3枚'],['ボドゲ会',60,'異なる9色を各1枚'],['レアボドゲ会',420,'異なるサブ3種類を実牌3枚ずつ'],['意外な仲間たち',180,'メイン1種類＋異なるサブ2種類を実牌3枚ずつ'],['女子会',240,'指定女子8人から異なる3種類を実牌3枚ずつ']];
const patterns=[[1,[4,9,10]],[2,[0,5,6]],[3,[1,4,7]],[4,[3,12,2]],[5,[8,11]],[8,[9,11]],[9,[0,2,3]],[10,[0,4]],[11,[1,4]],[12,[2,13]],[13,[0,1]],[14,[0,5]],[15,[2,1]],[16,[2,3]]];
const copies=TYPES.map((t,i)=>i===W?1:i<6?9:3);
function nextSeat(i,steps,n){return (i-(steps%n)+n)%n}
function deck(){return copies.flatMap((k,t)=>Array(k).fill(t))}
function sortHand(a){return a.sort((a,b)=>TYPES[a].c-TYPES[b].c||TYPES[a].n-TYPES[b].n||a-b)}
const cache=new Map();
const roleRulesFor=g=>g.roleRules??1;
function evaluate(hand,initial=false,collect=null,roleRules=3){if(hand.length!==9)return null;let key=roleRules+':'+hand.slice().sort((a,b)=>a-b).join(',');let best;if(!collect&&cache.has(key))best=cache.get(key);else{
  let real=hand.filter(t=>t!==W),w=9-real.length, counts=Array(9).fill(0);for(let t of real)counts[TYPES[t].c]++;
  let rank=-1,score=0,groups=null;function offer(i,g){if(collect)collect.add(i);let p=roles[i][1],named=i!==0&&i!==6&&i!==18&&i!==19;let old=rank!==0&&rank!==6&&rank!==18&&rank!==19;if(p>score||(p===score&&named&&!old)){rank=i;score=p;groups=g?.map(x=>x.tiles.slice())||null}}
  if(new Set(real.map(t=>TYPES[t].c)).size===real.length&&w<=copies[W])offer(19,null);
  // Every ordinary set contains at least two real tiles of a single colour.
  if(w<=copies[W]&&counts.every(x=>x===0||x>=2)){
    function walk(a,j,gs){if(!a.length){if(j||gs.length!==3)return;let cs=gs.map(g=>g.c),distinct=new Set(cs).size;
      if(distinct===1)offer(0,gs);if(distinct===2)offer(6,gs);if(distinct===3)offer(18,gs);
      for(let [i,ns] of patterns){if(ns.every(n=>gs.some(g=>g.n===n))){if(i===8&&!(cs.filter(c=>c===7).length===2&&cs.some(c=>c!==7)))continue;offer(i,gs)}}
      if(gs.some((g,i)=>g.n===0&&gs.some((h,k)=>k!==i&&h.w)))offer(17,gs);
      if(roleRules>=2&&gs.every(g=>g.n>=0&&!g.w)&&new Set(gs.map(g=>g.n)).size===3){
       const subs=gs.filter(g=>g.n>=6&&g.n<W).length;
       if(subs===3)offer(20,gs);else if(subs===2)offer(21,gs);
       if(gs.every(g=>GIRLS.has(g.n)))offer(22,gs);
      }return;}
      let t=a[0],c=TYPES[t].c;for(let k=1;k<a.length;k++){if(TYPES[a[k]].c!==c)continue;let pair=[t,a[k]];
        function next(indices,ts,wild){let arr=a.filter((_,i)=>!indices.includes(i));let n=ts.every(v=>TYPES[v].n===TYPES[t].n)?TYPES[t].n:-1;walk(arr,j-wild,gs.concat({c,n,w:!!wild,tiles:wild?ts.concat(W):ts}))}
        if(j)next([0,k],pair,1);for(let l=k+1;l<a.length;l++)if(TYPES[a[l]].c===c)next([0,k,l],pair.concat(a[l]),0);
      }
    }walk(real,w,[]);
  }
  best=rank<0?null:{i:rank,name:roles[rank][0],score,groups};if(!collect){if(cache.size>80000)cache.clear();cache.set(key,best)}
}if(collect&&initial&&best)collect.add(7);return initial&&best&&best.score<=300?{...best,i:7,name:roles[7][0],score:300}:best}
// Collect only on a confirmed win. The normal cached evaluator and its
// highest-role tie-break are unchanged; all offered roles across legal
// groupings are reference-only and are never fed into payout or CPU choice.
function secondaryRoleIds(hand,initial=false,primary=null,roleRules=3){
 const eligible=new Set(),best=evaluate(hand,initial,eligible,roleRules);
 return best?[...eligible].filter(i=>i!==(primary??best.i)).sort((a,b)=>roles[b][1]-roles[a][1]||a-b):[];
}
function waits(h,roleRules=3){if(h.length!==8)return [];let ct=Array(TYPES.length).fill(0);h.forEach(t=>ct[t]++);return TYPES.map((_,t)=>ct[t]<copies[t]?evaluate(h.concat(t),false,null,roleRules):null).map((r,t)=>r?{t,...r}:null).filter(Boolean)}
// Furiten: any current winning colour in one's own discards blocks ALL ron waits.
// List has its own colour; named roles still require the actual winning tile.
function isFuriten(p,winning=waits(p.h.length===9&&p.reach?p.h.slice(0,8):p.h)){
 if(p.furitenPassed)return true;
 const colors=new Set(winning.map(w=>TYPES[w.t].c));
 return p.d.some(d=>colors.has(TYPES[d.t].c));
}
function ronWin(p,t,furiten=true,roleRules=3){
 if(!p.reach||p.h.length!==8||(furiten&&p.furitenPassed))return null;
 const winning=waits(p.h,roleRules),actual=winning.find(w=>w.t===t);
 return actual&&(!furiten||!isFuriten(p,winning))?evaluate(p.h.concat(t),false,null,roleRules):null;
}

function choices(h,roleRules=3){return h.map((_,i)=>waits(h.filter((_,j)=>i!==j),roleRules))}
const CPU_DIFFICULTIES=[['easy','やさしい'],['normal','ふつう'],['hard','むずかしい']];
const normalizeCpuDifficulty=v=>CPU_DIFFICULTIES.some(([id])=>id===v)?v:'normal';
// Non-ready hard CPU evaluates all legal colour shapes and the number of still
// unseen tiles that advance the closest feasible shapes. Only public discards
// and this CPU's own hand enter these calculations (never another hand or wall).
const cpuColourTargets=(()=>{const out=[{target:Array(9).fill(1),bonus:0}];for(let a=0;a<9;a++)for(let b=a;b<9;b++)for(let c=b;c<9;c++){const target=Array(9).fill(0);for(const k of [a,b,c])target[k]+=3;out.push({target,bonus:a===c?6:a===b||b===c?3:1})}return out})();
function cpuAdvancedShape(cs,w,left,wildLeft,roleRules=1){
 let closest=Infinity,outs=0,bonus=0;
 for(const {target,bonus:weight} of cpuColourTargets){let missing=0,shortfall=0,mask=0;for(let c=0;c<9;c++){const need=Math.max(0,target[c]-cs[c]);missing+=need;shortfall+=Math.max(0,need-left[c]);if(need)mask|=1<<c}
  if(shortfall>w+wildLeft)continue;
  // Rule 3: do not let the easy nine-colour shape eclipse valuable triple sets.
  const d=Math.max(0,missing-w)+(roleRules>=3&&weight===0?2.15:0);
  if(d<closest){closest=d;outs=mask;bonus=weight}else if(d===closest){outs|=mask;bonus=Math.max(bonus,weight)}
 }
 if(!Number.isFinite(closest))return -5000;
 const advances=left.reduce((n,k,c)=>n+((outs&(1<<c))?k:0),wildLeft);
 return 420-closest*100+advances*1.1+bonus*(roleRules>=2?16:1);
}
// Easy CPU deliberately passes some legal wins; actual human wins and
// ordinary/hard CPUs are untouched. With three remaining draws per seat,
// gradually allow more wins so a missed opportunity need not drag out a hand.
// A reached CPU just has to check its draw; other CPUs occasionally think longer.
function cpuThinkDelay(reached=false,rng=Math.random){
 if(reached)return 750+Math.floor(rng()*200);
 return rng()<0.15?1600+Math.floor(rng()*550):1050+Math.floor(rng()*400);
}
function cpuAcceptWin(level,kind,remaining,seats,rng=Math.random,lateBoost=false){
 if(level!=='easy')return true;
 const late=remaining<=seats*3;
 return rng()<(kind==='ron'?(late?(lateBoost?0.75:0.50):0.25):(late?(lateBoost?0.80:0.45):0.20));
}
// Exact real-character targets: retain scarce triples only if visible tiles leave them attainable.
const cpuHighTargets=(()=>{
 const out=[];for(let a=0;a<W;a++)for(let b=a+1;b<W;b++)for(let c=b+1;c<W;c++){
  const ns=[a,b,c],subs=ns.filter(n=>n>=6).length;
  let score=subs===3?420:subs===2?180:0;if(ns.every(n=>GIRLS.has(n)))score=Math.max(score,240);
  const colors=new Set(ns.map(n=>C[n])).size;score=Math.max(score,colors===1?600:colors===2?300:120);
  for(const [i,required] of patterns)if(required.every(n=>ns.includes(n))&&(i!==8||colors===2))score=Math.max(score,roles[i][1]);
  if(score>=180)out.push({ns,score});
 }return out;
})();
function cpuHighRolePotential(held,seen){
 let best=0;for(const {ns,score} of cpuHighTargets){let missing=0;for(const t of ns){
  const need=Math.max(0,3-held[t]);if(need>copies[t]-seen[t]){missing=99;break}missing+=need;
 }
 if(missing<=4)best=Math.max(best,(POINT_TABLE[score][0]/1600)*Math.max(0,5-missing)*4);
 }return best;
}
function cpuChoice(h,visible=[],difficulty='normal',info={}){
 difficulty=normalizeCpuDifficulty(difficulty);const roleRules=info.roleRules??3;const opts=choices(h,roleRules),counts=Array(TYPES.length).fill(0),rows=[];
 h.concat(visible).forEach(t=>counts[t]++);
 const leftByColor=Array(9).fill(0);if(difficulty==='hard')for(let t=0;t<W;t++)leftByColor[TYPES[t].c]+=Math.max(0,copies[t]-counts[t]);
 const wildLeft=Math.max(0,copies[W]-counts[W]);
 for(let i=0;i<h.length;i++){
  const r=h.filter((_,j)=>j!==i),cs=Array(9).fill(0),ns=Array(15).fill(0);let w=0;
  for(const t of r){if(t===W)w++;else{cs[TYPES[t].c]++;ns[TYPES[t].n]++}}
  // The old CPU stays exactly the same at normal difficulty.
  const value=opts[i].length?500+opts[i].reduce((a,x)=>a+Math.max(0,copies[x.t]-counts[x.t])*(10+x.score/90),0):w*5+cs.reduce((s,n)=>s+Math.floor(n/3)*7+(n%3===2?4:n%3===1?0.5:0),0)+ns.reduce((s,n)=>s+Math.floor(n/3)*1.1+(n%3===2?.8:0),0)+new Set(r.filter(t=>t!==W).map(t=>TYPES[t].c)).size*.45;
  let advanced=value;
  if(difficulty==='hard'){
   const live=opts[i].reduce((a,x)=>a+Math.max(0,copies[x.t]-counts[x.t]),0);
   // A furiten hand can win by tsumo but not ron. Use the prospective
   // discard and past own discards, and regard a known furiten colour of a
   // reached opponent as safe only with the optional furiten rule enabled.
   const waitColors=new Set(opts[i].map(x=>TYPES[x.t].c)),color=TYPES[h[i]].c;
   const blocked=info.furiten&&(waitColors.has(color)||(info.ownDiscards||[]).some(t=>waitColors.has(TYPES[t].c)));
   const safe=info.furiten?(info.reachedRivers||[]).reduce((n,river)=>n+(river.some(t=>TYPES[t].c===color)?1:0),0):0;
   advanced=live?1000+live*(blocked?9:20)+opts[i].reduce((n,x)=>n+Math.max(0,copies[x.t]-counts[x.t])*x.score/100,0)+safe*6:cpuAdvancedShape(cs,w,leftByColor,wildLeft,roleRules)+safe*9+Math.min(value,50)/10;
   if(roleRules>=2){
    if(live){
     const weighted=opts[i].reduce((n,x)=>n+Math.max(0,copies[x.t]-counts[x.t])*(POINT_TABLE[x.score][0]/1600),0);
     // Diminishing draw-count bonus preserves a usable wait, while paying attention to the score.
     advanced=1000+Math.sqrt(live)*32+(weighted/live)*32+Math.sqrt(weighted)*18-(blocked?45:0)+safe*6;
    }else{
     advanced+=cpuHighRolePotential(ns,counts);
    }
   }
  }
  rows.push({i,ready:opts[i].length>0,value,advanced});
 }
 let best=rows.reduce((a,b)=>(difficulty==='hard'?b.advanced>a.advanced:b.value>a.value)?b:a);
 if(difficulty==='easy'){
  // Choose a sensible but less optimized
  // discard, occasionally missing a ready shape instead of cheating/lowering
  // the human's score. Randomize only among distinct visible candidates.
  const rng=info.rng||Math.random,distinct=rows.filter((q,i)=>rows.findIndex(x=>h[x.i]===h[q.i])===i);
  const near=distinct.filter(q=>best.ready?(q.ready||q.value>=12):q.value>=best.value-5);
  if(near.length>1&&rng()<.55){const alternatives=near.filter(q=>q.i!==best.i);if(alternatives.length)best=alternatives[Math.min(alternatives.length-1,Math.floor(rng()*alternatives.length))]}
 }
 return {i:best.i,ready:best.ready};
}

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
function endRoundPlan({n,length,moves,honba,dealer,scores,pot,negativeBust=true},winnerSeats,tenpai=[]){
 const draw=winnerSeats.length===0;
 const repeat=winnerSeats.includes(dealer)||(draw&&tenpai.includes(dealer));
 const last=length>0&&moves>=n*length-1;
 const top=Math.max(...scores);
 const nextMoves=moves+(repeat?0:1);
 const finishReason=scores.some(s=>negativeBust?s<0:s<=0)?'bust':length===0?'single':last&&repeat&&scores[dealer]===top?(draw?'tenpai-stop':'win-stop'):nextMoves>=n*length?'scheduled':'';
 // Final unclaimed riichi deposits go to the leader. Ties use the initial
 // dealer and normal counterclockwise turn order only for this award.
 let finalPot=null;
 if(finishReason&&pot>0){
  const first=(dealer+moves)%n;
  for(let k=0;k<n;k++){const i=(first-k+n)%n;if(scores[i]===top){finalPot={i,amount:pot};break}}
 }
 return {repeat,dealer:repeat?dealer:(dealer+n-1)%n,moves:nextMoves,honba:repeat||draw?(honba??0)+1:0,finished:!!finishReason,finishReason,finalPot};
}
export {NAMES,roles,deck,cpuChoice,normalizeCpuDifficulty,secondaryRoleIds,DORA_TILES,doraCount,doraPayout,evaluate,waits,sortHand,isFuriten,ronWin,endRoundPlan,winPayments,winAmount,POINT_TABLE,START_POINTS,RIICHI_POINTS,initialPoints,reachCost};
const SETUP_DEFAULT={length:1,multi:true,limit:300,furiten:false,cpuDifficulty:"normal"};
// Rooms started under v0.36 keep their original rule for the rest of the match.
const furitenEnabled=g=>g.settings.furiten??(g.phase!=='setup');
const RESERVE=20000, OPENING=4500, AUTO_TSUMOGIRI=850;
const player=(g,id)=>g.players.find(p=>p.id===id);
const randomIndex=n=>{const a=new Uint32Array(1);const max=2**32-2**32%n;do{crypto.getRandomValues(a)}while(a[0]>=max);return a[0]%n};
function secureShuffle(a){for(let i=a.length-1;i>0;i--){let j=randomIndex(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function validSettings(s){return !!s&&[0,1,2].includes(s.length)&&typeof s.multi==='boolean'&&[5,10,15,30,60,300].includes(s.limit)&&(s.furiten===undefined||typeof s.furiten==='boolean')&&(s.cpuDifficulty===undefined||CPU_DIFFICULTIES.some(([id])=>s.cpuDifficulty===id))}
export function createBodojan(members,hostId,now=Date.now()){
 if(members.length<2||members.length>BODO_MAX)throw Error('2〜4人専用');
 const g={hostId,scoreVersion:2,roleRules:3,negativeBust:true,phase:'setup',stamp:0,phaseStart:now,deadline:null,players:members.map((m,i)=>({id:m.id,name:m.name,avatar:i,score:START_POINTS,h:[],d:[],reach:false,reserve:RESERVE})),settings:{...SETUP_DEFAULT,seats:BODO_MAX},dealer:0,turn:0,moves:0,honba:0,roundHonba:0,roundMoves:0,serial:0,pot:0,wall:[],last:null,initialDealer:false,result:null,finished:false,ron:null};
 resizeCpuSeats(g,BODO_MAX);return g;
}
function resizeCpuSeats(g,seats){
 const people=g.players.filter(p=>!p.cpu),target=seats??g.players.length;
 if(!Number.isInteger(target)||target<people.length||target>BODO_MAX)return false;
 const bots=g.players.filter(p=>p.cpu).slice(0,target-people.length),used=new Set(people.concat(bots).map(p=>p.avatar));
 while(people.length+bots.length<target){
  let number=1;while(bots.some(p=>p.id==='cpu:'+number))number++;const available=baseRandomAvatars(g).filter(i=>i!==W&&!used.has(i));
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
function refreshCpuCVs(g){
 const available=BODO_CVS.filter(v=>v!=='juri'&&!g.players.some(p=>!p.cpu&&p.cv===v)),used=new Set(),pending=[];
 for(const p of g.players.filter(p=>p.cpu)){if(available.includes(p.cv)&&!used.has(p.cv))used.add(p.cv);else pending.push(p)}
 for(const p of pending){p.cv=available.find(v=>!used.has(v))||available[0]||'ichika';used.add(p.cv)}
}
function stage(g,phase,now,delay=null){g.phase=phase;g.stamp++;g.phaseStart=now;g.deadline=delay===null?null:now+delay}
function startAchievementMatch(g){
 const id=Array.from(crypto.getRandomValues(new Uint32Array(4))).map(x=>x.toString(16).padStart(8,'0')).join('');
 g.achievement={id:'online:'+id,players:g.players.map(()=>({wins:0,pons:0,roles:[]}))};
}
function achievementResult(g,i,finished){
 if(!g.achievement||!finished||g.players[i].cpu)return null;
 return {id:g.achievement.id+':'+i,finished:true,...g.achievement.players[i],first:g.players[i].score===Math.max(...g.players.map(p=>p.score))};
}
function opening(g,now){
 g.serial++;g.roundMoves=g.moves;g.roundHonba=g.honba??0;g.turn=g.dealer;g.wall=secureShuffle(deck());g.dora=g.scoreVersion===2?DORA_TILES[randomIndex(DORA_TILES.length)]:null;g.last=null;g.result=null;g.ron=null;g.initialDealer=true;
 for(const p of g.players){p.h=g.wall.splice(0,8);p.d=[];p.reach=false;p.furitenPassed=false;p.first=true;p.initial=waits(p.h,roleRulesFor(g)).length>0;p.drawn=false;p.reserve=g.settings.limit>=60?0:RESERVE}
 g.players[g.dealer].h.push(g.wall.pop());g.players[g.dealer].drawn=true;
 stage(g,'opening',now,OPENING);
}
function ownWin(g,i){const p=g.players[i];if(p.h.length!==9)return null;const initial=g.initialDealer&&i===g.dealer;return initial||p.reach||(p.first&&p.initial)?evaluate(p.h,initial,null,roleRulesFor(g)):null}
// An authoritative short turn after riichi, including when the human socket is offline.
function autoTsumogiri(g,i){const p=g.players[i];return p.reach&&p.h.length===9&&!ownWin(g,i)}
function turn(g,now){const p=g.players[g.turn];stage(g,'turn',now,p.cpu?cpuThinkDelay(p.reach,()=>randomIndex(1000)/1000):autoTsumogiri(g,g.turn)?AUTO_TSUMOGIRI:g.settings.limit*1000+p.reserve)}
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
 const tenpai=wins.length?[]:g.players.flatMap((p,i)=>waits(p.h,roleRulesFor(g)).length?[i]:[]);
 const plan=endRoundPlan({n,length:g.settings.length,moves:g.moves,honba:g.honba,dealer:g.dealer,scores:g.players.map(p=>p.score),pot:g.pot,negativeBust:g.negativeBust===true},wins.map(w=>w.i),tenpai);
 const {repeat,finishReason,finalPot}=plan;
 g.dealer=plan.dealer;g.moves=plan.moves;g.honba=plan.honba;g.finished=plan.finished;
 if(finalPot){g.players[finalPot.i].score+=finalPot.amount;g.pot=0}
 g.result={wins:wins.map(w=>({i:w.i,r:w.r,amount:w.amount,baseAmount:w.baseAmount,doraCount:w.doraCount,doraBonus:w.doraBonus,secondaryRoles:secondaryRoleIds(from===null?g.players[w.i].h:g.players[w.i].h.concat(t),from===null&&g.initialDealer&&w.i===roundDealer,w.r.i,roleRulesFor(g)),hand:g.players[w.i].h.slice()})),from,t,before,tenpai,repeat,finishReason,finalPot,roundDealer,winPot,word:!wins.length?'流局':from===null?'ツモ！':wins.length===3?'トリプルロン！':wins.length===2?'ダブロン！':'ロン！'};
 if(g.achievement){for(const w of wins){const a=g.achievement.players[w.i],role='base:'+w.r.i;a.wins++;if(!a.roles.includes(role))a.roles.push(role)}}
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
 if(reach&&(p.reach||p.score<reachCost(g)||!waits(p.h.filter((_,j)=>j!==idx),roleRulesFor(g)).length))return false;
 if(!autoTsumogiri(g,i))charge(g,p,now);const t=p.h.splice(idx,1)[0];sortHand(p.h);p.drawn=false;p.first=false;g.initialDealer=false;
 if(reach){p.score-=reachCost(g);g.pot+=reachCost(g);p.reach=true}
 p.d.push({t,riichi:reach});g.last={i,t,riichi:reach};
 const offers=[];
 for(let j=1;j<n;j++){const k=nextSeat(i,j,n),q=g.players[k];const r=ronWin(q,t,furitenEnabled(g),roleRulesFor(g));if(r)offers.push({i:k,r,answer:null,deadline:null})}
 if(offers.length){g.ron={from:i,t,offers};stage(g,'resolve',now,reach?1800:350)}
 else skipToDraw(g,i,now,reach?1800:800);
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
  const r=ownWin(g,i);if(r&&cpuAcceptWin(g.settings.cpuDifficulty,'tsumo',g.wall.length,g.players.length,()=>randomIndex(100)/100,roleRulesFor(g)>=3)){settle(g,[{i,r}],null,null,now);return true}
  const choice=p.reach?{i:8,ready:false}:cpuChoice(p.h,g.players.flatMap(q=>q.d.map(d=>d.t)),g.settings.cpuDifficulty,{roleRules:roleRulesFor(g),furiten:furitenEnabled(g),ownDiscards:p.d.map(d=>d.t),reachedRivers:g.players.filter(q=>q!==p&&q.reach).map(q=>q.d.map(d=>d.t))});
  return drop(g,choice.i,choice.ready&&!p.reach&&p.score>=reachCost(g),now);
 }
 if(g.phase==='resolve'){
  stage(g,'ron',now);
  for(const o of g.ron.offers){const p=g.players[o.i];if(p.cpu){o.answer=cpuAcceptWin(g.settings.cpuDifficulty,'ron',g.wall.length,g.players.length,()=>randomIndex(100)/100,roleRulesFor(g)>=3);if(!o.answer&&furitenEnabled(g))p.furitenPassed=true}else o.deadline=now+g.settings.limit*1000+p.reserve}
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
 // Voice preference is presentation-only. An authenticated member may
 // change only their own CV, independently of the hand's action stamp.
 if(data.action==='cv'){
  if(!BODO_CVS.includes(data.cv))return false;
  if(p.cv!==data.cv){p.cv=data.cv;if(g.phase!=='setup')refreshCpuCVs(g)}
  return true;
 }
 if(data.stamp!==g.stamp)return false;
 if(g.phase==='setup'){
  if(data.action==='avatar'||data.action==='cpu-avatar'){
   const target=data.action==='avatar'?p:(id===g.hostId?player(g,data.cpuId):null);
   if(!target||(data.action==='cpu-avatar'&&!target.cpu)||!validBaseAvatar(data.avatar))return false;
   const displaced=g.players.find(q=>q!==target&&q.avatar===data.avatar);
   if(displaced&&!displaced.cpu)return false;
   target.avatar=data.avatar;
   if(displaced){const available=baseRandomAvatars(g).filter(i=>i!==W&&!g.players.some(q=>q!==displaced&&q.avatar===i));displaced.avatar=available[randomIndex(available.length)]}
   return true;
  }
  if(data.action==='settings'&&id===g.hostId&&validSettings(data.settings)){
   const seats=data.settings.seats??g.players.length;
   if(!resizeCpuSeats(g,seats))return false;
   g.settings={length:data.settings.length,multi:data.settings.multi,limit:data.settings.limit,furiten:data.settings.furiten??g.settings.furiten??false,cpuDifficulty:normalizeCpuDifficulty(data.settings.cpuDifficulty??g.settings.cpuDifficulty),seats};return true;
  }
  if(data.action==='begin'&&id===g.hostId&&allConnected){g.settings.furiten=furitenEnabled(g);g.roleRules=3;g.negativeBust=true;g.dealer=randomIndex(g.players.length);assignCpuCVs(g);startAchievementMatch(g);opening(g,now);return true}
  return false;
 }
 // Replay is a new match in the existing room, not a continuation of its scores.
 // Keep the stamp monotonic so delayed messages from the previous match cannot apply.
 if(g.phase==='end'&&data.action==='rematch'&&g.finished&&id===g.hostId&&allConnected){
  Object.assign(g,{scoreVersion:2,roleRules:3,negativeBust:true,dealer:randomIndex(g.players.length),moves:0,honba:0,roundHonba:0,roundMoves:0,serial:0,pot:0,finished:false,resultReadyAt:null});
  for(const q of g.players)q.score=START_POINTS;
  assignCpuCVs(g);startAchievementMatch(g);opening(g,now);return true;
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
 return {achievement:achievementResult(g,i,['result','end'].includes(g.phase)&&g.finished),rematchSupported:true,cvProtocol:1,phase:g.phase,stamp:g.stamp,phaseStart:g.phaseStart,serverNow:now,deadline:g.phase==='opening'||g.phase==='draw'?g.deadline:null,
  scoreVersion:g.scoreVersion??1,roleRules:g.phase==='setup'?3:roleRulesFor(g),negativeBust:g.phase==='setup'||g.negativeBust===true,settings:{...g.settings,furiten:furitenEnabled(g),cpuDifficulty:normalizeCpuDifficulty(g.settings.cpuDifficulty)},dealer:g.dealer,turn:g.turn,moves:g.moves,honba:g.honba??0,roundHonba:g.roundHonba??0,roundMoves:g.roundMoves,serial:g.serial,dora:g.dora??null,pot:g.pot,wallCount:g.wall.length,initialDealer:g.initialDealer,finished:g.finished,last:g.last?{...g.last}:null,
  players:g.players.map((q,j)=>({id:q.id,name:q.name,cpu:!!q.cpu,avatar:q.avatar,cv:q.cv||'ichika',score:q.score,count:q.h.length,d:q.d.map(x=>({...x})),reach:q.reach,drawn:q.drawn, ...(j===i?{hand:q.h.slice(),first:!!q.first,initial:!!q.initial}:won.has(j)?{hand:won.get(j).slice()}: {})})),
  myReserve:p.reserve,myFuritenPassed:furitenEnabled(g)&&!!p.furitenPassed,myClock:clock,myWin,myRon:offer?offer.r:null,result:g.result?{wins:g.result.wins.map(({i,r,amount,baseAmount,doraCount,doraBonus,secondaryRoles})=>({i,r,amount,baseAmount,doraCount,doraBonus,...(Array.isArray(secondaryRoles)?{secondaryRoles:secondaryRoles.slice()}: {})})),from:g.result.from,t:g.result.t,before:g.result.before.slice(),word:g.result.word,roundDealer:g.result.roundDealer,winPot:g.result.winPot,tenpai:g.result.tenpai?.slice(),repeat:g.result.repeat,finishReason:g.result.finishReason,finalPot:g.result.finalPot?{...g.result.finalPot}:null}:null,resultReadyAt:g.resultReadyAt||null};
}
