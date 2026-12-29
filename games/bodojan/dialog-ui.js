/* Shared in-game confirmations and online menu. No game or network state lives here. */
(function(root){
'use strict';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modes={
 cpu:['対局を終了する？','現在の対局は保存されません。','タイトルへ戻る','対局に戻る'],
 stop:['対局を中止する？','全員の現在の対局が終了し、ロビーへ戻ります。','対局を中止する','戻る'],
 leave:['部屋から退室する？','対戦ルームから退出します。','退室する','戻る']
};
function exitMarkup(mode='cpu'){
 const [title,body,yes,no]=modes[mode]||modes.cpu;
 return '<div class="series-exit-confirm" role="alertdialog" aria-modal="true" aria-labelledby="series-exit-title" aria-describedby="series-exit-copy"><h2 id="series-exit-title">'+title+'</h2><p id="series-exit-copy">'+body+'</p><div class="series-exit-actions"><button type="button" id="series-exit-yes" class="red">'+yes+'</button><button type="button" id="series-exit-no" class="gold">'+no+'</button></div><p id="series-exit-status" role="status" hidden></p></div>';
}
function bindExit(panel,yes,no){
 const a=panel.querySelector('#series-exit-yes'),b=panel.querySelector('#series-exit-no');
 if(!a||!b)return;
 a.onclick=()=>{if(a.disabled)return;a.disabled=true;b.disabled=true;yes()};
 b.onclick=()=>{if(!b.disabled)no()};
 b.focus?.({preventScroll:true});
}
function exitStatus(panel,message,busy=false){
 const a=panel.querySelector('#series-exit-yes'),b=panel.querySelector('#series-exit-no'),status=panel.querySelector('#series-exit-status');
 if(a)a.disabled=busy;if(b)b.disabled=busy;
 if(status){status.textContent=message;status.hidden=!message}
}
function localMenu({back='closePop()',rules='showRules()',roles='showRoles()',inventory='showTileInventory()',theme='openThemes()',audio='openAudioSettings("game")',notice='',pauseNote='対局・持ち時間は進行します。'}={}){
 const links=[[rules,'ルール'],[roles,'役一覧'],[inventory,'牌一覧'],[theme,'牌・卓'],[audio,'音量設定']];
 return '<div class="compact-sub game-settings"><div class="compact-subhead"><h2>設定</h2><button onclick="'+escape(back)+'">対局に戻る</button></div><div class="settings-reference">'+links.map(([action,label])=>'<button onclick="'+escape(action)+'">'+label+'</button>').join('')+'</div><button class="red" onclick="confirmExit()">対局を終了する</button><small>'+(notice?escape(notice)+'<br>':'')+escape(pauseNote)+'</small></div>';
}
function onlineMenu({host=false,setup=false,notice='',statusId='online-message',ruleNote=''}={}){
 return '<div class="compact-sub game-settings series-online-menu"><div class="compact-subhead"><h2>オンライン設定</h2><button id="series-online-back">'+(setup?'ロビーに戻る':'対局に戻る')+'</button></div><div class="settings-reference"><button id="series-online-rules">ルール</button><button id="series-online-roles">役一覧</button><button id="series-online-inventory">牌一覧</button><button id="series-online-theme">牌・卓</button><button id="series-online-audio">音量設定</button></div>'+(host&&!setup?'<button id="series-online-stop" class="gold">対局を中止してロビーへ</button>':'')+'<button id="series-online-leave" class="red">部屋から退室する</button><small>'+(ruleNote?escape(ruleNote)+' ・ ':'')+(setup?'退出するまでルームに参加しています。':'対局中も持ち時間は進みます。')+'</small><p id="'+escape(statusId)+'" class="series-online-notice" role="status">'+escape(notice)+'</p></div>';
}
// During peer turns an online user may continue reading or adjusting settings.
// New own-turn / offered actions interrupt reference dialogs, but never an
// explicit leave/stop confirmation (which must await the user's choice).
function keepOnlineDialog(view,{sameRound,ownDecision,resync}){
 if(!sameRound||resync)return false;
 if(['online-exit','plus-online-exit','online-exit-confirm'].includes(view))return true;
 return !ownDecision&&['plus-reference','plus-audio','role-detail','game-settings','rules','roles','tile-inventory','themes','audio'].includes(view);
}
// A terminated match must never depend on optional sound/animation cleanup.
function safeOnlineCleanup(steps){for(const step of steps)try{step()}catch(e){console.warn('対局終了処理:',e)}}
function finishOnlineReturn(url,clear,cleanup=[],transition='end'){
 safeOnlineCleanup(cleanup)
 if(clear)try{sessionStorage.removeItem('houkago-online-session-v1')}catch{}
 try{
  const host=window.bodojanAudioHost;
  if(host&&typeof host.leaveBodojanHostedMatch==='function'&&host.leaveBodojanHostedMatch(window,clear,transition)!==false)return;
 }catch(e){console.warn('ロビー復帰:',e)}
 // A stale bridge must not leave a full-screen iframe on a disabled lobby.
 try{if(window.parent!==window&&new URLSearchParams(location.search).get('hosted')==='1'){window.parent.location.replace(new URL(url,location.href).href);return}}catch{}
 location.replace(url);
}
async function requestOnlineExit(base,session,mode){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{
  const r=await fetch(base+'/api/rooms/'+session.code+'/exit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:session.token,mode}),cache:'no-store',signal:controller.signal});
  const a=await r.json();if(!r.ok||!a.ok)throw Object.assign(Error(a.error||'退出できませんでした'),{status:r.status});
  return a;
 }finally{clearTimeout(timer)}
}
root.BodojanDialogs=Object.freeze({exitMarkup,bindExit,exitStatus,localMenu,onlineMenu,keepOnlineDialog,safeOnlineCleanup,finishOnlineReturn,requestOnlineExit});
})(typeof window!=='undefined'?window:globalThis);
