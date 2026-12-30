import {test} from 'node:test';
import assert from 'node:assert/strict';
import service,{OnlineRoom} from '../worker/src/index.js';
import {evaluateDuel,RULE_VERSION,ROUND_POINTS} from '../games/bodo-battle-offline/engine.mjs';
class Storage{
 constructor(){this.map=new Map()}
 async get(k){return structuredClone(this.map.get(k))}
 async put(k,v){this.map.set(k,structuredClone(v))}
 async setAlarm(){}
 async deleteAll(){this.map.clear()}
 async deleteAlarm(){}
}
class Stub{
 constructor(storage=new Storage()){
  this.sockets=[];this.storage=storage;
  const ctx={storage,getWebSockets:()=>this.sockets,blockConcurrencyWhile:fn=>this.ready=fn(),acceptWebSocket:ws=>this.sockets.push(ws)};
  this.obj=new OnlineRoom(ctx,{});
 }
 fetch(r){return this.obj.fetch(r)}
}
const req=(path,body)=>new Request('https://internal'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const socket=id=>({id,events:[],deserializeAttachment(){return{id}},send(s){this.events.push(JSON.parse(s))},close(code){this.code=code}});
const send=(st,ws,c)=>st.obj.webSocketMessage(ws,JSON.stringify(c));
const battle=st=>st.obj.room.bodoBattle;
const game=st=>battle(st).game;
const last=ws=>ws.events.filter(m=>m.room).at(-1)?.room;
const error=ws=>ws.events.at(-1)?.type;
const action=(st,action)=>({type:'bodo-battle-action',matchId:battle(st).matchId,phase:game(st).phase,turn:game(st).phase==='draft'?game(st).draftIndex:game(st).phase==='support'?0:game(st).round,action});
async function setup(gameId='bodo-battle-v2'){
 const st=new Stub();await st.ready;
 const a=await(await st.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId}))).json();
 assert.equal(a.ok,true);
 const b=await(await st.fetch(req('/join',{name:'Guest'}))).json();assert.equal(b.ok,true);
 const sockets=[socket(a.id),socket(b.id)];st.sockets.push(...sockets);
 return {st,sockets,members:[a,b]};
}
async function start(st,s){
 for(const ws of s)await send(st,ws,{type:'ready',ready:true});
 await send(st,s[0],{type:'bodo-battle-start'});
}
async function draft(st,s){
 const first=game(st).draftFirst;
 for(let i=0;i<12;i++){
  const g=game(st),seat=g.draftTurn,cmd=action(st,{type:'draft',card:g.pool[0]});
  assert.equal(seat,first^(i%2));await send(st,s[1-seat],cmd);assert.equal(game(st).draftIndex,i);
  await send(st,s[seat],cmd);assert.equal(game(st).draftIndex,i+1);
  if(game(st).phase==='draft')await send(st,s[seat],{...cmd,action:{type:'draft',card:game(st).pool[0]}});
  assert.equal(game(st).draftIndex,i+1);
 }
 assert.equal(game(st).phase,'support');assert.deepEqual(game(st).hands.map(h=>h.length),[6,6]);
}
async function restore(st,members){
 const fresh=new Stub(st.storage);await fresh.ready;const s=members.map(m=>socket(m.id));fresh.sockets.push(...s);fresh.obj.broadcast();return [fresh,s];
}
test('v2 room isolated, exact max 2, host-only start and health, old v1 remains distinct',async()=>{
 const {st,sockets:s,members}=await setup();assert.equal(members[0].room.gameId,'bodo-battle-v2');
 assert.equal(members[0].room.maxPlayers,2);assert.equal((await st.fetch(req('/join',{name:'Third'}))).status,409);
 assert.equal((await st.fetch(req('/join',{name:'Observer',spectator:true}))).status,409);
 await send(st,s[0],{type:'bodo-battle-start'});assert.equal(st.obj.room.bodoBattle,undefined);
 for(const ws of s)await send(st,ws,{type:'ready',ready:true});
 await send(st,s[1],{type:'bodo-battle-start'});assert.equal(st.obj.room.bodoBattle,undefined);
 await send(st,s[0],{type:'bodo-battle-start'});
 assert.equal(game(st).ruleVersion,RULE_VERSION);assert.deepEqual(game(st).roundPoints,ROUND_POINTS);
 assert.equal(last(s[0]).phase,'bodo-battle');assert.equal(st.obj.snapshot().bodoBattle,undefined);
 assert.equal((await st.fetch(req('/join',{name:'Late guest'}))).status,409);
 for(let i=0;i<2;i++){
  const view=last(s[i]);assert.equal(view.bodoBattle.seat,i);assert.deepEqual(view.bodoBattle.names,['Host','Guest']);assert.equal('rng' in view.bodoBattle.game,false);
  assert.equal(JSON.stringify(view).includes('tokenHash'),false);assert.equal(JSON.stringify(view).includes(members[0].token),false);
 }
 await send(st,s[0],{type:'game',gameId:'bodo-battle'});assert.equal(st.obj.room.gameId,'bodo-battle-v2');
 const legacy=await setup('bodo-battle');await start(legacy.st,legacy.sockets);
 assert.equal(game(legacy.st).ruleVersion,1);assert.equal('supports' in game(legacy.st),false);
 const health=await(await service.fetch(new Request('https://api.test/api/health'),{})).json();assert.equal(health.bodoBattle,true);assert.equal(health.bodoBattleV2,true);assert.equal(health.bodoBattleV2Rules,2);assert.equal(health.bodoBattleV2Balance,2);
});
test('alternating draft, secret support selection, same card allowed, stale packets rejected across hibernation',async()=>{
 let {st,sockets:s,members}=await setup();await start(st,s);await draft(st,s);
 const bad=action(st,{type:'support',support:'invalid'});await send(st,s[0],bad);assert.equal(error(s[0]),'error');assert.deepEqual(game(st).supportChoices,[null,null]);
 const one=action(st,{type:'support',support:'boost'});
 await send(st,s[0],one);assert.equal(game(st).phase,'support');assert.deepEqual(game(st).supports,[null,null]);
 assert.deepEqual(last(s[0]).bodoBattle.game.supportChoices,['boost',null]);assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);
 await send(st,s[0],{...one,action:{type:'support',support:'seal'}});assert.deepEqual(game(st).supportChoices,['boost',null]);
 await send(st,s[1],{...one,turn:1});assert.equal(game(st).supportCommitted[1],false);
 st.sockets.splice(0,1);st.obj.webSocketClose(s[0]);[st,s]=await restore(st,members);
 assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.supportCommitted,[true,false]);
 await send(st,s[1],action(st,{type:'support',support:'boost'}));assert.equal(game(st).phase,'battle');
 assert.deepEqual(last(s[0]).bodoBattle.game.supports,['boost','boost']);assert.deepEqual(last(s[1]).bodoBattle.game.supports,['boost','boost']);
 await send(st,s[1],one);assert.deepEqual(game(st).choices,[null,null]);assert.equal(error(s[1]),'error');
});
test('v2 simultaneous secret support use, parity over all five rounds, reload and rematch',async()=>{
 let {st,sockets:s,members}=await setup();await start(st,s);await draft(st,s);
 const first=game(st).draftFirst,matchId=battle(st).matchId;
 await send(st,s[1],action(st,{type:'support',support:'boost'}));await send(st,s[0],action(st,{type:'support',support:'rally'}));
 const firstCard=game(st).hands[0][0],secondCard=game(st).hands[1][0];
 await send(st,s[0],action(st,{type:'play',card:firstCard}));assert.equal(error(s[0]),'error','v2 requires explicit boolean');
 await send(st,s[0],action(st,{type:'play',card:firstCard,useSupport:'true'}));assert.equal(error(s[0]),'error');
 const one=action(st,{type:'play',card:firstCard,useSupport:true});
 const expected=evaluateDuel(structuredClone(game(st)),[firstCard,secondCard],['rally','boost']);
 await send(st,s[0],{...one,bonus:[99,0],scores:[500,0],action:{...one.action,bonus:99}});
 assert.equal(game(st).round,0);assert.deepEqual(game(st).supportUsed,[false,false]);
 assert.deepEqual(last(s[0]).bodoBattle.game.choices,[firstCard,null]);assert.deepEqual(last(s[0]).bodoBattle.game.supportPending,[true,null]);
 assert.deepEqual(last(s[1]).bodoBattle.game.choices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.supportPending,[null,null]);
 await send(st,s[0],{...one,action:{type:'play',card:game(st).hands[0][1],useSupport:false}});assert.equal(game(st).choices[0],firstCard);assert.equal(game(st).supportPending[0],true);
 st.sockets.splice(1,1);st.obj.webSocketClose(s[1]);[st,s]=await restore(st,members);
 assert.deepEqual(last(s[1]).bodoBattle.game.choices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.supportPending,[null,null]);
 await send(st,s[1],action(st,{type:'play',card:secondCard,useSupport:true}));assert.equal(game(st).round,1);
 assert.deepEqual(game(st).history[0],expected);assert.deepEqual(game(st).supportUsed,[true,true]);assert.equal(expected.supportActive[0],false,'rally fails on tied score, still spent');
 await send(st,s[0],one);assert.deepEqual(game(st).choices,[null,null]);
 for(let round=1;round<5;round++){
  const g=game(st),ids=g.hands.map((h,i)=>h.find(c=>!g.used[i].includes(c)));
  const result=evaluateDuel(structuredClone(g),ids);
  await send(st,s[0],action(st,{type:'play',card:ids[0],useSupport:true}));assert.equal(game(st).choices[0],null,'spent support cannot be used again');
  await send(st,s[0],action(st,{type:'play',card:ids[0],useSupport:false}));await send(st,s[1],action(st,{type:'play',card:ids[1],useSupport:false}));
  assert.deepEqual(game(st).history.at(-1),result);assert.deepEqual(last(s[0]).bodoBattle.game.history,last(s[1]).bodoBattle.game.history);
  assert.deepEqual(last(s[0]).bodoBattle.game.scores,last(s[1]).bodoBattle.game.scores);
 }
 assert.equal(game(st).phase,'end');assert.equal(game(st).history.length,5);assert.ok(game(st).scores.reduce((a,b)=>a+b,0)<=10);
 const request={type:'bodo-battle-rematch',matchId};
 await send(st,s[1],request);assert.equal(game(st).phase,'end');assert.deepEqual(last(s[0]).bodoBattle.rematchReady,[false,true]);
 await send(st,s[1],request);assert.equal(game(st).phase,'end');
 await send(st,s[0],request);assert.equal(game(st).phase,'draft');assert.equal(game(st).draftFirst,1-first);assert.notEqual(battle(st).matchId,matchId);assert.deepEqual(game(st).supportUsed,[false,false]);
 await send(st,s[0],one);assert.equal(game(st).draftIndex,0);
});
test('v2 exits and stop reset safely, new joins and re-start allowed',async()=>{
 const {st,sockets:s}=await setup();await start(st,s);await draft(st,s);
 await send(st,s[0],action(st,{type:'support',support:'wall'}));
 await send(st,s[1],{type:'room-stop'});assert.equal(game(st).phase,'support');
 await send(st,s[0],{type:'room-stop'});assert.equal(st.obj.snapshot().phase,'lobby');assert.equal(battle(st),null);
 await start(st,s);await st.obj.removeMember(s[1].id);assert.equal(st.obj.snapshot().phase,'lobby');assert.equal(battle(st),null);assert.equal(last(s[0]).bodoBattle,null);
 assert.equal((await st.fetch(req('/join',{name:'New guest'}))).status,201);
});

test('v17 paired-client wall2 and Momo4, persisted legacy v16 room remains v16',async()=>{
 for(const old of [false,true]){let {st,sockets:s,members}=await setup();await start(st,s);const first=game(st).draftFirst;const hands=[[7,2,5,9,12,10],[0,17,16,1,3,6]];game(st).pool=hands.flat();if(old){delete game(st).balanceVersion;await st.storage.put('room',st.obj.room);[st,s]=await restore(st,members);}for(let j=0;j<12;j++){let seat=game(st).draftTurn;assert.equal(seat,first^(j%2));await send(st,s[seat],action(st,{type:'draft',card:hands[seat][Math.floor(j/2)]}));}assert.equal(last(s[0]).bodoBattle.game.balanceVersion,old?1:2);await send(st,s[0],action(st,{type:'support',support:'wall'}));assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);await send(st,s[1],action(st,{type:'support',support:'boost'}));await send(st,s[0],action(st,{type:'play',card:7,useSupport:true}));assert.deepEqual(last(s[1]).bodoBattle.game.choices,[null,null]);await send(st,s[1],action(st,{type:'play',card:0,useSupport:false}));assert.equal(game(st).history[0].ironWall,old?null:0);assert.deepEqual(game(st).scores,old?[0,1]:[0,0]);await send(st,s[0],action(st,{type:'play',card:2,useSupport:false}));await send(st,s[1],action(st,{type:'play',card:17,useSupport:false}));assert.equal(game(st).history[1].bonus[0],old?3:4);assert.deepEqual(last(s[0]).bodoBattle.game.history,last(s[1]).bodoBattle.game.history);}
});
