// 放課後ギルド — original competitive deck-building engine.
// Pure rules shared by local CPU matches and the authoritative online room.
export const VERSION=1, ROUNDS=8, ENERGY=3, HAND=5, TURN_MS=90000;
const make=(id,name,character,price,energy,effects={})=>({id,name,character,price,energy,coin:0,plan:0,draw:0,next:0,discount:0,first:0,...effects});
export const CARDS=Object.freeze(Object.fromEntries([
 make('fund','活動資金',null,0,1,{coin:2}),
 make('idea','作戦メモ',null,0,1,{plan:2}),
 make('help','お手伝い',null,0,1,{coin:1,plan:1}),
 make('captain','司令塔',0,6,2,{coin:4,plan:3}),
 make('shortcut','近道の達人',1,4,1,{coin:2,draw:1}),
 make('flash','ひらめき',2,5,1,{coin:1,plan:2,draw:1}),
 make('bold','大勝負',3,6,2,{plan:5,coin:1}),
 make('team','チームワーク',4,4,1,{coin:2,plan:1}),
 make('field','現場の切り札',5,4,1,{coin:3}),
 make('steady','堅実設計',6,5,2,{coin:5,plan:2}),
 make('intel','情報ネット',7,4,1,{plan:2,draw:1}),
 make('setup','先回り',8,4,1,{coin:2,next:2}),
 make('talk','交渉上手',9,5,1,{coin:1,plan:3}),
 make('adapt','臨機応変',10,4,1,{plan:1,draw:2}),
 make('focus','集中モード',11,5,1,{coin:2,plan:2}),
 make('lead','先手必勝',12,6,1,{coin:1,plan:1,first:1}),
 make('deal','目利き',13,5,1,{coin:2,discount:2}),
 make('cheer','声援',15,4,1,{plan:3}),
 make('rhythm','リズム',16,4,1,{coin:1,plan:2}),
 make('snack','おやつ補給',17,5,1,{coin:2,draw:2}),
 make('ai','先読み',18,5,1,{plan:2,next:2})
].map(c=>[c.id,Object.freeze(c)])));
export const RECRUITS=Object.freeze(Object.values(CARDS).filter(c=>c.price>0).map(c=>c.id));
export const CHARACTERS=Object.freeze([
 ['雄大','00','#e34444'],['松','01','#36a7c5'],['もも','02','#ef87b5'],
 ['じゅり','03','#9861cb'],['ゆみ','04','#d9b52c'],['けんすけ','05','#38a064'],
 ['トミー','06','#3064ce'],['ぶち','07','#3064ce'],['いーだー','08','#3064ce'],
 ['もえ','09','#ed9136'],['りおな','10','#ed9136'],['えりぬ','11','#ed9136'],
 ['舞','12','#8c2748'],['みおりん','13','#8c2748'],null,
 ['きほ','15','#db4a8d'],['いちか','16','#79c8ef'],['からっぴぃ','karage','#a87343'],['コア','core','#7e858d']
]);
export const AVATARS=Object.freeze(CHARACTERS.flatMap((v,i)=>v?[i]:[]));
export const MISSIONS=Object.freeze({
 room:{name:'部室のリニューアル',cost:3,vp:2,icon:'✦',tier:0},
 welcome:{name:'新入部員歓迎会',cost:4,vp:3,icon:'✧',tier:0},
 puzzle:{name:'謎解きイベント',cost:5,vp:4,icon:'◈',tier:1},
 festival:{name:'学園祭プロジェクト',cost:6,vp:5,icon:'✹',tier:1},
 league:{name:'最強チーム決定戦',cost:7,vp:6,icon:'✶',tier:2},
 legend:{name:'伝説の放課後',cost:8,vp:7,icon:'◆',tier:2}
});
export const START_DECK=Object.freeze(['fund','fund','fund','fund','fund','idea','idea','idea','help','help']);
export function shuffle(input,rng=Math.random){
 const a=[...input];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;
}
const log=(g,text)=>{g.log.unshift({turn:g.turn+1,text});g.log=g.log.slice(0,32)};
function draw(p,n,rng){let count=0;while(n--){if(!p.deck.length&&p.discard.length){p.deck=shuffle(p.discard,rng);p.discard=[]}
 if(!p.deck.length)break;p.hand.push(p.deck.pop());count++}return count}
export const collectionBonus=p=>Math.floor(Object.keys(p.owned).length/3);
export const points=p=>p.missionPoints+collectionBonus(p);
export const roundOf=g=>Math.min(ROUNDS,Math.floor(g.turn/g.players.length)+1);
export const current=g=>g.players[g.turn%g.players.length];
export const recruitCost=(p,id)=>Math.max(1,CARDS[id].price-p.discount);
function startTurn(g,rng,now){
 const p=current(g);p.coin=p.nextCoin;p.nextCoin=0;p.plan=0;p.energy=ENERGY;p.discount=0;p.recruited=false;p.claimed=false;
 p.hand=[];p.played=[];draw(p,HAND,rng);g.deadline=now+TURN_MS;log(g,p.name+'のターン');
}
export function createGame(players,rng=Math.random,now=Date.now()){
 if(!Array.isArray(players)||players.length<2||players.length>4||new Set(players.map(p=>p.id)).size!==players.length)throw new Error('2〜4人で遊べます');
 const recruitDeck=shuffle(RECRUITS.flatMap(x=>[x,x,x]),rng),missions=[0,1,2].map(t=>shuffle(Object.keys(MISSIONS).filter(k=>MISSIONS[k].tier===t).flatMap(k=>Array(12).fill(k)),rng));
 const g={version:VERSION,turn:0,revision:0,finished:false,deadline:0,players:players.map((p,i)=>({
  id:String(p.id),name:String(p.name).slice(0,16),avatar:AVATARS.includes(p.avatar)?p.avatar:AVATARS[i],cpu:!!p.cpu,
  deck:shuffle(START_DECK,rng),discard:[],hand:[],played:[],coin:0,plan:0,energy:0,discount:0,nextCoin:0,recruited:false,claimed:false,
  owned:{},missions:[],missionPoints:0
 })),recruitDeck,market:recruitDeck.splice(0,5),missionDecks:missions,missionMarket:missions.map(p=>p.pop()),log:[]};
 startTurn(g,rng,now);return g;
}
const fail=error=>({ok:false,error});
export function act(g,id,action,rng=Math.random,now=Date.now()){
 if(!g||g.finished)return fail('対戦は終了しています');
 const p=current(g);if(p.id!==id)return fail('あなたのターンではありません');
 if(!action||typeof action!=='object')return fail('操作を確認してね');
 if(action.type==='play'){
  const i=action.index;
  if(!Number.isInteger(i)||i<0||i>=p.hand.length)return fail('手札がありません');
  const card=CARDS[p.hand[i]];if(!card||card.energy>p.energy)return fail('行動力が足りません');
  const first=p.played.length===0;p.hand.splice(i,1);p.played.push(card.id);p.energy-=card.energy;p.energy+=first?card.first:0;
  p.coin+=card.coin;p.plan+=card.plan;p.nextCoin+=card.next;p.discount+=card.discount;draw(p,card.draw,rng);
  log(g,p.name+'：'+card.name+'を使用');
 }else if(action.type==='recruit'){
  const i=action.index;if(!Number.isInteger(i)||i<0||i>=g.market.length||!g.market[i])return fail('仲間がいません');
  if(p.recruited)return fail('仲間の加入は1ターンに1人まで');
  const cid=g.market[i],cost=recruitCost(p,cid);if(p.coin<cost)return fail('資金が足りません');
  p.coin-=cost;p.recruited=true;p.discard.push(cid);p.owned[cid]=(p.owned[cid]||0)+1;
  g.market[i]=g.recruitDeck.shift()||null;
  log(g,p.name+'：'+CARDS[cid].name+'が加入');
 }else if(action.type==='mission'){
  const i=action.index;if(!Number.isInteger(i)||i<0||i>=g.missionMarket.length||!g.missionMarket[i])return fail('作戦がありません');
  if(p.claimed)return fail('作戦達成は1ターンに1回まで');
  const mid=g.missionMarket[i],m=MISSIONS[mid];if(p.plan<m.cost)return fail('作戦力が足りません');
  p.plan-=m.cost;p.claimed=true;p.missions.push(mid);p.missionPoints+=m.vp;
  g.missionMarket[i]=g.missionDecks[i].pop()||null;
  log(g,p.name+'：'+m.name+' 達成（+'+m.vp+'点）');
 }else if(action.type==='end'){
  p.discard.push(...p.hand,...p.played);p.hand=[];p.played=[];p.coin=p.plan=p.energy=p.discount=0;
  g.turn++;if(g.turn>=ROUNDS*g.players.length){g.finished=true;g.deadline=0;log(g,'全8ラウンド終了')}else startTurn(g,rng,now);
 }else return fail('不明な操作です');
 g.revision++;return {ok:true};
}
// No private deck order or other players' hands leave the authority.
export function gameView(g,id){
 if(!g)return null;
 const p=g.players.find(p=>p.id===id);
 return {version:g.version,revision:g.revision,turn:g.turn,round:roundOf(g),rounds:ROUNDS,finished:g.finished,deadline:g.deadline,
  active:g.finished?null:current(g).id,market:[...g.market],missionMarket:[...g.missionMarket],log:g.log.map(o=>({...o})),
  players:g.players.map(o=>({id:o.id,name:o.name,avatar:o.avatar,cpu:o.cpu,deck:o.deck.length,discard:o.discard.length,handCount:o.hand.length,
    played:[...o.played],coin:o.coin,plan:o.plan,energy:o.energy,discount:o.discount,nextCoin:o.nextCoin,recruited:o.recruited,claimed:o.claimed,
    owned:{...o.owned},missions:[...o.missions],missionPoints:o.missionPoints,bonus:collectionBonus(o),points:points(o)})),
  hand:p?[...p.hand]:[]};
}
function recruitValue(p,card,round){
 const unseen=!p.owned[card.id],future=ROUNDS-round;
 if(future===0)return unseen&&(Object.keys(p.owned).length+1)%3===0?2:0;
 const power=(card.coin+card.plan*.95+card.draw*.95+card.discount*.75+card.next*.7+card.first*2.4)/card.energy;
 return (power-1.45)*(.6+future*.34)+ (unseen?.48:0);
}
function bestRecruit(g,p,coin,discount,round){
 if(p.recruited)return {index:-1,value:0};
 let best={index:-1,value:0};
 for(let i=0;i<g.market.length;i++){const c=CARDS[g.market[i]];if(!c||Math.max(1,c.price-discount)>coin)continue;
  const value=recruitValue(p,c,round);if(value>best.value)best={index:i,value}}
 return best;
}
function bestMission(g,p,plan){
 if(p.claimed)return {index:-1,value:0};
 let best={index:-1,value:0};
 for(let i=0;i<g.missionMarket.length;i++){const m=MISSIONS[g.missionMarket[i]];if(m&&m.cost<=plan&&m.vp>best.value)best={index:i,value:m.vp}}
 return best;
}
// Evaluates legal visible-card sequences. Does not inspect the remaining shuffled deck.
export function cpuChoice(g){
 if(g.finished)return null;const p=current(g),round=roundOf(g);
 const score=(coin,plan,discount,side)=>bestMission(g,p,plan).value*2.4+bestRecruit(g,p,coin,discount,round).value*.9+
  (p.claimed?0:Math.min(plan,8)*.12)+(p.recruited?0:Math.min(coin,7)*.13)+side;
 let best={score:score(p.coin,p.plan,p.discount,0),first:-1};
 function search(ids,energy,coin,plan,discount,side,count,first){
  const rating=score(coin,plan,discount,side);
  if(first!==-1&&(rating>best.score+1e-6||(rating>=best.score&&best.first===-1)))best={score:rating,first};
  const seen=new Set();
  for(const i of ids){const c=CARDS[p.hand[i]];if(seen.has(c.id)||c.energy>energy)continue;seen.add(c.id);
   const extra=count===0&&p.played.length===0?c.first:0;
   search(ids.filter(x=>x!==i),energy-c.energy+extra,coin+c.coin,plan+c.plan,discount+c.discount,side+c.draw*.45+(round<ROUNDS?c.next*.16:0),count+1,first===-1?i:first);
  }
 }
 search(p.hand.map((_,i)=>i),p.energy,p.coin,p.plan,p.discount,0,0,-1);
 if(best.first!==-1)return {type:'play',index:best.first};
 const mission=bestMission(g,p,p.plan);if(mission.index!==-1)return {type:'mission',index:mission.index};
 const recruit=bestRecruit(g,p,p.coin,p.discount,round);if(recruit.index!==-1)return {type:'recruit',index:recruit.index};
 return {type:'end'};
}
export function cpuTurn(g,rng=Math.random,now=Date.now()){
 const seat=current(g).id;let count=0;
 while(!g.finished&&current(g).id===seat&&count++<18){const a=cpuChoice(g);if(!act(g,seat,a,rng,now).ok)break}
 if(!g.finished&&current(g).id===seat)act(g,seat,{type:'end'},rng,now);
}
