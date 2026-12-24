// A single, local, independently mutable music player for both game modes.
export const TRACKS=Object.freeze({'title-classic':'title-blacklist.mp3','title-blacklist':'title-classic.mp3',match:'match.mp3',reach:'reach.mp3','title-plus':'plus/title.pack?v=1','match-plus':'plus/match.pack?v=1','reach-plus':'plus/reach.pack?v=1'});
export function selectTrack({classic=false,plus=false,phase=null,reach=false,connected=true,preview=false}={}){
 if(preview||!connected)return null;
 if(phase===null||phase==='setup')return plus?'title-plus':classic?'title-classic':'title-blacklist';
 if(['turn','resolve','ron','draw'].includes(phase))return plus?(reach?'reach-plus':'match-plus'):(reach?'reach':'match');
 return null;
}
// Plus music is bundled as converted, encrypted game data, not a standalone
// downloadable music file. Only resolve the audio URL for the running player.
const packed=track=>['title-plus','match-plus','reach-plus'].includes(track);
export async function resolvePackedTrack(url){
 const response=await fetch(url);
 if(!response.ok)throw new Error('BGM data unavailable');
 const data=new Uint8Array(await response.arrayBuffer());
 if(data.length<=16)throw new Error('Invalid BGM data');
 const key=await crypto.subtle.importKey('raw',Uint8Array.from([138,245,230,229,127,181,75,195,163,142,112,161,168,155,115,49]),'AES-CTR',false,['decrypt']);
 const bytes=await crypto.subtle.decrypt({name:'AES-CTR',counter:data.slice(0,16),length:128},key,data.slice(16));
 return URL.createObjectURL(new Blob([bytes],{type:'audio/mp4'}));
}
export class Music{
 constructor({media,contextFactory,root=new URL('./bgm/',import.meta.url),visible=()=>true,resolveTrack=resolvePackedTrack}){
  this.media=media;this.contextFactory=contextFactory;this.root=root;this.visible=visible;this.resolveTrack=resolveTrack;this.packedCache=new Map();this.ready=true;this.loading=null;
  this.track=null;this.unlocked=false;this.enabled=true;this.master=55;this.level=60;this.media.loop=true;this.media.preload='none';this.pending=null;this.generation=0;
 }
 setSettings(p={}){if(Number.isFinite(p.master))this.master=p.master;if(Number.isFinite(p.bgm))this.level=p.bgm;if(typeof p.bgmEnabled==='boolean')this.enabled=p.bgmEnabled;this.volume();this.sync()}
 volume(){const value=Math.max(0,Math.min(1,this.master*this.level/10000))*(this.ducked?0.35:1);if(this.gain)this.gain.gain.value=value;else try{this.media.volume=value}catch{}}
 gesture(){
  if(!this.visible())return;
  this.unlocked=true;
  if(!this.context&&this.contextFactory)try{this.context=this.contextFactory();const source=this.context.createMediaElementSource(this.media);this.gain=this.context.createGain();source.connect(this.gain);this.gain.connect(this.context.destination);this.volume()}catch{}
  try{this.context?.resume()?.catch(()=>{})}catch{}
  this.sync();
 }
 getPacked(track){
  if(!this.packedCache.has(track)){
   const pending=Promise.resolve().then(()=>this.resolveTrack(new URL(TRACKS[track],this.root).href));
   this.packedCache.set(track,pending);
   pending.catch(()=>{if(this.packedCache.get(track)===pending)this.packedCache.delete(track)});
  }
  return this.packedCache.get(track);
 }
 warmPlus(track){
  if(globalThis.navigator?.connection?.saveData||/2g$/.test(globalThis.navigator?.connection?.effectiveType||''))return;
  const next=track==='title-plus'?'match-plus':track==='match-plus'?'reach-plus':null;
  if(next)this.getPacked(next).catch(()=>{});
 }
 loadPacked(){
  if(this.loading||this.ready||!packed(this.track))return;
  const gen=this.generation,track=this.track,pending=this.getPacked(track);
  this.loading=pending;
  pending.then(src=>{
   if(gen!==this.generation)return;
   this.loading=null;this.media.src=src;this.ready=true;this.sync();
   if(this.enabled&&this.unlocked)this.warmPlus(track);
  },()=>{if(gen===this.generation)this.loading=null});
 }
 setTrack(track){
  if(track===this.track)return;
  this.track=track;this.generation++;this.pending=null;this.loading=null;this.ready=!packed(track);this.media.pause();
  if(!track||packed(track))this.media.removeAttribute('src');
  else this.media.src=new URL(TRACKS[track],this.root).href;
  if(packed(track)&&this.enabled)this.loadPacked();
  this.sync();
 }
 sync(){
  if(!this.enabled||!this.track||!this.visible()||!this.unlocked||!this.master||!this.level){this.media.pause();return}
  if(!this.ready){this.loadPacked();return}
  if(!this.media.paused||this.pending)return;
  const gen=this.generation;
  if(packed(this.track))this.warmPlus(this.track);
  try{const pending=Promise.resolve(this.media.play());this.pending=pending;pending.catch(()=>{}).finally(()=>{if(this.pending===pending)this.pending=null;if(gen!==this.generation||!this.enabled||!this.visible()||!this.track||!this.master||!this.level){if(gen===this.generation)this.media.pause()}})}catch{}
 }
 duck(ms=1100){this.ducked=true;this.volume();clearTimeout(this.duckTimer);this.duckTimer=setTimeout(()=>{this.ducked=false;this.volume()},ms)}
}
if(typeof window!=='undefined'&&typeof document!=='undefined'){
 const context=window.AudioContext||window.webkitAudioContext;
 const hosted=window.bodojanAudioHost?.BodojanBGM;
 const music=hosted||new Music({media:new Audio(),contextFactory:context?()=>new context():null,visible:()=>!document.hidden});
 window.BodojanBGM=music;
 const sync=hosted?()=>window.bodojanAudioHost.syncBodojanBGM?.():()=>{const state=window.bodojanBGMState?.();if(state?.entry)music.media.preload='auto';else music.media.preload='none';music.setTrack(selectTrack(state))};
 window.syncBodojanBGM=sync;
 music.setSettings(window.bodojanAudioSettings?.());sync();
 for(const event of ['pointerup','click','keydown'])document.addEventListener(event,e=>{if(e.isTrusted&&!window.bodojanBGMState?.()?.entry){sync();music.gesture()}},true);
 if(!hosted){document.addEventListener('visibilitychange',()=>{sync();music.sync()});
 window.addEventListener('pagehide',()=>music.media.pause());
 window.addEventListener('pageshow',()=>{sync();music.sync()})}
 window.syncBodojanTitleEntryReady?.();
}
