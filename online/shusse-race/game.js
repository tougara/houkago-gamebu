import {createRise,riseView,riseAction,RISE_CARDS,RISE_LANDMARKS,RISE_ROLES,RISE_INITIAL_ROUNDS} from '../../games/shusse-race/engine.js';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const q=new URLSearchParams(location.search),demo=q.get('testPlay')==='1';
const STORE='houkago-online-session-v1',base=String(window.HOUKAGO_ONLINE_API_URL||'').replace(/\/$/,'');
let session=null,room=null,ws=null,retry=0,stopped=false,shopFilter='all',botTimer=null,game=null;
const demoMembers=[{id:'demo-self',name:'あなた',icon:'🐱'},{id:'demo-2',name:'あおい',icon:'🐶'},{id:'demo-3',name:'ゆう',icon:'🦊'}];
const allCards=Object.fromEntries([...RISE_CARDS,...RISE_LANDMARKS].map(c=>[c.id,c]));
if(demo){
 session={id:'demo-self',code:'DEMO',token:''};game=createRise(demoMembers);
 room={hostId:'demo-self',gameId:'shusse-race',phase:'rise',members:demoMembers.map(x=>({...x,connected:true})),rise:riseView(game)};
}else{
 try{session=JSON.parse(sessionStorage.getItem(STORE)||'null')}catch{}
 if(!session||!(/^(?:[0-9]{4}|[A-Z2-9]{8})$/.test(session.code))||!(/^[a-f0-9]{64}$/.test(session.token))||
    q.get('room')&&q.get('room')!==session.code||!/^https:\/\/[a-z0-9.-]+$/i.test(base))location.replace('../');
}
const me=()=>session?.id,host=()=>room?.hostId===me(),data=()=>room?.rise||null;
const person=id=>data()?.players.find(p=>p.id===id);
const actor=d=>d.players.find(p=>p.id===d.turnId);
const canAct=d=>d.turnId===me()&&['setup','shop'].includes(d.stage);
const visible=(d,pile)=>d.market?.[pile]||[];
const marketEntries=d=>['low','high','landmark'].flatMap(pile=>visible(d,pile).map(stack=>({...stack,pile,card:allCards[stack.id]})));
const effectName={blue:'全員の出目で銀行収入',green:'自分の出目で銀行収入',red:'相手の出目で徴収',purple:'自分の出目で交渉'};
const roleStyle={blue:'blue',green:'green',red:'red',purple:'purple',landmark:'gold'};
const count=(p,id)=>p.cards.filter(x=>x===id).length;
const ownedLandmarks=(d)=>d.players.flatMap(p=>p.landmarks.map(id=>({owner:p,card:allCards[id]})));
function shopCost(d,p,c){
 if(c.deck==='landmark'){
  if(p.landmarks.length>=3)return Infinity;
  const own=ownedLandmarks(d).filter(x=>x.owner.id===p.id&&x.card.effect==='discountLandmark').reduce((n,x)=>n+x.card.value,0);
  return Math.max(0,c.costs[p.landmarks.length]-own);
 }
 const own=ownedLandmarks(d).filter(x=>x.owner.id===p.id&&x.card.effect==='discount').reduce((n,x)=>n+x.card.value,0);
 const all=ownedLandmarks(d).filter(x=>x.card.effect==='discountAll').reduce((n,x)=>n+x.card.value,0);
 return Math.max(0,c.cost-own-all);
}
function notice(text){$('notice').hidden=!text;$('notice').textContent=text||''}
function connection(text,good=false){$('connection').textContent=text;$('connection').classList.toggle('good',good)}
function lobby(clear=false){
 stopped=true;clearTimeout(botTimer);
 if(clear)sessionStorage.removeItem(STORE);
 if(ws){ws.onclose=null;ws.close();ws=null}
 location.replace('../'+(clear||demo?'':'?room='+encodeURIComponent(session.code)));
}
function send(action){
 if(demo){
  if(!riseAction(game,me(),action,Math.random)){notice('その操作はできないよ。');return}
  notice('');room.rise=riseView(game);render();botPlay();return;
 }
 if(ws?.readyState!==WebSocket.OPEN){notice('通信が切れているよ。再接続を確認してね。');return}
 ws.send(JSON.stringify({type:'rise-action',action}));
}
function connect(){
 if(demo||!session?.code||stopped)return;
 connection('接続中');
 const socket=new WebSocket(base.replace(/^http/,'ws')+'/api/rooms/'+session.code+'/ws?token='+encodeURIComponent(session.token));ws=socket;
 socket.onopen=()=>{if(ws!==socket)return;retry=0;connection('オンライン',true);notice('')};
 socket.onmessage=e=>{
  if(ws!==socket)return;
  let message;try{message=JSON.parse(e.data)}catch{return}
  if(message.type==='welcome'||message.type==='room'){
   room=message.room;
   if(room.phase!=='rise'){lobby(false);return}
   render();
  }else if(message.type==='left'){lobby(true)}
  else if(message.type==='error')notice(message.error||'通信エラー');
 };
 socket.onclose=e=>{
  if(ws!==socket||stopped)return;
  ws=null;connection('再接続中');
  if([4000,4002,4003].includes(e.code)){lobby(true);return}
  setTimeout(()=>{if(!stopped&&!ws)connect()},Math.min(15000,1000*2**Math.min(5,++retry)));
 };
 socket.onerror=()=>{};
}
function syncDemo(){room.rise=riseView(game);render();botPlay()}
function botPlay(){
 if(!demo||game.stage==='finished'||botTimer||game.players[game.turnIndex].id===me())return;
 botTimer=setTimeout(()=>{
  botTimer=null;
  const d=riseView(game),p=game.players[game.turnIndex];
  if(!p||p.id===me())return;
  if(game.stage==='setup'||game.stage==='shop'){
   const cards=marketEntries(d).filter(x=>(game.stage!=='setup'||x.pile!=='landmark')&&
    (x.pile!=='landmark'||p.landmarks.length<3&&!p.landmarks.includes(x.id)));
   const affordable=cards.filter(x=>shopCost(d,p,x.card)<=p.points);
   let choice=null;
   if(game.stage==='shop'&&p.landmarks.length<3){
    const option=affordable.filter(x=>x.pile==='landmark').sort((a,b)=>shopCost(d,p,a.card)-shopCost(d,p,b.card))[0];
    if(option&&(p.points>=17||p.cards.length>=3))choice=option;
   }
   if(!choice)choice=affordable.filter(x=>x.pile!=='landmark').sort((a,b)=>(b.card.gain/(shopCost(d,p,b.card)||1))-(a.card.gain/(shopCost(d,p,a.card)||1)))[0];
   if(choice)riseAction(game,p.id,{type:'buy',cardId:choice.id});
   else riseAction(game,p.id,{type:'pass'});
  }else if(game.stage==='roll'){
   const one=p.cards.reduce((n,id)=>n+(allCards[id]?.dice<=6?1:0),0);
   const two=p.cards.reduce((n,id)=>n+(allCards[id]?.dice>=7?1:0),0);
   riseAction(game,p.id,{type:'roll',dice:two>one?2:1});
  }else if(game.stage==='effect'){
   const target=game.pending?.options?.sort((a,b)=>game.players.find(p=>p.id===b.id).points-game.players.find(p=>p.id===a.id).points)[0];
   if(target)riseAction(game,p.id,{type:'choose',targetId:target.id});
  }
  syncDemo();
 },310);
}
function roster(d){
 return d.players.map(p=>'<article class="person'+(p.id===me()?' me':'')+(p.id===d.turnId&&d.stage!=='finished'?' turn':'')+'">'+
  '<div class="person-name"><span>'+esc(p.icon)+' '+esc(p.name)+'</span>'+(p.id===me()?'<em>自分</em>':'')+'</div>'+
  '<div class="person-bottom"><b>'+esc(p.role)+'</b><strong>'+p.points+' <small>区分</small></strong></div>'+
  '<small>業務 '+p.cards.length+'枚 ／ 昇進 '+p.landmarks.length+'/3</small></article>').join('');
}
function holdings(d){
 return d.players.map(p=>{
  const counts=new Map();for(const id of p.cards)counts.set(id,(counts.get(id)||0)+1);
  const cards=[...counts].map(([id,n])=>'<span class="held">'+esc(allCards[id]?.name||id)+(n>1?' ×'+n:'')+'</span>').join('');
  const landmark=p.landmarks.map(id=>'<span class="held promote">'+esc(allCards[id]?.name||id)+'</span>').join('');
  return '<div class="hold-row"><h3>'+esc(p.icon)+' '+esc(p.name)+' ／ '+esc(p.role)+'</h3><div class="hold-list">'+
   (cards||'<span class="empty">業務カードなし</span>')+landmark+'</div></div>';
 }).join('');
}
const button=(label,act,style='',disabled=false,extra='')=>'<button type="button" class="'+style+'" data-action="'+act+'" '+(disabled?'disabled':'')+'>'+label+(extra?'<small>'+extra+'</small>':'')+'</button>';
function marketStrip(d){
 const names=[['low','業務 1〜6'],['high','業務 7〜12'],['landmark','昇進案件']];
 return '<div class="market-overview">'+names.map(([key,title])=>'<div><strong>'+title+'</strong><span>'+
  (d.market[key].map(s=>allCards[s.id]?.name).slice(0,5).join('・')||'山札終了')+'</span></div>').join('')+'</div>';
}
function content(d){
 const you=person(me()),turn=actor(d),myTurn=d.turnId===me();
 if(!you)return '<h2>参加者情報を確認中</h2>';
 if(d.stage==='legacy')return '<h2>ルール更新を検知</h2><p>ホストが一度ルームへ戻って、もう一度開始してね。</p>'+
 (host()?button('ルームへ戻る','stop','primary'):'');
 if(d.stage==='finished'){
  const champ=person(d.winner);
  return '<div class="result"><h2>副長昇進！</h2><p><strong>'+esc(champ?.icon)+' '+esc(champ?.name)+'</strong> の勝利！</p>'+
   '<p>昇進案件を3件採択したよ。</p>'+
   (host()?button('ルームへ戻って再戦','stop','primary'):'<p>ホストがルームへ戻すまで待機中。</p>')+'</div>';
 }
 const current='<div class="current-name"><small>'+(d.stage==='setup'?'初期購入 '+d.setupRound+'/'+RISE_INITIAL_ROUNDS+'周目':d.turn+'ターン目')+
  ' ／ 現在のプレイヤー</small><strong>'+esc(turn?.icon)+' '+esc(turn?.name)+'（'+esc(turn?.role)+'）</strong></div>';
 if(d.stage==='setup'){
  return '<p class="section-kicker">INITIAL DRAFT / 3 ROUNDS</p>'+current+
   '<h2>'+(myTurn?'業務を1枚選ぼう':'順番に初期購入中')+'</h2>'+
   '<p>全員5区分から開始。1周に1枚まで、3周で最大3枚購入できる。昇進案件はまだ購入不可。</p>'+
   (myTurn?'<div class="action-grid">'+button('公開市場から購入','shop','primary')+
   button('この周はパス','pass','muted')+'</div>':'<p class="setup-note">ほかの人の購入を待っているよ。購入が終わると次の人に進む。</p>')+
   marketStrip(d)+'<div class="event-log">'+esc(d.lastEvent)+'</div>';
 }
 if(d.stage==='roll'){
  return '<p class="section-kicker">DICE PHASE</p>'+current+
   (myTurn?'<h2>サイコロを振ろう</h2><p>1個は1〜6、2個は合計2〜12。業務カードの出目を意識して選ぼう。</p>'+
    '<div class="dice-controls">'+button('<span>⚀</span>1個振る','roll-one','dice-btn')+
    button('<span>⚄ ⚂</span>2個振る','roll-two','dice-btn two')+'</div>':
    '<p class="setup-note">'+esc(turn?.name)+'がサイコロを選んでいるよ。</p>')+
   marketStrip(d)+'<div class="event-log">'+esc(d.lastEvent)+'</div>';
 }
 if(d.stage==='effect'){
  return '<p class="section-kicker">SPECIAL NEGOTIATION</p>'+current+
   '<h2>交渉相手を選ぶ</h2>'+
   '<p>'+esc(turn?.name)+'の「'+esc(d.pending?.title)+'」が発動！ '+(myTurn?'相手を選択しよう。':'選択を待機中。')+'</p>'+
   '<div class="event-log">'+esc(d.lastEvent)+'</div>';
 }
 if(d.stage==='shop'){
  const dice=d.roll?.dice||[];
  return '<p class="section-kicker">PURCHASE PHASE</p>'+current+
   '<div class="dice-result">'+dice.map(n=>'<span class="die">'+n+'</span>').join('')+
   '<span class="dice-total">合計 '+d.roll.total+'</span></div>'+
   '<div class="event-log">'+esc(d.lastEvent)+'</div>'+
   (myTurn?'<h2>業務か昇進案件を購入</h2><p>所持区分 <b>'+you.points+'</b>。購入は最大1枚。区分が0なら救済で＋1済み。</p>'+
    '<div class="action-grid">'+button('公開市場で選ぶ','shop','primary',false,'業務・昇進案件')+
    button('何も買わず交代','pass','muted')+'</div>':
    '<p class="setup-note">'+esc(turn?.name)+'が購入するまで待機中。</p>')+
   marketStrip(d);
 }
 return '<h2>画面を更新してね</h2>';
}
function showNegotiation(d){
 const dlg=$('choiceDialog');
 if(d.stage!=='effect'||d.turnId!==me()){
  if(dlg.open)dlg.close();return;
 }
 const title=d.pending?.title||'交渉相手を選ぶ';
 $('choiceTitle').textContent=title;
 $('choiceText').textContent='相手を選択すると区分の移動が確定するよ。';
 $('choiceList').innerHTML=(d.pending?.options||[]).map(p=>'<button type="button" data-target="'+esc(p.id)+'">'+
  esc(p.icon)+' '+esc(p.name)+'　所持'+(person(p.id)?.points??0)+'区分</button>').join('');
 if(!dlg.open)dlg.showModal();
}
function render(){
 const d=data();if(!d)return;
 if(d.stage==='legacy'){
  $('roster').innerHTML='';
  $('mainPanel').innerHTML='<h2>ルール更新がありました</h2><p>ホストが一度ルームへ戻り、ゲームを再開してね。</p>'+
   (host()?button('ルームへ戻る','stop','primary'):'');
  $('allCards').innerHTML='';
  if($('shopDialog').open)$('shopDialog').close();
  if($('choiceDialog').open)$('choiceDialog').close();
  return;
 }
 $('roster').innerHTML=roster(d);$('mainPanel').innerHTML=content(d);$('allCards').innerHTML=holdings(d);
 showNegotiation(d);
 if($('shopDialog').open)renderShop();
}
function triggerText(card){
 if(card.deck==='landmark')return card.text;
 if(card.trigger==='purple')return '自分が'+card.dice+'を出すと、選んだ相手から最大'+card.gain+'区分受け取る';
 if(card.trigger==='red')return '相手が'+card.dice+'を出すと、最大'+card.gain+'区分徴収';
 if(card.trigger==='blue')return '誰が'+card.dice+'を出しても、銀行から＋'+card.gain+'区分';
 return '自分が'+card.dice+'を出すと、銀行から＋'+card.gain+'区分';
}
function renderShop(){
 const d=data(),p=person(me());if(!p||!d||!d.market)return;
 const eligible=canAct(d);
 const groups=[['low','業務カード 1〜6'],['high','業務カード 7〜12'],['landmark','昇進案件']];
 $('shopList').innerHTML=groups.filter(([k])=>shopFilter==='all'||shopFilter===k).map(([k,title])=>{
  const shown=visible(d,k);
  const items=shown.map(s=>{
   const card=allCards[s.id],cost=shopCost(d,p,card),n=k==='landmark'?Number(p.landmarks.includes(card.id)):count(p,card.id);
   const locked=!eligible||d.stage==='setup'&&k==='landmark'||cost>p.points||
    k==='landmark'&&(p.landmarks.includes(card.id)||p.landmarks.length>=3);
   const color=roleStyle[card.trigger]||'gold';
   return '<article class="shop-card"><div class="shop-title"><strong>'+esc(card.name)+'</strong><span class="type-dot '+color+'">'+
    (k==='landmark'?'昇進':color==='red'?'赤':color==='blue'?'青':color==='green'?'緑':'紫')+'</span></div>'+
    '<div class="shop-badges"><span class="shop-dice">'+(k==='landmark'?'昇進'+(p.landmarks.length+1)+'回目':'出目 '+card.dice)+'</span>'+
    '<span>残り '+s.count+'枚</span><span>所持 '+n+'枚</span></div>'+
    '<div class="shop-effect">'+esc(triggerText(card))+
    (card.combo?.length?'<br>組み合わせ：'+esc(card.combo.map(id=>allCards[id]?.name).join('＋'))+'で＋'+card.comboBonus+'区分':'')+'</div>'+
    '<button data-card="'+esc(s.id)+'" type="button" '+(locked?'disabled':'')+'>'+
    (d.stage==='setup'&&k==='landmark'?'本編から購入':cost>p.points?'区分不足':p.landmarks.includes(card.id)?'購入済み':'購入 '+cost+'区分')+'</button></article>';
  }).join('');
  return '<section class="market-group"><h3>'+title+' <small>公開'+shown.length+'種類 / 山札残り'+d.remaining[k]+'枚</small></h3>'+
   (shown.length?'<div class="shop-group-cards">'+items+'</div>':'<p>売り切れ</p>')+'</section>';
 }).join('');
}
function openShop(){shopFilter='all';document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));renderShop();$('shopDialog').showModal()}
$('mainPanel').addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b||b.disabled)return;
 const action=b.dataset.action;
 if(action==='shop')return openShop();
 if(action==='roll-one'||action==='roll-two')send({type:'roll',dice:action==='roll-one'?1:2});
 if(action==='pass')send({type:'pass'});
 if(action==='stop'){
  if(!confirm('全員でオンラインルームに戻る？'))return;
  if(demo){game=createRise(demoMembers);syncDemo()}
  else if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'room-stop'}));
 }
});
$('shopList').addEventListener('click',e=>{
 const b=e.target.closest('[data-card]');if(!b||b.disabled)return;
 const d=data(),p=person(me()),card=allCards[b.dataset.card];
 if(!p||!canAct(d)||!card)return;
 const cost=shopCost(d,p,card);
 if(!confirm(card.name+'を'+cost+'区分で購入する？'+(card.deck==='landmark'?'（'+RISE_ROLES[p.rank+1]+'へ昇進）':'')))return;
 $('shopDialog').close();send({type:'buy',cardId:b.dataset.card});
});
$('choiceList').addEventListener('click',e=>{
 const b=e.target.closest('[data-target]');if(!b)return;
 $('choiceDialog').close();send({type:'choose',targetId:b.dataset.target});
});
$('choiceDialog').addEventListener('cancel',e=>e.preventDefault());
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{
 shopFilter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderShop();
}));
$('closeShop').addEventListener('click',()=>$('shopDialog').close());
$('shopDone').addEventListener('click',()=>$('shopDialog').close());
$('back').addEventListener('click',()=>{
 if(!confirm(host()?'ゲームを中止し、全員でルームに戻る？':'部屋を退出する？'))return;
 if(demo){lobby(true);return}
 if(ws?.readyState!==WebSocket.OPEN){notice('通信の再接続を確認してね。');return}
 if(host())ws.send(JSON.stringify({type:'room-stop'}));
 else{stopped=true;ws.send(JSON.stringify({type:'leave'}));setTimeout(()=>lobby(true),450)}
});
if(demo){connection('試遊モード',true);render()}else connect();
window.ShusseDebug=Object.freeze({get room(){return room},get game(){return game},get session(){return session}});

