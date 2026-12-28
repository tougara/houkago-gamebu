import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Plus from '../worker/src/bodojan-plus-engine.js';
import * as DX from '../worker/src/bodojan-dx-engine.js';
const configs=[
 ['Plus',Plus,[0,1,2,7,8,9,21,5],[3,4,5,10,11,12,5],[5,5,0,2,4,7,11],5],
 ['DX',DX,[0,1,2,9,10,11,18,19,20,27,13],[0,1,2,3,4,5,6,7,8,13],[13,13,0,2,4,8,17,19,21,30],13]
];
for(const [mode,mod,decl,waiting,pon,tile] of configs){
 const create=mod['createBodojan'+mode],action=mod['bodojan'+mode+'Action'],view=mod['bodojan'+mode+'View'],advance=mod['advanceBodojan'+mode];
 const act=(g,i,a,data={})=>assert(action(g,'p'+i,{stamp:g.stamp,action:a,...data},g.phaseStart+1));
 const step=g=>assert(advance(g,g.deadline));
 function fixture(hands,{pot=0,multi=true,dealer=3,honba=0,bonus=false}={}){
  const g=create(Array.from({length:4},(_,i)=>({id:'p'+i,name:'P'+i})),'p0',1000);
  g.scoreRules=mode==='DX'?14:15;g.dxRules=2;g.phase='turn';g.turn=0;g.dealer=dealer;g.round=3;g.deadline=55000;g.honba=honba;g.pot=pot;g.settings={...g.settings,length:1,multi,requireYaku:false,dealerBonus:bonus,honbaBonus:bonus};g.wall=[21,22,23,24,24];g.dora=mode==='DX'?33:24;g.uraDora=g.dora;g.doras=[g.dora];g.uraDoras=[g.dora];g.deadWall=Array(14).fill(33);
  g.players.forEach((p,i)=>Object.assign(p,{score:25000,hand:(hands[i]||[]).slice(),reach:false,doubleReach:false,ippatsu:false,river:[],melds:[],meldKinds:[],meldSources:[],meldCalled:[],drawn:i===0?tile:null,reserve:20000}));g.before=g.players.map(p=>p.score);return g
 }
 function drop(g,reach=true){act(g,0,'discard',{index:decl.length-1,reach});assert.equal(g.last.t,tile)}
 function respond(g,accepted){while(g.phase==='ron'){const o=g.offers.find(o=>o.answer===null);assert(o);act(g,o.i,'ron',{accept:accepted.includes(o.i)})}}
 const total=g=>g.players.reduce((s,p)=>s+p.score,0)+g.pot;
 test(mode+' declaration Ron preserves original score and prior deposits, including simultaneous winners and end-game settlement',()=>{
  for(const multi of [true,false])for(const bonus of [false,true]){
   const opts={pot:2000,multi,dealer:3,honba:2,bonus};
   const reference=fixture([decl,waiting,[],waiting],opts);drop(reference,false);step(reference);respond(reference,[1,3]);assert.equal(reference.phase,'result');
   const loss=reference.results.reduce((sum,r)=>sum+r.points,0);
   const g=fixture([decl,waiting,[],waiting],opts);g.players[0].score=loss;const before=total(g);drop(g);
   assert.equal(g.players[0].score,loss);assert.equal(view(g,'p0').pot,2000);assert(g.last.reachPending);assert(g.players[0].reach);
   step(g);assert.equal(g.phase,'ron');assert.equal(view(g,'p1').pot,2000);respond(g,[1,3]);
   assert.equal(g.phase,'result');assert.equal(g.players[0].score,0);assert.equal(g.players[0].reach,false);assert.equal(g.players[0].ippatsu,false);assert.equal(g.players[0].doubleReach,false);assert.equal(g.players[0].river[0].reach,false);assert.equal(g.results[0].pot,2000);assert.equal(g.results[1]?.pot,undefined);assert.equal(total(g),before);assert.deepEqual(g.results,reference.results);
  }
 });
 test(mode+' declaration succeeds only after Ron passes, before a competing Pon',()=>{
  const g=fixture([decl,waiting,pon,[]]);const before=total(g);drop(g);assert.equal(g.pot,0);step(g);assert.equal(g.phase,'ron');respond(g,[]);assert.equal(g.phase,'pon');assert.equal(g.pot,1000);assert.equal(g.players[0].score,24000);
  const o=g.offers.find(o=>o.i===2);assert(o);act(g,2,'pon',{accept:true});while(g.phase==='pon'){const q=g.offers.find(q=>q.answer===null);act(g,q.i,'pon',{accept:false})}
  assert.equal(g.phase,'call');assert(g.players[0].reach);assert.equal(g.players[0].ippatsu,false);assert.equal(g.players[0].river[0].called,true);assert.equal(g.pot,1000);assert.equal(total(g),before)
 });
 if(mode==='DX')test('DX declaration stands after Chi and open Kan, with no repeat deposit',()=>{
  for(const kind of ['chi','minkan']){
   const caller=kind==='chi'?3:2,hand=kind==='chi'?[11,12,0,2,4,8,17,19,21,30]:[13,13,13,0,2,4,8,17,19,30],hands=[decl,[],[],[]];hands[caller]=hand;
   const g=fixture(hands);const before=total(g);drop(g);step(g);respond(g,[]);assert.equal(g.phase,'pon');assert.equal(g.pot,1000);
   const opt=g.offers.find(o=>o.i===caller).options.find(o=>o.kind===kind);assert(opt);act(g,caller,'call',opt);while(g.phase==='pon'){const o=g.offers.find(o=>o.answer===null);act(g,o.i,'pon',{accept:false})}
   assert.equal(g.phase,'call');assert.equal(g.players[0].score,24000);assert(g.players[0].reach);assert.equal(g.players[0].ippatsu,false);assert.equal(g.players[0].river[0].called,true);assert.equal(g.pot,1000);assert.equal(total(g),before);
  }
 });
 test(mode+' older saved declaration that paid before Ron can be resumed without erroneous deposit',()=>{
  const g=fixture([decl,waiting,[],[]],{pot:2000});drop(g);delete g.last.reachPending;g.players[0].score-=1000;g.pot+=1000;const before=total(g);step(g);respond(g,[1]);assert.equal(g.results[0].pot,2000);assert.equal(g.players[0].reach,false);assert.equal(total(g),before)
 });
}
