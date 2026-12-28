import {test} from 'node:test';
import assert from 'node:assert/strict';
import service,{OnlineRoom} from '../worker/src/index.js';
class Store{
 constructor(){this.m=new Map();this.alarm=null}
 async get(k){return this.m.get(k)}
 async put(k,v){this.m.set(k,structuredClone(v))}
 async setAlarm(t){this.alarm=t}
 async deleteAlarm(){this.alarm=null}
 async deleteAll(){this.m.clear()}
}
function fixture(){
 const storage=new Store(),sockets=[];
 const ctx={storage,getWebSockets:()=>sockets.filter(s=>!s.closed),blockConcurrencyWhile:f=>f(),acceptWebSocket:s=>sockets.push(s)};
 const object=new OnlineRoom(ctx,{});
 const request=(path,body)=>new Request('https://internal'+path,{method:'POST',body:JSON.stringify(body)});
 const invoke=(path,body)=>object.fetch(request(path,body));
 function socket(id){const s={events:[],deserializeAttachment(){return{id}},send(s){this.events.push(JSON.parse(s))},close(code){this.closed=code}};sockets.push(s);return s}
 const send=(s,data)=>object.webSocketMessage(s,JSON.stringify(data));
 return {object,storage,sockets,ctx,invoke,socket,send}
}
const last=s=>s.events.at(-1);
const clone=structuredClone;
const join=async (f,name,spectator=false)=>{const r=await f.invoke('/join',{name,spectator});assert.equal(r.status,201);return r.json()};
function assertPublicRoom(room,activeCount,spectatorCount){
 assert.equal(room.members.length,activeCount);assert.equal(room.maxPlayers,4);assert.equal(room.activePlayers,activeCount);
 assert.equal(room.spectators.length,spectatorCount);assert.equal(room.spectatorCount,spectatorCount);assert.equal(room.maxSpectators,1);
 assert.equal(room.spectatorAvailable,spectatorCount===0);assert(room.spectators.every(s=>s.spectator===true));
 assert(!JSON.stringify(room).includes('tokenHash'));
}
function assertActivePrivate(socket,g){
 const v=last(socket).room.bodojan;
 assert.equal(v.spectator,undefined);
 assert.deepEqual(v.players.filter(p=>'hand' in p).map(p=>p.id),[socket.deserializeAttachment().id]);
 if(v.akaTiles)assert.equal(v.akaTiles.players.filter(p=>'hand' in p).length,1);
 assert(!('wall' in v));assert(!('deadWall' in v));
}
function assertSpectatorProjection(socket,g,gameId){
 const v=last(socket).room.bodojan;assert.equal(v.spectator,true);assert.equal(v.players.length,4);
 for(const [i,p] of v.players.entries()){
  const actual=g.players[i];assert.equal(p.id,actual.id);
  assert.deepEqual(p.hand,actual.h??actual.hand);
  assert.equal(p.count,p.hand.length);
  assert.equal(p.drawnTile,gameId==='bodojan'?(actual.drawn?actual.h.at(-1):null):actual.drawn??null);
  if(gameId==='bodojan'){assert.deepEqual(p.d,actual.d)}
  else{assert.deepEqual(p.river,actual.river);assert.deepEqual(p.melds,actual.melds)}
 }
 assert.equal(v.turn,g.turn);assert.equal(v.stamp,g.stamp);assert.equal(v.wallCount,g.wall.length);
 assert.equal(v.achievement,null);for(const k of Object.keys(v))assert(!k.startsWith('my'));
 for(const k of ['wall','deadWall','uraDora','uraIndicator','uraDoras','uraIndicators','offers','ron'])assert(!(k in v),k);
 if(v.akaTiles)assert.deepEqual(v.akaTiles.players.map(p=>p.hand),g.players.map(p=>p.hand));
}
for(const gameId of ['bodojan','bodojan-plus','bodojan-dx']){
 test(gameId+' spectator is a fifth read-only member; isolated views, no readiness or round interruption',async()=>{
  const f=fixture(),{object:o,storage,sockets,send}=f;
  const host=await (await f.invoke('/create',{code:'1234',name:'Host',gameId})).json();const h=f.socket(host.id);
  const watcher=await join(f,'神視点',true);
  assertPublicRoom(watcher.room,1,1);
  assert(o.room.members.some(m=>m.id===watcher.id&&m.spectator===true));
  // Observer may reserve their one seat before active seats are filled.
  const players=[host];for(let i=1;i<=3;i++)players.push(await join(f,'P'+i));
  const others=players.slice(1).map(p=>f.socket(p.id));
  assertPublicRoom(o.snapshot(),4,1);
  let r=await f.invoke('/join',{name:'fifth player'});assert.equal(r.status,409);assert.match((await r.json()).error,/神視点/);
  r=await f.invoke('/join',{name:'second observer',spectator:true});assert.equal(r.status,409);
  const watcherSocket=f.socket(watcher.id);
  await send(watcherSocket,{type:'ready',ready:true});assert(!o.room.members.find(m=>m.id===watcher.id).ready);
  await send(watcherSocket,{type:'game',gameId:'bodojan'});assert.equal(o.room.gameId,gameId);
  await send(h,{type:'game',gameId:'word-wolf'});assert.equal(o.room.gameId,gameId);assert.equal(last(h).type,'error');
  // Disconnected observer must not be required for start or begin.
  watcherSocket.close(1000);o.webSocketClose(watcherSocket);
  for(const s of [h,...others])await send(s,{type:'ready',ready:true});
  assert(o.snapshot().allReady);assert(o.snapshot().allActiveConnected);
  await send(h,{type:'bodojan-start'});const g=o.room.bodojan;
  assert.equal(g.phase,'setup');assert.deepEqual(g.players.map(p=>p.id),players.map(p=>p.id));
  if(gameId!=='bodojan'){
   for(const s of [h,...others])await send(s,{type:'bodojan-action',action:'cv',cv:'ichika',aka:true,tsuuiisou:true,honorUnified:true,dx:true});
  }
  await send(h,{type:'bodojan-action',action:'begin',stamp:g.stamp,aka:true,tsuuiisou:true,honorUnified:true,dx:true});
  assert.equal(g.phase,'opening');assert.equal(storage.alarm,g.deadline);
  // Reconnection using a genuine observer token creates an authenticated
  // welcome view. A player token may not be impersonated by query fields.
  const originalPair=globalThis.WebSocketPair,OriginalResponse=globalThis.Response;
  let connectedServer;
  globalThis.WebSocketPair=class{
   constructor(){
    const server={events:[],attachment:null,deserializeAttachment(){return this.attachment},serializeAttachment(v){this.attachment=v},send(data){this.events.push(JSON.parse(data))},close(code){this.closed=code}};
    connectedServer=server;this[0]={};this[1]=server;
   }
  };
  globalThis.Response=class extends OriginalResponse{
   constructor(body,init={}){if(init.status===101)return {status:101,webSocket:init.webSocket};super(body,init)}
  };
  try{
   const denied=await o.connect(new Request('https://internal/ws',{headers:{'X-Room-Token':'a'.repeat(64)}}));assert.equal(denied.status,401);
   const accepted=await o.connect(new Request('https://internal/ws?spectator=false&id='+host.id,{headers:{'X-Room-Token':watcher.token}}));
   assert.equal(accepted.status,101);assert.equal(connectedServer.deserializeAttachment().id,watcher.id);
   const welcome=connectedServer.events.find(e=>e.type==='welcome');assert.equal(welcome.selfId,watcher.id);assert.equal(welcome.room.bodojan.spectator,true);
  }finally{globalThis.WebSocketPair=originalPair;globalThis.Response=OriginalResponse;}
  const w=connectedServer;assertSpectatorProjection(w,g,gameId);
  for(const s of [h,...others])assertActivePrivate(s,g);
  assertPublicRoom(last(w).room,4,1);assert(last(w).room.spectators[0].connected);
  // Observer attempts at any state mutation, even with forged player ids
  // or valid turn stamps, cannot advance the game or alter its alarm.
  let baseline=clone(g),alarm=storage.alarm;
  for(const data of [
   {type:'ready',ready:true},{type:'bodojan-start'},{type:'room-stop'},{type:'remove',memberId:host.id},
   {type:'game',gameId:'word-wolf'},{type:'bodojan-action',action:'discard',index:0,reach:false,stamp:g.stamp,id:host.id},
   {type:'bodojan-action',action:'settings',settings:{seats:2},stamp:g.stamp},
   {type:'bodojan-action',action:'cv',cv:'kiho',stamp:g.stamp},{type:'bodojan-action',action:'tsumo',stamp:g.stamp},
   {type:'bodojan-action',action:'call',call:'pon',stamp:g.stamp},{type:'bodojan-action',action:'end',stamp:g.stamp},
  ])await send(w,data);
  assert.deepEqual(g,baseline);assert.equal(storage.alarm,alarm);assert.equal(o.room.hostId,host.id);
  assert.equal((await f.invoke('/exit',{token:watcher.token,mode:'stop'})).status,403);assert.deepEqual(g,baseline);
  // An active turn/discard remains live and observer receives the updated
  // hands and public river, without every player's client receiving them.
  g.deadline=Date.now()-1;await o.alarm();assert.equal(g.phase,'turn');
  const actor=[h,...others].find(s=>s.deserializeAttachment().id===g.players[g.turn].id);
  const hand=g.players[g.turn].h??g.players[g.turn].hand;
  await send(actor,{type:'bodojan-action',action:'discard',index:hand.length-1,reach:false,stamp:g.stamp});
  assertSpectatorProjection(w,g,gameId);for(const s of [h,...others])assertActivePrivate(s,g);
  baseline=clone(g);alarm=storage.alarm;
  // Exiting frees the seat without disrupting the round. A new observer
  // joins mid-game, while ordinary new active players remain rejected.
  assert.equal((await f.invoke('/exit',{token:watcher.token,mode:'leave'})).status,200);
  assert.deepEqual(g,baseline);assert.equal(storage.alarm,alarm);assert.equal(w.closed,4002);assertPublicRoom(o.snapshot(),4,0);assert(last(h).cvOnly);o.webSocketClose(w);assert(last(h).cvOnly);
  assert.equal((await f.invoke('/join',{name:'late player'})).status,409);
  const replacement=await join(f,'observer 2',true),w2=f.socket(replacement.id);o.broadcast(true);
  assertSpectatorProjection(w2,g,gameId);assert.deepEqual(g,baseline);assert.equal(storage.alarm,alarm);
  const persisted=await storage.get('room');assert(persisted.members.find(m=>m.id===replacement.id).spectator);
  // Host stop affects only active instructions, leaving observer in lobby;
  // host departure migrates to an active player, never a spectator.
  await send(h,{type:'room-stop'});assert.equal(o.snapshot().phase,'lobby');assertPublicRoom(o.snapshot(),4,1);
  for(const s of [h,...others,w2]){assert.equal(last(s).room.phase,'lobby');assert.equal(s.closed,4004)}
  // A new lobby connection is independent of the terminated board socket.
  const next=players.map(p=>f.socket(p.id)),nextObserver=f.socket(replacement.id);
  await send(next[0],{type:'leave'});assert.equal(o.room.hostId,players[1].id);assertPublicRoom(o.snapshot(),3,1);
  for(const s of next.slice(1))await send(s,{type:'leave'});
  assert.equal(o.room,null);assert.equal(nextObserver.closed,4000);
 });
}
test('concurrent joins cannot oversubscribe the four active or one observer seats',async()=>{
 const f=fixture();await f.invoke('/create',{code:'1234',name:'Host',gameId:'bodojan-plus'});
 const results=await Promise.all(Array.from({length:8},(_,i)=>f.invoke('/join',{name:'P'+i,spectator:false})));
 assert.equal(results.filter(r=>r.status===201).length,3);
 const watchers=await Promise.all(Array.from({length:8},(_,i)=>f.invoke('/join',{name:'W'+i,spectator:true})));
 assert.equal(watchers.filter(r=>r.status===201).length,1);
 assertPublicRoom(f.object.snapshot(),4,1)
});
test('non-Bodojan rooms reject observer joins and retain normal capacity, switching and host authority',async()=>{
 const f=fixture();const h=await (await f.invoke('/create',{code:'1234',name:'Host',gameId:'minna-wa-docchi'})).json();const hs=f.socket(h.id);
 assert.equal((await f.invoke('/join',{name:'Watcher',spectator:true})).status,409);
 const guest=await join(f,'Guest'),gs=f.socket(guest.id);
 assert.equal(f.object.snapshot().spectators,undefined);
 await f.send(hs,{type:'ready',ready:true});await f.send(gs,{type:'ready',ready:true});assert(f.object.snapshot().allReady);
 await f.send(hs,{type:'game',gameId:'bodojan'});assert.equal(f.object.room.gameId,'bodojan');assertPublicRoom(f.object.snapshot(),2,0);
 const observer=await join(f,'watcher',true);await f.object.removeMember(observer.id);
 await f.send(hs,{type:'game',gameId:'word-wolf'});assert.equal(f.object.room.gameId,'word-wolf');assert.equal(f.object.snapshot().spectators,undefined)
});
test('public API forwards explicit observer join without exposing any private room metadata',async()=>{
 const instances=new Map(),env={ALLOWED_ORIGIN:'https://houkago-gamebu.pages.dev',ROOMS:{idFromName:n=>n,get:id=>{if(!instances.has(id))instances.set(id,fixture());return instances.get(id).object}}};
 const request=(path,body)=>new Request('https://api.test'+path,{method:'POST',headers:{Origin:env.ALLOWED_ORIGIN,'CF-Connecting-IP':'203.0.113.21'},body:JSON.stringify(body)});
 const create=await service.fetch(request('/api/rooms',{name:'Host',gameId:'bodojan-dx'}),env);assert.equal(create.status,201);const host=await create.json();
 const admitted=await service.fetch(request('/api/rooms/'+host.code+'/join',{name:'Observer',spectator:true}),env);assert.equal(admitted.status,201);const item=await admitted.json();assertPublicRoom(item.room,1,1);
 assert(item.room.spectators.some(m=>m.id===item.id));assert(!JSON.stringify(item.room).includes(item.token));
 const hostObserver=await service.fetch(request('/api/rooms',{name:'Observer Host',gameId:'bodojan-plus',spectator:true}),env);assert.equal(hostObserver.status,201);const observerRoom=await hostObserver.json();assertPublicRoom(observerRoom.room,0,1);assert(observerRoom.room.observerHost);assert.equal(observerRoom.room.hostId,observerRoom.id);
});
for(const gameId of ['bodojan','bodojan-plus','bodojan-dx']){
 test(gameId+' observer host manages match; proxy player cannot administer, no forged capability or hand action',async()=>{
  const f=fixture(),o=f.object;
  const host=await (await f.invoke('/create',{code:'1234',name:'神視点ホスト',gameId,spectator:true})).json(),h=f.socket(host.id);
  assertPublicRoom(host.room,0,1);assert(host.room.observerHost);
  assert.equal(host.room.hostId,host.id);
  await f.send(h,{type:'ready',ready:true});assert(!o.room.members[0].ready);
  const a=await join(f,'P1'),b=await join(f,'P2'),as=f.socket(a.id),bs=f.socket(b.id);
  await f.send(h,{type:'bodojan-start'});assert.equal(o.room.bodojan,undefined);
  for(const s of [as,bs])await f.send(s,{type:'ready',ready:true});
  await f.send(as,{type:'bodojan-start'});assert.equal(o.room.bodojan,undefined);
  await f.send(h,{type:'bodojan-start'});const g=o.room.bodojan;
  assert.equal(g.hostId,a.id);assert.equal(g.phase,'setup');assert(!g.players.some(p=>p.id===host.id));
  assert(last(h).room.bodojan.observerHost);
  assert.equal(last(as).room.bodojan.spectator,undefined);
  const settings={...g.settings,limit:60};
  await f.send(as,{type:'bodojan-action',action:'settings',settings,stamp:g.stamp});assert.notEqual(g.settings.limit,60);
  await f.send(h,{type:'bodojan-action',action:'settings',settings,stamp:g.stamp});assert.equal(g.settings.limit,60);
  const before=clone(g);
  for(const action of ['avatar','cv','discard','tsumo','ron','pon','kan','call'])await f.send(h,{type:'bodojan-action',action,avatar:8,cv:'kiho',index:0,stamp:g.stamp});
  assert.deepEqual(g,before);
  const begin={type:'bodojan-action',action:'begin',stamp:g.stamp,aka:true,tsuuiisou:true,honorUnified:true,dx:true};
  await f.send(as,begin);assert.equal(g.phase,'setup');
  if(gameId!=='bodojan'){
   await f.send(bs,{type:'bodojan-action',action:'cv',cv:'ichika',aka:true,tsuuiisou:true,honorUnified:true,dx:true});
   if(gameId==='bodojan-dx'){
    await f.send(h,begin);assert.equal(g.phase,'setup');assert(!g.players[0].dxReady);
   }
   // All real clients negotiate capability themselves.
   await f.send(as,{type:'bodojan-action',action:'cv',cv:'ichika',aka:true,tsuuiisou:true,honorUnified:true,dx:true});
  }
  await f.send(h,begin);assert.equal(g.phase,'opening');
  if(gameId==='bodojan-plus')assert.equal(g.scoreRules,15);
  if(gameId==='bodojan-dx')assert.equal(g.scoreRules,14);
  assertSpectatorProjection(h,g,gameId);
  // Exercise the actual phase-specific host action dispatcher for next/rematch.
  const next={type:'bodojan-action',action:'next',stamp:g.stamp};
  g.phase='result';g.resultReadyAt=Date.now()-1;g.deadline=null;
  if(gameId==='bodojan')g.finished=false;
  else g.plan={finished:false,moves:1,honba:0,dealer:g.dealer};
  await f.send(as,next);assert.equal(g.phase,'result');
  await f.send(h,next);assert.equal(g.phase,'opening');
  g.phase=gameId==='bodojan'?'end':'result';g.resultReadyAt=Date.now()-1;g.deadline=null;
  if(gameId==='bodojan')g.finished=true;
  else g.plan={finished:true,moves:1,honba:0,dealer:g.dealer};
  const rematch={...begin,action:'rematch',stamp:g.stamp};
  await f.send(as,rematch);assert.notEqual(g.phase,'opening');
  await f.send(h,rematch);assert.equal(g.phase,'opening');
  // Observer-host removal must preserve current game and migrate authority.
  const alarm=f.storage.alarm,baseline=clone(g);
  await f.send(h,{type:'leave'});assert.equal(o.room.hostId,a.id);assert.equal(o.room.bodojan,g);
  assert.deepEqual(g,baseline);assert.equal(f.storage.alarm,alarm);
  assert(!o.snapshot().observerHost);assertPublicRoom(o.snapshot(),2,0);assertActivePrivate(as,g);
  await f.send(as,{type:'room-stop'});assert.equal(o.room.bodojan,null);
 });
}
test('observer host retains an empty lobby after all active players leave and can close it',async()=>{
 const f=fixture(),o=f.object;
 const host=await (await f.invoke('/create',{code:'4321',name:'Observer Host',gameId:'bodojan-plus',spectator:true})).json(),h=f.socket(host.id);
 const p=await join(f,'P'),s=f.socket(p.id);await f.send(s,{type:'leave'});
 assert.equal(o.room.hostId,host.id);assertPublicRoom(o.snapshot(),0,1);
 const q=await join(f,'Q');assertPublicRoom(q.room,1,1);await f.object.removeMember(q.id);
 await f.send(h,{type:'leave'});assert.equal(o.room,null);
 assert.equal((await f.invoke('/create',{code:'4321',name:'Observer Host',gameId:'word-wolf',spectator:true})).status,400);
});
test('observer host cannot promote an unready Plus proxy into enhanced rule capability',async()=>{
 const f=fixture(),o=f.object;
 const host=await (await f.invoke('/create',{code:'1234',name:'Observer',gameId:'bodojan-plus',spectator:true})).json(),h=f.socket(host.id);
 const a=await join(f,'P1'),b=await join(f,'P2'),as=f.socket(a.id),bs=f.socket(b.id);
 for(const s of [as,bs])await f.send(s,{type:'ready',ready:true});
 await f.send(h,{type:'bodojan-start'});const g=o.room.bodojan;
 await f.send(bs,{type:'bodojan-action',action:'cv',cv:'ichika',aka:true,tsuuiisou:true,honorUnified:true});
 await f.send(h,{type:'bodojan-action',action:'begin',stamp:g.stamp,aka:true,tsuuiisou:true,honorUnified:true});
 assert.equal(g.phase,'opening');assert.equal(g.scoreRules,12);assert(!g.players[0].akaReady);
});

for(const gameId of ['bodojan','bodojan-plus','bodojan-dx']){
 test(gameId+' host exchanges human, CPU and observer only between hands, preserving seat/score and private views',async()=>{
  const f=fixture(),o=f.object,host=await (await f.invoke('/create',{code:'4321',name:'Host',gameId,spectator:true})).json(),h=f.socket(host.id);
  const a=await join(f,'P1'),b=await join(f,'P2'),as=f.socket(a.id),bs=f.socket(b.id);
  const swap=(s,observerId,seatId,stamp)=>f.send(s,{type:'bodojan-role-swap',observerId,seatId,stamp});
  await swap(as,host.id,a.id);assertPublicRoom(o.snapshot(),2,1);
  await swap(h,host.id,a.id);assertPublicRoom(o.snapshot(),2,1);assert(o.room.members.find(m=>m.id===a.id).spectator);assert(!o.snapshot().observerHost);
  await swap(h,a.id,host.id);assert(o.snapshot().observerHost);
  for(const s of [as,bs])await f.send(s,{type:'ready',ready:true});
  await f.send(h,{type:'bodojan-start'});const g=o.room.bodojan;
  const cpu=g.players.find(p=>p.cpu),i=g.players.indexOf(cpu),avatar=cpu.avatar;
  await swap(h,host.id,cpu.id,g.stamp);assertPublicRoom(o.snapshot(),3,0);assert.equal(g.players[i].id,host.id);assert.equal(g.players[i].avatar,avatar);assert.equal(g.hostId,host.id);assertActivePrivate(h,g);
  await swap(h,null,host.id,g.stamp);assertPublicRoom(o.snapshot(),2,1);assert(g.players[i].cpu);assert.equal(g.hostId,a.id);assertSpectatorProjection(h,g,gameId);
  for(const s of [as,bs])await f.send(s,{type:'bodojan-action',action:'cv',cv:'ichika',aka:true,tsuuiisou:true,honorUnified:true,dx:true});
  await f.send(h,{type:'bodojan-action',action:'begin',stamp:g.stamp,aka:true,tsuuiisou:true,honorUnified:true,dx:true});assert.equal(g.phase,'opening');
  const opening=clone(g);await swap(h,host.id,a.id,g.stamp);assert.deepEqual(g,opening);assert.equal(last(h).type,'error');
  g.deadline=Date.now()-1;await o.alarm();assert.equal(g.phase,'turn');
  const turn=clone(g);await swap(h,host.id,a.id,g.stamp);assert.deepEqual(g,turn);
  // Force a settled hand boundary without altering the engine's opening/next transition.
  g.phase='result';g.deadline=null;g.resultReadyAt=Date.now()-1;g.players.forEach((p,j)=>p.score=21000+j*1000);
  if(gameId==='bodojan')g.finished=false;else g.plan={finished:false,moves:1,honba:0,dealer:g.dealer};
  const scores=g.players.map(p=>p.score),dealer=g.dealer,wall=g.wall.slice(),stamp=g.stamp;
  await swap(h,host.id,a.id,stamp-1);assert.equal(g.stamp,stamp);
  await swap(h,host.id,a.id,stamp);assert.equal(g.stamp,stamp+1);assert.equal(g.players[0].id,host.id);assert.equal(g.hostId,host.id);assert.equal(g.dealer,dealer);assert.deepEqual(g.players.map(p=>p.score),scores);assert.deepEqual(g.wall,wall);
  assertActivePrivate(h,g);assertSpectatorProjection(as,g,gameId);assertActivePrivate(bs,g);
  const baseline=clone(g);await f.send(as,{type:'bodojan-action',action:'discard',index:0,stamp:g.stamp});assert.deepEqual(g,baseline);
  await f.send(h,{type:'bodojan-action',action:'next',stamp:g.stamp});assert.equal(g.phase,'opening');assert.deepEqual(g.players.map(p=>p.score),scores);assertActivePrivate(h,g);assertSpectatorProjection(as,g,gameId);
  assert.equal(g.players.filter(p=>!p.cpu).length,2);
  assert.equal((await f.storage.get('room')).members.find(m=>m.id===a.id).spectator,true);
 });
}

for(const gameId of ['bodojan','bodojan-plus','bodojan-dx'])test(gameId+' stop/active leave notifies every remaining seat and observer, keeps membership and supports restarting',async()=>{
 for(const mode of ['stop','leave']){
  const f=fixture(),o=f.object,host=await(await f.invoke('/create',{code:'1234',name:'Host',gameId})).json(),players=[host];
  for(let i=0;i<3;i++)players.push(await join(f,'P'+i));
  const watcher=await join(f,'W',true),sockets=players.map(p=>f.socket(p.id)),observer=f.socket(watcher.id);
  for(const sk of sockets)await f.send(sk,{type:'ready',ready:true});
  await f.send(sockets[0],{type:'bodojan-start'});assert.equal(o.snapshot().phase,'bodojan');
  const leaving=mode==='leave'?3:0;
  assert.equal((await f.invoke('/exit',{token:players[leaving].token,mode})).status,200);
  assert.equal(o.snapshot().phase,'lobby');assert.equal(o.room.members.length,mode==='leave'?4:5);
  const remaining=mode==='leave'?sockets.slice(0,3):sockets;
  for(const sk of [...remaining,observer]){assert.equal(last(sk).room.phase,'lobby');assert.equal(last(sk).room.bodojan,null);assert.equal(sk.closed,4004)}
  if(mode==='leave')assert.equal(sockets[3].closed,4002);
  assert(o.room.members.every(m=>!m.ready));assert.equal(f.storage.alarm,o.room.expiresAt);
  const fresh=players.slice(0,mode==='leave'?3:4).map(p=>f.socket(p.id));const newObserver=f.socket(watcher.id);
  for(const sk of fresh)await f.send(sk,{type:'ready',ready:true});
  await f.send(fresh[0],{type:'bodojan-start'});assert.equal(o.snapshot().phase,'bodojan');assert(!newObserver.closed);
 }
});

for(const gameId of ['bodojan','bodojan-plus','bodojan-dx'])test(gameId+' unified lobby admits five then only the host assigns or clears observer',async()=>{
 const f=fixture(),o=f.object;
 const host=await (await f.invoke('/create',{code:'1234',name:'Host',gameId,lobbyRoles:true})).json();
 assert.equal(host.room.lobbyObserverSelection,true);
 const hs=f.socket(host.id);
 const guests=await Promise.all([1,2,3,4].map(i=>join(f,'Player '+i)));
 const gs=guests.map(p=>f.socket(p.id));
 assertPublicRoom(o.snapshot(),5,0);
 assert.equal((await f.invoke('/join',{name:'Sixth'})).status,409);
 assert.equal((await f.invoke('/join',{name:'Direct observer',spectator:true})).status,409);
 for(const s of [hs,...gs])await f.send(s,{type:'ready',ready:true});
 assert.equal(o.snapshot().allReady,false);
 await f.send(hs,{type:'bodojan-start'});assert.equal(o.room.bodojan,undefined);
 await f.send(gs[0],{type:'bodojan-lobby-observer',observerId:guests[0].id});assertPublicRoom(o.snapshot(),5,0);
 await f.send(hs,{type:'bodojan-lobby-observer',observerId:'missing'});assertPublicRoom(o.snapshot(),5,0);
 await f.send(hs,{type:'bodojan-lobby-observer',observerId:host.id});assertPublicRoom(o.snapshot(),4,1);
 assert(o.snapshot().observerHost);assert(o.room.members.every(m=>!m.ready));
 await f.send(hs,{type:'bodojan-lobby-observer',observerId:null});assertPublicRoom(o.snapshot(),5,0);
 await f.send(hs,{type:'bodojan-lobby-observer',observerId:guests[0].id});assertPublicRoom(o.snapshot(),4,1);
 assert.equal(o.snapshot().spectators[0].id,guests[0].id);
 for(const s of [hs,...gs.slice(1)])await f.send(s,{type:'ready',ready:true});
 assert(o.snapshot().allReady);await f.send(hs,{type:'bodojan-start'});assert(o.room.bodojan);
 assert.equal(o.room.bodojan.players.filter(p=>!p.cpu).length,4);assertSpectatorProjection(gs[0],o.room.bodojan,gameId);
 await f.send(hs,{type:'bodojan-lobby-observer',observerId:null});assertPublicRoom(o.snapshot(),4,1);
});
test('unified lobby disallows self-selected spectator even before it fills',async()=>{
 const f=fixture();const h=await (await f.invoke('/create',{code:'1234',name:'Host',gameId:'bodojan',lobbyRoles:true})).json();
 assert.equal((await f.invoke('/join',{name:'Viewer',spectator:true})).status,409);
 const hs=f.socket(h.id),a=await join(f,'A'),b=await join(f,'B');f.socket(a.id);f.socket(b.id);
 await f.send(hs,{type:'bodojan-lobby-observer',observerId:a.id});assertPublicRoom(f.object.snapshot(),2,1);
 await f.send(hs,{type:'bodojan-lobby-observer',observerId:null});assertPublicRoom(f.object.snapshot(),3,0);
});
