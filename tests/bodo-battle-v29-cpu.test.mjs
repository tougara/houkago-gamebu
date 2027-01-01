import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,applyAction,chooseCpu,viewFor,available} from '../games/bodo-battle-v4/engine.mjs';
for(const format of ['standard','advance'])test(format+' hard CPU uses public choices and leaves state unchanged',()=>{
 for(const seed of [112,213,314,415]){
 const g=createGame({seed,format,first:seed%2});let turns=0;
 while(g.phase!=='end'&&turns++<30){
 const i=g.phase==='draft'?g.draftTurn:g.phase==='support'?(g.supportCommitted[0]?1:0):g.committed[0]?1:0;
 const before=JSON.stringify(g),action=chooseCpu(g,i,'hard',()=>.37);
 assert.ok(action);assert.equal(JSON.stringify(g),before);assert.deepEqual(action,chooseCpu(viewFor(g,i),i,'hard',()=>.37));
 if(g.phase==='battle'){
 const changed=JSON.parse(before),opp=1-i;changed.choices[opp]=available(changed,opp).at(-1);changed.committed[opp]=true;changed.supportPending[opp]=changed.supports[opp].find(s=>!changed.supportUsed[opp].includes(s))??null;
 assert.deepEqual(action,chooseCpu(changed,i,'hard',()=>.37));
 }
 assert.ok(applyAction(g,i,action));
 }
 assert.equal(g.phase,'end');assert.equal(g.history.length,5);
 }
});
