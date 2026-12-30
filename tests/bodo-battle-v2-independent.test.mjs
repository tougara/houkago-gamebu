import test from 'node:test';
import assert from 'node:assert/strict';
import {Stub,req,socket,send,game,last,action,setup,draftFixture,compareSettlement} from './bodo-battle-v2-qa-harness.mjs';

test('v2 actual Worker: private support, rejected stale/third-party packets, restart and deterministic full draw',async()=>{
 let {st,sockets:s,members}=await setup();
 assert.equal((await st.fetch(req('/join',{name:'third'}))).status,409);
 assert.equal(st.obj.snapshot().bodoBattle,undefined);
 const matchId=st.obj.room.bodoBattle.matchId;
 const stale=action(st,{type:'draft',card:game(st).pool[0]});
 await send(st,s[1],stale);assert.equal(game(st).draftIndex,0);
 await draftFixture(st,s);
 const support=action(st,{type:'support',support:'wall'});
 await send(st,s[0],{...support,action:{type:'support',support:'invalid'}});assert.equal(game(st).supportCommitted[0],false);
 await send(st,s[0],support);
 assert.deepEqual(last(s[0]).bodoBattle.game.supportChoices,['wall',null]);
 assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);
 assert.deepEqual(last(s[1]).bodoBattle.game.supports,[null,null]);
 await send(st,s[0],{...support,action:{type:'support',support:'seal'}});assert.equal(game(st).supportChoices[0],'wall');
 // Simulate Durable Object hibernation between secret decisions.
 st.sockets.splice(1,1);st.obj.webSocketClose(s[1]);
 const rebuilt=new Stub(st.storage);await rebuilt.ready;st=rebuilt;
 s=members.map(m=>socket(m.id));st.sockets.push(...s);st.obj.broadcast();
 assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);
 assert.equal(game(st).supportChoices[0],'wall');
 await send(st,s[1],action(st,{type:'support',support:'boost'}));
 assert.equal(game(st).phase,'battle');assert.deepEqual(last(s[0]).bodoBattle.game.supports,['wall','boost']);
 // Wrong phase, foreign card, nonboolean support, invalid match must not mutate.
 for(const cmd of [stale,action(st,{type:'play',card:game(st).hands[1][0],useSupport:false}),action(st,{type:'play',card:0,useSupport:'true'}),{...action(st,{type:'play',card:0,useSupport:true}),matchId:'wrong'}]){
  const before=structuredClone(game(st));await send(st,s[0],cmd);assert.deepEqual(game(st),before);
 }
 const rounds=[[0,7,false,true],[9,3,true,false],[13,12,false,false],[5,18,false,false],[6,10,false,false]];
 let saved;
 for(let k=0;k<5;k++){
  const [a,b,u,v]=rounds[k],prev=structuredClone(game(st)),first=k%2,ids=[a,b],uses=[u,v];
  const cmd=action(st,{type:'play',card:ids[first],useSupport:uses[first]});if(!k)saved=cmd;
  await send(st,s[first],cmd);assert.equal(game(st).round,k);
  const opponent=last(s[1-first]).bodoBattle.game;
  assert.equal(opponent.choices[first],null);assert.equal(opponent.supportPending[first],null);
  assert.deepEqual(opponent.scores,prev.scores);assert.deepEqual(opponent.history,prev.history);
  // Neither exact replay nor altered alternative can count twice.
  const before=structuredClone(game(st));await send(st,s[first],cmd);assert.deepEqual(game(st),before);
  await send(st,s[1-first],action(st,{type:'play',card:ids[1-first],useSupport:uses[1-first]}));
  assert.equal(game(st).round,k+1);
  compareSettlement(prev,game(st),ids,uses.map((use,i)=>use?prev.supports[i]:null));
  assert.deepEqual(last(s[0]).bodoBattle.game.history,last(s[1]).bodoBattle.game.history);
  assert.deepEqual(last(s[0]).bodoBattle.game.scores,last(s[1]).bodoBattle.game.scores);
  if(k===0){assert.equal(game(st).history[0].winner,null);assert.equal(game(st).supportUsed[1],true)}
  if(k===1){assert.equal(game(st).history[1].ironWall,0);assert.equal(game(st).supportUsed[0],true)}
 }
 assert.equal(game(st).phase,'end');assert.equal(game(st).winner,null);assert.deepEqual(game(st).scores,[2,2]);
 await send(st,s[0],{type:'bodo-battle-rematch',matchId});assert.deepEqual(last(s[1]).bodoBattle.rematchReady,[true,false]);
 await send(st,s[1],{type:'bodo-battle-rematch',matchId});assert.equal(game(st).phase,'draft');assert.equal(game(st).draftFirst,1);
 assert.notEqual(st.obj.room.bodoBattle.matchId,matchId);
 await send(st,s[0],saved);assert.equal(game(st).draftIndex,0);
 await st.obj.removeMember(s[1].id);assert.equal(st.obj.snapshot().phase,'lobby');assert.equal(st.obj.room.bodoBattle,null);
});
