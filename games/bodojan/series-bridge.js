/* Keep the original document's unlocked audio players alive across the
 * same-origin title cycle. Only the visible game is rendered/activated. */
(function(root){
'use strict';
const params=new URLSearchParams(root.location.search);
let parentHost=null;
if(params.get('seriesHosted')==='1'&&root.parent!==root){
 try{
  const host=root.parent.attachSeriesAudioHost?.(root);
  if(host){parentHost=host;root.bodojanAudioHost=host;root.BodojanSE=host.BodojanSE;root.BodojanBGM=host.BodojanBGM;root.syncBodojanBGM=()=>host.syncBodojanBGM?.()}
 }catch{}
}
function speak(title){
 // A native double-tap is the audio activation gesture. Do not try to
 // circumvent browser autoplay for a fresh, direct (untapped) page.
 const prefs=root.bodojanAudioSettings?.()||{};
 root.BodojanSE?.gesture();root.syncBodojanBGM?.();root.BodojanBGM?.gesture();
 if(root.bodojanSEEnabled?.()===false||prefs.master===0||prefs.voice===0)return false;
 const ok=root.BodojanSE?.playVoice(title,false,prefs.cv);
 if(ok)root.BodojanBGM?.duck(title==='title-plus'?2400:1700);
 return !!ok
}
function install({restore,ownTitle}){
 let frame=null,child=null,target=null,inertBefore=[];
 const ownMode=/(?:^|\/)dx(?:\/|$)/.test(root.location.pathname)?11:/(?:^|\/)plus(?:\/|$)/.test(root.location.pathname)?8:0;
 const own={sound:root.bodojanSEEnabled,unlock:root.bodojanSEUnlockEnabled,prefs:root.bodojanAudioSettings,music:root.bodojanBGMState,audioReady:root.onBodojanAudioReady};
 const childCall=(name)=>{try{return child?.[name]?.()}catch{return undefined}};
 const pendingState=()=>({classic:target==='title-classic',plus:target==='title-plus',phase:'setup',reach:false,connected:true});
 root.bodojanSEEnabled=()=>childCall('bodojanSEEnabled')??own.sound?.();
 root.bodojanSEUnlockEnabled=()=>childCall('bodojanSEUnlockEnabled')??own.unlock?.();
 root.bodojanAudioSettings=()=>childCall('bodojanAudioSettings')??own.prefs?.();
 root.bodojanBGMState=()=>frame?(childCall('bodojanBGMState')||pendingState()):own.music?.();
 root.onBodojanAudioReady=()=>{own.audioReady?.();childCall('onBodojanAudioReady')};
 root.attachSeriesAudioHost=w=>{
  if(!frame||frame.contentWindow!==w)return null;
  child=w;return root
 };
 function close(useHistory=true,announce=true){
  if(!frame)return;
  root.BodojanSE?.stop();
  const old=frame;frame=null;child=null;target=null;old.remove();for(const [el,was] of inertBefore)el.inert=was;inertBefore=[];
  restore?.();root.syncBodojanBGM?.();
  if(announce)speak(ownTitle);
  if(useHistory&&root.location.hash==='#series'){try{root.history.back()}catch{}}
 }
 function replaceTitle(url,title){
  if(!frame)return false;
  const u=new URL(url,root.location.href);if(u.origin!==root.location.origin)return false;
  u.searchParams.set('seriesHosted','1');
  child=null;target=title;const f=frame;f.title=title==='title-plus'?'ボド雀＋':'ブラックリスト雀';
  root.BodojanSE?.stop();root.BodojanSE?.gesture();root.syncBodojanBGM?.();root.BodojanBGM?.gesture();
  f.addEventListener('load',()=>{if(frame===f)speak(title)},{once:true});f.src=u.href;return true
 }
 root.changeSeriesMode=(w,url)=>{
  if(frame?.contentWindow!==w)return false;
  const next=new URL(url,root.location.href);
  const wanted=Number(next.searchParams.get('mode'));
  if(wanted===ownMode){close();return true}
  return replaceTitle(next.href,'title-plus');
 };
 root.changeSeriesTitle=(w,url,title)=>{
  if(frame?.contentWindow!==w||!ownMode||title==='title-plus')return false;
  return replaceTitle(url,title)
 };
 root.returnFromSeries=w=>{if(frame?.contentWindow!==w)return false;close();return true};
 root.addEventListener('popstate',()=>{if(frame&&root.location.hash!=='#series')close(false,false)});
 if(!parentHost&&root.location.hash==='#series')root.history.replaceState(null,'',root.location.pathname+root.location.search);
 return {
  hosted:!!parentHost,
  changeMode(url){
   // Pass an absolute URL: the audio-owning parent can be in another directory.
   const href=new URL(url,root.location.href).href;
   if(parentHost)return !!parentHost.changeSeriesMode?.(root,href);
   return this.open(href,'title-plus');
  },
  open(url,title){
   if(parentHost){
    const href=new URL(url,root.location.href).href;
    return !!(parentHost.changeSeriesTitle?.(root,href,title)||parentHost.returnFromSeries?.(root));
   }
   if(frame||!root.BodojanSE||!root.BodojanBGM)return false;
   const u=new URL(url,root.location.href);if(u.origin!==root.location.origin)return false;
   u.searchParams.set('seriesHosted','1');
   const f=root.document.createElement('iframe');f.title=title==='title-plus'?'ボド雀＋':'ブラックリスト雀';f.id='bodojan-series-frame';f.allow='autoplay';
   f.style.cssText='position:fixed;inset:0;width:100%;height:100%;height:100dvh;border:0;z-index:8000;background:'+(title==='title-plus'?'#edf8fa':'#10221e');
   target=title;frame=f;child=null;f.src=u.href;
   // The source game is not running: only the title screen exists underneath.
   // Preserve user activation before the new document loads.
   root.BodojanSE.stop();root.BodojanSE.gesture();root.syncBodojanBGM?.();root.BodojanBGM.gesture();
   // The child's initial home() may stop gameplay SE. Announce only after
   // that initialization has completed, using the already unlocked parent.
   f.addEventListener('load',()=>{if(frame!==f)return;const state=childCall('bodojanBGMState');if(state&&(state.phase!==null&&state.phase!=='setup'||title!=='title-plus'&&title!==(state.classic?'title-classic':'title-blacklist')))return;speak(title)},{once:true});
   inertBefore=[...root.document.querySelectorAll('body > #game,body > #overlay,body > #app')].map(el=>[el,!!el.inert]);for(const [el] of inertBefore)el.inert=true;
   root.history.pushState({bodojanSeries:true},'','#series');root.document.body.append(f);
   return true
  }
 }
}
function prefetch(urls){
 if(root.navigator.connection?.saveData||/2g$/.test(root.navigator.connection?.effectiveType||''))return;
 const run=()=>{
  for(const path of new Set(urls)){
   const href=new URL(path,root.location.href).href;
   if(root.document.querySelector('link[data-series-prefetch="'+href+'"]'))continue;
   const el=root.document.createElement('link');el.rel='prefetch';el.href=href;el.dataset.seriesPrefetch=href;root.document.head.append(el)
  }
 };
 if(root.requestIdleCallback)root.requestIdleCallback(run,{timeout:1800});else root.addEventListener('load',()=>root.setTimeout(run,400),{once:true})
}
function navigate(url){const href=new URL(url,root.location.href).href;if(parentHost)root.top.location.href=href;else root.location.href=href}
root.BodojanSeriesBridge=Object.freeze({install,prefetch,speak,navigate,hosted:!!parentHost});
})(window);
