import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as trial from '../games/bodo-battle-v4/engine.mjs';
import * as original from '../games/bodo-battle-v3/engine.mjs';
const trumps=[null,'boost','rally','seal','wall'];
const beats={attack:'trick',trick:'guard',guard:'attack'};
function compare(cards,power){
 if(power[0]!==power[1])return [power[0]>power[1]?0:1,null];
 if(cards[0].type===cards[1].type)return [null,null];
 const w=beats[cards[0].type]===cards[1].type?0:1;return [w,w];
}
function oracle(g,ids,ss){
 const r=original.evaluateDuel(g,ids,ss),cards=ids.map(trial.card);
 const moe=ids.indexOf(9),karappy=ids.indexOf(17);
 if(karappy>=0&&g.karappyAbilityVersion===2)r.bonus[karappy]=r.base[1-karappy]===4?2:0;
 if(moe>=0&&g.moeAbilityVersion===2)r.bonus[moe]=r.base[1-moe]+r.bonus[1-moe]===7?5:0;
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
test('only Moe name and Karappy skill change; independent standard arithmetic',()=>{
 assert.deepEqual(trial.CARDS.filter(c=>c.id!==9&&c.id!==17),original.CARDS.filter(c=>c.id!==9&&c.id!==17));
 assert.equal(trial.card(9).skill,'戦力7キラー');
 assert.equal(trial.card(9).effect,'opSeven');
 assert.equal(trial.card(9).amount,5);
 assert.equal(trial.card(17).skill,'基本4キラー');
 assert.equal(trial.card(17).power,5);
 assert.equal(trial.card(17).type,'attack');
 assert.equal(trial.card(17).amount,2);
 assert.deepEqual(trial.SUPPORTS,original.SUPPORTS);
 const g0=trial.createGame({seed:23,formation:'random',supportVisibility:'hidden'});
 let checked=0,activations=0;
 for(const mode of [1,2])for(let round=0;round<5;round++)for(const scores of [[0,0],[0,2],[2,0]])for(const winner of [null,0,1])for(const prior of [[0,1],[1,3],[3,0]])for(const a of trial.CARDS)for(const b of trial.CARDS){
 if(a.id===b.id)continue;
 const g={...g0,karappyAbilityVersion:mode,round,scores,history:round===0?[]:[{cards:prior,winner}]};
 for(const sa of trumps)for(const sb of trumps){const ids=[a.id,b.id],ss=[sa,sb],r=trial.evaluateDuel(g,ids,ss);assert.deepEqual(r,oracle(g,ids,ss));checked++;if(mode===2&&r.bonus[ids.indexOf(17)]===2)activations++}
 }
 assert.equal(checked,2065500);assert(activations>0);console.log({checked,activations});
});
test('basic 3, 4, 5 across all five rounds; trumps cannot trigger it; legacy compatibility',()=>{
 const g=trial.createGame({seed:42});
 for(let round=0;round<5;round++){
  g.round=round;
  assert.equal(trial.evaluateDuel(g,[17,9]).bonus[0],0);
  assert.equal(trial.evaluateDuel(g,[17,6]).bonus[0],2);
  assert.equal(trial.evaluateDuel(g,[17,5]).bonus[0],0);
  assert.equal(trial.evaluateDuel(g,[17,9],[null,'boost']).bonus[0],0);
  const r=trial.evaluateDuel(g,[17,6],[null,'seal']);assert.equal(r.bonus[0],2);assert.equal(r.supportReduction[0],2);
 }
 assert.equal(trial.viewFor(g,0).karappyAbilityVersion,2);
 delete g.karappyAbilityVersion;
 assert.equal(trial.viewFor(g,0).karappyAbilityVersion,1);
 assert.equal(trial.cardForGame(g,17).skill,'最後のとさか');
 assert.equal(trial.cardForGame(g,9).skill,'7キラー');
 assert.equal(trial.evaluateDuel(g,[17,6]).bonus[0],1);
 g.round=0;assert.equal(trial.evaluateDuel(g,[17,6]).bonus[0],0);
 delete g.moeAbilityVersion;assert.equal(trial.cardForGame(g,9).skill,'守備崩し');
 assert.equal(trial.createGame({format:'advance'}).karappyAbilityVersion,1);
 assert.equal(trial.createGame({moeAbilityVersion:1}).karappyAbilityVersion,1);
});
