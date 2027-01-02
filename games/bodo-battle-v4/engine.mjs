/* BODO BATTLE LAB: independent offline experimental rules.
   No browser or transport dependencies; the production v1 engine is untouched. */
export const RULE_VERSION=4;
export const FORMATS=Object.freeze({standard:Object.freeze({name:"スタンダード",supportCount:1}),advance:Object.freeze({name:"アドバンス",supportCount:2})});
export const BALANCE_VERSION=2;
export const MOE_ABILITY_VERSION=2;
export const KARAPPY_ABILITY_VERSION=2;
const roster=[
 [0,'雄大',4,'大勝負','big',3,'3点以上の勝負で＋3','#e34444'],
 [1,'松',4,'冷静な判断','opAttack',3,'相手が攻めなら＋3','#36a7c5'],
 [2,'もも',3,'攻めのバトン','linkAttack',4,'直前に攻めタイプを出すと＋4','#ef87b5'],
 [3,'じゅり',4,'心理戦','opTrick',3,'相手が技巧なら＋3','#9861cb'],
 [4,'ゆみ',2,'逆転の一手','behindTwo',6,'2点以上負けていれば＋6','#d9b52c'],
 [5,'けんすけ',5,'集中力','midPoint',1,'2点以上の勝負で＋1','#38a064'],
 [6,'トミー',4,'終盤勝負','late',3,'第4・5戦で＋3','#3064ce'],
 [7,'ぶち',2,'リベンジ','prevLoss',5,'直前の試合で負けていれば＋5','#3064ce'],
 [8,'いーだー',3,'守りの連携','linkGuard',3,'直前に守りタイプを出すと＋3','#3064ce'],
 [9,'もえ',3,'戦力7キラー','opSeven',5,'相手の基本＋固有能力が7なら＋5（切り札前）','#ed9136'],
 [10,'りおな',2,'ジャイアントキル','opStrong',5,'相手の基本戦力4以上なら＋5','#ed9136'],
 [11,'えりぬ',3,'カウンター','opAttack',5,'相手が攻めなら＋5','#ed9136'],
 [12,'舞',5,'連続攻撃','linkAttack',1,'直前に攻めタイプを出すと＋1','#8c2748'],
 [13,'みおりん',3,'技巧のバトン','linkTrick',3,'直前に技巧タイプを出すと＋3','#8c2748'],
 [15,'きほ',4,'突破口','opGuard',3,'相手が守りなら＋3','#79c8ef'],
 [16,'いちか',5,'ここ一番','even',1,'得点差が1以内なら＋1','#db4a8d'],
 [17,'からっぴぃ',5,'基本4キラー','opBaseFour',2,'相手の基本戦力が4なら＋2','#a87343'],
 [18,'コア',2,'技巧の封殺','opTrick',6,'相手が技巧なら＋6','#7e858d']
];
export const TYPES=Object.freeze({
 attack:Object.freeze({name:'攻め',icon:'🔥'}),
 guard:Object.freeze({name:'守り',icon:'🛡'}),
 trick:Object.freeze({name:'技巧',icon:'✨'})
});
const groupAttack=new Set([0,5,7,9,12,17]),groupGuard=new Set([1,4,8,13,16,18]);
const typeOf=id=>groupAttack.has(id)?'attack':groupGuard.has(id)?'guard':'trick';
const linkType=effect=>({linkAttack:'attack',linkGuard:'guard',linkTrick:'trick'})[effect]||null;
const opType=effect=>({opAttack:'attack',opGuard:'guard',opTrick:'trick'})[effect]||null;
const beats=Object.freeze({attack:'trick',trick:'guard',guard:'attack'});
export const CARDS=Object.freeze(roster.map(([id,name,power,skill,effect,amount,description,color])=>Object.freeze({
 id,name,power,skill,effect,amount,description,color,type:typeOf(id),art:'../bodojan/plus/art/'+(id===17?'karage':id===18?'core':String(id).padStart(2,'0'))+'.webp'
})));
export const SUPPORTS=Object.freeze([
 {id:'boost',name:'全力投入',description:'無条件で戦力＋2'},
 {id:'rally',name:'逆転の一手',description:'試合前に得点で負けていれば戦力＋3'},
 {id:'seal',name:'能力封じ',description:'相手の固有能力加点を最大2減少'},
 {id:'wall',name:'鉄壁',description:'最終戦力が1〜2低くて負けた場合、引き分けにする（同戦力の相性負けは対象外）'},
 {id:'swap',name:'逆転の発想',description:'自分の基本戦力と固有能力の加点数をこの戦だけ交換。能力条件は元の基本戦力で判定。例：ゆみは基本2→6、能力不発でも戦力6'},
 {id:'counter',name:'最後の切り返し',description:'相手が切り札を使用したら無効化し、自分の戦力＋1。双方が最後の切り返しを使用した場合は相殺・加点なし'}
].map(Object.freeze));
const supportValid=id=>SUPPORTS.some(s=>s.id===id);
const BY_ID=new Map(CARDS.map(c=>[c.id,c]));
export const card=id=>BY_ID.get(id);
const LEGACY_MOE=Object.freeze({...card(9),skill:'守備崩し',effect:'opGuard',amount:4,description:'相手が守りなら＋4'});
const V43_MOE=Object.freeze({...card(9),skill:'7キラー'});
const LEGACY_KARAPPY=Object.freeze({...card(17),skill:'最後のとさか',effect:'late',amount:1,description:'第4・5戦で＋1'});
export function cardForGame(g,id){
 if(!g)return card(id);
 if(id===9){if(g.moeAbilityVersion!==MOE_ABILITY_VERSION)return LEGACY_MOE;if(g.karappyAbilityVersion!==KARAPPY_ABILITY_VERSION)return V43_MOE;}
 if(id===17&&g.karappyAbilityVersion!==KARAPPY_ABILITY_VERSION)return LEGACY_KARAPPY;
 return card(id);
}
export const DRAFT_PATTERN=Object.freeze([0,1,0,1,0,1,0,1,0,1,0,1]);
export const ROUND_POINTS=Object.freeze([1,2,2,2,3]);
export const MATCH_PATTERNS=Object.freeze([
 Object.freeze({id:'middle',name:'均衡型',description:'1・2・2・2・3点の固定配点',points:ROUND_POINTS})
]);
const drawSeed=()=>Math.floor(Math.random()*4294967295)>>>0;
function random(g){let x=g.rng>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;g.rng=x>>>0||1;return g.rng/4294967296}
function shuffle(g,a){for(let i=a.length-1;i>0;i--){let j=Math.floor(random(g)*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const copy=x=>JSON.parse(JSON.stringify(x));
export function createGame({seed,first,patternId,buchiBonus=5,format="standard",formation="draft",supportVisibility="public",moeAbilityVersion=MOE_ABILITY_VERSION,karappyAbilityVersion=KARAPPY_ABILITY_VERSION}={}){
 if(!Object.hasOwn(FORMATS,format))throw new Error("Invalid match format");
 if(!["draft","random"].includes(formation))throw new Error("Invalid formation");
 const chosen=Number.isFinite(seed)?seed>>>0:drawSeed();
 const g={ruleVersion:RULE_VERSION,balanceVersion:BALANCE_VERSION,moeAbilityVersion:format==='standard'&&moeAbilityVersion===MOE_ABILITY_VERSION?MOE_ABILITY_VERSION:1,karappyAbilityVersion:format==='standard'&&moeAbilityVersion===MOE_ABILITY_VERSION&&karappyAbilityVersion===KARAPPY_ABILITY_VERSION?KARAPPY_ABILITY_VERSION:1,format,formation,supportVisibility:format==='standard'&&supportVisibility==='hidden'?'hidden':'public',supportCount:FORMATS[format].supportCount,rng:chosen||1,phase:'draft',pool:[],hands:[[],[]],used:[[],[]],draftFirst:0,draftTurn:0,draftIndex:0,round:0,roundPoints:[...ROUND_POINTS],pattern:MATCH_PATTERNS[0].id,buchiBonus:buchiBonus===4?4:5,scores:[0,0],choices:[null,null],committed:[false,false],supportCandidates:[],supportChoices:[null,null],supports:[[],[]],supportUsed:[[],[]],supportCommitted:[false,false],supportPending:[null,null],history:[],winner:null};
 for(const power of [2,3,4,5])g.pool.push(...shuffle(g,CARDS.filter(c=>c.power===power).map(c=>c.id)).slice(0,3));
 shuffle(g,g.pool);
 g.draftFirst=first===0||first===1?first:Math.floor(random(g)*2);
 g.draftTurn=g.draftFirst;
 g.supportCandidates=format==="standard"?SUPPORTS.slice(0,4).map(s=>s.id):shuffle(g,SUPPORTS.map(s=>s.id)).slice(0,4);
 if(formation==="random"){
  const low=shuffle(g,g.pool.filter(id=>card(id).power<=3)),high=shuffle(g,g.pool.filter(id=>card(id).power>=4));
  g.hands=[shuffle(g,[...low.slice(0,3),...high.slice(0,3)]),shuffle(g,[...low.slice(3),...high.slice(3)])];
  g.pool=[];g.phase="support";g.draftIndex=12;g.draftTurn=null;
 }
 return g;
}
export function available(g,seat){return g.hands[seat].filter(id=>!g.used[seat].includes(id))}
function active(c,context,seat,opp){
 const {round,points,scores,previous,previousCards}=context;
 const required=linkType(c.effect);
 if(required)return previousCards?.[seat]!=null&&card(previousCards[seat])?.type===required;
 const target=opType(c.effect);if(target)return opp.type===target;
 switch(c.effect){
  case 'big':return points>=3;
  case 'midPoint':return points>=2;
  case 'behindTwo':return scores[1-seat]-scores[seat]>=2;
  case 'even':return Math.abs(scores[seat]-scores[1-seat])<=1;
  case 'late':return round>=3;
  case 'prevLoss':return previous===1-seat;
  case 'opStrong':return opp.power>=4;
  case 'opBaseFour':return opp.power===4;
  default:return false;
 }
}
function amount(g,c){return c.id===7&&g.buchiBonus===4?4:c.id===2&&g.balanceVersion!==BALANCE_VERSION?3:c.amount}
function context(g){return {round:g.round,points:g.roundPoints[g.round],scores:g.scores,previous:g.history.at(-1)?.winner??null,previousCards:g.history.at(-1)?.cards??null}}
function compare(cards,power){
 if(power[0]!==power[1])return {winner:power[0]>power[1]?0:1,tieBreak:null};
 if(cards[0].type!==cards[1].type){
  const winner=beats[cards[0].type]===cards[1].type?0:1;
  return {winner,tieBreak:winner};
 }
 return {winner:null,tieBreak:null};
}
// supportIds describes the two actually-used supports, not merely those owned.
export function evaluateDuel(g,ids,supportIds=[null,null]){
 const cards=ids.map(id=>cardForGame(g,id)),ctx=context(g);if(cards.length!==2||cards.some(c=>!c))throw new Error('Invalid cards');
 if(!Array.isArray(supportIds)||supportIds.length!==2||supportIds.some(id=>id!==null&&!supportValid(id)))throw new Error('Invalid supports');
 const base=cards.map(c=>c.power),activeFlags=cards.map((c,i)=>active(c,ctx,i,cards[1-i])),bonus=cards.map((c,i)=>activeFlags[i]?amount(g,c):0);
 // Opponent ordinary intrinsic power before every trump (including seal).
 for(let i=0;i<2;i++)if(cards[i].effect==='opSeven'){activeFlags[i]=cards[1-i].effect!=='opSeven'&&base[1-i]+bonus[1-i]===7;bonus[i]=activeFlags[i]?amount(g,cards[i]):0}
 const preSupportPower=base.map((p,i)=>p+bonus[i]),preSupportWinner=compare(cards,preSupportPower).winner;
 const effective=supportIds.slice(),cancelled=[false,false],mutualCounter=effective[0]==='counter'&&effective[1]==='counter';
 if(mutualCounter){cancelled[0]=cancelled[1]=true;effective.fill(null)}
 else for(let i=0;i<2;i++)if(effective[i]==='counter'&&effective[1-i]!==null){cancelled[1-i]=true;effective[1-i]=null}
 const swapped=effective.map(s=>s==='swap');
 const finalBase=base.map((v,i)=>swapped[i]?amount(g,cards[i]):v);
 const finalBonus=bonus.map((v,i)=>swapped[i]?(activeFlags[i]?base[i]:0):v);
 const supportReduction=finalBonus.map((b,i)=>effective[1-i]==='seal'?Math.min(b,2):0);
 const supportBoost=effective.map((s,i)=>s==='boost'?2:s==='rally'&&ctx.scores[i]<ctx.scores[1-i]?3:s==='counter'&&supportIds[1-i]!==null?1:0);
 const power=finalBase.map((p,i)=>p+finalBonus[i]-supportReduction[i]+supportBoost[i]);
 let {winner,tieBreak}=compare(cards,power),ironWall=null;
 if(winner!==null){
  const loser=1-winner;
  if(effective[loser]==='wall'&&power[winner]-power[loser]>=1&&power[winner]-power[loser]<=2){ironWall=loser;winner=null}
 }
 const supportActive=effective.map((s,i)=>s==='boost'||s==='swap'||s==='rally'&&supportBoost[i]>0||s==='seal'&&supportReduction[1-i]>0||s==='wall'&&ironWall===i||s==='counter'&&supportBoost[i]>0);
 return {round:g.round,point:ctx.points,cards:ids.slice(),base,bonus,preSupportPower,preSupportWinner,supportIds:supportIds.slice(),supportBoost,supportReduction,supportActive,power,winner,tieBreak,ironWall,finalBase,finalBonus,cancelled,mutualCounter,swapped};
}
export function applyAction(g,seat,action){
 if(!g||!action||(seat!==0&&seat!==1))return false;
 if(g.phase==='support'){
  if(action.type!=='support'||g.supportCommitted[seat]||!Array.isArray(action.supports)||action.supports.length!==g.supportCount||new Set(action.supports).size!==g.supportCount||action.supports.some(id=>!g.supportCandidates.includes(id)))return false;
  g.supportChoices[seat]=action.supports.slice();g.supportCommitted[seat]=true;
  if(g.supportCommitted.every(Boolean)){g.supports=g.supportChoices.map(x=>x.slice());g.phase='battle'}
  return true;
 }
 if(!Number.isInteger(action.card)||!card(action.card))return false;
 const id=action.card;
 if(g.phase==='draft'){
  if(action.type!=='draft'||seat!==g.draftTurn||!g.pool.includes(id))return false;
  g.pool.splice(g.pool.indexOf(id),1);g.hands[seat].push(id);g.draftIndex++;
  if(g.draftIndex===12){g.phase='support';g.draftTurn=null}
  else g.draftTurn=DRAFT_PATTERN[g.draftIndex]^g.draftFirst;
  return true;
 }
 if(g.phase!=='battle'||action.type!=='play'||g.committed[seat]||g.choices[seat]!==null||!available(g,seat).includes(id))return false;
 const useSupport=action.support??null;
 if(useSupport!==null&&(!supportValid(useSupport)||!g.supports[seat].includes(useSupport)||g.supportUsed[seat].includes(useSupport)))return false;
 g.choices[seat]=id;g.committed[seat]=true;g.supportPending[seat]=useSupport;
 if(g.choices.some(c=>c===null))return true;
 const supportIds=g.supportPending.slice();
 const result=evaluateDuel(g,g.choices,supportIds);
 for(let i=0;i<2;i++){g.used[i].push(g.choices[i]);if(g.supportPending[i])g.supportUsed[i].push(g.supportPending[i])}
 if(result.winner!==null)g.scores[result.winner]+=result.point;
 g.history.push(result);g.choices=[null,null];g.committed=[false,false];g.supportPending=[null,null];g.round++;
 if(g.round===5){g.phase='end';g.winner=g.scores[0]===g.scores[1]?null:g.scores[0]>g.scores[1]?0:1}
 return true;
}
export function viewFor(g,seat){
 if(!g||!(seat===0||seat===1))return null;
 const {phase,pool,hands,used,draftFirst,draftTurn,draftIndex,round,roundPoints,pattern,buchiBonus,scores,choices,committed,history,winner,supportCandidates,supportChoices,supports,supportUsed,supportCommitted,supportPending}=g;
 const ownChoices=[null,null],ownSupportChoices=[null,null],ownSupportPending=[null,null];
 ownChoices[seat]=choices[seat];ownSupportChoices[seat]=supportChoices[seat];ownSupportPending[seat]=supportPending[seat];
 // In hidden matches, an opponent trump identity is derived ONLY from resolved public use history.
 const allLocked=supportCommitted.every(Boolean),other=1-seat;
 const visibleSupports=[[],[]],supportHidden=[false,false];
 const hidden=g.supportVisibility==='hidden';
 if(allLocked){
  visibleSupports[seat]=supports[seat].slice();
  visibleSupports[other]=(hidden?supportUsed[other]:supports[other]).slice();
  supportHidden[other]=hidden&&supportUsed[other].length<g.supportCount;
 }
 return copy({moeAbilityVersion:g.moeAbilityVersion===MOE_ABILITY_VERSION?MOE_ABILITY_VERSION:1,karappyAbilityVersion:g.karappyAbilityVersion===KARAPPY_ABILITY_VERSION?KARAPPY_ABILITY_VERSION:1,supportVisibility:hidden?'hidden':'public',supportHidden,ruleVersion:RULE_VERSION,format:g.format,formation:g.formation==="random"?"random":"draft",supportCount:g.supportCount,balanceVersion:g.balanceVersion===BALANCE_VERSION?BALANCE_VERSION:1,phase,pool,hands,used,draftFirst,draftTurn,draftIndex,round,roundPoints,pattern,buchiBonus,scores,choices:ownChoices,committed,history,winner,supportCandidates,supportChoices:ownSupportChoices,supports:visibleSupports,supportUsed,supportCommitted,supportPending:ownSupportPending});
}
function sevenChance(g,c,round,points,opponents=CARDS.filter(o=>o.id!==c.id).map(o=>cardForGame(g,o.id))){
 if(!opponents.length)return 0;
 return opponents.reduce((sum,o)=>{
  if(o.power===7)return sum+1;
  if(o.power+amount(g,o)!==7)return sum;
  if(opType(o.effect))return sum+Number(opType(o.effect)===c.type);
  if(o.effect==='opStrong')return sum+Number(c.power>=4);
  if(o.effect==='opBaseFour')return sum+Number(c.power===4);
  if(linkType(o.effect))return sum+(round===0?0:.48);
  if(o.effect==='big')return sum+Number(points>=3);
  if(o.effect==='midPoint')return sum+Number(points>=2);
  if(o.effect==='late')return sum+Number(round>=3);
  if(o.effect==='prevLoss')return sum+(round===0?0:.42);
  if(o.effect==='behindTwo')return sum+(round===0?0:.28);
  if(o.effect==='even')return sum+(round===0?1:.25);
  return sum;
 },0)/opponents.length;
}
function potential(g,c,round,points){
 c=cardForGame(g,c.id);
 const a=amount(g,c);
 if(linkType(c.effect))return c.power+(round===0?0:a*.48);
 switch(c.effect){
  case 'big':return c.power+(points>=3?a:0);
  case 'midPoint':return c.power+(points>=2?a:0);
  case 'late':return c.power+(round>=3?a:0);
  case 'prevLoss':return c.power+(round===0?0:a*.42);
  case 'even':return c.power+a*(round===0?1:.25);
  case 'behindTwo':return c.power+(round===0?0:a*.28);
  case 'opStrong':return c.power+a*.55;
  case 'opBaseFour':return c.power+a*.25;
  case 'opSeven':return c.power+a*sevenChance(g,c,round,points);
  default:return c.power+a*.33;
 }
}
function draftRank(g,id,seat){
 const c=cardForGame(g,id),ranks=g.roundPoints.map((p,i)=>potential(g,c,i,p));
 let score=Math.max(...ranks)*.62+ranks.reduce((s,v,i)=>s+v*(g.roundPoints[i]*.2+.8),0)/5*.38;
 const preferred=ranks.indexOf(Math.max(...ranks));
 const same=g.hands[seat].filter(a=>{const x=g.roundPoints.map((p,i)=>potential(g,card(a),i,p));return x.indexOf(Math.max(...x))===preferred}).length;
 const required=linkType(c.effect),allies=g.hands[seat].map(id=>cardForGame(g,id)),opponents=g.hands[1-seat].map(id=>cardForGame(g,id));
 const mates=required?allies.filter(c=>c.type===required).length:0;
 if(required)score+=mates?.42:g.pool.some(id=>id!==c.id&&card(id).type===required)?-.15:-.75;
 score+=allies.filter(a=>linkType(a.effect)===c.type).length*.28;
 const target=opType(c.effect);
 if(target&&opponents.length)score+=amount(g,c)*(opponents.filter(o=>o.type===target).length/opponents.length-1/3)*.55;
 if(c.effect==='opSeven'&&opponents.length){const avg=list=>g.roundPoints.reduce((sum,p,r)=>sum+sevenChance(g,c,r,p,list),0)/5;score+=amount(g,c)*(avg(opponents)-avg(CARDS.filter(o=>o.id!==c.id).map(o=>cardForGame(g,o.id))))*.55;}
 if(c.effect==='opStrong'&&opponents.length)score+=amount(g,c)*(opponents.filter(o=>o.power>=4).length/opponents.length-.5)*.55;
 if(c.effect==='opBaseFour'&&opponents.length)score+=amount(g,c)*(opponents.filter(o=>o.power===4).length/opponents.length-.25)*.55;
 return score-same*.12+g.roundPoints[preferred]*.07+(g.supportCandidates.includes('swap')?Math.max(0,c.amount-c.power)*.15:0);
}
function opportunity(g,id){
 if(g.round>=4)return 0;
 const c=card(id);return Math.max(...g.roundPoints.slice(g.round+1).map((p,j)=>Math.max(0,potential(g,c,g.round+1+j,p)-3)*p));
}
function playOptions(g,seat,allowSupport=true){
 const hidden=g.supportHidden?.[seat]&&g.supportUsed[seat].length<g.supportCount;
 const options=allowSupport?(hidden?g.supportCandidates:g.supports[seat]).filter(s=>!g.supportUsed[seat].includes(s)):[];
 return available(g,seat).flatMap(id=>[{id,support:null},...options.map(s=>({id,support:s}))]);
}
function hypothetical(g,seat,a,b){
 return evaluateDuel(g,seat===0?[a.id,b.id]:[b.id,a.id],seat===0?[a.support,b.support]:[b.support,a.support]);
}
function diff(r,seat){return r.winner===null?0:r.winner===seat?r.point:-r.point}
function bestIndex(values){return values.reduce((best,v,i,a)=>v>a[best]?i:best,0)}
function reserve(g,a){
 return .22*opportunity(g,a.id)+(a.support&&g.round<4?.28*Math.max(...g.roundPoints.slice(g.round+1)):0);
}
function simpleRanks(g,seat,own,other){
 const w=other.map(a=>a.support?(.2+.15*g.round)/(g.supportHidden?.[1-seat]?g.supportCandidates.length:1):1),total=w.reduce((a,b)=>a+b,0);
 return own.map(a=>other.reduce((sum,b,i)=>sum+w[i]*diff(hypothetical(g,seat,a,b),seat),0)/total-reserve(g,a));
}
function supportRank(g,seat,s){
 // Estimate value using public draft rosters and hypothetical score/round contexts only.
 const own=g.hands[seat],other=g.hands[1-seat];let value=0,n=0;
 for(let round=0;round<5;round++){
  const scores=round===0?[0,0]:seat===0?[0,2]:[2,0];
  const simulated={...g,round,scores,history:[]};
  for(const id of own)for(const opp of other){
   const a={id,support:s},b={id:opp,support:null},no={id,support:null};
   for(const oppSupport of [null,...g.supportCandidates]){
    const weight=oppSupport===null?.6:.1,ob={...b,support:oppSupport};
    value+=weight*(diff(hypothetical(simulated,seat,a,ob),seat)-diff(hypothetical(simulated,seat,no,ob),seat));n+=weight;
   }
  }
 }
 return value/Math.max(1,n);
}
// Hard CPU: public-information lookahead, retains remaining trump options and uses mixed choices in the final two rounds.
function projectAfterDuel(g,r,a,b,i){const n={...g,round:g.round+1,scores:g.scores.slice(),history:[...g.history,r],used:g.used.map(x=>x.slice()),supportUsed:g.supportUsed.map(x=>x.slice())};
 if(r.winner!==null)n.scores[r.winner]+=r.point;n.used[i].push(a.id);n.used[1-i].push(b.id);if(a.support)n.supportUsed[i].push(a.support);if(b.support)n.supportUsed[1-i].push(b.support);return n;}
function duelPointDiff(r,i){return r.winner===null?0:r.winner===i?r.point:-r.point}
function terminalUtility(g,r,i){let v=g.scores[i]-g.scores[1-i]+duelPointDiff(r,i);return Math.sign(v)*10+v*.03}
function mixedMatrixValue(m,its=35){let n=m.length,k=m[0].length,rs=Array(n).fill(0),cs=Array(k).fill(0),rp=Array(n).fill(0),cp=Array(k).fill(0),a=0,b=0;for(let t=0;t<its;t++){for(let j=0;j<n;j++)rs[j]+=m[j][b];for(let j=0;j<k;j++)cs[j]+=m[a][j];rp[a]++;cp[b]++;a=rs.indexOf(Math.max(...rs));b=cs.indexOf(Math.min(...cs));}let v=0;for(let x=0;x<n;x++)for(let y=0;y<k;y++)v+=rp[x]*cp[y]*m[x][y]/its**2;return {v,weights:rp};}
function chooseHardBattle(g,i,rng){
 const own=playOptions(g,i),opp=playOptions(g,1-i);if(!own.length||!opp.length)return null;
 const base=opp.map(b=>own.reduce((sum,a)=>sum-duelPointDiff(hypothetical(g,i,a,b),i),0)/own.length-(b.support?.45:0));
 const max=Math.max(...base),ow=base.map((v,k)=>(.25+Math.exp((v-max)*.7))/(opp[k].support&&g.supportHidden?.[1-i]?g.supportCandidates.length:1)),total=ow.reduce((a,b)=>a+b,0);
 const mat=own.map(a=>opp.map(b=>{
  const r=hypothetical(g,i,a,b);if(g.round===4)return terminalUtility(g,r,i);
  const n=projectAfterDuel(g,r,a,b,i);let diff=n.scores[i]-n.scores[1-i],remaining=n.roundPoints.slice(n.round).reduce((x,y)=>x+y,0);
  if(Math.abs(diff)>remaining)return Math.sign(diff)*10+diff*.03;
  const no=playOptions(n,i),ne=playOptions(n,1-i);
  if(g.round===3){const m=no.map(x=>ne.map(y=>terminalUtility(n,hypothetical(n,i,x,y),i)));return mixedMatrixValue(m,24).v;}
  // One round ahead: include remaining trump options and public chaining/defeat states.
  const p=no.map(x=>ne.reduce((s,y)=>s+duelPointDiff(hypothetical(n,i,x,y),i)*(y.support?.4/(n.supportHidden?.[1-i]?n.supportCandidates.length:1):1),0)/(ne.reduce((s,y)=>s+(y.support?.4/(n.supportHidden?.[1-i]?n.supportCandidates.length:1):1),0))-.13*reserve(n,x));
  return duelPointDiff(r,i)+.68*Math.max(...p)-.55*reserve(g,a);
 }));
 let vals;
 if(g.round>=3){const mixed=mixedMatrixValue(mat,70),mass=mixed.weights;vals=own.map((a,k)=>.75*mass[k]/70+.25*mat[k].reduce((s,v,j)=>s+v*ow[j]/total,0)/20);const mx=Math.max(...vals),weights=vals.map(v=>v>=mx-.12?Math.exp((v-mx)*14):0);let p=rng()*weights.reduce((a,b)=>a+b,0);let k=weights.findIndex(v=>(p-=v)<0);if(k<0)k=vals.indexOf(mx);return {type:'play',card:own[k].id,support:own[k].support};}
 vals=mat.map(row=>row.reduce((s,v,j)=>s+v*ow[j]/total,0)+rng()*.08);
 const a=own[vals.indexOf(Math.max(...vals))];return {type:'play',card:a.id,support:a.support};
}

// Beginner: overvalues printed maximum power rather than checking its trigger.
function noviceRank(g,id){
 const c=cardForGame(g,id);
 return c.power+c.amount;
}
function regularRank(g,id){
 const c=cardForGame(g,id);
 const ranks=g.roundPoints.map((p,i)=>potential(g,c,i,p));
 return c.power+.65*(ranks.reduce((s,v)=>s+v,0)/ranks.length-c.power);
}
// Beginner commits high-potential characters and may spend the trump early.
function chooseNoviceBattle(g,seat,rng){
 const ids=available(g,seat);
 const id=ids[bestIndex(ids.map(id=>cardForGame(g,id).power+cardForGame(g,id).amount+rng()*1.2))];
 const options=g.supports[seat].filter(s=>!g.supportUsed[seat].includes(s));
 return {type:'play',card:id,support:options.length&&rng()<(g.round===4?1:.70)?options[Math.floor(rng()*options.length)]:null};
}
// Normal evaluates today's public matchup and own trump, not enemy trump guesses or future rounds.
function chooseRegularBattle(g,seat,own,other,rng){
 const plain=other.filter(b=>!b.support);
 const rank=own.map(a=>plain.reduce((sum,b)=>sum+diff(hypothetical(g,seat,a,b),seat),0)/plain.length-(a.support&&g.round<4?.32:0));
 const a=own[bestIndex(rank.map(v=>v+rng()*.9))];
 return {type:'play',card:a.id,support:a.support};
}
// CPU never reads the opponent's hidden pending card, support choice, or support-use flag.
export function chooseCpu(g,seat,level='normal',rng=Math.random){
 if(!g||!(seat===0||seat===1))return null;
 // CPU receives the same filtered information as its player. Hypotheses, never actual secrets.
 if(!Array.isArray(g.supportHidden))g=viewFor(g,seat);
 if(g.phase==='draft'&&g.draftTurn===seat){
  const ids=g.pool;if(!ids.length)return null;
  if(level==='easy')return {type:'draft',card:ids[bestIndex(ids.map(id=>noviceRank(g,id)+rng()*1.4))]};
  const ranked=ids.map(id=>({id,value:level==='normal'?regularRank(g,id)+rng()*.9:draftRank(g,id,seat)+rng()*.15})).sort((a,b)=>b.value-a.value);
  return {type:'draft',card:ranked[0].id};
 }
 if(g.phase==='support'&&!g.supportCommitted[seat]){
  const ranked=g.supportCandidates.map(id=>({id,rank:level==='easy'?rng():supportRank(g,seat,id)+rng()*(level==='normal'?1.2:.2)})).sort((a,b)=>b.rank-a.rank);
  return {type:'support',supports:ranked.slice(0,g.supportCount).map(x=>x.id)};
 }
 if(g.phase!=='battle'||g.committed[seat])return null;
 const own=playOptions(g,seat),other=playOptions(g,1-seat);
 if(!own.length||!other.length)return null;
 if(level==='easy')return chooseNoviceBattle(g,seat,rng);
 if(level==='normal')return chooseRegularBattle(g,seat,own,other,rng);
 return chooseHardBattle(g,seat,rng);
}
