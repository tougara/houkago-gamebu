import test from 'node:test';
import assert from 'node:assert/strict';
import {CARDS,RECRUITS,AVATARS,START_DECK,ROUNDS,createGame,act,gameView,current,cpuChoice,cpuTurn,points,collectionBonus,recruitCost} from '../games/after-school-guild/engine.mjs';
import {guildRoomRequest,routeGuild} from '../worker/src/chapi-guild-room.js';
const seeded=(s=1)=>()=>((s=Math.imul(s,1664525)+1013904223>>>0)/2**32);
const players=n=>Array.from({length:n},(_,i)=>({id:'p'+i,name:'Player '+i,avatar:AVATARS[i],cpu:true}));
test('initial deck, economy and card conservation',()=>{
 const g=createGame(players(2),seeded());const p=current(g);assert.equal(p.hand.length,5);assert.equal(p.deck.length,5);assert.equal(p.energy,3);
 assert.equal(g.market.length,5);assert.equal(g.missionMarket.length,3);
 const before=JSON.stringify(g);assert.equal(act(g,'p1',{type:'end'}).ok,false);assert.equal(act(g,'p0',{type:'recruit',index:0}).ok,false);assert.equal(act(g,'p0',{type:'play',index:-1}).ok,false);assert.equal(JSON.stringify(g),before);
 p.hand=['fund','fund','idea','help','help'];p.deck=START_DECK.slice(5);
 assert.equal(act(g,'p0',{type:'play',index:0}).ok,true);assert.equal(p.coin,2);assert.equal(p.energy,2);
 assert.equal(act(g,'p0',{type:'play',index:0}).ok,true);assert.equal(p.coin,4);
 assert.equal(act(g,'p0',{type:'play',index:0}).ok,true);assert.equal(p.plan,2);assert.equal(p.energy,0);assert.equal(act(g,'p0',{type:'play',index:0}).ok,false);
 p.coin=10;p.plan=10;
 const id=g.market[0],cost=recruitCost(p,id);assert.equal(act(g,p.id,{type:'recruit',index:0}).ok,true);
 assert.equal(p.coin,10-cost);assert.equal(p.discard.includes(id),true);assert.equal(act(g,p.id,{type:'recruit',index:1}).ok,false);
 assert.equal(act(g,p.id,{type:'mission',index:0}).ok,true);assert.ok(p.missionPoints>=2);assert.equal(act(g,p.id,{type:'mission',index:1}).ok,false);
 assert.equal(act(g,p.id,{type:'end'}).ok,true);assert.equal(p.hand.length,0);assert.equal(p.played.length,0);assert.equal(p.deck.length+p.discard.length,11);assert.equal(current(g).id,'p1');
});
test('special abilities, discount, draw, next turn, first card',()=>{
 const g=createGame(players(2),seeded(3));const p=current(g);p.hand=['lead','deal','adapt','setup','fund'];p.deck=['fund','idea','fund','help','idea'];
 assert.ok(act(g,p.id,{type:'play',index:0}).ok);assert.equal(p.energy,3);
 assert.ok(act(g,p.id,{type:'play',index:0}).ok);assert.equal(p.discount,2);assert.equal(p.energy,2);
 assert.ok(act(g,p.id,{type:'play',index:0}).ok);assert.equal(p.hand.length,4);assert.equal(p.energy,1);
 assert.ok(act(g,p.id,{type:'play',index:0}).ok);assert.equal(p.nextCoin,2);
 act(g,p.id,{type:'end'});act(g,current(g).id,{type:'end'});assert.equal(p.coin,2);assert.equal(p.discount,0);assert.equal(p.nextCoin,0);
});
test('views protect hidden hands and deck order',()=>{
 const g=createGame(players(3),seeded(6));const v=gameView(g,'p1');assert.deepEqual(v.hand,[]);assert.equal(v.players[0].handCount,5);assert.equal(typeof v.players[0].deck,'number');assert.equal(v.players[0].hand,undefined);assert.equal(v.recruitDeck,undefined);assert.equal(v.missionDecks,undefined);assert.deepEqual(gameView(g,'p0').hand,current(g).hand);
});
for(const n of [2,3,4])test('CPU completes 40 seeded '+n+'-player matches, exact scores and cards',()=>{
 for(let seed=0;seed<40;seed++){const rng=seeded(seed+n*100),g=createGame(players(n),rng,0);let turns=0;while(!g.finished&&turns++<n*ROUNDS+1){const a=cpuChoice(g);assert.ok(a);cpuTurn(g,rng,turns)}
  assert.equal(g.finished,true);assert.equal(g.turn,n*ROUNDS);assert.equal(gameView(g,'p0').round,8);
  let count=0;for(const p of g.players){const owned=Object.values(p.owned).reduce((a,b)=>a+b,0);assert.equal(p.deck.length+p.discard.length+p.played.length+p.hand.length,10+owned);assert.equal(points(p),p.missionPoints+Math.floor(Object.keys(p.owned).length/3));assert.equal(collectionBonus(p),p.missionPoints===undefined?0:Math.floor(Object.keys(p.owned).length/3));count+=owned;assert.ok(p.missions.length<=8);assert.ok(owned<=8);assert.ok(p.missionPoints>0)}
  assert.equal(count+g.market.filter(Boolean).length+g.recruitDeck.length,RECRUITS.length*3);assert.equal(g.deadline,0);assert.equal(act(g,'p0',{type:'end'}).ok,false)
 }
});
function fakeStorage(){const map=new Map();return {get:async k=>structuredClone(map.get(k)),put:async(k,v)=>map.set(k,structuredClone(v)),delete:async k=>map.delete(k),setAlarm:async()=>{},transaction:async fn=>fn({get:async k=>structuredClone(map.get(k)),put:async(k,v)=>map.set(k,structuredClone(v)),delete:async k=>map.delete(k)})}}
const req=(path,b)=>new Request('https://example.test'+path,{method:'POST',body:JSON.stringify(b)});
test('online room auth, limits, privacy, revisions, host and leave',async()=>{
 const storage=fakeStorage(),ctx={storage};const call=async(verb,b)=>{const r=await guildRoomRequest(ctx,req('/chapi-guild/'+verb,b));return {...await r.json(),status:r.status}};
 const a=await call('create',{name:'A',avatar:0,code:'ABC234'});assert.equal(a.status,201);
 assert.equal((await call('create',{name:'B',code:'ABC234'})).status,409);
 assert.equal((await call('action',{token:a.token,action:{type:'start'}})).status,409);
 const b=await call('join',{name:'B',avatar:0});assert.equal(b.status,201);assert.notEqual(b.room.members[0].avatar,b.room.members[1].avatar);
 const c=await call('join',{name:'C'}),d=await call('join',{name:'D'});assert.ok(c.ok&&d.ok);assert.equal((await call('join',{name:'E'})).status,409);
 assert.equal((await call('action',{token:b.token,action:{type:'start'}})).status,409);
 const started=await call('action',{token:a.token,action:{type:'start'}});assert.ok(started.ok);assert.equal(started.room.game.hand.length,5);
 const others=await call('state',{token:b.token});assert.equal(others.room.game.hand.length,0);assert.equal(others.room.game.players[0].handCount,5);assert.equal(others.room.members[0].tokenHash,undefined);
 assert.equal((await call('state',{token:'0'.repeat(64)})).status,401);
 assert.equal((await call('action',{token:b.token,revision:0,action:{type:'play',index:0}})).status,409);
 const one=await call('action',{token:a.token,revision:0,action:{type:'play',index:0}});assert.ok(one.ok);assert.equal(one.room.game.revision,1);
 assert.equal((await call('action',{token:a.token,revision:0,action:{type:'play',index:0}})).status,409);
 assert.ok((await call('leave',{token:a.token})).ok);const after=await call('state',{token:b.token});assert.equal(after.room.host,b.id);assert.equal(after.room.game.players[0].cpu,true);assert.equal(after.room.game.active,b.id);
 // Timeout advances one turn without removing the human player.
 const raw=await storage.get('chapi-guild');raw.game.deadline=Date.now()-1;await storage.put('chapi-guild',raw);
 const timed=await call('state',{token:b.token});assert.equal(timed.room.game.active,c.id);assert.equal(timed.room.game.players[1].cpu,false);
});
test('worker routing isolation and rate limit',async()=>{
 const rooms=new Map(),env={ROOMS:{idFromName:n=>n,get:id=>{if(!rooms.has(id))rooms.set(id,{storage:fakeStorage()});return {fetch:r=>guildRoomRequest(rooms.get(id),r)}}}};
 const reply=(d,status=200)=>Response.json(d,{status});const admit=async()=>true;
 const h=await routeGuild(new Request('https://example.test/api/chapi-guild/health'),env,reply,admit);assert.equal((await h.json()).guild,1);
 const r=await routeGuild(req('/api/chapi-guild/rooms',{name:'A'}),env,reply,admit);assert.equal(r.status,201);const a=await r.json();assert.match(a.room.code,/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
 assert.equal((await routeGuild(req('/api/chapi-guild/rooms',{name:'A'}),env,reply,async()=>false)).status,429);
 assert.equal(await routeGuild(req('/api/rooms',{name:'A'}),env,reply,admit),null);
});
