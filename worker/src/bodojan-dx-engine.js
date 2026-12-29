/* Bodojan Plus 11-tile authoritative engine. Rules mirror DX v0.014. No client hands or scores accepted. */
const TILE_TYPES=34,COPIES=4,WIN_SIZE=11,REST_SIZE=10,MAX_MELDS=3;
const activeTileTypes=TILE_TYPES,activeScoreRules=13;
const isRed=t=>Number.isInteger(t)&&t>=34&&t<=36;
const baseTile=t=>isRed(t)?4+9*(t-34):t;
const sameTile=(a,b)=>baseTile(a)===baseTile(b);
const tileOrder=(a,b)=>baseTile(a)-baseTile(b)||a-b;
const isHonor=t=>baseTile(t)>=27&&baseTile(t)<TILE_TYPES,suit=t=>isHonor(t)?baseTile(t)-24:Math.floor(baseTile(t)/9),rank=t=>isHonor(t)?0:baseTile(t)%9+1;
function doraNext(t){const b=baseTile(t);if(b<27)return Math.floor(b/9)*9+(b%9+1)%9;if(b<31)return 27+(b-27+1)%4;return 31+(b-31+1)%3}
function plusDeck(types=TILE_TYPES,scoreRules=13){return Array.from({length:types*COPIES},(_,i)=>{const t=Math.floor(i/COPIES);return t<27&&t%9===4&&i%COPIES===0?34+Math.floor(t/9):t})}
// Preserve every red physical tile in the scored decomposition; the partitions themselves are canonical.
function redGroups(groups,hand){
 const left=new Set(hand.filter(isRed));if(!left.size)return groups;return groups.map(g=>g.map(t=>{const red=34+Math.floor(t/9);if(t<27&&t%9===4&&left.has(red)){left.delete(red);return red}return t}))
}
function takePon(h,t,side=2){
 const taken=[];for(let k=0;k<2;k++){const i=h.findIndex(v=>sameTile(v,t)&&isRed(v)),j=i>=0?i:h.findIndex(v=>sameTile(v,t));if(j<0)return null;taken.push(h.splice(j,1)[0])}
 taken.sort(tileOrder);taken.splice(side,0,t);return taken
}
const calledSide=(caller,source,n)=>{const d=(source-caller+n)%n;return n===2?1:n===3?(d===1?1:2):d-1};
function counts(h,types=activeTileTypes){let a=Array(types).fill(0);for(const t of h)a[baseTile(t)]++;return a}
const validTile=t=>Number.isInteger(t)&&t>=0&&baseTile(t)<activeTileTypes;
const triplet=g=>(g.length===3||g.length===4)&&g.every(t=>sameTile(g[0],t));
// A kan occupies one logical meld (three slots) although it contains four physical tiles.
const openCount=(melds,kinds=[])=>melds.filter((_,i)=>kinds[i]!=='ankan').length;
const isClosed=p=>openCount(p.melds,p.meldKinds)===0;
const withMeldKinds=(ctx,p)=>({...ctx,meldKinds:p.meldKinds||[]});
function removeTiles(hand,tiles){const h=hand.slice();for(const t of tiles){const j=h.indexOf(t);if(j<0)return null;h.splice(j,1)}return h}
function callOptions(hand,t,canChi,canKan){
 const matches=hand.filter(v=>sameTile(v,t)).sort((a,b)=>Number(isRed(b))-Number(isRed(a))||tileOrder(a,b)),out=[];
 if(matches.length>=2)out.push({kind:'pon',tiles:matches.slice(0,2)});
 if(canKan&&matches.length>=3)out.push({kind:'minkan',tiles:matches.slice(0,3)});
 if(canChi&&!isHonor(t)){const b=baseTile(t),start=Math.floor(b/9)*9;
  for(let k=b-2;k<=b;k++){if(k<start||k+2>=start+9)continue;const missing=[k,k+1,k+2].filter(x=>x!==b),a=[...new Set(hand.filter(v=>sameTile(v,missing[0])))],c=[...new Set(hand.filter(v=>sameTile(v,missing[1])))];for(const x of a)for(const y of c)out.push({kind:'chi',tiles:[x,y].sort(tileOrder)})}
 }
 return out
}
function selfKanOptions(p,scoreRules=activeScoreRules,ctx=winds()){
 if(p.drawn===null||p.drawn===undefined||p.hand.length+p.melds.length*3!==WIN_SIZE)return [];
 const a=counts(p.hand),out=[];
 for(let t=0;t<TILE_TYPES;t++)if(a[t]===4&&p.melds.length<MAX_MELDS){
  let legal=true;
  if(p.reach){
   // Riichi may only declare a concealed kan of the drawn fourth tile when
   // its wait set and the pre-existing triplet in every winning shape stay intact.
   if(!sameTile(p.drawn,t))legal=false;
   else{const before=p.hand.slice(0,-1),after=p.hand.filter(v=>!sameTile(v,t)),kinds=[...(p.meldKinds||p.melds.map(()=> 'pon')),'ankan'];
    const old=waitTiles(before,p.melds,false,scoreRules,withMeldKinds(ctx,p)),now=waitTiles(after,[...p.melds,p.hand.filter(v=>sameTile(v,t))],false,scoreRules,{...ctx,meldKinds:kinds});
    legal=old.length>0&&old.length===now.length&&old.every((v,i)=>v===now[i]&&partitions([...before,v],scoreRules).every(gs=>gs.some(g=>g.length===3&&triplet(g)&&sameTile(g[0],t))));
   }
  }
  if(legal)out.push({kind:'ankan',tile:t});
 }
 if(!p.reach)for(let i=0;i<p.melds.length;i++){const g=p.melds[i];if(g.length===3&&triplet(g)&&(p.meldKinds?.[i]??'pon')==='pon'&&a[baseTile(g[0])]>0)out.push({kind:'kakan',tile:baseTile(g[0])})}
 return out
}
const sequence=g=>g.length===3&&!isHonor(g[0])&&rank(g[0])<=7&&baseTile(g[1])===baseTile(g[0])+1&&baseTile(g[2])===baseTile(g[0])+2;
// Eleven tiles cannot form four or seven distinct pairs.
const fourPairGroups=()=>null,fourPairQuality=()=>0,fourPairReady=()=>false;
function partitions(h,scoreRules=activeScoreRules){
 if(h.length%3!==2||!h.every(validTile))return [];
 const a=counts(h),out=[];if(a.some(n=>n>COPIES))return out;
 function rec(gs,pair){const t=a.findIndex(n=>n>0);if(t<0){out.push([...gs,pair]);return}
  if(a[t]>=3){a[t]-=3;rec([...gs,[t,t,t]],pair);a[t]+=3}
  if(!isHonor(t)&&rank(t)<=7&&a[t+1]&&a[t+2]){a[t]--;a[t+1]--;a[t+2]--;rec([...gs,[t,t+1,t+2]],pair);a[t]++;a[t+1]++;a[t+2]++}
 }
 for(let t=0;t<activeTileTypes;t++)if(a[t]>=2){a[t]-=2;rec([],[t,t]);a[t]+=2}
 if(scoreRules>=7){const pairs=fourPairGroups(h);if(pairs)out.push(pairs)}
 return out
}
function complete(h,melds=[],requireYaku=false,scoreRules=activeScoreRules,ctx=winds()){return melds.length<=MAX_MELDS&&melds.every(g=>g.every(validTile)&&(triplet(g)||sequence(g)))&&h.length+melds.length*3===WIN_SIZE&&h.every(validTile)&&counts(h.concat(melds.flat())).every(n=>n<=COPIES)&&partitions(h,scoreRules).some(part=>!requireYaku||!openCount(melds,ctx.meldKinds)||groupRoles([...melds,...part],openCount(melds,ctx.meldKinds),scoreRules,h.at(-1),false,false,ctx).some(Boolean))}
const waitCache=new Map(),reachCache=new Map(),tenpaiCache=new Map();
function cacheSet(cache,key,value,max){if(cache.size>=max)cache.delete(cache.keys().next().value);cache.set(key,value);return value}
function meldKey(melds){return melds.map(g=>g.join(',')).sort().join('|')}
function waitTiles(h,melds=[],requireYaku=false,scoreRules=activeScoreRules,ctx=winds()){
 if(h.length+melds.length*3!==REST_SIZE)return [];
 const key=activeTileTypes+':'+scoreRules+':'+Number(requireYaku&&openCount(melds,ctx.meldKinds)>0)+':'+openCount(melds,ctx.meldKinds)+':'+ctx.roundWind+','+ctx.seatWind+':'+h.slice().sort((a,b)=>a-b).join(',')+';'+meldKey(melds);
 if(waitCache.has(key))return waitCache.get(key);
 const a=counts(h.concat(melds.flat()));
 return cacheSet(waitCache,key,Array.from({length:activeTileTypes},(_,t)=>t).filter(t=>a[t]<COPIES&&complete([...h,t],melds,requireYaku,scoreRules,ctx)),2048)
}
function tenpaiDiscards(p,requireYaku=false,scoreRules=activeScoreRules,ctx=winds()){
 if(p.hand.length+p.melds.length*3!==WIN_SIZE)return [];
 ctx=withMeldKinds(ctx,p);
 const key=activeTileTypes+':'+scoreRules+':'+Number(requireYaku&&openCount(p.melds,p.meldKinds)>0)+':'+openCount(p.melds,p.meldKinds)+':'+ctx.roundWind+','+ctx.seatWind+':'+p.hand.join(',')+';'+meldKey(p.melds);
 if(tenpaiCache.has(key))return tenpaiCache.get(key);
 return cacheSet(tenpaiCache,key,p.hand.map((_,i)=>waitTiles(p.hand.filter((_,j)=>j!==i),p.melds,requireYaku,scoreRules,ctx)),256)
}
function preferredDiscard(p,tileTypes=TILE_TYPES,requireYaku=false,scoreRules=activeScoreRules,ctx=winds()){
 const last=p.hand.length-1;if(p.reach)return last;
 const options=tenpaiDiscards(p,requireYaku,scoreRules,ctx);
 if(options[last]?.length)return last;
 let best=-1;for(let i=0;i<options.length;i++)if(options[i].length&& (best<0||options[i].length>options[best].length))best=i;
 return best<0?last:best
}
function reachOptions(p,tileTypes=TILE_TYPES,scoreRules=activeScoreRules){
 if(p.reach||!isClosed(p)||p.score<1000)return [];
 const key=activeTileTypes+':'+scoreRules+':'+p.hand.join(',')+';'+meldKey(p.melds);
 if(reachCache.has(key))return reachCache.get(key);
 return cacheSet(reachCache,key,tenpaiDiscards(p,false,scoreRules).flatMap((w,i)=>w.length?[i]:[]),256)
}
const allPatterns=[...Array.from({length:TILE_TYPES},(_,t)=>[t,t,t]),...Array.from({length:3},(_,s)=>Array.from({length:7},(_,r)=>[9*s+r,9*s+r+1,9*s+r+2])).flat()];
/* Exact local overlap with every valid combination of 0–2 melds and 0–1 pair.
   Dynamic programming combines suits so CPU reserves a pair instead of chasing three sets. */
const qualityCache=new Map(),localTargets=new Map();
function makeLocalTargets(len){const patterns=[...Array.from({length:len},(_,t)=>[t,t,t]),...(len===9?Array.from({length:7},(_,t)=>[t,t+1,t+2]):[])],out=Array.from({length:4},()=>[[],[]]),a=Array(len).fill(0);
 function rec(start,m){out[m][0].push(a.slice());for(let t=0;t<len;t++)if(a[t]<=2){a[t]+=2;out[m][1].push(a.slice());a[t]-=2}if(m===MAX_MELDS)return;
  for(let i=start;i<patterns.length;i++){const g=patterns[i];g.forEach(t=>a[t]++);if(a.every(n=>n<=COPIES))rec(i,m+1);g.forEach(t=>a[t]--);}}
 rec(0,0);return out
}
for(const len of [9,7])localTargets.set(len,makeLocalTargets(len));
function suitQuality(a){const key=a.length+':'+a.join('');if(qualityCache.has(key))return qualityCache.get(key);const available=a.reduce((s,n)=>s+n,0),out=localTargets.get(a.length).map((ps,m)=>ps.map((targets,p)=>{let best=0;for(const t of targets){let v=0;for(let i=0;i<a.length;i++)v+=Math.min(a[i],t[i]);best=Math.max(best,v);if(best===Math.min(available,m*3+p*2))break}return best}));if(qualityCache.size>30000)qualityCache.clear();qualityCache.set(key,out);return out}
function quality(h,melds=[],scoreRules=activeScoreRules){const a=counts(h),qs=[a.slice(0,9),a.slice(9,18),a.slice(18,27),a.slice(27)].map(suitQuality),n=MAX_MELDS-melds.length;if(n<0)return 0;let dp=Array.from({length:n+1},()=>[-Infinity,-Infinity]);dp[0][0]=0;for(const q of qs){const next=Array.from({length:n+1},()=>[-Infinity,-Infinity]);for(let m=0;m<=n;m++)for(let p=0;p<2;p++)for(let k=0;k<=n-m;k++)for(let j=0;j<=1-p;j++)next[m+k][p+j]=Math.max(next[m+k][p+j],dp[m][p]+q[k][j]);dp=next}return Math.max(dp[n][1],scoreRules>=7&&!melds.length?fourPairQuality(h):0)}
function discardPlan(h,melds,requireYaku=false,scoreRules=activeScoreRules,ctx=winds()){let best=null;const seen=new Set();for(let i=0;i<h.length;i++){if(seen.has(h[i]))continue;seen.add(h[i]);let rest=h.filter((_,j)=>j!==i),w=waitTiles(rest,melds,requireYaku,scoreRules,ctx),q=qualityFor(rest,melds,requireYaku,activeTileTypes,scoreRules)*100+w.length*9;const a=counts(rest);q+=a.reduce((v,n,t)=>v+(n>=2?2:0)+(!isHonor(t)&&rank(t)<9&&n&&a[t+1]?1:0),0)/10;if(scoreRules>=13&&isRed(h[i]))q-=2;if(!best||q>best.q)best={i,q,w}}return best}
// CPU levels only affect voluntary CPU choices; human assistance, timeouts and
// all legal wins retain the original rules. Hard evaluates only visible tiles.
function cpuVisibleInfo(players,i,dora,furiten=false,doraIndicator=null,ctx=winds()){
 const p=players[i],seen=counts(p.hand),threats=[];
 for(const indicator of Array.isArray(doraIndicator)?doraIndicator:[doraIndicator])if(validTile(indicator))seen[baseTile(indicator)]++;
 for(let j=0;j<players.length;j++){
  const q=players[j];
  for(const m of q.melds)for(const t of m)seen[baseTile(t)]++;
  for(const r of q.river)if(!r.called)seen[baseTile(r.t)]++;
  if(furiten&&j!==i&&q.reach)threats.push(new Set(q.river.map(r=>baseTile(r.t))));
 }
 return {available:seen.map(n=>Math.max(0,COPIES-n)),ownRiver:new Set(p.river.map(r=>baseTile(r.t))),threats,dora,furiten,ctx,reached:players.filter((q,j)=>j!==i&&q.reach).length};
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
 // DX keeps early opportunities for beginners, but takes more wins when
 // roughly fourteen, ten, six, and three draws per seat remain. Legal wins only.
 if(lateBoost){
  const chance=remaining<=seats*3?1:remaining<=seats*6?(kind==='ron'?0.90:1):remaining<=seats*10?(kind==='ron'?0.75:0.90):remaining<=seats*14?(kind==='ron'?0.45:0.55):0.35;
  return rng()<chance;
 }
 const late=remaining<=seats*3;
 return rng()<(kind==='ron'?(late?0.55:0.35):(late?0.60:0.35));
}
// Rules 9: use the actual scoring function on each still-available winning tile.
function cpuWaitValue(rest,melds,w,available,dora,requireYaku,scoreRules,ctx=winds()){
 let live=0,weighted=0,damaLive=0;
 for(const t of w){const n=available[t]||0;if(!n)continue;
  const dama=roleScore({melds,meldKinds:ctx.meldKinds,reach:false,ippatsu:false},[...rest,t],false,dora,requireYaku,{scoreRules,winds:ctx,doras:ctx.doras});if(dama)damaLive+=n;const score=dama||(!openCount(melds,ctx.meldKinds)?roleScore({melds,meldKinds:ctx.meldKinds,reach:true,ippatsu:false},[...rest,t],false,dora,requireYaku,{scoreRules,winds:ctx,doras:ctx.doras}):null);
  if(score){live+=n;weighted+=n*score.total}
 }
 return {live,damaLive,mean:live?weighted/live:0};
}
// Only small bonuses before tenpai: don't lose a full step chasing a rare role.
function cpuRolePotential(rest,melds,available,dora){
 const all=rest.concat(melds.flat()),a=counts(all),colors=[0,0,0],honors=all.filter(isHonor).length;
 let middle=0,trip=0,pairs=0;
 for(const t of all)if(!isHonor(t)){colors[suit(t)]++;if(rank(t)>1&&rank(t)<9)middle++}
 for(let t=0;t<a.length;t++){if(a[t]>=2){pairs++;if(a[t]>=3||available[t]>0)trip+=a[t]>=3?3:2}}
 const max=Math.max(...colors),flush=max>=5?12+(max-5)*5:0,mixed=max>=3&&honors>=2&&max+honors>=6?12:0;
 const toitoi=trip>=4?10+(trip-4)*3:0,pairValue=!melds.length&&pairs>=3?10:0;
 return Math.min(44,Math.max(flush,mixed,toitoi,pairValue)+(middle>=6?10:middle>=5?5:0)+(validTile(dora)?a[baseTile(dora)]*3:0));
}
// Small, visible-tile-aware tie breakers for the additional eight-tile roles.
 // Never assign them to a worse-shape discard or a completed wait.
function cpuExtraRolePotential(rest,melds,available){
 const all=rest.concat(melds.flat()),a=counts(all);
 const edge=t=>!isHonor(t)&&(rank(t)===1||rank(t)===9);
 const terminals=all.filter(edge).length,honors=all.filter(isHonor).length;
 let ittsu=0;for(let i=0;i<27;i+=9){let n=0;for(let j=i;j<i+9;j++)if(a[j])n++;ittsu=Math.max(ittsu,n>=5?n*2:0)}
 return Math.min(18,Math.max(terminals+honors>=7?12:0,ittsu,honors>=6?12:0));
}
// A dama hand keeps flexibility and can take ron immediately. Prefer riichi for
// low-value/wide waits, and conceal a strong narrow or threatened late hand.
function cpuShouldReach(plan,remaining,info,scoreRules){
 if(!plan.live||plan.ronBlocked)return false;
 if(plan.damaLive===0)return true;
 if(scoreRules<9)return true;
 if(plan.mean>=3200&&(plan.live<=3||remaining<=12||(info?.reached||0)>0))return false;
 if(plan.mean>=2200&&remaining<=8&&plan.live<=2)return false;
 return true;
}
function cpuDiscardPlan(h,melds,tileTypes=activeTileTypes,requireYaku=false,level='normal',info=null,rng=Math.random,scoreRules=activeScoreRules,ctx=info?.ctx??winds()){
 if(level!=='easy'&&level!=='hard')return discardPlan(h,melds,requireYaku,scoreRules,ctx);
 const candidates=[],seen=new Set();
 for(let i=0;i<h.length;i++){
  if(seen.has(h[i]))continue;seen.add(h[i]);
  const rest=h.filter((_,j)=>j!==i),w=waitTiles(rest,melds,requireYaku,scoreRules,ctx),shape=qualityFor(rest,melds,requireYaku,tileTypes,scoreRules),a=counts(rest);
  const tie=a.reduce((v,n,t)=>v+(n>=2?2:0)+(!isHonor(t)&&rank(t)<9&&n&&a[t+1]?1:0),0)/10;
  candidates.push({i,q:shape*100+w.length*9+tie-(scoreRules>=13&&isRed(h[i])?2:0),w,rest,shape,tie});
 }
 if(!candidates.length)return null;
 candidates.sort((a,b)=>b.q-a.q||a.i-b.i);
 const best=candidates[0];
 if(level==='easy'){
  // Beginners' opponents don't play perfectly, but preserve existing
  // tenpai when choosing a plausible alternate shape.
  const alternatives=candidates.slice(1).filter(c=>c.shape>=best.shape-1&&(!best.w.length||c.w.length));
  // An 11-tile hand takes longer to complete than an eight-tile hand.
  // Keep the easy CPU imperfect, but reduce needless loss of shape.
  const pick=alternatives.length&&rng()<0.40?alternatives[Math.floor(rng()*alternatives.length)]:best;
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
  if((ctx.doras||[info?.dora]).some(d=>sameTile(h[i],d)))q-=1;
  if(scoreRules>=9){
   if(live){
    const v=cpuWaitValue(rest,melds,w,available,info?.dora,requireYaku,scoreRules,ctx);
    c.mean=v.mean;c.damaLive=v.damaLive;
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
 const c=candidates[0];return {i:c.i,q:c.q,w:c.w,live:c.live,ronBlocked:c.ronBlocked,...(scoreRules>=9?{mean:c.mean||0,damaLive:c.damaLive}:{})};
}
const bonusDefs=[
 ['トイトイ',2,'3組とも刻子。ポン可。'],['チンイツ',6,'全牌が同じ数字色。鳴き5翻。'],['三色同順',2,'3色で同じ順子。鳴き1翻。'],['三色同刻',2,'3色で同じ数字の刻子。'],['タンヤオ(中の数字)',1,'すべて2〜8の数字。鳴き可。'],['ヤクハイ',1,'白・發・中、場風・自風の刻子。重なる風は2翻。'],['ホンイツ',3,'同じ数字色と字牌。鳴き2翻。'],['イーペーコー',1,'同じ色・数字の順子2組。門前。'],['ダイサンゲン',13,'白・發・中の刻子3組。役満。'],['チャンタ',2,'すべての組に端数字か字牌を含み、順子と字牌を含む。鳴き1翻。'],['ジュンチャン',3,'すべての組に1か9を含み、順子あり、字牌なし。鳴き2翻。'],['ホンロウトウ',2,'数字1・9と字牌のみ。両方含む。'],['イッツー',2,'同じ数字色の123・456・789。鳴き1翻。'],['ピンフ',1,'門前・全順子・役牌でない雀頭・両面待ち。'],['サンアンコー',2,'暗刻子3組。ツモか雀頭ロン。'],['ショウサンゲン',2,'白・發・中のうち刻子2組＋残りが雀頭。'],['チンロウトウ',13,'すべての牌が数字1か9。役満。'],['ツーイーソー',13,'すべて字牌。役満。'],['ショウスーシー',13,'風牌3種を刻子・槓子、残りの風牌を雀頭。役満。'],['リューイーソー',13,'索子2・3・4・6・8と發だけ。役満。']
];
function bonusPoints(i,scoreRules=13,open=0){return bonusDefs[i][1]-(open&&[1,2,6,9,10,12].includes(i)?1:0)}
function winds(seat=0,dealer=0,n=4,round=0){return {roundWind:27+Math.min(3,Math.floor(round/n)),seatWind:27+(dealer-seat+n)%n}}
function valueHonor(t,ctx){return Number(t>=31&&t<=33)+Number(t===ctx?.roundWind)+Number(t===ctx?.seatWind)}
function pinfuEnds(ms){return ms.flatMap(g=>[...(rank(g[2])<9?[g[0]]:[]),...(rank(g[0])>1?[g[2]]:[])])}
function groupRoles(gs,openCount=0,scoreRules=activeScoreRules,winning=null,tsumo=false,preview=false,ctx={}){
 gs=gs.map(g=>g.map(baseTile));winning=baseTile(winning);
 const all=gs.flat(),ms=gs.filter(g=>g.length>=3),pair=gs.find(g=>g.length===2),normal=ms.length===3;
 const trip=normal&&ms.every(triplet),seq=normal&&ms.every(sequence),closed=!openCount;
 const numeric=all.filter(t=>!isHonor(t)),honor=all.some(isHonor),edge=t=>!isHonor(t)&&(rank(t)===1||rank(t)===9),end=t=>edge(t)||isHonor(t);
 const single=numeric.length&&numeric.every(t=>suit(t)===suit(numeric[0])),same=normal&&ms.every(g=>!isHonor(g[0]))&&new Set(ms.map(g=>suit(g[0]))).size===3&&ms.every(g=>rank(g[0])===rank(ms[0][0]));
 const dragonTrip=ms.filter(g=>triplet(g)&&g[0]>=31&&g[0]<=33).length,dragonPair=pair&&pair[0]>=31&&pair[0]<=33;
 const everyGroupEnd=normal&&gs.every(g=>g.some(end)),anySeq=ms.some(sequence);
 const iipei=closed&&ms.some((g,i)=>sequence(g)&&ms.some((h,j)=>j>i&&sequence(h)&&h[0]===g[0]));
 const itsu=seq&&ms.every(g=>suit(g[0])===suit(ms[0][0]))&&new Set(ms.map(g=>rank(g[0]))).size===3&&ms.every(g=>[1,4,7].includes(rank(g[0])));
 const pinfu=closed&&seq&&pair&&!valueHonor(pair[0],ctx)&&(preview||pinfuEnds(ms).includes(winning));
 const anko=closed&&trip&&(preview||winning!==null&&(tsumo||pair?.includes(winning)));
 let y=[trip,single&&!honor,same&&seq,same&&trip,all.every(t=>!isHonor(t)&&rank(t)>1&&rank(t)<9),ms.filter(triplet).reduce((sum,g)=>sum+valueHonor(g[0],ctx),0),single&&honor,iipei,dragonTrip===3,anySeq&&honor&&everyGroupEnd,anySeq&&!honor&&everyGroupEnd,honor&&numeric.length&&all.every(end),itsu,pinfu,anko,dragonTrip===2&&dragonPair,all.every(edge)].map(Number);
 if(scoreRules>=14)y.push(Number(all.every(isHonor)),Number(normal&&trip&&ms.every(g=>g[0]>=27&&g[0]<=30)&&pair&&pair[0]>=27&&pair[0]<=30),Number(all.every(t=>[19,20,21,23,25,32].includes(t))));
 // Rare named configurations take visual precedence; one yakuman maximum.
 const idx=[8,18,17,19,16].find(i=>y[i]);if(idx!==undefined)y=y.map((_,j)=>Number(j===idx));return y
}
// Distance-to-shape remains responsive; Hard retains visible role tie-breaks.
function qualityFor(h,melds,requireYaku=false,tileTypes=activeTileTypes,scoreRules=activeScoreRules){return quality(h,melds,scoreRules)}
function dxBasePoints(han){return han>=13?8000:han>=11?6000:han>=8?4000:han>=6?3000:han>=5?2000:Math.min(2000,30*2**(han+2))}
const dxRound100=n=>Math.ceil(n/100)*100;
function roleScore(p,full,tsumo,dora,requireYaku=false,extra={}){
 const lastWall=extra.lastWall===true,scoreRules=extra.scoreRules??activeScoreRules;
 if(!complete(full,p.melds,false,scoreRules))return null;
 const ctx=withMeldKinds(extra.winds??winds(),p),opens=openCount(p.melds,p.meldKinds),closed=opens===0,enhanced=scoreRules>=14;let best=null;
 for(const part of partitions(full,scoreRules)){
  const gs=[...p.melds,...part],yaku=groupRoles(gs,opens,scoreRules,full.at(-1),tsumo,false,ctx);
  const firstWin=enhanced&&tsumo&&closed&&['天和','地和'].includes(extra.firstWin)?extra.firstWin:null;const yakuman=yaku[8]||yaku[16]||yaku[17]||yaku[18]||yaku[19]||firstWin;let roles=[];
  if(!yakuman){
   if(p.reach){roles.push(enhanced&&p.doubleReach?['ダブルリーチ',2]:['リーチ',1]);if(p.ippatsu)roles.push(['一発',1])}
   if(lastWall&&!extra.rinshan&&!extra.chankan)roles.push([tsumo?'海底':'河底',1]);
   if(enhanced&&tsumo&&extra.rinshan)roles.push(['リンシャン',1]);if(enhanced&&!tsumo&&extra.chankan)roles.push(['チャンカン',1]);
   if(tsumo&&closed)roles.push(['門前ツモ',1])
  }
  if(firstWin)roles.push([firstWin,13]);else yaku.forEach((v,i)=>{if(!v)return;
   if(i===5&&enhanced){const honorNames=['東','南','西','北','白','發','中'];for(const g of gs.filter(triplet)){const t=baseTile(g[0]),name=honorNames[t-27];if(t>=31&&t<=33)roles.push(['ヤクハイ('+name+')',1]);if(t===ctx.roundWind)roles.push(['ヤクハイ(場風・'+name+')',1]);if(t===ctx.seatWind)roles.push(['ヤクハイ(自風・'+name+')',1])}}
   else roles.push([bonusDefs[i][0]+(v>1?'×'+v:''),bonusPoints(i,scoreRules,opens)*v])});
  if(!roles.length){if(requireYaku)continue;roles.push(['基本の和了',1])}
  if(!yakuman){
   const all=full.concat(p.melds.flat()).map(baseTile);
   const dc=(enhanced&&Array.isArray(extra.doras)&&extra.doras.length?extra.doras:[dora]).reduce((sum,d)=>sum+all.filter(t=>t===baseTile(d)).length,0);if(dc)roles.push(['ドラ×'+dc,dc]);
   const uc=p.reach?(enhanced&&Array.isArray(extra.uraDoras)?extra.uraDoras:[extra.uraDora]).reduce((sum,d)=>sum+(validTile(d)?all.filter(t=>t===baseTile(d)).length:0),0):0;if(uc)roles.push(['裏ドラ×'+uc,uc]);
   const aka=full.concat(p.melds.flat()).filter(isRed).length;if(aka)roles.push(['赤ドラ×'+aka,aka])
  }
  const han=roles.reduce((sum,r)=>sum+r[1],0),basic=dxBasePoints(han),total=dxRound100(basic*4);
  if(!best||han>best.han)best={roles,han,basic,total,groups:[...p.melds,...redGroups(part,full)]}
 }
 return best
}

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
function plusPaymentPlan({base,han=null,basic=null,n,winner,dealer,from,honba=0,dealerBonus=false,honbaBonus=false}){
 const tsumo=from===null,weighted=dealerBonus&&winner!==dealer,oya=dealerBonus&&winner===dealer;
 basic=basic??(han!==null?dxBasePoints(han):base/4);
 const honbaShare=honbaBonus?Math.max(0,honba)*(tsumo?100:300):0,payments=[];
 if(tsumo){for(let i=0;i<n;i++)if(i!==winner)payments.push({i,amount:dxRound100(basic*(oya||weighted&&i===dealer?2:1))+honbaShare})}
 else payments.push({i:from,amount:dxRound100(basic*(oya?6:4))+honbaShare});
 const points=payments.reduce((sum,p)=>sum+p.amount,0),adjustments=[];
 if(honbaShare)adjustments.push(['本場ボーナス ×'+honba,honbaShare*payments.length]);
 const paymentShares=weighted&&tsumo?{dealer:payments.find(p=>p.i===dealer)?.amount,child:payments.find(p=>p.i!==dealer)?.amount??null}:null;
 return {points,payments,adjustments,paymentShares}
}
export const BODO_DX_ID='bodojan-dx';
const START=25000, RESERVE=20000, CVS=['ichika','kiho','yudai','momo','juri'];
const COLORS_BY_AVATAR=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9,10,11,12,13];
const PLUS_AVATARS=[...Array.from({length:14},(_,i)=>i),15,16,17,18];
const DEFAULT_PICKS=[0,1,3,2,4,5,6,9,15,16];
// Old in-progress matches retain their original physical 96-tile wall.
const gameRules=g=>(g.scoreRules>=14?14:13);
const enhanced=g=>gameRules(g)>=14;
const canKanWall=g=>enhanced(g)&&g.wall.length>0&&(g.kanCount||0)<4&&g.deadWall.length===14;
const gameTileTypes=g=>TILE_TYPES;
const roomWinds=(g,i)=>({...withMeldKinds(winds(i,g.dealer,g.players.length,g.round),g.players[i]),...(enhanced(g)?{doras:g.doras||[g.dora]}:{})});
function randomIndex(n){const a=new Uint32Array(1),max=2**32-2**32%n;do{crypto.getRandomValues(a)}while(a[0]>=max);return a[0]%n}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=randomIndex(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
const validAvatar=i=>Number.isInteger(i)&&PLUS_AVATARS.includes(i);
// An old-only room never gets unfamiliar random CPU IDs just by resizing.
// New Plus choices (player or tile art) explicitly opt the room into the full pool.
const plusRandomAvatars=()=>PLUS_AVATARS;
const validPicks=a=>Array.isArray(a)&&a.length===10&&a.every(validAvatar)&&new Set(a.map(i=>COLORS_BY_AVATAR[i])).size===a.length;
const next=(i,n)=>(i+n-1)%n;
const ordered=(g,from)=>Array.from({length:g.players.length-1},(_,j)=>(from+g.players.length-j-1)%g.players.length);
const player=(g,id)=>g.players.find(p=>p.id===id);
const defaults={seats:4,length:1,multi:true,furiten:true,requireYaku:true,cpuDifficulty:'normal',dealerBonus:true,honbaBonus:true,limit:300,picks:DEFAULT_PICKS};
function validSettings(s){return s&&[0,1,2].includes(s.length)&&typeof s.multi==='boolean'&&typeof s.furiten==='boolean'&&(s.requireYaku===undefined||typeof s.requireYaku==='boolean')&&(s.cpuDifficulty===undefined||['easy','normal','hard'].includes(s.cpuDifficulty))&&(s.dealerBonus===undefined||typeof s.dealerBonus==='boolean')&&(s.honbaBonus===undefined||typeof s.honbaBonus==='boolean')&&[5,10,15,30,60,300].includes(s.limit)&&Number.isInteger(s.seats)&&validPicks(s.picks)}
function freshPlayer(id,name,avatar,cpu=false){return {id,name,avatar,cpu,cv:'ichika',score:START,hand:[],melds:[],meldKinds:[],meldSources:[],meldCalled:[],river:[],reach:false,doubleReach:false,ippatsu:false,rinshan:false,drawn:null,furitenPassed:false,reserve:RESERVE}}
function resize(g,n,picks=g.settings.picks){const humans=g.players.filter(p=>!p.cpu);if(!Number.isInteger(n)||n<humans.length||n>4)return false;const bots=g.players.filter(p=>p.cpu).slice(0,n-humans.length),used=new Set(humans.concat(bots).map(p=>p.avatar));while(humans.length+bots.length<n){let i=1;while(bots.some(p=>p.id==='cpu:'+i))i++;let a=plusRandomAvatars(g,picks).filter(j=>!used.has(j));const avatar=a[randomIndex(a.length)];used.add(avatar);bots.push(freshPlayer('cpu:'+i,'CPU '+i,avatar,true))}g.players=humans.concat(bots);return true}
export function createBodojanDX(members,hostId,now=Date.now()){
 if(members.length<2||members.length>4)throw Error('2〜4人専用');
 const g={hostId,scoreRules:13,dxRules:1,negativeBust:true,phase:'setup',stamp:0,phaseStart:now,deadline:null,players:members.map((m,i)=>freshPlayer(m.id,m.name,i)),settings:{...defaults,picks:DEFAULT_PICKS.slice()},serial:0,round:0,honba:0,dealer:0,turn:0,pot:0,wall:[],deadWall:[],doraIndicator:null,uraIndicator:null,dora:null,uraDora:null,last:null,offers:null,results:[],before:[],plan:null,tenpai:[],winFrom:null,winWord:'',resultReadyAt:null};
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
 g.serial++;g.wall=shuffle(plusDeck(gameTileTypes(g),gameRules(g)));g.deadWall=g.wall.splice(-14);g.doraIndicator=g.deadWall[0];g.uraIndicator=g.deadWall[1];g.dora=doraNext(g.doraIndicator);g.uraDora=doraNext(g.uraIndicator);g.doraIndicators=[g.doraIndicator];g.uraIndicators=[g.uraIndicator];g.doras=[g.dora];g.uraDoras=[g.uraDora];g.hadCall=false;g.kanCount=0;g.pendingKan=null;g.lastCall=null;g.turn=g.dealer;g.last=null;g.offers=null;g.results=[];g.plan=null;g.winFrom=null;g.winWord='';g.tenpai=[];g.before=g.players.map(p=>p.score);
 for(const p of g.players){p.hand=g.wall.splice(0,REST_SIZE).sort(tileOrder);p.melds=[];p.meldKinds=[];p.meldSources=[];p.meldCalled=[];p.river=[];p.reach=false;p.doubleReach=false;p.ippatsu=false;p.rinshan=false;p.drawn=null;p.furitenPassed=false;p.reserve=g.settings.limit>=60?0:RESERVE}
 const p=g.players[g.dealer];p.drawn=g.wall.pop();p.hand.push(p.drawn);stage(g,'opening',now,4700)
}
function firstWin(g,i){const p=g.players[i];return enhanced(g)&&!g.hadCall&&!p.river.length&&!p.melds.length&&p.drawn!==null?(i===g.dealer?'天和':'地和'):null}
function winExtra(g,i,tsumo,reveal=false){
 const p=g.players[i],rinshan=tsumo&&p.rinshan===true,chankan=!tsumo&&g.last?.chankan===true;
 return {lastWall:g.wall.length===0&&!rinshan&&!chankan&&(tsumo?p.drawn!==null:!g.last?.rinshan),scoreRules:gameRules(g),winds:roomWinds(g,i),doras:g.doras,rinshan,chankan,firstWin:tsumo?firstWin(g,i):null,...(reveal?{uraDora:g.uraDora,uraDoras:g.uraDoras}: {})}
}
const canWin=(p,g)=>p.drawn!==null&&!!roleScore(p,p.hand,true,g.dora,g.settings.requireYaku===true,winExtra(g,g.players.indexOf(p),true));
const currentKanOptions=(g,p)=>canKanWall(g)?selfKanOptions(p,gameRules(g),roomWinds(g,g.players.indexOf(p))):[];
const autoDrop=(p,g)=>p.reach&&!canWin(p,g)&&!currentKanOptions(g,p).length;
function turn(g,now){const p=g.players[g.turn];stage(g,'turn',now,p.cpu?cpuThinkDelay(p.reach,()=>randomIndex(1000)/1000):autoDrop(p,g)?850:g.settings.limit*1000+p.reserve)}
function charge(g,p,now){p.reserve=Math.max(0,p.reserve-Math.max(0,now-g.phaseStart-g.settings.limit*1000))}
function canRon(g,i){const p=g.players[i],t=g.last.t;return !!roleScore(p,p.hand.concat(t),false,g.dora,g.settings.requireYaku===true,winExtra(g,i,false))&&(!g.settings.furiten||!p.furitenPassed&&!p.river.some(x=>waitTiles(p.hand,p.melds,false,gameRules(g),roomWinds(g,i)).includes(baseTile(x.t))))}
function canPon(g,i){const p=g.players[i];return g.wall.length>0&&!p.reach&&p.melds.length<MAX_MELDS&&p.hand.filter(t=>sameTile(t,g.last.t)).length>=2}
function discardCallOptions(g,i){const p=g.players[i];if(!g.wall.length||p.reach||p.melds.length>=MAX_MELDS||g.last.chankan)return [];
 return callOptions(p.hand,g.last.t,enhanced(g)&&i===next(g.last.from,g.players.length),canKanWall(g));
}
function wantsPon(g,i){const p=g.players[i],h=p.hand.slice(),t=g.last.t,level=g.settings.cpuDifficulty,requireYaku=g.settings.requireYaku===true,tileTypes=gameTileTypes(g),rules=gameRules(g);if(rules>=7&&!p.melds.length&&fourPairReady(p.hand))return false;const group=takePon(h,t);if(!group)return false;const melds=[...p.melds,group],info=level==='hard'?cpuVisibleInfo(g.players,i,g.dora,g.settings.furiten,enhanced(g)?g.doraIndicators:g.doraIndicator,roomWinds(g,i)):null,plan=cpuDiscardPlan(h,melds,tileTypes,requireYaku,level,info,()=>randomIndex(1000)/1000,rules,roomWinds(g,i));if(!plan)return false;
 if(level==='easy'&&!plan.w.length&&randomIndex(100)<60)return false;
 if(level==='hard'&&rules>=9&&isClosed(p)){
  const closed=cpuWaitValue(p.hand,p.melds,waitTiles(p.hand,p.melds,requireYaku,rules,roomWinds(g,i)),info.available,info.dora,requireYaku,rules,roomWinds(g,i));
  // Do not trade a working closed wait (riichi bonus and flexibility) for an inferior call.
  if(closed.live&&(!plan.live||Math.sqrt(plan.live)*plan.mean<Math.sqrt(closed.live)*(closed.mean+550)))return false;
 }
 if(level==='hard'&&plan.w.length)return plan.live>0;
 return plan.w.length>0||qualityFor(h.filter((_,j)=>j!==plan.i),melds,requireYaku,tileTypes,rules)+3>qualityFor(p.hand,p.melds,requireYaku,tileTypes,rules)}

function chooseCall(g,i,options){
 // Keep the existing Pon decision and allow new calls when they actually
 // improve shape (prefer known viable waits and avoid cosmetic calls).
 const p=g.players[i],level=g.settings.cpuDifficulty,requireYaku=g.settings.requireYaku===true,ctx=roomWinds(g,i),rules=gameRules(g),before=qualityFor(p.hand,p.melds,requireYaku,TILE_TYPES,rules),chosen=[];
 for(const op of options){
  if(op.kind==='pon'){if(wantsPon(g,i))chosen.push({op,q:50});continue}
  const hand=removeTiles(p.hand,op.tiles);if(!hand)continue;
  const group=[...op.tiles,g.last.t].sort(tileOrder),melds=[...p.melds,group],kinds=[...(p.meldKinds||p.melds.map(()=> 'pon')),op.kind],nextCtx={...ctx,meldKinds:kinds};
  if(op.kind==='minkan'){
   const w=waitTiles(hand,melds,requireYaku,rules,nextCtx),q=qualityFor(hand,melds,requireYaku,TILE_TYPES,rules)+3;
   if(w.length||q>before)chosen.push({op,q:55+w.length*12+(q-before)*8});
  }else{
   const info=level==='hard'?cpuVisibleInfo(g.players,i,g.dora,g.settings.furiten,g.doraIndicators,nextCtx):null,plan=cpuDiscardPlan(hand,melds,TILE_TYPES,requireYaku,level,info,()=>randomIndex(1000)/1000,rules,nextCtx);if(!plan)continue;
   const rest=hand.filter((_,j)=>j!==plan.i),q=qualityFor(rest,melds,requireYaku,TILE_TYPES,rules)+3;
   if(plan.w.length||q>before&&(!requireYaku||group.every(t=>rank(t)>1&&rank(t)<9)||p.melds.some(m=>triplet(m)&&valueHonor(baseTile(m[0]),ctx))))chosen.push({op,q:15+plan.w.length*25+(q-before)*8});
  }
 }
 if(level==='easy'&&chosen.length&&randomIndex(100)<40)return false;
 chosen.sort((a,b)=>b.q-a.q||(a.op.kind==='chi')-(b.op.kind==='chi'));return chosen[0]?.op??false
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
 p.reach=false;p.ippatsu=false;p.doubleReach=false;item.reach=false;g.last.reachPending=false
}
function settle(g,winners,from,now){
 if(winners.length)cancelReachOnRon(g,from);
 const n=g.players.length;g.winFrom=from;g.results=[];
 for(const i of winners){const p=g.players[i],score=roleScore(p,from===null?p.hand:[...p.hand,g.last.t],from===null,g.dora,g.settings.requireYaku===true,winExtra(g,i,from===null,true));if(!score)throw Error('invalid win');
 const payment=plusPaymentPlan({base:score.total,han:score.han,basic:score.basic,n,winner:i,dealer:g.dealer,from,honba:g.honba,dealerBonus:g.settings.dealerBonus,honbaBonus:g.settings.honbaBonus});
 for(const {i:j,amount} of payment.payments){g.players[j].score-=amount;p.score+=amount}
 g.results.push({i,points:payment.points,han:score.han,roles:score.roles,groups:score.groups,winningTile:from===null?p.drawn:g.last.t,adjustments:payment.adjustments,...(payment.paymentShares?{paymentShares:payment.paymentShares}:{}),...(p.reach&&validTile(g.uraDora)?{uraDora:g.uraDora,uraIndicator:g.uraIndicator,...(enhanced(g)?{uraDoras:g.uraDoras||[g.uraDora],uraIndicators:g.uraIndicators||[g.uraIndicator]}:{})}:{}),...(enhanced(g)?{meldKinds:p.meldKinds||[]}: {})})
 }
 if(winners.length&&g.pot){g.players[winners[0]].score+=g.pot;g.results[0].pot=g.pot;g.pot=0}
 g.tenpai=winners.length?[]:g.players.flatMap((p,i)=>waitTiles(p.hand,p.melds,false,gameRules(g),roomWinds(g,g.players.indexOf(p))).length?[i]:[]);
 g.plan=endRoundPlan({n,length:g.settings.length,moves:g.round,honba:g.honba,dealer:g.dealer,scores:g.players.map(p=>p.score),pot:g.pot,negativeBust:g.negativeBust===true},winners,g.tenpai);
 if(g.plan.finalPot){g.players[g.plan.finalPot.i].score+=g.plan.finalPot.amount;g.pot=0}
 g.winWord=!winners.length?'流局':from===null?'ツモ！':winners.length===3?'トリプルロン！':winners.length===2?'ダブロン！':'ロン！';
 if(g.achievement){g.players.forEach((p,i)=>{const a=g.achievement.players[i],w=g.results.find(w=>w.i===i);a.pons+=enhanced(g)?p.melds.filter((_,j)=>['pon','kakan'].includes(p.meldKinds?.[j])).length:p.melds.length;if(w){a.wins++;for(const [name] of w.roles){const role=name.replace(/×\d+$/,'');if(role!=='基本の和了'&&!/^(裏|赤)?ドラ$/.test(role)&&!a.roles.includes('dx:'+role))a.roles.push('dx:'+role)}}})}
 g.offers=null;g.pendingKan=null;stage(g,'result',now);g.resultReadyAt=now+(!winners.length?1200:from===null?4900:5900)
}
function drawNext(g,now){g.offers=null;g.lastCall=null;if(!g.wall.length){settle(g,[],null,now);return}g.turn=next(g.last.from,g.players.length);stage(g,'draw',now,350)}
function ensureMeldMeta(p){if(!Array.isArray(p.meldKinds)||p.meldKinds.length!==p.melds.length)p.meldKinds=p.melds.map(()=> 'pon');if(!Array.isArray(p.meldCalled)||p.meldCalled.length!==p.melds.length)p.meldCalled=p.melds.map(g=>g[0]);}
function markCall(g,p){g.hadCall=true;for(const q of g.players)q.ippatsu=false}
function kanDraw(g,i,kind,t,now){
 if(!canKanWall(g))throw Error('invalid kan draw');
 const p=g.players[i],k=(g.kanCount||0)+1;g.kanCount=k;
 // Four replacement slots stay distinct from five indicator pairs.
 const index=14-k,drawn=g.deadWall[index];g.deadWall[index]=g.wall.shift();
 (g.doraIndicators??=[g.doraIndicator]).push(g.deadWall[2*k]);(g.uraIndicators??=[g.uraIndicator]).push(g.deadWall[2*k+1]);
 g.doras=g.doraIndicators.map(doraNext);g.uraDoras=g.uraIndicators.map(doraNext);
 if(!p.reach)p.furitenPassed=false;p.hand.sort(tileOrder);p.drawn=drawn;p.hand.push(drawn);p.rinshan=true;g.turn=i;g.offers=null;g.pendingKan=null;g.lastCall={kind,seat:i,tile:t};stage(g,'call',now,1650)
}
function applyCall(g,i,op,now){
 const p=g.players[i],{t,from,index}=g.last,chosen=discardCallOptions(g,i).find(c=>sameCall(c,op));
 if(!chosen)return false;const hand=removeTiles(p.hand,chosen.tiles);if(!hand)return false;
 ensureMeldMeta(p);markCall(g,p);p.hand=hand;
 const group=chosen.tiles.slice().sort(tileOrder);if(chosen.kind==='chi'){group.push(t);group.sort(tileOrder)}else group.splice(calledSide(i,from,g.players.length),0,t);
 p.melds.push(group);p.meldKinds.push(chosen.kind);p.meldSources.push(from);p.meldCalled.push(t);g.players[from].river[index].called=true;p.drawn=null;p.rinshan=false;g.turn=i;g.offers=null;g.lastCall={kind:chosen.kind,seat:i,tile:t};
 if(chosen.kind==='minkan')kanDraw(g,i,chosen.kind,t,now);else stage(g,'call',now,1650);return true
}
function sameCall(a,b){return !!b&&a.kind===b.kind&&Array.isArray(b.tiles)&&a.tiles.length===b.tiles.length&&a.tiles.slice().sort(tileOrder).every((t,i)=>t===b.tiles.slice().sort(tileOrder)[i])}
function pon(g,i,now){const option=discardCallOptions(g,i).find(x=>x.kind==='pon');return option?applyCall(g,i,option,now):false}
function finishAddedKan(g,now){const pending=g.pendingKan;if(!pending)return false;
 const {i,t,meldIndex}=pending,p=g.players[i],hand=removeTiles(p.hand,[t]);
 if(!hand||!canKanWall(g))return false;
 p.hand=hand;ensureMeldMeta(p);p.melds[meldIndex].push(t);p.meldKinds[meldIndex]='kakan';markCall(g,p);kanDraw(g,i,'kakan',t,now);return true
}
function declareKan(g,p,kind,t,now){
 const i=g.players.indexOf(p),op=currentKanOptions(g,p).find(x=>x.kind===kind&&x.tile===t);if(!op)return false;
 if(!autoDrop(p,g))charge(g,p,now);ensureMeldMeta(p);
 if(kind==='ankan'){const tiles=p.hand.filter(v=>sameTile(v,t));p.hand=p.hand.filter(v=>!sameTile(v,t));p.melds.push(tiles.sort(tileOrder));p.meldKinds.push(kind);p.meldSources.push(null);p.meldCalled.push(null);markCall(g,p);kanDraw(g,i,kind,t,now);return true}
 const meldIndex=p.melds.findIndex((m,j)=>m.length===3&&triplet(m)&&sameTile(m[0],t)&&p.meldKinds[j]==='pon'),actual=p.hand.find(v=>sameTile(v,t));if(meldIndex<0||actual===undefined)return false;
 // Keep the fourth physical tile in the player's hand until the robbery
 // window has closed. A robbed tile remains there in the revealed result.
 g.pendingKan={i,t:actual,meldIndex};g.last={from:i,t:actual,index:null,chankan:true};g.lastCall=null;startOffers(g,'ron',now);return true
}
function updateDeadline(g){const open=g.offers.filter(o=>o.answer===null);g.deadline=open.length?Math.min(...open.map(o=>o.deadline)):null}
function finishOffers(g,now){
 const accepted=g.offers.filter(o=>o.answer===true||o.answer&&typeof o.answer==='object');
 if(g.phase==='ron'){if(accepted.length){const seats=accepted.map(o=>o.i);settle(g,g.settings.multi?seats:seats.slice(0,1),g.last.from,now);return}
  if(g.pendingKan){finishAddedKan(g,now);return}startOffers(g,'pon',now);return}
 // First resolve Ron, then all Pon/Kan claims, then the sole eligible Chi.
 accepted.sort((a,b)=>Number(a.answer?.kind==='chi')-Number(b.answer?.kind==='chi'));
 for(const o of accepted){if(o.answer===true?pon(g,o.i,now):applyCall(g,o.i,o.answer,now))return}
 drawNext(g,now)
}
function startOffers(g,kind,now){
 if(kind==='pon')confirmReach(g);
 const slots=ordered(g,g.last.from).map(i=>({i,options:kind==='pon'?discardCallOptions(g,i):null})).filter(o=>kind==='ron'?canRon(g,o.i):o.options.length);
 if(!slots.length){if(kind==='ron'){if(g.pendingKan)finishAddedKan(g,now);else startOffers(g,'pon',now)}else drawNext(g,now);return}
 stage(g,kind,now);g.offers=slots.map(({i,options})=>{const p=g.players[i];const answer=p.cpu?(kind==='ron'?cpuAcceptWin(g.settings.cpuDifficulty,'ron',g.wall.length,g.players.length,()=>randomIndex(100)/100,gameRules(g)>=10):enhanced(g)?chooseCall(g,i,options):wantsPon(g,i)):null;if(kind==='ron'&&p.cpu&&answer===false&&g.settings.furiten)p.furitenPassed=true;return {i,answer,options,deadline:p.cpu?null:now+g.settings.limit*1000+p.reserve}});
 if(g.offers.every(o=>o.answer!==null))finishOffers(g,now);else updateDeadline(g)
}
function drop(g,i,reach,now){
 const p=g.players[g.turn];if(!Number.isInteger(i)||i<0||i>=p.hand.length||p.hand.length+p.melds.length*3!==WIN_SIZE||typeof reach!=='boolean'||p.reach&&i!==p.hand.length-1)return false;
 if(reach&&(g.wall.length<4||!reachOptions(p,gameTileTypes(g),gameRules(g)).includes(i)))return false;
 if(!autoDrop(p,g))charge(g,p,now);const t=p.hand.splice(i,1)[0];p.hand.sort(tileOrder);p.drawn=null;p.ippatsu=reach;if(reach){p.reach=true}
 if(reach)p.doubleReach=enhanced(g)&&!g.hadCall&&!p.river.length;
 const index=p.river.length;p.river.push({t,reach,called:false});g.last={from:g.turn,t,index,...(reach?{reachPending:true}:{}),...(p.rinshan?{rinshan:true}: {})};p.rinshan=false;g.lastCall=null;stage(g,'resolve',now,reach?1800:450);return true
}
export function advanceBodojanDX(g,now=Date.now()){
 if(!g||g.deadline===null||now<g.deadline)return false;
 if(g.phase==='opening'||g.phase==='call'){turn(g,now);return true}
 if(g.phase==='draw'){const p=g.players[g.turn];if(!p.reach)p.furitenPassed=false;p.rinshan=false;p.hand.sort(tileOrder);p.drawn=g.wall.pop();p.hand.push(p.drawn);turn(g,now);return true}
 if(g.phase==='turn'){const p=g.players[g.turn];if(p.cpu&&canWin(p,g)&&cpuAcceptWin(g.settings.cpuDifficulty,'tsumo',g.wall.length,g.players.length,()=>randomIndex(100)/100,gameRules(g)>=10)){settle(g,[g.turn],null,now);return true}
 const level=g.settings.cpuDifficulty;
 if(p.cpu&&enhanced(g)){const op=currentKanOptions(g,p)[0];if(op&&(level!=='easy'||randomIndex(100)<35)&&!canWin(p,g)){if(declareKan(g,p,op.kind,op.tile,now))return true}}
 const info=level==='hard'&&p.cpu&&!p.reach?cpuVisibleInfo(g.players,g.turn,g.dora,g.settings.furiten,enhanced(g)?g.doraIndicators:g.doraIndicator,roomWinds(g,g.turn)):null,plan=p.cpu&&!p.reach?cpuDiscardPlan(p.hand,p.melds,gameTileTypes(g),g.settings.requireYaku===true,level,info,()=>randomIndex(1000)/1000,gameRules(g),roomWinds(g,g.turn)):null;return drop(g,plan?.i??preferredDiscard(p,gameTileTypes(g),g.settings.requireYaku===true,gameRules(g),roomWinds(g,g.turn)),!!plan&&g.wall.length>=4&&!p.reach&&isClosed(p)&&p.score>=1000&&plan.w.length>0&&(level!=='hard'||cpuShouldReach(plan,g.wall.length,info,gameRules(g))),now)}
 if(g.phase==='resolve'){startOffers(g,'ron',now);return true}
 if(g.phase==='ron'||g.phase==='pon'){for(const o of g.offers)if(o.answer===null&&now>=o.deadline){o.answer=false;const p=g.players[o.i];if(g.phase==='ron'&&g.settings.furiten)p.furitenPassed=true;charge(g,p,o.deadline)}if(g.offers.every(o=>o.answer!==null))finishOffers(g,now);else updateDeadline(g);return true}
 return false
}
export function bodojanDXAction(g,id,data,now=Date.now(),allConnected=true){
 const p=g&&player(g,id);if(!p||p.cpu||!data)return false;
 // This is an authenticated presentation preference, not a game action.
 if(data.action==='cv'){
  if(!CVS.includes(data.cv))return false;
  if(p.cv!==data.cv){p.cv=data.cv;if(g.phase!=='setup')refreshCpuCVs(g)}
  // The old setup capability handshake remains setup-only.
  if(g.phase==='setup'&&data.aka===true)p.akaReady=true;if(data.dx===true)p.dxReady=true;
  return true;
 }
 if(data.stamp!==g.stamp)return false;
 if(data.action==='aka-ready'&&g.phase==='result'){p.akaReady=true;if(data.dx===true)p.dxReady=true;return true}
 if(g.phase==='setup'){
  if(data.action==='avatar'||data.action==='cpu-avatar'){const q=data.action==='avatar'?p:id===g.hostId?player(g,data.cpuId):null;if(!q||data.action==='cpu-avatar'&&!q.cpu||!validAvatar(data.avatar))return false;const other=g.players.find(x=>x!==q&&x.avatar===data.avatar);if(other&&!other.cpu)return false;const old=q.avatar;q.avatar=data.avatar;if(other)other.avatar=old;return true}
  if(data.action==='settings'&&id===g.hostId&&validSettings(data.settings)&&resize(g,data.settings.seats,data.settings.picks)){const {seats,length,multi,furiten,limit,picks}=data.settings,requireYaku=data.settings.requireYaku??(g.settings.requireYaku===true),cpuDifficulty=data.settings.cpuDifficulty??g.settings.cpuDifficulty??'normal',dealerBonus=data.settings.dealerBonus??(g.settings.dealerBonus===true),honbaBonus=true;g.settings={seats,length,multi,furiten,requireYaku,cpuDifficulty,dealerBonus,honbaBonus,limit,picks:picks.slice()};return true}
  if(data.action==='begin'&&id===g.hostId&&allConnected){if(data.dx===true){p.dxReady=true;if(!g.players.every(q=>q.cpu||q.dxReady===true))return false}g.scoreRules=data.dx===true?14:13;g.dxRules=g.scoreRules>=14?2:1;g.negativeBust=true;g.settings.honbaBonus=true;g.dealer=randomIndex(g.players.length);assignVoices(g);startAchievementMatch(g);opening(g,now);return true}
  return false
 }
 if(g.deadline!==null&&now>=g.deadline)return false;
 if(g.phase==='turn'&&g.players[g.turn]===p){if(data.action==='discard')return drop(g,data.index,data.reach,now);if(data.action==='kan'&&enhanced(g))return declareKan(g,p,data.kind,data.tile,now);if(data.action==='tsumo'&&canWin(p,g)){charge(g,p,now);settle(g,[g.turn],null,now);return true}}
 if((g.phase==='ron'||g.phase==='pon')&&(data.action===g.phase||g.phase==='pon'&&enhanced(g)&&data.action==='call')){
  const o=g.offers.find(o=>g.players[o.i]===p&&o.answer===null);if(!o||now>=o.deadline)return false;
  if(g.phase==='ron'){if(typeof data.accept!=='boolean')return false;o.answer=data.accept;if(!data.accept&&g.settings.furiten)p.furitenPassed=true}
  else if(data.action==='call'){if(data.accept===false)o.answer=false;else{const option=(o.options||[]).find(c=>sameCall(c,data));if(!option)return false;o.answer=option}}
  else{if(typeof data.accept!=='boolean'||data.accept&&!(o.options||discardCallOptions(g,o.i)).some(c=>c.kind==='pon'))return false;o.answer=data.accept}
  charge(g,p,now);if(g.offers.every(o=>o.answer!==null))finishOffers(g,now);else updateDeadline(g);return true
 }
 if(g.phase==='result'&&id===g.hostId&&now>=g.resultReadyAt&&allConnected){
  if(data.action==='next'&&!g.plan.finished){g.round=g.plan.moves;g.honba=g.plan.honba;g.dealer=g.plan.dealer;opening(g,now);return true}
  if(data.action==='rematch'&&g.plan.finished){if(data.dx===true){p.dxReady=true;if(!g.players.every(q=>q.cpu||q.dxReady===true))return false}g.scoreRules=data.dx===true?14:13;g.dxRules=g.scoreRules>=14?2:1;g.negativeBust=true;g.settings.honbaBonus=true;g.round=0;g.honba=0;g.pot=0;g.dealer=randomIndex(g.players.length);for(const p of g.players)p.score=START;assignVoices(g);startAchievementMatch(g);opening(g,now);return true}
 }
 return false
}
export function bodojanDXView(g,id,now=Date.now()){
 if(!g)return null;const i=g.players.findIndex(p=>p.id===id);if(i<0)return null;const p=g.players[i],offer=(g.phase==='ron'||g.phase==='pon')?g.offers.find(o=>o.i===i&&o.answer===null):null,ownTurn=g.phase==='turn'&&g.turn===i;
 const myClock=offer?{start:g.phaseStart,deadline:offer.deadline,reserve:p.reserve}:ownTurn&&!autoDrop(p,g)?{start:g.phaseStart,deadline:g.deadline,reserve:p.reserve}:null;
 return {achievement:achievementResult(g,i,g.phase==='result'&&g.plan?.finished),dxRules:g.phase==='setup'?1:enhanced(g)?2:1,dxProtocol:2,dxReady:g.players.every(q=>q.cpu||q.dxReady===true),cvProtocol:1,akaProtocol:1,akaReady:true,tileTypes:gameTileTypes(g),scoreRules:g.phase==='setup'?13:gameRules(g),negativeBust:g.phase==='setup'||g.negativeBust===true,phase:g.phase,stamp:g.stamp,phaseStart:g.phaseStart,serverNow:now,deadline:g.phase==='opening'?g.deadline:null,settings:{...g.settings,requireYaku:g.settings.requireYaku===true,cpuDifficulty:g.settings.cpuDifficulty||'normal',dealerBonus:g.settings.dealerBonus===true,honbaBonus:g.phase==='setup'||g.settings.honbaBonus===true,picks:g.settings.picks.slice()},serial:g.serial,round:g.round,honba:g.honba,dealer:g.dealer,turn:g.turn,pot:g.pot,dora:baseTile(g.dora),doraIndicator:g.doraIndicator,doras:(g.doras||[g.dora]).map(baseTile),doraIndicators:g.doraIndicators||[g.doraIndicator],kanCount:g.kanCount||0,hadCall:g.hadCall===true,lastCall:g.lastCall?{...g.lastCall}:null,wallCount:g.wall.length,last:g.last?{...g.last,t:baseTile(g.last.t)}:null,
 players:g.players.map((q,j)=>({id:q.id,name:q.name,cpu:q.cpu,avatar:q.avatar,cv:q.cv,akaReady:true,score:q.score,count:q.hand.length,drawn:q.drawn!==null,river:q.river.map(x=>({...x,t:baseTile(x.t)})),melds:q.melds.map(m=>m.map(baseTile)),meldSources:q.meldSources.slice(),meldKinds:q.meldKinds||q.melds.map(()=> 'pon'),meldCalled:(q.meldCalled||q.melds.map(m=>m[0])).map(baseTile),dxReady:q.cpu||q.dxReady===true,reach:q.reach,doubleReach:q.doubleReach===true,rinshan:q.rinshan===true,ippatsu:q.ippatsu===true,...(i===j?{hand:q.hand.map(baseTile),drawnTile:baseTile(q.drawn),furitenPassed:q.furitenPassed,firstWin:firstWin(g,i)}: {})})),
 myOffer:offer?g.phase:null,myCalls:offer&&g.phase==='pon'&&enhanced(g)?(offer.options||discardCallOptions(g,i)):[],myKans:ownTurn?currentKanOptions(g,p):[],myClock,myReserve:p.reserve,results:g.results.map(r=>({...r,roles:r.roles.map(x=>x.slice()),groups:r.groups.map(x=>x.map(baseTile)),winningTile:baseTile(r.winningTile),...(r.uraDora!==undefined?{uraDora:baseTile(r.uraDora)}:{})})),before:g.before.slice(),plan:g.plan?{...g.plan}:null,tenpai:g.tenpai.slice(),winFrom:g.winFrom,winWord:g.winWord,resultReadyAt:g.resultReadyAt,
  ...(gameRules(g)>=13?{akaTiles:{dora:g.dora,last:g.last?{...g.last}:null,players:g.players.map((q,j)=>({river:q.river.map(x=>({...x})),melds:q.melds.map(m=>m.slice()),meldCalled:q.meldCalled||q.melds.map(m=>m[0]),...(i===j?{hand:q.hand.slice(),drawnTile:q.drawn}:{})})),results:g.results.map(r=>({groups:r.groups.map(g=>g.slice()),winningTile:r.winningTile,...(r.uraDora!==undefined?{uraDora:r.uraDora}:{})}))}}:{})}
}
export {complete,waitTiles,roleScore,endRoundPlan,plusPaymentPlan,winds,doraNext,plusDeck,baseTile,cpuDiscardPlan,callOptions,selfKanOptions,openCount,isClosed};
