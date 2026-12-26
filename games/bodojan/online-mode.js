/* ボド雀 ONLINE — the existing CPU renderer, with server-owned game state.
 * No wall tiles or other unrevealed hands are ever downloaded. */
(()=>{
'use strict';
const params=new URLSearchParams(location.search);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Render the same lobby for real rooms and the local layout-only preview.
function renderOnlineLobby(g,room,session,isConnected,notice=''){
 const host=room.hostId===session.id,all=room.members.every(m=>m.connected);
 const cards=g.players.map((p,i)=>{let member=room.members.find(m=>m.id===p.id),editable=p.id===session.id||host&&p.cpu;return '<'+(editable?'button type="button" onclick="bodoOpenAvatar('+i+')" aria-label="'+(p.cpu?esc(p.name):'自分')+'のキャラ変更"':'div')+' class="online-player'+(editable?' avatar-editable':'')+'">'+avatar(p.avatar)+'<div style="min-width:0;display:grid;text-align:left"><strong>'+esc(p.name)+(p.id===session.id?'（自分）':'')+'</strong><small>'+characterSpan(p.avatar)+(p.id===room.hostId?' / ホスト':'')+(p.cpu?' / CPU':member?.connected?'':' / 接続待ち')+'</small>'+(editable?'<small class="avatar-change-label">変更</small>':'')+'</div></'+(editable?'button':'div')+'>'});
 const selfIndex=g.players.findIndex(p=>p.id===session.id),playerCards=cards.filter((_,i)=>i!==selfIndex).join('');
 const options=(values,current)=>values.map(([v,label])=>'<option value="'+v+'" '+(String(v)===String(current)?'selected':'')+'>'+label+'</option>').join('');
 const disable=host&&isConnected?'':'disabled';
 const humans=g.players.filter(p=>!p.cpu).length;
 const seatOptions=Array.from({length:5-humans},(_,k)=>{const total=humans+k;return [total,total+'人'+(k?'（CPU'+k+'人）':'（CPUなし）')]});
 pop('<div class="online-setup online-lobby"><div class="online-head"><h2 class="online-title">'+gameTitleSpan()+'<small>オンライン</small></h2><div class="online-head-actions">'+seButtonMarkup()+'<button onclick="openAudioSettings(&quot;online-setup&quot;)">音量</button><button onclick="home()">退室</button></div></div><div class="online-self-row">'+(cards[selfIndex]||'')+'<div class="compact-cv"><span>CV</span>'+cvPickerMarkup('onlineCV')+'</div></div><div class="online-players">'+playerCards+'</div><div class="online-settings-card"><b>対局設定</b><div class="settings"><label class="online-seats">対戦人数<select '+disable+' onchange="bodoSettings()" id="bodo-seats">'+options(seatOptions,g.settings.seats??g.players.length)+'</select></label><label>対局<select '+disable+' onchange="bodoSettings()" id="bodo-length">'+options([[0,'1局勝負'],[1,'東風戦（親1周）'],[2,'半荘戦（親2周）']],g.settings.length)+'</select></label><label>同時ロン<select '+disable+' onchange="bodoSettings()" id="bodo-multi">'+options([[1,'全員ロン'],[0,'頭ハネ']],g.settings.multi?1:0)+'</select></label><label>持ち時間<select '+disable+' onchange="bodoSettings()" id="bodo-limit">'+options([[5,'5秒＋予備20秒'],[10,'10秒＋予備20秒'],[15,'15秒＋予備20秒'],[30,'30秒＋予備20秒'],[60,'60秒＋予備0秒'],[300,'300秒＋予備0秒']],g.settings.limit)+'</select></label><label>フリテン<select '+disable+' onchange="bodoSettings()" id="bodo-furiten">'+options([[0,'なし'],[1,'あり']],g.settings.furiten?1:0)+'</select></label><label>CPU難易度<select '+disable+' onchange="bodoSettings()" id="bodo-cpu-difficulty">'+options(CPU_DIFFICULTIES,normalizeCpuDifficulty(g.settings.cpuDifficulty))+'</select></label></div></div><div class="home-actions"><button onclick="showRoles()">役一覧</button><button onclick="showTileInventory()">牌一覧</button><button onclick="showRules()">ルール</button>'+(host?'<button class="gold" onclick="bodoBegin()" '+(all&&isConnected?'':'disabled')+'>対局開始</button>':'<button disabled>ホスト待ち</button>')+'</div><p class="online-message" id="online-message">'+esc(notice||(all?'ルーム '+session.code+' / '+g.players.length+'人対戦（人間 '+humans+'人・CPU '+(g.players.length-humans)+'人）':'全員の接続を待っています'))+'</p></div>','online-setup');
}
if(params.get('online')!=='1'){
 if(params.get('layoutTest')==='online-lobby'){
  const n=[2,3,4].includes(+params.get('players'))?+params.get('players'):4;
  const players=Array.from({length:n},(_,i)=>({id:'preview'+i,name:['プレイヤー1','プレイヤー2','プレイヤー3','プレイヤー4'][i],avatar:[0,1,11,3][i],cpu:false}));
  const viewer={id:'preview0',code:'PREVIEW2'};
  window.bodojanOnlineAudio=true;
  renderOnlineLobby({players,settings:{seats:n,length:1,multi:true,limit:30,furiten:false}},{hostId:viewer.id,members:players.map(p=>({id:p.id,connected:true}))},viewer,true);
  // This fixture can audition a CV locally, but cannot enter a room or
  // change game state. Use the identical selector and preview handler.
  document.querySelectorAll('.online-lobby button,.online-lobby select').forEach(el=>{if(!el.closest('.cv-picker'))el.disabled=true});
 }
 return;
}

const STORE='houkago-online-session-v1',base=String(window.HOUKAGO_ONLINE_API_URL||'').replace(/\/$/,'');
let session;try{session=JSON.parse(sessionStorage.getItem(STORE)||'null')}catch{}
const requested=params.get('room')||'';
const lobbyURL=code=>'../../online/'+(code?'?room='+encodeURIComponent(code):'?game=bodojan');
if(!session||!/^(?:[0-9]{4}|[A-Z2-9]{8})$/.test(session.code)||!/^[a-f0-9]{64}$/.test(session.token)||(requested&&session.code!==requested)||!/^https?:\/\/(?:[a-z0-9.-]+)(?::\d+)?$/i.test(base)){
 if(window.bodojanAudioHost?.leaveBodojanHostedMatch)window.bodojanAudioHost.leaveBodojanHostedMatch(window,true);else location.replace(lobbyURL(requested));return;
}
let room=null,g=null,socket=null,retry=0,retryTimer=null,leaving=false,busy=false,stamp=null,phase=null,serial=null;
let autoSent='',avatarPicker=null,notice='',statusText='接続中',clockInterval=null,exitPrevious=null,lastPlayedDiscard=null,serverOffset=0,resync=false;
const originalChoose=choose,originalTry=tryDiscard,originalReach=toggleReach,originalNext=nextRound,originalScore=showScoreResult,originalRoles=showRoles,originalSkipTsumo=skipTsumo;
document.body.classList.add('online-mode','online-offline');
const status=document.createElement('span');status.className='online-status';status.id='online-status';status.textContent=statusText;status.title='ルーム '+session.code;
document.querySelector('.header-brand').append(status);
document.querySelector('header button[onclick="openGameSettings()"]').textContent='設定';
const connected=()=>socket?.readyState===WebSocket.OPEN;
window.bodojanOnlineAudio=true;
window.bodojanSEEnabled=()=>sound&&connected()&&!leaving;
const isHost=()=>room?.hostId===session.id;
function setStatus(value){statusText=value;status.textContent=value;status.title='ルーム '+session.code;document.body.classList.toggle('online-offline',value!=='オンライン');window.syncBodojanBGM?.()}
function message(text){notice=text||'';let el=$('online-message');if(el)el.textContent=notice;else if(notice){status.textContent=notice;status.title=notice}}
function send(action,extra={},wait=true){
 if(!connected()||!g){message('再接続を待ってね');return false}
 if(wait&&busy)return false;
 try{socket.send(JSON.stringify({type:'bodojan-action',action,stamp:g.stamp,...extra}));if(wait)busy=true;return true}catch{message('通信に失敗したよ');return false}
}
function stopSocket(){clearTimeout(retryTimer);retryTimer=null;if(socket){const old=socket;socket=null;old.onclose=null;try{old.close()}catch{}}}
function goLobby(clear=false){BodojanResultDetail.cancel?.($('panel'));leaving=true;stopSocket();clearInterval(clockInterval);epoch++;stopGameSE();stopClock();if(clear)sessionStorage.removeItem(STORE);if(window.bodojanAudioHost?.leaveBodojanHostedMatch)window.bodojanAudioHost.leaveBodojanHostedMatch(window,clear);else location.replace(lobbyURL(clear?'':session.code))}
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
  pop('<div class="online-setup avatar-screen online-character-picker"><div class="online-head picker-head"><h2>'+ (target.cpu?esc(target.name):'使用')+'キャラクターを変更</h2><button onclick="bodoCloseAvatar()">戻る</button></div><div class="avatarpicker">'+NAMES.map((name,i)=>{let used=g.players.find(p=>p.id!==target.id&&p.avatar===i);return '<button '+(used&&!used.cpu?'disabled':'')+' class="'+(i===target.avatar?'chosen':'')+'" aria-pressed="'+(i===target.avatar)+'" onclick="bodoAvatar('+i+')">'+avatar(i)+characterSpan(i)+(used&&used.cpu?'<small>'+esc(used.name)+'</small>':'')+'</button>'}).join('')+'</div><p class="online-message" id="online-message">'+esc(notice||'他の人のキャラは選べません。CPUのキャラを選ぶと、そのCPUは未使用キャラに変わります。')+'</p></div>','online-setup');return;
 }
 renderOnlineLobby(g,room,session,connected(),notice);
}
window.bodoOpenAvatar=(i)=>{const target=i===undefined?g?.players.find(p=>p.id===session.id):g?.players[i];if(!target||(target.id!==session.id&&(!isHost()||!target.cpu)))return;avatarPicker=target.id;setup()};
window.bodoCloseAvatar=()=>{avatarPicker=null;setup()};
window.bodoAvatar=i=>{const target=g?.players.find(p=>p.id===avatarPicker);if(!target)return;if(send(target.cpu?'cpu-avatar':'avatar',target.cpu?{avatar:i,cpuId:target.id}:{avatar:i})){avatarPicker=null;message('反映中…')}};
window.bodoSettings=()=>{send('settings',{settings:{seats:+$('bodo-seats').value,length:+$('bodo-length').value,multi:$('bodo-multi').value==='1',limit:+$('bodo-limit').value,furiten:$('bodo-furiten').value==='1',cpuDifficulty:normalizeCpuDifficulty($('bodo-cpu-difficulty')?.value)}})};
window.bodoSyncCV=()=>{if(g?.phase==='setup'){const value=window.bodojanAudioSettings?.()?.cv||'ichika';if(g.players.find(p=>p.id===session.id)?.cv!==value)send('cv',{cv:value},false)}};
window.bodoBegin=()=>send('begin');
// Authoritative CPU assignments are shared by every connected client, including
// a reconnect that missed the start of a rematch. Local fallback is only for
// legacy/missing assignments; reserve the server's valid voices before it runs.
let onlineCpuVoices=new Map(),onlineVoiceOwn=null;
function resolveOnlineCpuVoices(v){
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
function makeState(v){
 resolveOnlineCpuVoices(v);
 const n=v.players.length,me=v.players.findIndex(p=>p.id===session.id),local=i=>(i-me+n)%n,order=Array.from({length:n},(_,j)=>(j+me)%n);
 let r=v.result;
 // Placeholder values only reserve slots. paintStandingHand renders CPU/opponent
 // backs without a face unless the server publicly reveals the winning hand.
 const players=order.map((i,j)=>{const p=v.players[i];return {name:String(p.name||(j===0?session.name:'')||displayName(p.avatar)),avatar:p.avatar,cpu:!!p.cpu,cv:j===0?cv:p.cpu?onlineCpuVoices.get(p.id):(p.cv||'ichika'),score:p.score,h:p.hand?.slice()||Array(p.count).fill(0),d:p.d.map(x=>({...x})),reach:p.reach,drawn:p.drawn,first:!!p.first,initial:!!p.initial,furitenPassed:j===0&&!!v.myFuritenPassed}});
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
 flash(word,wins[0].i,wins.some(w=>w.r.score===600),audible&&elapsed<=700);$('flash').classList.add('winfx');
 later(()=>{$('flash').classList.remove('show','winfx');if(from===null){revealWinHands();return}playRonBeam(from,wins,audible&&elapsed<=cut+180);later(()=>{clearRonBeam();revealWinHands()},1000)},Math.max(0,cut-elapsed));
}
function autoDecision(){
 if(!autoWin||!connected()||!g||busy)return;
 const action=g.phase==='turn'&&S?.turn===0&&g.myWin&&!tsumoSkipped?'tsumo':g.phase==='ron'&&g.myRon?'ron':null;
 if(!action||autoSent===g.stamp+':'+action)return;
 if(send(action,action==='ron'?{accept:true}:{}))autoSent=g.stamp+':'+action;
}
function receive(nextRoom){
 if(!nextRoom||nextRoom.code!==session.code)return;room=nextRoom;
 if(room.phase!=='bodojan'||!room.bodojan){goLobby();return}
 const next=room.bodojan,previous=g,restoring=resync||!previous,changed=resync||stamp!==next.stamp||phase!==next.phase||modal==='online-connect';
 resync=false;
 g=next;serverOffset=next.serverNow-Date.now();busy=false;notice='';setStatus('オンライン');
 if(g.phase==='setup'){if(restoring)window.bodoSyncCV();for(const p of g.players){const bank=window.BodojanSE?.getCVBank?.(p.cv||'ichika');if(window.BodojanSE?.ready())bank?.warm(window.BodojanSE.player.context)}stamp=g.stamp;phase=g.phase;serial=g.serial;if(!isRoleModal()&&!isAudioModal()&&!['online-exit','online-exit-confirm'].includes(modal))setup();return}
 // A duplicate welcome/broadcast or peer reconnect must not replay animations.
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
  presentResult(g,!restoring);
  if(newDiscard&&last.riichi)later(()=>playSE('stick'),700);
  return
 }
 if(g.phase==='end'){epoch++;stopLocalClock();closePop();if(restoring)finalSERef=S;originalNext();return}
 if((S.phase==='ron'&&(!previous?.myRon||restoring))||(S.phase==='turn'&&S.turn===0&&(restoring||previous?.phase!=='turn'||previous?.turn!==g.turn)))closeReferenceForDecision();
 if(changed){epoch++;stopLocalClock();if(!isRoleModal()&&!isAudioModal()&&!['online-exit','online-exit-confirm'].includes(modal))closePop();if(newRound||previous?.phase==='opening'){hideRoundBanner();$('flash').classList.remove('show','startfx');clearRonBeam();resetWinHands();$('table').classList.remove('winhold')}
  selected=-1;declare=false;reachSkipped=false;tsumoSkipped=false;pending=null;handOptions=[];autoSent='';
 }
 if(S.phase==='turn'&&S.turn===0&&!S.players[0].reach)handOptions=choices(S.players[0].h);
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
 if(leaving)return;stopSocket();setStatus('接続中');
 const ws=new WebSocket(base.replace(/^http/,'ws')+'/api/rooms/'+session.code+'/ws?token='+encodeURIComponent(session.token));socket=ws;
 ws.onopen=()=>{if(socket!==ws)return;retry=0;setStatus('オンライン')};
 ws.onmessage=e=>{if(socket!==ws)return;let msg;try{msg=JSON.parse(e.data)}catch{return}
  if(msg.type==='welcome'||msg.type==='room')receive(msg.room);
  else if(msg.type==='left')goLobby(true);
  else if(msg.type==='error'){busy=false;autoSent='';message(msg.error||'操作できなかったよ');if(g?.phase==='end')refreshFinalActions();if(g?.phase==='setup'&&!isRoleModal()&&!isAudioModal()&&!['online-exit','online-exit-confirm'].includes(modal))setup()}
 };
 ws.onclose=e=>{if(socket!==ws||leaving)return;socket=null;busy=false;resync=true;endWaitHold();epoch++;BodojanResultDetail.cancel?.($('panel'));stopGameSE();stopLocalClock();
  if([4000,4002,4003].includes(e.code)){goLobby(true);return}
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
 try{message('確認中…');const r=await fetch(base+'/api/rooms/'+session.code+'/exit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:session.token,mode}),cache:'no-store'});const answer=await r.json();if(!r.ok||!answer.ok)throw Error(answer.error||'退出できませんでした');goLobby(mode==='leave')}
 catch(e){leaving=false;message(e.message||'通信エラー。再度試してね');BodojanDialogs.exitStatus($('panel'),notice,false)}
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

showRoles=(...args)=>{originalRoles(...args)};
enterTurn=()=>{}; // a local opening animation must NEVER start an offline turn
getWin=i=>i===0&&g?.phase==='turn'&&S?.turn===0?g.myWin:null;
choose=i=>{if(!busy&&connected())originalChoose(i)};
tryDiscard=i=>{if(!busy&&connected())originalTry(i)};
discard=(index,reach)=>{if(S?.phase==='turn'&&S.turn===0&&send('discard',{index,reach:!!reach}))endWaitHold()};
resolveRon=accept=>{if(S?.phase==='ron')send('ron',{accept:!!accept})};
claimTsumo=()=>{if(needsTsumoDecision())send('tsumo')};
// Explicitly declining a winning draw after riichi sends the drawn tile, not a local simulation.
skipTsumo=()=>{if(needsTsumoDecision()&&S.players[0].reach){discard(8,false);return}originalSkipTsumo()};
toggleReach=()=>{if(!busy&&connected())originalReach()};
toggleAuto=()=>{autoWin=!autoWin;if(S)render();autoDecision()};
showScoreResult=()=>{originalScore();const b=$('scorenext');if(b&&!isHost()){b.textContent='ホストの進行待ち';b.onclick=()=>{b.disabled=true;b.textContent='ホストの進行待ち'}}};
nextRound=()=>{if(!g)return;if(g.phase==='end'){exitMenu();return}if(g.phase==='result'&&isHost()){if($('scorenext')?.disabled)return;send('next')}};
pop('<h2>'+gameTitleSpan()+' オンライン</h2><p>対戦ルームに接続中…</p>'+seButtonMarkup()+'<button onclick="home()">退室</button>','online-connect');
connect();
})();
