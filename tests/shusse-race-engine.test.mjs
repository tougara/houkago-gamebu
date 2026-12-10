import {test} from 'node:test';import assert from 'node:assert/strict';
import {createRise,riseAction,riseView,RISE_CARDS,RISE_ROLES,RISE_PROMOTIONS} from '../games/shusse-race/engine.js';
const members=[{id:'a',name:'あお',icon:'🐱'},{id:'b',name:'べに',icon:'🐶'}];
const setup=()=>{const g=createRise(members);for(const p of g.players){assert.ok(riseAction(g,p.id,{type:'buy',cardId:'normal'}));assert.ok(riseAction(g,p.id,{type:'ready'}))}return g};
test('prior 20 unique job names with explicitly provisional trial values',()=>{
 assert.equal(RISE_CARDS.length,20);assert.equal(new Set(RISE_CARDS.map(c=>c.name)).size,20);
 assert.deepEqual(RISE_ROLES,['指導係','主任','主務','副長']);
 assert.ok(RISE_CARDS.every(c=>c.dice>=1&&c.dice<=12&&c.cost>0));
});
test('each user has 5 section points; must buy job card before ready; begins on all ready',()=>{
 const g=createRise(members);assert.equal(g.players[0].points,5);
 assert.equal(riseAction(g,'a',{type:'ready'}),false);
 assert.ok(riseAction(g,'a',{type:'buy',cardId:'normal'}));assert.equal(g.players[0].points,4);
 assert.ok(riseAction(g,'a',{type:'ready'}));assert.equal(g.stage,'setup');
 assert.ok(riseAction(g,'b',{type:'buy',cardId:'pt'}));assert.ok(riseAction(g,'b',{type:'ready'}));
 assert.equal(g.stage,'roll');assert.equal(g.players[0].rank,0);
});
test('authoritative turn; roll automatically credits passive income and permits only one purchase',()=>{
 const g=setup();
 assert.equal(riseAction(g,'b',{type:'roll',dice:1}),false);
 assert.ok(riseAction(g,'a',{type:'roll',dice:1},()=>4/6));
 assert.equal(g.roll.total,5);assert.equal(g.players[0].points,7);assert.equal(g.players[1].points,6);
 assert.ok(riseAction(g,'a',{type:'buy',cardId:'pt'}));assert.equal(g.stage,'roll');
 assert.equal(riseAction(g,'a',{type:'buy',cardId:'pt'}),false);
 assert.ok(riseAction(g,'b',{type:'roll',dice:2},()=>0));assert.deepEqual(g.roll.dice,[1,1]);
});
test('invalid actions, purchases, duplicates and wrong turns are rejected',()=>{
 const g=setup();assert.equal(riseAction(g,'a',{type:'promote'}),false);
 assert.equal(riseAction(g,'a',{type:'roll',dice:3}),false);
 assert.ok(riseAction(g,'a',{type:'roll',dice:1},()=>0));
 assert.equal(riseAction(g,'b',{type:'buy',cardId:'pt'}),false);
 assert.equal(riseAction(g,'a',{type:'buy',cardId:'unknown'}),false);
 assert.equal(riseAction(g,'a',{type:'buy',cardId:'long-training'}),false);
 assert.ok(riseAction(g,'a',{type:'pass'}));
});
test('stealing on other turn never makes balances negative',()=>{
 const g=setup();const a=g.players[0],b=g.players[1];
 a.cards.push('rumor');b.points=0;
 riseAction(g,'a',{type:'roll',dice:1},()=>0);riseAction(g,'a',{type:'pass'});
 riseAction(g,'b',{type:'roll',dice:1},()=>.5);
 assert.equal(g.roll.total,4);assert.equal(b.points,0);assert.equal(a.points,6);
});
test('work combo adds bonus only with supporting cards',()=>{
 const g=setup();const a=g.players[0];a.cards.push('pt','wg','cooperation');
 riseAction(g,'a',{type:'roll',dice:2},()=>1/3);assert.equal(g.roll.total,6);
 riseAction(g,'a',{type:'pass'});riseAction(g,'b',{type:'roll',dice:1},()=>0);riseAction(g,'b',{type:'pass'});
 let i=0;const seq=[.5,.7];
 riseAction(g,'a',{type:'roll',dice:2},()=>seq[i++]);assert.equal(g.roll.total,9);
 assert.ok(g.lastEvent.includes('融合と連携')&&g.lastEvent.includes('コンボ'));
 assert.equal(RISE_CARDS.find(c=>c.id==='cooperation').comboBonus,3);
});
test('promotion must be in order; 副長 first wins immediately and locks the game',()=>{
 const g=setup(),a=g.players[0];a.points=100;
 for(let rank=1;rank<=3;rank++){
  riseAction(g,'a',{type:'roll',dice:1},()=>0);
  assert.ok(riseAction(g,'a',{type:'promote'}));assert.equal(a.rank,rank);
  if(rank<3){riseAction(g,'b',{type:'roll',dice:1},()=>0);riseAction(g,'b',{type:'pass'})}
 }
 assert.deepEqual(RISE_PROMOTIONS,[12,25,45]);assert.equal(g.stage,'finished');assert.equal(g.winner,'a');
 assert.equal(riseAction(g,'a',{type:'pass'}),false);
});
test('view is a detached public snapshot with no token exposure',()=>{
 const g=setup(),v=riseView(g);v.players[0].cards.push('fake');
 assert.ok(!g.players[0].cards.includes('fake'));assert.ok(!JSON.stringify(v).includes('token'));
});
