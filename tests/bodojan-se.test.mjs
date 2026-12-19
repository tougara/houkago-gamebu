import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SE_ITEMS,SE_SEQUENCE,renderSE,SEPlayer} from '../games/bodojan/sfx.mjs';
test('20 original sounds have finite, distinct, nonclipping waveforms at common sample rates',()=>{
 assert.equal(SE_ITEMS.length,20);assert.equal(new Set(SE_ITEMS.map(s=>s[0])).size,20);
 for(const rate of [44100,48000]){
  const signatures=new Set();
  for(const [id,,,duration] of SE_ITEMS){
   const a=renderSE(id,'standard',rate);assert.equal(a.length,Math.ceil(rate*duration));assert.equal(a[0],0);assert.equal(a.at(-1),0);
   let peak=0,sum=0;for(const x of a){assert.ok(Number.isFinite(x));peak=Math.max(peak,Math.abs(x));sum+=x*x}
   assert.ok(peak>.25&&peak<.9,id);assert.ok(Math.sqrt(sum/a.length)>.005,id);
   const signature=[a.length,...Array.from({length:40},(_,i)=>a[Math.floor(a.length*(i+1)/43)].toFixed(5))].join(',');
   assert.ok(!signatures.has(signature),id);signatures.add(signature);
  }
 }
});
test('tile material alternatives alter waveform, while event timing stays the same',()=>{
 for(const id of ['select','draw','discard','deal','sort','reveal']){
  const a=renderSE(id),b=renderSE(id,'soft');assert.equal(a.length,b.length);
  let delta=0;for(let i=0;i<a.length;i++)delta+=Math.abs(a[i]-b[i]);assert.ok(delta/a.length>.005,id);
 }
 assert.deepEqual(renderSE('ron'),renderSE('ron','soft'));
 assert.throws(()=>renderSE('not-a-sound'));assert.throws(()=>renderSE('ron','invalid'));
});
test('sequence references existing sounds and audio is user-gesture controlled',()=>{
 let prev=-1;for(const [id,t] of SE_SEQUENCE){assert.ok(SE_ITEMS.some(s=>s[0]===id));assert.ok(t>prev);prev=t}
 const html=readFileSync(new URL('./bodojan-se.html',import.meta.url),'utf8');
 assert.match(html,/await player.unlock\(\)/);assert.match(html,/visibilitychange/);assert.match(html,/player.stop\(\)/);
 const p=new SEPlayer();assert.equal(p.context,null);p.setVolume(2);assert.equal(p.volume,1);p.setVolume(-1);assert.equal(p.volume,0);
});
