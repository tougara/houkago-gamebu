// BODOBAT background music; supplied tracks are packaged for in-game use only.
const counts={title:5,draft:16,battle:15,final:9,win:2,lose:1,draw:1};
const looped=new Set(['title','draft','battle','final']);
const scalar=v=>Math.max(0,Math.min(1,Number(v)||0));
export function bgmTrack(phase,game,reveal,mode,seat){
 if(phase==='end'&&game)return game.winner===null?'draw':mode==='local'||game.winner===seat?'win':'lose';
 if(phase==='result-pending')return null;
 if(reveal)return reveal.round===4?'final':'battle';
 if(game?.phase==='battle')return game.round===4?'final':'battle';
 if(game?.phase==='draft'||game?.phase==='support')return 'draft';
 return phase==='effects'?null:'title';
}
export function createBgm({contextFactory=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)(),fetcher=globalThis.fetch,storage=globalThis.localStorage}={}){
 let ctx,master,current=null,wanted=null,version=0,hidden=false,started=false,duckUntil=0;
 const cache=new Map();
 let volume=.8;try{const v=storage?.getItem('bodo-battle.bgm-volume');if(v!==null&&v!==undefined&&Number.isFinite(Number(v)))volume=scalar(Number(v)/100)}catch{}
 const updateGain=()=>{if(!master)return;const t=ctx.currentTime;master.gain.cancelScheduledValues(t);master.gain.setTargetAtTime(hidden?0:volume*.5*(t<duckUntil ? .45 : 1),t,.06);if(t<duckUntil)master.gain.setTargetAtTime(hidden?0:volume*.5,duckUntil,.15)};
 function load(track){
  if(!cache.has(track)){
   const job=Promise.all(Array.from({length:counts[track]},async(_,i)=>{const res=await fetcher(new URL('./bgm/'+track+'.'+String(i).padStart(2,'0')+'.bin',import.meta.url));if(!res.ok)throw Error('BGM HTTP '+res.status);return new Uint8Array(await res.arrayBuffer())})).then(parts=>{
    const bytes=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;
    for(const p of parts){for(let i=0;i<p.length;i++)bytes[offset+i]=p[i]^0xa7;offset+=p.length}
    return ctx.decodeAudioData(bytes.buffer);
   }).catch(e=>{cache.delete(track);throw e});cache.set(track,job);
  }
  return cache.get(track);
 }
 function stop(fade=true){const old=current;current=null;if(!old)return;try{const t=ctx.currentTime;old.gain.gain.cancelScheduledValues(t);old.gain.gain.setTargetAtTime(0,t,.045);old.source.stop(t+(fade ? .2 : 0))}catch{}}
 async function begin(){
  if(!ctx||ctx.state!=='running'||hidden||!wanted||started)return;
  const track=wanted,token=version;
  try{
   const buffer=await load(track);
   if(token!==version||wanted!==track||hidden||ctx.state!=='running'||started)return;
   const source=ctx.createBufferSource(),gain=ctx.createGain(),t=ctx.currentTime;
   source.buffer=buffer;source.loop=looped.has(track);gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+.12);source.connect(gain);gain.connect(master);
   current={source,gain};started=true;source.onended=()=>{if(current?.source===source)current=null;try{source.disconnect();gain.disconnect()}catch{}};source.start();
   // Load the next likely scene while playing, not all audio on entry.
   const next={title:'draft',draft:'battle',battle:'final'}[track];if(next)load(next).catch(()=>{});
   if(track==='final')for(const result of ['win','lose','draw'])load(result).catch(()=>{});
  }catch{/* Audio errors never interrupt game progress; retry on next gesture. */}
 }
 function select(track,immediate=false){if(track===wanted)return;version++;wanted=track;started=false;stop(!immediate);void begin()}
 async function unlock(){
  try{if(!ctx){ctx=contextFactory();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);updateGain()}
   if(ctx.state!=='running')await ctx.resume();await begin();
  }catch{}
 }
 function setVolume(v){volume=scalar(Number(v)/100);try{storage?.setItem('bodo-battle.bgm-volume',String(Math.round(volume*100)))}catch{}updateGain()}
 function visibility(value){hidden=!!value;updateGain();if(hidden){if(ctx?.state==='running')ctx.suspend().catch(()=>{})}else if(ctx){ctx.resume().then(()=>begin()).catch(()=>{})}}
 function duck(){if(ctx){duckUntil=Math.max(duckUntil,ctx.currentTime+.85);updateGain()}}
 return {select,unlock,visibility,duck,setVolume,getVolume:()=>Math.round(volume*100),stop:()=>select(null)};
}
