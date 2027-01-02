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
 const mechanics=({skill,...c})=>c;
 assert.deepEqual(trial.CARDS.filter(c=>c.id!==9).map(mechanics),original.CARDS.filter(c=>c.id!==9).map(mechanics));
 // Chapi's authorized six presentation-only renames must not change the underlying effects.
 for(const [id,name] of [[1,'ノンデリの美学'],[3,'パッション'],[8,'やだやだやだー'],[10,'卑屈の精神'],[11,'証拠より論'],[12,'そこは雰囲気で']])assert.equal(trial.card(id).skill,name);
 assert.equal(trial.card(9).power,3);assert.equal(trial.card(9).type,'attack');assert.equal(trial.card(9).amount,5);assert.deepEqual(trial.SUPPORTS,original.SUPPORTS);
 const g0=trial.createGame({seed:23,formation:'random',supportVisibility:'hidden'});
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
test('isolated server, origin, standard game only, marker',async()=>{
 const origin='https://core-lab-bodobat-moe7.houkago-gamebu.pages.dev',env={ALLOWED_ORIGIN:origin};
 const h=await service.fetch(new Request('https://trial/api/health',{headers:{Origin:origin}}),env);
 assert.equal(h.headers.get('Access-Control-Allow-Origin'),origin);assert.equal((await h.json()).bodoBattleMoe7Trial,true);
 const wrong=await service.fetch(new Request('https://trial/api/rooms',{method:'POST',headers:{Origin:'https://houkago-gamebu.pages.dev','Content-Type':'application/json'},body:'{}'}),env);assert.equal(wrong.status,403);
 const other=await service.fetch(new Request('https://trial/api/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'Tester',gameId:'bodo-battle-v4-advance'})}),env);assert.equal(other.status,400);
 const guild=await service.fetch(new Request('https://trial/api/chapi-guild/test',{headers:{Origin:origin}}),env);assert.equal(guild.status,404);
 assert.equal(trial.viewFor(trial.createGame(),0).trialRule,'moe7');
});
