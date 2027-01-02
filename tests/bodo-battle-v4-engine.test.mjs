import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,applyAction,viewFor,chooseCpu,evaluateDuel,FORMATS,CARDS,cardForGame} from '../games/bodo-battle-v4/engine.mjs';
import * as legacy from '../games/bodo-battle-v3/engine.mjs';
test('unchanged legacy roster and battle arithmetic, same advanced random sequence',()=>{
 assert.deepEqual(CARDS.map(c=>cardForGame({moeAbilityVersion:1},c.id)),legacy.CARDS);assert.deepEqual(CARDS.filter(c=>c.id!==9&&c.id!==17),legacy.CARDS.filter(c=>c.id!==9&&c.id!==17));let checked=0;
 for(let seed=1;seed<=200;seed++){
 const std=createGame({seed,format:'standard'}),adv=createGame({seed,format:'advance'}),old=legacy.createGame({seed});
 assert.deepEqual(std.pool,adv.pool);assert.deepEqual(adv.pool,old.pool);assert.deepEqual(adv.supportCandidates,old.supportCandidates);assert.deepEqual(std.supportCandidates,['boost','rally','seal','wall']);
 for(const round of [0,2,4])for(const a of CARDS)for(const c of CARDS){const context={...adv,round,scores:[1,2],history:[]},ids=[a.id,c.id];const sa=std.supportCandidates[(seed+round)%4],sb=std.supportCandidates[(seed+1+round)%4];assert.deepEqual(evaluateDuel(context,ids,[sa,sb]),legacy.evaluateDuel(context,ids,[sa,sb]));checked++;}
 }
 assert.equal(checked,194400);
});
for(const format of ['standard','advance'])for(const level of ['easy','normal','hard'])test(format+' '+level+' CPU five-round legality',()=>{
 for(let seed=1;seed<=8;seed++){const g=createGame({seed,format});let guard=0;while(g.phase!=='end'&&guard++<30){const seat=g.phase==='draft'?g.draftTurn:g.phase==='support'?(g.supportCommitted[0]?1:0):g.committed[0]?1:0,action=chooseCpu(g,seat,level,()=>.2);assert.ok(action&&applyAction(g,seat,action));if(g.phase==='support'&&g.supportCommitted[seat])assert.equal(viewFor(g,1-seat).supportChoices[seat],null);}
 assert.equal(g.history.length,5);assert.equal(g.phase,'end');for(const hand of g.supports)assert.equal(hand.length,FORMATS[format].supportCount);for(const used of g.supportUsed)assert.ok(used.length<=FORMATS[format].supportCount);}
});
