import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CARDS,card,createGame,applyAction,viewFor,chooseCpu,available,evaluateDuel,DRAFT_PATTERN,ROUND_POINTS,MATCH_PATTERNS} from '../games/bodo-battle/engine.mjs';
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296}}
function finishDraft(g,levels=['normal','normal'],r=rng(1)){
 while(g.phase==='draft'){const i=g.draftTurn,a=chooseCpu(g,i,levels[i],r);assert(applyAction(g,i,a))}
}
test('18 character pool and balanced 12-card deal: exactly three per strength',()=>{
 assert.equal(CARDS.length,18);assert.equal(new Set(CARDS.map(c=>c.id)).size,18);
 for(let seed=1;seed<=300;seed++){
  const g=createGame({seed});assert.deepEqual(g.pool,createGame({seed}).pool);assert.equal(new Set(g.pool).size,12);
  assert.deepEqual([2,3,4,5].map(p=>g.pool.filter(id=>card(id).power===p).length),[3,3,3,3]);
  assert.deepEqual([...g.roundPoints].sort(),MATCH_PATTERNS.find(p=>p.id===g.pattern).points);
  const first=g.draftFirst,order=[];
  while(g.phase==='draft'){const seat=g.draftTurn;order.push(seat);assert(!applyAction(g,1-seat,{type:'draft',card:g.pool[0]}));assert(applyAction(g,seat,{type:'draft',card:g.pool[0]}))}
  assert.deepEqual(order,DRAFT_PATTERN.map(x=>x^first));
  assert.deepEqual(g.hands.map(x=>x.length),[6,6]);assert.equal(new Set(g.hands.flat()).size,12);assert.equal(g.draftTurn,null);
 }
});
test('each seat only sees own chosen card before both commit; rejected inputs leave state intact',()=>{
 const g=createGame({seed:432});finishDraft(g);
 const a=g.hands[0][0],b=g.hands[1][0];
 const snapshot=JSON.stringify(g);assert(!applyAction(g,0,{type:'play',card:b}));assert.equal(JSON.stringify(g),snapshot);
 assert(applyAction(g,0,{type:'play',card:a}));assert(!applyAction(g,0,{type:'play',card:g.hands[0][1]}));
 assert.equal(viewFor(g,0).choices[0],a);assert.deepEqual(viewFor(g,1).choices,[null,null]);
 assert.deepEqual(viewFor(g,1).committed,[true,false]);assert(!('rng' in viewFor(g,1)));
 assert.equal(g.history.length,0);assert(applyAction(g,1,{type:'play',card:b}));assert.equal(g.round,1);assert.deepEqual(g.history[0].cards,[a,b]);
 assert.deepEqual(g.choices,[null,null]);assert(!applyAction(g,0,{type:'play',card:a}));
});
test('abilities evaluate simultaneously and compare original power, not boosted power',()=>{
 const g=createGame({seed:1});g.phase='battle';g.round=0;g.roundPoints=[3,1,2,1,2];g.scores=[0,0];
 assert.deepEqual(evaluateDuel(g,[0,16]).power,[6,6]);assert.equal(evaluateDuel(g,[0,16]).winner,0);
 assert.deepEqual(evaluateDuel(g,[10,1]).power,[6,6]);assert.equal(evaluateDuel(g,[10,1]).winner,0);
 assert.deepEqual(evaluateDuel(g,[10,2]).bonus,[0,0]);
 g.round=3;g.scores=[0,3];g.history=[{cards:[0,2],winner:1}];assert.deepEqual(evaluateDuel(g,[4,13]).power,[6,6]);assert.equal(evaluateDuel(g,[4,13]).winner,0);
 g.round=0;g.scores=[0,0];g.history=[];g.roundPoints=[1,2,3,1,2];assert.equal(evaluateDuel(g,[5,12]).winner,null);
});
test('300 seeded matches play exactly five rounds, preserve card and score invariants',()=>{
 for(let seed=1;seed<=300;seed++){
  const g=createGame({seed});const r=rng(seed*11);const levels=['easy','normal'];const original=g.pool.slice().sort((a,b)=>a-b);
  finishDraft(g,levels,r);assert.deepEqual(g.hands.flat().sort((a,b)=>a-b),original);
  while(g.phase==='battle'){
   const a=chooseCpu(g,0,levels[0],r);assert(applyAction(g,0,a));
   // A CPU's action must be independent of the actual opponent hidden card.
   const clone=JSON.parse(JSON.stringify(g));clone.choices[0]=available(g,0).at(-1);
   const b=chooseCpu(g,1,levels[1],rng(seed));const alternative=chooseCpu(clone,1,levels[1],rng(seed));assert.deepEqual(b,alternative);
   assert(applyAction(g,1,b));
  }
  assert.equal(g.round,5);assert.equal(g.history.length,5);assert.deepEqual(g.used.map(x=>x.length),[5,5]);
  assert.deepEqual([available(g,0).length,available(g,1).length],[1,1]);
  const scored=[0,0];for(const h of g.history){assert.equal(h.point,g.roundPoints[h.round]);if(h.winner!==null)scored[h.winner]+=h.point}
  assert.deepEqual(g.scores,scored);assert(g.scores[0]+g.scores[1]<=g.roundPoints.reduce((a,b)=>a+b,0));
  assert(!applyAction(g,0,{type:'play',card:available(g,0)[0]}));
 }
});
test('hard CPU is legal and does not inspect hidden pick',()=>{
 const g=createGame({seed:888});finishDraft(g,['hard','hard']);
 while(g.phase==='battle'){
  const a=chooseCpu(g,0,'hard',rng(12));assert(a&&available(g,0).includes(a.card));assert(applyAction(g,0,a));
  const changed=JSON.parse(JSON.stringify(g));changed.choices[0]=available(g,0).at(-1);
  const b=chooseCpu(g,1,'hard',rng(13));assert.equal(chooseCpu(changed,1,'hard',rng(13)).card,b.card);assert(applyAction(g,1,b));
 }
 assert.equal(g.phase,'end');
});

test('all four point patterns can occur and are fully public before drafting',()=>{const seen=new Set();for(let seed=1;seed<300;seed++){const g=createGame({seed});seen.add(g.pattern);assert.equal(viewFor(g,0).pattern,g.pattern);assert.deepEqual(viewFor(g,1).roundPoints,g.roundPoints);assert.deepEqual([...new Set(g.roundPoints)].sort(),[1,2,3]);}assert.equal(seen.size,4)});

test('three six-character types and link skills depend only on previously played own type',()=>{assert.deepEqual(['attack','guard','trick'].map(t=>CARDS.filter(c=>c.type===t).length),[6,6,6]);const g=createGame({seed:37});g.round=1;g.roundPoints=[1,2,3,1,2];g.history=[{cards:[0,1],winner:0}];assert.deepEqual(evaluateDuel(g,[2,11]).bonus,[3,4]);g.history=[{cards:[1,0],winner:1}];assert.deepEqual(evaluateDuel(g,[2,11]).bonus,[0,0]);});
