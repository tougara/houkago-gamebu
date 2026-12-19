// Game-only adapter for the approved v2 audition sounds. No sound can change
// a game state or delay a move. The same renderer is used in both editions.
import {SEPlayer,DEAL_INTERVAL,SE_ITEMS} from './sfx-v2.mjs?v=2';

export class GameAudio {
 constructor({player=new SEPlayer(),enabled=()=>true,unlockEnabled=enabled,visible=()=>true,now=()=>performance.now(),onStateChange=()=>{}}={}){
  this.player=player;this.enabled=enabled;this.unlockEnabled=unlockEnabled;this.visible=visible;this.now=now;this.onStateChange=onStateChange;
  this.levels={master:55,tiles:100,scene:100,timer:100};this.generation=0;this.unlocking=null;this.gestureAt=-Infinity;this.last=new Map();
 }
 allowed(preview=false){return (preview?this.unlockEnabled():this.enabled())&&this.visible()}
 setLevels(levels){for(const key of Object.keys(this.levels)){if(Number.isFinite(levels?.[key]))this.levels[key]=Math.max(0,Math.min(100,levels[key]))}this.player.setVolume?.(this.levels.master/100)}
 category(id){return id==='clock'||id==='clock-end'?'timer':['button','select','draw','discard','deal','sort','stick','reveal'].includes(id)?'tiles':'scene'}
 ready(){return this.player.context?.state==='running'}
 gesture(){
  // Audio activation is a local browser permission, not a network action.
  // A tap during WebSocket connection/reconnection is still a valid gesture.
  if(!this.unlockEnabled()||!this.visible()||this.ready())return;
  this.gestureAt=this.now();
  // Safari can leave resume() pending until a later trusted touch-end. Retry
  // on that gesture instead of letting the earlier pending promise block it.
  try{
   const pending=Promise.resolve(this.player.unlock()).catch(()=>{});
   this.unlocking=pending;
   pending.finally(()=>{if(this.unlocking===pending)this.unlocking=null;this.onStateChange()});
  }catch{this.onStateChange()}
 }
 stop(){this.generation++;this.last.clear();try{this.player.stop()}catch{}}
 play(id,dealStep=null,preview=false){
  if(!this.allowed(preview)||!SE_ITEMS.some(x=>x[0]===id))return;
  if(id==='deal'&&(!Number.isInteger(dealStep)||dealStep<0||dealStep>8))return;
  const at=this.now(),generation=this.generation;
  const minGap=id==='select'?55:id==='button'?65:0;
  if(minGap&&at-(this.last.get(id)??-Infinity)<minGap)return;
  this.last.set(id,at);
  const run=()=>{
   if(generation!==this.generation||!this.allowed(preview)||this.now()-at>250||this.player.context?.state!=='running')return;
   try{
    const level=this.levels[this.category(id)]/100;if(level===0||this.levels.master===0)return;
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
  if(this.player.context?.state==='running')run();
  else if(this.unlocking&&at-this.gestureAt<350)this.unlocking.then(run);
 }
}

if(typeof window!=='undefined'&&typeof document!=='undefined'){
 const changed=()=>window.refreshBodojanSEButtons?.();
 const game=new GameAudio({enabled:()=>window.bodojanSEEnabled?.()!==false,unlockEnabled:()=>window.bodojanSEUnlockEnabled?.()!==false,visible:()=>!document.hidden,onStateChange:changed});
 window.BodojanSE=game;
 game.setLevels(window.bodojanAudioSettings?.());
 // No autoplay: leave the AudioContext suspended until a real gesture.
 for(const event of ['pointerdown','pointerup','keydown','click'])document.addEventListener(event,e=>{
  // SE's own click handler must decide whether this is activation or mute.
  if(e.isTrusted&&!e.target?.closest?.('[data-se-toggle]')&&(event!=='pointerdown'||e.pointerType==='mouse'))game.gesture();
 },true);
 document.addEventListener('click',e=>{
  const b=e.target?.closest?.('button');
  if(!e.isTrusted||!b||b.disabled||b.matches('[data-se-toggle],[data-se-preview],.decision-main'))return;
  game.play('button');
 },true);
 // Native dropdowns do not consistently bubble a button click.
 document.addEventListener('change',e=>{if(e.isTrusted&&e.target?.matches?.('select'))game.play('button')},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)game.stop()});
 window.addEventListener('pagehide',()=>game.stop());
 changed();
}
