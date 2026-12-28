import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createBodojanDX as create,bodojanDXAction as action,bodojanDXView as view,advanceBodojanDX as advance,complete,waitTiles,roleScore,plusPaymentPlan,winds,doraNext,plusDeck,baseTile} from '../worker/src/bodojan-dx-engine.js';
import service,{OnlineRoom} from '../worker/src/index.js';
const fresh=(n=4)=>create(Array.from({length:n},(_,i)=>({id:'p'+i,name:'参加'+i})),'p0',1000);
const act=(g,i,a,extra={},now=g.phaseStart+1,connected=true)=>action(g,'p'+i,{stamp:g.stamp,action:a,...extra},now,connected);
const step=g=>{assert.notEqual(g.deadline,null);assert.equal(advance(g,g.deadline),true)};
const start=(n=4,settings={})=>{const g=fresh(n);assert(act(g,0,'settings',{settings:{...g.settings,seats:n,...settings}}));assert(act(g,0,'begin'));step(g);return g};
const allTiles=g=>g.wall.concat(g.deadWall,...g.players.map(p=>p.hand.concat(p.melds.flat(),p.river.filter(r=>!r.called).map(r=>r.t))));
function invariant(g){
 const live=allTiles(g);assert.equal(live.length,136);assert.equal(g.deadWall.length,14);
 for(let t=0;t<34;t++)assert.equal(live.filter(v=>baseTile(v)===t).length,4,'tile '+t);
 for(let t=34;t<=36;t++)assert.equal(live.filter(v=>v===t).length,1,'red '+t);
 assert.equal(g.players.reduce((a,p)=>a+p.score,0)+g.pot,g.players.length*25000);
}
test('11枚専用 setup, 10 distinct colors, strict defaults, 136/14, private red and indicator views',()=>{
 for(let n=2;n<=4;n++){
  const g=fresh(n);assert.equal(g.settings.requireYaku,true);assert.equal(g.settings.furiten,true);
  assert(!act(g,1,'settings',{settings:{...g.settings,seats:n}}));
  assert(!act(g,0,'settings',{settings:{...g.settings,seats:n,picks:[0,1,2,3,4,5,6,7,8,9]}}));
  assert(!act(g,0,'settings',{settings:{...g.settings,seats:n,picks:g.settings.picks.slice(0,7)}}));
  assert(act(g,0,'settings',{settings:{...g.settings,seats:n}}));
  assert(!act(g,1,'begin'));assert(!act(g,0,'begin',{},1001,false));assert(act(g,0,'begin',{wall:[0]}));
  invariant(g); assert.equal(g.wall.length,136-14-10*n-1);
  assert.equal(g.dora,doraNext(g.deadWall[0]));assert.equal(g.uraDora,doraNext(g.deadWall[1]));
  for(let i=0;i<n;i++){const v=view(g,'p'+i);assert.equal(v.tileTypes,34);assert.equal(v.dxRules,1);assert.equal(v.scoreRules,13);assert.equal(v.players.filter(p=>'hand'in p).length,1);assert.equal(v.akaTiles.players.filter(p=>'hand'in p).length,1);assert.deepEqual(v.akaTiles.players[i].hand,g.players[i].hand);assert.equal(v.doraIndicator,g.deadWall[0]);for(const key of ['wall','deadWall','uraIndicator','uraDora','offers'])assert(!(key in v));assert(!('drawnTile'in v.players[(i+1)%n]))}
  step(g);assert(!act(g,(g.turn+1)%n,'discard',{index:0,reach:false}));assert(!act(g,g.turn,'discard',{index:0,reach:false,stamp:g.stamp-1}));assert(view(g,'p'+g.turn).myClock);
 }
});
test('DX scoring parity with offline implementation: same hands, winds, han, payments and red groups',()=>{
 const html=readFileSync(new URL('../games/bodojan/dx/play.html',import.meta.url),'utf8');
 const start=html.indexOf('const TILE_TYPES=34'),end=html.indexOf('function lastWallNow()',start);
 const pay=html.slice(html.indexOf('function plusPaymentPlan('),html.indexOf('function resultData('));
 const ctx={S:null};runInNewContext(html.slice(start,end)+pay+';globalThis.api={roleScore,plusPaymentPlan,waitTiles,winds,doraNext,complete}',ctx);
 const norm=x=>JSON.parse(JSON.stringify(x));
 const shapes=[
 [[0,1,2,9,10,11,18,19,20,27,27],[]],
 [[2,3,34,11,12,35,20,21,36,1,1],[]],
 [[27,27,31,31,31,32,32,32,33,33,33],[]],
 [[13,13,13,22,22,22,4,4],[[27,27,27]]],
 [[4,5,6,13,14,15,27,27],[[0,1,2]]],
 [[0,0,0,8,8,8,9,9,9,17,17],[]],
 [[0,1,2,3,4,5,6,7,8,6,6],[]],
 [[1,2,3,4,5,6,7,8,0,18,18],[]],
 [[1,2,3,13,14],[[31,31,31],[32,32,32]]],
 ];
 let checks=0;
 for(const [full,melds] of shapes)for(const reach of [false,true])for(const tsumo of [false,true])for(const strict of [false,true])for(const lastWall of [false,true])for(const w of [{roundWind:27,seatWind:28},{roundWind:28,seatWind:28},{roundWind:29,seatWind:30}]){
  const p={melds,reach:reach&&!melds.length,ippatsu:reach&&!melds.length},extra={scoreRules:13,lastWall,winds:w,uraDora:27};
  const expected=norm(ctx.api.roleScore(p,full,tsumo,4,strict,extra)),got=roleScore(p,full,tsumo,4,strict,extra);assert.deepEqual(got,expected);checks++;
  if(got){for(const n of [2,3,4])for(const winner of [0,1]){const opts={base:got.total,basic:got.basic,han:got.han,n,winner,dealer:0,from:tsumo?null:1-winner,honba:2,dealerBonus:true,honbaBonus:true};assert.deepEqual(plusPaymentPlan(opts),norm(ctx.api.plusPaymentPlan(opts)))}}
 }
 assert.equal(checks,432);assert(!complete([1,1,2,2,3,3,4,4,5,5,6]));
 assert.equal(doraNext(8),0);assert.equal(doraNext(30),27);assert.equal(doraNext(33),31);assert.equal(doraNext(34),5);
});
const filler=[0,2,4,6,9,11,13,15,18,20];
function rig(g,from,t,hands){g.turn=from;g.phase='turn';g.phaseStart=10000;g.deadline=45000;g.wall=[30,29,28,26,25,24,23];g.players.forEach((p,i)=>{p.hand=hands[i]?.slice()||filler.slice();p.drawn=i===from?p.hand.at(-1):null;p.reach=false;p.ippatsu=false;p.melds=[];p.meldSources=[];p.river=[];p.furitenPassed=false;p.reserve=20000});assert(act(g,from,'discard',{index:g.players[from].hand.length-1,reach:false}));assert.equal(g.last.t,t);step(g)}
test('strict no-yaku closed ron denied; riichi, last wall and legal yaku ron accepted with wind context',()=>{
 const noYaku=[0,1,2,3,4,5,18,19,20,27]; // value pair does not itself grant yaku; 123/456 in one suit and 123 another.
 const g=start();g.dealer=1;rig(g,0,27,[[...filler,27],noYaku,filler,filler]);assert.notEqual(view(g,'p1').myOffer,'ron');
 const reached=start();reached.dealer=1;rig(reached,0,27,[[...filler,27],noYaku,filler,filler]);
 // force replay before the reaction adjudication, reached hand then has a legal ron.
 reached.phase='resolve';reached.deadline=12000;reached.players[1].reach=true;step(reached);assert.equal(view(reached,'p1').myOffer,'ron');
 assert(act(reached,1,'ron',{accept:true}));assert.equal(reached.phase,'result');assert(reached.results[0].roles.some(r=>r[0]==='リーチ'));assert.equal(typeof reached.results[0].han,'number');
 const final=start();final.dealer=1;rig(final,0,27,[[...filler,27],noYaku,filler,filler]);final.phase='resolve';final.deadline=12000;final.wall=[];step(final);assert.equal(view(final,'p1').myOffer,'ron');assert(act(final,1,'ron',{accept:true}));assert(final.results[0].roles.some(r=>r[0]==='河底'));
 const tsumo=start();tsumo.turn=0;tsumo.players[0].hand=[...noYaku,27];tsumo.players[0].drawn=27;assert(act(tsumo,0,'tsumo'));assert(tsumo.results[0].roles.some(r=>r[0]==='門前ツモ'));
 const dragonless=start();dragonless.turn=0;dragonless.players[0].melds=[[0,1,2]];dragonless.players[0].hand=[3,4,5,18,19,20,27,27];dragonless.players[0].drawn=27;assert(!act(dragonless,0,'tsumo'));assert.equal(dragonless.phase,'turn');

});
test('3 Pon calls, physical red ownership, source order and private board',()=>{
 const g=start();rig(g,0,34,[[...filler,34],[4,4,12,13,15,17,20,22,25,28],filler,filler]);assert.equal(g.phase,'pon');assert.equal(view(g,'p1').myOffer,'pon');assert(!act(g,2,'pon',{accept:true}));assert(act(g,1,'pon',{accept:true}));assert.equal(g.players[1].hand.length,8);assert(g.players[1].melds[0].includes(34));assert.equal(g.players[0].river[0].called,true);step(g);assert(act(g,1,'discard',{index:7,reach:false}));
 for(const [meld,t,h] of [[1,31,[31,31,6,9,11,13,17]],[2,32,[32,32,6,9]]]){
  g.turn=2;g.phase='turn';g.phaseStart+=1000;g.deadline=g.phaseStart+35000;g.players[2].hand=[...filler,t];g.players[2].drawn=t;g.players[1].hand=h;
  assert(act(g,2,'discard',{index:10,reach:false}));step(g);assert.equal(g.phase,'pon');assert(act(g,1,'pon',{accept:true}));assert.equal(g.players[1].melds.length,meld+1);step(g);assert.equal(g.turn,1);assert(act(g,1,'discard',{index:g.players[1].hand.length-1,reach:false}));
 }
 assert.equal(g.players[1].hand.length,1);assert.equal(g.players[1].meldSources.length,3);
});
test('ron priority, decline/timeout furiten, points conserved and result next/rematch guarded',()=>{
 for(const multi of [true,false]){
  const g=start(4,{multi,length:0});const waiting=[1,2,3,10,11,12,31,31,31,27];
  rig(g,0,27,[[...filler,27],waiting,[27,27,...filler.slice(0,8)],waiting]);
  assert.equal(g.phase,'ron');assert.equal(view(g,'p2').myOffer,null);assert(!act(g,2,'pon',{accept:true}));assert(act(g,1,'ron',{accept:true}));assert(act(g,3,'ron',{accept:true}));
  assert.equal(g.phase,'result');assert.equal(g.results.length,multi?2:1);assert.equal(g.results[0].i,3);assert.equal(g.players.reduce((a,p)=>a+p.score,0)+g.pot,100000);assert(!act(g,1,'rematch',{},g.resultReadyAt));assert(!act(g,0,'rematch',{},g.resultReadyAt-1));assert(act(g,0,'rematch',{},g.resultReadyAt));invariant(g);
 }
 const g=start(4,{limit:5});const waiting=[1,2,3,10,11,12,31,31,31,27];rig(g,0,27,[[...filler,27],waiting,[27,27,...filler.slice(0,8)],filler]);assert.equal(g.phase,'ron');step(g);assert(g.players[1].furitenPassed);assert.equal(g.players[1].reserve,0);assert.equal(g.phase,'pon');assert(act(g,2,'pon',{accept:true}));
});
test('CPU-filled 2/3/4-seat games all difficulties: physical tile and point invariants every phase',()=>{
 for(const n of [2,3,4])for(const cpuDifficulty of ['easy','normal','hard']){
  const g=fresh(2);assert(act(g,0,'settings',{settings:{...g.settings,seats:n,length:0,cpuDifficulty,limit:5}}));assert(act(g,0,'begin'));
  let loops=0;while(g.phase!=='result'&&loops++<1500){step(g);invariant(g)}
  assert.equal(g.phase,'result');assert(g.plan.finished);assert(act(g,0,'rematch',{},g.resultReadyAt));invariant(g);assert(g.players.every(p=>p.score===25000));
 }
});
class Store{constructor(){this.m=new Map();this.alarm=null}async get(k){return this.m.get(k)}async put(k,v){this.m.set(k,structuredClone(v))}async setAlarm(t){this.alarm=t}async deleteAll(){this.m.clear()}}
test('real room dispatcher DX isolated from 8-tile Plus, private socket responses and alarm persisted',async()=>{
 for(const [gameId,types,wall] of [['bodojan-dx',34,81],['bodojan-plus',25,69]]){
 const storage=new Store(),sockets=[],ctx={storage,getWebSockets:()=>sockets,blockConcurrencyWhile:f=>f(),acceptWebSocket:s=>sockets.push(s)};
 const object=new OnlineRoom(ctx,{}),req=(path,body)=>new Request('https://internal'+path,{method:'POST',body:JSON.stringify(body)});
 const a=await(await object.fetch(req('/create',{name:'Host',gameId,code:'1234'}))).json();assert.equal(a.room.maxPlayers,4);
 const b=await(await object.fetch(req('/join',{name:'Guest'}))).json(),sock=id=>({events:[],deserializeAttachment(){return {id}},send(s){this.events.push(JSON.parse(s))},close(){}});
 const host=sock(a.id),guest=sock(b.id);sockets.push(host,guest);
 for(const s of sockets)await object.webSocketMessage(s,JSON.stringify({type:'ready',ready:true}));
 await object.webSocketMessage(guest,JSON.stringify({type:'bodojan-start'}));assert(!object.room.bodojan);
 await object.webSocketMessage(host,JSON.stringify({type:'bodojan-start'}));const g=object.room.bodojan;assert.equal(g.phase,'setup');
 await object.webSocketMessage(host,JSON.stringify({type:'bodojan-action',action:'begin',stamp:g.stamp}));assert.equal(g.phase,'opening');assert.equal(storage.alarm,g.deadline);
 for(const s of sockets){const v=s.events.at(-1).room.bodojan;assert.equal(v.tileTypes,types);assert.equal(v.players.filter(p=>'hand'in p).length,1);assert.equal(v.wallCount,wall);}
 const restored=await storage.get('room');assert.equal(restored.bodojan.phase,'opening');assert.equal(restored.bodojan.deadWall?.length,gameId==='bodojan-dx'?14:undefined);
 }
 const health=await (await service.fetch(new Request('https://api.test/api/health'),{})).json();assert(health.bodojanDX);assert.equal(health.bodojanDXRules,1);assert.equal(health.bodojanDXCallRules,2);assert(health.bodojanPlus);assert.equal(health.bodojanPlusRules,13);
});
