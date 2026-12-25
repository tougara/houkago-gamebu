import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const dir=new URL('../games/bodojan/plus/',import.meta.url);
const {PlusSelection:s,C}=runInNewContext(readFileSync(new URL('art.js',dir),'utf8')+readFileSync(new URL('selection.js',dir),'utf8')+';({PlusSelection,C})',{});
test('manual tile selection takes priority, randomly replacing only the displaced color slot',()=>{
 let seed=3;const rng=()=>((seed=(seed*1664525+1013904223)>>>0)/2**32);
 for(let n=0;n<30;n++){
  const picks=s.randomPicks([0,1,2,3],rng);
  const original=picks.slice();
  for(let slot=0;slot<7;slot++)for(const avatar of s.avatars){
   const displaced=picks.findIndex((v,i)=>i!==slot&&C[v]===C[avatar]);
   const next=s.replacePick(picks,slot,avatar,rng);
   assert(s.validPicks(next));assert.equal(next[slot],avatar);
   for(let j=0;j<7;j++)if(j!==slot&&j!==displaced)assert.equal(next[j],picks[j]);
   if(displaced!==-1)assert.notEqual(C[next[displaced]],C[avatar]);
  }
  assert.deepEqual(picks,original);
 }
 assert.equal(s.replacePick([0],0,1),null);
});
