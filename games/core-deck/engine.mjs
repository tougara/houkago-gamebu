import {CARDS,BASIC,KINGDOM,SETS,AVATARS,isAction,isTreasure,isVictory,sorted} from './cards.mjs';
export const RULE_VERSION=1;
export function random(g){let x=g.rng>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;g.rng=x>>>0||1;return g.rng/4294967296}
export function shuffle(g,a){for(let i=a.length-1;i>0;i--){let j=Math.floor(random(g)*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export function validKingdom(ids){return Array.isArray(ids)&&ids.length===10&&new Set(ids).size===10&&ids.every(id=>KINGDOM.includes(id))}
export function randomKingdom(seed=Date.now()){return shuffle({rng:seed>>>0||1},[...KINGDOM]).slice(0,10)}
const label=id=>CARDS[id].name;
const p=(g,i)=>g.players[i];
const addLog=(g,msg)=>{g.log.push({n:++g.logSeq,msg});if(g.log.length>100)g.log.shift()};
const otherSeats=(g,i)=>Array.from({length:g.players.length-1},(_,j)=>(i+j+1)%g.players.length);
const logSeat=(g,i,msg)=>addLog(g,p(g,i).name+'：'+msg);
const assert=(condition,msg='現在はその操作ができません')=>{if(!condition)throw new Error(msg)};
export const emptyPiles=g=>Object.values(g.supply).filter(n=>n===0).length;
export const owned=(pl)=>[...pl.hand,...pl.deck,...pl.discard,...pl.played,...pl.setAside,...pl.revealed];
export function points(pl){const all=owned(pl);return all.reduce((v,id)=>v+(id==='gardens'?Math.floor(all.length/10):(CARDS[id].vp||0)),0)}
function popDeck(g,i){const pl=p(g,i);if(!pl.deck.length&&pl.discard.length){pl.deck=shuffle(g,pl.discard.splice(0));logSeat(g,i,'捨て札をシャッフル')}return pl.deck.pop()}
function draw(g,i,n){const pl=p(g,i);let count=0;for(let z=0;z<n;z++){let id=popDeck(g,i);if(!id)break;pl.hand.push(id);count++}return count}
function gain(g,i,id,dest='discard'){if(!(g.supply[id]>0))return false;g.supply[id]--;p(g,i)[dest].push(id);logSeat(g,i,label(id)+'を獲得'+(dest==='hand'?' → 手札':dest==='deck'?' → 山札':''));return true}
function moveFromHand(g,i,indices,dest,{hidden=false}={}){const pl=p(g,i),items=indices.map(j=>pl.hand[j]);for(const j of [...indices].sort((a,b)=>b-a))pl.hand.splice(j,1);if(dest==='trash')g.trash.push(...items);else pl[dest].push(...items);if(items.length){let verb=dest==='trash'?'廃棄':dest==='deck'?'山札の上へ':dest==='played'?'プレイ':'捨て札へ';logSeat(g,i,(hidden?items.length+'枚':items.map(label).join('・'))+'を'+verb)}return items}
function beginTurn(g,i){g.turn=i;g.phase='action';g.actions=1;g.buys=1;g.coins=0;g.merchants=0;g.silverPlayed=false;g.bought=false;g.playCount=0;logSeat(g,i,'ターン開始')}
export function createGame({players,kingdom=SETS.first.cards,seed=Date.now(),first=undefined}){
 assert(Array.isArray(players)&&players.length>=2&&players.length<=4,'人数は2〜4人');assert(validKingdom(kingdom),'王国カードを10種類選んでください');
 const n=players.length,v=n===2?8:12;
 const g={version:RULE_VERSION,rng:Number(seed)>>>0||1,kingdom:sorted(kingdom),supply:{copper:60-7*n,silver:40,gold:30,estate:v,duchy:v,province:v,curse:10*(n-1)},players:[],trash:[],turn:0,round:1,prompt:null,tasks:[],protected:[],log:[],logSeq:0,finished:false,result:null,revision:0};
 for(const id of g.kingdom)g.supply[id]=isVictory(id)?v:10;
 players.forEach((pl,i)=>{const hand=[],deck=shuffle(g,[...Array(7).fill('copper'),...Array(3).fill('estate')]);g.players.push({name:String(pl.name||'プレイヤー'+(i+1)).slice(0,16),avatar:AVATARS[pl.avatar]?pl.avatar:0,cpu:!!pl.cpu,difficulty:['easy','normal','hard'].includes(pl.difficulty)?pl.difficulty:'normal',deck,hand,discard:[],played:[],setAside:[],revealed:[],turns:0});draw(g,i,5)});
 const start=Number.isInteger(first)&&first>=0&&first<n?first:Math.floor(random(g)*n);g.first=start;beginTurn(g,start);return g
}
const handOptions=(g,i,test=()=>true)=>p(g,i).hand.flatMap((id,j)=>test(id)?[{key:String(j),id}]:[]);
const zoneOptions=(g,i,zone,test=()=>true)=>p(g,i)[zone].flatMap((id,j)=>test(id)?[{key:String(j),id}]:[]);
const queue=(g,...tasks)=>g.tasks.unshift(...tasks);
function ask(g,i,text,choices,min,max,kind,data={}){
 max=Math.min(max,choices.length);min=Math.min(min,max);
 if(!choices.length||max===0){resolve(g,{actor:i,kind,data,options:choices},[]);return}
 g.prompt={actor:i,text,options:choices,min,max,kind,data}
}
function gainPrompt(g,i,limit,dest='discard',treasureOnly=false){const choices=Object.keys(g.supply).filter(id=>g.supply[id]>0&&CARDS[id].cost<=limit&&(!treasureOnly||isTreasure(id))).map(id=>({key:id,id}));ask(g,i,limit+'金以下の'+(treasureOnly?'財宝':'カード')+'を獲得'+(dest==='hand'?'（手札へ）':''),choices,1,1,'gain',{dest})}
function applyBonus(g,i,id){const c=CARDS[id];if(c.draw)draw(g,i,c.draw);g.actions+=c.actions||0;g.buys+=c.buys||0;g.coins+=c.coins||0}
function doEffect(g,i,id){
 const pl=p(g,i),c=CARDS[id];g.playCount++;if(c.type==='attack'){
  g.protected=[];queue(g,...otherSeats(g,i).map(target=>({op:'react',i:target,card:id,by:i})),{op:'attackResolve',i,card:id});return
 }
 applyBonus(g,i,id);
 switch(id){
 case 'cellar': ask(g,i,'交換する手札を選択（何枚でも）',handOptions(g,i),0,pl.hand.length,'cellar');break;
 case 'chapel': ask(g,i,'廃棄するカードを0〜4枚選択',handOptions(g,i),0,4,'trash');break;
 case 'harbinger': ask(g,i,'山札の上に戻す捨て札を1枚選択（任意）',zoneOptions(g,i,'discard'),0,1,'harbinger');break;
 case 'merchant':g.merchants++;break;
 case 'vassal':{
  const top=popDeck(g,i);if(!top)break;pl.discard.push(top);logSeat(g,i,label(top)+'を山札から捨てた');if(isAction(top))ask(g,i,'家臣：捨てたアクションをプレイしますか？',[{key:'play',id:top}],0,1,'vassal',{id:top});break}
 case 'workshop':gainPrompt(g,i,4);break;
 case 'moneylender':ask(g,i,'銅貨1枚を廃棄して3金を得ますか？',handOptions(g,i,id=>id==='copper'),0,1,'moneylender');break;
 case 'poacher':{const n=Math.min(emptyPiles(g),pl.hand.length);if(n)ask(g,i,'空の山の数だけ捨てる（'+n+'枚）',handOptions(g,i),n,n,'discard');break}
 case 'remodel':ask(g,i,'改築：廃棄する手札を1枚選択',handOptions(g,i),1,1,'remodel');break;
 case 'throne':ask(g,i,'玉座の間：2回プレイするアクション（任意）',handOptions(g,i,isAction),0,1,'throne');break;
 case 'council':otherSeats(g,i).forEach(j=>draw(g,j,1));break;
 case 'library':queue(g,{op:'library',i});break;
 case 'mine':ask(g,i,'鉱山：廃棄する財宝1枚（任意）',handOptions(g,i,isTreasure),0,1,'mine');break;
 case 'sentry':{for(let j=0;j<2;j++){const top=popDeck(g,i);if(top)pl.revealed.push(top)}queue(g,{op:'sentryTrash',i});break}
 case 'artisan':queue(g,{op:'artisanTop',i});gainPrompt(g,i,5,'hand');break;
 }
}
function attack(g,i,card){const pl=p(g,i);
 switch(card){
 case 'witch':gain(g,i,'curse');break;
 case 'militia':{const n=Math.max(0,pl.hand.length-3);if(n)ask(g,i,'民兵の攻撃：手札を3枚にする（'+n+'枚捨てる）',handOptions(g,i),n,n,'discard');break}
 case 'bureaucrat':{const options=handOptions(g,i,isVictory);if(options.length)ask(g,i,'役人の攻撃：公開して山札へ戻す勝利点カード',options,1,1,'topHand');else logSeat(g,i,'勝利点なしの手札を公開：'+(pl.hand.map(label).join('・')||'なし'));break}
 case 'bandit':{for(let z=0;z<2;z++){const id=popDeck(g,i);if(id)pl.revealed.push(id)}logSeat(g,i,'山札から公開：'+(pl.revealed.map(label).join('・')||'なし'));const options=zoneOptions(g,i,'revealed',id=>isTreasure(id)&&id!=='copper');
 if(options.length)ask(g,i,'山賊の攻撃：公開した財宝から1枚を廃棄',options,1,1,'banditTrash');else pl.discard.push(...pl.revealed.splice(0));break}
 }
}
function resolve(g,q,keys){
 const i=q.actor,pl=p(g,i),idx=keys.map(Number),data=q.data||{};
 switch(q.kind){
 case 'gain':if(keys[0])gain(g,i,keys[0],data.dest);break;
 case 'cellar':moveFromHand(g,i,idx,'discard',{hidden:true});draw(g,i,idx.length);break;
 case 'trash':moveFromHand(g,i,idx,'trash');break;
 case 'discard':moveFromHand(g,i,idx,'discard',{hidden:true});break;
 case 'topHand':moveFromHand(g,i,idx,'deck',{hidden:data.hidden===true});break;
 case 'harbinger':if(keys.length){pl.deck.push(...pl.discard.splice(idx[0],1));logSeat(g,i,'捨て札の1枚を山札へ')}break;
 case 'vassal':if(keys.length){const top=pl.discard.pop();assert(top===data.id);pl.played.push(top);logSeat(g,i,label(top)+'を追加プレイ');queue(g,{op:'effect',i,card:top})}break;
 case 'moneylender':if(keys.length){moveFromHand(g,i,idx,'trash');g.coins+=3}break;
 case 'remodel':if(keys.length){const [id]=moveFromHand(g,i,idx,'trash');gainPrompt(g,i,CARDS[id].cost+2)}break;
 case 'mine':if(keys.length){const [id]=moveFromHand(g,i,idx,'trash');gainPrompt(g,i,CARDS[id].cost+3,'hand',true)}break;
 case 'throne':if(keys.length){const [id]=moveFromHand(g,i,idx,'played');queue(g,{op:'effect',i,card:id},{op:'repeat',i,card:id})}break;
 case 'protect':if(keys.length){g.protected.push(i);logSeat(g,i,'堀を公開して'+label(data.card)+'を防御')}break;
 case 'banditTrash':{if(keys.length){const [id]=pl.revealed.splice(idx[0],1);g.trash.push(id);logSeat(g,i,label(id)+'を廃棄')}pl.discard.push(...pl.revealed.splice(0));break}
 case 'libraryChoice':{const id=pl.revealed.pop();if(keys[0]==='skip')pl.setAside.push(id);else pl.hand.push(id);queue(g,{op:'library',i});break}
 case 'sentryTrash':{const items=idx.map(j=>pl.revealed[j]);for(const j of [...idx].sort((a,b)=>b-a))pl.revealed.splice(j,1);g.trash.push(...items);if(items.length)logSeat(g,i,items.map(label).join('・')+'を廃棄');queue(g,{op:'sentryDiscard',i});break}
 case 'sentryDiscard':{const items=idx.map(j=>pl.revealed[j]);for(const j of [...idx].sort((a,b)=>b-a))pl.revealed.splice(j,1);pl.discard.push(...items);if(items.length)logSeat(g,i,items.length+'枚を捨て札へ');queue(g,{op:'sentryOrder',i});break}
 case 'sentryOrder':{if(keys.length){const top=pl.revealed.splice(idx[0],1)[0];pl.deck.push(...pl.revealed.splice(0),top)}break}
 }
}
function run(g){
 let steps=0;while(!g.prompt&&g.tasks.length){if(++steps>1000)throw new Error('処理上限');const t=g.tasks.shift(),i=t.i,pl=p(g,i);
 switch(t.op){
 case 'effect':doEffect(g,i,t.card);break;
 case 'repeat':logSeat(g,i,label(t.card)+'の効果をもう一度');doEffect(g,i,t.card);break;
 case 'react':if(pl.hand.includes('moat'))ask(g,i,label(t.card)+'の攻撃：堀を公開して防ぎますか？',[{key:'reveal',id:'moat'}],0,1,'protect',{card:t.card});break;
 case 'attackResolve':applyBonus(g,i,t.card);if(t.card==='bandit')gain(g,i,'gold');if(t.card==='bureaucrat')gain(g,i,'silver','deck');queue(g,...otherSeats(g,i).filter(j=>!g.protected.includes(j)).map(j=>({op:'attack',i:j,card:t.card})));g.protected=[];break;
 case 'attack':attack(g,i,t.card);break;
 case 'library':{
  if(pl.hand.length>=7){pl.discard.push(...pl.setAside.splice(0));break}
  const top=popDeck(g,i);if(!top){pl.discard.push(...pl.setAside.splice(0));break}
  if(isAction(top)){pl.revealed.push(top);ask(g,i,'書庫：このアクションを手札に入れる？',[{key:'take',id:top,label:'手札に入れる'},{key:'skip',id:top,label:'脇に置く'}],1,1,'libraryChoice')}
  else{pl.hand.push(top);queue(g,{op:'library',i})}break}
 case 'sentryTrash':ask(g,i,'衛兵 1/3：廃棄するカード（任意）',zoneOptions(g,i,'revealed'),0,pl.revealed.length,'sentryTrash');break;
 case 'sentryDiscard':ask(g,i,'衛兵 2/3：捨てるカード（任意）',zoneOptions(g,i,'revealed'),0,pl.revealed.length,'sentryDiscard');break;
 case 'sentryOrder':if(pl.revealed.length===1)pl.deck.push(pl.revealed.pop());else if(pl.revealed.length>1)ask(g,i,'衛兵 3/3：次に引くカードを選択',zoneOptions(g,i,'revealed'),1,1,'sentryOrder');break;
 case 'artisanTop':ask(g,i,'職人：山札の上に置く手札を1枚選択',handOptions(g,i),1,1,'topHand',{hidden:true});break;
 }
 }
}
function finish(g){
 g.finished=true;g.phase='finished';const result=g.players.map((pl,seat)=>({seat,name:pl.name,avatar:pl.avatar,points:points(pl),turns:pl.turns,total:owned(pl).length,counts:Object.fromEntries([...new Set(owned(pl))].map(id=>[id,owned(pl).filter(c=>c===id).length]))})).sort((a,b)=>b.points-a.points||a.turns-b.turns);
 result.forEach((row,j)=>row.rank=j>0&&row.points===result[j-1].points&&row.turns===result[j-1].turns?result[j-1].rank:j+1);g.result={reason:g.supply.province===0?'属州が売り切れ':'供給の山が3つ空になった',ranking:result};addLog(g,'対戦終了：'+g.result.reason)
}
function endTurn(g){const i=g.turn,pl=p(g,i);pl.discard.push(...pl.hand.splice(0),...pl.played.splice(0));draw(g,i,5);pl.turns++;if(g.supply.province===0||emptyPiles(g)>=3){finish(g);return}const next=(i+1)%g.players.length;if(next===g.first)g.round++;beginTurn(g,next)}
function playTreasure(g,i,index){const pl=p(g,i);assert(isTreasure(pl.hand[index]));const [id]=moveFromHand(g,i,[index],'played');g.coins+=CARDS[id].money;if(id==='silver'&&!g.silverPlayed){g.coins+=g.merchants;g.silverPlayed=true}}
export function actor(g){return g.finished?null:g.prompt?g.prompt.actor:g.turn}
export function legal(g,i){if(g.finished||actor(g)!==i)return [];if(g.prompt)return ['choose'];const pl=p(g,i);
 if(g.phase==='action')return [...(g.actions>0&&pl.hand.some(isAction)?['play']:[]),'buyPhase'];
 return [...(!g.bought&&pl.hand.some(isTreasure)?['treasure','allTreasure']:[]),...(g.buys>0?['buy']:[]),'end']
}
export function command(g,i,cmd){
 assert(cmd&&typeof cmd==='object'&&!g.finished);assert(actor(g)===i,'あなたの操作順ではありません');
 const pl=p(g,i);const kind=cmd.kind;
 if(g.prompt){assert(kind==='choose');const q=g.prompt,keys=cmd.keys;assert(Array.isArray(keys)&&keys.every(k=>typeof k==='string')&&keys.length>=q.min&&keys.length<=q.max&&new Set(keys).size===keys.length&&keys.every(k=>q.options.some(o=>o.key===k)),'選択を確認してください');g.prompt=null;resolve(g,q,keys);run(g)}
 else if(g.phase==='action'){
  if(kind==='buyPhase'){g.phase='buy';logSeat(g,i,'購入フェーズ')}
  else {assert(kind==='play'&&g.actions>0&&Number.isInteger(cmd.index)&&isAction(pl.hand[cmd.index]));g.actions--;const [id]=moveFromHand(g,i,[cmd.index],'played');queue(g,{op:'effect',i,card:id});run(g)}
 }else if(g.phase==='buy'){
  if(kind==='end')endTurn(g);
  else if(kind==='treasure'){assert(!g.bought&&Number.isInteger(cmd.index));playTreasure(g,i,cmd.index)}
  else if(kind==='allTreasure'){assert(!g.bought);for(let j=pl.hand.length-1;j>=0;j--)if(isTreasure(pl.hand[j]))playTreasure(g,i,j)}
  else{assert(kind==='buy'&&typeof cmd.id==='string'&&Object.hasOwn(g.supply,cmd.id)&&g.supply[cmd.id]>0&&g.buys>0&&g.coins>=CARDS[cmd.id].cost,'購入できません');g.bought=true;g.coins-=CARDS[cmd.id].cost;g.buys--;gain(g,i,cmd.id);logSeat(g,i,label(cmd.id)+'を購入')}
 }else throw new Error('操作できません');
 g.revision++;return g
}
export function gameView(g,i){
 const pl=p(g,i),q=g.prompt;return {version:g.version,revision:g.revision,kingdom:g.kingdom,supply:{...g.supply},trash:[...g.trash],turn:g.turn,round:g.round,phase:g.phase,actions:g.actions,buys:g.buys,coins:g.coins,merchants:g.merchants,silverPlayed:g.silverPlayed,bought:g.bought,finished:g.finished,result:g.result,actor:actor(g),
 players:g.players.map((z,j)=>({seat:j,name:z.name,avatar:z.avatar,cpu:z.cpu,difficulty:z.difficulty,handCount:z.hand.length,deckCount:z.deck.length,discardCount:z.discard.length,discardTop:z.discard.at(-1)||null,played:[...z.played],turns:z.turns,...(j===i?{hand:[...z.hand],points:points(z),total:owned(z).length,deckSummary:Object.fromEntries([...new Set(owned(z))].map(id=>[id,owned(z).filter(z=>z===id).length]))}:{})})),
 prompt:q?{actor:q.actor,text:q.actor===i?q.text:p(g,q.actor).name+'がカード効果を選択中',...(q.actor===i?{options:q.options,min:q.min,max:q.max,kind:q.kind}: {})}:null,
 log:g.log.slice(-50),me:i,legal:legal(g,i),availableMoney:pl?pl.hand.reduce((s,id)=>s+(CARDS[id].money||0),0)+(!g.silverPlayed&&pl.hand.includes('silver')?g.merchants:0):0}
}
