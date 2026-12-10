import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRise,riseAction,riseView,RISE_CARDS,RISE_LANDMARKS,RISE_ROLES,RISE_INITIAL_ROUNDS,facilityCost,landmarkCost} from '../games/shusse-race/engine.js';
const people=(n=3)=>Array.from({length:n},(_,i)=>({id:'p'+i,name:'社員'+i,icon:'🐱'}));
const one=()=>0.00001;
const gcreate=(n=3)=>createRise(people(n),one);
const purchase=(g,id,type='low')=>{
 const p=g.players[g.turnIndex];
 const c=g.market[type].find(x=>x.id===id)||g.market[type].find(x=>{
  const card=RISE_CARDS.find(v=>v.id===x.id);
  return card&&facilityCost(g,p,x.id)<=p.points;
 });
 if(c)return riseAction(g,p.id,{type:'buy',cardId:c.id},one);
 return riseAction(g,p.id,{type:'pass'},one);
};
const setup=(g)=>{while(g.stage==='setup')riseAction(g,g.players[g.turnIndex].id,{type:'pass'},one);return g};
const rolled=(g,dice=1,r=one)=>{const id=g.players[g.turnIndex].id;return riseAction(g,id,{type:'roll',dice},r)};
test('86 facility cards (13×5 and 7×3), 20 distinct landmarks and familiar job names',()=>{
 assert.equal(RISE_CARDS.length,20);assert.equal(RISE_LANDMARKS.length,20);
 assert.equal(RISE_CARDS.reduce((n,x)=>n+x.count,0),86);
 assert.equal(RISE_CARDS.filter(x=>x.count===5).length,13);
 assert.equal(RISE_CARDS.filter(x=>x.count===3).length,7);
 assert.equal(new Set(RISE_CARDS.map(x=>x.name)).size,20);
 assert.equal(new Set(RISE_LANDMARKS.map(x=>x.name)).size,20);
 assert.ok(RISE_LANDMARKS.every(x=>x.costs.length===3&&x.costs[0]<x.costs[1]&&x.costs[1]<x.costs[2]));
 assert.deepEqual(RISE_ROLES,['指導係','主任','主務','副長']);
});
test('market has 5 distinct visible types in each deck and physical cards are conserved',()=>{
 const g=gcreate();
 for(const key of ['low','high','landmark']){
  assert.equal(g.market[key].length,5);
  assert.equal(new Set(g.market[key].map(x=>x.id)).size,5);
  assert.ok(g.market[key].every(x=>x.count>0));
 }
 const physical=()=>g.decks.low.length+g.decks.high.length+g.market.low.reduce((a,x)=>a+x.count,0)+g.market.high.reduce((a,x)=>a+x.count,0)+g.players.reduce((a,x)=>a+x.cards.length,0);
 assert.equal(physical(),86);
 const actor=g.players[0],cheap=g.market.low.find(x=>facilityCost(g,actor,x.id)<=actor.points);
 assert.ok(cheap);
 assert.ok(riseAction(g,actor.id,{type:'buy',cardId:cheap.id}));
 assert.equal(physical(),86);
 assert.equal(g.market.low.length,5);
 const view=riseView(g);
 assert.ok(!('decks' in view),'do not leak shuffled hidden order to online clients');
 assert.deepEqual(view.remaining.low,g.decks.low.length);
});
test('three initial clockwise purchases permit one visible job per turn, or pass',()=>{
 const g=gcreate(4);
 assert.equal(g.stage,'setup');assert.equal(g.setupRound,1);assert.equal(g.players[0].points,5);
 assert.equal(riseAction(g,'p1',{type:'pass'}),false,'wrong player');
 assert.equal(riseAction(g,'p0',{type:'buy',cardId:g.market.landmark[0].id}),false,'cannot promote in setup');
 const first=g.market.low.find(x=>facilityCost(g,g.players[0],x.id)<=5);
 assert.ok(riseAction(g,'p0',{type:'buy',cardId:first.id}));
 assert.equal(g.players[0].cards.length,1);
 assert.equal(riseAction(g,'p0',{type:'pass'}),false,'one purchase per draft turn');
 for(let n=1;n<12;n++)riseAction(g,g.players[g.turnIndex].id,{type:'pass'});
 assert.equal(g.stage,'roll');
 assert.equal(g.setupRound,3);assert.equal(g.turnIndex,0);assert.equal(g.turn,1);
 assert.equal(g.players.every(p=>p.rank===0),true);
});
test('one/two dice, no flat income; zero-section relief after all effects',()=>{
 const g=setup(gcreate(2)),p=g.players[0];
 p.points=5;
 assert.equal(riseAction(g,'p1',{type:'roll',dice:1}),false);
 assert.equal(riseAction(g,'p0',{type:'roll',dice:3}),false);
 assert.ok(rolled(g,1,one));
 assert.equal(g.roll.total,1);
 assert.equal(p.points,5,'no unconditional +1');
 assert.equal(g.stage,'shop');
 assert.ok(riseAction(g,'p0',{type:'pass'}));
 assert.ok(rolled(g,2,one));assert.deepEqual(g.roll.dice,[1,1]);
 assert.ok(riseAction(g,'p1',{type:'pass'}));
 p.points=0;
 assert.ok(rolled(g,1,one));assert.equal(p.points,1,'only receives relief if 0 entering build phase');
});
test('red pays reverse turn order before blue and green income; insufficient payment cannot go negative',()=>{
 const g=setup(gcreate()),[a,b,c]=g.players;
 a.points=3;a.cards.push('pt');b.cards.push('rumor');c.cards.push('rumor');
 const r=()=>.34; // die 3
 assert.ok(rolled(g,1,r));
 assert.equal(g.roll.total,3);assert.equal(g.stage,'shop');
 assert.equal(c.points,7,'counter-clockwise last participant receives full 2');
 assert.equal(b.points,6,'next participant gets remaining 1');
 assert.equal(a.points,2,'3 paid first, 2 recovered by green');
 assert.ok(g.log.some(s=>s.includes('PT')));
});
test('purple business negotiation pauses player and only owner can choose a valid opponent',()=>{
 const g=setup(gcreate()),a=g.players[0];
 a.cards.push('chief-one');g.players[1].points=10;
 assert.ok(rolled(g,2,()=>.6)); // 4+4=8
 assert.equal(g.stage,'effect');assert.equal(g.pending.cardId,'chief-one');
 assert.equal(riseAction(g,'p1',{type:'choose',targetId:'p0'}),false);
 assert.equal(riseAction(g,'p0',{type:'choose',targetId:'p0'}),false);
 assert.ok(riseAction(g,'p0',{type:'choose',targetId:'p1'}));
 assert.equal(g.stage,'shop');assert.equal(g.players[1].points,6);
 assert.equal(a.points,9);
});
test('landmark purchase cost depends on each project and own promotion number; third ends immediately',()=>{
 const g=setup(gcreate(2)),a=g.players[0];a.points=200;g.stage='shop';
 let totals=0;
 for(let i=0;i<3;i++){
  g.turnIndex=0;
  const id=g.market.landmark.find(x=>!a.landmarks.includes(x.id)).id;
  const card=RISE_LANDMARKS.find(x=>x.id===id),cost=landmarkCost(g,a,id);
  assert.equal(cost,card.costs[i]);
  const before=a.points;
  assert.ok(riseAction(g,a.id,{type:'buy',cardId:id}));
  assert.equal(a.rank,i+1);
  assert.equal(a.landmarks.length,i+1);
  assert.ok(a.points<=before);
  totals++;
  if(i<2)g.stage='shop';
 }
 assert.equal(totals,3);assert.equal(g.stage,'finished');assert.equal(g.winner,a.id);
 assert.equal(riseAction(g,a.id,{type:'pass'}),false);
});
test('multiple copies activate, and job combo needs its named support',()=>{
 const g=setup(gcreate(2)),a=g.players[0];a.cards.push('pt','wg','cooperation','cooperation');
 const i=0;const r=[.5,.70];let j=0;
 assert.ok(rolled(g,2,()=>r[j++])); // 4 + 5=9
 assert.equal(g.roll.total,9);
 assert.equal(a.points,5+2*(5+3));
 assert.ok(g.log.some(x=>x.includes('コンボ')));
});
test('market is only place to buy: unseen ID, self repeat landmark, wrong phase rejected',()=>{
 const g=gcreate(),p=g.players[0];
 assert.equal(riseAction(g,p.id,{type:'buy',cardId:'fake'}),false);
 assert.equal(riseAction(g,p.id,{type:'buy',cardId:'unseen'}),false);
 assert.equal(riseAction(g,p.id,{type:'roll',dice:1}),false);
 setup(g);p.points=50;g.stage='shop';
 const landmark=g.market.landmark[0].id;
 assert.ok(riseAction(g,p.id,{type:'buy',cardId:landmark}));
 g.stage='shop';g.turnIndex=0;
 assert.equal(riseAction(g,p.id,{type:'buy',cardId:landmark}),false);
 assert.equal(riseAction(g,p.id,{type:'buy',cardId:'unseen'}),false);
});
test('market and card effects deterministic from injected shuffle and dice rng',()=>{
 const a=gcreate(2),b=gcreate(2);
 assert.deepEqual(a,b);
 setup(a);setup(b);
 for(let i=0;i<8;i++){
  rolled(a,1,()=>.25);rolled(b,1,()=>.25);
  riseAction(a,a.players[a.turnIndex].id,{type:'pass'});
  riseAction(b,b.players[b.turnIndex].id,{type:'pass'});
 }
 assert.deepEqual(a,b);
});
