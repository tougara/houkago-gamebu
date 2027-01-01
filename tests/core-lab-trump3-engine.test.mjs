import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as trial from '../games/bodo-battle-v4/engine.mjs';
import * as original from '../games/bodo-battle-v3/engine.mjs';
import service from '../worker/src/index.js';
const supports=[null,'boost','rally','seal','wall'];
const beats={attack:'trick',trick:'guard',guard:'attack'};
function oracle(g,ids,ss){
  const b=original.evaluateDuel(g,ids,ss);
  const r=structuredClone(b), cards=ids.map(trial.card);
  r.supportReduction=r.finalBonus.map((n,i)=>ss[1-i]==='seal'?Math.min(n,3):0);
  r.power=r.finalBase.map((n,i)=>n+r.finalBonus[i]-r.supportReduction[i]+r.supportBoost[i]);
  r.tieBreak=null; r.ironWall=null;
  r.winner=r.power[0]===r.power[1]?(cards[0].type===cards[1].type?null:beats[cards[0].type]===cards[1].type?0:1):r.power[0]>r.power[1]?0:1;
  if(r.power[0]===r.power[1]&&r.winner!==null)r.tieBreak=r.winner;
  if(r.winner!==null){
    const loser=1-r.winner, diff=r.power[r.winner]-r.power[loser];
    if(ss[loser]==='wall'&&diff>0&&diff<=3){r.ironWall=loser;r.winner=null}
  }
  r.supportActive=ss.map((id,i)=>id==='boost'||id==='rally'&&r.supportBoost[i]>0||id==='seal'&&r.supportReduction[1-i]>0||id==='wall'&&r.ironWall===i);
  return {r,b};
}
test('18 characters, original draw structure and scoring unchanged; exhaustive reference for four trial trumps',()=>{
  assert.deepEqual(trial.CARDS,original.CARDS);
  assert.deepEqual(trial.ROUND_POINTS,[1,2,2,2,3]);
  const g0=trial.createGame({seed:23,formation:'random',supportVisibility:'hidden'});
  let n=0,unchanged=0,sealDiff=0,wallDiff=0;
  for(let r=0;r<5;r++)for(const scores of [[0,0],[0,2],[2,0]])for(const winner of [null,0,1])for(const prior of [[0,1],[1,3],[3,0]])for(const a of trial.CARDS)for(const c of trial.CARDS){
    if(a.id===c.id)continue;
    const g={...g0,round:r,scores,history:r===0?[]:[{cards:prior,winner}]};
    for(const sa of supports)for(const sb of supports){
      const ss=[sa,sb],ids=[a.id,c.id],{r:expected,b}=oracle(g,ids,ss);
      const actual=trial.evaluateDuel(g,ids,ss);
      assert.deepEqual(actual,expected);
      if(JSON.stringify(b)===JSON.stringify(actual))unchanged++;
      if(b.supportReduction.some((v,i)=>v!==actual.supportReduction[i]))sealDiff++;
      if(b.ironWall!==actual.ironWall)wallDiff++;
      n++;
    }
  }
  assert(n===1032750&&sealDiff>0&&wallDiff>0);
  console.log({checked:n,unchanged,sealDiff,wallDiff});
});
test('boundary proofs: enhanced seal, 3-power iron wall saves, same-power type defeat does not activate',()=>{
 const g={...trial.createGame(),round:3,scores:[0,0],history:[{cards:[1,1],winner:0}]};
 // 松 (4, fails versus技巧) vs トミー (7 late) => new wall draws.
 let r=trial.evaluateDuel(g,[1,6],['wall',null]);assert.deepEqual(r.power,[4,7]);assert.equal(r.winner,null);assert.equal(r.ironWall,0);
 // もも (3, fails previous守り) vs いーだー (6 with previous守り) => new seal equal power, 技巧 > 守り.
 r=trial.evaluateDuel(g,[2,8],['seal',null]);assert.deepEqual(r.supportReduction,[0,3]);assert.deepEqual(r.power,[3,3]);assert.equal(r.winner,0);
 // Equal defense vs attack: attack loses via type, iron wall not activated.
 r=trial.evaluateDuel({...g,round:0,scores:[0,2],history:[]},[12,16],['wall',null]);assert.deepEqual(r.power,[5,5]);assert.equal(r.winner,1);assert.equal(r.ironWall,null);assert.equal(r.supportActive[0],false);
 // No change to other trumps or more than 3 numeric losses.
 r=trial.evaluateDuel(g,[7,6],['wall',null]);assert.equal(r.power[1]-r.power[0],5);assert.equal(r.ironWall,null);
});
test('trial server health marker, explicit Origin and allowed game restrictions',async()=>{
 const env={ALLOWED_ORIGIN:'https://core-lab-bodobat-trump3.houkago-gamebu.pages.dev'};
 const origin=env.ALLOWED_ORIGIN;
 const health=await service.fetch(new Request('https://trial/api/health',{headers:{Origin:origin}}),env);
 assert.equal(health.headers.get('Access-Control-Allow-Origin'),origin);assert.equal((await health.json()).bodoBattleTrump3Trial,true);
 const wrong=await service.fetch(new Request('https://trial/api/rooms',{method:'POST',headers:{Origin:'https://houkago-gamebu.pages.dev','Content-Type':'application/json'},body:'{}'}),env);assert.equal(wrong.status,403);
 const other=await service.fetch(new Request('https://trial/api/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'Tester',gameId:'bodo-battle-v4-advance'})}),env);assert.equal(other.status,400);
 const guild=await service.fetch(new Request('https://trial/api/chapi-guild/test',{method:'GET',headers:{Origin:origin}}),env);assert.equal(guild.status,404);
});

test('display labels match actual wall difference and seal reduction; failed trump remains failed',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const app=await readFile(new URL('../games/bodo-battle-v4/app.mjs',import.meta.url),'utf8');
 const html=await readFile(new URL('../games/bodo-battle-v4/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(app+html,/戦力差1〜2|最大2減|最大−2|1〜2差/);
 const fn=app.match(/function supportResult\(h,i\)\{[^\n]+\}/)?.[0];assert(fn);
 const label=runInNewContext('('+fn+')');
 const base={supportIds:['wall','seal'],mutualCounter:false,cancelled:[false,false],supportActive:[true,true],supportReduction:[3,0],supportBoost:[0,0]};
 for(let i=1;i<=3;i++)assert.equal(label({...base,power:[2,2+i]},0),'戦力差'+i+'を引き分けに');
 for(let i=1;i<=3;i++)assert.equal(label({...base,supportReduction:[i,0]},1),'相手の固有能力 −'+i);
 for(let i of [0,1])assert.equal(label({...base,supportActive:[false,false]},i),'不発（使用済み）');
});
