import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const worker=fs.readFileSync(new URL('../worker/src/bodojan-plus-engine.js',import.meta.url),'utf8'),page=fs.readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
const make=(source,offline=false)=>{
 const code=offline?source.slice(source.indexOf('const TILE_TYPES=25'),source.indexOf('function newState(')):source.replace(/export\s+(?=(?:const|function)\b)/g,'').replace(/export\s+\{[^}]*\};/g,'');
 const ctx=vm.createContext({crypto,performance,Math});vm.runInContext(code,ctx);
 return (expr,vars={})=>{Object.assign(ctx,vars);return JSON.parse(JSON.stringify(vm.runInContext(expr,ctx)))}
};
const W=make(worker),O=make(page,true);
function both(expr,vars){const w=W(expr,vars);assert.deepEqual(w,O(expr,vars));return w}
test('hard v9 damaten only for live, valuable, narrow/late/threatened waits; ordinary waits riichi',()=>{
 for(const {plan,remaining,reached,rules,expected} of [
  {plan:{live:3,mean:3500},remaining:40,reached:0,rules:9,expected:false},
  {plan:{live:6,mean:3500},remaining:40,reached:0,rules:9,expected:true},
  {plan:{live:6,mean:3500},remaining:10,reached:0,rules:9,expected:false},
  {plan:{live:5,mean:3500},remaining:40,reached:1,rules:9,expected:false},
  {plan:{live:2,mean:1000},remaining:40,reached:0,rules:9,expected:true},
  {plan:{live:0,mean:6000},remaining:40,reached:0,rules:9,expected:false},
  {plan:{live:5,mean:3500,ronBlocked:true},remaining:40,reached:0,rules:9,expected:false},
  {plan:{live:2,mean:5000},remaining:5,reached:1,rules:8,expected:true}
 ])assert.equal(both('cpuShouldReach(plan,remaining,{reached},rules)',{plan,remaining,reached,rules}),expected);
});
test('v9 actual-score wait value uses live copies, excludes hidden and exhausted waits',()=>{
 const rest=[1,2,3,1,2,3,4],melds=[],w=[4],available=Array(25).fill(3);
 const args={rest,melds,w,available};
 const value=both('cpuWaitValue(rest,melds,w,available,4,false,9)',args);
 assert.equal(value.live,3);assert.ok(value.mean>=4000);
 available[4]=0;assert.deepEqual(both('cpuWaitValue(rest,melds,w,available,4,false,9)',args),{live:0,mean:0});
});
test('browser/worker hard v9 decisions agree, normal/easy v8→v9 unchanged',()=>{
 let seed=23;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let k=0;k<120;k++){
  const d=Array.from({length:100},(_,i)=>Math.floor(i/4)),h=Array.from({length:8},()=>d.splice(Math.floor(r()*d.length),1)[0]);
  const v=Array.from({length:10},()=>d.splice(Math.floor(r()*d.length),1)[0]),info={available:Array.from({length:25},(_,i)=>4-h.concat(v).filter(t=>t===i).length),ownRiver:[],threats:[],dora:12,furiten:false,reached:k%2},args={h,info,melds:[]};
  both("cpuDiscardPlan(h,melds,25,false,'hard',info,()=>0.2,9)",args);
  for(const level of ['normal','easy'])assert.deepEqual(W("cpuDiscardPlan(h,melds,25,false,level,info,()=>0.2,9)",{...args,level}),W("cpuDiscardPlan(h,melds,25,false,level,info,()=>0.2,8)",{...args,level}));
 }
});


test('v12 additional-role potential recognizes near chanta, junchan, mini straight and small three characters',()=>{
 for(const rest of [[0,1,21,21,6,5,4],[0,1,6,6,5,4,14],[0,1,2,3,4,5,6],[21,21,22,22,23,23,1]]){
  const available=Array.from({length:25},(_,i)=>4-rest.filter(t=>t===i).length);
  assert.ok(both('cpuExtraRolePotential(rest,[],available)',{rest,available})>0);
 }
 const rest=[21,21,22,22,23,23,1],available=Array(25).fill(0);
 assert.equal(both('cpuExtraRolePotential(rest,[],available)',{rest,available}),0);
});
test('v12 hard decisions converge across browsers and Worker with actual visible availability; easy/normal unchanged',()=>{
 let seed=653;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let k=0;k<160;k++){
  const d=Array.from({length:100},(_,i)=>Math.floor(i/4)),h=Array.from({length:8},()=>d.splice(Math.floor(r()*d.length),1)[0]);
  const v=Array.from({length:10},()=>d.splice(Math.floor(r()*d.length),1)[0]),info={available:Array.from({length:25},(_,i)=>4-h.concat(v).filter(t=>t===i).length),ownRiver:new Set(),threats:[],dora:12,furiten:k%2===0,reached:k%2},args={h,info,melds:[]};
  const plan=both("cpuDiscardPlan(h,melds,25,false,'hard',info,()=>0.2,12)",args);
  assert.ok(plan.i>=0&&plan.i<h.length);
  for(const level of ['normal','easy'])assert.deepEqual(W("cpuDiscardPlan(h,melds,25,false,level,info,()=>0.2,12)",{...args,level}),W("cpuDiscardPlan(h,melds,25,false,level,info,()=>0.2,11)",{...args,level}));
 }
});
