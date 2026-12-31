import {test} from 'node:test';
import assert from 'node:assert/strict';
import service,{OnlineRoom} from '../worker/src/index.js';
import {evaluateDuel,RULE_VERSION,ROUND_POINTS} from '../games/bodo-battle-v3/engine.mjs';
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
const action=(st,action)=>({type:'bodo-battle-action',ruleVersion:3,matchId:battle(st).matchId,phase:game(st).phase,turn:game(st).phase==='draft'?game(st).draftIndex:game(st).phase==='support'?0:game(st).round,action});
async function setup(gameId='bodo-battle-v3'){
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

test('v3 version, authorization, secrecy, two unique supports, stale packets, rehydrate, five rounds, rematch and exit',async()=>{
 let {st,sockets:s,members}=await setup();assert.equal(members[0].room.maxPlayers,2);
 assert.equal((await st.fetch(req('/join',{name:'Third'}))).status,409);
 await start(st,s);assert.equal(game(st).ruleVersion,3);const first=game(st).draftFirst,matchId=battle(st).matchId;
 assert.deepEqual(last(s[0]).bodoBattle.game.supportCandidates,last(s[1]).bodoBattle.game.supportCandidates);assert.equal(new Set(game(st).supportCandidates).size,4);
 assert.equal('rng' in last(s[0]).bodoBattle.game,false);
 const stale=action(st,{type:'draft',card:game(st).pool[0]});await send(st,s[game(st).draftTurn],{...stale,ruleVersion:2});assert.equal(game(st).draftIndex,0);
 await draft(st,s);
 const [a,b,c,d]=game(st).supportCandidates;
 await send(st,s[0],action(st,{type:'support',supports:[a,a]}));assert.equal(game(st).supportCommitted[0],false);
 await send(st,s[0],action(st,{type:'support',support:a}));assert.equal(game(st).supportCommitted[0],false);
 await send(st,s[0],action(st,{type:'support',supports:[a,b]}));assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.supports,[[],[]]);
 [st,s]=await restore(st,members);assert.equal(game(st).supportCommitted[0],true);assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);
 await send(st,s[1],action(st,{type:'support',supports:[a,c]}));assert.equal(game(st).phase,'battle');assert.deepEqual(last(s[0]).bodoBattle.game.supports,[[a,b],[a,c]]);
 for(let round=0;round<5;round++){
   const g=game(st),ids=g.hands.map((h,i)=>h.find(id=>!g.used[i].includes(id))),supports=round===0?[a,a]:round===1?[b,c]:[null,null],exp=evaluateDuel(structuredClone(g),ids,supports);
   await send(st,s[0],action(st,{type:'play',card:ids[0],useSupport:false}));assert.equal(g.committed[0],false);
   if(round>0){await send(st,s[0],action(st,{type:'play',card:ids[0],support:a}));assert.equal(g.committed[0],false);}
   const cmd=action(st,{type:'play',card:ids[0],support:supports[0]});await send(st,s[0],cmd);
   assert.deepEqual(last(s[1]).bodoBattle.game.choices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.supportPending,[null,null]);
   if(round===1){[st,s]=await restore(st,members);assert.equal(game(st).committed[0],true);assert.equal(last(s[1]).bodoBattle.game.choices[0],null);}
   await send(st,s[1],action(st,{type:'play',card:ids[1],support:supports[1]}));assert.deepEqual(game(st).history.at(-1),exp);
   assert.deepEqual(last(s[0]).bodoBattle.game.scores,last(s[1]).bodoBattle.game.scores);await send(st,s[0],cmd);assert.equal(game(st).round,round+1);
 }
 assert.equal(game(st).phase,'end');assert.deepEqual(game(st).supportUsed,[[a,b],[a,c]]);
 const replay={type:'bodo-battle-rematch',matchId,ruleVersion:3};await send(st,s[0],replay);await send(st,s[1],replay);
 assert.equal(game(st).draftFirst,1-first);assert.equal(game(st).ruleVersion,3);assert.notEqual(battle(st).matchId,matchId);assert.deepEqual(game(st).supportUsed,[[],[]]);
 await send(st,s[0],stale);assert.equal(game(st).draftIndex,0);await st.obj.removeMember(s[1].id);assert.equal(st.obj.snapshot().phase,'lobby');assert.equal(battle(st),null);
});
test('v3 candidate draws, both counters cancel and consume, old v2 remains v2',async()=>{
 const {st,sockets:s}=await setup();await start(st,s);game(st).supportCandidates=['counter','swap','boost','rally'];await draft(st,s);
 await send(st,s[0],action(st,{type:'support',supports:['counter','swap']}));await send(st,s[1],action(st,{type:'support',supports:['counter','boost']}));
 for(let i=0;i<2;i++){const ids=game(st).hands.map((h,j)=>h.find(x=>!game(st).used[j].includes(x))),support=i===0?'counter':i===1?'swap':null,other=i===0?'counter':'boost';
 await send(st,s[0],action(st,{type:'play',card:ids[0],support}));await send(st,s[1],action(st,{type:'play',card:ids[1],support:other}));}
 assert.equal(game(st).history[0].mutualCounter,true);assert.deepEqual(game(st).history[0].supportActive,[false,false]);assert.deepEqual(game(st).supportUsed,[['counter','swap'],['counter','boost']]);
 const old=await setup('bodo-battle-v2');await start(old.st,old.sockets);assert.equal(game(old.st).ruleVersion,2);assert.deepEqual(game(old.st).supportUsed,[false,false]);
});
