/* 11-tile Plus online adapter: the CPU renderer remains the only game UI.
 * Every draw, decision, score and turn is authorized by the room worker. */
(()=>{
'use strict';
const params=new URLSearchParams(location.search);
if(params.get('online')!=='1')return;
const STORE='houkago-online-session-v1',base=String(window.HOUKAGO_ONLINE_API_URL||'').replace(/\/$/,'');
const requested=params.get('room')||'';
let session;try{session=JSON.parse(sessionStorage.getItem(STORE)||'null')}catch{}
const lobbyURL=code=>'../../../online/'+(code?'?room='+encodeURIComponent(code):'?game=bodojan-dx')+'&v=200';
if(!session||!/^(?:[0-9]{4}|[A-Z2-9]{8})$/.test(session.code)||!/^[a-f0-9]{64}$/.test(session.token)||(requested&&requested!==session.code)||!/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(base)){if(window.bodojanAudioHost?.leaveBodojanHostedMatch)window.bodojanAudioHost.leaveBodojanHostedMatch(window,true);else location.replace(lobbyURL(requested));return}
let spectating=false,viewId=null,endedWhileLeaving=false;
let room=null,g=null,socket=null,retryTimer=null,retry=0,busy=false,leaving=false,clockTimer=null,openingTimer=null,resultKey='',offset=0,notice='',resync=false,cvSent=false,akaSentResult=false,hostDraft=null,onlineClockCueState=null,returning=false;
const esc=escapePlusName,connected=()=>socket?.readyState===WebSocket.OPEN,isHost=()=>room?.hostId===session.id,allConnected=()=>room?.members.every(m=>m.connected);
const status=document.createElement('span');status.className='plus-online-status online-status';status.textContent='接続中…';document.querySelector('.header-brand').append(status);document.body.classList.add('online-mode');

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
const localDefaults={...matchSettings,picks:picks.slice()};
let onlinePickMode=pickMode,onlineSelection=null,onlineRosterKey='';
const selectionStore='bodojan.dx.roomSelection.'+session.code;
try{const saved=JSON.parse(sessionStorage.getItem(selectionStore)||'null'),expanded=saved&&PlusSelection.expandPicks(saved.picks,avatarIds.slice(0,matchSettings.count));if(expanded&&['auto','manual'].includes(saved.mode)){onlinePickMode=saved.mode;onlineSelection=expanded;onlineRosterKey=String(saved.roster||'')}}catch{}
function rememberOnlinePicks(){if(validPicks(onlineSelection))try{sessionStorage.setItem(selectionStore,JSON.stringify({mode:onlinePickMode,picks:onlineSelection,roster:onlineRosterKey}))}catch{}}
function autoForSeats(seats,force=false){
 const roster=g.players.slice(0,seats).map(p=>p.avatar),key=seats+':'+roster.slice().sort((a,b)=>a-b).join(',');
 if(force||!validPicks(onlineSelection)||key!==onlineRosterKey||!PlusSelection.isOptimal(onlineSelection,roster)){onlineSelection=PlusSelection.randomPicks(roster);onlineRosterKey=key;rememberOnlinePicks()}
 return onlineSelection.slice();
}

function paintConnectionStatus(){paintObserverStatus(status,room,notice||(connected()?'オンライン':'再接続中'),'ルーム '+session.code);if(spectating&&connected()&&!notice)status.textContent='神視点'}
function message(s){notice=s||'';paintConnectionStatus();const el=$('plus-online-notice');if(el)el.textContent=notice}
function send(action,extra={},wait=true){if(spectating&&(!isHost()||!['settings','cpu-avatar','begin','next','rematch'].includes(action)))return false;if(leaving||returning)return false;if(!connected()||!g){message('再接続を待ってね');return false}if(wait&&busy)return false;try{socket.send(JSON.stringify({type:'bodojan-action',stamp:g.stamp,action,...extra}));if(wait)busy=true;return true}catch{message('通信に失敗したよ');return false}}
function clearTimers(){clearInterval(clockTimer);clockTimer=null;clearInterval(openingTimer);openingTimer=null;cancelScheduledStep();clearOfflinePause();clockRun=null;showBoardClock();$('round-banner').classList.add('hide')}
function stopSocket(){clearTimeout(retryTimer);retryTimer=null;if(socket){const old=socket;socket=null;old.onclose=null;try{old.close()}catch{}}}
function goLobby(clear=false,transition='end'){if(returning)return;returning=true;leaving=true;serial++;BodojanDialogs.finishOnlineReturn(lobbyURL(clear?'':session.code)+(transition==='role-swap'&&!clear?'&transition=role-swap':''),clear,[()=>stopSocket(),()=>stopPlusDoraSlot(),()=>BodojanResultDetail.cancel?.($('panel')),()=>clearTimers(),()=>audio?.stop()],transition)}
const PICK_LABELS=['一〜九（萬）','①〜⑨（筒）','1〜9（索）','東','南','西','北','白','發','中'];
let pickerState=null,settingsOpen=false,detailSnapshot=null,pendingSettings=null,hostDraftInitialized=false;
const canEditAvatar=p=>!!p&&connected()&&(p.id===session.id||isHost()&&p.cpu);
const occupiedByHuman=(p,i)=>g.players.some(q=>q.id!==p.id&&!q.cpu&&q.avatar===i);
const closePicker=()=>{pickerState=null;if(settingsOpen)renderSettings();else setup()};
function pickerHeader(title){return '<header class="plus-picker-head"><h2>'+esc(title)+'</h2><button type="button" id="plus-picker-back">戻る</button></header>'}
function characterCards(selected,blocked=()=>false){return '<div class="plus-picker-grid">'+PlusSelection.avatars.map(i=>'<button type="button" class="plus-picker-char '+(selected===i?'selected':'')+'" data-char="'+i+'" aria-pressed="'+(selected===i)+'" '+(blocked(i)?'disabled':'')+'>'+avatar(i)+'<strong>'+esc(NAMES[i])+'</strong></button>').join('')+'</div>'}
function openAvatarPicker(id){
 const p=g.players.find(q=>q.id===id);if(!canEditAvatar(p))return closePicker();
 pickerState={kind:'avatar',id};
 openDialog('<section class="plus-picker plus-picker-avatar">'+pickerHeader(p.name+' のキャラクター')+'<p>参加者と重複不可。CPUと重複した場合は入れ替わります。</p>'+characterCards(p.avatar,i=>occupiedByHuman(p,i))+'</section>','plus-online-picker');
 $('plus-picker-back').onclick=closePicker;
 document.querySelectorAll('[data-char]').forEach(el=>el.onclick=()=>{const target=g.players.find(q=>q.id===id),i=+el.dataset.char;if(!canEditAvatar(target)||!PlusSelection.validAvatar(i)||occupiedByHuman(target,i)){message('他の参加者が使用中だよ');openAvatarPicker(id);return}if(i===target.avatar||send(target.cpu?'cpu-avatar':'avatar',{avatar:i,...(target.cpu?{cpuId:id}:{})}))closePicker()});
}
function openTilePicker(slot=0){
 if(!isHost()||!connected()||!hostDraft||!validPicks(hostDraft.picks))return closePicker();
 const previousScroll=pickerState?.kind==='tile'?document.querySelector('.plus-picker-tiles .plus-picker-grid')?.scrollTop||0:0;
 pickerState={kind:'tile',slot};const ids=hostDraft.picks;
 const slots=ids.map((i,j)=>'<button type="button" class="plus-picker-slot '+(j===slot?'selected':'')+'" data-slot="'+j+'" aria-pressed="'+(j===slot)+'">'+avatar(i)+'<span><small>'+PICK_LABELS[j]+'</small><strong>'+esc(NAMES[i])+'</strong></span></button>').join('');
 openDialog('<section class="plus-picker plus-picker-tiles">'+pickerHeader('使う牌キャラクターを選ぼう')+'<p>自動は参加者との重複を避けます。手動では同じ色の枠を自動変更します。</p><div class="plus-picker-slots">'+slots+'</div><div class="plus-picker-choice"><strong>'+PICK_LABELS[slot]+' のキャラクター</strong><button type="button" id="plus-picker-random">自動ランダム</button></div>'+characterCards(ids[slot])+'<button id="plus-picker-done" class="gold">設定を完了</button></section>','plus-online-picker');
 $('plus-picker-back').onclick=closePicker;$('plus-picker-done').onclick=closePicker;
 if(previousScroll){const grid=document.querySelector('.plus-picker-tiles .plus-picker-grid');if(grid)grid.scrollTop=previousScroll}
 document.querySelectorAll('[data-slot]').forEach(el=>el.onclick=()=>openTilePicker(+el.dataset.slot));
 document.querySelectorAll('[data-char]').forEach(el=>el.onclick=()=>{if(!isHost()||!connected())return closePicker();const next=PlusSelection.replacePick(hostDraft.picks,slot,+el.dataset.char);if(!next)return;onlinePickMode='manual';onlineSelection=next;hostDraft.picks=next.slice();rememberOnlinePicks();openTilePicker((slot+1)%next.length)});
 $('plus-picker-random').onclick=()=>{onlinePickMode='auto';hostDraft.picks=autoForSeats(hostDraft.seats,true);openTilePicker(0)};
}
const lengthLabels=['1局勝負','東風戦','半荘戦'];
const roomSettings=s=>({seats:s.seats,length:s.length,multi:s.multi,limit:s.limit,furiten:s.furiten,requireYaku:s.requireYaku===true,cpuDifficulty:s.cpuDifficulty||'normal',dealerBonus:s.dealerBonus===true,honbaBonus:s.honbaBonus===true,picks:s.picks.slice()});
const sameSettings=(a,b)=>JSON.stringify(roomSettings(a))===JSON.stringify(roomSettings(b));
const seatLabel=s=>s.seats+'人'+(s.seats>g.players.filter(p=>!p.cpu).length?'（CPU'+(s.seats-g.players.filter(p=>!p.cpu).length)+'人）':'');
const limitLabel=s=>s.limit+'秒＋'+(s.limit<60?20:0)+'秒';
const onOff=b=>b?'あり':'なし';
const summaryValues=s=>[['人数',seatLabel(s)],['対局',lengthLabels[s.length]],['持ち時間',limitLabel(s)],['CPU',plusDifficultyName(s.cpuDifficulty)]];
const ruleValues=s=>[...summaryValues(s),['同時ロン',s.multi?'全員ロン':'頭ハネ（1人）'],['フリテン',onOff(s.furiten)],['和了役',s.requireYaku?'必須（標準）':'不要（練習）'],['親倍率',s.dealerBonus?'あり（1.5倍）':'なし'],['本場加点',onOff(s.honbaBonus)]];
const summaryMarkup=s=>'<div class="plus-lobby-summary-grid">'+summaryValues(s).map(([k,v])=>'<span><small>'+k+'</small><b>'+esc(v)+'</b></span>').join('')+'</div>';
function currentDraft(){
 const base=roomSettings(g.settings),humans=g.players.filter(p=>!p.cpu).length;
 if(!isHost()){hostDraft=null;hostDraftInitialized=false;return base}
 if(!hostDraftInitialized){
  // The first entry keeps the player's existing CPU-mode preferences as in
  // the previous lobby; a reloaded established room uses its server settings.
  let seen=false;try{seen=sessionStorage.getItem(selectionStore+'.entered')==='1';sessionStorage.setItem(selectionStore+'.entered','1')}catch{}
  hostDraft=seen?base:roomSettings({...base,...localDefaults,seats:Math.max(humans,localDefaults.count)});
  hostDraftInitialized=true;
 }
 if(pendingSettings)return roomSettings(pendingSettings.settings);
 hostDraft=hostDraft||base;hostDraft.seats=Math.max(2,humans,Math.min(4,hostDraft.seats));
 if(onlinePickMode==='auto'){hostDraft.picks=autoForSeats(hostDraft.seats)}
 else if(validPicks(onlineSelection)){hostDraft.picks=onlineSelection.slice()}
 return hostDraft;
}
function lobbyPlayer(p,edit=false){
 const mine=p.id===session.id,member=room.members.find(m=>m.id===p.id),status=p.cpu?'CPU':member?.connected?'接続中':'再接続待ち',badge=mine?'あなた':p.cpu?'CPU':p.id===room.hostId?'ホスト':'参加者';
 const content='<span class="plus-lobby-badge">'+badge+'</span>'+avatar(p.avatar)+'<strong>'+esc(NAMES[p.avatar])+'</strong><small class="plus-lobby-player-name" title="'+esc(p.name)+'">'+esc(p.name)+'</small><small class="plus-lobby-player-status">'+status+'</small>'+(edit?'<span class="plus-lobby-edit-caption">キャラ変更 ›</span>':'');
 const cls='plus-lobby-player'+(mine?' is-mine':'')+(edit?' is-editable':'');
 return edit?'<button type="button" class="'+cls+'" data-plus-avatar="'+esc(p.id)+'" aria-label="自分のキャラクターを変更">'+content+'</button>':'<article class="'+cls+'">'+content+'</article>';
}
function lobbyHeader(title='ボド雀DX オンライン'){return '<div class="plus-lobby-heading"><h2>'+title+'</h2><small>ルーム '+esc(session.code)+' ・ '+(isHost()?'ホスト':'参加者')+'</small></div>'}
function lobbyNote(s,dirty=false){return esc(notice||(pendingSettings?'設定を反映中…':!connected()?'再接続を待っています':isHost()?dirty?'開始時に設定を全員に反映します':'全員が接続したら対局開始できます':'対局設定はホストが行います')+(g?.akaProtocol&&!g?.akaReady?'　赤ドラは全員の最新版で有効。':'')+(g?.dxProtocol===2&&g?.dxReady===false?'　全員が最新版で接続すると開始できます。':''))}
function setup(){
 if(!g||g.phase!=='setup')return;settingsOpen=false;detailSnapshot=null;pickerState=null;S=null;stopPlusDoraSlot();paintDora();clearTimers();
 const observer=observerSummary(room),host=isHost(),draft=currentDraft(),dirty=host&&!sameSettings(draft,g.settings),own=g.players.find(p=>p.id===session.id),players=[own,...g.players.filter(p=>p!==own)].filter(Boolean);
 const cards=players.map(p=>lobbyPlayer(p,connected()&&p.id===session.id)).join('');
 // Only the own-character card is a button. Other humans and CPUs are
 // displayed as information; CPU editing is grouped with host settings.
 openDialog('<div class="plus-online-setup plus-lobby-home">'+lobbyHeader()+'<section class="plus-lobby-roster"><div class="plus-lobby-section-label"><strong>プレイヤー</strong><small title="'+(observer?esc(observer.title):'')+'">'+(observer?esc(observer.label):draft.seats!==g.players.length?'人数変更は設定保存後に反映':'自分のキャラをタップして変更')+'</small></div><div class="plus-lobby-players" data-count="'+players.length+'">'+cards+'</div></section><div class="plus-lobby-bottom"><div class="plus-lobby-personal"><small>自分のボイス</small>'+(audio?.cvMarkup?.('onlineCV')||'')+'</div><button type="button" id="plus-setup-settings" class="plus-lobby-settings-card"><span class="plus-lobby-settings-title"><strong>'+(host?'対局設定':'現在の対局設定')+'</strong><small>'+(host?(dirty?'未反映の設定あり':'ホストが設定'):'閲覧のみ')+'</small><b>'+(host?'詳細設定 ›':'設定を見る ›')+'</b></span>'+summaryMarkup(draft)+'</button></div><p id="plus-online-notice" class="plus-online-notice">'+lobbyNote(draft,dirty)+'</p></div><div class="plus-online-actions plus-online-footer plus-lobby-footer"><div class="plus-lobby-links"><button id="plus-setup-audio">音量</button><button id="plus-setup-rules">ルール</button><button id="plus-setup-roles">役一覧</button><button id="plus-setup-inventory">牌一覧</button></div><div class="plus-lobby-primary">'+(host?'<button id="plus-begin" class="gold">対局開始</button>':'<p class="plus-lobby-waiting">ホストの開始待ち</p>')+'<button id="plus-lobby-exit">退室</button></div></div>','plus-online-setup');
 audio?.update();
 document.querySelectorAll('[data-plus-avatar]').forEach(el=>el.onclick=()=>openAvatarPicker(el.dataset.plusAvatar));
 $('plus-setup-settings').onclick=openSettings;
 const begin=$('plus-begin');if(begin){begin.disabled=!connected()||!allConnected()||busy||!!pendingSettings||g.dxProtocol===2&&!g.dxReady;begin.onclick=()=>{const settings=roomSettings(currentDraft());if(!sameSettings(settings,g.settings)){applySettings(settings,true);return}send('begin',{aka:true,dx:true});begin.disabled=true}}
 $('plus-setup-audio').onclick=openPlusAudio;
 $('plus-setup-rules').onclick=()=>{plusReferenceBack='online-setup';openPlusReference('rules','play')};
 $('plus-setup-roles').onclick=()=>{plusReferenceBack='online-setup';openPlusReference('roles','all')};
 $('plus-setup-inventory').onclick=()=>{plusReferenceBack='online-setup';openPlusReference('inventory')};
 $('plus-lobby-exit').onclick=exitMenu;
 if(room?.roleSwap&&connected()&&!busy)mountRoleSwap(document.querySelector('.plus-lobby-section-label small'));
}
function openSettings(){
 if(!g||g.phase!=='setup')return;
 const s=currentDraft();settingsOpen=true;
 let record;try{record=sessionStorage.getItem(selectionStore)}catch{}
 detailSnapshot=isHost()?{draft:roomSettings(s),mode:onlinePickMode,selection:onlineSelection?.slice()||null,roster:onlineRosterKey,record}:null;
 renderSettings();
}
function cancelSettings(){
 if(pendingSettings)return;
 if(isHost()&&detailSnapshot){
  hostDraft=detailSnapshot.draft;onlinePickMode=detailSnapshot.mode;onlineSelection=detailSnapshot.selection;onlineRosterKey=detailSnapshot.roster;
  // A picker can persist a draft before the settings screen is saved. Restore
  // the exact pre-edit room record (or its absence), so cancel survives a reload.
  try{if(detailSnapshot.record===null)sessionStorage.removeItem(selectionStore);else if(detailSnapshot.record!==undefined)sessionStorage.setItem(selectionStore,detailSnapshot.record)}catch{}
 }
 setup();
}
function applySettings(settings,begin=false){
 if(!isHost()||!validPicks(settings.picks)||pendingSettings){if(!pendingSettings)message('牌キャラクターの背景色は重複できないよ');return false}
 if(sameSettings(settings,g.settings)){if(begin)return send('begin',{aka:true,dx:true});setup();return true}
 if(!send('settings',{settings}))return false;
 pendingSettings={settings,begin};hostDraft=settings;message('設定を反映中…');
 for(const id of ['plus-apply','plus-detail-back','plus-begin'])if($(id))$(id).disabled=true;
 return true;
}
function finishSettingsAck(v){
 if(!pendingSettings||!isHost()||!sameSettings(pendingSettings.settings,v.settings))return false;
 const {begin}=pendingSettings;pendingSettings=null;hostDraft=roomSettings(v.settings);
 if(onlinePickMode==='auto'){
  // A growing roster can create CPUs whose avatars did not exist when the
  // host selected the draft. Re-evaluate only after the authoritative resize.
  const updated=autoForSeats(v.settings.seats);
  if(updated.some((a,i)=>a!==v.settings.picks[i])){
   hostDraft.picks=updated;
   if(applySettings(roomSettings(hostDraft),begin))return true;
   // If the correction could not be sent, never start with stale picks.
   setup();message('牌キャラクターを再選出しました。再接続後に保存してね');return true
  }
 }
 detailSnapshot=null;settingsOpen=false;setup();
 if(begin&&allConnected()&&connected()&&!(g.dxProtocol===2&&!g.dxReady)){send('begin',{aka:true,dx:true});if($('plus-begin'))$('plus-begin').disabled=true;return true}
 if(begin)message('全員の接続後に開始してね');
 return false
}
function renderSettings(){
 if(!g||g.phase!=='setup')return;
 const host=isHost(),s=currentDraft(),humans=g.players.filter(p=>!p.cpu).length,disabled=!connected()||!!pendingSettings?'disabled':'',prior=$('panel').dataset.view==='plus-online-detail'?$('plus-detail-body')?.scrollTop||0:0;
 settingsOpen=true;
 const opts=(options,val)=>options.map(([v,t])=>'<option value="'+v+'" '+(String(v)===String(val)?'selected':'')+'>'+esc(t)+'</option>').join('');
 const field=(id,label,values,value)=>'<label>'+label+'<select id="'+id+'" '+disabled+'>'+opts(values,value)+'</select></label>';
 const fields=host?'<div class="plus-online-fields">'+field('plus-seats','対戦人数',Array.from({length:5-Math.max(2,humans)},(_,k)=>{const n=Math.max(2,humans)+k;return [n,n+'人'+(n>humans?'（CPU'+(n-humans)+'人）':'')]}),s.seats)+field('plus-length','対局',lengthLabels.map((n,i)=>[i,n.split("（")[0]]),s.length)+field('plus-multi','同時ロン',[[true,'全員ロン'],[false,'頭ハネ']],s.multi)+field('plus-limit','持ち時間＋予備',[5,10,15,30,60,300].map(v=>[v,v+'秒＋'+(v<60?20:0)+'秒']),s.limit)+field('plus-furiten','フリテン',[[false,'なし'],[true,'あり']],s.furiten)+field('plus-yaku','和了役',[[false,'不要'],[true,'必須']],s.requireYaku)+field('plus-cpu','CPU難易度',plusDifficultyChoices,s.cpuDifficulty)+field('plus-dealer-bonus','親の得点倍率',[[false,'なし'],[true,'あり（1.5倍）']],s.dealerBonus)+field('plus-honba-bonus','本場の追加点',[[false,'なし'],[true,'あり']],s.honbaBonus)+'</div>':'<dl class="plus-lobby-readonly">'+ruleValues(s).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
 const tileContents=(a,i)=>avatar(a)+'<span><small>'+PICK_LABELS[i]+'</small><strong>'+esc(NAMES[a])+'</strong></span>';
 const tileCards=s.picks.map((a,i)=>host?'<button type="button" class="plus-online-tile-card" data-plus-pick="'+i+'" data-avatar="'+a+'" aria-label="牌キャラクター '+PICK_LABELS[i]+' '+esc(NAMES[a])+'" '+disabled+'>'+tileContents(a,i)+'</button>':'<article class="plus-online-tile-card">'+tileContents(a,i)+'</article>').join('');
 const cpuCards=host?g.players.filter(p=>p.cpu).map(p=>'<button type="button" class="plus-lobby-cpu-edit" data-setup-cpu="'+esc(p.id)+'" '+disabled+'>'+avatar(p.avatar)+'<span><small>'+esc(p.name)+'</small><strong>'+esc(NAMES[p.avatar])+'</strong></span><small>変更 ›</small></button>').join(''):'';
 openDialog('<div class="plus-detail-heading"><h2>'+(host?'対局の詳細設定':'現在の設定')+'</h2><small>'+(host?'ホストのみ変更できます':'ホストが設定します。閲覧のみ')+'</small><button id="plus-detail-back" '+(pendingSettings?'disabled':'')+'>'+(host?'キャンセル':'戻る')+'</button></div><div class="plus-lobby-detail-body" id="plus-detail-body"><section><div class="plus-lobby-section-label" style="margin-bottom:4px"><h3 style="margin:0">対局ルール</h3>'+(host?'<button type="button" id="plus-reset-settings" style="margin:0;min-height:28px;padding:3px 7px;font-size:12px" '+disabled+'>デフォルトに戻す</button>':'')+'</div>'+fields+'</section><section><div class="plus-lobby-section-label"><h3>使用する牌キャラクター</h3>'+(host?'<small id="plus-pick-mode">'+(onlinePickMode==='auto'?'自動選出':'手動選出')+'</small><button id="plus-pick-random" '+disabled+'>自動ランダム</button>':'')+'</div><div class="plus-online-picks">'+tileCards+'</div></section>'+(cpuCards?'<section><h3>CPUキャラクター <small>変更はすぐに反映</small></h3><div class="plus-lobby-cpu-grid">'+cpuCards+'</div></section>':'')+'</div><div class="plus-lobby-detail-footer"><p id="plus-online-notice">'+esc(notice||(host?'保存すると全員に反映されます':'ホストの設定が全員に共有されます'))+'</p>'+(host?'<button id="plus-apply" class="gold" '+disabled+'>設定を保存</button>':'')+'</div>','plus-online-detail');
 $('plus-detail-body').scrollTop=prior;
 $('plus-detail-back').onclick=cancelSettings;
 if(!host)return;
 const read=()=>({seats:+$('plus-seats').value,length:+$('plus-length').value,multi:$('plus-multi').value==='true',limit:+$('plus-limit').value,furiten:$('plus-furiten').value==='true',requireYaku:$('plus-yaku').value==='true',cpuDifficulty:$('plus-cpu').value,dealerBonus:$('plus-dealer-bonus').value==='true',honbaBonus:$('plus-honba-bonus').value==='true',picks:[...document.querySelectorAll('[data-plus-pick]')].map(el=>+el.dataset.avatar)});
 const save=()=>{hostDraft=read()};
 const syncPickUI=ids=>{document.querySelectorAll('[data-plus-pick]').forEach((el,i)=>{el.dataset.avatar=ids[i];el.innerHTML=tileContents(ids[i],i);el.setAttribute('aria-label','牌キャラクター '+PICK_LABELS[i]+' '+NAMES[ids[i]])});$('plus-pick-mode').textContent=onlinePickMode==='auto'?'自動選出':'手動選出'};
 document.querySelectorAll('[data-plus-pick]').forEach(el=>el.onclick=()=>{save();openTilePicker(+el.dataset.plusPick)});
 document.querySelectorAll('[data-setup-cpu]').forEach(el=>el.onclick=()=>{save();openAvatarPicker(el.dataset.setupCpu)});
 $('plus-seats').onchange=()=>{if(onlinePickMode==='auto')syncPickUI(autoForSeats(+$('plus-seats').value));save()};
 $('plus-pick-random').onclick=()=>{onlinePickMode='auto';syncPickUI(autoForSeats(+$('plus-seats').value,true));save()};
 for(const id of ['plus-length','plus-multi','plus-limit','plus-furiten','plus-yaku','plus-cpu','plus-dealer-bonus','plus-honba-bonus'])$(id).onchange=save;
 $('plus-reset-settings').onclick=()=>{
  if(g?.phase!=='setup'||!isHost()||!settingsOpen||!connected()||busy||pendingSettings)return;
  onlinePickMode='auto';
  hostDraft=roomSettings({...matchDefaults,seats:matchDefaults.count,picks:autoForSeats(matchDefaults.count,true)});
  renderSettings();
 };
 $('plus-apply').onclick=()=>{save();applySettings(roomSettings(hostDraft))};
}
window.plusOnlineRuleSettings=()=>g?.phase==='setup'?(isHost()?hostDraft||g.settings:g.settings):g?.settings;
window.plusOnlineInventoryPicks=()=>g?.phase==='setup'?(isHost()?hostDraft?.picks||g.settings.picks:g.settings.picks):null;
window.plusOnlineScoreRules=()=>g?.phase==='setup'?14:g?.scoreRules??14;
let pendingCV=null;
window.plusOnlineCVChanged=cv=>{
 if(spectating||!g||!connected()||g.phase!=='setup'&&g.cvProtocol!==1)return;
 const mine=g.players.find(p=>p.id===session.id),needsAka=g.phase==='setup'&&mine?.akaReady!==true||g.dxProtocol===2&&mine?.dxReady!==true;
 if(pendingCV===cv||pendingCV===null&&mine?.cv===cv&&!needsAka)return;
 if(send('cv',{cv,aka:true,dx:true},false))pendingCV=cv;
};
function syncOnlineVoices(v){
 const me=spectating?BodojanSpectatorBoard.index(v,viewId):v.players.findIndex(p=>p.id===session.id),n=v.players.length;
 if(me>=0)window.plusOnlineVoices=Array.from({length:n},(_,j)=>v.players[(j+me)%n].cv);
}
function mapState(v){
 const n=v.players.length,me=spectating?BodojanSpectatorBoard.index(v,viewId):v.players.findIndex(p=>p.id===session.id);if(me<0)return null;
 const local=i=>i===null||i===undefined?null:(i-me+n)%n,order=Array.from({length:n},(_,j)=>(j+me)%n);
 const players=order.map((i,j)=>{const p={...v.players[i],...(v.akaTiles?.players[i]||{})};return {name:p.name,score:p.score,hand:j===0?p.hand.slice():Array(p.count).fill(null),melds:p.melds.map(m=>m.slice()),meldSources:p.meldSources.map(local),meldKinds:p.meldKinds||p.melds.map(m=>m.length===4?'minkan':sequence(m)?'chi':'pon'),meldCalled:p.meldCalled||[],rinshan:!!p.rinshan,doubleReach:!!p.doubleReach,firstWin:p.firstWin??null,river:p.river.map(x=>({...x})),reach:p.reach,ippatsu:!!p.ippatsu,drawn:j===0?p.drawnTile:p.drawn?0:null,furitenPassed:j===0&&!!p.furitenPassed}});
 const rawLast=v.akaTiles?.last||v.last,last=rawLast?{from:local(rawLast.from),t:rawLast.t,rinshan:!!rawLast.rinshan,chankan:!!rawLast.chankan,item:rawLast.chankan?{t:rawLast.t,reach:false,called:false}:players[local(rawLast.from)].river[rawLast.index]}:null;
 const phase=v.phase==='opening'?'dealing':v.phase==='resolve'||v.phase==='ron'||v.phase==='pon'?(v.myOffer?'decision':'react'):v.phase;
 avatarIds=order.map(i=>v.players[i].avatar);window.plusOnlineVoices=order.map(i=>v.players[i].cv);
 activeTileTypes=TILE_TYPES;activeScoreRules=v.scoreRules??13;
 if(JSON.stringify(picks)!==JSON.stringify(v.settings.picks)){picks=v.settings.picks.slice();syncPlusArts();$('dora-hud').dataset.dora=''}
 const plan=v.plan?{...v.plan,dealer:local(v.plan.dealer),finalPot:v.plan.finalPot?{...v.plan.finalPot,i:local(v.plan.finalPot.i)}:null}:null;
 return {players,n,scoreRules:v.scoreRules??13,myKans:v.myKans||[],hadCall:v.hadCall===true,kanCount:v.kanCount||0,lastCall:v.lastCall?{...v.lastCall,seat:local(v.lastCall.seat)}:null,negativeBust:v.negativeBust===true,deck:Array(v.wallCount).fill(null),dora:v.akaTiles?.dora??v.dora,doraIndicator:v.doraIndicator,doras:v.doras||[v.akaTiles?.dora??v.dora],doraIndicators:v.doraIndicators||[v.doraIndicator],round:v.round,pot:v.pot,dealer:local(v.dealer),turn:local(v.turn),length:v.settings.length,multi:v.settings.multi,furiten:v.settings.furiten,requireYaku:v.settings.requireYaku===true,cpuDifficulty:v.settings.cpuDifficulty||'normal',dealerBonus:v.settings.dealerBonus===true,honbaBonus:v.settings.honbaBonus===true,limit:v.settings.limit,honba:v.honba,phase,last,declare:false,pending:v.myOffer?{kind:v.myOffer,options:v.myCalls||[]}:null,results:v.results.map((r,j)=>({...r,...(v.akaTiles?.results[j]||{}),i:local(r.i)})),before:order.map(i=>v.before[i]),plan,tenpai:v.tenpai.map(local),winFrom:local(v.winFrom),winWord:v.winWord,dealStep:v.phase==='opening'?0:WIN_SIZE}
}
function onlineClockCue(view,c){
 if(!view?.myClock)return;
 const key=view.serial+':'+view.stamp+':'+view.myClock.start;
 if(onlineClockCueState?.key!==key)onlineClockCueState={key,seen:new Set()};
 plusClockCue(onlineClockCueState,c)
}
function updateClock(){
 if(clockTimer!==null)return;
 const tick=()=>{if(!connected()||!g?.myClock){clockRun=null;showBoardClock();return}const c=g.myClock;clockRun={start:c.start-offset,reserve:c.reserve,limit:g.settings.limit*1000};const parts=clockParts();showBoardClock(parts);onlineClockCue(g,parts)};
 tick();clockTimer=setInterval(tick,100);
}
function opening(v,live){
 let prev=-1,prevPhase=null;
 const tick=()=>{
  if(g?.phase!=='opening'||!S){clearInterval(openingTimer);openingTimer=null;return}
  const elapsed=Math.max(0,Date.now()+offset-v.phaseStart),duration=(v.deadline??v.phaseStart+4000)-v.phaseStart,dealAt=Math.min(1150,Math.max(160,duration-((WIN_SIZE-1)*110+210+450+1000))),sortAt=dealAt+(WIN_SIZE-1)*110+210,readyAt=sortAt+450,step=Math.max(0,Math.min(WIN_SIZE,Math.floor((elapsed-dealAt)/110)+1)),phase=elapsed>=readyAt?'ready':elapsed>=sortAt?'sorting':'dealing';
  if(prev===step&&prevPhase===phase)return;
  // Only newly displayed tiles get a matching hit, never replay past sounds
  // or burst multiple effects after a throttled frame / reconnect.
  if(live&&prev>=0&&step>prev&&elapsed<sortAt)audio?.play('deal',Math.min(8,step-1));
  if(live&&prevPhase==='dealing'&&phase==='sorting')audio?.play('sort');
  const full=prev<0||phase!==prevPhase;
  const first=prev;prev=step;prevPhase=phase;S.phase=phase;S.dealStep=step;
  if(full)render();else if(step>first){if(first===0)paintDora();for(let j=first;j<step;j++)revealDealIndex(j);patchText($('wall'),visibleWallCount())}
  if(step>0&&phase!=='ready'){
   const slotElapsed=Math.max(0,elapsed-dealAt),freshDeal=live&&first<=0;
   // A slow initial render can skip several deal frames. On a live opening,
   // show the remainder that actually fits before ready; a reconnect never
   // replays a missed cue or extends the authoritative timeline.
   if(slotElapsed<PLUS_DORA_SLOT_MS||freshDeal)startPlusDoraSlot('online:'+v.serial+':'+v.phaseStart,freshDeal?Math.min(slotElapsed,Math.max(0,PLUS_DORA_SLOT_MS-Math.max(1,readyAt-elapsed))):slotElapsed,freshDeal);
  }
  if(first<0&&elapsed<dealAt)showPlusRoundBanner(dealAt,elapsed);
  if(elapsed>=dealAt)$('round-banner').classList.add('hide');
  if(phase==='ready'&&(elapsed<duration||live)){
   // A slow screen can reach the ready frame late. Never replay on a stale
   // reconnect, and never hold the authoritative turn for the animation.
   const span=Math.max(400,duration-readyAt),offsetMs=Math.min(Math.max(0,elapsed-readyAt),Math.max(0,span-400));
   plusFlash('対局開始',null,live&&elapsed<duration+250);const f=$('flash');f.style.setProperty('--online-opening-duration',span+'ms');f.style.setProperty('--online-opening-offset',(-offsetMs)+'ms');f.classList.add('onlineopeningfx')
  }
 };
 tick();openingTimer=setInterval(tick,100);
}
const localFinal=showPlusFinalResult;
function presentResult(v,live){
 const key=v.serial+':'+v.stamp;
 if(resultKey===key&&!resync)return;
 resultKey=key;closeDialog();S.detailRevealKey='online:'+key+':'+v.phaseStart;S.detailRevealLive=live;winHandsRevealed=false;clearRonBeam();clearFlash();
 $('table').classList.remove('revealing','winhold');
 // The server owns the scores and next-round permission. The UI follows the
 // same elapsed timeline as CPU, resuming at the correct stage on reconnect.
 presentPlusResult(Math.max(0,v.serverNow-v.phaseStart),live);
}
function autoDecision(){if(spectating||!autoWin||busy||!connected()||!g||!S)return;if(g.myOffer==='ron')send('ron',{accept:true});else if(g.phase==='turn'&&S.turn===0&&getMode()==='tsumo')send('tsumo')}
function mountRoleSwap(anchor,kind='label'){BodojanSpectatorBoard.mountSwap(room,session.id,data=>{if(!connected()||busy)return;socket.send(JSON.stringify(data))},anchor,kind)}
function receive(nextRoom,cvOnly=false){
 if(returning)return;
 if(leaving){if(nextRoom?.code===session.code&&(nextRoom.phase!=='bodojan'||!nextRoom.bodojan))endedWhileLeaving=true;return}
 if(nextRoom?.code!==session.code)return;room=nextRoom;
 if(room.gameId!=='bodojan-dx'||room.phase!=='bodojan'||!room.bodojan){goLobby();return}
 if(g&&(room.bodojan.spectator===true)!==spectating){goLobby(false,'role-swap');return}
 if(room.bodojan.spectator===true){if(!BodojanSpectatorBoard.allowed(room,session.id)){goLobby();return}spectating=true;viewId=room.bodojan.players[BodojanSpectatorBoard.index(room.bodojan,viewId)].id;document.body.classList.add('spectator-board')}else if(params.get('spectator')==='1'||spectating){goLobby(false,'role-swap');return}
 // Same-stamp membership broadcasts must not change a selected tile or timer.
 paintConnectionStatus();
 const v=room.bodojan;
 if(![1,2].includes(v.dxRules)||v.tileTypes!==34||![13,14].includes(v.scoreRules)||!validPicks(v.settings?.picks)){openDialog('<h2>ボド雀DXに接続できません</h2><p>最新版のルームが必要です。</p><button id="plus-return-lobby">ロビーへ</button>','plus-connect');$('plus-return-lobby').onclick=()=>goLobby();message('対応バージョンを確認してね');return}
 const prev=g,changed=!prev||prev.stamp!==v.stamp||prev.phase!==v.phase||prev.myOffer!==v.myOffer||resync,wasResync=resync;
 g=v;offset=v.serverNow-Date.now();
 if(v.players.find(p=>p.id===session.id)?.cv===pendingCV)pendingCV=null;
 syncOnlineVoices(v);
 if(!changed&&cvOnly&&v.phase!=='setup')return;
 if(!cvOnly||changed){busy=false;message('')}
 if(wasResync||!prev){const own=window.bodojanAudioSettings?.()?.cv;if(own&&v.phase!=='setup')window.plusOnlineCVChanged(own)}
 if(v.phase!=='result')akaSentResult=false;else if((v.akaProtocol&&v.players.find(p=>p.id===session.id)?.akaReady===false||v.dxProtocol===2&&v.players.find(p=>p.id===session.id)?.dxReady!==true)&&!akaSentResult){akaSentResult=true;send('aka-ready',{dx:true},false)}
 if(!wasResync&&prev?.myClock&&prev.stamp!==v.stamp&&v.phaseStart>=prev.myClock.deadline&&v.serverNow-prev.myClock.deadline<=700)onlineClockCue(prev,{expired:true});
 if(v.phase==='setup'){
  if(finishSettingsAck(v)){resync=false;return}
  if(!isHost()&&pendingSettings)pendingSettings=null;
  if(!cvSent||wasResync){cvSent=true;const cv=window.bodojanAudioSettings?.()?.cv;if(cv)window.plusOnlineCVChanged(cv)}if($('panel').dataset.view==='plus-online-picker'&&pickerState){if(pickerState.kind==='avatar')openAvatarPicker(pickerState.id);else openTilePicker(pickerState.slot)}else if($('panel').dataset.view==='plus-online-detail'&&settingsOpen)renderSettings();else if(!prev||prev.phase!=='setup'||wasResync||['plus-online-setup','plus-connect'].includes($('panel').dataset.view))setup();warmOpeningCandidates();window.syncBodojanBGM?.();resync=false;return}
 if(!changed){updateClock();if(v.phase==='result')updateResultButtons();return}
 clearTimers();serial++;const before=S;S=mapState(v);if(!S){goLobby();return}selected=-1;waitHold=null;if(!prev||prev.serial!==v.serial||before?.players[0]?.hand.join(",")!==S.players[0].hand.join(","))inspectIndex=-1;if(!prev||prev.serial!==v.serial||!S.players[0].hand.includes(inspectedTile)&&!S.players[0].melds.flat().includes(inspectedTile))inspectedTile=inspectIndex=-1;tsumoSkipped=false;reachSkipped=false;waitShown=false;resetCallSelection();
 const ownDecision=!spectating&&(!!v.myOffer&&!prev?.myOffer||v.phase==='turn'&&S.turn===0&&(prev?.phase!=='turn'||prev?.turn!==v.turn));
 if(v.phase!=='result'){if(!dialogPaused||!BodojanDialogs.keepOnlineDialog($('panel').dataset.view,{sameRound:prev?.serial===v.serial,ownDecision,resync:wasResync})||v.phase==='opening')closeDialog();clearFlash();clearRonBeam();document.querySelectorAll('#plane .win-tile').forEach(el=>el.classList.remove('win-tile'));winHandsRevealed=false;$('table').classList.remove('revealing','winhold');resultKey=''}
 if(v.phase!=='opening'&&(prev?.phase==='opening'||wasResync||prev?.serial!==v.serial))stopPlusDoraSlot();
 if(v.phase==='result'){if(wasResync)resultKey='';presentResult(v,!!prev&&!wasResync&&prev.phase!=='result');resync=false;return}
 resync=false;syncViewportVars();
 if(v.phase==='opening'){
  warmOpeningCandidates();opening(v,!!prev&&!wasResync)
 }else{$('round-banner').classList.add('hide');render();
 if(v.phase==='call'&&prev?.phase!=='call'){const kind=S.lastCall?.kind||'pon';plusFlash(kind==='pon'?'ポン！':kind==='chi'?'チー！':'カン！',S.turn,!wasResync);}
 else if(v.phase==='resolve'&&S.last&&prev?.stamp!==v.stamp){if(!wasResync&&prev?.serial===v.serial&&v.players[v.last.from].river.length===(prev.players[v.last.from]?.river.length??0)+1)playPlusDiscardCue(S.last.t,S.last.from,S.last.item?.reach);if(S.last.item?.reach)plusFlash('リーチ！',S.last.from,!wasResync)}
 else if(v.phase==='turn'&&(prev?.phase==='draw'||prev?.phase==='call'&&S.players[S.turn].rinshan)&&prev.serial===v.serial&&!wasResync){audio?.play('draw');pulsePlusDraw()}}
 updateClock();autoDecision();
}
function connect(){
 if(leaving||returning)return;
 stopSocket();cvSent=false;akaSentResult=false;message('接続中…');
 const ws=new WebSocket(base.replace(/^http/,'ws')+'/api/rooms/'+session.code+'/ws?token='+encodeURIComponent(session.token));socket=ws;
 ws.onopen=()=>{if(socket===ws){retry=0;message('接続確認中…')}};
 ws.onmessage=e=>{if(socket!==ws)return;let m;try{m=JSON.parse(e.data)}catch{return}if(m.type==='room'||m.type==='welcome')receive(m.room,m.cvOnly===true);else if(m.type==='left')goLobby(true);else if(m.type==='error'){pendingCV=null;busy=false;pendingSettings=null;message(m.error||'操作を確認してね');if(g?.phase==='setup'){if(settingsOpen)renderSettings();else setup()}else if(S&&S.phase!=='result')render();else if(S?.phase==='result')updateResultButtons()}};
 ws.onclose=e=>{if(socket!==ws||returning)return;if(e.code===4004){if(leaving){endedWhileLeaving=true;return}goLobby();return}if([4000,4002,4003].includes(e.code)){goLobby(true);return}if(leaving)return;socket=null;busy=false;pendingCV=null;pendingSettings=null;resync=true;BodojanDialogs.safeOnlineCleanup([()=>BodojanResultDetail.cancel?.($('panel')),()=>clearTimers(),()=>audio?.stop(),()=>window.syncBodojanBGM?.()]);if(e.code===4001){openDialog('<h2>別の画面で接続中</h2><button id="plus-reconnect">この画面で再接続</button><button id="plus-return-lobby">ロビーへ</button>','plus-connect');$('plus-reconnect').onclick=connect;$('plus-return-lobby').onclick=()=>goLobby();return}message('再接続中…');updateResultButtons();retryTimer=setTimeout(connect,Math.min(12000,1500*2**Math.min(retry++,3)))};
 ws.onerror=()=>{};
}
let exitPrevious='';
function exitMenu(){
 const view=$('panel').dataset.view;
 if(!['plus-online-exit','online-exit-confirm','plus-reference','plus-audio'].includes(view))exitPrevious=view;
 openDialog(BodojanDialogs.onlineMenu({host:isHost(),setup:g?.phase==='setup',notice,statusId:'plus-online-notice',ruleNote:'和了役：'+(g?.settings?.requireYaku?'必須':'不要')+' ・ CPU '+plusDifficultyName(g?.settings?.cpuDifficulty)+' ・ 親倍率'+(g?.settings?.dealerBonus?'あり':'なし')+' ・ 本場加点'+(g?.settings?.honbaBonus?'あり':'なし')}),'plus-online-exit');
 $('series-online-back').onclick=()=>{if(leaving)return;if(g?.phase==='setup')setup();else if(g?.phase==='result'){if(exitPrevious==='end')showPlusFinalResult();else if(exitPrevious==='score')showPlusScoreResult();else showResult()}else closeDialog()};
 $('series-online-audio').onclick=openPlusAudio;$('series-online-rules').onclick=()=>{plusReferenceBack='settings';openPlusReference('rules','play')};
 $('series-online-roles').onclick=()=>{plusReferenceBack='settings';openPlusReference('roles','all')};$('series-online-inventory').onclick=()=>{plusReferenceBack='settings';openPlusReference('inventory')};$('series-online-theme').onclick=()=>{plusReferenceBack='settings';openPlusReference('themes')};
 if($('series-online-stop'))$('series-online-stop').onclick=()=>confirmOnlineExit('stop');
 $('series-online-leave').onclick=()=>confirmOnlineExit('leave');
}
function confirmOnlineExit(mode){
 if(leaving||mode==='stop'&&(!isHost()||g?.phase==='setup'))return;
 openDialog(BodojanDialogs.exitMarkup(mode),'online-exit-confirm');
 BodojanDialogs.bindExit($('panel'),()=>exit(mode),exitMenu)
}
async function exit(mode){if(leaving)return;leaving=true;BodojanDialogs.exitStatus($('panel'),'確認中…',true);
 try{await BodojanDialogs.requestOnlineExit(base,session,mode);goLobby(mode==='leave')}
 catch(e){if(returning)return;if(e.status===401||e.status===404){goLobby(true);return}if(endedWhileLeaving){goLobby(false);return}leaving=false;message(e.name==='AbortError'?'通信が遅れています。再度試してね':e.message||'通信エラー');BodojanDialogs.exitStatus($('panel'),notice,false);connect()}
}
function updateResultButtons(){
 if(g?.phase!=='result')return;
 const score=$('scorenext'),again=$('rematch');
 const ready=connected()&&allConnected()&&!busy&&Date.now()+offset>=(g.resultReadyAt||0);
 if(score){
  const done=score.dataset.ready==='1';
  // Everyone may see the final leaderboard. Only the host can advance
  // the authoritative round or start a rematch after the animation.
  score.disabled=!done||(!g.plan.finished&&(!ready||!isHost()));
  score.textContent=g.plan.finished?'最終結果':!isHost()?'ホストの進行待ち':!allConnected()?'全員の再接続待ち':'次の局へ'
 }
 if(again){
  again.disabled=!isHost()||!ready||g.dxProtocol===2&&!g.dxReady;
  again.textContent=!isHost()?'ホストの再戦待ち':!connected()?'再接続待ち':!allConnected()?'全員の接続待ち':g.dxProtocol===2&&!g.dxReady?'全員の最新版を待機':busy?'再戦準備中…':'もう一度対局';const note=$('plus-final-rematch-note'),offline=(room?.members||[]).filter(m=>!m.connected);if(note)note.textContent=offline.length?'再接続を待っています：'+offline.map(m=>g.players.find(p=>p.id===m.id)?.name||m.name||'参加者').join('、'):''
 }
}
plusScoreReady=()=>{updateResultButtons();if(room?.roleSwap&&connected())mountRoleSwap($('scorenext'),'score')};
nextPlusRound=()=>{
 if(g?.phase!=='result'||$('scorenext')?.disabled)return;
 if(g.plan.finished){showPlusFinalResult();return}
 if(isHost()&&send('next'))updateResultButtons()
};
showPlusFinalResult=()=>{
 if(g?.phase!=='result'||!g.plan.finished)return;
 localFinal({rematch:()=>{const again=$('rematch');if(g?.phase==='result'&&g.plan.finished&&!leaving&&isHost()&&again&&!again.disabled&&send('rematch',{aka:true,dx:true}))updateResultButtons()},exit:exitMenu});
 updateResultButtons()
};
const localCan=canDiscard,localAct=act,localMode=getMode,localRender=render;
getMode=()=>spectating?'':localMode();
function selectPerspective(id){
 if(!spectating||!g||!g.players.some(p=>p.id===id)||id===viewId||['opening','result','end','setup'].includes(g.phase))return;
 viewId=id;serial++;selected=-1;inspectIndex=inspectedTile=-1;waitHold=null;waitShown=false;S=mapState(g);clearFlash();clearRonBeam();render();
}
render=()=>{localRender();if(spectating&&g&&S)BodojanSpectatorBoard.paint(g,viewId,selectPerspective)};

canDiscard=(i,mode)=>!spectating&&connected()&&!busy&&localCan(i,mode);
humanDiscard=i=>send('discard',{index:i,reach:!!S?.declare});
decision=(yes,option=null)=>{if(!g?.myOffer)return;if(g.myOffer==='pon'&&g.scoreRules>=14){if(yes&&option)send('call',{kind:option.kind,tiles:option.tiles});else if(!yes)send('call',{accept:false});else if(g.myCalls?.some(o=>o.kind==='pon'))send('call',{kind:'pon',tiles:g.myCalls.find(o=>o.kind==='pon').tiles});}else send(g.myOffer,{accept:!!yes})};
performSelfKan=o=>send('kan',{kind:o.kind,tile:o.tile});
finishWin=()=>send('tsumo');
act=a=>{if(!spectating&&connected()&&!busy)localAct(a)};
toggleAuto=()=>{if(spectating)return;autoWin=!autoWin;if(S)render();autoDecision()};
syncClock=()=>updateClock();
expireTurn=()=>{}; // deadlines are authoritative on the server
goHome=exitMenu;openGameSettings=exitMenu;const closeLocalReference=closePlusReference;closePlusReference=()=>{if(plusReferenceBack==='online-setup'&&!(plusRefPage==='roles'&&plusRefRoleFromRules)&&!(plusRefPage==='inventory'&&plusRefInventoryFromRules)){plusRefPage='';plusRefRoleFromRules=false;plusRefInventoryFromRules=false;plusReferenceBack='game';setup()}else closeLocalReference()};confirmExit=exitMenu;closePlusAudio=()=>{audio?.stopPreview();if(g?.phase==='setup')setup();else exitMenu()};
const localSEEnabled=window.bodojanSEEnabled;window.bodojanSEEnabled=()=>localSEEnabled?.()!==false&&connected()&&!leaving;
window.bodojanBGMState=()=>({classic:true,plus:true,phase:g?.phase==='setup'?'setup':['react','call'].includes(S?.phase)?'resolve':S?.phase==='decision'?'ron':S?.phase??null,reach:!!S?.players.some(p=>p.reach),connected:connected(),preview:false});
openDialog('<h2>ボド雀DX オンライン</h2><p>対戦ルームに接続中…</p><button id="plus-return-lobby">ロビーへ</button>','plus-connect');document.body.classList.remove('plus-booting');$('plus-return-lobby').onclick=()=>goLobby();connect();
})();
