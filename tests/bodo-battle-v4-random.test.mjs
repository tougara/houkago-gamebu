import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,viewFor,card,applyAction,chooseCpu} from '../games/bodo-battle-v4/engine.mjs';
for(const format of ['standard','advance']){
 test(format+' random formation gives unique balanced teams from the existing draft pool',()=>{
  for(let seed=1;seed<=1500;seed++){
   const d=createGame({seed,format}),g=createGame({seed,format,formation:'random'});
   assert.equal(g.formation,'random');assert.equal(g.phase,'support');assert.equal(g.draftIndex,12);assert.equal(g.draftTurn,null);assert.equal(g.pool.length,0);
   assert.ok(g.hands.every(h=>h.length===6&&h.filter(id=>card(id).power<=3).length===3));
   assert.equal(new Set(g.hands.flat()).size,12);assert.deepEqual([...g.hands.flat()].sort((a,b)=>a-b),[...d.pool].sort((a,b)=>a-b));
   assert.deepEqual(g.supportCandidates,d.supportCandidates);assert.deepEqual(g,createGame({seed,format,formation:'random'}));
   assert.equal(viewFor(g,0).formation,'random');delete d.formation;assert.equal(viewFor(d,0).formation,'draft');
   assert.equal(applyAction(g,0,{type:'draft',card:g.hands[0][0]}),false);
  }
 });
 test(format+' random formation completes all five rounds with legal moves',()=>{
  for(let seed=1;seed<=4;seed++){
   const g=createGame({seed,format,formation:'random'});let guard=0;
   while(g.phase!=='end'&&guard++<24){const i=g.phase==='support'?(g.supportCommitted[0]?1:0):(g.committed[0]?1:0);const action=chooseCpu(g,i,seed%2?'hard':'easy',()=>.37);assert.ok(action&&applyAction(g,i,action));if(g.phase==='support'&&g.supportCommitted[i])assert.equal(viewFor(g,1-i).supportChoices[i],null);}
   assert.equal(g.phase,'end');assert.equal(g.history.length,5);
  }
 });
}
