import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OnlineRoom} from '../worker/src/index.js';
class Store{constructor(){this.data=new Map();this.alarm=null}async get(k){return this.data.get(k)}async put(k,v){this.data.set(k,structuredClone(v))}async setAlarm(t){this.alarm=t}async deleteAlarm(){this.alarm=null}async deleteAll(){this.data.clear()}}
for(const [game,cap,key] of [['bodojan-plus','tsuuiisou','tsuuiisouReady'],['bodojan-plus','honorUnified','honorUnifiedReady'],['bodojan-dx','dx','dxReady']])test(game+' same-CV capability changes persist, wake both participants and start rules14 without revealing hidden hand',async()=>{
 const storage=new Store(),sockets=[],ctx={storage,getWebSockets:()=>sockets,blockConcurrencyWhile:f=>f(),acceptWebSocket:s=>sockets.push(s)};const o=new OnlineRoom(ctx,{}),req=(path,body)=>new Request('https://internal'+path,{method:'POST',body:JSON.stringify(body)});
 const host=await(await o.fetch(req('/create',{name:'Host',gameId:game,code:'1234'}))).json(),guest=await(await o.fetch(req('/join',{name:'Guest'}))).json(),sock=id=>({events:[],deserializeAttachment(){return{id}},send(s){this.events.push(JSON.parse(s))},close(){}});
 const h=sock(host.id),v=sock(guest.id);sockets.push(h,v);
 for(const s of sockets)await o.webSocketMessage(s,JSON.stringify({type:'ready',ready:true}));await o.webSocketMessage(h,JSON.stringify({type:'bodojan-start'}));
 const g=o.room.bodojan,send=(s,action,extra)=>o.webSocketMessage(s,JSON.stringify({type:'bodojan-action',action,stamp:g.stamp,...extra}));
 for(const s of sockets){
  await send(s,'cv',{cv:'ichika',aka:true});
  const seq=s.events.length;await send(s,'cv',{cv:'ichika',aka:true,...(cap==='honorUnified'?{tsuuiisou:true}:{}),[cap]:true});
  assert(s.events.length>seq);assert.equal(s.events.at(-1).cvOnly,true);const persisted=await storage.get('room');assert(persisted.bodojan.players.find(p=>p.id===s.deserializeAttachment().id)[key]);
 }
 await send(h,'begin',{aka:true,...(cap==='honorUnified'?{tsuuiisou:true}:{}),[cap]:true});assert.equal(g.phase,'opening');assert.equal(g.scoreRules,cap==='honorUnified'?15:14);assert.equal(storage.alarm,g.deadline);
 for(const s of sockets){const view=s.events.at(-1).room.bodojan;assert.equal(view.scoreRules,cap==='honorUnified'?15:14);assert.equal(view.players.filter(p=>'hand'in p).length,1);if(game==='bodojan-dx')assert.equal(view.dxRules,2);}
});
