import {createRise,riseView,riseAction,RISE_ROLES,RISE_PROMOTIONS,RISE_CARDS} from '../../games/shusse-race/engine.js';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const q=new URLSearchParams(location.search),demo=q.get('testPlay')==='1';
const STORE='houkago-online-session-v1',base=String(window.HOUKAGO_ONLINE_API_URL||'').replace(/\/$/,'');
let session=null,room=null,ws=null,retry=0,stopped=false,shopFilter='all',botTimer=null,game=null;
const demoMembers=[{id:'demo-self',name:'あなた',icon:'🐱'},{id:'demo-2',name:'あおい',icon:'🐶'},{id:'demo-3',name:'ゆう',icon:'🦊'}];
if(demo){
 session={id:'demo-self',code:'DEMO',token:''};game=createRise(demoMembers);
 room={hostId:'demo-self',gameId:'shusse-race',phase:'rise',members:demoMembers.map(x=>({...x,connected:true})),rise:riseView(game)};
}else{
 try{session=JSON.parse(sessionStorage.getItem(STORE)||'null')}catch{}
 if(!session||!(/^[A-Z2-9]{8}$/.test(session.code))||!(/^[a-f0-9]{64}$/.test(session.token))||
    q.get('room')&&q.get('room')!==session.code||!/^https:\/\/[a-z0-9.-]+$/i.test(base))location.replace('../');
}
const me=()=>session?.id,host=()=>room?.hostId===me(),data=()=>room?.rise||null;
const person=id=>data()?.players.find(p=>p.id===id);
function notice(text){$('notice').hidden=!text;$('notice').textContent=text||''}
function connection(text,good=false){$('connection').textContent=text;$('connection').classList.toggle('good',good)}
function lobby(clear=false){stopped=true;clearTimeout(botTimer);
 if(clear)sessionStorage.removeItem(STORE);
 if(ws){ws.onclose=null;ws.close();ws=null}
 location.replace('../'+(clear||demo?'':'?room='+encodeURIComponent(session.code)));
}
function send(action){
 if(demo){
  const ok=riseAction(game,me(),action,Math.random);
  if(!ok){notice('その操作はできないよ。');return}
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
  const delay=Math.min(15000,1000*2**Math.min(5,++retry));
  setTimeout(()=>{if(!stopped&&!ws)connect()},delay);
 };
 socket.onerror=()=>{};
}
function botPlay(){
 if(!demo||game.stage==='finished'||botTimer)return;
 const next=()=>{
  botTimer=null;
  if(!demo||!game||game.stage==='finished')return;
  if(game.stage==='setup'){
   for(const p of game.players.slice(1))if(!p.ready){
    riseAction(game,p.id,{type:'buy',cardId:'normal'});
    riseAction(game,p.id,{type:'ready'});
   }
  }else{
   const actor=game.players[game.turnIndex];
   if(actor?.id===me())return;
   if(game.stage==='roll')riseAction(game,actor.id,{type:'roll',dice:actor.cards.some(id=>RISE_CARDS.find(c=>c.id===id)?.dice>6)?2:1},Math.random);
   else if(game.stage==='shop'){
    if(actor.rank<3&&actor.points>=RISE_PROMOTIONS[actor.rank])riseAction(game,actor.id,{type:'promote'});
    else{
     const picks=RISE_CARDS.filter(c=>c.cost<=actor.points&&actor.cards.filter(id=>id===c.id).length<3);
     const chosen=picks.sort((a,b)=>b.gain/b.cost-a.gain/a.cost)[0];
     if(chosen)riseAction(game,actor.id,{type:'buy',cardId:chosen.id});
     else riseAction(game,actor.id,{type:'pass'});
    }
   }
  }
  room.rise=riseView(game);render();
  if(game.stage==='setup'||game.players[game.turnIndex]?.id!==me())botPlay();
 };
 botTimer=setTimeout(next,380);
}
const isMine=()=>data()?.turnId===me();
const itemCount=(p,id)=>p.cards.filter(x=>x===id).length;
function roster(d){
 return d.players.map(p=>
 '<article class="person'+(p.id===me()?' me':'')+(p.id===d.turnId&&d.stage!=='setup'?' turn':'')+'">'+
  '<div class="person-name"><span>'+esc(p.icon)+' '+esc(p.name)+'</span>'+(p.id===me()?'<em>自分</em>':'')+'</div>'+
  '<div class="person-bottom"><b>'+esc(p.role)+'</b><strong>'+p.points+' <small>区分</small></strong></div>'+
  '<small>業務 '+p.cards.length+'枚'+(d.stage==='setup'?' ／ '+(p.ready?'準備OK':'選択中'):'')+'</small></article>').join('');
}
function holdings(d){
 return d.players.map(p=>{
  const counted=new Map();
  for(const id of p.cards)counted.set(id,(counted.get(id)||0)+1);
  const cards=[...counted].map(([id,n])=>'<span class="held">'+esc(RISE_CARDS.find(c=>c.id===id)?.name||id)+(n>1?' ×'+n:'')+'</span>').join('');
  return '<div class="hold-row"><h3>'+esc(p.icon)+' '+esc(p.name)+' ／ '+esc(p.role)+'</h3><div class="hold-list">'+(cards||'<span class="empty">まだカードなし</span>')+'</div></div>';
 }).join('');
}
const button=(label,act,style='',disabled=false,extra='')=>'<button type="button" class="'+style+'" data-action="'+act+'" '+(disabled?'disabled':'')+'>'+label+(extra?'<small>'+extra+'</small>':'')+'</button>';
function content(d){
 const you=person(me()),active=person(d.turnId),myTurn=isMine();
 if(!you)return '<h2>参加情報を確認中</h2>';
 if(d.stage==='setup'){
  const done=d.players.filter(p=>p.ready).length;
  return '<p class="section-kicker">START PREPARATION　'+done+'/'+d.players.length+'人完了</p>'+
   '<h2>5区分で業務カードを選ぼう</h2>'+
   '<p>あなたの残り：<b>'+you.points+'区分</b>／購入した業務：<b>'+you.cards.length+'枚</b></p>'+
   '<div class="action-grid">'+button('業務カードを選ぶ','shop','primary',you.ready,'20種類から購入')+
   button(you.ready?'準備をやり直す':'準備完了にする',you.ready?'unready':'ready','gold',!you.ready&&!you.cards.length,
    you.ready?'全員の完了待ち':'カードを1枚以上選ぼう')+'</div>'+
   '<p class="setup-note">全員が準備完了すると自動で最初の指導係のターンへ進むよ。</p>';
 }
 const current='<div class="current-name"><small>現在のプレイヤー・'+d.turn+'ターン目</small><strong>'+esc(active?.icon||'')+' '+esc(active?.name||'')+' ／ '+esc(active?.role||'')+'</strong></div>';
 if(d.stage==='finished'){
  const champ=person(d.winner);
  return '<div class="result"><h2>副長昇進！</h2><p><strong>'+esc(champ?.icon||'')+' '+esc(champ?.name||'')+'</strong> の勝利！</p>'+
   '<p>ここまでの区分や業務カードを見比べよう。</p>'+
   (host()?button('ルームへ戻り、再戦する','stop','primary'): '<p>ホストがルームへ戻すまで結果を見られるよ。</p>')+'</div>';
 }
 if(d.stage==='roll'){
  return '<p class="section-kicker">DICE PHASE</p>'+current+
   (myTurn?'<h2>サイコロを振ろう</h2><p>1個は出目1〜6。2個なら合計2〜12。持っている業務に合わせて選んでね。</p>'+
    '<div class="dice-controls">'+button('<span>⚀</span>サイコロ1個','roll-one','dice-btn')+
    button('<span>⚄ ⚂</span>サイコロ2個','roll-two','dice-btn two')+'</div>':
    '<p class="setup-note">今は'+esc(active?.name||'ほかの人')+'のサイコロ待ち。自動で区分が同期されるよ。</p>')+
   '<div class="event-log">'+esc(d.lastEvent)+'</div>';
 }
 if(d.stage==='shop'){
  const rolled=d.roll?.dice||[],cost=RISE_PROMOTIONS[you.rank];
  return '<p class="section-kicker">DECISION PHASE</p>'+current+
   '<div class="dice-result">'+rolled.map(n=>'<span class="die">'+n+'</span>').join('')+
   '<span class="dice-total">合計 '+(d.roll?.total||'—')+'</span></div>'+
   '<div class="event-log">'+esc(d.lastEvent)+'</div>'+
   (myTurn?'<h2>購入・昇進、どちらにする？</h2><p>あなたの所持区分：<b>'+you.points+'</b>。このターンは1アクションまで。</p>'+
     '<div class="action-grid">'+button('業務を買う','shop','primary',false,'出目を増やして区分を稼ぐ')+
     button(cost!==undefined?'昇進する':'副長に到達！','promote','gold',cost===undefined||you.points<cost,
       cost!==undefined?'必要 '+cost+'区分':'最終役職')+
     button('何もしないで交代','pass','muted',false,'次のプレイヤーへ')+'</div>':
     '<p class="setup-note">現在のプレイヤーが購入・昇進・パスを選択するまで待機中。</p>');
 }
 return '<h2>ゲームの状態を確認中</h2>';
}
function render(){
 const d=data();if(!d)return;
 $('roster').innerHTML=roster(d);$('mainPanel').innerHTML=content(d);$('allCards').innerHTML=holdings(d);
 if($('shopDialog').open)renderShop();
}
function triggerText(card){
 if(card.trigger==='other')return '相手が'+card.dice+'を出すと、その相手から最大'+card.gain+'区分';
 if(card.trigger==='any')return '誰が'+card.dice+'を出しても、銀行から'+card.gain+'区分';
 return '自分が'+card.dice+'を出すと、銀行から'+card.gain+'区分';
}
function renderShop(){
 const d=data(),p=person(me());if(!p||!d)return;
 const eligible=d.stage==='setup'?!p.ready:d.stage==='shop'&&isMine();
 $('shopList').innerHTML=d.cards.filter(c=>shopFilter==='all'||shopFilter==='low'&&c.dice<=6||shopFilter==='high'&&c.dice>=7).map(c=>{
  const n=itemCount(p,c.id),disabled=!eligible||p.points<c.cost||n>=3||p.cards.length>=24;
  return '<article class="shop-card"><strong>'+esc(c.name)+'</strong>'+
   '<div class="shop-badges"><span class="shop-dice">出目 '+c.dice+'</span><span>'+esc(c.category)+'</span><span>所持'+n+'枚</span></div>'+
   '<div class="shop-effect">'+esc(triggerText(c))+
   (c.combo.length?'<br>組み合わせ：'+esc(c.combo.map(id=>d.cards.find(x=>x.id===id)?.name).join('＋'))+'で＋'+c.comboBonus+'区分':'')+'</div>'+
   '<button type="button" data-card="'+esc(c.id)+'" '+(disabled?'disabled':'')+'>'+
   (n>=3?'所持上限':p.points<c.cost?'区分が足りない':'購入　'+c.cost+'区分')+'</button></article>';
 }).join('');
}
function openShop(){shopFilter='all';document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));renderShop();$('shopDialog').showModal()}
$('mainPanel').addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b||b.disabled)return;
 const act=b.dataset.action;
 if(act==='shop')return openShop();
 if(act==='roll-one'||act==='roll-two')send({type:'roll',dice:act==='roll-one'?1:2});
 if(act==='ready'||act==='unready')send({type:act});
 if(act==='promote'||act==='pass')send({type:act});
 if(act==='stop'){
  if(!confirm('全員の対戦を終了してオンラインルームへ戻る？'))return;
  if(demo){game=createRise(demoMembers);room.rise=riseView(game);render();return}
  if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'room-stop'}));
 }
});
$('shopList').addEventListener('click',e=>{
 const b=e.target.closest('[data-card]');if(!b||b.disabled)return;
 const d=data();if(d.stage==='shop')$('shopDialog').close();
 send({type:'buy',cardId:b.dataset.card});
});
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{
 shopFilter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderShop();
}));
$('closeShop').addEventListener('click',()=>$('shopDialog').close());
$('shopDone').addEventListener('click',()=>$('shopDialog').close());
$('back').addEventListener('click',()=>{
 if(demo){lobby(true);return}
 if(!confirm(host()?'対戦を中止して全員でルームへ戻る？':'部屋を退出する？'))return;
 if(ws?.readyState!==WebSocket.OPEN){notice('通信に接続してから操作してね');return}
 if(host())ws.send(JSON.stringify({type:'room-stop'}));
 else{stopped=true;ws.send(JSON.stringify({type:'leave'}));setTimeout(()=>lobby(true),450)}
});
if(demo){connection('試遊モード',true);render()}else connect();
window.ShusseDebug=Object.freeze({get room(){return room},get game(){return game},get session(){return session}});
