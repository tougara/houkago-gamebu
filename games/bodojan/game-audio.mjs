// Game-only adapter for the approved v2 audition sounds. No sound can change
// a game state or delay a move. The same renderer is used in both editions.
import {SEPlayer,DEAL_INTERVAL,SE_ITEMS} from './sfx-v2.mjs?v=2';

export class GameAudio {
 constructor({player=new SEPlayer(),enabled=()=>true,visible=()=>true,now=()=>performance.now()}={}){
  this.player=player;this.enabled=enabled;this.visible=visible;this.now=now;
  this.generation=0;this.unlocking=null;this.gestureAt=-Infinity;this.last=new Map();
 }
 allowed(){return this.enabled()&&this.visible()}
 gesture(){
  if(!this.allowed()||this.player.context?.state==='running')return;
  this.gestureAt=this.now();
  if(!this.unlocking){
   // Calling resume must occur in the actual pointer/keyboard event, not in a
   // network callback. Failed unlocks are retried on the next gesture.
   try{this.unlocking=Promise.resolve(this.player.unlock()).catch(()=>{}).finally(()=>{this.unlocking=null})}catch{}
  }
 }
 stop(){this.generation++;this.last.clear();try{this.player.stop()}catch{}}
 play(id,dealStep=null){
  if(!this.allowed()||!SE_ITEMS.some(x=>x[0]===id))return;
  if(id==='deal'&&(!Number.isInteger(dealStep)||dealStep<0||dealStep>8))return;
  const at=this.now(),generation=this.generation;
  const minGap=id==='select'?55:id==='button'?65:0;
  if(minGap&&at-(this.last.get(id)??-Infinity)<minGap)return;
  this.last.set(id,at);
  const run=()=>{
   if(generation!==this.generation||!this.allowed()||this.now()-at>250||this.player.context?.state!=='running')return;
   try{
    if(id!=='deal'){this.player.play(id,'standard');return}
    // Play only the part of the nine-hit sample whose tile just appeared.
    // This follows actual animation steps, even with a slow device/reconnect.
    const p=this.player,source=p.context.createBufferSource();
    source.buffer=p.buffer('deal','standard');source.connect(p.gain);
    const offset=dealStep*DEAL_INTERVAL;
    const duration=Math.min(DEAL_INTERVAL,source.buffer.duration-offset);
    p.active.add(source);source.onended=()=>{p.active.delete(source);source.disconnect()};
    source.start(p.context.currentTime,offset,duration);
   }catch{/* Unsupported audio or a hidden tab must never interrupt gameplay. */}
  };
  if(this.player.context?.state==='running')run();
  else if(this.unlocking&&at-this.gestureAt<350)this.unlocking.then(run);
 }
}

if(typeof window!=='undefined'&&typeof document!=='undefined'){
 const game=new GameAudio({enabled:()=>window.bodojanSEEnabled?.()!==false,visible:()=>!document.hidden});
 window.BodojanSE=game;
 // No autoplay: leave the AudioContext suspended until a real gesture.
 for(const event of ['pointerdown','pointerup','keydown','click'])document.addEventListener(event,e=>{
  if(e.isTrusted)game.gesture();
 },true);
 document.addEventListener('click',e=>{
  const b=e.target?.closest?.('button');
  if(!e.isTrusted||!b||b.disabled||b.matches('[data-se-toggle],.decision-main'))return;
  game.play('button');
 },true);
 // Native dropdowns do not consistently bubble a button click.
 document.addEventListener('change',e=>{if(e.isTrusted&&e.target?.matches?.('select'))game.play('button')},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)game.stop()});
 window.addEventListener('pagehide',()=>game.stop());
}
