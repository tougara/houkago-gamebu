/* Shared rule definitions mirror Plus v0.46 CPU mode; the room server owns all
 * hands, draw order, scoring, clocks and call priority. No client state is accepted. */
const TILE_TYPES=25,COPIES=4,WIN_SIZE=8,REST_SIZE=7;
// Physical red fives occupy IDs 25–27, but all shape and wait checks use 4/11/18.
const isRed=t=>Number.isInteger(t)&&t>=25&&t<=27;
const baseTile=t=>isRed(t)?4+7*(t-25):t;
const sameTile=(a,b)=>baseTile(a)===baseTile(b);
const tileOrder=(a,b)=>baseTile(a)-baseTile(b)||a-b;
const isHonor=t=>baseTile(t)>=21&&baseTile(t)<TILE_TYPES,suit=t=>isHonor(t)?baseTile(t)-18:Math.floor(baseTile(t)/7),rank=t=>isHonor(t)?0:baseTile(t)%7+1;
function plusDeck(types,scoreRules){return Array.from({length:types*COPIES},(_,i)=>{const t=Math.floor(i/COPIES);return scoreRules>=13&&t<21&&t%7===4&&i%COPIES===0?25+Math.floor(t/7):t})}
// Preserve every red physical tile in the scored decomposition; the partitions themselves are canonical.
function redGroups(groups,hand){
 const left=new Set(hand.filter(isRed));if(!left.size)return groups;return groups.map(g=>g.map(t=>{const red=25+Math.floor(t/7);if(t<21&&t%7===4&&left.has(red)){left.delete(red);return red}return t}))
}
function takePon(h,t,side=2){
 const taken=[];for(let k=0;k<2;k++){const i=h.findIndex(v=>sameTile(v,t)&&isRed(v)),j=i>=0?i:h.findIndex(v=>sameTile(v,t));if(j<0)return null;taken.push(h.splice(j,1)[0])}
 taken.sort(tileOrder);taken.splice(side,0,t);return taken
}
const calledSide=(caller,source,n)=>{const d=(source-caller+n)%n;return n===2?1:n===3?(d===1?1:2):d-1};
function counts(h){let a=Array(TILE_TYPES).fill(0);for(const t of h)a[baseTile(t)]++;return a}
const validTile=t=>Number.isInteger(t)&&t>=0&&baseTile(t)<TILE_TYPES;
const triplet=g=>g.length===3&&sameTile(g[0],g[1])&&sameTile(g[1],g[2]);
const sequence=g=>g.length===3&&!isHonor(g[0])&&rank(g[0])<=5&&baseTile(g[1])===baseTile(g[0])+1&&baseTile(g[2])===baseTile(g[0])+2;
// Four distinct pairs is a separate closed-hand interpretation, never a quad twice.
function fourPairGroups(h){
 if(h.length!==WIN_SIZE||!h.every(validTile))return null;
 const a=counts(h),ts=a.flatMap((n,t)=>n===2?[t]:[]);
 return ts.length===4&&a.every(n=>n===0||n===2)?ts.map(t=>[t,t]):null
}
function fourPairQuality(h){return counts(h).map(n=>Math.min(2,n)).sort((a,b)=>b-a).slice(0,4).reduce((a,n)=>a+n,0)}
function fourPairReady(h){const a=counts(h);return h.length===REST_SIZE&&a.filter(n=>n===2).length===3&&a.filter(n=>n===1).length===1}
function partitions(h,scoreRules=12){
 if(h.length%3!==2||!h.every(validTile))return [];
 const a=counts(h),out=[];if(a.some(n=>n>COPIES))return out;
 function rec(gs,pair){const t=a.findIndex(n=>n>0);if(t<0){out.push([...gs,pair]);return}
  if(a[t]>=3){a[t]-=3;rec([...gs,[t,t,t]],pair);a[t]+=3}
  if(!isHonor(t)&&rank(t)<=5&&a[t+1]&&a[t+2]){a[t]--;a[t+1]--;a[t+2]--;rec([...gs,[t,t+1,t+2]],pair);a[t]++;a[t+1]++;a[t+2]++}
 }
 for(let t=0;t<TILE_TYPES;t++)if(a[t]>=2){a[t]-=2;rec([],[t,t]);a[t]+=2}
 if(scoreRules>=7){const pairs=fourPairGroups(h);if(pairs)out.push(pairs)}
 return out
}
function complete(h,melds=[],requireYaku=false,scoreRules=12){return melds.length<=2&&melds.every(g=>g.every(validTile)&&(triplet(g)||sequence(g)))&&h.length+melds.length*3===WIN_SIZE&&h.every(validTile)&&counts(h.concat(melds.flat())).every(n=>n<=COPIES)&&partitions(h,scoreRules).some(part=>!requireYaku||!melds.length||groupRoles([...melds,...part],melds.length===0,scoreRules).some(Boolean))}
function waitTiles(h,melds=[],tileTypes=TILE_TYPES,requireYaku=false,scoreRules=12){if(h.length+melds.length*3!==REST_SIZE)return [];const tiles=h.concat(melds.flat());if(tiles.some(t=>!Number.isInteger(t)||t<0||baseTile(t)>=tileTypes))return [];const a=counts(tiles);return Array.from({length:tileTypes},(_,t)=>t).filter(t=>a[t]<COPIES&&complete([...h,t],melds,requireYaku,scoreRules))}
// Timing out is not a strategic decision to break an existing tenpai.
function preferredDiscard(p,tileTypes=TILE_TYPES,requireYaku=false,scoreRules=12){
 const last=p.hand.length-1;if(p.reach)return last;
 if(p.hand.length+p.melds.length*3!==WIN_SIZE)return last;
 const options=p.hand.map((_,i)=>waitTiles(p.hand.filter((_,j)=>j!==i),p.melds,tileTypes,requireYaku,scoreRules));
 if(options[last]?.length)return last;
 let best=-1;for(let i=0;i<options.length;i++)if(options[i].length&&(best<0||options[i].length>options[best].length))best=i;
 return best<0?last:best
}
function reachOptions(p,tileTypes=TILE_TYPES,scoreRules=12){if(p.reach||p.melds.length||p.score<1000)return [];return p.hand.map((_,i)=>i).filter(i=>waitTiles(p.hand.filter((_,j)=>j!==i),p.melds,tileTypes,false,scoreRules).length)}
const allPatterns=[...Array.from({length:TILE_TYPES},(_,t)=>[t,t,t]),...Array.from({length:3},(_,s)=>Array.from({length:5},(_,r)=>[7*s+r,7*s+r+1,7*s+r+2])).flat()];
/* Exact local overlap with every valid combination of 0–2 melds and 0–1 pair.
   Dynamic programming combines suits so CPU reserves a pair instead of chasing three sets. */
const qualityCache=new Map(),localTargets=new Map();
function makeLocalTargets(len){const patterns=[...Array.from({length:len},(_,t)=>[t,t,t]),...(len===7?Array.from({length:5},(_,t)=>[t,t+1,t+2]):[])],out=Array.from({length:3},()=>[[],[]]),a=Array(len).fill(0);
 function rec(start,m){out[m][0].push(a.slice());for(let t=0;t<len;t++)if(a[t]<=2){a[t]+=2;out[m][1].push(a.slice());a[t]-=2}if(m===2)return;
  for(let i=start;i<patterns.length;i++){const g=patterns[i];g.forEach(t=>a[t]++);if(a.every(n=>n<=COPIES))rec(i,m+1);g.forEach(t=>a[t]--);}}
 rec(0,0);return out
}
for(const len of [7,4])localTargets.set(len,makeLocalTargets(len));
function suitQuality(a){const key=a.length+':'+a.join('');if(qualityCache.has(key))return qualityCache.get(key);const available=a.reduce((s,n)=>s+n,0),out=localTargets.get(a.length).map((ps,m)=>ps.map((targets,p)=>{let best=0;for(const t of targets){let v=0;for(let i=0;i<a.length;i++)v+=Math.min(a[i],t[i]);best=Math.max(best,v);if(best===Math.min(available,m*3+p*2))break}return best}));if(qualityCache.size>30000)qualityCache.clear();qualityCache.set(key,out);return out}
function quality(h,melds=[],scoreRules=12){const a=counts(h),qs=[a.slice(0,7),a.slice(7,14),a.slice(14,21),a.slice(21)].map(suitQuality),n=2-melds.length;if(n<0)return 0;let dp=Array.from({length:n+1},()=>[-Infinity,-Infinity]);dp[0][0]=0;for(const q of qs){const next=Array.from({length:n+1},()=>[-Infinity,-Infinity]);for(let m=0;m<=n;m++)for(let p=0;p<2;p++)for(let k=0;k<=n-m;k++)for(let j=0;j<=1-p;j++)next[m+k][p+j]=Math.max(next[m+k][p+j],dp[m][p]+q[k][j]);dp=next}return Math.max(dp[n][1],scoreRules>=7&&!melds.length?fourPairQuality(h):0)}
function discardPlan(h,melds,tileTypes=TILE_TYPES,requireYaku=false,scoreRules=12){let best=null;const seen=new Set();for(let i=0;i<h.length;i++){if(seen.has(h[i]))continue;seen.add(h[i]);let rest=h.filter((_,j)=>j!==i),w=waitTiles(rest,melds,tileTypes,requireYaku,scoreRules),q=qualityFor(rest,melds,requireYaku,tileTypes,scoreRules)*100+w.length*9;const a=counts(rest);q+=a.reduce((v,n,t)=>v+(n>=2?2:0)+(!isHonor(t)&&rank(t)<7&&n&&a[t+1]?1:0),0)/10;if(scoreRules>=13&&isRed(h[i]))q-=2;if(!best||q>best.q)best={i,q,w}}return best}
// CPU levels only affect voluntary CPU choices; human assistance, timeouts and
// all legal wins retain the original rules. Hard evaluates only visible tiles.
function cpuVisibleInfo(players,i,dora,furiten=false){
 const p=players[i],seen=counts(p.hand),threats=[];
 if(validTile(dora))seen[baseTile(dora)]++;
 for(let j=0;j<players.length;j++){
  const q=players[j];
  for(const m of q.melds)for(const t of m)seen[baseTile(t)]++;
  for(const r of q.river)if(!r.called)seen[baseTile(r.t)]++;
  if(furiten&&j!==i&&q.reach)threats.push(new Set(q.river.map(r=>baseTile(r.t))));
 }
 return {available:seen.map(n=>Math.max(0,COPIES-n)),ownRiver:new Set(p.river.map(r=>baseTile(r.t))),threats,dora,furiten,reached:players.filter((q,j)=>j!==i&&q.reach).length};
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
 return rng()<(kind==='ron'?(late?(lateBoost?0.75:0.55):0.35):(late?(lateBoost?0.80:0.60):0.35));
}
// Rules 9: use the actual scoring function on each still-available winning tile.
function cpuWaitValue(rest,melds,w,available,dora,requireYaku,scoreRules){
 let live=0,weighted=0;
 for(const t of w){const n=available[t]||0;if(!n)continue;
  const score=roleScore({melds,reach:false,ippatsu:false},[...rest,t],false,dora,requireYaku,{scoreRules});
  if(score){live+=n;weighted+=n*score.total}
 }
 return {live,mean:live?weighted/live:0};
}
// Only small bonuses before tenpai: don't lose a full step chasing a rare role.
function cpuRolePotential(rest,melds,available,dora){
 const all=rest.concat(melds.flat()),a=counts(all),colors=[0,0,0],honors=all.filter(isHonor).length;
 let middle=0,trip=0,pairs=0;
 for(const t of all)if(!isHonor(t)){colors[suit(t)]++;if(rank(t)>1&&rank(t)<7)middle++}
 for(let t=0;t<a.length;t++){if(a[t]>=2){pairs++;if(a[t]>=3||available[t]>0)trip+=a[t]>=3?3:2}}
 const max=Math.max(...colors),flush=max>=5?12+(max-5)*5:0,mixed=max>=3&&honors>=2&&max+honors>=6?12:0;
 const toitoi=trip>=4?10+(trip-4)*3:0,pairValue=!melds.length&&pairs>=3?10:0;
 return Math.min(44,Math.max(flush,mixed,toitoi,pairValue)+(middle>=6?10:middle>=5?5:0)+(validTile(dora)?a[baseTile(dora)]*3:0));
}
// Small, visible-tile-aware tie breakers for the additional eight-tile roles.
 // Never assign them to a worse-shape discard or a completed wait.
function cpuExtraRolePotential(rest,melds,available){
 const all=rest.concat(melds.flat()),a=counts(all),r=counts(rest);
 const edge=t=>!isHonor(t)&&(rank(t)===1||rank(t)===7),end=t=>edge(t)||isHonor(t);
 const terminals=all.filter(edge).length,honors=all.filter(isHonor).length;
 const possible=(t,n)=>a[t]+(available[t]||0)>=n;
 const outerSeq=[0,4,7,11,14,18].some(t=>[t,t+1,t+2].filter(x=>r[x]>0).length>=2&&[t,t+1,t+2].every(x=>r[x]>0||available[x]>0));
 let outside=0;
 if(outerSeq&&melds.length<2&&melds.every(g=>g.some(end))&&all.every(t=>isHonor(t)||rank(t)!==4)&&terminals+honors>=3){
  const pairReady=all.some(t=>end(t)&&possible(t,2));
  if(pairReady)outside=honors?9:12;
 }
 if(melds.every(g=>g.every(end))&&terminals+honors>=6&&terminals>0)outside=Math.max(outside,honors?12:14);
 let mini=0;
 if(!melds.length)for(let i=0;i<21;i+=7){
  const ids=Array.from({length:7},(_,k)=>i+k),distinct=ids.filter(t=>a[t]>0).length;
  if(distinct>=4&&ids.every(t=>possible(t,1))&&[i,i+3,i+6].some(t=>possible(t,2)))mini=Math.max(mini,distinct*3-5);
 }
 let shosan=0;
 if(honors>=4&&melds.every(g=>g.every(isHonor))){
  const h=[21,22,23,24];
  for(const x of h)for(const y of h)for(const z of h){
   if(x>=y||z===x||z===y||!possible(x,3)||!possible(y,3)||!possible(z,2)||melds.some(g=>g[0]!==x&&g[0]!==y))continue;
   const fit=Math.min(a[x],3)+Math.min(a[y],3)+Math.min(a[z],2);
   if(fit>=4)shosan=Math.max(shosan,fit*3-4)
  }
 }
 return Math.min(18,Math.max(outside,mini,shosan));
}
// A dama hand keeps flexibility and can take ron immediately. Prefer riichi for
// low-value/wide waits, and conceal a strong narrow or threatened late hand.
function cpuShouldReach(plan,remaining,info,scoreRules){
 if(!plan.live||plan.ronBlocked)return false;
 if(scoreRules<9)return true;
 if(plan.mean>=3200&&(plan.live<=3||remaining<=12||(info?.reached||0)>0))return false;
 if(plan.mean>=2200&&remaining<=8&&plan.live<=2)return false;
 return true;
}
function cpuDiscardPlan(h,melds,tileTypes=TILE_TYPES,requireYaku=false,level='normal',info=null,rng=Math.random,scoreRules=12){
 if(level!=='easy'&&level!=='hard')return discardPlan(h,melds,tileTypes,requireYaku,scoreRules);
 const candidates=[],seen=new Set();
 for(let i=0;i<h.length;i++){
  if(seen.has(h[i]))continue;seen.add(h[i]);
  const rest=h.filter((_,j)=>j!==i),w=waitTiles(rest,melds,tileTypes,requireYaku,scoreRules),shape=qualityFor(rest,melds,requireYaku,tileTypes,scoreRules),a=counts(rest);
  const tie=a.reduce((v,n,t)=>v+(n>=2?2:0)+(!isHonor(t)&&rank(t)<7&&n&&a[t+1]?1:0),0)/10;
  candidates.push({i,q:shape*100+w.length*9+tie-(scoreRules>=13&&isRed(h[i])?2:0),w,rest,shape,tie});
 }
 if(!candidates.length)return null;
 candidates.sort((a,b)=>b.q-a.q||a.i-b.i);
 const best=candidates[0];
 if(level==='easy'){
  // Beginners' opponents don't play perfectly, but preserve existing
  // tenpai when choosing a plausible alternate shape.
  const alternatives=candidates.slice(1).filter(c=>c.shape>=best.shape-1&&(!best.w.length||c.w.length));
  const pick=alternatives.length&&rng()<0.65?alternatives[Math.floor(rng()*alternatives.length)]:best;
  return {i:pick.i,q:pick.q,w:pick.w};
 }
 const available=info?.available||counts(h.concat(melds.flat())).map(n=>COPIES-n);
 for(const c of candidates){
  const {rest,w,shape,i,tie}=c,live=w.reduce((a,t)=>a+available[t],0);
  // A known exhausted wait is not useful. In other states estimate how
  // many unseen draws increase hand quality, using cached suit evaluations.
  const furiten=info?.furiten&&w.some(t=>info.ownRiver.has(t)||sameTile(t,h[i]));
  let q=shape*100+tie;
  if(w.length)q+=live?25+live*(furiten?4:8):-120;
  else if(shape>=best.shape-1&&!(best.w.length&&best.w.some(t=>available[t]>0))){
   let improving=0;
   for(let t=0;t<tileTypes;t++)if(available[t]>0&&qualityFor([...rest,t],melds,requireYaku,tileTypes,scoreRules)>shape)improving+=available[t];
   q+=Math.min(99,improving)*0.35;
  }
  // Furiten makes an already-discarded tile safe against a reached player;
  // only a small tie-break, so hand development still takes precedence.
  if(info?.threats.length&&!live)q+=info.threats.filter(s=>s.has(baseTile(h[i]))).length*10;
  if(sameTile(h[i],info?.dora))q-=1;
  if(scoreRules>=9){
   if(live){
    const v=cpuWaitValue(rest,melds,w,available,info?.dora,requireYaku,scoreRules);
    c.mean=v.mean;
    // Smooth live-copy preference rather than maximize points at any cost.
    q=shape*100+25+Math.sqrt(live)*(furiten?12:26)+Math.min(65,v.mean/75)+tie;
    if(info?.threats.length)q+=info.threats.filter(s=>s.has(baseTile(h[i]))).length*3;
   }else if(!w.length){
    q+=cpuRolePotential(rest,melds,available,info?.dora);
    if(scoreRules>=12&&shape===best.shape)q+=cpuExtraRolePotential(rest,melds,available);
   }
  }
  if(scoreRules>=13&&isRed(h[i]))q-=2;c.live=live;c.hardQ=q;c.ronBlocked=!!furiten;
 }
 candidates.sort((a,b)=>b.hardQ-a.hardQ||b.q-a.q||a.i-b.i);
 const c=candidates[0];return {i:c.i,q:c.q,w:c.w,live:c.live,ronBlocked:c.ronBlocked,...(scoreRules>=9?{mean:c.mean||0}:{})};
}
const bonusDefs=[['トイトイ',1000,'刻子（同じ牌3枚）が2組'],['一色揃え',1500,'雀頭を含め全8枚が同じ数字色'],['二色同順',1000,'異なる数字色で同じ並びの順子2組'],['二色同刻',1500,'異なる数字色で同じ数字の刻子2組'],['タンヤオ(中の数字)',500,'雀頭を含め全8枚が2〜6の数字'],['キャラ刻子',500,'数字のないキャラ牌の刻子（1組につき）'],['ホンイツ',1000,'数字色1種類とキャラ牌の両方'],['イーペーコー',1500,'門前で同じ数字色の同じ順子2組'],['スートイツ',1000,'異なる4種類の対子（同じ牌2枚）を4組。ポンなし。'],["チャンタ",1000,"面子2組と雀頭のすべてに1・7・キャラ牌のどれかを含む。順子とキャラ牌を含む。ポン可。"],["ジュンチャン",1500,"面子2組と雀頭のすべてに1か7を含む。順子が必要で、キャラ牌なし。ポン可。チャンタとは重複しない。"],["ホンロウトウ",2000,"全8枚が1・7・キャラ牌だけで、端数字とキャラ牌の両方を含む。スートイツ・ポンも可。チンロウトウ・ショウサンゲンとは重複しない。"],["ミニイッツー",1500,"同じ数字色の1〜7をすべて揃え、そのうち1・4・7のどれか1枚を重ねて2順子と雀頭を作る。麻雀の一気通貫の8枚版。"],["ピンフ",500,"ポンなし。2組とも順子、雀頭は数字牌。最後は両面待ちで和了（例：2・3の待ちに1または4）。"],["リャンアンコー",1500,"ポンなしで刻子2組。ツモ和了、または刻子が完成済みで雀頭をロンして和了。ロンで最後の刻子を作ると成立しない。"],["ショウサンゲン",3000,"異なるキャラ牌3種類を3枚・3枚・2枚で揃える。ポン可。麻雀の小三元の8枚版。"],["チンロウトウ",4000,"全8枚が数字の1か7だけ。キャラ牌なし。スートイツ・ポンも可。ホンロウトウとは重複しない。"],["ツーイーソー",4000,"全8枚が字牌（キャラ牌）。4種類を対子にして揃える字一色の役。スートイツも成立（基本点込み6,000点）。3+3+2の形ではショウサンゲンが優先され、重複しない。"]];
// In-progress legacy online rounds retain the scoring table they began with.
const bonusDefinition=(i,scoreRules)=>i===15&&scoreRules>=15?["ツーイーソー",3000,"全8枚が字牌（数字のないキャラ牌）だけで和了。刻子2組と雀頭でも、異なる対子4組でも成立。ポン可。麻雀の字一色の8枚版。"]:bonusDefs[i];
const bonusPoints=(i,scoreRules=12)=>i>=17?(scoreRules===14?bonusDefs[i][1]:0):i>=9?(scoreRules>=11?bonusDefs[i][1]:0):scoreRules>=8?[2000,2000,1500,2000,scoreRules>=9?800:500,800,1500,2000,1000][i]:scoreRules===5&&(i===3||i===7)?1000:bonusDefs[i][1];
function groupRoles(gs,closed=true,scoreRules=12,winning=null,tsumo=false,preview=false){if(gs.some(g=>g.some(isRed)))gs=gs.map(g=>g.map(baseTile));winning=baseTile(winning);const all=gs.flat(),ms=gs.filter(g=>g.length===3),trip=ms.length===2&&ms.every(triplet),seq=ms.length===2&&ms.every(sequence),same=ms.length===2&&ms.every(g=>!isHonor(g[0]))&&suit(ms[0][0])!==suit(ms[1][0])&&rank(ms[0][0])===rank(ms[1][0]);return [Number(trip),Number(all.every(t=>!isHonor(t)&&suit(t)===suit(all[0]))),Number(seq&&same),Number(trip&&same),Number(all.every(t=>!isHonor(t)&&rank(t)>1&&rank(t)<7)),ms.filter(g=>triplet(g)&&isHonor(g[0])).length,Number(all.some(isHonor)&&all.some(t=>!isHonor(t))&&new Set(all.filter(t=>!isHonor(t)).map(suit)).size===1),Number(closed&&seq&&ms[0][0]===ms[1][0]),Number(closed&&ms.length===0&&!!fourPairGroups(all)),...(scoreRules>=11?extraGroupRoles(gs,closed,winning,tsumo,preview,scoreRules):[])]}
// Rules 11: adapted eight-tile roles. Preview evaluates possible winning shapes,
 // but settlement uses the actual winning tile and ron/tsumo, not a guessed wait.
function pinfuEnds(ms){return ms.flatMap(g=>[...(rank(g[2])<7?[g[0]]:[]),...(rank(g[0])>1?[g[2]]:[])])}
function extraGroupRoles(gs,closed,winning,tsumo,preview=false,scoreRules=12){
 const all=gs.flat(),ms=gs.filter(g=>g.length===3),pair=gs.find(g=>g.length===2),normal=ms.length===2,seq=normal&&ms.every(sequence),trip=normal&&ms.every(triplet),edge=t=>!isHonor(t)&&(rank(t)===1||rank(t)===7),end=t=>edge(t)||isHonor(t);
 const anySeq=ms.some(sequence),honor=all.some(isHonor),numeric=all.some(t=>!isHonor(t)),everyGroupEnd=normal&&gs.every(g=>g.some(end));
 const chanta=anySeq&&honor&&everyGroupEnd,jun=anySeq&&!honor&&everyGroupEnd;
 // Mixed terminals/honors only: never double-award pure terminals/all honors.
 const honro=honor&&numeric&&all.every(end),chinro=all.every(edge);
 const mini=seq&&!honor&&all.every(t=>suit(t)===suit(all[0]))&&new Set(all).size===7;
 const ends=closed&&seq&&pair&&!isHonor(pair[0])?pinfuEnds(ms):[];
 const pinfu=ends.length>0&&(preview||ends.includes(winning));
 const anko=closed&&trip&&(preview||winning!==null&&(tsumo||pair.includes(winning)));
 const shosan=trip&&all.every(isHonor)&&new Set(all).size===3;
 // Specific 小三元 (3+3+2 of honors) retains its existing score;
 // the distinct four-pair all-honor hand earns the new 字一色 bonus.
 const allHonors=all.length===8&&all.every(isHonor);
 const tsuuiisou=allHonors&&!shosan&&closed&&ms.length===0&&!!fourPairGroups(all);
 return [chanta,jun,honro,mini,pinfu,anko,scoreRules>=15?allHonors:shosan,chinro,...(scoreRules===14?[tsuuiisou]:[])].map(Number)
}
// When just one numeric Pon is open, the role requirement restricts possible
// completions. Cache compact target counts; two Pons or a character Pon already guarantee a role.
const yakuQualityTargets=new Map();
function qualityFor(h,melds,requireYaku=false,tileTypes=TILE_TYPES,scoreRules=12){
 if(!requireYaku||melds.length!==1||isHonor(melds[0][0]))return quality(h,melds,scoreRules);
 const key=tileTypes+':'+scoreRules+':'+melds[0].join(',');let targets=yakuQualityTargets.get(key);
 if(!targets){targets=[];for(const g of allPatterns){if(g.some(t=>t>=tileTypes))continue;
  for(let t=0;t<tileTypes;t++){const pair=[t,t],gs=[...melds,g,pair];if(!groupRoles(gs,false,scoreRules).some(Boolean)||counts(gs.flat()).some(n=>n>COPIES))continue;
   targets.push(counts([...g,...pair]).flatMap((n,i)=>n?[[i,n]]:[]))}
 }if(yakuQualityTargets.size>=64)yakuQualityTargets.clear();yakuQualityTargets.set(key,targets)}
 const a=counts(h);let best=0;for(const target of targets){let score=0;for(const [t,n] of target)score+=Math.min(a[t],n);if(score>best)best=score;if(best===Math.min(h.length,5))break}return best;
}
function roleScore(p,full,tsumo,dora,requireYaku=false,extra={}){const scoreRules=extra.scoreRules??15;if(!complete(full,p.melds,requireYaku&&!extra.lastWall,scoreRules))return null;let best=null;for(const part of partitions(full,scoreRules)){const gs=[...p.melds,...part],yaku=groupRoles(gs,!p.melds.length,scoreRules,full.at(-1),tsumo);if(requireYaku&&!extra.lastWall&&p.melds.length&&!yaku.some(Boolean))continue;const all=full.concat(p.melds.flat()).map(baseTile),roles=[['基本の和了',1000]];if(p.reach){roles.push(['リーチ',1000]);if(p.ippatsu)roles.push(['一発',500])}if(extra.lastWall)roles.push([tsumo?'海底':'河底',scoreRules>=8?1000:500]);if(tsumo&&!p.melds.length)roles.push(['門前ツモ',500]);yaku.forEach((v,i)=>{if(v)roles.push([bonusDefinition(i,scoreRules)[0]+(v>1?'×'+v:''),bonusPoints(i,scoreRules)*v])});let dc=all.filter(t=>t===baseTile(dora)).length;if(dc)roles.push(['ドラ×'+dc,dc*(scoreRules>=12?500:300)]);if(p.reach&&validTile(extra.uraDora)){const uc=all.filter(t=>t===baseTile(extra.uraDora)).length;if(uc)roles.push(['裏ドラ×'+uc,uc*(scoreRules>=12?500:300)])}const aka=scoreRules>=13?full.concat(p.melds.flat()).filter(isRed).length:0;if(aka)roles.push(['赤ドラ×'+aka,aka*500]);let total=roles.reduce((sum,r)=>sum+r[1],0);if(!best||total>best.total)best={roles,total,groups:[...p.melds,...redGroups(part,full)]}}return best}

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
export const BODO_PLUS_ID='bodojan-plus';
const START=25000, RESERVE=20000, CVS=['ichika','kiho','yudai','momo','juri'];
const COLORS_BY_AVATAR=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9,10,11,12,13];
const PLUS_AVATARS=[...Array.from({length:14},(_,i)=>i),15,16,17,18];
const DEFAULT_PICKS=[0,1,3,2,4,5,6];
// Old in-progress matches retain their original physical 96-tile wall.
const gameRules=g=>g.scoreRules??5;
function scoreRulesForMatch(g,host,data){
 if(data.aka!==true||!g.players.every(q=>q.cpu||q===host||q.akaReady===true))return 12;
 const merged=data.honorUnified===true&&g.players.every(q=>q.cpu||q===host||q.honorUnifiedReady===true);
 return g.settings.picks.length===7&&data.tsuuiisou===true&&g.players.every(q=>q.cpu||q===host||q.tsuuiisouReady===true)?(merged?15:14):13;
}
const gameTileTypes=g=>g.settings.picks.length===6?24:TILE_TYPES;
function randomIndex(n){const a=new Uint32Array(1),max=2**32-2**32%n;do{crypto.getRandomValues(a)}while(a[0]>=max);return a[0]%n}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=randomIndex(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
const validAvatar=i=>Number.isInteger(i)&&PLUS_AVATARS.includes(i);
// An old-only room never gets unfamiliar random CPU IDs just by resizing.
// New Plus choices (player or tile art) explicitly opt the room into the full pool.
const plusRandomAvatars=(g,picks=g.settings.picks)=>g.players.some(p=>p.avatar>=17)||picks.some(i=>i>=17)?PLUS_AVATARS:PLUS_AVATARS.filter(i=>i<17);
const validPicks=a=>Array.isArray(a)&&[6,7].includes(a.length)&&a.every(validAvatar)&&new Set(a.map(i=>COLORS_BY_AVATAR[i])).size===a.length;
const next=(i,n)=>(i+n-1)%n;
const ordered=(g,from)=>Array.from({length:g.players.length-1},(_,j)=>(from+g.players.length-j-1)%g.players.length);
const player=(g,id)=>g.players.find(p=>p.id===id);
const defaults={seats:4,length:1,multi:true,furiten:false,requireYaku:false,cpuDifficulty:'normal',dealerBonus:true,honbaBonus:true,limit:300,picks:DEFAULT_PICKS};
function validSettings(s){return s&&[0,1,2].includes(s.length)&&typeof s.multi==='boolean'&&typeof s.furiten==='boolean'&&(s.requireYaku===undefined||typeof s.requireYaku==='boolean')&&(s.cpuDifficulty===undefined||['easy','normal','hard'].includes(s.cpuDifficulty))&&(s.dealerBonus===undefined||typeof s.dealerBonus==='boolean')&&(s.honbaBonus===undefined||typeof s.honbaBonus==='boolean')&&[5,10,15,30,60,300].includes(s.limit)&&Number.isInteger(s.seats)&&validPicks(s.picks)}
function freshPlayer(id,name,avatar,cpu=false){return {id,name,avatar,cpu,cv:'ichika',score:START,hand:[],melds:[],meldSources:[],river:[],reach:false,ippatsu:false,drawn:null,furitenPassed:false,reserve:RESERVE}}
function resize(g,n,picks=g.settings.picks){const humans=g.players.filter(p=>!p.cpu);if(!Number.isInteger(n)||n<humans.length||n>4)return false;const bots=g.players.filter(p=>p.cpu).slice(0,n-humans.length),used=new Set(humans.concat(bots).map(p=>p.avatar));while(humans.length+bots.length<n){let i=1;while(bots.some(p=>p.id==='cpu:'+i))i++;let a=plusRandomAvatars(g,picks).filter(j=>!used.has(j));const avatar=a[randomIndex(a.length)];used.add(avatar);bots.push(freshPlayer('cpu:'+i,'CPU '+i,avatar,true))}g.players=humans.concat(bots);return true}
export function createBodojanPlus(members,hostId,now=Date.now()){
 if(members.length<2||members.length>4)throw Error('2〜4人専用');
 const g={hostId,scoreRules:12,negativeBust:true,phase:'setup',stamp:0,phaseStart:now,deadline:null,players:members.map((m,i)=>freshPlayer(m.id,m.name,i)),settings:{...defaults,picks:DEFAULT_PICKS.slice()},serial:0,round:0,honba:0,dealer:0,turn:0,pot:0,wall:[],dora:null,uraDora:null,last:null,offers:null,results:[],before:[],plan:null,tenpai:[],winFrom:null,winWord:'',resultReadyAt:null};
 resize(g,4);return g
}
function stage(g,phase,now,delay=null){g.phase=phase;g.stamp++;g.phaseStart=now;g.deadline=delay===null?null:now+delay}
function refreshCpuCVs(g){
 const available=CVS.filter(v=>v!=='juri'&&!g.players.some(p=>!p.cpu&&p.cv===v)),used=new Set(),pending=[];
 for(const p of g.players.filter(p=>p.cpu)){if(available.includes(p.cv)&&!used.has(p.cv))used.add(p.cv);else pending.push(p)}
 for(const p of pending){p.cv=available.find(v=>!used.has(v))||available[0]||'ichika';used.add(p.cv)}
}
function assignVoices(g){const voices=shuffle(CVS.filter(cv=>cv!=='juri'&&!g.players.some(p=>!p.cpu&&p.cv===cv)));g.players.filter(p=>p.cpu).forEach((p,i)=>{p.cv=voices[i%voices.length]||'ichika'})}
function startAchievementMatch(g){
 const id=Array.from(crypto.getRandomValues(new Uint32Array(4))).map(x=>x.toString(16).padStart(8,'0')).join('');
 g.achievement={id:'online:'+id,players:g.players.map(()=>({wins:0,pons:0,roles:[]}))};
}
function achievementResult(g,i,finished){
 if(!g.achievement||!finished||g.players[i].cpu)return null;
 return {id:g.achievement.id+':'+i,finished:true,...g.achievement.players[i],first:g.players[i].score===Math.max(...g.players.map(p=>p.score))};
}
function opening(g,now){
 g.serial++;g.wall=shuffle(plusDeck(gameTileTypes(g),gameRules(g)));g.dora=g.wall.pop();g.uraDora=g.wall.pop();g.turn=g.dealer;g.last=null;g.offers=null;g.results=[];g.plan=null;g.winFrom=null;g.winWord='';g.tenpai=[];g.before=g.players.map(p=>p.score);
 for(const p of g.players){p.hand=g.wall.splice(0,REST_SIZE).sort(tileOrder);p.melds=[];p.meldSources=[];p.river=[];p.reach=false;p.ippatsu=false;p.drawn=null;p.furitenPassed=false;p.reserve=g.settings.limit>=60?0:RESERVE}
 const p=g.players[g.dealer];p.drawn=g.wall.pop();p.hand.push(p.drawn);stage(g,'opening',now,4000)
}
const canWin=(p,requireYaku=false,lastWall=false,scoreRules=12)=>p.drawn!==null&&complete(p.hand,p.melds,requireYaku&&!lastWall,scoreRules);
const autoDrop=(p,g)=>p.reach&&!canWin(p,false,false,gameRules(g));
function turn(g,now){const p=g.players[g.turn];stage(g,'turn',now,p.cpu?cpuThinkDelay(p.reach,()=>randomIndex(1000)/1000):autoDrop(p,g)?850:g.settings.limit*1000+p.reserve)}
function charge(g,p,now){p.reserve=Math.max(0,p.reserve-Math.max(0,now-g.phaseStart-g.settings.limit*1000))}
function canRon(g,i){const p=g.players[i],t=g.last.t;return complete(p.hand.concat(t),p.melds,g.settings.requireYaku===true&&g.wall.length>0,gameRules(g))&&(!g.settings.furiten||!p.furitenPassed&&!p.river.some(x=>waitTiles(p.hand,p.melds,gameTileTypes(g),false,gameRules(g)) .includes(baseTile(x.t))))}
function canPon(g,i){const p=g.players[i];return g.wall.length>0&&!p.reach&&p.melds.length<2&&p.hand.filter(t=>sameTile(t,g.last.t)).length>=2}
function wantsPon(g,i){const p=g.players[i],h=p.hand.slice(),t=g.last.t,level=g.settings.cpuDifficulty,requireYaku=g.settings.requireYaku===true,tileTypes=gameTileTypes(g),rules=gameRules(g);if(rules>=7&&!p.melds.length&&fourPairReady(p.hand))return false;const group=takePon(h,t);if(!group)return false;const melds=[...p.melds,group],info=level==='hard'?cpuVisibleInfo(g.players,i,g.dora,g.settings.furiten):null,plan=cpuDiscardPlan(h,melds,tileTypes,requireYaku,level,info,()=>randomIndex(1000)/1000,rules);if(!plan)return false;
 if(level==='easy'&&!plan.w.length&&randomIndex(100)<60)return false;
 if(level==='hard'&&rules>=9&&!p.melds.length){
  const closed=cpuWaitValue(p.hand,p.melds,waitTiles(p.hand,p.melds,tileTypes,requireYaku,rules),info.available,info.dora,requireYaku,rules);
  // Do not trade a working closed wait (riichi bonus and flexibility) for an inferior call.
  if(closed.live&&(!plan.live||Math.sqrt(plan.live)*plan.mean<Math.sqrt(closed.live)*(closed.mean+550)))return false;
 }
 if(level==='hard'&&plan.w.length)return plan.live>0;
 return plan.w.length>0||qualityFor(h.filter((_,j)=>j!==plan.i),melds,requireYaku,tileTypes,rules)+3>qualityFor(p.hand,p.melds,requireYaku,tileTypes,rules)}

// Settlement uses only this round's honba (before the next-round plan).
function plusPaymentPlan({base,n,winner,dealer,from,honba=0,dealerBonus=false,honbaBonus=false}){
 const tsumo=from===null,weighted=tsumo&&dealerBonus===true&&winner!==dealer;
 const doubled=dealerBonus===true&&winner===dealer;
 const subtotal=base*(doubled?1.5:1),round100=v=>Math.ceil(v/100)*100;
 const bonusUnits=honbaBonus===true?Math.max(0,honba||0):0;
 const honbaShare=bonusUnits*(tsumo?100:300);
 let payments=[];
 if(tsumo){for(let i=0;i<n;i++){if(i===winner)continue;payments.push({i,amount:round100(subtotal*(weighted&&i===dealer?2:1)/(weighted?n:n-1))+honbaShare})}}
 else payments=[{i:from,amount:(doubled?round100(subtotal):base)+honbaShare}];
 const points=payments.reduce((sum,p)=>sum+p.amount,0),honbaPoints=honbaShare*payments.length;
 const adjustments=[];
 if(doubled)adjustments.push(['親倍率 ×1.5',subtotal-base]);
 const rounding=points-subtotal-honbaPoints;
 if(rounding)adjustments.push([tsumo?'ツモ配分の端数調整':'100点単位の端数調整',rounding]);
 if(honbaPoints)adjustments.push(['本場ボーナス ×'+bonusUnits,honbaPoints]);
 const paymentShares=weighted?{dealer:payments.find(p=>p.i===dealer).amount,child:payments.find(p=>p.i!==dealer)?.amount??null}:null;
 return {points,payments,adjustments,paymentShares}
}
// A declaration is announced on discard, but the deposit is due only
// once every Ron claim on that tile has been resolved.
function confirmReach(g){
 if(!g.last?.reachPending)return;
 g.players[g.last.from].score-=1000;g.pot+=1000;g.last.reachPending=false
}
function cancelReachOnRon(g,from){
 if(from===null||g.last?.from!==from||g.last.chankan)return;
 const p=g.players[from],item=p.river[g.last.index];if(!item?.reach)return;
 // Rooms saved by older workers already paid on discard.
 if(g.last.reachPending===undefined){p.score+=1000;g.pot-=1000}
 p.reach=false;p.ippatsu=false;item.reach=false;g.last.reachPending=false
}
function settle(g,winners,from,now){
 if(winners.length)cancelReachOnRon(g,from);
 const n=g.players.length;g.winFrom=from;g.results=[];
 for(const i of winners){const p=g.players[i],score=roleScore(p,from===null?p.hand:[...p.hand,g.last.t],from===null,g.dora,g.settings.requireYaku===true,{lastWall:g.wall.length===0&&(from!==null||p.drawn!==null),uraDora:g.uraDora,scoreRules:g.scoreRules??5});if(!score)throw Error('invalid win');
 const payment=plusPaymentPlan({base:score.total,n,winner:i,dealer:g.dealer,from,honba:g.honba,dealerBonus:g.settings.dealerBonus,honbaBonus:g.settings.honbaBonus});
 for(const {i:j,amount} of payment.payments){g.players[j].score-=amount;p.score+=amount}
 g.results.push({i,points:payment.points,roles:score.roles,groups:score.groups,winningTile:from===null?p.drawn:g.last.t,adjustments:payment.adjustments,...(payment.paymentShares?{paymentShares:payment.paymentShares}:{}),...(p.reach&&validTile(g.uraDora)?{uraDora:g.uraDora}:{})})
 }
 if(winners.length&&g.pot){g.players[winners[0]].score+=g.pot;g.results[0].pot=g.pot;g.pot=0}
 g.tenpai=winners.length?[]:g.players.flatMap((p,i)=>waitTiles(p.hand,p.melds,gameTileTypes(g),false,gameRules(g)).length?[i]:[]);
 g.plan=endRoundPlan({n,length:g.settings.length,moves:g.round,honba:g.honba,dealer:g.dealer,scores:g.players.map(p=>p.score),pot:g.pot,negativeBust:g.negativeBust===true},winners,g.tenpai);
 if(g.plan.finalPot){g.players[g.plan.finalPot.i].score+=g.plan.finalPot.amount;g.pot=0}
 g.winWord=!winners.length?'流局':from===null?'ツモ！':winners.length===3?'トリプルロン！':winners.length===2?'ダブロン！':'ロン！';
 if(g.achievement){g.players.forEach((p,i)=>{const a=g.achievement.players[i],w=g.results.find(w=>w.i===i);a.pons+=p.melds.length;if(w){a.wins++;for(const [name] of w.roles){const role=name.replace(/×\d+$/,'');if(role!=='基本の和了'&&!/^(裏|赤)?ドラ$/.test(role)&&!a.roles.includes('plus:'+role))a.roles.push('plus:'+role)}}})}
 g.offers=null;stage(g,'result',now);g.resultReadyAt=now+(!winners.length?1200:from===null?4900:5900)
}
function drawNext(g,now){g.offers=null;if(!g.wall.length){settle(g,[],null,now);return}g.turn=next(g.last.from,g.players.length);stage(g,'draw',now,350)}
function pon(g,i,now){const p=g.players[i],{t,from,index}=g.last;if(!canPon(g,i))return false;for(const q of g.players)q.ippatsu=false;p.melds.push(takePon(p.hand,t,calledSide(i,from,g.players.length)));p.meldSources.push(from);g.players[from].river[index].called=true;p.drawn=null;g.turn=i;g.offers=null;stage(g,'call',now,1650);return true}
function updateDeadline(g){const open=g.offers.filter(o=>o.answer===null);g.deadline=open.length?Math.min(...open.map(o=>o.deadline)):null}
function finishOffers(g,now){const accepted=g.offers.filter(o=>o.answer===true).map(o=>o.i);if(g.phase==='ron'){if(accepted.length){settle(g,g.settings.multi?accepted:accepted.slice(0,1),g.last.from,now);return}startOffers(g,'pon',now);return}
 if(accepted.length&&pon(g,accepted[0],now))return;drawNext(g,now)
}
function startOffers(g,kind,now){
 if(kind==='pon')confirmReach(g);
 const eligible=ordered(g,g.last.from).filter(i=>(kind==='ron'?canRon:canPon)(g,i));
 if(!eligible.length){if(kind==='ron')startOffers(g,'pon',now);else drawNext(g,now);return}
 stage(g,kind,now);g.offers=eligible.map(i=>{const p=g.players[i];const answer=p.cpu?(kind==='ron'?cpuAcceptWin(g.settings.cpuDifficulty,'ron',g.wall.length,g.players.length,()=>randomIndex(100)/100,gameRules(g)>=10):wantsPon(g,i)):null;if(kind==='ron'&&p.cpu&&answer===false&&g.settings.furiten)p.furitenPassed=true;return {i,answer,deadline:p.cpu?null:now+g.settings.limit*1000+p.reserve}});
 if(g.offers.every(o=>o.answer!==null))finishOffers(g,now);else updateDeadline(g)
}
function drop(g,i,reach,now){
 const p=g.players[g.turn];if(!Number.isInteger(i)||i<0||i>=p.hand.length||p.hand.length+p.melds.length*3!==WIN_SIZE||typeof reach!=='boolean'||p.reach&&i!==p.hand.length-1)return false;
 if(reach&&(g.wall.length<4||!reachOptions(p,gameTileTypes(g),gameRules(g)).includes(i)))return false;
 if(!autoDrop(p,g))charge(g,p,now);const t=p.hand.splice(i,1)[0];p.hand.sort(tileOrder);p.drawn=null;p.ippatsu=reach;if(reach){p.reach=true}
 const index=p.river.length;p.river.push({t,reach,called:false});g.last={from:g.turn,t,index,...(reach?{reachPending:true}:{})};stage(g,'resolve',now,reach?1800:450);return true
}
export function advanceBodojanPlus(g,now=Date.now()){
 if(!g||g.deadline===null||now<g.deadline)return false;
 if(g.phase==='opening'||g.phase==='call'){turn(g,now);return true}
 if(g.phase==='draw'){const p=g.players[g.turn];if(!p.reach)p.furitenPassed=false;p.hand.sort(tileOrder);p.drawn=g.wall.pop();p.hand.push(p.drawn);turn(g,now);return true}
 if(g.phase==='turn'){const p=g.players[g.turn];if(p.cpu&&canWin(p,g.settings.requireYaku===true,g.wall.length===0,gameRules(g))&&cpuAcceptWin(g.settings.cpuDifficulty,'tsumo',g.wall.length,g.players.length,()=>randomIndex(100)/100,gameRules(g)>=10)){settle(g,[g.turn],null,now);return true}
 const level=g.settings.cpuDifficulty,info=level==='hard'&&p.cpu&&!p.reach?cpuVisibleInfo(g.players,g.turn,g.dora,g.settings.furiten):null,plan=p.cpu&&!p.reach?cpuDiscardPlan(p.hand,p.melds,gameTileTypes(g),g.settings.requireYaku===true,level,info,()=>randomIndex(1000)/1000,gameRules(g)):null;return drop(g,plan?.i??preferredDiscard(p,gameTileTypes(g),g.settings.requireYaku===true,gameRules(g)),!!plan&&g.wall.length>=4&&!p.reach&&!p.melds.length&&p.score>=1000&&plan.w.length>0&&(level!=='hard'||cpuShouldReach(plan,g.wall.length,info,gameRules(g))),now)}
 if(g.phase==='resolve'){startOffers(g,'ron',now);return true}
 if(g.phase==='ron'||g.phase==='pon'){for(const o of g.offers)if(o.answer===null&&now>=o.deadline){o.answer=false;const p=g.players[o.i];if(g.phase==='ron'&&g.settings.furiten)p.furitenPassed=true;charge(g,p,o.deadline)}if(g.offers.every(o=>o.answer!==null))finishOffers(g,now);else updateDeadline(g);return true}
 return false
}
export function bodojanPlusAction(g,id,data,now=Date.now(),allConnected=true){
 const p=g&&player(g,id);if(!p||p.cpu||!data)return false;
 // This is an authenticated presentation preference, not a game action.
 if(data.action==='cv'){
  if(!CVS.includes(data.cv))return false;
  if(p.cv!==data.cv){p.cv=data.cv;if(g.phase!=='setup')refreshCpuCVs(g)}
  // The old setup capability handshake remains setup-only.
  if(g.phase==='setup'&&data.aka===true){p.akaReady=true;if(data.tsuuiisou===true)p.tsuuiisouReady=true}if(data.honorUnified===true)p.honorUnifiedReady=true;
  return true;
 }
 if(data.stamp!==g.stamp)return false;
 if(data.action==='aka-ready'&&g.phase==='result'){p.akaReady=true;if(data.tsuuiisou===true)p.tsuuiisouReady=true;if(data.honorUnified===true)p.honorUnifiedReady=true;return true}
 if(g.phase==='setup'){
  if(data.action==='avatar'||data.action==='cpu-avatar'){const q=data.action==='avatar'?p:id===g.hostId?player(g,data.cpuId):null;if(!q||data.action==='cpu-avatar'&&!q.cpu||!validAvatar(data.avatar))return false;const other=g.players.find(x=>x!==q&&x.avatar===data.avatar);if(other&&!other.cpu)return false;const old=q.avatar;q.avatar=data.avatar;if(other)other.avatar=old;return true}
  if(data.action==='settings'&&id===g.hostId&&validSettings(data.settings)&&(data.settings.picks.length===7||g.settings.picks.length===6)&&resize(g,data.settings.seats,data.settings.picks)){const {seats,length,multi,furiten,limit,picks}=data.settings,requireYaku=data.settings.requireYaku??(g.settings.requireYaku===true),cpuDifficulty=data.settings.cpuDifficulty??g.settings.cpuDifficulty??'normal',dealerBonus=data.settings.dealerBonus??(g.settings.dealerBonus===true),honbaBonus=true;g.settings={seats,length,multi,furiten,requireYaku,cpuDifficulty,dealerBonus,honbaBonus,limit,picks:picks.slice()};return true}
  if(data.action==='begin'&&id===g.hostId&&allConnected){g.scoreRules=scoreRulesForMatch(g,p,data);g.negativeBust=true;g.settings.honbaBonus=true;g.dealer=randomIndex(g.players.length);assignVoices(g);startAchievementMatch(g);opening(g,now);return true}
  return false
 }
 if(g.deadline!==null&&now>=g.deadline)return false;
 if(g.phase==='turn'&&g.players[g.turn]===p){if(data.action==='discard')return drop(g,data.index,data.reach,now);if(data.action==='tsumo'&&canWin(p,g.settings.requireYaku===true,g.wall.length===0,gameRules(g))){charge(g,p,now);settle(g,[g.turn],null,now);return true}}
 if((g.phase==='ron'||g.phase==='pon')&&data.action===g.phase&&typeof data.accept==='boolean'){const o=g.offers.find(o=>g.players[o.i]===p&&o.answer===null);if(!o||now>=o.deadline)return false;o.answer=data.accept;if(!data.accept&&g.phase==='ron'&&g.settings.furiten)p.furitenPassed=true;charge(g,p,now);if(g.offers.every(o=>o.answer!==null))finishOffers(g,now);else updateDeadline(g);return true}
 if(g.phase==='result'&&id===g.hostId&&now>=g.resultReadyAt&&allConnected){
  if(data.action==='next'&&!g.plan.finished){g.round=g.plan.moves;g.honba=g.plan.honba;g.dealer=g.plan.dealer;opening(g,now);return true}
  if(data.action==='rematch'&&g.plan.finished){g.scoreRules=scoreRulesForMatch(g,p,data);g.negativeBust=true;g.settings.honbaBonus=true;g.round=0;g.honba=0;g.pot=0;g.dealer=randomIndex(g.players.length);for(const p of g.players)p.score=START;assignVoices(g);startAchievementMatch(g);opening(g,now);return true}
 }
 return false
}
export function bodojanPlusView(g,id,now=Date.now()){
 if(!g)return null;const i=g.players.findIndex(p=>p.id===id);if(i<0)return null;const p=g.players[i],offer=(g.phase==='ron'||g.phase==='pon')?g.offers.find(o=>o.i===i&&o.answer===null):null,ownTurn=g.phase==='turn'&&g.turn===i;
 const myClock=offer?{start:g.phaseStart,deadline:offer.deadline,reserve:p.reserve}:ownTurn&&!autoDrop(p,g)?{start:g.phaseStart,deadline:g.deadline,reserve:p.reserve}:null;
 return {achievement:achievementResult(g,i,g.phase==='result'&&g.plan?.finished),cvProtocol:1,akaProtocol:1,akaReady:g.players.every(q=>q.cpu||q.akaReady===true),honorUnifiedProtocol:1,honorUnifiedReady:g.players.every(q=>q.cpu||q.honorUnifiedReady===true),tsuuiisouProtocol:1,tsuuiisouReady:g.players.every(q=>q.cpu||q.tsuuiisouReady===true),tileTypes:gameTileTypes(g),scoreRules:g.phase==='setup'?(g.settings.picks.length===7?15:13):gameRules(g),negativeBust:g.phase==='setup'||g.negativeBust===true,phase:g.phase,stamp:g.stamp,phaseStart:g.phaseStart,serverNow:now,deadline:g.phase==='opening'?g.deadline:null,settings:{...g.settings,requireYaku:g.settings.requireYaku===true,cpuDifficulty:g.settings.cpuDifficulty||'normal',dealerBonus:g.settings.dealerBonus===true,honbaBonus:g.phase==='setup'||g.settings.honbaBonus===true,picks:g.settings.picks.slice()},serial:g.serial,round:g.round,honba:g.honba,dealer:g.dealer,turn:g.turn,pot:g.pot,dora:baseTile(g.dora),wallCount:g.wall.length,last:g.last?{...g.last,t:baseTile(g.last.t)}:null,
 players:g.players.map((q,j)=>({id:q.id,name:q.name,cpu:q.cpu,avatar:q.avatar,cv:q.cv,akaReady:q.akaReady===true,tsuuiisouReady:q.tsuuiisouReady===true,honorUnifiedReady:q.honorUnifiedReady===true,score:q.score,count:q.hand.length,drawn:q.drawn!==null,river:q.river.map(x=>({...x,t:baseTile(x.t)})),melds:q.melds.map(m=>m.map(baseTile)),meldSources:q.meldSources.slice(),reach:q.reach,ippatsu:q.ippatsu===true,...(i===j?{hand:q.hand.map(baseTile),drawnTile:baseTile(q.drawn),furitenPassed:q.furitenPassed}: {})})),
 myOffer:offer?g.phase:null,myClock,myReserve:p.reserve,results:g.results.map(r=>({...r,roles:r.roles.map(x=>x.slice()),groups:r.groups.map(x=>x.map(baseTile)),winningTile:baseTile(r.winningTile),...(r.uraDora!==undefined?{uraDora:baseTile(r.uraDora)}:{})})),before:g.before.slice(),plan:g.plan?{...g.plan}:null,tenpai:g.tenpai.slice(),winFrom:g.winFrom,winWord:g.winWord,resultReadyAt:g.resultReadyAt,
  ...(gameRules(g)>=13?{akaTiles:{dora:g.dora,last:g.last?{...g.last}:null,players:g.players.map((q,j)=>({river:q.river.map(x=>({...x})),melds:q.melds.map(m=>m.slice()),...(i===j?{hand:q.hand.slice(),drawnTile:q.drawn}:{})})),results:g.results.map(r=>({groups:r.groups.map(g=>g.slice()),winningTile:r.winningTile,...(r.uraDora!==undefined?{uraDora:r.uraDora}:{})}))}}:{})}
}
export {complete,waitTiles,roleScore,endRoundPlan,plusPaymentPlan};
