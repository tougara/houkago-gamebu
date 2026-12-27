import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
import {createBodojanDX,bodojanDXAction,bodojanDXView,advanceBodojanDX} from '../worker/src/bodojan-dx-engine.js';
import {OnlineRoom} from '../worker/src/index.js';
const variants=[['bodojan',createBodojan,bodojanAction,bodojanView,advanceBodojan],['bodojan-plus',createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus],['bodojan-dx',createBodojanDX,bodojanDXAction,bodojanDXView,advanceBodojanDX]];
const members=[{id:'p0',name:'Host'},{id:'p1',name:'Guest'}];
function mechanics(g){ const copy=structuredClone(g);for(const p of copy.players)delete p.cv;return copy; }
for(const [name,create,action,view,advance] of variants){
 test(name+' mid-match CV update preserves every game state field, other humans and CPU ownership',()=>{
  const g=create(members,'p0',1000),call=(id,a,extra={},time=1001)=>action(g,id,{stamp:g.stamp,action:a,...extra},time,true);
  assert(call('p0','cv',{cv:'ichika',aka:true}));assert(call('p1','cv',{cv:'kiho',aka:true}));assert(call('p0','begin',{aka:true}));assert(advance(g,g.deadline));
  const cpu=g.players.find(p=>p.cpu),chosen=cpu.cv,before=mechanics(g),other=g.players[1].cv;
  // Preference is not tied to a stale turn stamp, never grants ownership of another member.
  assert(action(g,'p0',{stamp:-1,action:'cv',cv:chosen,cpuId:cpu.id,playerId:'p1',aka:true},g.deadline+1,true));
  assert.deepEqual(mechanics(g),before);assert.equal(g.players[0].cv,chosen);assert.equal(g.players[1].cv,other);
  const cpus=g.players.filter(p=>p.cpu).map(p=>p.cv);assert.equal(new Set(cpus).size,cpus.length);assert(cpus.every(v=>v!==chosen&&v!==other&&v!=='juri'));
  for(const id of ['p0','p1']){const v=view(g,id,g.phaseStart+1);assert.equal(v.cvProtocol,1);assert.equal(v.players[0].cv,chosen);assert.equal(v.players[1].cv,other);assert.equal(v.players.filter(p=>'hand'in p).length,1);}
  const changed=structuredClone(g);assert(!action(g,cpu.id,{action:'cv',cv:'momo'},g.phaseStart+2));assert(!action(g,'not-a-player',{action:'cv',cv:'momo'},g.phaseStart+2));assert(!action(g,'p0',{action:'cv',cv:'unknown'},g.phaseStart+2));assert.deepEqual(g,changed);
 });
}
class Store{constructor(){this.data=new Map();this.alarm=null}async get(k){return this.data.get(k)}async put(k,v){this.data.set(k,structuredClone(v))}async setAlarm(t){this.alarm=t}async deleteAlarm(){this.alarm=null}async deleteAll(){this.data.clear()}}
test('authenticated live room CV-only broadcast never advances a due game alarm and keeps views private',async()=>{
 for(const [game] of variants){const storage=new Store(),sockets=[],ctx={storage,getWebSockets:()=>sockets,blockConcurrencyWhile:f=>f(),acceptWebSocket:s=>sockets.push(s)};const o=new OnlineRoom(ctx,{}),req=(path,body)=>new Request('https://internal'+path,{method:'POST',body:JSON.stringify(body)});
  const host=await(await o.fetch(req('/create',{name:'Host',gameId:game,code:'1234'}))).json(),guest=await(await o.fetch(req('/join',{name:'Guest'}))).json(),sock=id=>({events:[],deserializeAttachment(){return{id}},send(s){this.events.push(JSON.parse(s))},close(){}});
  const h=sock(host.id),v=sock(guest.id);sockets.push(h,v);for(const s of sockets)await o.webSocketMessage(s,JSON.stringify({type:'ready',ready:true}));await o.webSocketMessage(h,JSON.stringify({type:'bodojan-start'}));const g=o.room.bodojan;await o.webSocketMessage(h,JSON.stringify({type:'bodojan-action',action:'begin',stamp:g.stamp,aka:true}));
  // Fixture to place the alarm right at expiration. Real dispatcher receives audio preference.
  g.deadline=Date.now()-1;const before=mechanics(g),alarm=storage.alarm;await o.webSocketMessage(v,JSON.stringify({type:'bodojan-action',action:'cv',cv:'momo',stamp:-1}));assert.deepEqual(mechanics(g),before);assert.equal(storage.alarm,alarm);assert.equal(g.players[1].cv,'momo');
  for(const s of sockets){const msg=s.events.at(-1);assert.equal(msg.cvOnly,true);assert.equal(msg.room.bodojan.stamp,g.stamp);assert.equal(msg.room.bodojan.players[1].cv,'momo');assert.equal(msg.room.bodojan.players.filter(p=>'hand'in p).length,1);}
 }
});
