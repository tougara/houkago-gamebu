/* Keep the original document's unlocked audio players alive across the
 * same-origin title selector. Only the visible game is rendered/activated. */
(function(root){
'use strict';
const params=new URLSearchParams(root.location.search);
const works={
 classic:{name:'ボド雀',voice:'title-classic',mode:0,caption:'9枚・基本'},
 blacklist:{name:'ブラックリスト雀',voice:'title-blacklist',mode:0,caption:'9枚・別デザイン'},
 plus:{name:'ボド雀＋',voice:'title-plus',mode:8,caption:'8枚・麻雀入門'},
 dx:{name:'ボド雀DX',voice:'title-dx',mode:11,caption:'11枚・本格麻雀'}
};
const valid=key=>Object.hasOwn(works,key);
const basePath=new URL(/(?:^|\/)(?:dx|plus)\/(?:index\.html)?$/.test(root.location.pathname)?'../':'./',root.location.href);
function workUrl(key){
 const u=new URL(key==='dx'?'dx/':key==='plus'?'plus/':'./',basePath);
 u.searchParams.set('v',key==='classic'||key==='blacklist'?'166':'150');
 if(works[key]?.mode===0){u.searchParams.set('from','series');u.searchParams.set('edition',key)}
 else u.searchParams.set('mode',String(works[key].mode));
 return u.href
}
function pickerMarkup(){return '<button type="button" id="series-picker-button" data-series-picker aria-haspopup="dialog" aria-label="作品を切り替える">作品切替 <span aria-hidden="true">▾</span></button>'}
function installPicker({getKey,canOpen,choose}){
 // Keep the explicit selector and the original quick title gesture on
 // the same navigation path. Track real clicks (including touch clicks)
 // rather than relying on a browser-specific synthesized dblclick.
 const cycle=['blacklist','classic','plus','dx'];
 let dialog=null,lastTap=null;
 root.document.addEventListener('click',event=>{
  const title=event.target.closest?.('.series-picker-row [data-game-title]');
  if(!event.isTrusted||!title||!canOpen()||dialog?.open){lastTap=null;return}
  const now=performance.now(),key=getKey(),prior=lastTap;
  if(prior&&prior.key===key&&now-prior.at<=480&&Math.hypot(event.clientX-prior.x,event.clientY-prior.y)<=32){
   lastTap=null;event.preventDefault();
   const next=cycle[(cycle.indexOf(key)+1)%cycle.length];if(next!==key&&valid(next))choose(next)
  }else lastTap={at:now,key,x:event.clientX,y:event.clientY}
 });
 root.document.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-series-picker]');
  if(!button||!canOpen()||dialog?.open)return;
  event.preventDefault();
  const current=getKey();
  dialog=root.document.createElement('dialog');dialog.className='series-picker-dialog';
  dialog.setAttribute('aria-label','作品を選択');
  dialog.innerHTML='<div class="series-picker-heading"><h2>作品を選択</h2><button type="button" data-series-close aria-label="閉じる">×</button></div><div class="series-picker-grid">'+Object.entries(works).map(([key,work])=>'<button type="button" data-series-choice="'+key+'"'+(key===current?' class="series-current" aria-current="true"':'')+'><strong>'+work.name+'</strong><small>'+work.caption+(key===current?' ・ プレイ中':'')+'</small></button>').join('')+'</div>';
  const popup=dialog;root.document.body.append(popup);
  popup.addEventListener('close',()=>{popup.remove();if(dialog===popup)dialog=null;button.focus?.({preventScroll:true})},{once:true});
  popup.addEventListener('click',ev=>{
   const choice=ev.target.closest?.('[data-series-choice]');
   if(choice){const key=choice.dataset.seriesChoice;popup.close();if(valid(key)&&key!==current&&canOpen())choose(key);return}
   if(ev.target===popup||ev.target.closest?.('[data-series-close]'))popup.close()
  });
  popup.showModal();
 });
}
let parentHost=null;
if(params.get('seriesHosted')==='1'&&root.parent!==root){
 try{
  const host=root.parent.attachSeriesAudioHost?.(root);
  if(host){parentHost=host;root.bodojanAudioHost=host;root.BodojanSE=host.BodojanSE;root.BodojanBGM=host.BodojanBGM;root.syncBodojanBGM=()=>host.syncBodojanBGM?.()}
 }catch{}
}
function speak(title){
 // A trusted selection is the audio activation gesture. Do not try to
 // circumvent browser autoplay for a fresh, direct (untapped) page.
 const prefs=root.bodojanAudioSettings?.()||{};
 root.BodojanSE?.gesture();root.syncBodojanBGM?.();root.BodojanBGM?.gesture();
 if(root.bodojanSEEnabled?.()===false||prefs.master===0||prefs.voice===0)return false;
 const cv=prefs.cv||'ichika',bank=root.BodojanSE?.getCVBank?.(cv);
 const voice=title==='title-dx'&&!(bank?.urls?.has('title-dx')??['ichika','kiho','yudai'].includes(cv))?'title-classic':title;
 const ok=root.BodojanSE?.playVoice(voice,false,cv);
 if(ok)root.BodojanBGM?.duck(voice==='title-plus'||voice==='title-dx'?2400:1700);
 return !!ok
}
function install({restore,getOwnKey}){
 let frame=null,child=null,target=null,inertBefore=[];
 const ownKey=()=>getOwnKey();
 const ownMode=works[ownKey()].mode;
 const own={sound:root.bodojanSEEnabled,unlock:root.bodojanSEUnlockEnabled,prefs:root.bodojanAudioSettings,music:root.bodojanBGMState,audioReady:root.onBodojanAudioReady};
 const childCall=(name)=>{try{return child?.[name]?.()}catch{return undefined}};
 const pendingState=()=>({classic:target==='classic',plus:works[target]?.mode>0,phase:'setup',reach:false,connected:true});
 root.bodojanSEEnabled=()=>childCall('bodojanSEEnabled')??own.sound?.();
 root.bodojanSEUnlockEnabled=()=>childCall('bodojanSEUnlockEnabled')??own.unlock?.();
 root.bodojanAudioSettings=()=>childCall('bodojanAudioSettings')??own.prefs?.();
 root.bodojanBGMState=()=>frame?(childCall('bodojanBGMState')||pendingState()):own.music?.();
 root.onBodojanAudioReady=()=>{own.audioReady?.();childCall('onBodojanAudioReady')};
 root.attachSeriesAudioHost=w=>{
  if(!frame||frame.contentWindow!==w)return null;
  child=w;return root
 };
 function close(useHistory=true,announce=true,key=ownKey()){
  if(!frame)return;
  root.BodojanSE?.stop();
  const old=frame;frame=null;child=null;target=null;old.remove();for(const [el,was] of inertBefore)el.inert=was;inertBefore=[];
  restore?.(key);root.syncBodojanBGM?.();
  if(announce)speak(works[ownKey()].voice);
  if(useHistory&&root.location.hash==='#series'){try{root.history.back()}catch{}}
 }
 function replaceTitle(key){
  if(!frame||!valid(key))return false;
  const u=new URL(workUrl(key));u.searchParams.set('seriesHosted','1');
  child=null;target=key;const f=frame;f.title=works[key].name;root.history.replaceState({bodojanSeries:true,bodojanSeriesKey:key},'','#series');
  root.BodojanSE?.stop();root.BodojanSE?.gesture();root.syncBodojanBGM?.();root.BodojanBGM?.gesture();
  f.addEventListener('load',()=>{if(frame===f&&target===key)speak(works[key].voice)},{once:true});f.contentWindow.location.replace(u.href);return true
 }
 root.changeSeriesTitle=(w,key)=>{
  if(frame?.contentWindow!==w||!valid(key))return false;
  if(works[key].mode===ownMode){close(true,true,key);return true}
  return replaceTitle(key)
 };
 root.updateSeriesTitle=(w,key)=>{if(frame?.contentWindow!==w||!valid(key))return;target=key;frame.title=works[key].name;root.history.replaceState({bodojanSeries:true,bodojanSeriesKey:key},'','#series')};
 root.returnFromSeries=w=>{if(frame?.contentWindow!==w)return false;close();return true};
 root.addEventListener('popstate',()=>{if(frame&&root.location.hash!=='#series')close(false,false)});
 if(!parentHost&&root.location.hash==='#series'){
  const key=root.history.state?.bodojanSeriesKey;
  if(valid(key)){root.location.replace(workUrl(key))}else root.history.replaceState(null,'',root.location.pathname+root.location.search)
 }
 return {
  hosted:!!parentHost,
  update(key){parentHost?.updateSeriesTitle?.(root,key)},
  open(key){
   if(!valid(key))return false;
   if(parentHost)return !!parentHost.changeSeriesTitle?.(root,key);
   if(frame||!root.BodojanSE||!root.BodojanBGM)return false;
   const u=new URL(workUrl(key));u.searchParams.set('seriesHosted','1');
   const f=root.document.createElement('iframe');f.title=works[key].name;f.id='bodojan-series-frame';f.allow='autoplay';
   f.style.cssText='position:fixed;inset:0;width:100%;height:100%;height:100dvh;border:0;z-index:8000;background:'+(key==='plus'?'#edf8fa':'#10221e');
   target=key;frame=f;child=null;f.src=u.href;
   // The source game is not running: only the title screen exists underneath.
   // Preserve user activation before the new document loads.
   root.BodojanSE.stop();root.BodojanSE.gesture();root.syncBodojanBGM?.();root.BodojanBGM.gesture();
   // The child's initial home() may stop gameplay SE. Announce only after
   // that initialization has completed, using the already unlocked parent.
   f.addEventListener('load',()=>{if(frame!==f||target!==key)return;const state=childCall('bodojanBGMState');if(state&&state.phase!==null&&state.phase!=='setup')return;speak(works[key].voice)},{once:true});
   inertBefore=[...root.document.querySelectorAll('body > #game,body > #overlay,body > #app')].map(el=>[el,!!el.inert]);for(const [el] of inertBefore)el.inert=true;
   root.history.pushState({bodojanSeries:true,bodojanSeriesKey:key},'','#series');root.document.body.append(f);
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
root.BodojanSeriesBridge=Object.freeze({install,installPicker,pickerMarkup,workUrl,prefetch,speak,navigate,hosted:!!parentHost});
})(window);
