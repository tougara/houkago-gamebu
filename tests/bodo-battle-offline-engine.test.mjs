import test from 'node:test';
import assert from 'node:assert/strict';
import {CARDS, SUPPORTS, ROUND_POINTS, DRAFT_PATTERN, createGame, applyAction, available, viewFor, chooseCpu, evaluateDuel} from '../games/bodo-battle-offline/engine.mjs';

const ids = Object.fromEntries(CARDS.map(c=>[c.name,c.id]));
const cardById = Object.fromEntries(CARDS.map(c=>[c.id,c]));
const points = [1,2,2,2,3];
const supportIds = ['boost','rally','seal','wall'];
const all = [null,...supportIds];
const typeWin = {attack:'trick',guard:'attack',trick:'guard'};
const expected = [
 ['雄大',4,'attack',3],['松',4,'guard',3],['もも',3,'trick',4],['じゅり',4,'trick',3],
 ['ゆみ',2,'guard',6],['けんすけ',5,'attack',1],['トミー',4,'trick',3],['ぶち',2,'attack',5],
 ['いーだー',3,'guard',3],['もえ',3,'attack',4],['りおな',2,'trick',5],['えりぬ',3,'trick',5],
 ['舞',5,'attack',1],['みおりん',3,'guard',3],['きほ',4,'trick',3],['いちか',5,'guard',1],
 ['からっぴぃ',5,'attack',1],['コア',2,'guard',6],
];
const spec=Object.fromEntries(expected.map(([name,power,type,amount])=>[ids[name],{name,power,type,amount}]));
const prevIds = {attack:ids['雄大'],guard:ids['松'],trick:ids['トミー']};
const clone = obj=>JSON.parse(JSON.stringify(obj));
function rejectWithoutMutation(g,seat,a){
 const before=clone(g);
 assert.equal(applyAction(g,seat,a),false);
 assert.deepEqual(g,before);
}
function seeded(seed){
 let s=seed>>>0;
 return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296};
}
function finishDraft(first=0,seed=101){
 const g=createGame({first,seed});
 for(let i=0;i<12;i++){
   const seat=first^(i%2);
   assert.equal(g.draftTurn,seat);
   rejectWithoutMutation(g,1-seat,{type:'draft',card:g.pool[0]});
   const id=g.pool[0];
   assert.equal(applyAction(g,seat,{type:'draft',card:id}),true);
   if(i<11)rejectWithoutMutation(g,1-seat,{type:'draft',card:id});
 }
 assert.equal(g.phase,'support');
 assert.deepEqual(g.hands.map(h=>h.length),[6,6]);
 assert.equal(new Set(g.hands.flat()).size,12);
 return g;
}
function setupSupports(g,s0='boost',s1='boost'){
 assert.equal(applyAction(g,0,{type:'support',support:s0}),true);
 assert.equal(g.phase,'support');
 assert.equal(applyAction(g,1,{type:'support',support:s1}),true);
 assert.equal(g.phase,'battle');
 return g;
}
function specBonus(id,opp,seat,s,buchi=5){
 const c=spec[id], enemy=spec[opp], score=s.scores[seat], other=s.scores[1-seat];
 const last=s.last, prev=s.prev[seat], round=s.round;
 switch(c.name){
  case '雄大':return points[round]>=3?3:0;
  case 'けんすけ':return points[round]>=2?1:0;
  case 'ぶち':return last===1-seat?buchi:0;
  case 'もえ':return enemy.type==='guard'?4:0;
  case '舞':return prev==='attack'?1:0;
  case 'からっぴぃ':return round>=3?1:0;
  case '松':return enemy.type==='attack'?3:0;
  case 'ゆみ':return other-score>=2?6:0;
  case 'いーだー':return prev==='guard'?3:0;
  case 'みおりん':return prev==='trick'?3:0;
  case 'いちか':return score===other?1:0;
  case 'コア':return enemy.type==='trick'?6:0;
  case 'もも':return prev==='attack'?4:0;
  case 'じゅり':return enemy.type==='trick'?3:0;
  case 'トミー':return round>=3?3:0;
  case 'りおな':return enemy.power>=4?5:0;
  case 'えりぬ':return enemy.type==='attack'?5:0;
  case 'きほ':return enemy.type==='guard'?3:0;
  default:throw Error('unknown character '+id);
 }
}
function expectedDuel(s,a,b,u,v,buchi=5){
 const names=[a,b], supports=[u,v];
 const base=names.map(n=>spec[n].power);
 const bonus=names.map((id,seat)=>specBonus(id,names[1-seat],seat,s,buchi));
 const supportBoost=supports.map((id,seat)=>id==='boost'?2:id==='rally'&&s.scores[seat]<s.scores[1-seat]?3:0);
 // Reductions are recorded against the player whose own character loses that power.
 const supportReduction=supports.map((_,seat)=>supports[1-seat]==='seal'?Math.min(2,bonus[seat]):0);
 const power=base.map((b,seat)=>b+bonus[seat]+supportBoost[seat]-supportReduction[seat]);
 const preSupportPower=base.map((x,i)=>x+bonus[i]);
 function winner(p){
  if(p[0]!==p[1])return p[0]>p[1]?0:1;
  const t0=spec[a].type,t1=spec[b].type;
  if(t0===t1)return null;
  return typeWin[t0]===t1?0:1;
 }
 let w=winner(power);
 const iron0=u==='wall'&&power[1]-power[0]>=1&&power[1]-power[0]<=2,iron1=v==='wall'&&power[0]-power[1]>=1&&power[0]-power[1]<=2;
 if(iron0||iron1)w=null;
 const supportActive=supports.map((id,i)=>id==='boost'||id==='rally'&&supportBoost[i]>0||id==='seal'&&supportReduction[1-i]>0||id==='wall'&&(i===0?iron0:iron1));
 const tieBreak=power[0]===power[1]&&spec[a].type!==spec[b].type?winner(power):null;
 return {base,bonus,preSupportPower,preSupportWinner:winner(preSupportPower),supportBoost,supportReduction,power,winner:w,supportIds:supports,supportActive,tieBreak,ironWall:iron0?0:iron1?1:null};
}
function scoreState(s,u=null,v=null,buchi=5){
 const g=createGame({seed:7,first:0,buchiBonus:buchi});
 g.phase='battle';g.round=s.round;g.scores=s.scores.slice();g.roundPoints=points.slice();
 g.history=s.round?[{winner:s.last,cards:s.prev.map(t=>prevIds[t])}]:[];
 g.supports=[u,v];g.supportChoices=[u,v];g.supportUsed=[false,false];g.supportPending=[!!u,!!v];g.supportCommitted=[true,true];
 return g;
}
function checkRound(g,s,a,b,u,v,buchi=5){
 const x=evaluateDuel(g,[a,b],[u,v]), y=expectedDuel(s,a,b,u,v,buchi);
 for(const field of ['base','bonus','preSupportPower','preSupportWinner','supportBoost','supportReduction','power','winner','supportIds','supportActive','tieBreak','ironWall'])
   assert.deepEqual(x[field],y[field],`round ${s.round+1}, ${spec[a].name}/${spec[b].name}, ${u}/${v} field ${field}`);
 assert.equal(x.point,points[s.round]);assert.equal(x.round,s.round);assert.deepEqual(x.cards,[a,b]);
 return x;
}
test('18 unique character cards and exact approved trial stats, four supports and fixed five rounds',()=>{
 assert.equal(CARDS.length,18);assert.equal(new Set(CARDS.map(c=>c.id)).size,18);
 for(const [name,power,type,amount] of expected){
   const c=cardById[ids[name]];
   assert.ok(c,name);assert.equal(c.power,power,name);assert.equal(c.type,type,name);assert.equal(c.amount,amount,name);
 }
 assert.deepEqual([...ROUND_POINTS],points);assert.deepEqual([...DRAFT_PATTERN],Array.from({length:12},(_,i)=>i%2));
 assert.deepEqual(SUPPORTS.map(s=>s.id).sort(),supportIds.slice().sort());
 assert.ok(SUPPORTS.every(s=>typeof s.name==='string'&&s.name&&typeof s.description==='string'&&s.description));
});
test('draft has 3 per power band, alternating one at a time; illegal drafts cannot mutate state',()=>{
 for(let i=0;i<40;i++){
  const first=i%2,g=createGame({seed:10000+i,first});
  assert.equal(g.pool.length,12);assert.equal(new Set(g.pool).size,12);
  for(let p=2;p<=5;p++)assert.equal(g.pool.filter(id=>cardById[id].power===p).length,3);
  assert.deepEqual(g.roundPoints,points);assert.equal(g.draftTurn,first);
  rejectWithoutMutation(g,first,{type:'support',support:'boost'});
  rejectWithoutMutation(g,first,{type:'draft',card:-1});
  rejectWithoutMutation(g,-1,{type:'draft',card:g.pool[0]});
 }
 finishDraft(0);finishDraft(1);
});
test('support selection secret until both confirm; same support allowed and immutable',()=>{
 const g=finishDraft();
 rejectWithoutMutation(g,0,{type:'support',support:'not-a-support'});
 rejectWithoutMutation(g,0,{type:'play',card:g.hands[0][0],useSupport:false});
 assert.equal(applyAction(g,0,{type:'support',support:'seal'}),true);
 assert.equal(g.phase,'support');assert.equal(g.supportChoices[0],'seal');
 assert.equal(viewFor(g,0).supportChoices[0],'seal');
 assert.equal(viewFor(g,1).supportChoices[0],null);
 assert.ok(!viewFor(g,1).supports?.[0]);
 const shadow=clone(g);shadow.supportChoices[0]='rally';
 for(const level of ['easy','normal','hard'])assert.deepEqual(chooseCpu(g,1,level,seeded(811)),chooseCpu(shadow,1,level,seeded(811)));
 rejectWithoutMutation(g,0,{type:'support',support:'wall'});
 assert.equal(applyAction(g,1,{type:'support',support:'seal'}),true);
 assert.equal(g.phase,'battle');
 assert.deepEqual(g.supports,['seal','seal']);assert.deepEqual(viewFor(g,0).supports,['seal','seal']);assert.deepEqual(viewFor(g,1).supports,['seal','seal']);
 rejectWithoutMutation(g,1,{type:'support',support:'wall'});
});
test('hidden round choice, pending support consumed only when both lock, no duplicate use',()=>{
 const g=setupSupports(finishDraft(),'rally','boost');
 const a=g.hands[0][0], b=g.hands[1][0];
 const before=clone(g);
 rejectWithoutMutation(g,0,{type:'play',card:b,useSupport:false});
 rejectWithoutMutation(g,0,{type:'play',card:a,useSupport:'true'});
 assert.equal(applyAction(g,0,{type:'play',card:a,useSupport:true}),true);
 assert.deepEqual(g.scores,before.scores);assert.equal(g.history.length,0);assert.deepEqual(g.supportUsed,[false,false]);
 const mine=viewFor(g,0), other=viewFor(g,1);
 assert.equal(mine.choices[0],a);assert.equal(other.choices[0],null);
 assert.equal(mine.supportPending[0],true);assert.equal(other.supportPending[0],null);
 assert.equal(other.committed[0],true);
 rejectWithoutMutation(g,0,{type:'play',card:a,useSupport:true});
 rejectWithoutMutation(g,0,{type:'play',card:g.hands[0][1],useSupport:false});
 assert.equal(applyAction(g,1,{type:'play',card:b,useSupport:true}),true);
 assert.equal(g.history.length,1);assert.deepEqual(g.supportUsed,[true,true]);assert.deepEqual(g.history[0].supportIds,['rally','boost']);
 assert.equal(g.history[0].supportBoost[0],0);assert.equal(g.history[0].supportActive[0],false);
 assert.equal(g.history[0].supportBoost[1],2);
 // Use failed in round one because score equal, but the rally was still consumed.
 rejectWithoutMutation(g,0,{type:'play',card:available(g,0)[0],useSupport:true});
 rejectWithoutMutation(g,1,{type:'play',card:available(g,1)[0],useSupport:true});
 rejectWithoutMutation(g,0,{type:'play',card:a,useSupport:false});
});
test('independent score table: all 306 ordered pairings, each side has 5 support-use choices across reachable sample states',()=>{
 // Each non-initial state represents the score and previous result before the given turn.
 // The previous card types are enumerated independently to cover all links.
 const states=[{round:0,scores:[0,0],last:null,prev:[null,null]}];
 const samples=[
  [1,[0,0],null],[1,[0,1],1],[1,[1,0],0],
  [2,[1,2],1],[2,[3,0],0],[2,[0,2],1],
  [3,[1,2],null],[3,[3,2],0],[3,[0,3],1],
  [4,[3,3],0],[4,[5,0],0],[4,[0,5],1],
 ];
 for(const [round,scores,last] of samples)for(const t0 of ['attack','guard','trick'])for(const t1 of ['attack','guard','trick'])states.push({round,scores,last,prev:[t0,t1]});
 let count=0;
 for(const s of states)for(const u of all)for(const v of all){
  const g=scoreState(s,u,v);
  for(const a of CARDS)for(const b of CARDS)if(a.id!==b.id){
    checkRound(g,s,a.id,b.id,u,v);count++;
  }
 }
 assert.equal(count,833850);
 console.log('independent decision-table cases:',count);
});
test('edge decisions: draw, type tie, wall only numeric gap 1–2, seal only actual bonus 0-2, rally before score',()=>{
 const s={round:0,scores:[0,0],last:null,prev:[null,null]};
 let x=checkRound(scoreState(s,'boost','wall'),s,ids['雄大'],ids['けんすけ'],'boost','wall');
 assert.deepEqual(x.power,[6,5]);assert.equal(x.winner,null);
 x=checkRound(scoreState(s,'wall','boost'),s,ids['雄大'],ids['ゆみ'],'wall','boost');
 assert.deepEqual(x.power,[4,4]);assert.equal(x.winner,1);assert.equal(x.supportActive[0],false);
 x=checkRound(scoreState(s,null,'boost'),s,ids['雄大'],ids['ぶち'],null,'boost');
 assert.deepEqual(x.power,[4,4]);assert.equal(x.winner,null);
 x=checkRound(scoreState(s,'seal',null),s,ids['雄大'],ids['いちか'],'seal',null);
 assert.deepEqual(x.bonus,[0,1]);assert.deepEqual(x.power,[4,5]);
 x=checkRound(scoreState(s,'seal','boost'),s,ids['雄大'],ids['松'],'seal','boost');
 assert.deepEqual(x.bonus,[0,3]);assert.deepEqual(x.power,[4,7]); // +2 support remains intact
 const t={round:1,scores:[0,1],last:1,prev:['attack','guard']};
 x=checkRound(scoreState(t,'rally','seal'),t,ids['ぶち'],ids['けんすけ'],'rally','seal');
 assert.deepEqual(x.bonus,[5,1]);assert.equal(x.supportBoost[0],3);assert.equal(x.power[0],8);
 x=checkRound(scoreState(t,null,null,4),t,ids['ぶち'],ids['けんすけ'],null,null,4);
 assert.equal(x.bonus[0],4);
});
test('CPU easy/normal/hard can draft, select support and legally finish all five turns; no hidden response dependence',()=>{
 for(const level of ['easy','normal','hard'])for(const first of [0,1]){
   const g=createGame({seed:2468+first,first}), rng=seeded(4040+first);
   let actionCount=0;
   while(g.phase!=='end'){
     assert.ok(actionCount<25,'not terminating');
     if(g.phase==='draft'){
       const seat=g.draftTurn, a=chooseCpu(g,seat,level,rng);
       assert.equal(a.type,'draft');assert.equal(applyAction(g,seat,a),true);
       actionCount++;
     }else{
       for(const seat of [0,1]){
         const a=chooseCpu(g,seat,level,rng);
         assert.equal(a.type,g.phase==='support'?'support':'play');
         if(g.phase==='battle'&&seat===1&&g.committed[0]){
           // Alter the hidden pending choice without altering any public state. A CPU must produce the same move.
           const shadow=clone(g);
           shadow.choices[0]=available(g,0).find(id=>id!==g.choices[0]);
           shadow.supportPending[0]=!g.supportPending[0];
           assert.deepEqual(chooseCpu(g,1,level,seeded(9191)),chooseCpu(shadow,1,level,seeded(9191)));
         }
         assert.equal(applyAction(g,seat,a),true,`${level} ${g.phase} ${JSON.stringify(a)}`);
         actionCount++;
       }
     }
   }
   assert.equal(actionCount,24);assert.equal(g.history.length,5);assert.equal(g.round,5);
   assert.deepEqual(g.used.map(h=>h.length),[5,5]);assert.ok(g.used.every(h=>new Set(h).size===5));
   const totals=[0,0];for(const r of g.history)if(r.winner!==null)totals[r.winner]+=r.point;
   assert.deepEqual(g.scores,totals);
   assert.equal(g.winner,totals[0]===totals[1]?null:totals[0]>totals[1]?0:1);
   assert.ok(g.history.every((_,i)=>g.history[i].point===points[i]));
   rejectWithoutMutation(g,0,{type:'play',card:available(g,0)[0],useSupport:false});
   assert.equal(chooseCpu(g,0,level,rng),null);
 }
});

test('actual deterministic completion: 5-5 draw and early locked match still play all five',()=>{
 for(const seed of [1,17]){
   const g=createGame({seed,first:0}),rng=seeded(seed+44);
   let locked=false;
   while(g.phase!=='end'){
     const seats=g.phase==='draft'?[g.draftTurn]:[0,1];
     for(const seat of seats)assert.equal(applyAction(g,seat,chooseCpu(g,seat,'easy',rng)),true);
     if(g.phase==='battle'&&g.round===4&&Math.abs(g.scores[0]-g.scores[1])>3)locked=true;
   }
   assert.equal(g.history.length,5);assert.equal(g.round,5);
   if(seed===1){assert.deepEqual(g.scores,[5,5]);assert.equal(g.winner,null)}
   if(seed===17){assert.equal(locked,true);assert.deepEqual(g.scores,[0,4]);assert.equal(g.winner,1)}
 }
});

test('v17 new balance and persisted v16 room compatibility',()=>{const g=createGame({seed:1,first:0});assert.equal(g.balanceVersion,2);let fresh=evaluateDuel(g,[ids['ぶち'],ids['雄大']],['wall',null]);assert.equal(fresh.winner,null);assert.equal(fresh.ironWall,0);assert.equal(viewFor(g,0).balanceVersion,2);delete g.balanceVersion;let old=evaluateDuel(g,[ids['ぶち'],ids['雄大']],['wall',null]);assert.equal(old.winner,1);assert.equal(old.ironWall,null);assert.equal(viewFor(g,0).balanceVersion,1);g.round=1;g.history=[{winner:null,cards:[ids['ぶち'],ids['雄大']]}];assert.equal(evaluateDuel(g,[ids['もも'],ids['雄大']],[null,null]).bonus[0],3);g.balanceVersion=2;assert.equal(evaluateDuel(g,[ids['もも'],ids['雄大']],[null,null]).bonus[0],4);});
