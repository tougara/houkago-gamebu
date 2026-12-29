/* ボド雀 ONLINE — the existing CPU renderer, with server-owned game state.
 * No wall tiles or other unrevealed hands are ever downloaded. */
(()=>{
'use strict';
const params=new URLSearchParams(location.search);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Observer metadata is public; never use it to add a score seat or a hand.
function observerSummary(room){
 const observers=Array.isArray(room?.spectators)?room.spectators.filter(s=>s?.spectator===true):[];
 if(!observers.length)return null;
 const count=observers.length,live=observers.some(s=>s.connected===true),names=observers.map(s=>String(s.name||'観戦者')).join('、');
 return {short:'神視点'+count+'人',label:'神視点'+count+'人'+(live?'観戦中':'接続待ち'),title:'神視点'+count+'人（'+names+'）'+(live?'観戦中':'再接続待ち')};
}
function paintObserverStatus(status,room,value,title){
 const observer=value==='オンライン'?observerSummary(room):null;
 status.textContent=observer?observer.short:value;
 status.title=observer?title+' ・ '+observer.title:title;
 status.setAttribute('aria-label',observer?value+' ・ '+observer.label:value);
 status.dataset.spectatorPresent=observer?'true':'false';
 status.style.color=observer?'#ffe3a3':'';
 status.style.fontWeight=observer?'700':'';
}
// Roster-first lobby shared by the two editions; the host's rule controls
// are on a separate sheet, and guests see a genuinely read-only rule summary.
const lengthLabels=['1局勝負','東風戦','半荘戦'];
const humanCount=g=>g.players.filter(p=>!p.cpu).length;
const roomSettings=g=>({seats:g.settings.seats??g.players.length,length:g.settings.length,multi:!!g.settings.multi,limit:g.settings.limit,furiten:!!g.settings.furiten,cpuDifficulty:normalizeCpuDifficulty(g.settings.cpuDifficulty)});
const sameSettings=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const seatLabel=(s,g)=>s.seats+'人'+(s.seats>humanCount(g)?'（CPU'+(s.seats-humanCount(g))+'人）':'');
const difficultyLabel=s=>CPU_DIFFICULTIES.find(([id])=>id===s.cpuDifficulty)?.[1]||'ふつう';
const summaryValues=(s,g)=>[['人数',seatLabel(s,g)],['対局',lengthLabels[s.length]],['持ち時間',s.limit+'秒＋'+(s.limit<60?20:0)+'秒'],['CPU難易度',difficultyLabel(s)]];
const ruleValues=(s,g)=>[...summaryValues(s,g),['同時ロン',s.multi?'全員ロン':'頭ハネ（1人）'],['フリテン',s.furiten?'あり':'なし']];
const summaryMarkup=(s,g)=>'<div class="bodo-lobby-summary-grid">'+summaryValues(s,g).map(([k,v])=>'<span><small>'+k+'</small><b>'+esc(v)+'</b></span>').join('')+'</div>';
function lobbyPlayer(p,i,room,session,isConnected){
 const mine=p.id===session.id,member=room.members.find(m=>m.id===p.id),edit=mine&&isConnected,status=p.cpu?'CPU':member?.connected?'接続中':'再接続待ち',badge=mine?'あなた':p.cpu?'CPU':p.id===room.hostId?'ホスト':'参加者';
 const content='<span class="bodo-lobby-badge">'+badge+'</span>'+avatar(p.avatar)+'<strong>'+characterSpan(p.avatar)+'</strong><small class="bodo-lobby-player-name" title="'+esc(p.name)+'">'+esc(p.name)+'</small><small class="bodo-lobby-player-status">'+status+'</small>'+(edit?'<span class="bodo-lobby-edit-caption">キャラ変更 ›</span>':'');
 const cls='bodo-lobby-player'+(mine?' is-mine':'')+(edit?' is-editable':'');
 return edit?'<button type="button" class="'+cls+'" onclick="bodoOpenAvatar('+i+')" aria-label="自分のキャラクターを変更">'+content+'</button>':'<article class="'+cls+'">'+content+'</article>';
}
function renderOnlineLobby(g,room,session,isConnected,notice='',busy=false){
 const host=room.hostId===session.id,all=room.members.every(m=>m.connected),self=g.players.findIndex(p=>p.id===session.id);
 const indexes=[self,...g.players.map((_,i)=>i).filter(i=>i!==self)].filter(i=>i>=0),cards=indexes.map(i=>lobbyPlayer(g.players[i],i,room,session,isConnected&&!busy)).join('');
 const observer=observerSummary(room),s=roomSettings(g),message=notice||(!isConnected?'再接続を待っています':!all?'全員の接続を待っています':host?'全員が接続したら対局開始できます':'対局設定はホストが行います');
 pop('<div class="online-lobby bodo-lobby-home"><div class="bodo-lobby-heading"><h2>'+gameTitleSpan()+'<small>オンライン</small></h2><div class="bodo-lobby-edition"><small>ルーム '+esc(session.code)+' ・ '+(host?'ホスト':'参加者')+'</small><button type="button" id="bodo-edition-switch" onclick="bodoSwitchEdition()" aria-label="作品表示を切り替える（自分のみ）" title="ボド雀とブラックリスト雀を切り替える（自分の表示のみ）" '+(busy?'disabled':'')+'>作品切替</button></div></div><section class="bodo-lobby-roster"><div class="bodo-lobby-section-label"><strong>プレイヤー</strong><small title="'+(observer?esc(observer.title):'')+'">'+(observer?esc(observer.label):'自分のキャラをタップして変更')+'</small></div><div class="bodo-lobby-players" data-count="'+g.players.length+'">'+cards+'</div></section><div class="bodo-lobby-bottom"><div class="bodo-lobby-personal"><small>自分のボイス</small>'+cvPickerMarkup('onlineCV')+'</div><button type="button" id="bodo-setup-settings" class="bodo-lobby-settings-card" onclick="bodoOpenSettings()" '+(busy?'disabled':'')+'><span class="bodo-lobby-settings-title"><strong>'+(host?'対局設定':'現在の対局設定')+'</strong><small>'+(host?'ホストが設定':'閲覧のみ')+'</small><b>'+(host?'詳細設定 ›':'設定を見る ›')+'</b></span>'+summaryMarkup(s,g)+'</button></div><p id="online-message" class="bodo-online-notice">'+esc(message)+'</p></div><div class="bodo-lobby-footer"><div class="bodo-lobby-links">'+seButtonMarkup()+'<button onclick="openAudioSettings(&quot;online-setup&quot;)">音量</button><button onclick="showRules()">ルール</button><button onclick="showRoles()">役一覧</button><button onclick="showTileInventory()">牌一覧</button></div><div class="bodo-lobby-primary">'+(host?'<button id="bodo-begin" class="gold" onclick="bodoBegin()" '+(all&&isConnected&&!busy?'':'disabled')+'>対局開始</button>':'<p class="bodo-lobby-waiting">ホストの開始待ち</p>')+'<button onclick="home()">退室</button></div></div>','online-setup');
}
if(params.get('online')!=='1'){
 if(params.get('layoutTest')==='online-lobby'){
  const n=[2,3,4].includes(+params.get('players'))?+params.get('players'):4;
  const players=Array.from({length:n},(_,i)=>({id:'preview'+i,name:['プレイヤー1','プレイヤー2','プレイヤー3','プレイヤー4'][i],avatar:[0,1,11,3][i],cpu:false}));
  const viewer={id:'preview0',code:'PREVIEW2'};
  window.bodojanOnlineAudio=true;
  renderOnlineLobby({players,settings:{seats:n,length:1,multi:true,limit:300,furiten:false}},{hostId:viewer.id,members:players.map(p=>({id:p.id,connected:true}))},viewer,true);
  // This fixture can audition a CV locally, but cannot enter a room or
  // change game state. Use the identical selector and preview handler.
  document.querySelectorAll('#panel button,#panel select').forEach(el=>{if(!el.closest('.cv-picker'))el.disabled=true});
 }
 return;
}

const STORE='houkago-online-session-v1',base=String(window.HOUKAGO_ONLINE_API_URL||'').replace(/\/$/,'');
let session;try{session=JSON.parse(sessionStorage.getItem(STORE)||'null')}catch{}
const requested=params.get('room')||'';
const lobbyURL=code=>'../../online/'+(code?'?room='+encodeURIComponent(code):'?game=bodojan&edition='+(classicEdition?'classic':'blacklist'))+'&v=201';
if(!session||!/^(?:[0-9]{4}|[A-Z2-9]{8})$/.test(session.code)||!/^[a-f0-9]{64}$/.test(session.token)||(requested&&session.code!==requested)||!/^https?:\/\/(?:[a-z0-9.-]+)(?::\d+)?$/i.test(base)){
 if(window.bodojanAudioHost?.leaveBodojanHostedMatch)window.bodojanAudioHost.leaveBodojanHostedMatch(window,true);else location.replace(lobbyURL(requested));return;
}
let spectating=false,viewId=null,endedWhileLeaving=false;
let room=null,g=null,socket=null,retry=0,retryTimer=null,leaving=false,returning=false,busy=false,stamp=null,phase=null,serial=null;
let autoSent='',avatarPicker=null,notice='',statusText='接続中',clockInterval=null,exitPrevious=null,lastPlayedDiscard=null,serverOffset=0,resync=false;
 let settingsOpen=false,settingsDraft=null,pendingSettings=null;
const originalChoose=choose,originalTry=tryDiscard,originalReach=toggleReach,originalNext=nextRound,originalScore=showScoreResult,originalRoles=showRoles,originalSkipTsumo=skipTsumo;
document.body.classList.add('online-mode','online-offline');
const status=document.createElement('span');status.className='online-status';status.id='online-status';status.textContent=statusText;status.title='ルーム '+session.code;
document.querySelector('.header-brand').append(status);
document.querySelector('header button[onclick="openGameSettings()"]').textContent='設定';
const connected=()=>socket?.readyState===WebSocket.OPEN;
window.bodojanOnlineAudio=true;
window.bodojanSEEnabled=()=>sound&&connected()&&!leaving;
const isHost=()=>room?.hostId===session.id;
function setStatus(value){statusText=value;paintObserverStatus(status,room,value,'ルーム '+session.code);document.body.classList.toggle('online-offline',value!=='オンライン');window.syncBodojanBGM?.()}
function message(text){notice=text||'';let el=$('online-message');if(el)el.textContent=notice;else if(notice)paintObserverStatus(status,room,notice,notice)}
function send(action,extra={},wait=true){
 if(spectating&&(!isHost()||!["settings","cpu-avatar","begin","next","rematch"].includes(action)))return false;
 if(leaving||returning)return false;
 if(!connected()||!g){message('再接続を待ってね');return false}
 if(wait&&busy)return false;
 try{socket.send(JSON.stringify({type:'bodojan-action',action,stamp:g.stamp,...extra}));if(wait)busy=true;return true}catch{message('通信に失敗したよ');return false}
}
function stopSocket(){clearTimeout(retryTimer);retryTimer=null;if(socket){const old=socket;socket=null;old.onclose=null;try{old.close()}catch{}}}
function goLobby(clear=false,transition='end'){if(returning)return;returning=true;leaving=true;epoch++;BodojanDialogs.finishOnlineReturn(lobbyURL(clear?'':session.code)+(transition==='role-swap'&&!clear?'&transition=role-swap':''),clear,[()=>stopSocket(),()=>BodojanResultDetail.cancel?.($('panel')),()=>clearInterval(clockInterval),()=>stopGameSE(),()=>stopClock()],transition)}
function stopLocalClock(){clearInterval(clockInterval);clockInterval=null;stopClock();clockText='';showBoardClock()}
const clockKey=v=>v.serial+':'+v.stamp+':'+v.myClock.start;
function syncClock(){
 stopLocalClock();if(!S||!g)return;
 reserveMs=g.myReserve??20000;
 if(!g.myClock||!connected())return;
 const c=g.myClock;clockRun={start:c.start-serverOffset,reserve:c.reserve,limit:S.limit*1000};clockText=S.limit+'秒';
 const key=clockKey(g);const tick=()=>{if(!S||!g?.myClock||!connected()){stopLocalClock();return}let c=clockParts();clockText=c.base+'秒';showBoardClock();clockCue(key,c)};tick();clockInterval=setInterval(tick,100);
}
function setup(){
 if(!g||g.phase!=='setup')return;hideRoundBanner();S=null;inspectedColor=inspectIndex=-1;const host=isHost();

 if(avatarPicker!==null){
  const target=g.players.find(p=>p.id===avatarPicker);
  if(!target||(target.id!==session.id&&(!host||!target.cpu))){avatarPicker=null;setup();return}
  pop('<div class="online-setup avatar-screen online-character-picker"><div class="online-head picker-head"><h2>'+ (target.cpu?esc(target.name):'使用')+'キャラクターを変更</h2><button onclick="bodoCloseAvatar()">戻る</button></div><div class="avatarpicker">'+BASE_AVATARS.map(i=>{let used=g.players.find(p=>p.id!==target.id&&p.avatar===i);return '<button '+(!connected()||busy||used&&!used.cpu?'disabled':'')+' class="'+(i===target.avatar?'chosen':'')+'" aria-pressed="'+(i===target.avatar)+'" onclick="bodoAvatar('+i+')">'+avatar(i)+characterSpan(i)+(used&&used.cpu?'<small>'+esc(used.name)+'</small>':'')+'</button>'}).join('')+'</div><p class="online-message" id="online-message">'+esc(notice||'他の人のキャラは選べません。CPUのキャラを選ぶと、そのCPUは未使用キャラに変わります。')+'</p></div>','online-setup');return;
 }
 if(settingsOpen){renderSettings();return}
 renderOnlineLobby(g,room,session,connected(),notice,busy);
 if(room?.roleSwap&&connected()&&!busy)mountRoleSwap(document.querySelector('.bodo-lobby-section-label small'));
}
function renderSettings(){
 if(!g||g.phase!=='setup')return;
 const host=isHost(),humans=humanCount(g),disabled=!connected()||busy||!!pendingSettings?'disabled':'';
 if(!host)settingsDraft=null;
 const s=host?(settingsDraft||(settingsDraft=roomSettings(g))):roomSettings(g);
 if(host)s.seats=Math.max(humans,Math.min(4,s.seats));
 const prior=modal==='online-detail'?$('bodo-detail-body')?.scrollTop||0:0;
 const options=(values,current)=>values.map(([v,label])=>'<option value="'+v+'" '+(String(v)===String(current)?'selected':'')+'>'+esc(label)+'</option>').join('');
 const field=(id,label,values,current)=>'<label>'+label+'<select '+disabled+' onchange="bodoDraftChange()" id="'+id+'">'+options(values,current)+'</select></label>';
 const seatOptions=Array.from({length:5-humans},(_,k)=>[humans+k,(humans+k)+'人'+(k?'（CPU'+k+'人）':'（CPUなし）')]);
 const fields=host?'<div class="bodo-online-fields">'+field('bodo-seats','対戦人数',seatOptions,s.seats)+field('bodo-length','対局',lengthLabels.map((v,i)=>[i,v.split("（")[0]]),s.length)+field('bodo-multi','同時ロン',[[1,'全員ロン'],[0,'頭ハネ']],s.multi?1:0)+field('bodo-limit','持ち時間＋予備',[5,10,15,30,60,300].map(v=>[v,v+'秒＋'+(v<60?20:0)+'秒']),s.limit)+field('bodo-furiten','フリテン',[[0,'なし'],[1,'あり']],s.furiten?1:0)+field('bodo-cpu-difficulty','CPU難易度',CPU_DIFFICULTIES,s.cpuDifficulty)+'</div>':'<dl class="bodo-lobby-readonly">'+ruleValues(s,g).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
 const cpuCards=host?g.players.map((p,i)=>p.cpu?'<button type="button" class="bodo-lobby-cpu-edit" onclick="bodoOpenAvatar('+i+')" '+disabled+'>'+avatar(p.avatar)+'<span><small>'+esc(p.name)+'</small><strong>'+characterSpan(p.avatar)+'</strong></span><small>変更 ›</small></button>':'').join(''):'';
 pop('<div class="bodo-detail-heading"><h2>'+(host?'対局の詳細設定':'現在の設定')+'</h2><small>'+(host?'ホストのみ変更できます':'ホストが設定します。閲覧のみ')+'</small><button id="bodo-detail-back" onclick="bodoCancelSettings()" '+(pendingSettings?'disabled':'')+'>'+(host?'キャンセル':'戻る')+'</button></div><div class="bodo-lobby-detail-body" id="bodo-detail-body"><section><div class="bodo-lobby-section-label" style="margin-bottom:4px"><h3 style="margin:0">対局ルール</h3>'+(host?'<button type="button" id="bodo-reset-settings" onclick="bodoResetSettings()" style="margin:0;min-height:28px;padding:3px 7px;font-size:12px" '+disabled+'>デフォルトに戻す</button>':'')+'</div>'+fields+'</section>'+(host?'<section><h3>CPUキャラクター <small>変更はすぐに反映</small></h3>'+(cpuCards?'<div class="bodo-lobby-cpu-grid">'+cpuCards+'</div>':'<p class="bodo-no-cpu">現在CPUはいません。</p>')+'<p class="bodo-no-cpu">人数を変更した場合、追加・削除するCPUは設定保存後に反映されます。</p></section>':'')+'</div><div class="bodo-lobby-detail-footer"><p id="online-message">'+esc(notice||(pendingSettings?'設定を反映中…':host?'保存すると全員に反映されます':'ホストの設定が全員に共有されます'))+'</p>'+(host?'<button id="bodo-apply" class="gold" onclick="bodoSettings()" '+disabled+'>設定を保存</button>':'')+'</div>','online-detail');
 $('bodo-detail-body').scrollTop=prior;
}
function updateMatchEditionButton(){
 const button=$('bodo-match-edition-switch');if(!button)return;
 button.textContent=(classicEdition?'ブラックリスト雀':'ボド雀')+'に切替';
 button.setAttribute('aria-label',button.textContent+'（自分の表示のみ）');
 button.title='自分の画面だけ変更します。対局・得点はそのままです。';
}
window.bodoSwitchEdition=()=>{
 const setupView=g?.phase==='setup'&&!busy&&modal==='online-setup'&&$('panel').querySelector('.bodo-lobby-home');
 const matchView=!!g&&g.phase!=='setup'&&modal==='online-exit'&&!leaving&&!returning;
 if(!setupView&&!matchView)return false;
 // No server command: the room, game, seat and authoritative hand stay unchanged.
 togglePresentation();
 // Keep a reload of this same online URL on the selected local edition.
 try{const url=new URL(location.href);url.searchParams.set('edition',classicEdition?'classic':'blacklist');history.replaceState(history.state,'',url.href)}catch{}
 if(setupView){setup();playTitleVoice()}
 else{
  // Repaint through the existing renderer (including the observer projection).
  // Do not reset selection, clocks, pending actions, epoch or result animations.
  if(S)render();
  updateMatchEditionButton();
 }
 return true
};
window.bodoResetSettings=()=>{
 if(g?.phase!=='setup'||!isHost()||!settingsOpen||modal!=='online-detail'||!connected()||busy||pendingSettings)return false;
 settingsDraft={seats:4,length:1,multi:true,limit:300,furiten:false,cpuDifficulty:'normal'};
 renderSettings();return true;
};
window.bodoOpenSettings=()=>{if(g?.phase!=='setup'||busy||pendingSettings)return;settingsOpen=true;settingsDraft=isHost()?roomSettings(g):null;setup()};
window.bodoCancelSettings=()=>{if(pendingSettings)return;settingsOpen=false;settingsDraft=null;avatarPicker=null;setup()};
window.bodoDraftChange=()=>{
 if(!isHost()||!settingsOpen||modal!=='online-detail'||pendingSettings)return false;
 settingsDraft={seats:+$('bodo-seats').value,length:+$('bodo-length').value,multi:$('bodo-multi').value==='1',limit:+$('bodo-limit').value,furiten:$('bodo-furiten').value==='1',cpuDifficulty:normalizeCpuDifficulty($('bodo-cpu-difficulty').value)};
 return true;
};
window.bodoOpenAvatar=i=>{
 const target=i===undefined?g?.players.find(p=>p.id===session.id):g?.players[i];
 if(!connected()||busy||!target||(target.id!==session.id&&(!isHost()||!target.cpu||!settingsOpen)))return;
 avatarPicker=target.id;setup();
};
window.bodoCloseAvatar=()=>{avatarPicker=null;setup()};
window.bodoAvatar=i=>{const target=g?.players.find(p=>p.id===avatarPicker);if(!target||!connected()||busy||!validBaseAvatar(i)||target.id!==session.id&&(!isHost()||!target.cpu)||g.players.some(p=>p.id!==target.id&&!p.cpu&&p.avatar===i))return;if(i===target.avatar){avatarPicker=null;setup();return}if(send(target.cpu?'cpu-avatar':'avatar',target.cpu?{avatar:i,cpuId:target.id}:{avatar:i})){avatarPicker=null;notice='反映中…';setup()}};
window.bodoSettings=()=>{
 if(!connected()||busy||!window.bodoDraftChange())return;
 const current=roomSettings(g),settings=settingsDraft;
 if(sameSettings(current,settings)){window.bodoCancelSettings();return}
 if(send('settings',{settings})){pendingSettings={...settings};notice='設定を反映中…';renderSettings()}
};
let pendingCV=null;
window.bodoSyncCV=()=>{
 if(!g||!connected()||g.phase!=='setup'&&g.cvProtocol!==1)return;
 const value=window.bodojanAudioSettings?.()?.cv||'ichika',mine=g.players.find(p=>p.id===session.id);
 if(pendingCV===value||pendingCV===null&&mine?.cv===value)return;
 if(send('cv',{cv:value},false))pendingCV=value;
};
window.bodoBegin=()=>{if(!isHost()||settingsOpen||pendingSettings||!room?.members.every(m=>m.connected))return;if(send('begin'))setup()};
// Authoritative CPU assignments are shared by every connected client, including
// a reconnect that missed the start of a rematch. Local fallback is only for
// legacy/missing assignments; reserve the server's valid voices before it runs.
let onlineCpuVoices=new Map(),onlineVoiceOwn=null;
function resolveOnlineCpuVoices(v){
 if(v.cvProtocol===1){const used=new Set(v.players.filter(p=>!p.cpu).map(p=>p.cv)),cpus=v.players.filter(p=>p.cpu);if(cpus.every(p=>CV_IDS.includes(p.cv)&&p.cv!=='juri'&&!used.has(p.cv)&&used.add(p.cv))){onlineCpuVoices.clear();for(const p of cpus)onlineCpuVoices.set(p.id,p.cv);return}}
 if(onlineVoiceOwn!==cv){onlineCpuVoices.clear();onlineVoiceOwn=cv}
 const pool=CV_IDS.filter(id=>id!=='juri'),used=new Set([cv,...v.players.filter(p=>!p.cpu).map(p=>p.cv||'ichika')]);
 const cpus=v.players.filter(p=>p.cpu),pending=[];
 for(const id of onlineCpuVoices.keys())if(!cpus.some(p=>p.id===id))onlineCpuVoices.delete(id);
 for(const p of cpus){
  if(pool.includes(p.cv)&&!used.has(p.cv)){onlineCpuVoices.set(p.id,p.cv);used.add(p.cv)}
  else pending.push(p);
 }
 for(const p of pending){
  let voice=onlineCpuVoices.get(p.id);
  if(!pool.includes(voice)||used.has(voice))voice=shuffle(pool.filter(id=>!used.has(id)))[0]||shuffle(pool.filter(id=>id!==cv))[0]||'ichika';
  onlineCpuVoices.set(p.id,voice);used.add(voice);
 }
}
function syncOnlineVoices(v){
 resolveOnlineCpuVoices(v);const me=spectating?BodojanSpectatorBoard.index(v,viewId):v.players.findIndex(p=>p.id===session.id);
 if(S&&me>=0)v.players.forEach((p,i)=>{const j=(i-me+v.players.length)%v.players.length;if(S.players[j])S.players[j].cv=j===0&&!spectating?cv:p.cpu?onlineCpuVoices.get(p.id):(p.cv||'ichika')});
}
function makeState(v){
 resolveOnlineCpuVoices(v);
 const n=v.players.length,me=spectating?BodojanSpectatorBoard.index(v,viewId):v.players.findIndex(p=>p.id===session.id),local=i=>(i-me+n)%n,order=Array.from({length:n},(_,j)=>(j+me)%n);
 let r=v.result;
 // Placeholder values only reserve slots. paintStandingHand renders CPU/opponent
 // backs without a face unless the server publicly reveals the winning hand.
 const players=order.map((i,j)=>{const p=v.players[i];return {name:String(p.name||(j===0?session.name:'')||displayName(p.avatar)),avatar:p.avatar,cpu:!!p.cpu,cv:j===0&&!spectating?cv:p.cpu?onlineCpuVoices.get(p.id):(p.cv||'ichika'),score:p.score,h:p.hand?.slice()||Array(p.count).fill(0),d:p.d.map(x=>({...x})),reach:p.reach,drawn:p.drawn,first:!!p.first,initial:!!p.initial,furitenPassed:j===0&&!!v.myFuritenPassed}});
 const s={n,scoreVersion:v.scoreVersion??1,roleRules:v.roleRules??1,negativeBust:v.negativeBust===true,length:v.settings.length,limit:v.settings.limit,multi:v.settings.multi,furiten:v.settings.furiten??true,cpuDifficulty:normalizeCpuDifficulty(v.settings.cpuDifficulty),players,dealer:local(v.dealer),turn:local(v.turn),moves:v.moves,honba:v.honba??0,roundHonba:v.roundHonba??0,serial:v.serial,dora:v.dora,pot:v.pot,wall:Array(v.wallCount).fill(0),last:v.last?{...v.last,i:local(v.last.i)}:null,initialDealer:v.initialDealer,finished:v.finished,phase:v.phase==='opening'?'dealing':v.phase==='ron'?(v.myRon?'ron':'resolve'):v.phase};
 const result=r?{wins:r.wins.map(w=>({i:local(w.i),r:w.r,amount:w.amount,baseAmount:w.baseAmount,doraCount:w.doraCount,doraBonus:w.doraBonus,secondaryRoles:w.secondaryRoles})),from:r.from===null?null:local(r.from),t:r.t,before:order.map(i=>r.before[i]),word:r.word,roundDealer:Number.isInteger(r.roundDealer)?local(r.roundDealer):undefined,winPot:r.winPot,tenpai:r.tenpai?.map(local),repeat:r.repeat,finishReason:r.finishReason,finalPot:r.finalPot?{i:local(r.finalPot.i),amount:r.finalPot.amount}:null}:null;
 return {s,result,local};
}
function showOpening(v,liveOpening){
 epoch++;stopGameSE();hideRoundBanner();stopLocalClock();clearRonBeam();resetWinHands();$('table').classList.remove('winhold');$('flash').classList.remove('show','startfx');closePop();
 const elapsed=Math.max(0,v.serverNow-v.phaseStart),plan=openingSchedule((v.deadline??(v.phaseStart+3300))-v.phaseStart);
 if(v.serial===1){lastPlayedDiscard=null;autoSent=''}
 S.phase='dealing';S.doraPending=liveOpening&&elapsed<plan.dealAt;
 if(!S.doraPending){const badge=$('dora-hud');if(badge){badge.dataset.dora='';badge.classList.remove('dora-lock')}}S.dealStep=Math.min(9,Math.max(0,Math.floor((elapsed-plan.dealAt)/dealInterval)+1));
 selected=-1;inspectedColor=inspectIndex=-1;declare=false;reachSkipped=false;tsumoSkipped=false;pending=null;handOptions=[];render();
 if(elapsed<plan.dealAt)showRoundBanner(plan.dealAt,elapsed);
 // Late or reconnecting clients resume the server timeline, never replay a
 // past start voice or delay the authoritative clock.
 if(S.dealStep<9)later(dealNext,Math.max(0,plan.dealAt+S.dealStep*dealInterval-elapsed));
 else if(elapsed<plan.sortAt)later(sortOpeningHands,plan.sortAt-elapsed);
 else sortOpeningHands({readyDelay:Math.max(0,plan.readyAt-elapsed),audible:liveOpening&&elapsed<plan.readyAt,animate:liveOpening&&elapsed<plan.readyAt,readyRemaining:Math.max(0,plan.duration-Math.max(elapsed,plan.readyAt))});
}
function presentResult(v,audible=true){
 epoch++;stopLocalClock();clearRonBeam();resetWinHands();$('table').classList.remove('winhold');closePop();selected=-1;inspectedColor=inspectIndex=-1;declare=false;pending=null;handOptions=[];render();
 roundResult.detailRevealKey='online:'+v.serial+':'+v.stamp+':'+v.phaseStart;roundResult.detailRevealLive=audible;
 let {wins,from,word}=roundResult;
 const elapsed=Math.max(0,v.serverNow-v.phaseStart),cut=wins.some(w=>w.r.score===600)?3100:2500;
 if(!wins.length){if(elapsed>=1200)showWinResult();else{flash(word,null,false,audible&&elapsed<=700);later(showWinResult,1200-elapsed)}return}
 $('table').classList.add('winhold');
 if(from!==null)document.querySelectorAll('#plane .tile.last').forEach(el=>el.classList.add('win-tile'));
 const revealAt=cut+(from===null?0:1000),roleAt=revealAt+2400;
 // On reconnect, resume the public result timeline without replaying completed roles.
 if(elapsed>=revealAt){
  winHandsRevealed=true;$('table').classList.add('revealing');render();
  if(elapsed>=roleAt)showRoleCutins(elapsed-roleAt);
  else later(showRoleCutins,roleAt-elapsed);
  return;
 }
 if(elapsed<cut){flash(word,wins[0].i,wins.some(w=>w.r.score===600),audible&&elapsed<=700,BodojanResults.maxWinTier(wins,baseWinTier));$('flash').classList.add('winfx');}
 later(()=>{$('flash').classList.remove('show','winfx');if(from===null){revealWinHands();return}playRonBeam(from,wins,audible&&elapsed<=cut+180);later(()=>{clearRonBeam();revealWinHands()},Math.max(0,revealAt-Math.max(elapsed,cut)))},Math.max(0,cut-elapsed));
}
function autoDecision(){
 if(spectating||!autoWin||!connected()||!g||busy)return;
 const action=g.phase==='turn'&&S?.turn===0&&g.myWin&&!tsumoSkipped?'tsumo':g.phase==='ron'&&g.myRon?'ron':null;
 if(!action||autoSent===g.stamp+':'+action)return;
 if(send(action,action==='ron'?{accept:true}:{}))autoSent=g.stamp+':'+action;
}
function mountRoleSwap(anchor,kind='label'){BodojanSpectatorBoard.mountSwap(room,session.id,data=>{if(!connected()||busy)return;socket.send(JSON.stringify(data))},anchor,kind)}
function receive(nextRoom,cvOnly=false){
 if(returning)return;
 if(leaving){if(nextRoom?.code===session.code&&(nextRoom.phase!=='bodojan'||!nextRoom.bodojan))endedWhileLeaving=true;return}
 if(!nextRoom||nextRoom.code!==session.code)return;room=nextRoom;
 if(room.phase!=='bodojan'||!room.bodojan ){goLobby();return}
 if(g&&(room.bodojan.spectator===true)!==spectating){goLobby(false,'role-swap');return}
 if(room.bodojan.spectator===true){if(!BodojanSpectatorBoard.allowed(room,session.id)){goLobby();return}spectating=true;viewId=room.bodojan.players[BodojanSpectatorBoard.index(room.bodojan,viewId)].id;document.body.classList.add('spectator-board')}else if(params.get('spectator')==='1'||spectating){goLobby(false,'role-swap');return}
 // Presence can change without a game stamp; update just the existing status.
 if(!notice||$('online-message'))paintObserverStatus(status,room,statusText,'ルーム '+session.code);
 const next=room.bodojan,previous=g,restoring=resync||!previous,changed=resync||stamp!==next.stamp||phase!==next.phase||modal==='online-connect';
 resync=false;
 g=next;serverOffset=next.serverNow-Date.now();
 if(g.players.find(p=>p.id===session.id)?.cv===pendingCV)pendingCV=null;
 // Same-stamp metadata must update voices, not the hand or clock.
 if(!changed&&cvOnly&&g.phase!=='setup'){
  syncOnlineVoices(g);return;
 }
 if(!cvOnly||changed){busy=false;notice='';setStatus('オンライン')}
 if(restoring&&g.phase!=='setup')window.bodoSyncCV();
 if(g.phase==='setup'){if(pendingSettings&&sameSettings(roomSettings(g),pendingSettings)){pendingSettings=null;settingsOpen=false;settingsDraft=null;}if(!isHost()&&pendingSettings){pendingSettings=null;settingsDraft=null;}if(restoring)window.bodoSyncCV();for(const p of g.players){const bank=window.BodojanSE?.getCVBank?.(p.cv||'ichika');if(window.BodojanSE?.ready())bank?.warm(window.BodojanSE.player.context)}stamp=g.stamp;phase=g.phase;serial=g.serial;if(!isRoleModal()&&!isAudioModal()&&!['online-exit','online-exit-confirm'].includes(modal))setup();return}
 // A duplicate welcome/broadcast or peer reconnect must not replay animations.
 if(!changed&&S)syncOnlineVoices(g);
 if(!changed&&g.phase!=='ron'){if(g.phase==='end')refreshFinalActions();syncClock();return}
 if(!changed&&g.phase==='ron'&&!!previous?.myRon===!!g.myRon){syncClock();return}
 if(previous?.phase==='end'&&g.phase==='opening')onlineCpuVoices.clear();
 const mapped=makeState(g);
 // Derive audio only from a newly acknowledged public action. A repeated
 // broadcast, initial snapshot or stale reconnect must never replay old tiles.
 const fresh=!restoring&&!!previous&&previous.serial===g.serial&&previous.stamp<g.stamp;
 const last=g.last,prior=last&&previous?.players[last.i]?.d.length;
 const newDiscard=fresh&&last&&g.players[last.i].d.length===prior+1&&g.players.reduce((n,p,i)=>n+p.d.length-previous.players[i].d.length,0)===1;
 const newDraw=fresh&&g.phase==='turn'&&previous.phase!=='opening'&&g.wallCount===previous.wallCount-1&&g.players[g.turn].drawn;
 if(!restoring&&previous?.myClock&&previous.stamp!==g.stamp&&g.phaseStart>=previous.myClock.deadline&&g.serverNow-previous.myClock.deadline<=700)clockCue(clockKey(previous),{expired:true});
 const replay=previous?.phase==='end'&&g.phase==='opening';
 const newRound=serial!==g.serial||replay;
 if(replay){lastPlayedDiscard=null;autoSent=''}
 // The inspection is local UI state. Keep it on other players' updates, but clear it
 // when our own discard is acknowledged (including a timeout) or a new round starts.
 if(S?.players[0]?.h.join(",")!==mapped.s.players[0].h.join(","))inspectIndex=-1;
 if(newRound||mapped.s.players[0].d.length>(S?.players[0].d.length??0)){inspectedColor=inspectIndex=-1;endWaitHold()}
 mapped.s.roundMoves=Number.isInteger(g.roundMoves)?g.roundMoves:(g.phase==='result'||g.phase==='end')?(!newRound?S?.roundMoves:undefined):g.moves; S=mapped.s;roundResult=mapped.result;stamp=g.stamp;phase=g.phase;serial=g.serial;
 if(g.phase==='opening'){showOpening(g,!restoring);return}
 if(g.phase==='result'){
  // The last discard may transition directly to an exhausted-wall result.
  // Preserve the same declaration/impact order even without a resolve stage.
  if(newDiscard&&last.riichi)playSE('reach',null,'reach',eventPlayerCV(mapped.local(last.i)));
  if(newDiscard)playDiscardCue(last.t,mapped.local(last.i),last.riichi);
  presentResult(g,!restoring&&previous?.phase!=='result');
  if(newDiscard&&last.riichi)later(()=>playSE('stick'),700);
  return
 }
 if(g.phase==='end'){epoch++;stopLocalClock();closePop();if(restoring)finalSERef=S;originalNext();return}
 if((S.phase==='ron'&&(!previous?.myRon||restoring))||(S.phase==='turn'&&S.turn===0&&(restoring||previous?.phase!=='turn'||previous?.turn!==g.turn)))closeReferenceForDecision();
 if(changed){epoch++;stopLocalClock();if(!isRoleModal()&&!isAudioModal()&&!['online-exit','online-exit-confirm'].includes(modal))closePop();if(newRound||previous?.phase==='opening'){hideRoundBanner();$('flash').classList.remove('show','startfx');clearRonBeam();resetWinHands();$('table').classList.remove('winhold')}
  selected=-1;declare=false;reachSkipped=false;tsumoSkipped=false;pending=null;handOptions=[];autoSent='';
 }
 if(!spectating&&S.phase==='turn'&&S.turn===0&&!S.players[0].reach)handOptions=choices(S.players[0].h);
 if(S.phase==='ron')pending={from:mapped.local(g.last.i),t:g.last.t,eligible:[{i:0,r:g.myRon}]};
 else pending=null;
 render();syncClock();
 // CPU declares riichi before its discard impact; match that order on every
 // participant's screen, and never re-announce on a duplicate snapshot.
 if(g.last&&g.last.riichi){const key=g.serial+':'+g.last.i+':'+g.players[g.last.i].d.length;if(lastPlayedDiscard!==key){lastPlayedDiscard=key;if(newDiscard)flash('リーチ！',mapped.local(g.last.i))}}
 if(newDiscard)playDiscardCue(last.t,mapped.local(last.i),last.riichi);
 if(newDraw){playSE('draw');pulseBaseDraw()}
 autoDecision();
}
function connect(){
 if(leaving||returning)return;
 if(leaving)return;stopSocket();setStatus('接続中');
 const ws=new WebSocket(base.replace(/^http/,'ws')+'/api/rooms/'+session.code+'/ws?token='+encodeURIComponent(session.token));socket=ws;
 ws.onopen=()=>{if(socket!==ws)return;retry=0;setStatus('オンライン')};
 ws.onmessage=e=>{if(socket!==ws)return;let msg;try{msg=JSON.parse(e.data)}catch{return}
  if(msg.type==='welcome'||msg.type==='room')receive(msg.room,msg.cvOnly===true);
  else if(msg.type==='left')goLobby(true);
  else if(msg.type==='error'){pendingCV=null;busy=false;pendingSettings=null;autoSent='';message(msg.error||'操作できなかったよ');if(g?.phase==='end')refreshFinalActions();if(g?.phase==='setup'&&!isRoleModal()&&!isAudioModal()&&!['online-exit','online-exit-confirm'].includes(modal))setup()}
 };
 ws.onclose=e=>{if(socket!==ws||returning)return;if(e.code===4004){if(leaving){endedWhileLeaving=true;return}goLobby();return}if([4000,4002,4003].includes(e.code)){goLobby(true);return}if(leaving)return;socket=null;busy=false;pendingCV=null;pendingSettings=null;resync=true;epoch++;BodojanDialogs.safeOnlineCleanup([()=>endWaitHold(),()=>BodojanResultDetail.cancel?.($('panel')),()=>stopGameSE(),()=>stopLocalClock()]);
  if(e.code===4001){setStatus('別の端末で接続中');pop('<h2>接続が切り替わりました</h2><p>同じ参加情報が別の画面で使用されています。</p><button class="gold" onclick="bodoReconnect()">この画面で再接続</button><button onclick="bodoLocalLobby()">ロビーへ</button>','online-connect');return}
  setStatus('再接続中');notice='再接続を待っています';if(g?.phase==='end')refreshFinalActions();retry=Math.min(retry+1,5);retryTimer=setTimeout(connect,Math.min(1500*2**(retry-1),12000));if(g?.phase==='setup'&&!isRoleModal()&&!isAudioModal()&&!['online-exit','online-exit-confirm'].includes(modal))setup();
 };
 ws.onerror=()=>{};
}
window.bodoReconnect=()=>{connect()};
window.bodoLocalLobby=()=>goLobby();
function exitMenu(){
 if(!['rules','roles','themes','tile-inventory','audio','online-exit','online-exit-confirm'].includes(modal))exitPrevious=modal;
 pop(BodojanDialogs.onlineMenu({host:isHost(),setup:g?.phase==='setup',notice}),'online-exit');
 $('series-online-back').onclick=window.bodoCancelExit;
 $('series-online-rules').onclick=()=>showRules();$('series-online-roles').onclick=()=>showRoles();$('series-online-inventory').onclick=()=>showTileInventory();
 $('series-online-theme').onclick=()=>openThemes();$('series-online-audio').onclick=()=>openAudioSettings('online-game');
 // Use the empty sixth settings cell, rather than shrinking the table/header.
 if(g&&g.phase!=='setup'){
  const editionButton=document.createElement('button');editionButton.type='button';editionButton.id='bodo-match-edition-switch';
  $('panel').querySelector('.settings-reference').append(editionButton);
  editionButton.onclick=window.bodoSwitchEdition;updateMatchEditionButton();
 }
 if($('series-online-stop'))$('series-online-stop').onclick=()=>confirmOnlineExit('stop');
 $('series-online-leave').onclick=()=>confirmOnlineExit('leave');
}
function confirmOnlineExit(mode){
 if(leaving||mode==='stop'&&(!isHost()||g?.phase==='setup'))return;
 pop(BodojanDialogs.exitMarkup(mode),'online-exit-confirm');
 BodojanDialogs.bindExit($('panel'),()=>window.bodoExit(mode),exitMenu);
}
window.bodoCancelExit=()=>{if(leaving)return;closePop();if(g?.phase==='setup')setup();else if(g?.phase==='result'){if(exitPrevious==='score')showScoreResult();else showWinResult()}else if(g?.phase==='end')originalNext()};
window.bodoExit=async mode=>{
 if(leaving)return;leaving=true;
 BodojanDialogs.exitStatus($('panel'),'確認中…',true);
 try{message('確認中…');await BodojanDialogs.requestOnlineExit(base,session,mode);goLobby(mode==='leave')}
 catch(e){if(returning)return;if(e.status===401||e.status===404){goLobby(true);return}if(endedWhileLeaving){goLobby(false);return}leaving=false;message(e.name==='AbortError'?'通信が遅れています。再度試してね':e.message||'通信エラー。再度試してね');BodojanDialogs.exitStatus($('panel'),notice,false);connect()}
};
home=exitMenu;
openGameSettings=exitMenu;
window.bodoCloseAudio=()=>{if(g?.phase==='setup')setup();else exitMenu()};
returnHome=()=>{if(g?.phase==='setup'){avatarPicker=null;setup()}else exitMenu()};
// The host starts a new match for the whole existing room; others stay in the result view.
finalReplayState=()=>{
 const base={disabled:true,exitLabel:'終了／退室'};
 if(!isHost())return {...base,label:'ホストの再戦待ち'};
 if(!connected())return {...base,label:'再接続待ち'};
 if(!g?.rematchSupported)return {...base,label:'サーバー更新待ち'};
 const offline=(room?.members||[]).filter(m=>!m.connected);
 if(offline.length){
  const names=offline.map(m=>g.players.find(p=>p.id===m.id)?.name||m.name||'参加者');
  return {...base,label:'全員の接続待ち',detail:'再接続を待っています：'+names.join('、')};
 }
 if(busy)return {...base,label:'再戦準備中…'};
 return {...base,disabled:false,label:notice?'再戦を再試行':'もう一度対局'};
};
function refreshFinalActions(){if(modal!=='end')return;const b=$('final-rematch');if(!b)return;let a=finalReplayState();b.textContent=a.label;b.disabled=a.disabled;b.title=notice||a.label;const note=$('final-rematch-note'),detail=a.detail||'';if(note&&note.textContent!==detail)note.textContent=detail}
rematch=()=>{if(modal!=='end'||g?.phase!=='end'||finalReplayState().disabled)return;if(send('rematch'))refreshFinalActions()};

const localRender=render;
function selectPerspective(id){
 if(!spectating||!g||!g.players.some(p=>p.id===id)||id===viewId||['opening','result','end','setup'].includes(g.phase))return;
 viewId=id;epoch++;selected=-1;inspectedColor=inspectIndex=-1;declare=false;pending=null;handOptions=[];endWaitHold();const mapped=makeState(g);mapped.s.roundMoves=S?.roundMoves;S=mapped.s;roundResult=mapped.result;clearRonBeam();render();
}
render=()=>{localRender();if(spectating&&g&&S)BodojanSpectatorBoard.paint(g,viewId,selectPerspective)};
showRoles=(...args)=>{originalRoles(...args)};
enterTurn=()=>{}; // a local opening animation must NEVER start an offline turn
getWin=i=>!spectating&&i===0&&g?.phase==='turn'&&S?.turn===0?g.myWin:null;
choose=i=>{if(!spectating&&!busy&&connected())originalChoose(i)};
tryDiscard=i=>{if(!spectating&&!busy&&connected())originalTry(i)};
discard=(index,reach)=>{if(S?.phase==='turn'&&S.turn===0&&send('discard',{index,reach:!!reach}))endWaitHold()};
resolveRon=accept=>{if(S?.phase==='ron')send('ron',{accept:!!accept})};
claimTsumo=()=>{if(needsTsumoDecision())send('tsumo')};
// Explicitly declining a winning draw after riichi sends the drawn tile, not a local simulation.
skipTsumo=()=>{if(needsTsumoDecision()&&S.players[0].reach){discard(8,false);return}originalSkipTsumo()};
toggleReach=()=>{if(!spectating&&!busy&&connected())originalReach()};
toggleAuto=()=>{if(spectating)return;autoWin=!autoWin;if(S)render();autoDecision()};
showScoreResult=()=>{originalScore();const b=$('scorenext');if(room?.roleSwap&&b&&g?.phase==='result'&&connected())mountRoleSwap(b,'score');if(b&&!isHost()){b.textContent='ホストの進行待ち';b.onclick=()=>{b.disabled=true;b.textContent='ホストの進行待ち'}}};
nextRound=()=>{if(!g)return;if(g.phase==='end'){exitMenu();return}if(g.phase==='result'&&isHost()){if($('scorenext')?.disabled)return;send('next')}};
pop('<h2>'+gameTitleSpan()+' オンライン</h2><p>対戦ルームに接続中…</p>'+seButtonMarkup()+'<button onclick="home()">退室</button>','online-connect');
connect();
})();
