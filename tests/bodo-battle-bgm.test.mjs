import assert from 'node:assert/strict';
import {createBgm,bgmTrack} from '../games/bodo-battle-v4/bgm.mjs';
import {readFile} from 'node:fs/promises';
let n=0;const check=(a,b)=>{assert.equal(a,b);n++};
for(const mode of ['cpu','local','online'])for(const seat of [0,1]){
 check(bgmTrack('brand-home',null,null,mode,seat),'title');
 for(const phase of ['draft','support'])check(bgmTrack(phase,{phase},null,mode,seat),'draft');
 for(let i=0;i<5;i++){
 check(bgmTrack('battle',{phase:'battle',round:i},null,mode,seat),i===4?'final':'battle');
 check(bgmTrack('reveal',{phase:i===4?'end':'battle',round:i+1},{round:i},mode,seat),i===4?'final':'battle');
 }
 check(bgmTrack('result-pending',{phase:'end'},null,mode,seat),null);
 for(const winner of [null,0,1])check(bgmTrack('end',{winner},null,mode,seat),winner===null?'draw':mode==='local'||winner===seat?'win':'lose');
}
let plays=[],stops=0,stopTimes=[];const param={value:0,cancelScheduledValues(){},setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){}};
const ctx={state:'suspended',currentTime:0,destination:{},createGain:()=>({gain:{...param},connect(){},disconnect(){}}),createBufferSource(){return {connect(){},disconnect(){},start(){plays.push([this.buffer,this.loop])},stop(t){stops++;stopTimes.push(t)}}},async resume(){this.state='running'},async suspend(){this.state='suspended'},async decodeAudioData(b){const a=new Uint8Array(b);assert.ok(a[0]===0x49||a[0]===0xff);return b.byteLength}};
const s=new Map(),storage={getItem:k=>s.get(k)??null,setItem:(k,v)=>s.set(k,v)};
const bgm=createBgm({contextFactory:()=>ctx,fetcher:async u=>{const b=await readFile(u);return {ok:true,arrayBuffer:()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}},storage});
const tick=()=>new Promise(r=>setTimeout(r,80));
bgm.select('title');check(plays.length,0);await bgm.unlock();await tick();check(plays.length,1);check(plays[0][1],true);
bgm.select('draft');await tick();check(plays.length,2);bgm.select('draft');await tick();check(plays.length,2);
bgm.select('battle');bgm.select('final');await tick();check(plays.length,3);check(plays.at(-1)[0],789980);
bgm.select(null,true);await tick();check(plays.length,3);check(stopTimes.at(-1),ctx.currentTime);bgm.select(null,true);await tick();check(plays.length,3);
bgm.select('win');await tick();check(plays.at(-1)[1],false);check(plays.length,4);bgm.select('win');await tick();check(plays.length,4);
bgm.visibility(true);await tick();check(ctx.state,'suspended');bgm.visibility(false);await tick();check(plays.length,4);
bgm.setVolume(35);check(bgm.getVolume(),35);check(s.get('bodo-battle.bgm-volume'),'35');
bgm.select('draw');await tick();check(plays.length,5);check(plays.at(-1)[1],false);
bgm.select('final');await tick();check(plays.length,6);bgm.select(null,true);await tick();check(plays.length,6);bgm.select('lose');await tick();check(plays.length,7);check(plays.at(-1)[1],false);
console.log(n+' checks OK, '+stops+' transitions stopped');
