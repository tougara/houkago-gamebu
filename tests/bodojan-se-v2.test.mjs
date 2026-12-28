import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SE_ITEMS,V1_ITEMS,KEPT_IDS,TILE_IDS,DEAL_INTERVAL,RON_BEAM_IMPACT,WIN_SE_ITEMS,previewSequence,renderSE,SEPlayer} from '../games/bodojan/sfx-v2.mjs';
import {renderSE as v1} from '../games/bodojan/sfx.mjs';
const rms=a=>Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);
const peak=a=>a.reduce((s,x)=>Math.max(s,Math.abs(x)),0);
function brightness(a){let dif=0,energy=0;for(let i=1;i<a.length;i++){dif+=(a[i]-a[i-1])**2;energy+=a[i]**2}return Math.sqrt(dif/energy)}
function energyEnd(a,rate,fraction=.95){let total=a.reduce((s,x)=>s+x*x,0)*fraction,sum=0,i=0;while(i<a.length&&sum<total)sum+=a[i++]**2;return i/rate}
test('review preserves the 20 comparison cues, adds the v2-only cues and retains five exact v1 waveforms',()=>{
 assert.deepEqual(SE_ITEMS.filter(x=>!['ron-beam','dora-slot',...WIN_SE_ITEMS.map(v=>v[0])].includes(x[0])).map(x=>x[0]),V1_ITEMS.map(x=>x[0]));assert.equal(KEPT_IDS.length,5);
 assert.equal(SE_ITEMS.length,31);
 for(const [id] of V1_ITEMS)for(const material of ['standard','soft']){
  const a=renderSE(id,material,44100,1),b=renderSE(id,material,44100,2);
  assert.deepEqual(a,v1(id,material));if(KEPT_IDS.includes(id))assert.deepEqual(a,b,id);else assert.notDeepEqual(a,b,id);
 }
});
test('revised sounds are deterministic, finite, tapered, distinct and leave headroom',()=>{
 for(const rate of [16000,44100,48000,96000])for(const variant of ['standard','soft']){
  const sig=new Set();
  for(const [id,,,dur] of SE_ITEMS){
   const a=renderSE(id,variant,rate);assert.equal(a.length,Math.ceil(rate*dur));assert.ok(a.every(Number.isFinite),id);assert.equal(a[0],0);assert.equal(a.at(-1),0);
   assert.ok(peak(a)>.15&&peak(a)<.86,id);assert.ok(rms(a)>.008,id);
   const signature=[a.length,...Array.from({length:43},(_,i)=>a[Math.floor(a.length*(i+1)/46)].toFixed(5))].join(',');
   assert.ok(!sig.has(signature),id);sig.add(signature);
  }
 }
 assert.deepEqual(renderSE('discard'),renderSE('discard'));
 assert.throws(()=>renderSE('missing'));assert.throws(()=>renderSE('ron','unknown'));assert.throws(()=>renderSE('ron','standard',44100,99));
});
test('soft material damps upper frequencies only for six tile cues; frequent cues stay quieter and shorter',()=>{
 for(const [id] of SE_ITEMS){const a=renderSE(id),b=renderSE(id,'soft');
  if(TILE_IDS.includes(id)){assert.ok(brightness(b)<brightness(a),id)}else{assert.deepEqual(a,b,id)}
 }
 const p=id=>peak(renderSE(id));
 assert.ok(p('select')<p('draw')&&p('draw')<p('discard')&&p('discard')<p('reach')&&p('reach')<p('ron'));
 assert.ok(p('role')<p('role-high')&&p('clock')<p('ron'));
 for(const id of ['select','draw','discard','reach','ron','tsumo','role','role-high','clock']){
  assert.ok(energyEnd(renderSE(id),44100)<energyEnd(renderSE(id,'standard',44100,1),44100),id);
 }
});
test('nine audible impacts are spaced by 110ms; sort and reveal fit existing animations',()=>{
 assert.equal(DEAL_INTERVAL,.11);
 const rate=44100,s=renderSE('deal','standard',rate);
 for(let n=0;n<9;n++){
  const start=Math.round(n*DEAL_INTERVAL*rate);
  assert.ok(peak(s.subarray(start,start+Math.round(.025*rate)))>.12);
  assert.ok(peak(s.subarray(start+Math.round(.085*rate),Math.min(s.length,start+Math.round(.108*rate))))<.01);
 }
 assert.ok(energyEnd(renderSE('sort'),rate)<.42);
 const rev=renderSE('reveal');
 assert.ok(peak(rev.subarray(0,Math.round(.30*rate)))<.13);assert.ok(peak(rev.subarray(Math.round(.38*rate),Math.round(.60*rate)))>.3);
 assert.ok(energyEnd(rev,rate)<.75);
});
test('both win montages have nonoverlapping audio in either version and leave gameplay reveal/role pauses',()=>{
 for(const win of ['ron','tsumo'])for(const version of [1,2]){
  const items=previewSequence(win,version);assert.ok(items.some(([id])=>id===win));assert.ok(!items.some(([id])=>id===(win==='ron'?'tsumo':'ron')));
  const get=id=>items.find(x=>x[0]===id)[1];
  assert.equal(get('reveal')-get(win),win==='ron'?3.5:2.5);
  assert.ok(Math.abs(get('role-high')-get('reveal')-3.12)<1e-8);
  assert.equal(items.some(([id])=>id==='ron-beam'),win==='ron'&&version===2);
  if(win==='ron'&&version===2){assert.equal(get('ron-beam')-get(win),2.5);assert.equal(get('reveal')-get('ron-beam'),1)}
  const list=version===2?SE_ITEMS:V1_ITEMS;for(let i=0;i<items.length-1;i++){
   const [id,t]=items[i],duration=list.find(x=>x[0]===id)[3];
   assert.ok(t+duration<=items[i+1][1]+1e-8,id);
  }
 }
});
test('buffer cache separates versions, preview preserves gesture/stop controls and includes direct A/B',()=>{
 const p=new SEPlayer();
 p.context={sampleRate:44100,createBuffer:(_n,l)=>{const buf=new Float32Array(l);return{getChannelData:()=>buf}}};
 const b2=p.buffer('discard','standard');p.setVersion(1);const b1=p.buffer('discard','standard');assert.notEqual(b1,b2);assert.deepEqual(b1.getChannelData(),renderSE('discard','standard',44100,1));p.setVersion(2);assert.equal(p.buffer('discard','standard'),b2);
 const html=readFileSync(new URL('./bodojan-se.html',import.meta.url),'utf8');
 for(const id of ['version1','version2','compare','sequence','sequenceTsumo','stop'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/await player.unlock\(\)/);assert.match(html,/player.stop\(\)/);assert.match(html,/visibilitychange/);
});

test('beam is a separate descending cue with stronger impact at the visual 180ms mark and a short tail',()=>{
 assert.equal(RON_BEAM_IMPACT,.18);
 assert.throws(()=>renderSE('ron-beam','standard',44100,1));
 for(const rate of [16000,44100,48000,96000]){
  const wave=renderSE('ron-beam','standard',rate);
  const part=(a,b)=>wave.subarray(Math.floor(a*rate),Math.floor(b*rate));
  const before=peak(part(0,.18)),impact=peak(part(.18,.30));
  assert.ok(before>.2&&impact>before&&impact<.8);
  assert.equal(wave.length,Math.ceil(.74*rate));
  assert.ok(peak(part(.62,.74))<.02);
 }
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const shared=readFileSync(new URL('../games/bodojan/result-flow.js',import.meta.url),'utf8');assert.match(shared,/animation-delay:180ms/);
 assert.match(html,/BodojanResults\.renderRonBeam\(e,\{x,y,w,h,level\}\)/);
});

test('higher payout effects have larger, longer sound envelopes without excessive volume',()=>{
 for(const cue of ['ron','tsumo']){
  const ids=['high','grand','legend'].map(level=>cue+'-'+level),waves=ids.map(id=>renderSE(id));
  assert(waves[0].length<waves[1].length&&waves[1].length<waves[2].length);
  assert(waves.every(a=>peak(a)<.86&&rms(a)>.008));
  assert(waves.map(a=>energyEnd(a,44100)).every((v,i,a)=>i===0||v>a[i-1]));
  for(const id of ids)assert.throws(()=>renderSE(id,'standard',44100,1));
 }
});
