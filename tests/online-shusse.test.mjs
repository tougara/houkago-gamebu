import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import service,{OnlineRoom} from '../worker/src/index.js';
class Storage{
 constructor(){this.map=new Map();this.alarmTime=0}
 async get(k){return this.map.get(k)}
 async put(k,v){this.map.set(k,structuredClone(v))}
 async setAlarm(t){this.alarmTime=t}
 async deleteAll(){this.map.clear()}
 async deleteAlarm(){this.alarmTime=0}
}
class Stub{
 constructor(){
  this.sockets=[];this.storage=new Storage();
  const ctx={storage:this.storage,getWebSockets:()=>this.sockets,blockConcurrencyWhile:fn=>fn(),acceptWebSocket:ws=>this.sockets.push(ws)};
  this.obj=new OnlineRoom(ctx,{});
 }
 fetch(r){return this.obj.fetch(r)}
}
const req=(path,body)=>new Request('https://internal'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const sock=id=>({id,events:[],deserializeAttachment(){return{id}},send(s){this.events.push(JSON.parse(s))},close(code){this.code=code}});
const create=async(n=2)=>{
 const st=new Stub(),members=[];
 members.push(await (await st.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId:'shusse-race'}))).json());
 for(let i=1;i<n;i++)members.push(await (await st.fetch(req('/join',{name:'Player'+i}))).json());
 const sockets=members.map(m=>sock(m.id));st.sockets.push(...sockets);
 for(const socket of sockets)await st.obj.webSocketMessage(socket,JSON.stringify({type:'ready',ready:true}));
 return {st,members,sockets};
};
const send=async(st,socket,command)=>st.obj.webSocketMessage(socket,JSON.stringify(command));
test('new draft game is host-start-only and requires all-ready 2..6 players',async()=>{
 const {st,members,sockets}=await create();
 assert.equal(st.obj.snapshot().allReady,true);
 await send(st,sockets[1],{type:'rise-start'});assert.equal(st.obj.room.rise,undefined);
 await send(st,sockets[0],{type:'rise-start'});
 assert.equal(st.obj.snapshot().phase,'rise');
 assert.equal(st.obj.snapshot().rise.stage,'setup');
 assert.equal(st.obj.snapshot().rise.market.landmark.length,5);
 assert.deepEqual(st.obj.snapshot().rise.players.map(p=>p.points),[5,5]);
 assert.equal(st.obj.snapshot().maxPlayers,6);
 assert.equal((await st.fetch(req('/join',{name:'late'}))).status,409);
 assert.ok(!JSON.stringify(st.obj.snapshot()).includes('tokenHash'));
 assert.ok(!JSON.stringify(st.obj.snapshot()).includes(members[0].token));
});
test('server enforces alternating initial draft, buy only visible cards, correct player, and broadcast',async()=>{
 const {st,sockets}=await create();
 const [a,b]=sockets;await send(st,a,{type:'rise-start'});
 let state=st.obj.snapshot().rise;
 const first=state.market.low.find(x=>state.cards.find(c=>c.id===x.id).cost<=5);
 assert.ok(first);
 await send(st,b,{type:'rise-action',action:{type:'buy',cardId:first.id}});
 assert.equal(st.obj.room.rise.setupTurn,0);
 await send(st,a,{type:'rise-action',action:{type:'buy',cardId:state.market.landmark[0].id}});
 assert.equal(st.obj.room.rise.setupTurn,0,'cannot buy a promotion in draft');
 await send(st,a,{type:'rise-action',action:{type:'buy',cardId:first.id}});
 assert.equal(st.obj.room.rise.setupTurn,1);
 assert.equal(st.obj.room.rise.players[0].cards.length,1);
 await send(st,a,{type:'rise-action',action:{type:'pass'}});
 assert.equal(st.obj.room.rise.setupTurn,1);
 for(let n=1;n<6;n++){
  const next=st.obj.room.rise.players[st.obj.room.rise.turnIndex];
  await send(st,sockets.find(s=>s.id===next.id),{type:'rise-action',action:{type:'pass'}});
 }
 assert.equal(st.obj.room.rise.stage,'roll');
 assert.equal(st.obj.room.rise.turnIndex,0);
 await send(st,b,{type:'rise-action',action:{type:'roll',dice:2}});
 assert.equal(st.obj.room.rise.stage,'roll');
 await send(st,a,{type:'rise-action',action:{type:'roll',dice:1}});
 assert.equal(st.obj.room.rise.stage,'shop');
 assert.ok(st.obj.room.rise.roll.total>=1&&st.obj.room.rise.roll.total<=6);
 await send(st,b,{type:'rise-action',action:{type:'pass'}});
 assert.equal(st.obj.room.rise.turnIndex,0);
 await send(st,a,{type:'rise-action',action:{type:'pass'}});
 assert.equal(st.obj.room.rise.turnIndex,1);
 assert.ok(b.events.some(e=>e.type==='room'&&e.room.rise?.stage==='roll'));
 assert.equal(st.obj.room.rise.players[0].rank,0);
 assert.ok(!('decks' in st.obj.snapshot().rise),'hidden shuffled cards never sent over WebSocket');
});
test('6-player cap, host stop and safety on player departure preserve existing lobby',async()=>{
 const {st,sockets}=await create(6);
 assert.equal((await st.fetch(req('/join',{name:'TooMany'}))).status,409);
 await send(st,sockets[0],{type:'rise-start'});
 assert.equal(st.obj.room.rise.stage,'setup');
 await send(st,sockets[0],{type:'room-stop'});
 assert.equal(st.obj.room.rise,null);
 assert.equal(st.obj.snapshot().phase,'lobby');
 assert.equal(st.obj.room.members.every(p=>!p.ready),true);
 const next=await create();
 await send(next.st,next.sockets[0],{type:'rise-start'});
 await next.st.obj.removeMember(next.sockets[1].id);
 assert.equal(next.st.obj.room.rise,null);
 assert.equal(next.st.obj.snapshot().phase,'lobby');
});
test('HTTP health advertises new worker version; existing URLs and game catalog remain independent',async()=>{
 const origin='https://houkago-gamebu.pages.dev';
 const rsp=await service.fetch(new Request('https://api.test/api/health',{headers:{Origin:origin}}),{ALLOWED_ORIGIN:origin});
 const data=await rsp.json();assert.ok(data.version>=12);assert.match(data.mode,/rise/);
 const list=readFileSync(new URL('../games/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(list,/shusse-race/);
 const html=readFileSync(new URL('../online/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/value="shusse-race"|href="\.\/shusse-race\//);
 const lobby=readFileSync(new URL('../online/lobby.js',import.meta.url),'utf8');
 assert.match(lobby,/const draftEntry=preferred==='shusse-race'/);
 assert.match(lobby,/key==='shusse-race'&&!draftEntry/);
 const game=readFileSync(new URL('../online/shusse-race/game.js',import.meta.url),'utf8');
 assert.match(game,/WebSocket/);
 for(const path of ['../online/shusse-race/game.js','../games/shusse-race/engine.js'])
  execFileSync(process.execPath,['--check',new URL(path,import.meta.url).pathname]);
});

