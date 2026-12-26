import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {deck,cpuChoice,evaluate,waits} from '../worker/src/bodojan-engine.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('games/bodojan/index.html'),ctx=vm.createContext({module:{exports:{}}});
vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
const cpu=ctx.module.exports,plain=v=>JSON.parse(JSON.stringify(v));
const worker=read('worker/src/bodojan-engine.js');
const old='const d=Math.max(0,missing-w);',changed='const d=Math.max(0,missing-w)+(roleRules>=3&&weight===0?2.15:0);';
const legacy=vm.createContext({});
vm.runInContext(worker.replace(changed,old).replace(/export\s+(?=(?:const|function)\b)/g,'').replace(/export\s+\{[^}]*\};/g,''),legacy);
const before=vm.runInContext('({cpuChoice})',legacy);
test('new hard scoring is edition 3 only, with browser/server agreement',()=>{
 assert.ok(worker.includes(changed));assert.ok(html.includes(changed));
 let seed=20261226,changedCount=0;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let j=0;j<240;j++){
   let d=deck(),h=Array.from({length:9},()=>d.splice(Math.floor(r()*d.length),1)[0]),vis=Array.from({length:12},()=>d.splice(Math.floor(r()*d.length),1)[0]);
   const info={furiten:!!(j%2),ownDiscards:vis.slice(8),reachedRivers:[vis.slice(0,4),vis.slice(4,8)],rng:()=>.23};
   for(const difficulty of ['easy','normal','hard'])for(const roleRules of [1,2,3]){
      const opt={...info,roleRules},a=plain(cpuChoice(h,vis,difficulty,opt));
      assert.deepEqual(a,plain(cpu.cpuChoice(h,vis,difficulty,opt)));
      if(roleRules<3)assert.deepEqual(a,plain(before.cpuChoice(h,vis,difficulty,opt)));
      if(roleRules===3){const prior=plain(cpuChoice(h,vis,difficulty,{...opt,roleRules:2}));if(difficulty!=='hard')assert.deepEqual(a,prior);else if(a.i!==prior.i)changedCount++;}
   }
   assert.deepEqual(plain(evaluate(h,false,null,3)),plain(evaluate(h,false,null,2)));
   assert.deepEqual(plain(waits(h.slice(0,8),3)),plain(waits(h.slice(0,8),2)));
 }
 assert.ok(changedCount>0,'edition 3 must change some hard choices');
});
