/* 副長を目指せ！ v0.2 — original office theme with Machi Koro 2 turn structure.
 * Verified framework: 5 starting points, THREE alternating draft rounds,
 * shuffled 1-6/7-12/landmark decks, five DISTINCT visible types each,
 * 86 establishment cards (13x5, 7x3), 20 one-off landmarks,
 * 1-2 dice, red -> blue/green -> purple -> landmarks, 0-balance relief,
 * one build per turn, third landmark wins.
 * Individual prices/effects are independently designed trial values,
 * NOT a claim of verbatim or numerically exact original-card replication.
 */
export const RISE_ID='shusse-race';
export const RISE_ROLES=Object.freeze(['指導係','主任','主務','副長']);
export const RISE_START_POINTS=5,RISE_MAX_PLAYERS=6,RISE_INITIAL_ROUNDS=3;
const bounded=(v,min,max)=>Math.max(min,Math.min(max,v));
const CARD_ROWS=[
 // id, name, die, cost, income, trigger, count, category, combo ids, bonus
 ['overtime','超勤',1,1,1,'blue',5,'実務'],
 ['holiday','休日出勤',2,1,2,'blue',5,'実務'],
 ['pt','PT',3,2,2,'green',5,'課題'],
 ['wg','WG',4,2,2,'blue',5,'課題'],
 ['normal','通常業務',5,1,1,'green',5,'実務'],
 ['double','兼務',6,3,4,'green',5,'実務',['normal'],2],
 ['rumor','噂話',3,1,2,'red',5,'社内事情'],
 ['study','勉強会',2,2,2,'blue',5,'成長'],
 ['exchange','意見交換会',5,2,2,'blue',5,'社内調整'],
 ['appeal','アピール',4,3,2,'red',5,'社内事情'],
 ['delivery','実現課題',7,3,3,'green',5,'課題'],
 ['challenge','挑戦課題',9,4,4,'green',5,'課題'],
 ['dating','秘密の交際',7,3,3,'red',5,'社内事情'],
 ['cooperation','融合と連携',9,5,5,'green',3,'課題',['pt','wg'],3],
 ['chief-one','担当副長と1on1',8,6,4,'purple',3,'社内調整',['delivery','challenge'],2],
 ['tip','告げ口',8,3,3,'red',3,'社内事情'],
 ['senior-one','統括と1on1',10,6,5,'purple',3,'社内調整'],
 ['transfer','出向',10,6,6,'blue',3,'異動'],
 ['intern','インターン',11,6,7,'green',3,'成長'],
 ['long-training','長期研修',12,7,8,'green',3,'成長']
];
export const RISE_CARDS=Object.freeze(CARD_ROWS.map(([id,name,dice,cost,gain,trigger,count,category,combo=[],comboBonus=0])=>Object.freeze({
 id,name,dice,cost,gain,trigger,count,category,combo,comboBonus,deck:dice<=6?'low':'high'
})));
/* New original promotion-project titles. Prices differ by landmark AND by
 * 1st/2nd/3rd promotion, in the spirit of the three-step landmark economy. */
const LANDMARK_ROWS=[
 ['citation','職場表彰',[9,15,22],'instant',4,'建設直後に4区分受け取る'],
 ['support','改善提案採択',[10,16,22],'blueBoost',1,'自分の青業務の収入が1枚につき＋1'],
 ['mentor','上司からの推薦',[10,16,23],'greenBoost',1,'自分の緑業務の収入が1枚につき＋1'],
 ['benefits','福利厚生改革',[11,17,22],'rollAny',1,'自分は全員の出目で＋1区分'],
 ['spotlight','社内報掲載',[11,16,24],'instant',6,'建設直後に6区分受け取る'],
 ['budget','予算獲得',[12,18,23],'discount',1,'自分が業務を購入するとき1区分割引'],
 ['backup','頼れる応援部隊',[11,17,23],'rollOwn',2,'自分の番のサイコロ後に＋2区分'],
 ['special','特別手当制度',[12,18,24],'redBoost',1,'自分の赤業務の徴収が＋1'],
 ['review','管理者面談',[11,17,22],'instant',5,'建設直後に5区分受け取る'],
 ['network','広域ネットワーク',[12,18,25],'rollAny',2,'自分は全員の出目で＋2区分'],
 ['bonus','年度末賞与',[12,16,23],'doubleBonus',3,'自分がゾロ目を出すと＋3区分'],
 ['training','資格取得支援',[10,17,22],'discountLandmark',2,'次から昇進案件の費用が2区分割引'],
 ['union','組織横断チーム',[13,18,24],'blueBoostAll',1,'全員の青業務に1枚につき＋1区分'],
 ['studygrant','専門研究制度',[10,16,22],'rollOwn',1,'自分の番のサイコロ後に＋1区分'],
 ['weekend','休日制度改革',[12,18,25],'greenBoostAll',1,'全員の緑業務に1枚につき＋1区分'],
 ['regional','地域連携表彰',[10,16,24],'instant',7,'建設直後に7区分受け取る'],
 ['overtimepay','緊急対応加算',[12,17,24],'redShield',1,'徴収される区分を各効果で1減らす'],
 ['supportdesk','業務支援窓口',[11,17,24],'lowBonus',2,'収入処理後0区分なら追加＋2区分'],
 ['presentation','役員プレゼン',[12,18,25],'doubleExtra',0,'ゾロ目を出した人は追加ターンを得る（全員）'],
 ['innovation','職場DX推進',[13,19,26],'discountAll',1,'全員が業務購入時に1区分割引']
];
export const RISE_LANDMARKS=Object.freeze(LANDMARK_ROWS.map(([id,name,costs,effect,value,text])=>Object.freeze({
 id,name,costs,effect,value,text,deck:'landmark',trigger:'landmark'
})));
const FACILITIES=new Map(RISE_CARDS.map(x=>[x.id,x]));
const PROJECTS=new Map(RISE_LANDMARKS.map(x=>[x.id,x]));
const TYPES=['low','high','landmark'];
const note=(g,msg)=>{g.lastEvent=msg;g.log.unshift(msg);g.log.length=Math.min(g.log.length,15)};
const count=(p,id)=>p.cards.filter(x=>x===id).length;
const grant=(p,delta)=>{const old=p.points;p.points=bounded(p.points+delta,0,999);return p.points-old};
const active=(g)=>g.players[g.turnIndex];
const ownerOf=(g,id)=>g.players.find(p=>p.id===id);
const allLandmarks=(g)=>g.players.flatMap(p=>p.landmarks.map(id=>({owner:p,card:PROJECTS.get(id)})));
const hasEffect=(g,p,kind)=>allLandmarks(g).filter(x=>x.card.effect===kind&&(x.owner===p||kind.endsWith('All')||kind==='doubleExtra'||kind==='discountAll'));
const sumEffect=(g,p,kind)=>hasEffect(g,p,kind).reduce((n,x)=>n+x.card.value,0);
const shuffle=(arr,random)=>{for(let i=arr.length-1;i>0;i--){const j=Math.floor(bounded(Number(random())||0,0,.999999)*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}return arr};
function fill(g,pile){
 const market=g.market[pile],deck=g.decks[pile];
 while(market.length<5&&deck.length){
  const id=deck.pop(),stack=market.find(x=>x.id===id);
  if(stack)stack.count++;else market.push({id,count:1});
 }
}
export function createRise(members,random=Math.random){
 if(!Array.isArray(members)||members.length<2||members.length>RISE_MAX_PLAYERS||new Set(members.map(x=>x.id)).size!==members.length)throw Error('Invalid players');
 const g={version:2,stage:'setup',players:members.map(m=>({id:m.id,name:m.name,icon:m.icon,points:5,rank:0,cards:[],landmarks:[]})),
  setupRound:1,setupTurn:0,turnIndex:0,turn:1,roll:null,pending:null,extraTurn:false,decks:{low:[],high:[],landmark:[]},
  market:{low:[],high:[],landmark:[]},log:[],winner:null,lastEvent:''};
 for(const c of RISE_CARDS)for(let i=0;i<c.count;i++)g.decks[c.deck].push(c.id);
 for(const c of RISE_LANDMARKS)g.decks.landmark.push(c.id);
 for(const p of TYPES){shuffle(g.decks[p],random);fill(g,p)}
 note(g,'初期購入1/3周：順番に業務を1枚購入、またはパス');
 return g;
}
export function riseView(g){
 if(!g)return null;
 if(g.version!==2)return {stage:'legacy',lastEvent:'ルール更新につきホストが一度ゲームを終了してください',players:g.players||[]};
 return {version:2,stage:g.stage,players:g.players.map(p=>({...p,cards:[...p.cards],landmarks:[...p.landmarks],role:RISE_ROLES[p.rank]})),
  turn:g.turn,turnId:active(g)?.id,turnIndex:g.turnIndex,setupRound:g.setupRound,
  roll:g.roll?{...g.roll,dice:[...g.roll.dice]}:null,pending:g.pending?{...g.pending,options:[...g.pending.options]}:null,
  log:[...g.log],lastEvent:g.lastEvent,winner:g.winner,extraTurn:g.extraTurn,
  market:Object.fromEntries(TYPES.map(k=>[k,g.market[k].map(x=>({...x}))])),
  remaining:Object.fromEntries(TYPES.map(k=>[k,g.decks[k].length])),
  cards:RISE_CARDS,landmarks:RISE_LANDMARKS,roles:RISE_ROLES};
}
const available=(g,id)=>TYPES.some(t=>g.market[t].some(x=>x.id===id&&x.count>0));
export function landmarkCost(g,p,id){
 const card=PROJECTS.get(id);
 if(!card||!p||p.landmarks.length>=3)return Infinity;
 return Math.max(0,card.costs[p.landmarks.length]-sumEffect(g,p,'discountLandmark'));
}
export function facilityCost(g,p,id){
 const card=FACILITIES.get(id);if(!card)return Infinity;
 return Math.max(0,card.cost-sumEffect(g,p,'discount')-sumEffect(g,p,'discountAll'));
}
function buy(g,p,id){
 const project=PROJECTS.get(id),card=FACILITIES.get(id);
 if(!available(g,id)||!card&&!project)return false;
 if(project&&g.stage==='setup')return false;
 if(project&&(p.landmarks.length>=3||p.landmarks.includes(id)))return false;
 const cost=project?landmarkCost(g,p,id):facilityCost(g,p,id);
 if(p.points<cost)return false;
 const pile=project?'landmark':card.deck,stack=g.market[pile].find(x=>x.id===id);
 grant(p,-cost);stack.count--;
 if(!stack.count)g.market[pile].splice(g.market[pile].indexOf(stack),1);
 if(project){
  p.landmarks.push(id);p.rank=p.landmarks.length;
  note(g,p.name+'が昇進案件「'+project.name+'」を採択（−'+cost+'区分）。'+RISE_ROLES[p.rank]+'へ昇進！');
  if(project.effect==='instant'){grant(p,project.value);note(g,p.name+'：'+project.name+'で＋'+project.value+'区分')}
 }else{
  p.cards.push(id);note(g,p.name+'が'+card.name+'を購入（−'+cost+'区分）');
 }
 fill(g,pile);
 if(project&&p.rank===3){g.winner=p.id;g.stage='finished';note(g,p.name+'が副長に昇進して勝利！')}
 return true;
}
function next(g){
 g.roll=null;g.pending=null;
 if(g.stage==='setup'){
  g.setupTurn++;
  g.turnIndex=g.setupTurn%g.players.length;
  g.setupRound=Math.floor(g.setupTurn/g.players.length)+1;
  if(g.setupRound>RISE_INITIAL_ROUNDS){
   g.setupRound=3;g.stage='roll';g.turnIndex=0;g.turn=1;
   note(g,'初期購入3周が終了。'+active(g).name+'から本編開始！');
  }else note(g,'初期購入'+g.setupRound+'/3周：'+active(g).name+'の番');
  return;
 }
 if(g.extraTurn){
  g.extraTurn=false;g.stage='roll';g.turn++;
  note(g,active(g).name+'が追加ターン！');
 }else{
  g.stage='roll';g.turn++;g.turnIndex=(g.turnIndex+1)%g.players.length;
 }
}
function earn(g,p,v){if(v>0)return grant(p,v);return 0}
function rollIncome(g,roller,total,dice){
 const result=[];
 const rec=(text)=>{if(result.length<25)result.push(text)};
 // Red cards: anti-clockwise from roller, settle all cards for one player before next.
 for(let k=1;k<g.players.length;k++){
  const owner=g.players[(g.turnIndex-k+g.players.length)%g.players.length];
  for(const id of owner.cards){
   const c=FACILITIES.get(id);
   if(c?.trigger!=='red'||c.dice!==total)continue;
   const shield=sumEffect(g,roller,'redShield');
   const due=Math.max(0,c.gain+sumEffect(g,owner,'redBoost')-shield);
   const paid=Math.min(roller.points,due,999-owner.points);
   if(paid){grant(roller,-paid);earn(g,owner,paid);rec(owner.name+'：'+c.name+'で'+paid+'区分徴収')}
  }
 }
 // Blue and green bank income, owning-player order.
 for(const owner of g.players)for(const id of owner.cards){
  const c=FACILITIES.get(id);
  if(!c||c.dice!==total||!['blue','green'].includes(c.trigger))continue;
  if(c.trigger==='green'&&owner!==roller)continue;
  const gain=c.gain+(c.combo.length&&c.combo.every(x=>count(owner,x)>0)?c.comboBonus:0)+
   sumEffect(g,owner,c.trigger==='blue'?'blueBoost':'greenBoost')+
   sumEffect(g,owner,c.trigger==='blue'?'blueBoostAll':'greenBoostAll');
  const awarded=earn(g,owner,gain);
  if(awarded)rec(owner.name+'：'+c.name+' ＋'+awarded+'区分'+(c.combo.length&&c.combo.every(x=>count(owner,x)>0)?'（コンボ）':''));
 }
 // Interactive purple business negotiations are resolved by the roller later.
 g.pendingQueue=[];
 for(const id of roller.cards){
  const c=FACILITIES.get(id);
  if(c?.trigger==='purple'&&c.dice===total)g.pendingQueue.push(id);
 }
 g.extraTurn=dice.length===2&&dice[0]===dice[1]&&allLandmarks(g).some(x=>x.card.effect==='doubleExtra');
 if(result.length)note(g,result.join('／'));
 if(g.pendingQueue.length)beginChoice(g);
 else finalizeIncome(g);
}
function beginChoice(g){
 const id=g.pendingQueue[0],card=FACILITIES.get(id);
 g.stage='effect';g.pending={cardId:id,title:card.name,options:g.players.filter(p=>p!==active(g)).map(p=>({id:p.id,name:p.name,icon:p.icon}))};
 note(g,active(g).name+'が'+card.name+'の交渉相手を選択中');
}
function finalizeIncome(g){
 const roller=active(g);
 for(const {owner,card} of allLandmarks(g)){
  const kind=card.effect;
  let bonus=0;
  if(kind==='rollAny')bonus=card.value;
  if(kind==='rollOwn'&&owner===roller)bonus=card.value;
  if(kind==='doubleBonus'&&owner===roller&&g.roll.dice.length===2&&g.roll.dice[0]===g.roll.dice[1])bonus=card.value;
  if(kind==='lowBonus'&&owner.points===0)bonus=card.value;
  if(bonus){earn(g,owner,bonus);note(g,owner.name+'：'+card.name+'で＋'+bonus+'区分')}
 }
 if(roller.points===0){earn(g,roller,1);note(g,roller.name+'：区分が0なので救済＋1区分')}
 g.pending=null;g.pendingQueue=[];g.stage='shop';
}
export function riseAction(g,id,action,random=Math.random){
 if(!g||g.version!==2||!action||typeof action!=='object'||g.stage==='finished')return false;
 const p=ownerOf(g,id);
 if(!p||p!==active(g))return false; // Server-authenticated current player only
 if(g.stage==='setup'){
  if(action.type==='pass'){note(g,p.name+'は初期購入をパス');next(g);return true}
  if(action.type==='buy'&&buy(g,p,action.cardId)){next(g);return true}
  return false;
 }
 if(g.stage==='roll'){
  if(action.type!=='roll'||![1,2].includes(action.dice))return false;
  const dice=Array.from({length:action.dice},()=>1+Math.floor(bounded(Number(random())||0,0,.999999)*6));
  g.roll={dice,total:dice.reduce((a,b)=>a+b,0),by:id};
  note(g,p.name+'の出目：'+dice.join('＋')+'＝'+g.roll.total);
  rollIncome(g,p,g.roll.total,dice);return true;
 }
 if(g.stage==='effect'){
  if(action.type!=='choose'||!g.pending||!g.pending.options.some(x=>x.id===action.targetId))return false;
  const target=ownerOf(g,action.targetId),card=FACILITIES.get(g.pending.cardId);
  const due=card.gain+(card.combo.length&&card.combo.every(x=>count(p,x)>0)?card.comboBonus:0);
  const paid=Math.min(target.points,due,999-p.points);
  grant(target,-paid);earn(g,p,paid);
  note(g,p.name+'：'+card.name+'で'+target.name+'から'+paid+'区分');
  g.pendingQueue.shift();
  if(g.pendingQueue.length)beginChoice(g);else finalizeIncome(g);
  return true;
 }
 if(g.stage!=='shop')return false;
 if(action.type==='buy'&&buy(g,p,action.cardId)){
  if(g.stage!=='finished')next(g);
  return true;
 }
 if(action.type==='pass'){note(g,p.name+'は購入をパス');next(g);return true}
 return false;
}
