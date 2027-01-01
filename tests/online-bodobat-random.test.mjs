import {test} from 'node:test';
import assert from 'node:assert/strict';
import service,{OnlineRoom} from '../worker/src/index.js';
import {evaluateDuel,card,RULE_VERSION,ROUND_POINTS} from '../games/bodo-battle-v4/engine.mjs';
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
const action=(st,action)=>({type:'bodo-battle-action',ruleVersion:4,format:game(st).format,formation:game(st).formation||'draft',matchId:battle(st).matchId,phase:game(st).phase,turn:game(st).phase==='draft'?game(st).draftIndex:game(st).phase==='support'?0:game(st).round,action});
async function setup(gameId='bodo-battle-v4-standard',formation){
 const st=new Stub();await st.ready;
 const a=await(await st.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId,...(formation===undefined?{}:{formation})}))).json();
 assert.equal(a.ok,true);
 assert.equal(a.room.formation,formation||'draft');
 if(formation==='random'){const legacy=await st.fetch(req('/join',{name:'Old Guest',expectedGameId:gameId,currentBodoBattleOnly:true}));assert.equal(legacy.status,409);assert.equal(st.obj.room.members.length,1);}
 const challenge=await st.fetch(req('/join',{name:'Guest',supportsFormation:true}));assert.equal(challenge.status,409);assert.equal((await challenge.json()).gameId,gameId);assert.equal(st.obj.room.members.length,1);const wrong=await st.fetch(req('/join',{name:'Guest',expectedGameId:gameId.endsWith('standard')?'bodo-battle-v4-advance':'bodo-battle-v4-standard',supportsFormation:true}));assert.equal(wrong.status,409);const b=await(await st.fetch(req('/join',{name:'Guest',expectedGameId:gameId,supportsFormation:true}))).json();assert.equal(b.ok,true);assert.equal(b.room.formation,formation||'draft');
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



test('standard random same game ID, public balanced hands, secrecy, reconnect, scores and rematch',async()=>{
 const format='standard';
 let {st,sockets:s,members}=await setup('bodo-battle-v4-standard','random');
 for(const ws of s)await send(st,ws,{type:'ready',ready:true});
 await send(st,s[0],{type:'bodo-battle-start',ruleVersion:4,format});
 assert.equal(st.obj.room.bodoBattle,undefined);
 await send(st,s[0],{type:'bodo-battle-start',ruleVersion:4,format,formation:'random'});
 let g=game(st);assert.equal(g.formation,'random');assert.equal(g.phase,'support');assert.deepEqual(g.hands.map(h=>h.length),[6,6]);
 assert.equal(new Set(g.hands.flat()).size,12);
 for(const h of g.hands){assert.equal(h.filter(id=>card(id).power<=3).length,3);assert.equal(h.filter(id=>card(id).power>=4).length,3)}
 assert.deepEqual(last(s[0]).bodoBattle.game.hands,last(s[1]).bodoBattle.game.hands);
 let cand=g.supportCandidates,ct=g.supportCount;const oldMatch=battle(st).matchId;
 const a=cand.slice(0,ct),b=cand.slice(1,1+ct);
 await send(st,s[0],{...action(st,{type:'support',supports:a}),formation:'draft'});assert.equal(g.supportCommitted[0],false);
 await send(st,s[0],action(st,{type:'support',supports:a}));assert.deepEqual(last(s[1]).bodoBattle.game.supports,[[],[]]);
 [st,s]=await restore(st,members);assert.deepEqual(last(s[1]).bodoBattle.game.supportChoices,[null,null]);
 await send(st,s[1],action(st,{type:'support',supports:b}));
 for(let i=0;i<5;i++){g=game(st);const ids=g.hands.map((h,j)=>h.find(id=>!g.used[j].includes(id))),supports=[a[i]||null,b[i]||null],expected=evaluateDuel(structuredClone(g),ids,supports);
 await send(st,s[0],action(st,{type:'play',card:ids[0],support:supports[0]}));assert.deepEqual(last(s[1]).bodoBattle.game.choices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.supportPending,[null,null]);
 if(i===1){[st,s]=await restore(st,members);assert.equal(last(s[1]).bodoBattle.game.choices[0],null);}
 await send(st,s[1],action(st,{type:'play',card:ids[1],support:supports[1]}));assert.deepEqual(game(st).history.at(-1),expected);assert.deepEqual(last(s[0]).bodoBattle.game.scores,last(s[1]).bodoBattle.game.scores);
 }
 assert.equal(game(st).phase,'end');
 for(const ws of s)await send(st,ws,{type:'bodo-battle-rematch',ruleVersion:4,format,formation:'random',matchId:oldMatch});
 assert.equal(game(st).phase,'support');assert.equal(game(st).formation,'random');assert.notEqual(battle(st).matchId,oldMatch);
});

test('invalid formation is rejected, old rooms remain compatible including v30 current-only guard',async()=>{
 const s=new Stub();await s.ready;
 for(const [gameId,formation] of [['bodo-battle-v4-standard',null],['bodo-battle-v4-standard','invalid'],['bodo-battle-v4-advance','random'],['bodo-battle-v3','random']]){
  const r=await s.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId,formation}));assert.equal(r.status,400);
 }
 let {st,sockets,members}=await setup();
 delete st.obj.room.formation; // simulate persisted pre-v31 room
 await start(st,sockets);assert.equal(game(st).phase,'draft');
 await draft(st,sockets);
 assert.equal(last(sockets[0]).bodoBattle.game.formation,'draft');
 const old=new Stub();await old.ready;const host=await (await old.fetch(req('/create',{code:'ABCD2345',name:'Old Host',gameId:'bodo-battle-v4-advance'}))).json();assert.equal(host.ok,true);
 const blocked=await old.fetch(req('/join',{name:'New Guest',expectedGameId:'bodo-battle-v4-standard',currentBodoBattleOnly:true,supportsFormation:true}));assert.equal(blocked.status,409);
 const legacy=await old.fetch(req('/join',{name:'Old Guest',expectedGameId:'bodo-battle-v4-advance'}));assert.equal(legacy.status,201);
});
