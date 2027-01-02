import {sabotageChangeSettings} from '../games/sabotage/engine.js?v=20261025-sabroles1';
import {sabotageSettingsPanel} from '../games/sabotage/visuals.js?v=20261025-sabroles1';
/* 放課後ゲーム部 / 共通オンラインロビー v2 (ゲーム画面は別URL) */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const icons=window.HoukagoPlayers?.ICONS||['🐶','🐱','🐰','🐼','🦊','🐸','🐧','🐯','🐨','🐵','🦁','🐹','🦍','🦄','👻'];
const names={
 'minna-wa-docchi':'みんなはどっち？','kyokasho-tower':'教科書タワー',
 'kankaku-meter':'感覚メーター','pitadome-challenge':'ピタ止めチャレンジ',
 'link-burst':'リンクバースト！','nise-transfer-student':'ニセ転校生を探せ！',
 'gesture-battle':'ジェスチャーバトル','word-wolf':'ことばのオオカミ','sabotage':'サボタージュ',
 'shusse-race':'副長を目指せ！（試作）','bodojan':'ボド雀／ブラックリスト雀','bodojan-plus':'ボド雀＋（8枚）','bodojan-dx':'ボド雀DX（11枚）','bodo-battle-v4-standard':'ボドバト','bodo-battle-v4-advance':'ボドバト（アドバンス・切り札2枚）','bodo-battle-v3':'ボドバト（旧アドバンス）','bodo-battle-v2':'ボドバト（2人・旧切り札1枚）','bodo-battle':'ボドバト（2人・旧ルール）'
};
const STORE='houkago-online-session-v1';
const base=String(window.HOUKAGO_ONLINE_API_URL||'').replace(/\/$/,'');
const configured=/^https:\/\/[A-Za-z0-9.-]+$/.test(base)||/^http:\/\/localhost:\d+$/.test(base);
let icon=icons[0],session=null,room=null,ws=null,retry=0,timer=null,leaving=false,entryBusy=false,previousRoom=null;
const ENTRY_TIMEOUT_MS=15000;
// Keep game audio in the document where each participant taps Ready. A guest
// may never tap the next game page before the host starts the first round.
const isPlus=id=>id==='bodojan-plus'||id==='bodojan-dx';
const isBodojan=id=>id==='bodojan'||isPlus(id);
const isBattleV4=id=>['bodo-battle-v4-standard','bodo-battle-v4-advance'].includes(id);
const battleFormat=id=>id==='bodo-battle-v4-advance'?'advance':'standard';
const battleFormation=r=>r?.formation==='random'?'random':'draft';
const isBattle=id=>id==='bodo-battle'||id==='bodo-battle-v2'||id==='bodo-battle-v3'||isBattleV4(id);
function supportsBattleServer(health,id,formation='draft'){return !!(health?.ok&&health.bodoBattle===true&&(id!=='bodo-battle-v4-standard'||health.bodoBattleHiddenSupport===true)&&(id!=='bodo-battle-v2'||health.bodoBattleV2===true&&health.bodoBattleV2Rules===2)&&(id!=='bodo-battle-v3'||health.bodoBattleV3===true&&health.bodoBattleV3Rules===3)&&(!['bodo-battle-v4-standard','bodo-battle-v4-advance'].includes(id)||health.bodoBattleV4===true&&health.bodoBattleV4Rules===4)&&(formation!=='random'||health.bodoBattleRandom===true))}
const observers=()=>Array.isArray(room?.spectators)?room.spectators:[];
const isObserver=()=>observers().some(m=>m.id===session?.id);
// Plus scoreRules13 is the red-five protocol. Older compatible servers
// (10–12) remain supported, but unknown future rules fail closed.
function supportsBoardServer(health,gameId){
 return !!(health?.ok&&health.version>=41&&health.bodojanTempo===800&&health.bodojanNegativeBust===true&&health.bodojanRoleRules===3&&
  (gameId!=='bodojan-plus'||health.bodojanPlus===true&&[10,11,12,13].includes(health.bodojanPlusRules))&&
  (gameId!=='bodojan-dx'||health.bodojanDX===true&&health.bodojanDXRules===1));
}
let boardAudioLoading=null,boardAudioFailed=false,boardFrame=null,boardWindow=null;
let roleSwapReturn=new URLSearchParams(location.search).get('transition')==='role-swap';
const audioReady=()=>!!(window.BodojanSE&&window.BodojanBGM);
function boardPrefs(){
 const defaults={enabled:true,bgmEnabled:true,master:55,bgm:80,tiles:30,scene:100,voice:100,timer:100,cv:'ichika'};
 try{const saved=JSON.parse(localStorage.getItem('bodojan.audio')||'{}')||{};if(saved.audioDefaultsVersion!==1){if(saved.bgm===60)saved.bgm=80;saved.audioDefaultsVersion=1;try{localStorage.setItem('bodojan.audio',JSON.stringify(saved))}catch{}}return {...defaults,...saved}}catch{return defaults}
}
function prepareBoardAudio(){
 if(boardAudioLoading||audioReady()||boardAudioFailed)return;
 window.bodojanAudioProfile='plus'; // preload only the selected start voice
 window.bodojanAudioSettings=()=>boardWindow?.bodojanAudioSettings?.()??boardPrefs();
 window.bodojanSEEnabled=()=>boardWindow?.bodojanSEEnabled?.()??(isBodojan(room?.gameId)&&boardPrefs().enabled);
 window.bodojanSEUnlockEnabled=()=>boardWindow?.bodojanSEUnlockEnabled?.()??(isBodojan(room?.gameId)&&boardPrefs().enabled);
 window.bodojanBGMState=()=>boardFrame?(boardWindow?.bodojanBGMState?.()||{phase:'intro',connected:true}):{plus:isPlus(room?.gameId),classic:room?.gameId==='bodojan'&&boardEdition()==='classic',phase:'setup',connected:true,preview:!isBodojan(room?.gameId)};
 window.onBodojanAudioReady=()=>boardWindow?.onBodojanAudioReady?.();
 boardAudioLoading=Promise.all([import('../games/bodojan/game-audio.mjs?v=119'),import('../games/bodojan/bgm.mjs?v=99')])
  .catch(()=>{boardAudioFailed=true}).finally(()=>{if(room?.phase==='lobby')draw()});
 // A broken asset must never lock a room. Normal ready taps wait for the bridge.
 setTimeout(()=>{if(!audioReady()){boardAudioFailed=true;if(room?.phase==='lobby')draw()}},6000)
}
function unlockBoardAudio(){
 if(!audioReady())return;
 const prefs=boardPrefs();window.BodojanSE.setCV(prefs.cv);window.BodojanSE.setLevels(prefs);window.BodojanBGM.setSettings(prefs);
 window.BodojanSE.gesture();window.BodojanSE.prepareStart?.(prefs.cv);window.BodojanBGM.gesture()
}
window.attachPlusAudioHost=child=>{if(!boardFrame||boardFrame.contentWindow!==child)return null;boardWindow=child;return window};
window.leaveBodojanHostedMatch=(child,clear=false,transition='end')=>{
 if(!boardFrame||boardFrame.contentWindow!==child)return false;
 const old=boardFrame,gameId=room?.gameId||'bodojan',code=session?.code||'';
 roleSwapReturn=!clear&&transition==='role-swap';
 // Restore the existing lobby immediately rather than rely on navigation
 // from a disappearing iframe. Keep the unlocked shared audio context.
 boardFrame=null;boardWindow=null;stopSocket();room=null;leaving=false;
 document.querySelector('main').inert=false;
 // Schedule removal in the parent, outside the departing child's callback.
 setTimeout(()=>{old.remove()},0);
 try{window.BodojanSE?.stop()}catch(e){console.warn('終了時の音声:',e)}
 const destination=new URL('./',location.href);
 if(clear||!code){
  backToEntry('部屋から退出したよ');$('game').value=gameId;syncBoardLobby(gameId);
  destination.searchParams.set('game',gameId);if(gameId==='bodojan')destination.searchParams.set('edition',boardEdition());
 }else{
  $('entry').hidden=true;$('room-panel').hidden=false;
  destination.searchParams.set('room',code);notice(roleSwapReturn?'神視点の交代中です。対局画面を切り替えています':'対局が終了しました。ロビーへ戻っています',true);
  $('start-secret').disabled=true;$('ready').disabled=true;
 }
 destination.searchParams.set('v','199');
 try{history.replaceState(null,'',destination.href)}catch{}
 try{window.syncBodojanBGM?.()}catch{}
 if(!clear&&code)connect();
 return true
};
const boardEditionKey='bodojan.displayEdition';
function boardEdition(){try{return sessionStorage.getItem(boardEditionKey)==='classic'?'classic':'blacklist'}catch{return 'blacklist'}}
function boardEditionTitle(){return boardEdition()==='classic'?'ボド雀':'ブラックリスト雀'}
function setBoardEdition(value){
 if(!['classic','blacklist'].includes(value))return;
 try{if(value==='classic')sessionStorage.setItem(boardEditionKey,'classic');else sessionStorage.removeItem(boardEditionKey)}catch{}
}
function enterBoardGame(){
 const viewing=isObserver();
 const url='../games/bodojan/'+(room.gameId==='bodojan-dx'?'dx/play.html?online=1&v=160&room=':room.gameId==='bodojan-plus'?'plus/play.html?online=1&v=159&room=':'?online=1&v=175&edition='+boardEdition()+'&room=')+encodeURIComponent(session.code)+(viewing?'&spectator=1':'');
 if(!viewing&&!audioReady()){location.replace(url);return}
 if(boardFrame)return;
 const frame=document.createElement('iframe');frame.title=names[room.gameId]+(viewing?' 神視点':' 対局');frame.id='board-online-frame';frame.allow='autoplay';frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;height:100dvh;border:0;background:#102834;z-index:1000';
 boardFrame=frame;document.querySelector('main').inert=true;frame.src=url+'&hosted=1';document.body.append(frame);window.syncBodojanBGM?.()
}
const supplied=(new URLSearchParams(location.search).get('room')||'').toUpperCase();
if(/^(?:[0-9]{4}|[A-Z2-9]{8})$/.test(supplied))$('code').value=supplied;
const entryParams=new URLSearchParams(location.search);
const requestedGame=entryParams.get('game');
const preferred=isBattle(requestedGame)?'bodo-battle-v4-standard':requestedGame==='bodojan-plus'&&entryParams.get('mode')==='11'?'bodojan-dx':requestedGame;
// The unfinished race is accessible only via its explicit developer URL.
const draftEntry=preferred==='shusse-race';
if(draftEntry){
 const option=document.createElement('option');option.value='shusse-race';option.textContent=names['shusse-race'];$('game').append(option);
}
if(preferred==='bodojan')setBoardEdition(entryParams.get('edition'));
function syncEditionPicker(gameId){
 const show=gameId==='bodojan';
 $('entry-edition').hidden=!show;$('room-edition').hidden=!show;
 for(const id of ['board-edition','room-board-edition'])$(id).value=boardEdition()
}
for(const id of ['board-edition','room-board-edition'])$(id).addEventListener('change',()=>{
 setBoardEdition($(id).value);syncEditionPicker('bodojan');
 if(room?.gameId==='bodojan'){$('game-name').textContent=boardEditionTitle();window.syncBodojanBGM?.()}
});
if(preferred!=='gesture-battle'&&names[preferred])$('game').value=preferred;
if(preferred==='bodo-battle-v4-standard'&&entryParams.get('formation')==='random')$('battle-formation').value='random';
const selectedFormation=()=> $('battle-formation').value==='random'?'random':'draft';
// Only the Bodojan entry and rooms use a compact series-specific lobby.
// The shared room protocol and all other games keep their existing presentation.
function syncObserverEntry(){ $('create').textContent='部屋をつくる';$('join').textContent='部屋に参加する' }
function syncBoardLobby(gameId){
 const board=isBodojan(gameId),battle=isBattle(gameId);document.body.classList.toggle('battle-lobby',battle);document.documentElement.classList.toggle('battle-lobby',battle);document.body.classList.toggle('bodojan-lobby',board);document.body.classList.toggle('dx-lobby',gameId==='bodojan-dx');syncEditionPicker(gameId);syncObserverEntry(gameId);$('entry-formation').hidden=gameId!=='bodo-battle-v4-standard';
 const hero=document.querySelector('.hero');
 hero.querySelector('h1').textContent=gameId==='bodojan-dx'?'ボド雀DX オンライン':board?'ボド雀シリーズ オンライン':'友達と同じ部屋に集合！';
 hero.querySelector('p:last-child').textContent=board?'2〜5人で入室。神視点は入室後にホストが設定。':'招待コードで集まるオンラインルーム。会員登録はいらないよ。';
}
syncBoardLobby($('game').value);
$('game').addEventListener('change',()=>syncBoardLobby($('game').value));$('code').addEventListener('input',()=>syncObserverEntry());
const onlineUI=window.HoukagoOnlineUI;
function notice(text,good=false){onlineUI.notice('notice',text==='ボド雀は4人までだよ'?'ボド雀シリーズは4人までだよ':text,good)}
function connected(value,phase='reconnecting'){
 onlineUI.connection('connection',value?'connected':phase);
 $('ready').disabled=!value||!room||isObserver();if(!value)$('lobby-observer-select').disabled=true;
}
function busy(value){
 entryBusy=!!value;$('create').disabled=entryBusy||!configured;$('join').disabled=entryBusy||!configured;
 $('resume-room').disabled=entryBusy||!configured;
}
function clearPreviousRoom(){previousRoom=null;$('resume-room-panel').hidden=true}
function showPreviousRoom(saved){
 previousRoom=saved;$('resume-room-info').textContent='招待コード '+saved.code+' ・ '+(saved.name||'以前の参加者');
 $('resume-room-panel').hidden=false;
}
// Storage is necessary to carry the authenticated room credentials between pages.
// Report prevention before making a request, rather than silently creating an
// inaccessible room or leaving a user's button disabled.
function canStoreSession(){
 try{const key=STORE+'.probe';sessionStorage.setItem(key,'1');sessionStorage.removeItem(key);return true}
 catch{notice('ブラウザの保存機能が使えません。Cookie・サイトデータの許可を確認し、通常のブラウザで開いてください。');return false}
}
function forgetSession(){try{sessionStorage.removeItem(STORE)}catch{}}

icons.forEach(value=>{
 const b=document.createElement('button');b.type='button';b.className='icon-option'+(value===icon?' selected':'');
 b.textContent=value;b.setAttribute('aria-label',value);
 b.addEventListener('click',()=>{
   icon=value;document.querySelectorAll('.icon-option').forEach(el=>el.classList.toggle('selected',el===b));
 });
 $('icons').append(b);
});
for(const [key,label] of Object.entries(names)){
 if(key==='gesture-battle'||(key==='shusse-race'&&!draftEntry)||(isBattle(key)&&key!=='bodo-battle-v4-standard'))continue; // Keep labels for existing rooms, not public game choices.
 const option=document.createElement('option');option.value=key;option.textContent=label;$('game-in-room').append(option);
}
function stopSocket(){
 clearTimeout(timer);timer=null;
 if(ws){const old=ws;ws=null;old.onclose=null;old.onerror=null;try{old.close()}catch{}}
}
function backToEntry(message){
 stopSocket();session=null;room=null;forgetSession();clearPreviousRoom();
 if(!boardFrame)document.querySelector('main').inert=false;
 $('entry').hidden=false;$('room-panel').hidden=true;history.replaceState(null,'',location.pathname);
 busy(false);syncBoardLobby($('game').value);if(message)notice(message);
}
const invite=()=>{const u=new URL('?room='+encodeURIComponent(room?.code||''),location.href);if(isBattle(room?.gameId)){u.searchParams.set('game',room.gameId);if(isBattleV4(room.gameId))u.searchParams.set('formation',battleFormation(room));u.searchParams.set('v',isBattleV4(room.gameId)?'232-bodo-v31':room.gameId==='bodo-battle-v3'?'220-bodo-v3':room.gameId==='bodo-battle-v2'?'210-bodo-v2':'202-bodo-battle')}if(isBodojan(room?.gameId)){u.searchParams.set('game',room.gameId);if(room.gameId==='bodojan')u.searchParams.set('edition',boardEdition());u.searchParams.set('v','196')}return u.href};
// Cover the whole response, including JSON parsing, and restore user controls
// even if a browser keeps a request pending. Never automatically retry a POST.
async function entryJSON(path,options={}){
 const controller=new AbortController();let timer;
 const deadline=new Promise((_,reject)=>{
  timer=setTimeout(()=>{reject(Error('通信の応答がありません。接続を確認して、もう一度お試しください。'));controller.abort()},ENTRY_TIMEOUT_MS);
 });
 try{
  return await Promise.race([
   (async()=>{const r=await fetch(base+path,{...options,cache:'no-store',signal:controller.signal});const answer=await r.json().catch(()=>null);if(!answer)throw Error('通信サーバーの応答を確認できませんでした。');return {r,answer}})(),
   deadline
  ]);
 }finally{clearTimeout(timer)}
}
async function entryHealth(){const {r,answer}=await entryJSON('/api/health');if(!r.ok)throw Error('通信サーバーを確認できませんでした。');return answer}
async function post(path,body){
 const {r,answer}=await entryJSON(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok||!answer?.ok)throw Error(answer?.error||'接続できませんでした');
 return answer;
}
function nameInput(){
 const name=$('nickname').value.trim().slice(0,16);
 if(!name){notice('名前を入力してね');$('nickname').focus();return null}
 return name;
}
function enter(answer,name){
 const next={code:answer.code,id:answer.id,token:answer.token,name};
 // Preserve previously stored credentials until a new room has succeeded.
 try{sessionStorage.setItem(STORE,JSON.stringify(next))}catch{throw Error('参加情報を保存できませんでした。ブラウザのサイトデータ設定を確認してください。')}
 session=next;clearPreviousRoom();room=answer.room;$('entry').hidden=true;$('room-panel').hidden=false;
 history.replaceState(null,'','?room='+encodeURIComponent(session.code));
 notice('部屋に入れたよ！',true);connected(false,'connecting');draw();if(room?.phase==='lobby')connect();
}
async function createRoom(){
 if(entryBusy)return;const name=nameInput(),gameId=$('game').value,formation=gameId==='bodo-battle-v4-standard'?selectedFormation():'draft';if(!name||!configured||!canStoreSession())return;
 busy(true);notice('部屋を作成中…',true);
 try{
  if(isBodojan(gameId)||isBattle(gameId)){const health=await entryHealth();if(isBattle(gameId)?!supportsBattleServer(health,gameId,formation):!supportsBoardServer(health,gameId))throw Error(names[gameId]+'の通信サーバー更新待ちだよ。');}
  const answer=await post('/api/rooms',{name,icon,gameId,lobbyRoles:true,...(gameId==='bodo-battle-v4-standard'?{formation}:{})});
  // An edge still running the old Worker must never silently create a draft room.
  // Validate the authoritative response before saving credentials or transitioning.
  if(formation==='random'&&(answer.room?.gameId!==gameId||answer.room?.formation!=='random'))throw Error('ランダム編成の通信サーバー更新待ちだよ。少し時間をおいて試してね。');
  enter(answer,name)
 }catch(error){notice(error.message||'通信を確認してね')}finally{busy(false)}
}
$('create').addEventListener('click',createRoom);
let pendingBattleJoin=null;
for(const field of ['code','nickname','game'])$(field).addEventListener(field==='game'?'change':'input',()=>{pendingBattleJoin=null;$('join').textContent='部屋に参加する'});
async function joinRoom(){
 if(entryBusy)return;const name=nameInput(),code=$('code').value.trim().normalize('NFKC').toUpperCase();
 if(!name||!configured||!canStoreSession())return;
 if(!/^(?:[0-9]{4}|[A-Z2-9]{8})$/.test(code)){notice('招待コードは数字4桁だよ');return}
 busy(true);notice('部屋を探しているよ…',true);
 try{
  const confirmed='bodo-battle-v4-standard';
  const {r,answer}=await entryJSON('/api/rooms/'+code+'/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,icon,expectedGameId:confirmed,currentBodoBattleOnly:true,supportsFormation:true})});
  if(answer?.requiresModeConfirm&&isBattleV4(answer.gameId)){notice('旧仕様のボドバトには新しく参加できません。最新のボドバトで部屋を作ってください。');return;}
  if(!r.ok||!answer?.ok)throw Error(answer?.error||'接続できませんでした');pendingBattleJoin=null;$('join').textContent='部屋に参加する';enter(answer,name)
 }catch(error){notice(error.message||'通信を確認してね')}finally{busy(false)}
}
$('join').addEventListener('click',joinRoom);
const send=command=>{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(command))};
function renderLobbyObserver(){
 const panel=$('lobby-observer'),select=$('lobby-observer-select');
 const active=!!room&&isBodojan(room.gameId)&&room.phase==='lobby';
 panel.hidden=!active;if(!active)return;
 const watcher=observers()[0],host=room.hostId===session?.id,people=[...room.members,...observers()];
 $('lobby-observer-current').textContent=watcher?watcher.name:'なし';
 select.hidden=!host||!room.lobbyObserverSelection;
 select.disabled=!host||!room.lobbyObserverSelection||ws?.readyState!==WebSocket.OPEN;
 const none=document.createElement('option');none.value='';none.textContent='なし（全員対局）';select.replaceChildren(none);
 for(const member of people){const option=document.createElement('option');option.value=member.id;option.textContent=member.name+(member.id===room.hostId?'（ホスト）':'')+(member.id===session?.id?'（自分）':'');option.disabled=!member.connected&&member.id!==watcher?.id;select.append(option)}
 select.value=watcher?.id||'';
 $('lobby-observer-help').textContent=!room.lobbyObserverSelection?'神視点の設定はサーバー更新後に利用できます。':room.members.length>4?'5人で遊ぶ場合は1人を神視点に指定してください。':host?'担当者は1人まで。変更すると全員の準備状態が解除されます。':'神視点はホストが設定します。';
}
$('lobby-observer-select').addEventListener('change',()=>{
 if(!room?.lobbyObserverSelection||room.phase!=='lobby'||room.hostId!==session?.id)return;
 const select=$('lobby-observer-select');if(select.disabled)return;
 send({type:'bodojan-lobby-observer',observerId:select.value||null});select.disabled=true;
});
function draw(){
 if(!room)return;
 syncBoardLobby(room.gameId);if(isBodojan(room.gameId))$('game').value=room.gameId;
 if(isBodojan(room.gameId)&&room.phase==='lobby'&&!isObserver())prepareBoardAudio();else window.syncBodojanBGM?.();
 if((room.phase==='secret'||room.phase==='nise'||room.phase==='wolf'||room.phase==='pita'||room.phase==='meter'||room.phase==='tower'||room.phase==='link'||room.phase==='sabotage'||room.phase==='rise'||room.phase==='bodojan'||room.phase==='bodo-battle')&&session?.code){
   stopSocket();
   if(room.phase==='bodojan'){enterBoardGame();return}
   if(room.phase==='bodo-battle'){location.replace(isBattleV4(room.gameId)?'../games/bodo-battle-v4/?mode=online&format='+battleFormat(room.gameId)+'&formation='+battleFormation(room)+'&room='+encodeURIComponent(session.code)+'&v=44':room.gameId==='bodo-battle-v3'?'../games/bodo-battle-v3/?mode=online&room='+encodeURIComponent(session.code)+'&v=18':room.gameId==='bodo-battle-v2'?'../games/bodo-battle-offline/?mode=online&room='+encodeURIComponent(session.code)+'&v=17':'../games/bodo-battle/?online=1&room='+encodeURIComponent(session.code));return}
   const page=room.phase==='rise'?'shusse-race':room.phase==='sabotage'?'sabotage':room.phase==='nise'?'nise-transfer-student':room.phase==='wolf'?'word-wolf':room.phase==='pita'?'pitadome-challenge':room.phase==='meter'?'kankaku-meter':room.phase==='tower'?'kyokasho-tower':room.phase==='link'?'link-burst':'minna-wa-docchi';
   location.replace('./'+page+'/?room='+encodeURIComponent(session.code));
   return;
 }
 $('room-code').textContent=room.code;
 $('game-name').textContent=room.gameId==='bodojan'?boardEditionTitle():(names[room.gameId]||room.gameId);
 // A guest invited to an existing draft room can still see its current title.
 // This disabled option cannot be selected to switch a normal room to the draft.
 if(!draftEntry){
  const draftOption=$('game-in-room').querySelector('option[value="shusse-race"]');
  if(room.gameId==='shusse-race'&&!draftOption){
   const option=document.createElement('option');option.value='shusse-race';option.textContent=names['shusse-race'];option.disabled=true;$('game-in-room').append(option);
  }else if(room.gameId!=='shusse-race'&&draftOption)draftOption.remove();
 }
 $('game-in-room').value=room.gameId;
 const board=isBodojan(room.gameId),watchers=observers(),viewing=isObserver();
 $('member-count').textContent=board?(room.members.length>4?'参加 '+(room.members.length+watchers.length)+'/5人 ・ 神視点未設定':'対局 '+room.members.length+'/4人 ・ 神視点 '+watchers.length+'/1人'):room.members.length+' / '+(room.maxPlayers||10)+'人';
 const host=room.hostId===session?.id;
 const settingsPanel=$('sabotage-settings');
 settingsPanel.hidden=room.gameId!=='sabotage'||room.phase!=='lobby'||room.members.length<4||room.members.length>10||!room.sabotageSettings;
 if(!settingsPanel.hidden)settingsPanel.innerHTML=sabotageSettingsPanel(room.members.length,room.sabotageSettings,host&&ws?.readyState===WebSocket.OPEN);
 $('battle-format-locked').hidden=!isBattleV4(room.gameId);$('battle-format-locked').textContent='編成方法：'+(battleFormation(room)==='random'?'ランダム（6枚自動配布）':'ドラフト（交互に選ぶ）')+'　※部屋作成時に確定';$('change-game').hidden=!host||room.phase!=='lobby'||isBattleV4(room.gameId);if(!host||room.phase!=='lobby'||isBattleV4(room.gameId))$('game-change').hidden=true;
 const self=room.members.find(m=>m.id===session?.id);
 $('ready').hidden=viewing;
 $('ready').textContent=self?.ready?'準備完了を取り消す':'準備完了にする';
 const boardWaiting=!viewing&&isBodojan(room.gameId)&&!audioReady()&&!boardAudioFailed;
 $('ready').disabled=viewing||ws?.readyState!==WebSocket.OPEN||boardWaiting;
 const hostStart=$('start-secret');
 const supported=['minna-wa-docchi','nise-transfer-student','word-wolf','pitadome-challenge','kankaku-meter','kyokasho-tower','link-burst','sabotage','shusse-race','bodojan','bodojan-plus','bodojan-dx','bodo-battle','bodo-battle-v2','bodo-battle-v3','bodo-battle-v4-standard','bodo-battle-v4-advance'].includes(room.gameId);
 const minimum=['nise-transfer-student','word-wolf'].includes(room.gameId)?3:room.gameId==='sabotage'?4:2;
 const tooMany=(room.gameId==='kyokasho-tower'&&room.members.length>6)||(room.gameId==='shusse-race'&&room.members.length>6)||(['link-burst','bodo-battle','bodo-battle-v2','bodo-battle-v3','bodo-battle-v4-standard','bodo-battle-v4-advance'].includes(room.gameId)&&room.members.length>2)||(isBodojan(room.gameId)&&room.members.length>4);
 hostStart.hidden=!host||!supported;
 hostStart.textContent=isBodojan(room.gameId)?'対局設定へ進む':(names[room.gameId]||room.gameId)+' の画面へ進む';
 hostStart.disabled=!room.allReady||room.members.length<minimum||tooMany||ws?.readyState!==WebSocket.OPEN||boardWaiting;
 $('waiting').textContent=!supported?'このゲームのオンライン版は準備中だよ。ホストがゲームを変更してね。':tooMany?(['link-burst','bodo-battle','bodo-battle-v2','bodo-battle-v3','bodo-battle-v4-standard','bodo-battle-v4-advance'].includes(room.gameId)?(names[room.gameId]||room.gameId)+'は2人専用。ホストが人数を調整してね。':isBodojan(room.gameId)?'5人で遊ぶ場合はホストが1人を神視点に指定してね。':'このゲームは最大6人まで。ホストが人数を調整してね。'):room.members.length<minimum&&supported?
   'このゲームは'+minimum+'人以上で遊べるよ。友達を招待してね。':
   room.allReady?(supported?'全員準備OK！ ホストが進むと全員同時に移動するよ。':'このゲームのオンライン版は準備中だよ。'):
   '全員が準備OKになったらホストがゲーム画面に進めるよ。';
 const observerNote=$('observer-notice');observerNote.hidden=!board||!watchers.length;observerNote.textContent=viewing?(host?'神視点のホストです。対局設定・開始・次局・終了を管理できます。':'神視点に指定されています。対局開始後、選んだ人の手牌を見ることができます。'):'神視点が入室中です。観戦者は全員の手牌を確認できます。';if(viewing)$('waiting').textContent=host?(room.allReady?'全対局者の準備が完了！ 対局設定へ進めます。':'対局者を招待して、準備完了を待とう。'): '対局が始まるまで待ってね。準備完了は不要です。';
 $('members').replaceChildren();
 $('role-swap-lobby').replaceChildren();
 renderLobbyObserver();
 if(board&&host&&!room.lobbyObserverSelection&&ws?.readyState===WebSocket.OPEN)BodojanSpectatorBoard.mountSwap(room,session.id,send,$('role-swap-lobby'),'lobby');
 [...room.members,...watchers].forEach(m=>{
  const row=document.createElement('div');row.className='member'+(m.spectator?' observer-member':'');
  const avatar=document.createElement('span');avatar.className='member-icon';avatar.textContent=m.spectator?'👁️':m.icon||'🎮';
  const label=document.createElement('strong');label.textContent=m.name;
  if(m.spectator){const badge=document.createElement('em');badge.textContent=' 神視点';label.append(badge)}
  if(m.id===room.hostId){const badge=document.createElement('em');badge.textContent=' ホスト';label.append(badge)}
  if(m.id===session?.id){const badge=document.createElement('em');badge.textContent='（自分）';label.append(badge)}
  const status=document.createElement('span');status.className='member-status'+(m.connected&&m.ready?' ready':'');
  status.textContent=!m.connected?'オフライン':m.spectator?'観戦待機':m.ready?'準備OK':'待機中';
  row.append(avatar,label,status);
  if(host&&m.id!==session.id){
   const remove=document.createElement('button');remove.type='button';remove.textContent='退出させる';
   remove.addEventListener('click',()=>{if(confirm(m.name+'を退出させる？'))send({type:'remove',memberId:m.id})});
   row.append(remove);
  }
  $('members').append(row);
 });
}
function connect(){
 if(!session||!configured)return;
 stopSocket();connected(false,'connecting');
 const endpoint=base.replace(/^http/,'ws')+'/api/rooms/'+session.code+'/ws?token='+encodeURIComponent(session.token);
 const current=new WebSocket(endpoint);ws=current;
 current.onopen=()=>{if(ws!==current)return;retry=0;connected(true);notice(roleSwapReturn?'神視点の交代中です。対局画面を切り替えています':'オンライン接続できたよ',true);draw()};
 current.onmessage=event=>{
  if(ws!==current)return;
  let msg;try{msg=JSON.parse(event.data)}catch{return}
  if(msg.type==='welcome'||msg.type==='room'){room=msg.room;if(roleSwapReturn){notice(room?.phase==='bodojan'?'神視点の交代が完了しました':'オンライン接続できたよ',true);roleSwapReturn=false;try{const u=new URL(location.href);u.searchParams.delete('transition');history.replaceState(null,'',u.href)}catch{}}draw()}
  else if(msg.type==='left'){backToEntry('部屋から退出したよ');leaving=false}
  else if(msg.type==='error'){notice(msg.error||'通信エラー');renderLobbyObserver()}
 };
 current.onclose=event=>{
  if(ws!==current||leaving)return;
  ws=null;connected(false);
  if([4000,4002,4003].includes(event.code)){backToEntry('部屋が終了したか、参加情報が無効だよ');return}
  retry=Math.min(retry+1,6);
  timer=setTimeout(connect,Math.min(1500*(2**(retry-1)),15000));
 };
 current.onerror=()=>{};
}
$('sabotage-settings').addEventListener('click',event=>{
 const button=event.target.closest('[data-sab-setting]');
 if(!button||button.disabled||room?.gameId!=='sabotage'||room.phase!=='lobby'||room.hostId!==session?.id)return;
 const action=button.dataset.sabSetting,value=action==='jackal'?button.dataset.value==='true':Number(button.dataset.value);
 if(!room.sabotageSettings)return;
 const next=sabotageChangeSettings(room.members.length,room.sabotageSettings,action,value);
 if(next)send({type:'sabotage-settings',settings:next});
});
$('start-secret').addEventListener('click',async()=>{
 if(room?.phase!=='lobby'||!room.allReady)return;
 if(isBodojan(room.gameId))unlockBoardAudio();
 if(isBodojan(room.gameId)&&room.members.length>=2&&room.members.length<=4){
  try{const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
   if(!supportsBoardServer(health,room.gameId)){notice(names[room.gameId]+'の通信サーバー更新待ちだよ。');return}
  }catch{notice('通信サーバーを確認できないよ。');return}
  send({type:'bodojan-start'});
 }else if(isBattle(room.gameId)&&room.members.length===2){
  try{const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());if(!supportsBattleServer(health,room.gameId,battleFormation(room))){notice('ボドバトの通信サーバー更新待ちだよ。');return}}
  catch{notice('通信サーバーを確認できないよ。');return}
  send(isBattleV4(room.gameId)?{type:'bodo-battle-start',ruleVersion:4,moeAbilityVersion:2,karappyAbilityVersion:2,format:battleFormat(room.gameId),formation:battleFormation(room)}:{type:'bodo-battle-start'});
 }else if(room.gameId==='shusse-race'&&room.members.length>=2&&room.members.length<=6){
  try{const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
   if(!health.ok||health.version<12){notice('出世競争の通信サーバー更新待ちだよ。');return}
  }catch{notice('通信サーバーを確認できないよ。');return}
  send({type:'rise-start'});
 }else if(room.gameId==='sabotage'&&room.members.length>=4){
  try{const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
    if(!health.ok||health.version<11){notice('サボタージュのサーバー更新待ちだよ。');return}
  }catch{notice('通信サーバーに接続できないよ。');return}
  send({type:'sabotage-start'});
 }else if(room.gameId==='nise-transfer-student'&&room.members.length>=3){
  // Pagesの更新が先行しても、旧Workerで開始不能な部屋に閉じ込めない。
  try{
   const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
   if(!health.ok||health.version<4){notice('通信サーバーの更新待ちだよ。更新後にもう一度押してね。');return}
  }catch{notice('通信サーバーを確認できないよ。接続を確認してね。');return}
  send({type:'nise-start'});
  }else if(room.gameId==='word-wolf'&&room.members.length>=3){
  try{
   const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
   if(!health.ok||health.version<5){notice('ことばのオオカミのサーバー更新待ちだよ。更新後にもう一度押してね。');return}
  }catch{notice('通信サーバーを確認できないよ。接続を確認してね。');return}
  send({type:'wolf-start'});
 }else if(room.gameId==='pitadome-challenge'&&room.members.length>=2){
  try{
   const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
   if(!health.ok||health.version<6){notice('ピタ止めのサーバー更新待ちだよ。更新後にもう一度押してね。');return}
  }catch{notice('通信サーバーを確認できないよ。接続を確認してね。');return}
  send({type:'pita-start'});
 }else if(room.gameId==='kankaku-meter'&&room.members.length>=2){
  try{
   const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
   if(!health.ok||health.version<7){notice('感覚メーターのサーバー更新待ちだよ。更新後にもう一度押してね。');return}
  }catch{notice('通信サーバーを確認できないよ。接続を確認してね。');return}
  send({type:'meter-start'});
 }else if(room.gameId==='kyokasho-tower'&&room.members.length>=2&&room.members.length<=6){
  try{
   const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
   if(!health.ok||health.version<8){notice('教科書タワーのサーバー更新待ちだよ。更新後にもう一度押してね。');return}
  }catch{notice('通信サーバーを確認できないよ。接続を確認してね。');return}
  send({type:'tower-start'});
 }else if(room.gameId==='link-burst'&&room.members.length===2){
  try{
   const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());
   if(!health.ok||health.version<9){notice('リンクバースト！のサーバー更新待ちだよ。');return}
  }catch{notice('通信サーバーを確認できないよ。接続を確認してね。');return}
  send({type:'link-start'});
 }else if(room.gameId==='minna-wa-docchi')send({type:'secret-start'});
});
$('ready').addEventListener('click',()=>{
 const me=room?.members.find(m=>m.id===session?.id);
 if(me){if(isBodojan(room.gameId))unlockBoardAudio();send({type:'ready',ready:!me.ready})}
});
$('change-game').addEventListener('click',()=>{$('game-change').hidden=!$('game-change').hidden});
$('apply-game').addEventListener('click',async()=>{
 const gameId=$('game-in-room').value;
 if(room?.phase!=='lobby'||room.hostId!==session?.id)return;
 if((isBattleV4(room.gameId)||isBattleV4(gameId))&&gameId!==room.gameId){notice('ボドバトのモードは新しい部屋の作成時に選んでね。');return;}
 if(observers().length&&!isBodojan(gameId)){notice('神視点の人が退出してから別ゲームに変更してね。');return}
 if(isBattle(gameId)&&room.members.length>2){notice('ボドバトは2人までだよ。人数を調整してね。');return}
 if(isBattle(gameId)){try{const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());if(!supportsBattleServer(health,gameId)){notice('ボドバトの通信サーバー更新待ちだよ。');return}}catch{notice('通信サーバーを確認できないよ。');return}}
 if(isBodojan(gameId)){try{const health=await fetch(base+'/api/health',{cache:'no-store'}).then(r=>r.json());if(!supportsBoardServer(health,gameId)){notice(names[gameId]+'の通信サーバー更新待ちだよ。');return}}catch{notice('通信サーバーを確認できないよ。');return}}
 if(room?.phase!=='lobby'||room.hostId!==session?.id)return;send({type:'game',gameId});$('game-change').hidden=true;
});
$('copy').addEventListener('click',async()=>{
 try{await navigator.clipboard.writeText(invite());notice('招待URLをコピーしたよ',true)}
 catch{notice('コピーできなかったよ。コードを友達に教えてね')}
});
$('share').addEventListener('click',async()=>{
 if(navigator.share){try{await navigator.share({title:'放課後ゲーム部 オンラインルーム',url:invite()})}catch{}}
 else $('copy').click();
});
$('leave').addEventListener('click',()=>{
 if(!confirm('部屋から退出する？'))return;
 leaving=true;send({type:'leave'});
 timer=setTimeout(()=>{backToEntry('退出したよ');leaving=false},3000);
});
function resumeSavedRoom(saved){
 clearPreviousRoom();session=saved;$('nickname').value=saved.name||'';
 $('entry').hidden=true;$('room-panel').hidden=false;
 // The explicit room code continues to identify reconnects, including reloads.
 if(isBattle(preferred)&&!supplied){const u=new URL(location.href);u.searchParams.set('room',saved.code);try{history.replaceState(null,'',u.href)}catch{}}
 room={code:saved.code,gameId:'minna-wa-docchi',hostId:null,members:[],maxPlayers:10};
 draw();if(configured)connect();
}
$('resume-room').addEventListener('click',()=>{
 if(entryBusy||!configured||!previousRoom||!canStoreSession())return;
 resumeSavedRoom(previousRoom);
});
try{
 const saved=JSON.parse(sessionStorage.getItem(STORE)||'null');
 if(saved&&/^(?:[0-9]{4}|[A-Z2-9]{8})$/.test(saved.code)&&/^[a-f0-9]{64}$/.test(saved.token)&&(!supplied||supplied===saved.code)){
  // Selecting BODOBAT from its title is a fresh entry. Do not silently
  // restore an old room (possibly another game); allow explicit resumption.
  // Other games and explicit room URLs retain the existing reconnect flow.
  if(isBattle(preferred)&&!supplied)showPreviousRoom(saved);else resumeSavedRoom(saved);
 }
}catch{forgetSession()}
$('entry-loader').hidden=true;busy(false);
if(!configured){notice('オンラインサーバーの接続設定前です。現在準備中のため、まだ部屋には入れないよ。')}
})();
