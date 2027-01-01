// CORE LAB v33: independently auditioned CC0-derived sound-effect mixes.
// Audio is presentation only. No game state, networking, or BGM dependency.
import {SAMPLES} from './se-samples.mjs?v=1';
const VOLUME_KEY='bodo-battle.se-volume',MUTE_KEY='bodo-battle.fx-muted';
export const SE_KEYS=Object.freeze(Object.keys(SAMPLES));
const signatures=Object.freeze({
 goldburst:'skill-yudai',target:'skill-matsu',pinklink:'skill-momo',illusion:'skill-juri',
 awaken:'skill-yumi',precision:'skill-kensuke',thunder:'skill-tommy',revenge:'skill-buchi',
 shieldlink:'skill-eater',shieldbreak:'skill-moe',giant:'skill-riona',reflect:'skill-erinu',
 double:'skill-mai',baton:'skill-miorin',pierce:'skill-kiho',starlight:'skill-ichika',
 phoenix:'skill-karappy',barrier:'skill-core',boostfire:'trump-boost',rallyrise:'trump-rally',
 seallock:'trump-seal',wallguard:'trump-wall',fail:'trump-fail',
 // Legacy room-only supports retain a suitable audio cue. No legacy rules are changed.
 swapturn:'power-up',counterbreak:'trump-seal',mutual:'round-draw',cancelled:'trump-fail',
 'team-tick':'team','team-ready':'start'
});
export const signatureSound=signature=>signatures[signature]??null;
function read(key){try{return globalThis.localStorage?.getItem(key)}catch{return null}}
function write(key,value){try{globalThis.localStorage?.setItem(key,String(value))}catch{}}
export const getSeVolume=()=>{const raw=read(VOLUME_KEY),n=Number(raw);return raw!==null&&raw!==''&&Number.isFinite(n)?Math.max(0,Math.min(100,n)):55};
export const isSeMuted=()=>read(MUTE_KEY)==='1';
let ac=null,master=null,epoch=0,primed=false,resumePending=null;
const bufferPromises=new Map(),active=new Set();
function adjust(){if(!master||!ac)return;try{master.gain.setTargetAtTime(isSeMuted()?0:getSeVolume()/100,ac.currentTime,.02)}catch{}}
export function setSeVolume(value){const n=Math.max(0,Math.min(100,Number(value)||0));write(VOLUME_KEY,n);adjust();return n}
export function setSeMuted(value){write(MUTE_KEY,value?'1':'0');adjust();if(value)stopGameSE()}
function buffer(id){
 if(!bufferPromises.has(id)){
  const p=Promise.resolve().then(()=>{const data=Uint8Array.from(atob(SAMPLES[id]),c=>c.charCodeAt(0));return ac.decodeAudioData(data.buffer)}).catch(e=>{bufferPromises.delete(id);throw e});
  bufferPromises.set(id,p);
 }
 return bufferPromises.get(id);
}
// One audio context for both SE and BGM. Mobile WebViews can give the second
// independently opened audio session exclusive focus, so keep separate gains
// in one session rather than opening two competing contexts.
export function getGameSEContext(){
 const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)throw Error('Web Audio unavailable');
 if(!ac||ac.state==='closed'){
  ac=new C();master=ac.createGain();master.gain.value=isSeMuted()?0:getSeVolume()/100;
  master.connect(ac.destination);bufferPromises.clear();primed=false;resumePending=null;
 }
 return ac;
}
function prime(){
 if(primed||ac?.state!=='running')return;primed=true;
 // Do not start 46 simultaneous native MP3 decoders on a mobile device.
 const first=['select','confirm','back','hit','swing','reveal','turn','draft','team','start'];
 const ids=[...first,...SE_KEYS.filter(id=>!first.includes(id))];
 const context=ac;
 void (async()=>{for(let i=0;i<ids.length&&context===ac;i+=3){
  await Promise.all(ids.slice(i,i+3).map(id=>buffer(id).catch(()=>{})));
 }})();
}
// A touch pointerdown is not a transient activation on every mobile engine.
// Retry resume on subsequent pointerup/touchend/click, even if the previous
// promise remains pending. An unfulfilled early resume must never lock out sound.
export function unlockGameSE(){
 try{
  const context=getGameSEContext();
  if(context.state==='running'){prime();return Promise.resolve(true)}
  const ready=Promise.resolve(context.resume()).then(()=>context.state==='running',()=>false);
  resumePending=ready;
  void ready.then(()=>{if(resumePending===ready)resumePending=null;if(context===ac)prime()});
  return ready;
 }catch{return Promise.resolve(false)}
}
export function stopGameSE(){
 epoch++;
 for(const s of active){try{s.stop()}catch{}}
 active.clear();
}
// Delay is measured against the time the visual phase began. Stop invalidates even
// queued decodes and scheduled attacks so fast-forward/rematch cannot leak stale FX.
export async function playGameSE(id,delay=0,{allowLate=false}={}){
 if(!id||!Object.hasOwn(SAMPLES,id)||!ac||isSeMuted()||getSeVolume()===0||globalThis.document?.hidden)return false;
 const token=epoch,start=ac.currentTime+Math.max(0,delay);
 try{
  if(ac.state!=='running'){
   if(globalThis.navigator?.userActivation?.isActive)void unlockGameSE();
   // Bound a blocked resume attempt; a later valid gesture can retry.
   if(resumePending)await Promise.race([resumePending,new Promise(r=>setTimeout(r,650))]);
   if(ac.state!=='running')return false;
  }
  const data=await buffer(id);
  if(token!==epoch||ac.state!=='running'||isSeMuted()||getSeVolume()===0||globalThis.document?.hidden)return false;
  // Drop audio whose whole cue has become stale, rather than playing it late.
  if(!allowLate&&ac.currentTime-start>Math.min(.35,data.duration))return false;
  const s=ac.createBufferSource();s.buffer=data;s.connect(master);active.add(s);
  s.onended=()=>{active.delete(s);try{s.disconnect()}catch{}};
  s.start(Math.max(ac.currentTime,start));
  return true;
 }catch{return false}
}
export const playSignatureSE=signature=>playGameSE(signatureSound(signature));
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.hidden)stopGameSE()});
if(typeof window!=='undefined')window.addEventListener('pagehide',stopGameSE);
