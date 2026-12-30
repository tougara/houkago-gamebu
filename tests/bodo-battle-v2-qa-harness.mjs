import assert from 'node:assert/strict';
import {OnlineRoom} from '../worker/src/index.js';
import {createGame,evaluateDuel} from '../games/bodo-battle-offline/engine.mjs';

export class Storage{
 constructor(){this.map=new Map()}
 async get(k){return structuredClone(this.map.get(k))}
 async put(k,v){this.map.set(k,structuredClone(v))}
 async setAlarm(){} async deleteAlarm(){} async deleteAll(){this.map.clear()}
}
export class Stub{
 constructor(storage=new Storage()){
  this.sockets=[];this.storage=storage;
  const ctx={storage,getWebSockets:()=>this.sockets,blockConcurrencyWhile:fn=>this.ready=fn(),acceptWebSocket:ws=>this.sockets.push(ws)};
  this.obj=new OnlineRoom(ctx,{});
 }
 fetch(r){return this.obj.fetch(r)}
}
export const req=(path,body)=>new Request('https://internal'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
export const socket=(id,delivery=()=>{})=>({id,events:[],deserializeAttachment(){return{id}},send(s){this.events.push(JSON.parse(s));delivery(s)},close(code){this.code=code}});
export const send=(st,ws,c)=>st.obj.webSocketMessage(ws,JSON.stringify(c));
export const game=st=>st.obj.room.bodoBattle.game;
export const last=ws=>ws.events.filter(m=>m.room).at(-1)?.room;
export const action=(st,a)=>({type:'bodo-battle-action',matchId:st.obj.room.bodoBattle.matchId,phase:game(st).phase,turn:game(st).phase==='draft'?game(st).draftIndex:game(st).phase==='support'?0:game(st).round,action:a});
export async function setup(seed=2,names=['Host','Guest']){
 const st=new Stub();await st.ready;
 const a=await(await st.fetch(req('/create',{code:'ABCD2345',name:names[0],gameId:'bodo-battle-v2'}))).json();
 assert.equal(a.ok,true);assert.equal(a.room.maxPlayers,2);assert.equal(a.room.phase,'lobby');
 const b=await(await st.fetch(req('/join',{name:names[1]}))).json();assert.equal(b.ok,true);
 const sockets=[socket(a.id),socket(b.id)];st.sockets.push(...sockets);
 for(const ws of sockets)await send(st,ws,{type:'ready',ready:true});
 await send(st,sockets[0],{type:'bodo-battle-start'});assert.equal(game(st).ruleVersion,2);
 // Test fixture only: deterministic, legal initial pool using the exact approved engine.
 // The Worker applies all subsequent actions; no results/scores are injected.
 st.obj.room.bodoBattle.game=createGame({seed,first:0});await st.obj.saveAndBroadcast();
 return {st,sockets,members:[a,b]};
}
export async function draftFixture(st,s,ids=[0,7]){
 for(let i=0;i<12;i++){
  const g=game(st),seat=g.draftTurn;assert.equal(seat,i%2);
  const card=i<2?ids[seat]:g.pool[0],cmd=action(st,{type:'draft',card});
  await send(st,s[seat],cmd);assert.equal(game(st).draftIndex,i+1);
 }
 assert.equal(game(st).phase,'support');
}
export function compareSettlement(before,after,cards,supports){
 const computed=evaluateDuel(before,cards,supports);
 assert.deepEqual(after.history.at(-1),computed,'Worker result must equal approved engine');
 const scores=before.scores.slice();if(computed.winner!==null)scores[computed.winner]+=computed.point;
 assert.deepEqual(after.scores,scores);
}
