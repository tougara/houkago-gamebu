import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import service,{OnlineRoom} from '../worker/src/index.js';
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
const game=st=>st.obj.room.bodoBattle.game;
const last=ws=>ws.events.filter(m=>m.room).at(-1)?.room;
const action=(st,type,card)=>({type:'bodo-battle-action',matchId:st.obj.room.bodoBattle.matchId,phase:game(st).phase,turn:game(st).phase==='draft'?game(st).draftIndex:game(st).round,action:{type,card}});
async function setup(){
 const st=new Stub();await st.ready;
 const a=await (await st.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId:'bodo-battle'}))).json();
 assert.equal(a.room.maxPlayers,2);assert.equal(a.room.phase,'lobby');
 const b=await (await st.fetch(req('/join',{name:'Guest'}))).json();
 const sockets=[socket(a.id),socket(b.id)];st.sockets.push(...sockets);
 return {st,sockets,members:[a,b]};
}
async function start(st,s){
 for(const ws of s)await send(st,ws,{type:'ready',ready:true});
 await send(st,s[0],{type:'bodo-battle-start'});
}
async function draft(st,s){
 for(let i=0;i<12;i++){
  const g=game(st),seat=g.draftTurn,cmd=action(st,'draft',g.pool[0]);
  await send(st,s[1-seat],cmd);assert.equal(game(st).draftIndex,i);
  await send(st,s[seat],cmd);assert.equal(game(st).draftIndex,i+1);
  // Adjacent snake picks sometimes belong to the same seat: duplicate
  // and stale packets still cannot consume their next valid pick.
  if(game(st).phase==='draft'){
   const stale={...cmd,action:{...cmd.action,card:game(st).pool[0]}};
   await send(st,s[seat],stale);assert.equal(game(st).draftIndex,i+1);
  }
 }
 assert.equal(game(st).phase,'battle');assert.equal(game(st).pool.length,0);
 assert.deepEqual(game(st).hands.map(h=>h.length),[6,6]);
}
test('bodo battle lobby is exactly two players, host only and both-ready; no secret in public snapshot',async()=>{
 const {st,sockets,members}=await setup();
 assert.equal((await st.fetch(req('/join',{name:'third'}))).status,409);
 await send(st,sockets[0],{type:'bodo-battle-start'});assert.equal(st.obj.room.bodoBattle,undefined);
 for(const ws of sockets)await send(st,ws,{type:'ready',ready:true});
 await send(st,sockets[1],{type:'bodo-battle-start'});assert.equal(st.obj.room.bodoBattle,undefined);
 await send(st,sockets[0],{type:'bodo-battle-start'});
 assert.equal(st.obj.snapshot().phase,'bodo-battle');assert.equal(st.obj.snapshot().bodoBattle,undefined);
 assert.equal((await st.fetch(req('/join',{name:'late'}))).status,409);
 const bad=socket('invalid');await send(st,bad,action(st,'draft',game(st).pool[0]));assert.equal(bad.code,4003);
 assert.equal(game(st).draftIndex,0);
 for(let i=0;i<2;i++){
  const r=last(sockets[i]);assert.equal(r.bodoBattle.seat,i);assert.deepEqual(r.bodoBattle.names,['Host','Guest']);
  assert.equal('rng' in r.bodoBattle.game,false);
  assert.equal(JSON.stringify(r).includes('tokenHash'),false);
  assert.equal(JSON.stringify(r).includes(members[0].token),false);
 }
});
test('draft, hidden simultaneous commits, storage reconnect, stale packets, five rounds and agreed rematch',async()=>{
 let {st,sockets:s,members}=await setup();await start(st,s);await draft(st,s);
 const matchId=st.obj.room.bodoBattle.matchId,draftFirst=game(st).draftFirst;
 const oldDraft={type:'bodo-battle-action',matchId,phase:'draft',turn:11,action:{type:'draft',card:game(st).hands[0][0]}};
 await send(st,s[0],oldDraft);assert.deepEqual(game(st).choices,[null,null]);
 const first=action(st,'play',game(st).hands[0][0]);
 await send(st,s[0],first);
 assert.equal(game(st).round,0);assert.equal(last(s[0]).bodoBattle.game.choices[0],first.action.card);
 assert.deepEqual(last(s[1]).bodoBattle.game.choices,[null,null]);
 assert.deepEqual(last(s[1]).bodoBattle.game.committed,[true,false]);
 await send(st,s[0],{...first,action:{type:'play',card:game(st).hands[0][1]}});
 assert.equal(game(st).choices[0],first.action.card);
 // Hibernation/reconnection: the authoritative game is recovered from
 // Durable Object storage, not from the browser's last state.
 st.sockets.splice(1,1);st.obj.webSocketClose(s[1]);
 const restarted=new Stub(st.storage);await restarted.ready;st=restarted;
 s=members.map(m=>socket(m.id));st.sockets.push(...s);st.obj.broadcast();
 assert.equal(game(st).choices[0],first.action.card);
 assert.deepEqual(last(s[1]).bodoBattle.game.choices,[null,null]);assert.deepEqual(last(s[1]).bodoBattle.game.committed,[true,false]);
 await send(st,s[1],action(st,'play',game(st).hands[1][0]));assert.equal(game(st).round,1);
 await send(st,s[0],first);assert.deepEqual(game(st).choices,[null,null]);
 for(let round=1;round<5;round++){
  const g=game(st);const next=(seat)=>g.hands[seat].find(c=>!g.used[seat].includes(c));
  await send(st,s[1],action(st,'play',next(1)));
  assert.equal(last(s[0]).bodoBattle.game.choices[1],null);
  await send(st,s[0],action(st,'play',next(0)));
  assert.equal(game(st).round,round+1);
  const v0=last(s[0]).bodoBattle.game,v1=last(s[1]).bodoBattle.game;
  assert.deepEqual(v0.history,v1.history);assert.deepEqual(v0.scores,v1.scores);assert.deepEqual(v0.choices,[null,null]);
 }
 assert.equal(game(st).phase,'end');assert.equal(game(st).history.length,5);
 const rematch={type:'bodo-battle-rematch',matchId};
 await send(st,s[1],rematch);assert.equal(game(st).phase,'end');
 assert.deepEqual(last(s[0]).bodoBattle.rematchReady,[false,true]);
 await send(st,s[0],rematch);assert.equal(game(st).phase,'draft');
 assert.equal(game(st).draftFirst,1-draftFirst);assert.notEqual(st.obj.room.bodoBattle.matchId,matchId);
 await send(st,s[0],first);assert.equal(game(st).draftIndex,0);
});
test('stop or leave safely returns the remaining player to the lobby, and health advertises capability',async()=>{
 let {st,sockets:s}=await setup();await start(st,s);
 await send(st,s[1],{type:'room-stop'});assert.equal(game(st).phase,'draft');
 await send(st,s[0],{type:'room-stop'});assert.equal(st.obj.snapshot().phase,'lobby');assert.equal(st.obj.room.bodoBattle,null);
 assert.equal(st.obj.room.members.every(m=>!m.ready),true);
 await start(st,s);await st.obj.removeMember(s[1].id);
 assert.equal(st.obj.snapshot().phase,'lobby');assert.equal(st.obj.room.bodoBattle,null);
 assert.equal(last(s[0]).phase,'lobby');assert.equal(last(s[0]).bodoBattle,null);
 assert.equal((await st.fetch(req('/join',{name:'new guest'}))).status,201);
 const health=await (await service.fetch(new Request('https://api.test/api/health'),{})).json();
 assert.equal(health.bodoBattle,true);assert.ok(health.version>=52);
});
test('browser transport forwards authoritative match/turn ids, rejects duplicate taps and resumes from fresh snapshots',async()=>{
 const source=readFileSync(new URL('../games/bodo-battle/online.mjs',import.meta.url),'utf8')
  .replace("import '../../online/config.js';","").replace("export function connectOnline","function connectOnline")+'\nthis.connectOnline=connectOnline;';
 const events=[],sent=[],statuses=[],redirects=[],timers=[],requests=[];
 const data=new Map([['houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'a',token:'a'.repeat(64),name:'Host'})]]);
 class WS{
  static OPEN=1;
  constructor(url){this.url=url;this.readyState=1;events.push(this)}
  send(message){sent.push(JSON.parse(message))}
  close(){this.readyState=3}
  message(room){this.onmessage?.({data:JSON.stringify({type:'room',room})})}
 }
 const c=vm.createContext({window:{HOUKAGO_ONLINE_API_URL:'https://api.example'},location:{search:'?online=1&room=ABCD2345',replace:u=>redirects.push(u)},
  sessionStorage:{getItem:k=>data.get(k),removeItem:k=>data.delete(k)},URLSearchParams,WebSocket:WS,
  fetch:async(url,opts)=>{requests.push([url,JSON.parse(opts.body)]);return {ok:true,status:200}},
  setTimeout:fn=>(timers.push(fn),timers.length),clearTimeout(){}});
 vm.runInContext(source,c);const states=[];
 const api=c.connectOnline({onState:s=>states.push(s),onStatus:s=>statuses.push(s)});
 const room=(g,extra={})=>({gameId:'bodo-battle',phase:'bodo-battle',members:[{id:'a',connected:true},{id:'b',connected:true}],hostId:'a',bodoBattle:{game:g,seat:0,names:['Host','Guest'],matchId:'match-1',rematchReady:[false,false],...extra}});
 const draft={phase:'draft',draftTurn:0,draftIndex:0,round:0,committed:[false,false]};
 assert.equal(api.send({type:'draft',card:0}),false);assert.equal(statuses.at(-1).connected,false);
 events[0].message(room({...draft,draftTurn:1}));
 assert.equal(api.send({type:'draft',card:0}),false);
 events[0].message(room(draft));assert.equal(statuses.at(-1).connected,true);
 assert.equal(api.send({type:'draft',card:0}),true);
 assert.deepEqual(sent.at(-1),{type:'bodo-battle-action',matchId:'match-1',phase:'draft',turn:0,action:{type:'draft',card:0}});
 assert.equal(api.send({type:'draft',card:1}),false);
 events[0].message(room({...draft,draftIndex:1,draftTurn:1}));
 assert.equal(api.send({type:'draft',card:1}),false);
 const battle={phase:'battle',draftIndex:12,round:2,committed:[true,false],choices:[0,null]};
 events[0].message(room(battle));
 assert.equal(api.send({type:'play',card:1}),false);
 events[0].onclose({code:1006});assert.equal(statuses.at(-1).connected,false);assert.equal(api.send({type:'play',card:1}),false);
 timers.at(-1)();assert.equal(events.length,2);
 events[1].message(room(battle));assert.equal(states.at(-1).game.choices[0],0);
 assert.equal(api.send({type:'play',card:1}),false);
 events[1].message(room({...battle,round:3,committed:[false,false],choices:[null,null]}));
 assert.equal(api.send({type:'play',card:1}),true);assert.equal(sent.at(-1).turn,3);
 events[1].message(room({...battle,phase:'end',round:5,committed:[false,false]}));
 assert.equal(api.rematch(),true);assert.deepEqual(sent.at(-1),{type:'bodo-battle-rematch',matchId:'match-1'});
 events[1].message(room({...battle,phase:'end',round:5,committed:[false,false]},{rematchReady:[true,false]}));
 assert.equal(api.rematch(),false);
 assert.equal(await api.leave(),true);assert.equal(redirects.at(-1),'../../online/?game=bodo-battle&v=202-bodo-battle');assert.equal(data.has('houkago-online-session-v1'),false);assert.equal(requests.at(-1)[1].mode,'leave');
});
