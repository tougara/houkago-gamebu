/* Read-only Bodojan observer. The server identifies observers by their stored
   member role and token; this client never requests another player's hand. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),STORE='houkago-online-session-v1';
const params=new URLSearchParams(location.search),requested=params.get('room')||'';
const base=String(window.HOUKAGO_ONLINE_API_URL||'').replace(/\/$/,'');
const baseOK=/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(base);
const editions=['classic','blacklist'];
let edition=params.get('edition');
try{if(!editions.includes(edition))edition=sessionStorage.getItem('bodojan.displayEdition')==='classic'?'classic':'blacklist'}catch{edition='blacklist'}
const CLASSIC_NAMES=['雄大','松','もも','じゅり','ゆみ','けんすけ','トミー','ぶち','いーだー','もえ','りおな','えりぬ','舞','みおりん','リスト','きほ','いちか','からっぴぃ','コア'];
const PUBLIC_NAMES=['ボス','諜報員','盗賊','道化師','小悪魔','爆弾魔','フィクサー','審判','逃亡者','シスター','狂信者','暗殺者','断罪者','用心棒','リスト','きほ','いちか','からっぴぃ','コア'];
const CLASSIC_ROLES=['独壇場','フェアリー会','雄大の右腕左腕','イージーパンツの会','ゴリラ系女子','スキー旅行','おしゃべりが過ぎる','サプライズパーティー','謎解き会','両手にゴリラ','師弟コンビ','デリカシーは大事','仲良しだね','相棒','サウナ旅行','なんだかんだお似合い','エチケットゴリラ','雄大沼','ボドキャン','ボドゲ会','レアボドゲ会','意外な仲間たち','女子会'];
const PUBLIC_ROLES=['完全支配','禁断の儀式','組織の三巨頭','偽りの判決','闇のサーカス','生死の追走劇','二大勢力','電撃制圧','聖域の影','悪党の密会','悪魔の契約','隠された素顔','戦利品の護衛','影の右腕','爆裂の号令','秘密の共謀','華麗なる悪党','ブラックリスト','三勢力同盟','裏社会の総会','裏組織の集結','首領と精鋭','裏社会の女子会'];
const COLORS=['#e34444','#36a7c5','#ef87b5','#9861cb','#d9b52c','#38a064','#3064ce','#ed9136','#8c2748','#969696','#db4a8d','#79c8ef','#a87343','#7e858d'];
const C=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9,10,11,12,13];
const HONORS=['東','南','西','北','白','發','中'];
const NUMBERS=['123456789','一二三四五六七八九','①②③④⑤⑥⑦⑧⑨'];
const PHASES={setup:'対局開始待ち',opening:'配牌中…',turn:'打牌',draw:'ツモ',resolve:'打牌確認',ron:'ロン確認中',pon:'鳴き確認中',call:'鳴き',result:'精算',end:'対局終了'};
const GAMES=new Set(['bodojan','bodojan-plus','bodojan-dx']);
let session,room=null,g=null,socket=null,retryTimer=null,retry=0,selectedId=null,returning=false,leaving=false,mode='base',hostBusy=false,exitMode='leave',serverOffset=0;
try{session=JSON.parse(sessionStorage.getItem(STORE)||'null')}catch{}
const validSession=!!(session&&typeof session.id==='string'&&/^(?:[0-9]{4}|[A-Z2-9]{8})$/.test(session.code)&&/^[a-f0-9]{64}$/.test(session.token)&&(!requested||session.code===requested)&&baseOK);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?Math.round(v).toLocaleString('ja-JP'):'—';
const gameName=id=>id==='bodojan-dx'?'ボド雀DX（11枚）':id==='bodojan-plus'?'ボド雀＋（8枚）':edition==='classic'?'ボド雀':'ブラックリスト雀';
function safeAvatar(n){return Number.isInteger(n)&&n>=0&&n<CLASSIC_NAMES.length?n:0}
function charName(n){n=safeAvatar(n);return (mode==='base'&&edition!=='classic'?PUBLIC_NAMES:CLASSIC_NAMES)[n]}
function charArt(n){n=safeAvatar(n);return '../plus/art/'+(n===17?'karage':n===18?'core':String(n).padStart(2,'0'))+'.webp'}
function color(n){return COLORS[C[safeAvatar(n)]]}
function portrait(n){return '<span class="portrait" style="--c:'+color(n)+'"><img src="'+charArt(n)+'" alt="" aria-hidden="true" draggable="false"></span>'}
function tileMeta(t){
 if(!Number.isInteger(t)||t<0)return null;
 if(mode==='base')return t<15?{base:t,avatar:t,kind:'character',label:charName(t),name:charName(t),red:false}:null;
 const ranks=mode==='dx'?9:7,redStart=mode==='dx'?34:25,total=mode==='dx'?34:(g?.tileTypes===24?24:25),red=t>=redStart&&t<redStart+3;
 const b=red?4+(t-redStart)*ranks:t;if(b>=total)return null;
 const suit=b>=ranks*3?3+b-ranks*3:Math.floor(b/ranks),rank=b%ranks+1,honor=suit>=3;
 const n=safeAvatar(g?.settings?.picks?.[suit]??suit);
 const realSuit=mode==='dx'?suit:suit<3?[2,0,1][suit]:suit;
 const text=honor?HONORS[suit-3]:NUMBERS[mode==='dx'?[1,2,0][suit]:suit][rank-1];
 const name=charName(n)+' '+(honor?HONORS[suit-3]:rank+['萬','筒','索'][realSuit])+(red?'（赤ドラ）':'');
 return {base:b,avatar:n,kind:honor?'honor':'numeric',label:text,name,red,face:window.MahjongDisplay?.face(realSuit,rank,honor,red)||''};
}
function tile(t,flags=''){
 const m=tileMeta(t);if(!m)return '';
 const dora=(g?.doras||[g?.dora]).some(v=>tileMeta(v)?.base===m.base),cl='tile '+m.kind+(m.red?' red':'')+(dora||m.red?' dora':'')+(flags?' '+flags:'');
 return '<span class="'+cl+'" data-tile="'+t+'" title="'+esc(m.name+(dora?'（ドラ）':''))+'" aria-label="'+esc(m.name+(dora?'（ドラ）':''))+'"><span class="face"'+(m.face?' data-mahjong-face="'+m.face+'"':'')+'><img class="plus-artwork" src="'+charArt(m.avatar)+'" alt="" aria-hidden="true" draggable="false"><span class="plus-number" style="--c:'+color(m.avatar)+'">'+esc(m.label)+'</span></span></span>';
}
const contentCache=new WeakMap();
function patch(el,markup){if(contentCache.get(el)===markup)return;el.innerHTML=markup;contentCache.set(el,markup)}
function plain(el,s){s=String(s??'');if(el.textContent!==s)el.textContent=s}
function showStatus(text,live=false){plain($('status'),text);$('status').classList.toggle('live',live);$('status').classList.toggle('wait',!live)}
function clearView(){
 room=null;g=null;$('main').hidden=true;$('seats').replaceChildren();contentCache.delete($('seats'));$('host-controls').hidden=true;hostBusy=false;if($('host-dialog').open)$('host-dialog').close();for(const id of ['inspect-header','hand','inspect-melds','result-summary','doras'])patch($(id),'');
 $('dora-panel').hidden=true;plain($('round'),'観戦準備中');plain($('wall'),'');plain($('pot'),'');plain($('turn-message'),'');$('waiting').hidden=false;
}
function waiting(title,detail,{canRetry=false,canBack=false}={}){
 clearView();plain($('waiting-title'),title);plain($('waiting-detail'),detail);$('retry').hidden=!canRetry;$('back-lobby').hidden=!canBack;
}
function closeSocket(){
 clearTimeout(retryTimer);retryTimer=null;
 if(socket){const old=socket;socket=null;old.onclose=null;old.onmessage=null;try{old.close()}catch{}}
}
function goLobby(clear=false){
 if(returning)return;returning=true;closeSocket();clearView();if(clear)try{sessionStorage.removeItem(STORE)}catch{}
 try{if(params.get('hosted')==='1'&&window.parent!==window&&typeof window.parent.leaveBodojanHostedMatch==='function'){window.parent.leaveBodojanHostedMatch(window,clear);return}}catch{}
 const url=new URL('../../../online/',location.href);
 if(!clear&&session?.code)url.searchParams.set('room',session.code);
 else{url.searchParams.set('game',mode==='dx'?'bodojan-dx':mode==='plus'?'bodojan-plus':'bodojan');if(mode==='base')url.searchParams.set('edition',edition)}
 url.searchParams.set('v','191');location.replace(url.href)
}
function getSeat(p,i){
 const seat=$('seats'),id='seat-'+i;let el=$(id);
 if(!el){el=document.createElement('article');el.id=id;el.className='seat';el.setAttribute('role','button');el.tabIndex=0;el.innerHTML='<header class="seat-header"></header><div class="seat-sub"></div><div class="meld-mini" hidden></div><div class="river" aria-label="捨て牌"></div>';el.addEventListener('click',()=>select(i));el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(i)}});seat.append(el)}
 return el
}
function select(i){const p=g?.players?.[i];if(!p||p.id===selectedId)return;selectedId=p.id;render()}
function meldLabel(p,i){const k=p.meldKinds?.[i];return k==='chi'?'チー':k==='ankan'?'暗カン':k==='minkan'?'明カン':k==='kakan'?'加カン':p.melds?.[i]?.length===4?'カン':'ポン'}
function meldsMarkup(p){return (p.melds||[]).map((ts,i)=>'<div class="meld-block"><span>'+meldLabel(p,i)+'</span>'+ts.map(t=>tile(t)).join('')+'</div>').join('')}
function riverMarkup(p,i){
 const river=p.river||p.d||[];if(!river.length)return '<span class="empty">捨て牌なし</span>';
 const last=g.last,lastSeat=last?.from??last?.i;
 return river.map((v,j)=>{const t=Number.isInteger(v)?v:v.t,flags=[v.called?'called':'',v.riichi||v.reach?'riichi':'',lastSeat===i&&j===(last?.index??river.length-1)?'last':''].filter(Boolean).join(' ');return tile(t,flags)}).join('')
}
function seatRender(p,i){
 const el=getSeat(p,i),active=p.id===selectedId,turn=g.phase==='turn'&&i===g.turn;
 el.classList.toggle('selected',active);el.classList.toggle('turn',turn);el.setAttribute('aria-pressed',String(active));el.setAttribute('aria-label',p.name+' '+num(p.score)+'点 '+(turn?'手番中 ':'')+(active?'観戦中':'手牌を見る'));
 const flags=(turn?'<span class="flag turnflag">手番</span>':'')+(i===g.dealer?'<span class="flag parent">親</span>':'')+(p.reach?'<span class="flag reach">リーチ</span>':'')+(active?'<span class="flag viewing">閲覧中</span>':'');
 patch(el.querySelector('.seat-header'),portrait(p.avatar)+'<div class="seat-ident"><div class="player-name">'+esc(p.name)+'</div><div class="player-score">'+num(p.score)+'</div></div><div class="seat-flags">'+flags+'</div>');
 const n=g.players.length,wind=mode==='dx'?HONORS[(i-g.dealer+n)%n]+'家':'席 '+(i+1);
 patch(el.querySelector('.seat-sub'),'<span>'+wind+(p.cpu?' · CPU':'')+'</span><span>手牌 '+num(p.hand?.length??p.count)+'枚</span>');
 const meldMini=el.querySelector('.meld-mini');const m=meldsMarkup(p);meldMini.hidden=!m;patch(meldMini,m);
 const river=el.querySelector('.river'),nearBottom=river.scrollHeight-river.clientHeight-river.scrollTop<14;patch(river,riverMarkup(p,i));if(nearBottom)river.scrollTop=river.scrollHeight
}
function resultMarkup(){
 if(g.phase!=='result'&&g.phase!=='end')return '';
 const results=mode==='base'?g.result?.wins||[]:g.results||[];
 const word=mode==='base'?g.result?.word:g.winWord;
 if(!results.length)return '<strong>'+esc(word||'流局')+'</strong><div class="result-roles">次の局を待っています。</div>';
 const baseRoles=edition==='classic'?CLASSIC_ROLES:PUBLIC_ROLES;
 return '<strong>'+esc(word||'和了')+'</strong>'+results.map(w=>{
  const p=g.players[w.i],pts=w.points??w.amount,roles=mode==='base'?baseRoles[w.r?.i]||'和了':(w.roles||[]).map(([name,v])=>String(name)+' '+num(v)+(mode==='dx'?'翻':'点')).join('・');
  return '<div class="result-line"><span class="result-name">'+esc(p?.name||'')+'</span><strong>＋'+num(pts)+'点</strong></div><div class="result-roles">'+esc(roles)+'</div>'
 }).join('')
}
function inspect(){
 let i=g.players.findIndex(p=>p.id===selectedId);if(i<0){i=Math.max(0,Math.min(g.players.length-1,g.turn??0));selectedId=g.players[i]?.id}
 const p=g.players[i];if(!p)return;
 patch($('inspect-header'),portrait(p.avatar)+'<div class="view-title">'+esc(p.name)+' の手牌<div class="view-character">'+esc(charName(p.avatar))+(p.cpu?' · CPU':'')+(p.reach?' · リーチ':'')+'</div></div><strong class="hand-score">'+num(p.score)+'点</strong>');
 const h=p.hand||[],drawn=p.drawn===true||Number.isInteger(p.drawnTile),count=h.length;
 plain($('hand-count'),num(count)+'枚'+(drawn?' · 最後の牌はツモ':''));
 patch($('hand'),h.length?h.map((t,j)=>tile(t,drawn&&j===h.length-1?'drawn':'')).join(''):'<span class="empty">対局開始を待っています。</span>');
 const melds=meldsMarkup(p);$('inspect-melds').hidden=!melds;patch($('inspect-melds'),melds?'<strong>鳴き牌</strong>'+melds:'');
 const result=resultMarkup();$('result-summary').hidden=!result;patch($('result-summary'),result)
}
function roundLabel(){
 const n=g.players.length||4,round=mode==='base'?(g.phase==='result'?g.roundMoves:g.moves):g.round,wind=HONORS[Math.min(3,Math.max(0,Math.floor((round||0)/n)))];
 const honba=mode==='base'&&g.phase==='result'?g.roundHonba:g.honba;
 return g.phase==='setup'?'対局開始待ち':wind+['一','二','三','四'][(round||0)%n]+'局'+(honba?' '+num(honba)+'本場':'')
}
function isHost(){return !!(g?.observerHost===true&&room?.hostId===session.id)}
function hostReady(){return isHost()&&socket?.readyState===1&&!hostBusy&&!!room?.members?.length&&room.members.every(m=>m.connected)}
function sendHost(action,extra={}){
 if(!isHost()||hostBusy||socket?.readyState!==1)return false;
 if(['begin','next','rematch'].includes(action)&&!hostReady())return false;
 if(['settings','cpu-avatar','begin'].includes(action)&&g.phase!=='setup')return false;
 if(action==='next'&&!(g.phase==='result'&&(mode==='base'||!g.plan?.finished)))return false;
 if(action==='rematch'&&!(mode==='base'?g.phase==='end':g.phase==='result'&&g.plan?.finished))return false;
 if(['begin','rematch'].includes(action)&&g.dxProtocol===2&&g.dxReady===false)return false;
 if(['next','rematch'].includes(action)&&Date.now()+serverOffset<(g.resultReadyAt||0))return false;
 try{socket.send(JSON.stringify({type:'bodojan-action',action,stamp:g.stamp,...extra}));hostBusy=true;updateHost();return true}catch{plain($('host-status'),'通信に失敗しました');return false}
}
function updateHost(){
 const host=isHost();$('host-controls').hidden=!host;if(!host){if($('host-dialog').open)$('host-dialog').close();return}
 const setup=g.phase==='setup',next=g.phase==='result'&&(mode==='base'||!g.plan?.finished),rematch=mode==='base'?g.phase==='end':g.phase==='result'&&g.plan?.finished,ready=hostReady(),resultReady=Date.now()+serverOffset>=(g.resultReadyAt||0),dxReady=!(g.dxProtocol===2&&g.dxReady===false);
 for(const [id,visible,enabled] of [['host-settings',setup,!hostBusy],['host-begin',setup,ready&&dxReady],['host-next',next,ready&&resultReady],['host-rematch',rematch,ready&&resultReady&&dxReady],['host-stop',true,!hostBusy]]){$(id).hidden=!visible;$(id).disabled=!enabled}
 plain($('host-status'),hostBusy?'反映中…':!ready?'参加者の接続待ち':!dxReady?'最新版の接続待ち':'');
}
function openSettings(){
 if(!isHost()||g.phase!=='setup'||hostBusy)return;
 const s=g.settings||{},min=Math.max(2,room.members.length),form=$('host-form');
 const sel=(id,label,vals,value)=>'<label>'+label+'<select id="'+id+'">'+vals.map(([k,n])=>'<option value="'+k+'"'+(String(k)===String(value)?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';
 const tog=(id,label,value)=>'<label class="host-check"><input id="'+id+'" type="checkbox"'+(value?' checked':'')+'>'+label+'</label>';
 const opts=Array.from({length:5-min},(_,i)=>[i+min,(i+min)+'人']);
 let mark=sel('hs-seats','対局人数',opts,s.seats??4)+sel('hs-length','局数',[[0,'一局'],[1,'一周'],[2,'二周']],s.length??1)+sel('hs-limit','持ち時間', [5,10,15,30,60,300].map(v=>[v,v+'秒'+(v<60?'＋20秒':'')]),s.limit??30)+sel('hs-cpu','CPU難易度',[['easy','やさしい'],['normal','ふつう'],['hard','むずかしい']],s.cpuDifficulty??'normal')+tog('hs-multi','同時ロンあり',s.multi!==false)+tog('hs-furiten','フリテンあり',!!s.furiten);
 if(mode!=='base'){mark+=tog('hs-yaku','役必須',s.requireYaku!==false)+tog('hs-dealer','親倍率あり',s.dealerBonus!==false)+tog('hs-honba','本場加点あり',s.honbaBonus!==false);
 if(Array.isArray(s.picks)){mark+='<h3>牌キャラクター</h3>'+s.picks.map((v,i)=>sel('hs-pick-'+i,'牌 '+(i+1),CLASSIC_NAMES.map((n,j)=>[j,n]).filter(([j])=>j!==14),v)).join('')}}
 const cpus=g.players.filter(p=>p.cpu);if(cpus.length)mark+='<h3>CPUキャラクター</h3>'+cpus.map((p,i)=>sel('hs-avatar-'+i,p.name,CLASSIC_NAMES.map((n,j)=>[j,charName(j)]).filter(([j])=>(mode==='base'?j!==15&&j!==16:j!==14)&&!g.players.some(q=>q.id!==p.id&&!q.cpu&&q.avatar===j)),p.avatar)).join('');
 form.innerHTML=mark;cpus.forEach((p,i)=>{$('hs-avatar-'+i).onchange=e=>{const avatar=Number(e.target.value);if(sendHost('cpu-avatar',{cpuId:p.id,avatar})){plain($('host-form-notice'),'CPUキャラを反映中…')}else{e.target.value=p.avatar}}});
 plain($('host-form-notice'),'');$('host-dialog').showModal()
}
function saveSettings(){
 if(!isHost()||g.phase!=='setup'||hostBusy)return;
 let s={...g.settings,seats:Number($('hs-seats').value),length:Number($('hs-length').value),limit:Number($('hs-limit').value),cpuDifficulty:$('hs-cpu').value,multi:$('hs-multi').checked,furiten:$('hs-furiten').checked};
 if(mode!=='base'){
 s.requireYaku=$('hs-yaku').checked;s.dealerBonus=$('hs-dealer').checked;s.honbaBonus=$('hs-honba').checked;
 if(Array.isArray(s.picks)){s.picks=s.picks.map((v,i)=>Number($('hs-pick-'+i).value));if(new Set(s.picks.map(v=>C[v])).size!==s.picks.length){plain($('host-form-notice'),'牌キャラクターの背景色は重複できません。');return}}
 }
 if(sendHost('settings',{settings:s}))$('host-dialog').close()
}
function render(){
 if(!g||!g.spectator||!g.players?.length)return;
 $('waiting').hidden=true;$('main').hidden=false;plain($('room-label'),'ROOM '+session.code);$('tile-toggle').hidden=mode==='base';plain($('game-title'),gameName(room.gameId));
 plain($('round'),roundLabel());plain($('wall'),'山 '+num(g.wallCount)+'枚');plain($('pot'),g.pot?'供託 '+num(g.pot)+'点':'');
 const active=g.players[g.turn],phase=PHASES[g.phase]||'対局中';
 plain($('turn-message'),g.phase==='turn'&&active?active.name+' の番':g.phase==='result'||g.phase==='end'?(mode==='base'?g.result?.word:g.winWord)||phase:g.phase==='call'&&active?active.name+'：'+(g.lastCall?.kind?meldLabel({meldKinds:[g.lastCall.kind]},0):'鳴き'):phase);
 const ds=(g.doras||[g.dora]).filter(v=>tileMeta(v));$('dora-panel').hidden=!ds.length;patch($('doras'),ds.map(t=>tile(t)).join(''));
 if(!g.players.some(p=>p.id===selectedId)){selectedId=g.players[g.turn??0]?.id||g.players[0].id}
 $('seats').dataset.count=g.players.length;g.players.forEach(seatRender);Array.from($('seats').children).slice(g.players.length).forEach(el=>el.remove());
 inspect();showStatus('観戦中',true);updateHost();$('inspect-footer').innerHTML=isHost()?'<span>神視点ホスト</span> 対局管理のみ操作できます。':'<span>観戦専用</span> 対局には参加せず、操作・得点に影響しません。'
}
function receive(next){
 if(returning||leaving||next?.code!==session.code)return;
 // Never paint concealed hands from an ordinary participant's snapshot.
 const allowed=GAMES.has(next.gameId)&&next.spectators?.some(p=>p.id===session.id&&p.spectator===true);
 if(!allowed){waiting('神視点の権限がありません','観戦者として入室してください。',{canBack:true});showStatus('観戦不可');closeSocket();return}
 if(next.phase!=='bodojan'||!next.bodojan){goLobby();return}
 const v=next.bodojan;
 if(v.spectator!==true||!Array.isArray(v.players)||v.players.length<2||v.players.length>4||!v.players.every(p=>Array.isArray(p.hand))){
  waiting('観戦データを確認できません','最新版で入室し直してください。',{canBack:true});showStatus('観戦不可');closeSocket();return
 }
 room=next;g=v;hostBusy=false;if(Number.isFinite(v.serverNow))serverOffset=v.serverNow-Date.now();mode=room.gameId==='bodojan-dx'?'dx':room.gameId==='bodojan-plus'?'plus':'base';render();window.parent!==window&&window.parent.syncBodojanBGM?.()
}
function reconnectSoon(){
 if(leaving||returning)return;
 retryTimer=setTimeout(connect,Math.min(10000,800*2**Math.min(retry++,4)))
}
function connect(){
 if(!validSession||leaving||returning)return;
 closeSocket();waiting('観戦に接続しています','通信が戻るまでお待ちください。',{canRetry:true,canBack:true});showStatus('接続中…');
 const ws=new WebSocket(base.replace(/^http/,'ws')+'/api/rooms/'+session.code+'/ws?token='+encodeURIComponent(session.token));socket=ws;
 ws.onopen=()=>{if(socket===ws){retry=0;showStatus('接続確認中…')}};
 ws.onmessage=e=>{if(socket!==ws)return;let m;try{m=JSON.parse(e.data)}catch{return}if(m.type==='room'||m.type==='welcome')receive(m.room);else if(m.type==='left')goLobby(true);else if(m.type==='error'){if(isHost()){hostBusy=false;updateHost();plain($('host-status'),String(m.error||'操作できませんでした'));if($('host-dialog').open)plain($('host-form-notice'),String(m.error||'操作できませんでした'));return}waiting('観戦できません',String(m.error||'ルーム情報を確認してください。'),{canBack:true,canRetry:true});showStatus('通信エラー')}};
 ws.onclose=e=>{if(socket!==ws||returning||leaving)return;if(e.code===4004){goLobby();return}socket=null;waiting('接続が切れました','再接続後に手牌の表示を再開します。',{canRetry:true,canBack:true});showStatus('再接続中…');if([4000,4002,4003].includes(e.code)){goLobby(true);return}if(e.code===4001){plain($('waiting-detail'),'別の画面で接続中です。この画面を使う場合は再接続してください。');return}reconnectSoon()};
 ws.onerror=()=>{if(socket===ws)showStatus('接続確認中…')}
}
async function exit(){
 if(leaving||returning||!validSession)return;
 leaving=true;$('confirm-leave').disabled=true;plain($('exit-status'),exitMode==='stop'?'対局終了中…':'退室中…');
 try{
  const r=await fetch(base+'/api/rooms/'+session.code+'/exit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:session.token,mode:exitMode}),cache:'no-store'});
  const a=await r.json();if(!r.ok||!a.ok)throw Error(a.error||'退室できませんでした');goLobby(exitMode!=='stop')
 }catch(e){leaving=false;$('confirm-leave').disabled=false;plain($('exit-status'),String(e.message||'再試行してください。'))}
}
$('retry').onclick=connect;$('back-lobby').onclick=()=>goLobby(!validSession);
$('exit-watch').onclick=()=>{if(!validSession){goLobby(true);return}exitMode='leave';plain($('leave-title'),'観戦ルームを退室する？');plain($('leave-description'),isHost()?'ホスト権限が移ります。':'対局者のゲームはそのまま続きます。');plain($('confirm-leave'),'退室する');plain($('exit-status'),'');$('leave-dialog').showModal()};
$('confirm-leave').onclick=exit;
$('host-settings').onclick=openSettings;$('host-save').onclick=saveSettings;
$('host-begin').onclick=()=>sendHost('begin',{aka:true,tsuuiisou:true,honorUnified:true,dx:true});
$('host-next').onclick=()=>sendHost('next');$('host-rematch').onclick=()=>sendHost('rematch',{aka:true,tsuuiisou:true,honorUnified:true,dx:true});
$('host-stop').onclick=()=>{if(!isHost())return;exitMode='stop';plain($('leave-title'),'対局を終了する？');plain($('leave-description'),'参加者全員がロビーに戻ります。');plain($('confirm-leave'),'対局を終了');plain($('exit-status'),'');$('leave-dialog').showModal()};
setInterval(()=>{if(isHost())updateHost()},250);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!socket&&!returning&&!leaving)connect()});
try{if(params.get('hosted')==='1'&&window.parent!==window)window.parent.attachPlusAudioHost?.(window)}catch{}
window.bodojanBGMState=()=>({classic:mode!=='base'||edition==='classic',plus:mode!=='base',phase:g?.phase??'setup',reach:!!g?.players?.some(p=>p.reach),connected:!!socket,preview:false});
if(!validSession){waiting('神視点モード','ロビーから観戦者として入室してください。',{canBack:true});$('exit-watch').hidden=true;showStatus('未接続')}
else{plain($('room-label'),'ROOM '+session.code);connect()}
})();
