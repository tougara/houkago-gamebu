// A single, local, independently mutable music player for both game modes.
export const TRACKS=Object.freeze({'title-classic':'title-blacklist.mp3','title-blacklist':'title-classic.mp3',match:'match.mp3',reach:'reach.mp3'});
export function selectTrack({classic=false,phase=null,reach=false,connected=true,preview=false}={}){
 if(preview||!connected)return null;
 if(phase===null||phase==='setup')return classic?'title-classic':'title-blacklist';
 if(['turn','resolve','ron','draw'].includes(phase))return reach?'reach':'match';
 return null;
}
export class Music{
 constructor({media,contextFactory,root=new URL('./bgm/',import.meta.url),visible=()=>true}){
  this.media=media;this.contextFactory=contextFactory;this.root=root;this.visible=visible;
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
 setTrack(track){if(track===this.track)return;this.track=track;this.generation++;this.pending=null;this.media.pause();if(track)this.media.src=new URL(TRACKS[track],this.root).href;else this.media.removeAttribute('src');this.sync()}
 sync(){
  if(!this.enabled||!this.track||!this.visible()||!this.unlocked||!this.master||!this.level){this.media.pause();return}
  if(!this.media.paused||this.pending)return;
  const gen=this.generation;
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
