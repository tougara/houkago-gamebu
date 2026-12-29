/* BODO BATTLE: two-player open draft and simultaneous card duels.
   No browser or transport dependencies. Card abilities are fictional game effects. */
export const RULE_VERSION=1;
const roster=[
 [0,'雄大',4,'大勝負','big',2,'3点の勝負で＋2','#e34444'],
 [1,'松',4,'冷静な判断','even',2,'同点のとき＋2','#36a7c5'],
 [2,'もも',3,'攻めのバトン','linkAttack',3,'直前に攻めタイプを出すと＋3','#ef87b5'],
 [3,'じゅり',3,'先制攻撃','first',3,'第1ラウンドで＋3','#9861cb'],
 [4,'ゆみ',2,'逆転の一手','behind',4,'得点で負けていたら＋4','#d9b52c'],
 [5,'けんすけ',5,'集中力','midPoint',1,'2点の勝負で＋1','#38a064'],
 [6,'トミー',4,'終盤勝負','late',2,'第4・5ラウンドで＋2','#3064ce'],
 [7,'ぶち',2,'小さな勝利','small',4,'1点の勝負で＋4','#3064ce'],
 [8,'いーだー',3,'守りの連携','linkGuard',3,'直前に守りタイプを出すと＋3','#3064ce'],
 [9,'もえ',3,'技巧コンボ','linkTrick',3,'直前に技巧タイプを出すと＋3','#ed9136'],
 [10,'りおな',2,'ジャイアントキル','opStrong',4,'相手の基本の強さが4以上なら＋4','#ed9136'],
 [11,'えりぬ',2,'ガードから一撃','linkGuard',4,'直前に守りタイプを出すと＋4','#ed9136'],
 [12,'舞',5,'連続攻撃','linkAttack',1,'直前に攻めタイプを出すと＋1','#8c2748'],
 [13,'みおりん',4,'技巧のバトン','linkTrick',2,'直前に技巧タイプを出すと＋2','#8c2748'],
 [15,'きほ',3,'ふるさとパワー','midPoint',3,'2点の勝負で＋3','#79c8ef'],
 [16,'いちか',5,'ここ一番','big',1,'3点の勝負で＋1','#db4a8d'],
 [17,'からっぴぃ',5,'最後のとさか','last',1,'第5ラウンドで＋1','#a87343'],
 [18,'コア',2,'守護の一手','even',4,'同点のとき＋4','#7e858d'],
];
export const TYPES=Object.freeze({
 attack:Object.freeze({name:'攻め',icon:'🔥'}),
 guard:Object.freeze({name:'守り',icon:'🛡'}),
 trick:Object.freeze({name:'技巧',icon:'✨'})
});
const groupAttack=new Set([0,5,7,9,12,17]),groupGuard=new Set([1,4,8,13,16,18]);
const typeOf=id=>groupAttack.has(id)?'attack':groupGuard.has(id)?'guard':'trick';
const linkType=effect=>({linkAttack:'attack',linkGuard:'guard',linkTrick:'trick'})[effect]||null;
export const CARDS=Object.freeze(roster.map(([id,name,power,skill,effect,amount,description,color])=>Object.freeze({
 id,name,power,skill,effect,amount,description,color,type:typeOf(id),art:'../bodojan/plus/art/'+(id===17?'karage':id===18?'core':String(id).padStart(2,'0'))+'.webp'
})));
const BY_ID=new Map(CARDS.map(c=>[c.id,c]));
export const card=id=>BY_ID.get(id);
export const DRAFT_PATTERN=Object.freeze([0,1,1,0,0,1,1,0,0,1,1,0]);
export const ROUND_POINTS=Object.freeze([1,1,2,2,3]);
export const MATCH_PATTERNS=Object.freeze([
 ['standard','標準戦','1・2・3点をバランスよく',[1,1,2,2,3]],
 ['big','大勝負','3点の勝負が2回',[1,1,2,3,3]],
 ['small','小刻み戦','1点の勝負が3回',[1,1,1,2,3]],
 ['middle','中得点戦','2点の勝負が3回',[1,2,2,2,3]]
].map(([id,name,description,points])=>Object.freeze({id,name,description,points:Object.freeze(points)})));
const drawSeed=()=>Math.floor(Math.random()*4294967295)>>>0;
function random(g){let x=g.rng>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;g.rng=x>>>0||1;return g.rng/4294967296}
function shuffle(g,a){for(let i=a.length-1;i>0;i--){let j=Math.floor(random(g)*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const copy=x=>JSON.parse(JSON.stringify(x));
export function createGame({seed,first,patternId}={}){
 const chosen=Number.isFinite(seed)?seed>>>0:drawSeed();
 const g={ruleVersion:RULE_VERSION,rng:chosen||1,phase:'draft',pool:[],hands:[[],[]],used:[[],[]],draftFirst:0,draftTurn:0,draftIndex:0,round:0,roundPoints:[],scores:[0,0],choices:[null,null],committed:[false,false],history:[],winner:null};
 // Equal strength-band representation in every 12-card draft.
 for(const power of [2,3,4,5])g.pool.push(...shuffle(g,CARDS.filter(c=>c.power===power).map(c=>c.id)).slice(0,3));
 shuffle(g,g.pool);const pattern=MATCH_PATTERNS.find(p=>p.id===patternId)||MATCH_PATTERNS[Math.floor(random(g)*MATCH_PATTERNS.length)];g.pattern=pattern.id;g.roundPoints=shuffle(g,[...pattern.points]);
 g.draftFirst=first===0||first===1?first:Math.floor(random(g)*2);
 g.draftTurn=g.draftFirst;
 return g;
}
export function available(g,seat){return g.hands[seat].filter(id=>!g.used[seat].includes(id))}
function active(c,context,seat,opp){
 const {round,points,scores,previous,previousCards}=context;
 const required=linkType(c.effect);if(required)return previousCards?.[seat]!=null&&card(previousCards[seat])?.type===required;
 switch(c.effect){
  case 'big':return points===3;
  case 'midPoint':return points===2;
  case 'small':return points===1;
  case 'behind':return scores[seat]<scores[1-seat];
  case 'ahead':return scores[seat]>scores[1-seat];
  case 'even':return scores[seat]===scores[1-seat];
  case 'first':return round===0;
  case 'early':return round<2;
  case 'middle':return round===1||round===2;
  case 'late':return round>=3;
  case 'last':return round===4;
  case 'prevLoss':return previous===1-seat;
  case 'prevWin':return previous===seat;
  case 'opStrong':return opp.power>=4;
  case 'opWeak':return opp.power<=3;
  default:return false;
 }
}
function context(g){return {round:g.round,points:g.roundPoints[g.round],scores:g.scores,previous:g.history.at(-1)?.winner??null,previousCards:g.history.at(-1)?.cards??null}}
export function evaluateDuel(g,ids){
 const cards=ids.map(card),ctx=context(g);if(cards.some(c=>!c))throw new Error('Invalid cards');
 const bonus=cards.map((c,i)=>active(c,ctx,i,cards[1-i])?c.amount:0),power=cards.map((c,i)=>c.power+bonus[i]);
 return {round:g.round,point:ctx.points,cards:ids.slice(),power,bonus,winner:power[0]!==power[1]?(power[0]>power[1]?0:1):bonus[0]!==bonus[1]?(bonus[0]>bonus[1]?0:1):null};
}
export function applyAction(g,seat,action){
 if(!g||!action||(seat!==0&&seat!==1)||!Number.isInteger(action.card)||!card(action.card))return false;
 const id=action.card;
 if(g.phase==='draft'){
  if(action.type!=='draft'||seat!==g.draftTurn||!g.pool.includes(id))return false;
  g.pool.splice(g.pool.indexOf(id),1);g.hands[seat].push(id);g.draftIndex++;
  if(g.draftIndex===12){g.phase='battle';g.draftTurn=null}
  else g.draftTurn=DRAFT_PATTERN[g.draftIndex]^g.draftFirst;
  return true;
 }
 if(g.phase!=='battle'||action.type!=='play'||g.choices[seat]!==null||!available(g,seat).includes(id))return false;
 g.choices[seat]=id;g.committed[seat]=true;
 if(g.choices.some(c=>c===null))return true;
 const result=evaluateDuel(g,g.choices);
 for(let i=0;i<2;i++)g.used[i].push(g.choices[i]);
 if(result.winner!==null)g.scores[result.winner]+=result.point;
 g.history.push(result);g.choices=[null,null];g.committed=[false,false];g.round++;
 if(g.round===5){g.phase='end';g.winner=g.scores[0]===g.scores[1]?null:g.scores[0]>g.scores[1]?0:1}
 return true;
}
export function viewFor(g,seat){
 if(!g||!(seat===0||seat===1))return null;
 const {phase,pool,hands,used,draftFirst,draftTurn,draftIndex,round,roundPoints,pattern,scores,choices,committed,history,winner}=g;
 const ownChoices=[null,null];ownChoices[seat]=choices[seat];
 return copy({ruleVersion:RULE_VERSION,phase,pool,hands,used,draftFirst,draftTurn,draftIndex,round,roundPoints,pattern,scores,choices:ownChoices,committed,history,winner});
}
function potential(c,round,points){
 if(linkType(c.effect))return c.power+(round===0?0:c.amount*.48);
 switch(c.effect){
  case 'big':return c.power+(points===3?c.amount:0);
  case 'midPoint':return c.power+(points===2?c.amount:0);
  case 'small':return c.power+(points===1?c.amount:0);
  case 'first':return c.power+(round===0?c.amount:0);
  case 'early':return c.power+(round<2?c.amount:0);
  case 'middle':return c.power+(round===1||round===2?c.amount:0);
  case 'late':return c.power+(round>=3?c.amount:0);
  case 'last':return c.power+(round===4?c.amount:0);
  case 'prevLoss':case 'prevWin':return c.power+(round===0?0:c.amount*.42);
  case 'even':return c.power+c.amount*(round===0?1:.25);
  case 'behind':case 'ahead':return c.power+(round===0?0:c.amount*.42);
  default:return c.power+c.amount*.55;
 }
}
function draftRank(g,id,seat){
 const c=card(id),ranks=g.roundPoints.map((p,i)=>potential(c,i,p));
 let score=Math.max(...ranks)*.62+ranks.reduce((s,v,i)=>s+v*(g.roundPoints[i]*.2+.8),0)/5*.38;
 // Prefer cards fitting different valuable turns rather than every card having the same trigger.
 const preferred=ranks.indexOf(Math.max(...ranks));
 const same=g.hands[seat].filter(a=>{const x=g.roundPoints.map((p,i)=>potential(card(a),i,p));return x.indexOf(Math.max(...x))===preferred}).length;
 const required=linkType(c.effect),allies=g.hands[seat].map(card);
 const mates=required?allies.filter(c=>c.type===required).length:0;
 if(required)score+=mates ? .42 : g.pool.some(id=>id!==c.id&&card(id).type===required) ? -.15 : -.75;
 score+=allies.filter(a=>linkType(a.effect)===c.type).length*.28;
 return score-same*.12+g.roundPoints[preferred]*.07;
}
function opportunity(g,id){
 if(g.round>=4)return 0;
 const c=card(id);return Math.max(...g.roundPoints.slice(g.round+1).map((p,j)=>Math.max(0,potential(c,g.round+1+j,p)-3)*p));
}
function hypothetical(g,seat,a,b){
 const ids=seat===0?[a,b]:[b,a],r=evaluateDuel(g,ids);
 return r;
}
function diff(r,seat){return r.winner===null?0:r.winner===seat?r.point:-r.point}
function simpleRanks(g,seat,first,second){
 return first.map(a=>{
  const wins=second.reduce((sum,b)=>sum+diff(hypothetical(g,seat,a,b),seat),0)/second.length;
  return wins-.22*opportunity(g,a)
 });
}
// CPU never reads g.choices[1-seat] (the hidden pending selection).
export function chooseCpu(g,seat,level='normal',rng=Math.random){
 if(!g||!(seat===0||seat===1))return null;
 if(g.phase==='draft'&&g.draftTurn===seat){
  const ids=g.pool;if(!ids.length)return null;
  if(level==='easy')return {type:'draft',card:ids[Math.floor(rng()*ids.length)]};
  const ranked=ids.map(id=>({id,value:draftRank(g,id,seat)+(level==='normal'?rng()*.7:rng()*.15)})).sort((a,b)=>b.value-a.value);
  return {type:'draft',card:ranked[0].id};
 }
 if(g.phase!=='battle'||g.committed[seat])return null;
 const own=available(g,seat),other=available(g,1-seat);if(!own.length||!other.length)return null;
 if(level==='easy')return {type:'play',card:own[Math.floor(rng()*own.length)]};
 const rank=simpleRanks(g,seat,own,other);
 if(level==='normal')return {type:'play',card:own[rank.map(v=>v+rng()*.35).reduce((best,v,i,a)=>v>a[best]?i:best,0)]};
 // One-round lookahead, weighted by likely opponent moves and score pressure.
 const enemyRank=simpleRanks(g,1-seat,other,own),maxEnemy=Math.max(...enemyRank),weights=enemyRank.map(v=>Math.exp((v-maxEnemy)*.75)),total=weights.reduce((a,b)=>a+b,0);
 const values=own.map((a,i)=>other.reduce((sum,b,j)=>{
  const r=hypothetical(g,seat,a,b),score=diff(r,seat);
  if(g.round===4){
   const final=g.scores[seat]-g.scores[1-seat]+score;
   return sum+weights[j]*(Math.sign(final)*8+score*.1);
  }
  const n={...g,round:g.round+1,scores:g.scores.slice(),history:[...g.history,r],used:[g.used[0].slice(),g.used[1].slice()]};
  if(r.winner!==null)n.scores[r.winner]+=r.point;
  n.used[seat].push(a);n.used[1-seat].push(b);
  const next=simpleRanks(n,seat,available(n,seat),available(n,1-seat));
  return sum+weights[j]*(score+.68*Math.max(...next)-.13*opportunity(g,a));
 },0)/total);
 // A small amount of variation stops deterministic repeated matches.
 return {type:'play',card:own[values.map(v=>v+rng()*.08).reduce((best,v,i,a)=>v>a[best]?i:best,0)]};
}
