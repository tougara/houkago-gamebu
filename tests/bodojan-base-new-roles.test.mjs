import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {evaluate,secondaryRoleIds,waits,cpuChoice,roles,winAmount,createBodojan,bodojanAction,bodojanView} from '../worker/src/bodojan-engine.js';
const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8'),ctx=vm.createContext({module:{exports:{}}});
vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
const cpu=ctx.module.exports;
const triple=(...ts)=>ts.flatMap(t=>[t,t,t]);
test('three new roles require real triples; existing stronger roles and previous matches stay intact',()=>{
 for(const [ts,id,points] of [[[6,9,12],20,420],[[5,7,10],21,180],[[3,4,11],22,240]]){
  const h=triple(...ts);assert.equal(evaluate(h).i,id);assert.equal(evaluate(h).score,points);assert.equal(cpu.evaluate(h).i,id);
  assert.notEqual(evaluate(h,false,null,1).i,id);assert.notEqual(evaluate(h.slice(0,8).concat(14)).i,id);
  const w=waits(h.slice(0,8)).find(w=>w.t===ts[2]);assert.equal(w.i,id);assert.ok(secondaryRoleIds(h).includes(18));
  assert.ok(cpu.roleCandidates(h.slice(0,8)).some(x=>x.i===id&&x.missing===1));
  assert.ok(!cpu.roleCandidates(h.slice(0,8),[ts[2]]).some(x=>x.i===id&&x.missing===1));
  assert.equal(winAmount({n:4,dealer:0,scoreVersion:2},1,points,2),{420:12000,180:3900,240:5200}[points]);
 }
 assert.equal(evaluate(triple(6,7,8)).i,0);
 assert.equal(evaluate(triple(4,9,10)).i,1);assert.ok(secondaryRoleIds(triple(4,9,10)).includes(22));
 assert.equal(evaluate(triple(9,10,12)).i,20);assert.ok(secondaryRoleIds(triple(9,10,12)).includes(22));
 assert.equal(roles.length,23);
});
test('new rooms and begin negotiate roleRules; old rooms retain prior version without score migration',()=>{
 let g=createBodojan([{id:'a',name:'a'},{id:'b',name:'b'}],'a',1);assert.equal(g.roleRules,3);delete g.roleRules;
 assert.equal(bodojanView(g,'a').roleRules,3);
 assert.ok(bodojanAction(g,'a',{action:'begin',stamp:g.stamp},2));assert.equal(g.roleRules,3);
 delete g.roleRules;assert.equal(bodojanView(g,'a').roleRules,1);assert.equal(g.scoreVersion,2);
});
test('browser/worker choose same hard actions on seeded 600 hands, old and new rules',()=>{
 let seed=314;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let j=0;j<600;j++){let d=cpu.deck(),h=Array.from({length:9},()=>d.splice(Math.floor(r()*d.length),1)[0]),vis=Array.from({length:10},()=>d.splice(Math.floor(r()*d.length),1)[0]);for(const roleRules of [1,2])assert.equal(cpuChoice(h,vis,'hard',{roleRules}).i,cpu.cpuChoice(h,vis,'hard',{roleRules}).i)}
});

test('renamed classic roles preserve scoring IDs, conditions and match the observer',()=>{
 const spectator=readFileSync(new URL('../games/bodojan/spectator/spectator.js',import.meta.url),'utf8');
 const names=vm.runInNewContext(spectator.match(/const CLASSIC_ROLES=(\[[^;]+\])/)[1]);
 assert.deepEqual(Array.from(names),roles.map(r=>r[0]));
 for(const [ts,id,name,score] of [[[0,2,3],9,'両手にゴリラ',240],[[2,3,5],16,'エチケットゴリラ',180]]){
  for(const fn of [evaluate,cpu.evaluate]){
   const r=fn(triple(...ts));assert.equal(r.i,id);assert.equal(r.name,name);assert.equal(r.score,score);
  }
 }
});
