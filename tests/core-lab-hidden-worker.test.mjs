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
const action=(st,action)=>({type:'bodo-battle-action',ruleVersion:4,format:game(st).format,formation:game(st).formation,matchId:battle(st).matchId,phase:game(st).phase,turn:game(st).phase==='draft'?game(st).draftIndex:game(st).phase==='support'?0:game(st).round,action});
async function setup(gameId='bodo-battle-v4-standard',formation='draft'){
 const st=new Stub();await st.ready;
 const a=await(await st.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId,formation}))).json();
 assert.equal(a.ok,true);
 const challenge=await st.fetch(req('/join',{name:'Guest',supportsFormation:true}));assert.equal(challenge.status,409);assert.equal((await challenge.json()).gameId,gameId);assert.equal(st.obj.room.members.length,1);const wrong=await st.fetch(req('/join',{name:'Guest',supportsFormation:true,expectedGameId:gameId.endsWith('standard')?'bodo-battle-v4-advance':'bodo-battle-v4-standard'}));assert.equal(wrong.status,409);const b=await(await st.fetch(req('/join',{name:'Guest',expectedGameId:gameId,supportsFormation:true}))).json();assert.equal(b.ok,true);
 const sockets=[socket(a.id),socket(b.id)];st.sockets.push(...sockets);
 return {st,sockets,members:[a,b]};
}
async function start(st,s){
 for(const ws of s)await send(st,ws,{type:'ready',ready:true});
 await send(st,s[0],{type:'bodo-battle-start'});assert.equal(st.obj.room.bodoBattle,undefined);await send(st,s[0],{type:'bodo-battle-start',ruleVersion:4,format:'standard',formation:st.obj.room.formation});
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



function check(st,s){
 const g=game(st);
 for(let i=0;i<2;i++){
  const v=last(s[i]).bodoBattle.game,j=1-i;
  assert.equal(v.supportVisibility,'hidden');
  assert.equal(v.supportChoices[j],null);assert.equal(v.choices[j],null);assert.equal(v.supportPending[j],null);
  assert.deepEqual(v.supports[j],g.supportUsed[j]);
  assert.equal(v.supportHidden[j],g.supportCommitted.every(Boolean)&&!g.supportUsed[j].length);
  assert.deepEqual(v.history,g.history);
  if(g.supportCommitted.every(Boolean))assert.deepEqual(v.supports[i],g.supports[i]);
 }
}
for(const formation of ['draft','random'])test('production worker '+formation+': secrets before and after lock, reconnect, reveal, rematch',async()=>{
 let {st,sockets:s,members}=await setup('bodo-battle-v4-standard',formation);
 await start(st,s);assert.equal(game(st).formation,formation);if(formation==='draft')await draft(st,s);
 const a='rally',b='wall';
 await send(st,s[0],action(st,{type:'support',supports:[a]}));check(st,s);
 [st,s]=await restore(st,members);check(st,s);
 await send(st,s[1],action(st,{type:'support',supports:[b]}));check(st,s);
 for(let r=0;r<5;r++){
  let g=game(st),ids=g.hands.map((h,i)=>h.find(id=>!g.used[i].includes(id))),supports=[r===0?a:null,r===2?b:null],expected=evaluateDuel(g,ids,supports);
  await send(st,s[0],action(st,{type:'play',card:ids[0],support:supports[0]}));check(st,s);
  [st,s]=await restore(st,members);check(st,s);
  await send(st,s[1],action(st,{type:'play',card:ids[1],support:supports[1]}));check(st,s);assert.deepEqual(game(st).history.at(-1),expected);
  if(r===0){assert.equal(expected.supportActive[0],false);assert.equal(last(s[1]).bodoBattle.game.supports[0][0],a);}
 }
 assert.equal(game(st).phase,'end');const matchId=battle(st).matchId;
 const replay={type:'bodo-battle-rematch',matchId,ruleVersion:4,format:'standard',formation};
 await send(st,s[0],replay);await send(st,s[1],replay);assert.notEqual(battle(st).matchId,matchId);assert.deepEqual(game(st).supports,[[],[]]);check(st,s);
});

test('legacy persisted public match continues without leaking future pending cards and rematch becomes hidden',async()=>{let {st,sockets:s,members}=await setup('bodo-battle-v4-standard','random');await start(st,s);const g=game(st);delete g.supportVisibility;await send(st,s[0],action(st,{type:'support',supports:['boost']}));await send(st,s[1],action(st,{type:'support',supports:['wall']}));assert.deepEqual(last(s[0]).bodoBattle.game.supports,[['boost'],['wall']]);for(let r=0;r<5;r++){const ids=game(st).hands.map((h,i)=>h.find(id=>!game(st).used[i].includes(id)));await send(st,s[0],action(st,{type:'play',card:ids[0],support:null}));assert.equal(last(s[1]).bodoBattle.game.choices[0],null);await send(st,s[1],action(st,{type:'play',card:ids[1],support:null}));}const replay={type:'bodo-battle-rematch',matchId:battle(st).matchId,ruleVersion:4,format:'standard',formation:'random'};await send(st,s[0],replay);await send(st,s[1],replay);assert.equal(game(st).supportVisibility,'hidden');});

test('v42/v43/v44 mixed clients preserve active room rules; stale actions cannot enter v44',async()=>{
 for(const versions of [{},{moeAbilityVersion:2},{moeAbilityVersion:2,karappyAbilityVersion:2}]){
  let {st,sockets:s,members}=await setup('bodo-battle-v4-standard','random');
  for(const ws of s)await send(st,ws,{type:'ready',ready:true});
  await send(st,s[0],{type:'bodo-battle-start',ruleVersion:4,format:'standard',formation:'random',...versions});
  const current=versions.karappyAbilityVersion===2;
  const g=game(st);
  assert.equal(g.moeAbilityVersion,versions.moeAbilityVersion===2?2:1);
  assert.equal(g.karappyAbilityVersion,current?2:1);
  [st,s]=await restore(st,members);
  assert.equal(game(st).karappyAbilityVersion,current?2:1);
  const cmd=action(st,{type:'support',supports:['boost']});
  await send(st,s[0],{...cmd,moeAbilityVersion:2});
  if(current){assert.equal(error(s[0]),'error');assert.equal(game(st).supportCommitted[0],false);}
  else assert.equal(game(st).supportCommitted[0],true);
  if(current)await send(st,s[0],{...cmd,moeAbilityVersion:2,karappyAbilityVersion:2});
  assert.equal(game(st).supportCommitted[0],true);
  check(st,s);
  assert.equal(last(s[1]).bodoBattle.game.karappyAbilityVersion,current?2:1);
 }
});
