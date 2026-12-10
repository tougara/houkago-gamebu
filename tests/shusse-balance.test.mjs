import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRise,riseAction,RISE_CARDS,RISE_LANDMARKS,facilityCost,landmarkCost} from '../games/shusse-race/engine.js';
const mulberry32=seed=>()=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296};
const byId=Object.fromEntries([...RISE_CARDS,...RISE_LANDMARKS].map(c=>[c.id,c]));
const diceWeights=[0,0,1,2,3,4,5,6,5,4,3,2,1];
function bestAvailable(g,p){
 const jobs=['low','high'].flatMap(key=>g.market[key].map(s=>byId[s.id])).filter(c=>facilityCost(g,p,c.id)<=p.points);
 const diceCounts=[...p.cards].reduce((a,id)=>(a[byId[id].dice<=6?0:1]++,a),[0,0]);
 const options=jobs.map(c=>{
  const rollChance=(c.dice<=6?1/6:0)+diceWeights[c.dice]/36;
  const expected=rollChance*c.gain*(c.trigger==='blue'?2.5:1)*(c.trigger==='red'?1.7:1);
  const synergy=c.combo?.every(id=>p.cards.includes(id))?c.comboBonus:0;
  return {c,score:(expected+synergy/2)/(facilityCost(g,p,c.id)+.75)+(diceCounts[c.dice<=6?0:1]<2?.2:0)};
 });
 options.sort((a,b)=>b.score-a.score);
 return options[0]?.c||null;
}
function play(n,seed){
 const random=mulberry32(seed),names=Array.from({length:n},(_,i)=>({id:'p'+i,name:'社員'+(i+1),icon:'💼'}));
 const g=createRise(names,random);
 let count=0,rolls=0,effects=0,final=0;
 while(g.stage!=='finished'&&count++<3000){
  const p=g.players[g.turnIndex],id=p.id;
  if(g.stage==='setup'){
   const c=bestAvailable(g,p);
   riseAction(g,id,c?{type:'buy',cardId:c.id}:{type:'pass'},random);
  }else if(g.stage==='roll'){
   const low=p.cards.filter(id=>byId[id].dice<=6).length,high=p.cards.length-low;
   const two=high>low?2:1;
   assert.ok(riseAction(g,id,{type:'roll',dice:two},random));
   rolls++;
  }else if(g.stage==='effect'){
   const opponent=g.pending.options.map(o=>g.players.find(p=>p.id===o.id)).sort((a,b)=>b.points-a.points)[0];
   assert.ok(riseAction(g,id,{type:'choose',targetId:opponent.id},random));
   effects++;
  }else if(g.stage==='shop'){
   let project=g.market.landmark.map(s=>byId[s.id])
    .filter(c=>!p.landmarks.includes(c.id)&&landmarkCost(g,p,c.id)<=p.points)
    .sort((a,b)=>landmarkCost(g,p,a.id)-landmarkCost(g,p,b.id))[0];
   const c=(p.cards.length>=2||p.points>=17)&&project?project:bestAvailable(g,p);
   assert.ok(riseAction(g,id,c?{type:'buy',cardId:c.id}:{type:'pass'},random));
  }else throw Error('Unknown game stage '+g.stage);
  for(const x of g.players){
   assert.ok(x.points>=0&&x.points<=999,'points valid');
   assert.equal(x.rank,x.landmarks.length,'rank = promotions');
   assert.ok(x.rank<=3);
  }
 }
 return {stage:g.stage,steps:count,rolls,effects,final,winner:g.winner,turns:g.turn,
  maxRank:Math.max(...g.players.map(p=>p.rank)),market:g.market,playerCount:n};
}
test('full career games play from initial draft to promotion under basic AI; report pace for balance review',()=>{
 const results=[];
 for(const n of [2,3,4,5]){
  for(let trial=0;trial<5;trial++){
   const result=play(n,4000+n*101+trial*17);
   assert.equal(result.stage,'finished',JSON.stringify({n,trial,turns:result.turns,steps:result.steps,maxRank:result.maxRank}));
   assert.ok(result.winner);
   assert.ok(result.rolls>0);
   results.push(result);
  }
 }
 const avg=Math.round(results.reduce((s,r)=>s+r.turns,0)/results.length);
 const sorted=results.map(r=>r.turns).sort((a,b)=>a-b);
 console.log('CAREER_FULL_PLAYTEST '+JSON.stringify({n:results.length,averageTurns:avg,medianTurns:sorted[Math.floor(sorted.length/2)],min:sorted[0],max:sorted.at(-1),multiPlayer:results.map(r=>r.playerCount)}));
});
