import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('fixed Plus river capacity covers all turn sequences even allowing two Pon per seat',()=>{
 // Exhaustive relaxed turn model: ignore tile identities (which can only
 // eliminate legal calls), allow each seat up to two calls, and consume
 // one wall tile on every uncalled advance. No Pon at wall exhaustion.
 const source=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
 const context=vm.createContext({});
 vm.runInContext(source.slice(source.indexOf('function riverCapacity('),source.indexOf('function riverPortraitRows(')),context);
 for(const n of [2,3,4]){
  const bound=vm.runInContext('riverCapacity('+n+')',context);
  for(const total of [96,100]){
   const memo=new Map();
   function visits(seat,wall,calls){
    const key=seat+':'+wall+':'+calls.join('');if(memo.has(key))return memo.get(key);
    let best=0;
    if(wall>0){
     best=visits((seat+1)%n,wall-1,calls);
     for(let j=0;j<n;j++)if(j!==seat&&calls[j]){const next=calls.slice();next[j]--;best=Math.max(best,visits(j,wall,next))}
    }
    best+=seat===0?1:0;memo.set(key,best);return best;
   }
   const max=Math.max(...Array.from({length:n},(_,i)=>visits(i,total-2-7*n-1,Array(n).fill(2))));
   assert.ok(max<=bound);if(total===100)assert.equal(max,bound);
  }
 }
});

test('Plus four-player compact boards enlarge rivers without sacrificing capacity',()=>{
 const source=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
 const sizes={table:{clientWidth:378,clientHeight:395},plane:{clientHeight:326,dataset:{}},'center-anchor':{}};
 Object.defineProperty(sizes.plane,'clientWidth',{get(){const d=this.dataset,w=sizes.table.clientWidth;return Math.floor(w*(d.riverWide==='1'?(w>=600?1:1.02):d.riverCompact==='1'?(w<=308?.9:d.riverThree==='1'?1.02:.96):.9))-4}});
 Object.defineProperty(sizes['center-anchor'],'offsetWidth',{get(){return Math.min(170,Math.max(100,sizes.plane.clientWidth*.35))}});
 Object.defineProperty(sizes['center-anchor'],'offsetHeight',{get(){return Math.min(62,Math.max(34,sizes.plane.clientHeight*.15))}});
 const ctx=vm.createContext({innerWidth:390,innerHeight:660,S:{n:4,players:[]},$:id=>sizes[id]});
 vm.runInContext(source.slice(source.indexOf('function riverCapacity('),source.indexOf('function syncPortraitRiverProfile('))+'let landscapeRiverLayout=null;'+source.slice(source.indexOf('function landscapeRiverRows('),source.indexOf('function guideRows(')),ctx);
 const evaluate=()=>Array.from(vm.runInContext('[riverCols(),riverLayoutRows(riverCols())]',ctx));
 assert.deepEqual(evaluate(),[8,3]);
 // Short portraits keep the previous capacity instead of making faces smaller.
 ctx.innerWidth=320;ctx.innerHeight=450;sizes.table.clientWidth=308;sizes.table.clientHeight=215;sizes.plane.clientHeight=166;
 assert.deepEqual(evaluate(),[11,2]);
 ctx.innerWidth=390;ctx.innerHeight=600;sizes.table.clientWidth=378;sizes.table.clientHeight=335;sizes.plane.clientHeight=280;
 assert.deepEqual(evaluate(),[8,3]);
 ctx.innerWidth=390;ctx.innerHeight=540;sizes.table.clientWidth=378;sizes.table.clientHeight=275;sizes.plane.clientHeight=220;
 assert.deepEqual(evaluate(),[8,3]);
 ctx.innerWidth=768;ctx.innerHeight=1024;sizes.table.clientWidth=756;sizes.table.clientHeight=651;sizes.plane.clientHeight=555;
 assert.deepEqual(evaluate(),[8,3]);
 // Other seat counts and landscape keep their established full-round capacity.
 ctx.S.n=3;assert.deepEqual(evaluate(),[10,3]);
 ctx.S.n=2;assert.deepEqual(evaluate(),[11,4]);
 ctx.S.n=4;ctx.innerWidth=844;ctx.innerHeight=390;assert.deepEqual(evaluate(),[8,3]);
 assert.equal(vm.runInContext('compactRiver(S.n)',ctx),true);
 ctx.S.n=3;assert.deepEqual(evaluate(),[15,2]);assert.equal(vm.runInContext('compactRiver(S.n)',ctx),false);
 ctx.S.n=2;assert.deepEqual(evaluate(),[22,2]);
 ctx.S.n=4;ctx.innerHeight=768;assert.deepEqual(evaluate(),[11,2]);assert.equal(vm.runInContext('compactRiver(S.n)',ctx),false);
 vm.runInContext('landscapeRiverLayout={rows:3}',ctx);assert.deepEqual(evaluate(),[8,3]);
 ctx.S.n=3;assert.deepEqual(evaluate(),[15,2]);
});
