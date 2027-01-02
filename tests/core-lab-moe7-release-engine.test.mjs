import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as trial from '../games/bodo-battle-v4/engine.mjs';
import * as original from '../games/bodo-battle-v3/engine.mjs';
import service from '../worker/src/index.js';
const trumps=[null,'boost','rally','seal','wall'];
const beats={attack:'trick',trick:'guard',guard:'attack'};
function compare(cards,power){
 if(power[0]!==power[1])return [power[0]>power[1]?0:1,null];
 if(cards[0].type===cards[1].type)return [null,null];
 const w=beats[cards[0].type]===cards[1].type?0:1;return [w,w];
}
function oracle(g,ids,ss){
 const r=original.evaluateDuel(g,ids,ss),cards=ids.map(trial.card);
 const moe=ids.indexOf(9);
 if(moe<0)return r;
 r.bonus[moe]=r.base[1-moe]+r.bonus[1-moe]===7?5:0;
 r.preSupportPower=r.base.map((x,i)=>x+r.bonus[i]);
 [r.preSupportWinner]=compare(cards,r.preSupportPower);
 r.finalBonus=r.bonus.slice();
 r.supportReduction=r.bonus.map((b,i)=>ss[1-i]==='seal'?Math.min(b,2):0);
 r.power=r.base.map((x,i)=>x+r.bonus[i]+r.supportBoost[i]-r.supportReduction[i]);
 [r.winner,r.tieBreak]=compare(cards,r.power);r.ironWall=null;
 if(r.winner!==null){const loser=1-r.winner,d=r.power[r.winner]-r.power[loser];if(ss[loser]==='wall'&&d>=1&&d<=2){r.ironWall=loser;r.winner=null}}
 r.supportActive=ss.map((s,i)=>s==='boost'||s==='rally'&&r.supportBoost[i]>0||s==='seal'&&r.supportReduction[1-i]>0||s==='wall'&&r.ironWall===i);
 return r;
}
test('only Moe changes; exhaustive independent oracle for standard trumps',()=>{
 // All 17 other cards must be exactly unchanged, including skill labels.
 assert.deepEqual(trial.CARDS.filter(c=>c.id!==9).map(c=>trial.cardForGame({moeAbilityVersion:2,karappyAbilityVersion:1},c.id)),original.CARDS.filter(c=>c.id!==9));
 assert.equal(trial.card(9).power,3);assert.equal(trial.card(9).type,'attack');assert.equal(trial.card(9).amount,5);assert.deepEqual(trial.SUPPORTS,original.SUPPORTS);
 const g0=trial.createGame({seed:23,formation:'random',supportVisibility:'hidden',karappyAbilityVersion:1});
 let checked=0,activations=0;
 for(let round=0;round<5;round++)for(const scores of [[0,0],[0,2],[2,0]])for(const winner of [null,0,1])for(const prior of [[0,1],[1,3],[3,0]])for(const a of trial.CARDS)for(const b of trial.CARDS){
 if(a.id===b.id)continue;
 const g={...g0,round,scores,history:round===0?[]:[{cards:prior,winner}]};
 for(const sa of trumps)for(const sb of trumps){const ids=[a.id,b.id],ss=[sa,sb],r=trial.evaluateDuel(g,ids,ss);assert.deepEqual(r,oracle(g,ids,ss));checked++;if(r.bonus[ids.indexOf(9)]===5)activations++}
 }
 assert.equal(checked,1032750);assert(activations>0);console.log({checked,activations});
});
test('6, 7, 8 before trumps, seal and boost do not change trigger',()=>{
 const g={...trial.createGame(),round:4,scores:[0,0],history:[{cards:[0,0],winner:0}]};
 let r=trial.evaluateDuel(g,[9,5],[null,null]);assert.deepEqual(r.bonus,[0,1]);assert.deepEqual(r.power,[3,6]);
 r=trial.evaluateDuel(g,[9,6],[null,null]);assert.deepEqual(r.bonus,[5,3]);assert.deepEqual(r.power,[8,7]);
 r=trial.evaluateDuel(g,[9,11],[null,null]);assert.deepEqual(r.bonus,[0,5]);assert.deepEqual(r.power,[3,8]);
 r=trial.evaluateDuel(g,[9,6],['seal','seal']);assert.deepEqual(r.bonus,[5,3]);assert.deepEqual(r.power,[6,5]);
 r=trial.evaluateDuel(g,[9,5],[null,'boost']);assert.deepEqual(r.bonus,[0,1]);assert.deepEqual(r.power,[3,8]);
 r=trial.evaluateDuel(g,[9,6],[null,'boost']);assert.deepEqual(r.bonus,[5,3]);assert.deepEqual(r.power,[8,9]);
 r=trial.evaluateDuel(g,[9,1],[null,'wall']);assert.deepEqual(r.power,[8,7]);assert.equal(r.winner,null);
});
test('official rule versions and old room continue safely',()=>{
 const g={...trial.createGame({seed:17}),round:4,scores:[0,0]};
 assert.equal(trial.viewFor(g,0).moeAbilityVersion,2);
 delete g.moeAbilityVersion;
 assert.equal(trial.viewFor(g,0).moeAbilityVersion,1);
 assert.equal(trial.cardForGame(g,9).skill,'守備崩し');
 assert.deepEqual(trial.evaluateDuel(g,[9,6]).power,[3,7]);
 assert.deepEqual(trial.evaluateDuel(g,[9,1]).power,[7,7]);
 assert.equal(trial.createGame({format:'advance'}).moeAbilityVersion,1);
 assert.equal(trial.createGame({moeAbilityVersion:1}).moeAbilityVersion,1);
});
