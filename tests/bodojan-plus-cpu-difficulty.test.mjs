import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const worker=fs.readFileSync(new URL('../worker/src/bodojan-plus-engine.js',import.meta.url),'utf8');
const page=fs.readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
const make=(source,offline=false)=>{
 const code=offline?source.slice(source.indexOf('const TILE_TYPES=25'),source.indexOf('function newState(')):source.replace(/export\s+(?=(?:const|function)\b)/g,'').replace(/export\s+\{[^}]*\};/g,'');
 const context=vm.createContext({crypto,performance,Math});
 vm.runInContext(code,context);return {context,run:(expr,vars={})=>{Object.assign(context,vars);return JSON.parse(JSON.stringify(vm.runInContext(expr,context)))}};
};
const same=(a,b)=>assert.deepEqual(a,b);
const W=make(worker),O=make(page,true);
const both=(expression,vars)=>{const w=W.run(expression,vars);same(w,O.run(expression,vars));return w};
test('CPU level undefined and normal exactly preserve normal decision, offline/online agree',()=>{
 const h=[0,1,3,6,7,10,20,21],melds=[];
 const args={h,melds,info:null};
 const baseline=W.run('discardPlan(h,melds,25,false)',args);
 same(baseline,O.run('discardPlan(h,melds,false)',args));
 same(baseline,both("cpuDiscardPlan(h,melds,25,false,'normal',info,()=>0)",args));
 same(baseline,both("cpuDiscardPlan(h,melds,25,false,undefined,info,()=>0)",args));
 const easy=both("cpuDiscardPlan(h,melds,25,false,'easy',info,()=>0)",args);
 assert.notEqual(easy.i,baseline.i);assert.ok(easy.q<=baseline.q);
});
test('easy never breaks existing tenpai and hard prefers unseen live copies of a wait',()=>{
 const h=[0,0,0,7,8,9,21,23],melds=[];
 const args={h,melds,info:{available:Array(25).fill(4),ownRiver:null,threats:[],furiten:false,dora:null}};
 args.info.available[23]=0;
 const hard=both("cpuDiscardPlan(h,melds,25,false,'hard',info)",args);
 const easy=both("cpuDiscardPlan(h,melds,25,false,'easy',info,()=>0)",args);
 assert.equal(h[hard.i],23);assert.ok(hard.w.includes(21));assert.ok(easy.w.length);
 assert.ok(hard.live>0);
});
test('hard visible counts read only acting hand, no opponent hand or hidden wall',()=>{
 const result=both(`(()=>{
  const p={hand:[0,1,2,3,4,5,6,7],melds:[],river:[{t:8,called:false}]};
  const q={melds:[[9,9,9]],river:[{t:9,called:true},{t:10,called:false}],reach:true};
  Object.defineProperty(q,'hand',{get(){throw Error('hidden opponent hand accessed')}});
  const info=cpuVisibleInfo([p,q],0,11,true);
  return {available:info.available,threat:[...info.threats[0]]};
 })()`);
 assert.equal(result.available[0],3);assert.equal(result.available[8],3);assert.equal(result.available[9],1);assert.equal(result.available[10],3);assert.equal(result.available[11],3);
 same(result.threat,[9,10]);
});
test('CPU difficulty is wired to CPU turn and Pon, not human discard or timeout',()=>{
 assert.match(worker,/plan=p\.cpu&&!p\.reach\?cpuDiscardPlan/);
 assert.match(worker,/plan\?\.i\?\?preferredDiscard/);
 assert.match(page,/plan=p\.reach\?\{i:p\.hand\.length-1,w:\[\]\}:cpuDiscardPlan/);
 assert.match(page,/function cpuWantsPon\(i\)/);
});
