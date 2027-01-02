import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame, applyAction, chooseCpu, viewFor, available} from '../games/bodo-battle-v4/engine.mjs';

function rng(seed){return ()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}}
function play(formation,levels,seed,swap=0,check=false){
 const g=createGame({seed,formation,first:0,supportVisibility:'hidden'});
 const r=[rng(seed+123),rng(seed+456)];
 let turns=0;
 while(g.phase!=='end'&&turns++<30){
  const seat=g.phase==='draft'?g.draftTurn:g.phase==='support'?(g.supportCommitted[0]?1:0):g.committed[0]?1:0;
  const level=levels[seat^swap],rand=r[seat]();
  const before=JSON.stringify(g),action=chooseCpu(g,seat,level,()=>rand);
  assert.ok(action);
  assert.equal(JSON.stringify(g),before);
  if(check){
   assert.deepEqual(action,chooseCpu(viewFor(g,seat),seat,level,()=>rand));
   if(g.phase==='battle'&&!g.supportUsed[1-seat].length){
    const hidden=JSON.parse(before),opp=1-seat;
    // Same public state, different secret choice and unspent trump.
    hidden.choices[opp]=available(hidden,opp).at(-1);
    hidden.supports[opp]=[hidden.supportCandidates.find(s=>s!==g.supports[opp][0])];
    hidden.supportChoices[opp]=hidden.supports[opp].slice();
    hidden.supportPending[opp]=hidden.supports[opp][0];
    assert.deepEqual(action,chooseCpu(hidden,seat,level,()=>rand));
   }
  }
  assert.ok(applyAction(g,seat,action));
 }
 assert.equal(g.phase,'end');assert.equal(g.history.length,5);
 return g.winner===null?.5:g.winner===swap?1:0;
}
for(const formation of ['draft','random']){
 test(formation+' CPU levels complete five rounds and ignore hidden inputs',()=>{
  for(const level of ['easy','normal','hard'])for(const seed of [120,417])play(formation,[level,level],seed,0,true);
 });
 test(formation+' normal beats novice over paired random seeds',()=>{
  let wins=0,n=0;
  for(let k=1;k<=100;k++)for(let swap=0;swap<2;swap++){
   wins+=play(formation,['normal','easy'],Math.imul(k+5000,96511),swap);n++;
  }
  assert.ok(wins/n>.55, String(wins/n));
 });
}
