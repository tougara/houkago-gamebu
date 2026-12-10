/* 出世競争（仮）: online original office dice-card game.
   20 job names are from the prior design. All prices/numbers/effects below are PROVISIONAL playtest values. */
export const RISE_ID='shusse-race';
export const RISE_ROLES=['指導係','主任','主務','副長'];
export const RISE_PROMOTIONS=[12,25,45];
export const RISE_START_POINTS=5,RISE_MAX_PLAYERS=6;
export const RISE_CARDS=[
 ['overtime','超勤',1,1,2,'self','実務'],
 ['holiday','休日出勤',2,1,2,'any','実務'],
 ['pt','PT',3,2,3,'self','課題'],
 ['cooperation','融合と連携',9,6,6,'self','課題',['pt','wg'],3],
 ['wg','WG',4,2,3,'self','課題'],
 ['normal','通常業務',5,1,2,'any','実務'],
 ['double','兼務',6,3,4,'self','実務',['normal'],2],
 ['delivery','実現課題',7,4,5,'self','課題'],
 ['chief-one','担当副長と1on1',8,5,6,'self','社内調整',['delivery','challenge'],4],
 ['challenge','挑戦課題',9,5,6,'self','課題'],
 ['rumor','噂話',4,2,1,'other','コミュニケーション'],
 ['appeal','アピール',6,3,2,'other','コミュニケーション'],
 ['dating','秘密の交際',7,4,3,'other','コミュニケーション'],
 ['tip','告げ口',8,5,3,'other','コミュニケーション'],
 ['senior-one','統括と1on1',10,7,4,'other','社内調整'],
 ['study','勉強会',3,2,2,'any','成長'],
 ['exchange','意見交換会',5,3,2,'any','コミュニケーション'],
 ['transfer','出向',10,6,7,'self','異動'],
 ['intern','インターン',11,7,8,'self','成長'],
 ['long-training','長期研修',12,8,9,'self','成長']
].map(([id,name,dice,cost,gain,trigger,category,combo=[],comboBonus=0])=>Object.freeze({id,name,dice,cost,gain,trigger,category,combo,comboBonus}));
const byId=new Map(RISE_CARDS.map(c=>[c.id,c]));
const log=(g,s)=>{g.lastEvent=s;g.log.unshift(s);g.log.length=Math.min(g.log.length,12)};
const award=(p,x)=>{const before=p.points;p.points=Math.max(0,Math.min(999,p.points+x));return p.points-before};
const count=(p,id)=>p.cards.filter(x=>x===id).length;
export function createRise(members){
 if(!Array.isArray(members)||members.length<2||members.length>RISE_MAX_PLAYERS||new Set(members.map(p=>p.id)).size!==members.length)throw Error('Invalid players');
 return {stage:'setup',players:members.map(p=>({id:p.id,name:p.name,icon:p.icon,points:5,rank:0,cards:[],ready:false})),
  turn:1,turnIndex:0,roll:null,log:[],winner:null,lastEvent:'5区分で最初の業務を購入して準備完了を押そう！'};
}
export function riseView(g){
 if(!g)return null;
 return {stage:g.stage,players:g.players.map(p=>({...p,cards:[...p.cards],role:RISE_ROLES[p.rank]})),turn:g.turn,
  turnId:g.players[g.turnIndex]?.id,roll:g.roll?{...g.roll,dice:[...g.roll.dice]}:null,log:[...g.log],winner:g.winner,
  lastEvent:g.lastEvent,roles:RISE_ROLES,promotions:RISE_PROMOTIONS,cards:RISE_CARDS};
}
function collect(g,roller,n){
 const events=[];
 for(const trigger of ['other','any','self'])for(const owner of g.players)for(const id of owner.cards){
  const c=byId.get(id);
  if(!c||c.dice!==n||c.trigger!==trigger||trigger==='self'&&owner!==roller||trigger==='other'&&owner===roller)continue;
  if(trigger==='other'){
   const paid=Math.min(roller.points,c.gain,999-owner.points);
   if(paid){award(roller,-paid);award(owner,paid);events.push(owner.name+'が'+c.name+'で'+paid+'区分獲得')}
  }else{
   const combo=c.combo.length&&c.combo.every(x=>count(owner,x)>0);
   const gained=award(owner,c.gain+(combo?c.comboBonus:0));
   if(gained)events.push(owner.name+'：'+c.name+'で＋'+gained+'区分'+(combo?'（コンボ）':''));
  }
 }
 return events;
}
function next(g){
 if(g.turn>=120){
  g.stage='finished';g.winner=[...g.players].sort((a,b)=>b.rank-a.rank||b.points-a.points)[0].id;log(g,'試遊版の最大ターン到達。役職と区分で判定');return;
 }
 g.turn++;g.turnIndex=(g.turnIndex+1)%g.players.length;g.stage='roll';g.roll=null;
}
export function riseAction(g,id,a,random=Math.random){
 if(!g||!a||typeof a!=='object'||g.stage==='finished')return false;
 const p=g.players.find(x=>x.id===id);
 if(!p)return false;
 if(g.stage==='setup'){
  if(a.type==='buy'&&!p.ready){
   const c=byId.get(a.cardId);
   if(!c||p.points<c.cost||count(p,c.id)>=3||p.cards.length>=24)return false;
   award(p,-c.cost);p.cards.push(c.id);log(g,p.name+'が'+c.name+'を購入（−'+c.cost+'区分）');return true;
  }
  if(a.type==='ready'&&!p.ready&&p.cards.length){
   p.ready=true;log(g,p.name+'が準備完了');
   if(g.players.every(x=>x.ready)){g.stage='roll';log(g,'全員準備完了！ '+g.players[0].name+'から開始')}
   return true;
  }
  if(a.type==='unready'&&p.ready){p.ready=false;log(g,p.name+'が準備を再開');return true}
  return false;
 }
 if(p!==g.players[g.turnIndex])return false;
 if(g.stage==='roll'){
  if(a.type!=='roll'||![1,2].includes(a.dice))return false;
  const dice=Array.from({length:a.dice},()=>1+Math.floor(Math.max(0,Math.min(.999999,Number(random())||0))*6));
  const sum=dice.reduce((x,y)=>x+y,0);g.roll={dice,total:sum,by:id};g.stage='shop';
  award(p,1);const pays=collect(g,p,sum);
  log(g,p.name+'：'+dice.join('＋')+'＝'+sum+'。基本＋1区分'+(pays.length?'／'+pays.join('／'):''));return true;
 }
 if(g.stage!=='shop')return false;
 if(a.type==='buy'){
  const c=byId.get(a.cardId);
  if(!c||p.points<c.cost||count(p,c.id)>=3||p.cards.length>=24)return false;
  award(p,-c.cost);p.cards.push(c.id);log(g,p.name+'が'+c.name+'を購入（−'+c.cost+'区分）');next(g);return true;
 }
 if(a.type==='promote'){
  const cost=RISE_PROMOTIONS[p.rank];
  if(cost===undefined||p.points<cost)return false;
  award(p,-cost);p.rank++;log(g,p.name+'が'+RISE_ROLES[p.rank]+'へ昇進！（−'+cost+'区分）');
  if(p.rank===3){g.stage='finished';g.winner=id}else next(g);
  return true;
 }
 if(a.type==='pass'){log(g,p.name+'は購入せず次の人へ');next(g);return true}
 return false;
}
