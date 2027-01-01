import {test} from 'node:test';
import assert from 'node:assert/strict';
import service,{OnlineRoom} from '../worker/src/index.js';
import {evaluateDuel,RULE_VERSION,ROUND_POINTS} from '../games/bodo-battle-v4/engine.mjs';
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
const action=(st,action)=>({type:'bodo-battle-action',ruleVersion:4,format:game(st).format,matchId:battle(st).matchId,phase:game(st).phase,turn:game(st).phase==='draft'?game(st).draftIndex:game(st).phase==='support'?0:game(st).round,action});
async function setup(gameId='bodo-battle-v4-standard'){
 const st=new Stub();await st.ready;
 const a=await(await st.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId}))).json();
 assert.equal(a.ok,true);
 const challenge=await st.fetch(req('/join',{name:'Guest'}));assert.equal(challenge.status,409);assert.equal((await challenge.json()).gameId,gameId);assert.equal(st.obj.room.members.length,1);const wrong=await st.fetch(req('/join',{name:'Guest',expectedGameId:gameId.endsWith('standard')?'bodo-battle-v4-advance':'bodo-battle-v4-standard'}));assert.equal(wrong.status,409);const b=await(await st.fetch(req('/join',{name:'Guest',expectedGameId:gameId}))).json();assert.equal(b.ok,true);
 const sockets=[socket(a.id),socket(b.id)];st.sockets.push(...sockets);
 return {st,sockets,members:[a,b]};
}
async function start(st,s){
 for(const ws of s)await send(st,ws,{type:'ready',ready:true});
 await send(st,s[0],{type:'bodo-battle-start'});assert.equal(st.obj.room.bodoBattle,undefined);await send(st,s[0],{type:'bodo-battle-start',ruleVersion:4,format:st.obj.room.gameId.endsWith('advance')?'advance':'standard'});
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


for(const format of ['standard','advance'])test('v4 '+format+' mode confirmation, secrecy, support count, reconnect, five rounds, rematch, exit',async()=>{
 let {st,sockets:s,members}=await setup('bodo-battle-v4-'+format);
 await send(st,s[0],{type:'game',gameId:'bodo-battle-v4-'+(format==='standard'?'advance':'standard')});assert.equal(st.obj.room.gameId,'bodo-battle-v4-'+format);
 await start(st,s);assert.equal(game(st).ruleVersion,4);assert.equal(game(st).format,format);
 const count=format==='standard'?1:2;assert.equal(game(st).supportCount,count);
 const first=game(st).draftFirst,matchId=battle(st).matchId,choices=game(st).supportCandidates;
 assert.equal(new Set(choices).size,4);if(format==='standard')assert.deepEqual(choices,['boost','rally','seal','wall']);
 assert.deepEqual(last(s[0]).bodoBattle.game.supportCandidates,last(s[1]).bodoBattle.game.supportCandidates);
 let stale=action(st,{type:'draft',card:game(st).pool[0]});await send(st,s[game(st).draftTurn],{...stale,ruleVersion:3});assert.equal(game(st).draftIndex,0);
 await send(st,s[game(st).draftTurn],{...stale,format:format==='standard'?'advance':'standard'});assert.equal(game(st).draftIndex,0);
 await draft(st,s);
 const a=choices.slice(0,count),b=choices.slice(1,1+count);
 for(const bad of [[],choices.slice(0,count===1?2:1),['invalid',...a.slice(1)],...(count===2?[[a[0],a[0]]]:[])]){
  await send(st,s[0],action(st,{type:'support',supports:bad}));assert.equal(game(st).supportCommitted[0],false);
 }
 await send(st,s[0],action(st,{type:'support',supports:a}));assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.supports,[[],[]]);
 [st,s]=await restore(st,members);assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);assert.equal(game(st).supportCommitted[0],true);
 await send(st,s[1],action(st,{type:'support',supports:b}));assert.deepEqual(game(st).supports,[a,b]);assert.deepEqual(last(s[1]).bodoBattle.game.supports,format==='standard'?[[],b]:[a,b]);assert.deepEqual(last(s[0]).bodoBattle.game.supports,format==='standard'?[a,[]]:[a,b]);assert.equal(game(st).supportVisibility,format==='standard'?'hidden':'public');
 for(let round=0;round<5;round++){
  let g=game(st),ids=g.hands.map((h,i)=>h.find(id=>!g.used[i].includes(id))),supports=[a[round]||null,b[round]||null],expected=evaluateDuel(structuredClone(g),ids,supports);
  if(round>0){await send(st,s[0],action(st,{type:'play',card:ids[0],support:a[0]}));assert.equal(g.committed[0],false);}
  const cmd=action(st,{type:'play',card:ids[0],support:supports[0]});await send(st,s[0],cmd);assert.deepEqual(last(s[1]).bodoBattle.game.choices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.supportPending,[null,null]);
  if(round===1){[st,s]=await restore(st,members);assert.equal(game(st).committed[0],true);assert.equal(last(s[1]).bodoBattle.game.choices[0],null);}
  await send(st,s[1],action(st,{type:'play',card:ids[1],support:supports[1]}));assert.deepEqual(game(st).history.at(-1),expected);assert.deepEqual(last(s[0]).bodoBattle.game.scores,last(s[1]).bodoBattle.game.scores);if(format==='standard')for(let i=0;i<2;i++){const v=last(s[i]).bodoBattle.game;assert.deepEqual(v.supports[1-i],v.supportUsed[1-i]);assert.equal(v.supportHidden[1-i],v.supportUsed[1-i].length===0);}await send(st,s[0],cmd);assert.equal(game(st).round,round+1);
 }
 assert.equal(game(st).phase,'end');assert.deepEqual(game(st).supportUsed,[a,b]);
 const replay={type:'bodo-battle-rematch',matchId,ruleVersion:4,format};await send(st,s[0],replay);await send(st,s[1],replay);assert.equal(game(st).format,format);assert.equal(game(st).draftFirst,1-first);assert.notEqual(battle(st).matchId,matchId);assert.equal(game(st).supportCount,count);assert.deepEqual(game(st).supportUsed,[[],[]]);
 await send(st,s[0],stale);assert.equal(game(st).draftIndex,0);await st.obj.removeMember(s[1].id);assert.equal(st.obj.snapshot().phase,'lobby');
});

// Current lobby exposes only standard; the older protocol remains available to existing clients.
test('current lobby joins only standard Bodo Battle, and leaves other games unaffected',async()=>{
 for(const gameId of ['bodo-battle','bodo-battle-v2','bodo-battle-v3','bodo-battle-v4-advance','bodo-battle-v4-standard','minna-wa-docchi']){
  const st=new Stub();await st.ready;
  const host=await st.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId}));assert.equal(host.status,201);
  const guest=await st.fetch(req('/join',{name:'Guest',currentBodoBattleOnly:true,expectedGameId:'bodo-battle-v4-standard'}));
  const open=gameId==='bodo-battle-v4-standard'||gameId==='minna-wa-docchi';assert.equal(guest.status,open?201:409,gameId);assert.equal(st.obj.room.members.length,open?2:1,gameId);
 }
});
