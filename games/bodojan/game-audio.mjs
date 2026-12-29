// Game-only adapter for the approved v2 effects and supplied voices. No sound can change
// a game state or delay a move. The same renderer is used in both editions.
import {SEPlayer,DEAL_INTERVAL,SE_ITEMS} from './sfx-v2.mjs?v=7';
import './cv-juri.js?v=2';
const JURI_VOICES=globalThis.BodojanJuriVoiceIds;

export const VOICE_IDS=Object.freeze(['start','reach','ron','tsumo','title-blacklist','title-classic','first-place','first-place-high']);
export const PLUS_VOICE_IDS=Object.freeze(['pon','title-plus']);
// Register a CV only after its supplied recording is installed here.
export const DORA_DISCARD_CVS=Object.freeze(['yudai','kiho','ichika','momo']);
export const DX_TITLE_CVS=Object.freeze(['yudai','kiho','ichika']);
const EXTRA_GAME_VOICE_IDS=Object.freeze(['dora-discard','title-dx']);
// Only DX has live Chi/Kan. Other titles retain preview access. Kan2 is
// an internal alternate recording selected by the logical Kan call.
const DX_CALL_VOICE_IDS=Object.freeze(['kan','chi']);
const PLUS_PREVIEW_ONLY=Object.freeze([...DX_CALL_VOICE_IDS,'kan2']);
const VICTORY_VOICE_IDS=Object.freeze(['first-place','first-place-high']);
export function victoryVoiceAge(id,preview=false){return preview||VICTORY_VOICE_IDS.includes(id)?5000:id.startsWith('title-')?3000:id==='start'?2500:DX_CALL_VOICE_IDS.includes(id)||id==='pon'?1200:500}
// Fetch small, locally hosted recordings ahead of the first gesture. Decode
// after the same trusted Web Audio activation used for the original effects.
function decodeVoice(context,bytes){
 return new Promise((resolve,reject)=>{
  // WebKit's older callback form and current Promise form can coexist.
  try{const result=context.decodeAudioData(bytes.slice(0),resolve,reject);if(result?.then)result.then(resolve,reject)}catch(error){reject(error)}
 })
}
export class VoiceBank {
 constructor(fetcher=url=>fetch(url),cv="ichika",lazy=false,series=false){
  this.fetcher=fetcher;this.plusWarm=lazy;this.urls=new Map();this.bytes=new Map();this.decoded=new Map();this.failed=new Set();this.retryAt=new Map();
  for(const id of VOICE_IDS){
   if(cv==='juri'&&!JURI_VOICES.includes(id))continue;
   const names={"kiho":["対局開始きほ","リーチきほ","ロンきほ","ツモきほ","ブラックリスト雀きほ","ボド雀きほ","みんなに自慢しちゃおうきほ"],"yudai":["対局開始！ゆ","リーチゆ","ロンゆ","ツモゆ","ブラックリスト雀！ゆ","ボド雀ゆ","当然の結果だ…ゆ"]};
   if(id==='first-place-high'&&cv!=='momo'&&cv!=='juri')continue;
   const url=new URL(cv==='juri'?'./voices/juri/'+id+'.m4a':cv==='momo'?'./voices/momo/'+id+'.m4a':names[cv]?'../../'+encodeURIComponent(names[cv][VOICE_IDS.indexOf(id)])+'.m4a':'./voices/'+id+'.mp3?v=55',import.meta.url);
   // All supplied CV recordings were checked and their pre-speech silence trimmed.
   url.searchParams.set('v',cv==='juri'?'1':cv==='yudai'&&['start','reach','first-place'].includes(id)?'119':'100');
   this.urls.set(id,url);if(!lazy)this.prefetch(id);
  }
  if(DX_TITLE_CVS.includes(cv))this.urls.set('title-dx',new URL('./voices/dx/'+cv+'/title-dx.m4a?v=1',import.meta.url));
  if(DORA_DISCARD_CVS.includes(cv))this.urls.set('dora-discard',new URL('./voices/plus/'+cv+'/dora-discard.m4a?v=1',import.meta.url));
  // Extra recordings are shared for series previews. Kan/chi remain preview-only
  // until those calls are added to gameplay. Momo has two recorded Kan takes.
  if((lazy||series)&&['ichika','yudai','kiho','momo'].includes(cv))for(const id of [...PLUS_VOICE_IDS,'kan','chi',...(cv==='momo'?['kan2']:[])])
   this.urls.set(id,new URL('./voices/plus/'+cv+'/'+id+'.m4a?v='+(cv==='ichika'&&id==='chi'?'117':cv==='momo'?'105':'100'),import.meta.url));
  if(cv==='juri'&&(lazy||series))for(const id of [...PLUS_VOICE_IDS,...PLUS_PREVIEW_ONLY])if(JURI_VOICES.includes(id))
   this.urls.set(id,new URL('./voices/plus/juri/'+id+'.m4a?v=1',import.meta.url));
 }
 // Logical Kan chooses between the supplied takes. A known failed take is
 // skipped so a preview cannot get stuck on an unavailable recording.
 assetId(id,rng=Math.random){if(id!=='kan'||!this.urls.has('kan2'))return id;const a=['kan','kan2'].filter(x=>this.canAttempt(x));return a.length?a[Math.min(a.length-1,Math.floor(rng()*a.length))]:id}
 // A failed connection must not silence a CV for the lifetime of the tab.
 // Only retry on the next normal request, after a short cooldown; missing
 // files and invalid encodings remain cached until an explicit user preview.
 canAttempt(id){return !this.failed.has(id)||(this.retryAt.has(id)&&Date.now()>=this.retryAt.get(id))}
 recordFailure(id,retryable){this.failed.add(id);if(retryable)this.retryAt.set(id,Date.now()+1000);else this.retryAt.delete(id);return null}
 resetFailure(id){this.failed.delete(id);this.retryAt.delete(id);this.bytes.delete(id);this.decoded.delete(id)}
 reopenFailure(id){if(this.failed.has(id)&&this.canAttempt(id))this.resetFailure(id)}
 prefetch(id){
  if(!this.urls.has(id))return Promise.resolve(null);
  this.reopenFailure(id);
  if(!this.bytes.has(id))this.bytes.set(id,Promise.resolve().then(()=>this.fetcher(this.urls.get(id))).then(r=>{if(!r.ok){const error=Error('Voice unavailable');error.status=r.status??0;throw error}return r.arrayBuffer()}).catch(error=>this.recordFailure(id,error?.status===undefined||error.status===408||error.status===429||error.status>=500)));
  return this.bytes.get(id);
 }
 load(id,context){
  if(!this.urls.has(id))return Promise.resolve(null);
  this.reopenFailure(id);
  if(!this.decoded.has(id))this.decoded.set(id,this.prefetch(id).then(bytes=>bytes?decodeVoice(context,bytes):null).catch(error=>this.recordFailure(id,['AbortError','InvalidStateError','NotAllowedError'].includes(error?.name))));
  return this.decoded.get(id);
 }
 warm(context){for(const id of this.urls.keys())if(!PLUS_PREVIEW_ONLY.includes(id)&&(this.plusWarm||!PLUS_VOICE_IDS.includes(id)))this.load(id,context)}
}

export class GameAudio {
 constructor({player=new SEPlayer(),enabled=()=>true,unlockEnabled=enabled,visible=()=>true,titleAllowed=()=>true,now=()=>performance.now(),onStateChange=()=>{},voices=null}={}){
  this.player=player;this.enabled=enabled;this.unlockEnabled=unlockEnabled;this.visible=visible;this.titleAllowed=titleAllowed;this.now=now;this.onStateChange=onStateChange;
  this.voices=voices;this.voiceToken=0;this.voiceSource=null;this.voiceGain=null;
  this.levels={master:55,tiles:100,scene:100,timer:100,voice:100};this.generation=0;this.unlocking=null;this.gestureAt=-Infinity;this.last=new Map();this.activated=false;this.lastRecovery=-Infinity;this.queued=[];this.watchedContext=null;
 }
 allowed(preview=false){return (preview?this.unlockEnabled():this.enabled())&&this.visible()}
 setLevels(levels){for(const key of Object.keys(this.levels)){if(Number.isFinite(levels?.[key]))this.levels[key]=Math.max(0,Math.min(100,levels[key]))}this.player.setVolume?.(this.levels.master/100);if(this.voiceGain)this.voiceGain.gain.value=this.levels.voice/100;if(!this.levels.voice||!this.levels.master)this.stopVoice()}
 category(id){return id==='clock'||id==='clock-end'?'timer':['button','select','draw','discard','deal','sort','stick','reveal'].includes(id)?'tiles':'scene'}
 ready(){return this.player.context?.state==='running'}
 warmReady(){
  this.prepareStart?.();this.prepareVictory?.();this.warmCVs?.();
  if(!this.deferVoiceWarm)this.voices?.warm(this.player.context)
 }
 flush(){
  if(!this.ready())return;
  const jobs=this.queued;this.queued=[];for(const job of jobs)job.run()
 }
 watchContext(){
  const ctx=this.player.context;if(!ctx||ctx===this.watchedContext)return;
  this.watchedContext=ctx;
  ctx.addEventListener?.('statechange',()=>{
   if(ctx!==this.player.context)return;
   if(this.ready()){this.flush();this.warmReady();this.onStateChange()}
   else if(this.visible())this.recover()
  })
 }
 activate(trusted){
  if(!this.unlockEnabled()||!this.visible())return;
  if(trusted)this.activated=true;
  if(this.ready()){this.watchContext();this.flush();if(trusted)this.warmReady();return}
  if(!this.activated)return;
  const at=this.now();
  if(!trusted&&at-this.lastRecovery<750)return;
  this.lastRecovery=at;this.gestureAt=at;
  // A pending resume on iOS may not resolve until a later trusted touch.
  // Retry on that touch; queued cues are flushed just once, not bound to
  // a particular (possibly never-settled) resume promise.
  try{
   const pending=Promise.resolve(this.player.unlock(trusted)).catch(()=>{});
   this.unlocking=pending;this.watchContext();
   pending.finally(()=>{
    if(this.unlocking===pending)this.unlocking=null;
    if(this.ready()){this.flush();this.warmReady()}this.onStateChange()
   })
  }catch{this.onStateChange()}
 }
 gesture(){this.activate(true)}
 recover(){this.activate(false)}
 enqueue(run,cancel=()=>{}){
  // No replay before the first actual activation. Bound the queue so a
  // long interruption cannot accumulate cues. Every run checks its age.
  if(!this.activated||!this.unlocking)return false;
  if(this.queued.length>=24)this.queued.shift().cancel();
  this.queued.push({run,cancel});return true
 }
 stopVoice(){this.voiceToken++;const old=this.voiceSource;this.voiceSource=null;this.voiceGain=null;if(old)try{old.stop()}catch{}}
 stop(){this.generation++;const dropped=this.queued;this.queued=[];for(const job of dropped)try{job.cancel()}catch{}this.last.clear();this.stopVoice();try{this.player.stop()}catch{}}
 playVoice(id,preview=false,cv=null,onComplete=null,options=null){
  const bank=cv?this.getCVBank?.(cv)||this.voices:this.voices;
  // A delayed title decode must not cross the home-to-match boundary.
  // Explicit user previews remain available even during a match.
  const allowed=()=>this.allowed(preview)&&(preview||!id?.startsWith?.('title-')||this.titleAllowed());
  const asset=bank?.assetId?.(id)||id;
  if(![...VOICE_IDS,...PLUS_VOICE_IDS,...EXTRA_GAME_VOICE_IDS,...(preview?PLUS_PREVIEW_ONLY:options?.dxCall===true?DX_CALL_VOICE_IDS:[])].includes(id)||!bank||(bank.urls&&!bank.urls.has(asset))||(bank.failed?.has(asset)&&!bank.canAttempt?.(asset))||!allowed()||!this.levels.master||!this.levels.voice)return false;
  let completed=false;const finish=ok=>{if(!completed){completed=true;onComplete?.(ok)}};
  const at=this.now(),maxAge=victoryVoiceAge(id,preview);this.stopVoice();const token=this.voiceToken,generation=this.generation;
  const valid=()=>token===this.voiceToken&&generation===this.generation&&allowed()&&this.levels.master&&this.levels.voice&&this.ready()&&this.now()-at<=maxAge;
  const run=async()=>{
   if(!valid()){finish(false);return}
   try{
    const p=this.player,buffer=await bank.load(asset,p.context);if(!buffer||!valid()){finish(false);return}
    const source=p.context.createBufferSource(),gain=p.context.createGain();
    source.buffer=buffer;gain.gain.value=this.levels.voice/100;source.connect(gain);gain.connect(p.gain);
    this.voiceSource=source;this.voiceGain=gain;
    source.onended=()=>{if(this.voiceSource===source){this.voiceSource=null;this.voiceGain=null}source.disconnect();gain.disconnect();finish(token===this.voiceToken&&generation===this.generation)};
    source.start(p.context.currentTime);
   }catch{finish(false)/* A failed recording has no effect on play. */}
  };
  if(this.ready()){void run();return true}
  this.recover();
  if(this.ready()){void run();return true}
  const queued=this.enqueue(run,()=>finish(false));if(!queued)finish(false);return queued;
 }
 play(id,dealStep=null,preview=false,voice=null,cv=null,options=null){
  if(!this.allowed(preview)||!SE_ITEMS.some(x=>x[0]===id))return;
  if(id==='deal'&&(!Number.isInteger(dealStep)||dealStep<0||dealStep>8))return;
  const at=this.now(),generation=this.generation;
  const minGap=id==='select'?55:id==='button'?65:0;
  if(minGap&&at-(this.last.get(id)??-Infinity)<minGap)return;
  this.last.set(id,at);
  const voiced=voice?this.playVoice(voice,preview,cv,null,options):false;
  const run=()=>{
   if(generation!==this.generation||!this.allowed(preview)||this.now()-at>(id==='start'?2000:250)||this.player.context?.state!=='running')return;
   try{
    const level=this.levels[this.category(id)]/100*(voiced ? 0.40 : 1);if(level===0||this.levels.master===0)return;
    if(id!=='deal'&&level===1){this.player.play(id,'standard');return}
    // Play only the part of the nine-hit sample whose tile just appeared.
    // This follows actual animation steps, even with a slow device/reconnect.
    const p=this.player,source=p.context.createBufferSource();
    source.buffer=p.buffer(id,'standard');
    const gain=level===1?null:p.context.createGain();if(gain){gain.gain.value=level;source.connect(gain);gain.connect(p.gain)}else source.connect(p.gain);
    const offset=id==='deal'?dealStep*DEAL_INTERVAL:0;
    const duration=id==='deal'?Math.min(DEAL_INTERVAL,source.buffer.duration-offset):source.buffer.duration;
    p.active.add(source);source.onended=()=>{p.active.delete(source);source.disconnect();gain?.disconnect()};
    source.start(p.context.currentTime,offset,duration);
   }catch{/* Unsupported audio or a hidden tab must never interrupt gameplay. */}
  };
  if(this.ready())run();
  else{this.recover();if(this.ready())run();else this.enqueue(run)}
 }
}

if(typeof window!=='undefined'&&typeof document!=='undefined'){
 const changed=()=>{window.refreshBodojanSEButtons?.();window.onBodojanAudioReady?.()};
 const staged=window.bodojanAudioProfile==='plus';
 const hosted=window.bodojanAudioHost?.BodojanSE;
 const game=hosted||new GameAudio({voices:new VoiceBank(undefined,'ichika',staged,true),enabled:()=>window.bodojanSEEnabled?.()!==false,unlockEnabled:()=>window.bodojanSEUnlockEnabled?.()!==false,visible:()=>!document.hidden,titleAllowed:()=>{const state=window.bodojanBGMState?.();return !state||(!state.preview&&state.connected!==false&&(state.phase==null||state.phase==='setup'))},onStateChange:changed});
 window.BodojanSE=game;
 if(!hosted){
 game.deferVoiceWarm=staged;
 const banks=new Map([['ichika',game.voices]]);
 game.getCVBank=cv=>{if(!['ichika','kiho','yudai','momo','juri'].includes(cv))cv='ichika';if(!banks.has(cv))banks.set(cv,new VoiceBank(undefined,cv,staged,true));return banks.get(cv)};
 game.setCV=cv=>{if(!['ichika','kiho','yudai','momo','juri'].includes(cv))cv='ichika';if(!banks.has(cv))banks.set(cv,new VoiceBank(undefined,cv,staged,true));if(game.voices!==banks.get(cv)){game.stopVoice();game.voices=banks.get(cv)}game.voices.prefetch('start');game.prepareVictory?.(cv);game.voices.prefetch('title-plus');game.voices.prefetch('title-dx');game.voices.prefetch('title-classic');game.voices.prefetch('title-blacklist');if(game.ready()){game.voices.load('start',game.player.context);game.voices.load('title-plus',game.player.context);game.voices.load('title-dx',game.player.context);if(!staged)game.voices.warm(game.player.context)}};
 game.prepareVictory=(cv=window.bodojanAudioSettings?.()?.cv)=>{const bank=game.getCVBank(cv);return Promise.all(VICTORY_VOICE_IDS.filter(id=>bank.urls.has(id)).map(id=>game.ready()?bank.load(id,game.player.context):bank.prefetch(id)))};
 game.prepareStart=(cv=window.bodojanAudioSettings?.()?.cv)=>{const bank=game.getCVBank(cv);return game.ready()?bank.load('start',game.player.context):bank.prefetch('start')};
 for(const cv of ['ichika','kiho','yudai','momo','juri'])game.getCVBank(cv);
 let warmed=false;
 game.warmCVs=()=>{
  if(warmed||!game.ready())return;
  const state=window.bodojanBGMState?.();
  if(staged&&(state?.phase==='setup'||state?.preview||!state?.phase))return;
  warmed=true;
  if(!staged){for(const bank of banks.values())bank.warm(game.player.context);return}
  // Prime one gameplay voice at a time. Avoid a fetch/decode burst during the intro.
  const own=window.bodojanAudioSettings?.()?.cv||'ichika';
  const jobs=[own,...[...banks.keys()].filter(cv=>cv!==own)].flatMap(cv=>['start','reach','ron','tsumo',...(game.getCVBank(cv).urls.has('pon')?['pon']:[]),...(game.getCVBank(cv).urls.has('dora-discard')?['dora-discard']:[])].map(id=>[cv,id]));
  const next=()=>{if(!jobs.length)return;const [cv,id]=jobs.shift();game.getCVBank(cv).load(id,game.player.context).finally(()=>setTimeout(next,100))};
  setTimeout(next,300);
 };
 game.setCV(window.bodojanAudioSettings?.()?.cv);
 game.setLevels(window.bodojanAudioSettings?.());
 }else{game.setCV(window.bodojanAudioSettings?.()?.cv);game.setLevels(window.bodojanAudioSettings?.())}
 // No autoplay: leave the AudioContext suspended until a real gesture.
 for(const event of ['pointerdown','pointerup','touchend','keydown','click'])document.addEventListener(event,e=>{
  // SE's own click handler must decide whether this is activation or mute.
  if(e.isTrusted&&!e.target?.closest?.('[data-se-toggle]')&&(event!=='pointerdown'||e.pointerType==='mouse'))game.gesture();
 },true);
 document.addEventListener('click',e=>{
  const b=e.target?.closest?.('button');
  if(!e.isTrusted||!b||b.disabled||b.matches('[data-se-toggle],[data-se-preview],[data-cv-preview],[data-bgm-toggle],[data-bgm-preview],[data-title-enter],.decision-main'))return;
  game.play('button');
 },true);
 // Native dropdowns do not consistently bubble a button click.
 document.addEventListener('change',e=>{if(e.isTrusted&&e.target?.matches?.('select'))game.play('button')},true);
 if(!hosted){
  document.addEventListener('visibilitychange',()=>{if(document.hidden)game.stop();else game.recover()});
  window.addEventListener('pagehide',()=>game.stop());
  window.addEventListener('pageshow',()=>game.recover());window.addEventListener('focus',()=>game.recover());window.addEventListener('online',()=>{game.recover();if(game.ready())game.warmReady()})
 }
 // A restored online game may arrive before a tap in this document.
 // Reuse an existing setting/ready button instead of overlaying the table.
 // The ordinary button still performs its original action and its existing
 // trusted tap unlocks both players; the short label and inset outline do
 // not increase the allocated space or cover a tile/character.
 let unavailableSince=0,retry=null;
 function restoreRetry(){
  if(!retry)return;const {button,label,title,aria,style}=retry;
  if(label!==null)button.textContent=label;
  if(title===null)button.removeAttribute('title');else button.setAttribute('title',title);
  if(aria===null)button.removeAttribute('aria-label');else button.setAttribute('aria-label',aria);
  button.style.boxShadow=style;button.removeAttribute('data-bodojan-audio-retry');retry=null;
 }
 function findRetry(playing){
  const candidates=playing?document.querySelectorAll('#game > header button[onclick="openGameSettings()"]'):
   document.querySelectorAll('#home-audio,button[onclick="openAudioSettings()"],#audio-settings,#ready');
  return [...candidates].find(b=>!b.disabled&&b.getBoundingClientRect().width>0&&b.getBoundingClientRect().height>0)||null;
 }
 function showRetry(button){
  if(retry?.button===button)return;restoreRetry();if(!button)return;
  const lobby=button.id==='ready',label=lobby?null:button.textContent;
  retry={button,label,title:button.getAttribute('title'),aria:button.getAttribute('aria-label'),style:button.style.boxShadow};
  // Keep the existing Japanese character count. In the compact in-game
  // header "設定" becomes "音声" (same two glyphs); title "音量設定"
  // becomes "音声有効". The lobby Ready label must remain unchanged.
  if(!lobby)button.textContent=label.trim().length>=4?'音声有効':'音声';
  button.title=lobby?'準備完了・端末の音声も有効化':'端末の音声を有効化・設定を開く';
  button.setAttribute('aria-label',button.title);button.setAttribute('data-bodojan-audio-retry','');
  button.style.boxShadow='inset 0 0 0 2px #e9c867';
 }
 function refreshRetry(){
  const state=window.bodojanBGMState?.(),prefs=window.bodojanAudioSettings?.()||{},music=window.BodojanBGM;
  const child=document.querySelector('#plus-match-frame,#board-online-frame,#bodojan-series-frame');
  const phase=state?.phase,playing=['turn','draw','resolve','ron','dealing','sorting','ready'].includes(phase);
  const expectedSE=prefs.enabled!==false&&!!prefs.master&&[prefs.tiles,prefs.scene,prefs.voice,prefs.timer].some(v=>v!==0);
  const expectedBGM=!!(music&&prefs.bgmEnabled!==false&&prefs.master&&prefs.bgm&&music.track);
  const available=(!expectedSE||game.ready())&&(!expectedBGM||music.unlocked&&!music.blocked&&!music.retryBlocked&&(!music.context||music.context.state==='running'));
  const needs=!!(!document.hidden&&!child&&!state?.entry&&!state?.preview&&state?.connected!==false&&!available&&(playing||game.activated||music?.unlocked));
  if(!needs){unavailableSince=0;restoreRetry();return}
  unavailableSince=unavailableSince||Date.now();
  if(Date.now()-unavailableSince>=1200)showRetry(findRetry(playing));
 }
 // The ordinary click handler also continues to open settings or Ready.
 // This explicit call covers the existing trusted-tap recovery route.
 document.addEventListener('click',e=>{if(e.isTrusted&&e.target?.closest?.('[data-bodojan-audio-retry]')){
  game.gesture();window.syncBodojanBGM?.();window.BodojanBGM?.gesture();
 }},true);
 setInterval(refreshRetry,500);refreshRetry();
 changed();window.syncBodojanTitleEntryReady?.();
}

