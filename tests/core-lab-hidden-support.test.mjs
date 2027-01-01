import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,applyAction,chooseCpu,viewFor,evaluateDuel,available} from '../games/bodo-battle-v4/engine.mjs';
const ids=['boost','rally','seal','wall'];
function make(seed,formation,own,enemy){
 const g=createGame({supportVisibility:"hidden",seed,formation,first:seed%2});
 while(g.phase==='draft')assert(applyAction(g,g.draftTurn,{type:'draft',card:g.pool[0]}));
 assert(applyAction(g,0,{type:'support',supports:[own]}));
 const before=viewFor(g,1);assert.deepEqual(before.supportChoices,[null,null]);assert.deepEqual(before.supports,[[],[]]);assert.equal(before.supportHidden[0],false);
 assert(applyAction(g,1,{type:'support',supports:[enemy]}));
 return g;
}
function check(g){
 for(let i=0;i<2;i++){
  const v=viewFor(g,i),j=1-i;
  assert.equal(v.supportVisibility,'hidden');
  assert.deepEqual(v.supportChoices[j],null);assert.equal(v.choices[j],null);assert.equal(v.supportPending[j],null);
  assert.deepEqual(v.supports[i],g.supports[i]);assert.deepEqual(v.supports[j],g.supportUsed[j]);
  assert.equal(v.supportHidden[j],g.supportUsed[j].length===0);
  assert.equal(v.supportHidden[i],false);assert.deepEqual(v.history,g.history);
 }
}
test('both modes: 4x4 secret identity pairs, both lock orders, fizzle, use, never-used, final, no reuse',()=>{
 let n=0,inactive=0,unused=0;
 for(let f of ['draft','random'])for(let seed=1;seed<=12;seed++)for(let x of ids)for(let y of ids){
  const g=make(seed,f,x,y);check(g);
  for(let r=0;r<5;r++){
   const a=[available(g,0)[0],available(g,1)[0]],s=[r===seed%5?x:null,r===(seed+2)%6?y:null],first=(seed+r)%2,second=1-first;
   const expected=evaluateDuel(g,a,s);
   assert(applyAction(g,first,{type:'play',card:a[first],support:s[first]}));check(g);
   assert(applyAction(g,second,{type:'play',card:a[second],support:s[second]}));check(g);
   assert.deepEqual(g.history.at(-1),expected);
   for(let i=0;i<2;i++)if(s[i]&&!expected.supportActive[i])inactive++;
   if(r===4&&!g.supportUsed[1].length){unused++;assert.equal(viewFor(g,0).supportHidden[1],true)}
   n++;
  }
  assert.equal(g.phase,'end');
 }
 assert(inactive>0&&unused>0);console.log({rounds:n,inactive,unused});
});
function rng(seed){let x=seed;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}}
test('CPU choices invariant under each hidden opposing trump, including locked pending action',()=>{
 let n=0;
 for(let f of ['draft','random'])for(let seed=1;seed<=8;seed++)for(let level of ['easy','normal','hard'])for(let seat of [0,1]){
  let baseline=null;for(let hidden of ids){
   let g=make(seed,f,seat===0?'seal':hidden,seat===1?'seal':hidden);
   const j=1-seat;
   assert(applyAction(g,j,{type:'play',card:available(g,j)[0],support:hidden}));
   const v=viewFor(g,seat);if(!baseline)baseline={view:v,choice:chooseCpu(g,seat,level,rng(seed))};else{
    assert.deepEqual(v,baseline.view);
    assert.deepEqual(chooseCpu(g,seat,level,rng(seed)),baseline.choice);
   }n++;
  }
 }console.log({invariantChecks:n});
});
test('CPU complete games with hidden information',()=>{for(let mode of ['draft','random'])for(let level of ['easy','normal','hard'])for(let seed=1;seed<=8;seed++){
 const g=createGame({supportVisibility:"hidden",formation:mode,seed});let count=0;
 while(g.phase!=='end'&&count++<32){let i=g.phase==='draft'?g.draftTurn:g.phase==='support'?g.supportCommitted[0]?1:0:g.committed[0]?1:0;let a=chooseCpu(g,i,level,rng(seed+count));assert(a&&applyAction(g,i,a));if(g.phase==='battle'&&g.supportCommitted.every(Boolean))check(g)}
 assert.equal(g.phase,'end');
}});

test('old public standard rooms preserve their disclosed identities and advanced stays public',()=>{const g=createGame({seed:123,formation:'random'});applyAction(g,0,{type:'support',supports:['boost']});applyAction(g,1,{type:'support',supports:['wall']});delete g.supportVisibility;assert.deepEqual(viewFor(g,0).supports,[['boost'],['wall']]);const adv=createGame({seed:123,format:'advance',supportVisibility:'hidden'});assert.equal(adv.supportVisibility,'public');});
