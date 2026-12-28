import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBodojanPlus as create,bodojanPlusAction as action,bodojanPlusView as view,advanceBodojanPlus as advance,complete,waitTiles,roleScore} from '../worker/src/bodojan-plus-engine.js';
import service,{OnlineRoom} from '../worker/src/index.js';
const fresh=(n=4)=>create(Array.from({length:n},(_,i)=>({id:'p'+i,name:'参加'+i})),'p0',1000);
const act=(g,i,a,extra={},now=g.phaseStart+1,connected=true)=>action(g,'p'+i,{stamp:g.stamp,action:a,...extra},now,connected);
const step=g=>{assert.notEqual(g.deadline,null);assert.equal(advance(g,g.deadline),true)};
const start=(n=4,settings={})=>{const g=fresh(n);assert(act(g,0,'settings',{settings:{...g.settings,seats:n,...settings}}));assert(act(g,0,'begin'));step(g);return g};
test('Plus setup, 100 tiles, 8-tile opening, host controls and private views',()=>{
 for(let n=2;n<=4;n++){
  const g=fresh(n);assert.equal(g.players.length,4);
  assert(!act(g,1,'settings',{settings:{...g.settings,seats:n}}));
  assert(!act(g,0,'settings',{settings:{...g.settings,seats:n,picks:[0,1,2,3,4,5,5]}}));
  assert(act(g,0,'settings',{settings:{...g.settings,seats:n}}));assert.equal(g.players.length,n);
  assert(!act(g,1,'begin'));assert(!act(g,0,'begin',{},1001,false));assert(act(g,0,'begin',{wall:[0]}));
  const tiles=g.wall.concat([g.dora,g.uraDora],...g.players.map(p=>p.hand));assert.equal(tiles.length,100);
  for(let t=0;t<25;t++)assert.equal(tiles.filter(v=>v===t).length,4);
  assert.equal(g.players[g.dealer].hand.length,8);
  for(let i=0;i<n;i++){const v=view(g,'p'+i);assert.equal(v.players.filter(p=>'hand'in p).length,1);assert.deepEqual(v.players[i].hand,g.players[i].hand);assert(!('wall'in v));assert(!('offers'in v));assert(!('drawnTile'in v.players[(i+1)%n]));}
  step(g);assert(!act(g,(g.turn+1)%n,'discard',{index:0,reach:false}));assert(!act(g,g.turn,'discard',{index:0,reach:false,stamp:g.stamp-1}));assert(view(g,'p'+g.turn).myClock);
 }
});
const filler=[0,2,4,7,9,11,14];
function rig(g,from,t,hands){g.turn=from;g.phase='turn';g.phaseStart=10000;g.deadline=45000;g.wall=[20,19,18,17,16,15,14];g.players.forEach((p,i)=>{p.hand=hands[i]?.slice()||filler.slice();p.drawn=i===from?p.hand.at(-1):null;p.reach=false;p.ippatsu=false;p.melds=[];p.meldSources=[];p.river=[];p.furitenPassed=false;p.reserve=20000});assert(act(g,from,'discard',{index:g.players[from].hand.length-1,reach:false}));assert.equal(g.last.t,t);step(g)}
test('two Pon calls, direction and authoritative ownership, no hand shrink logic touches server',()=>{
 const g=start();rig(g,0,21,[[...filler,21],[21,21,0,1,5,7,9],filler,filler]);
 assert.equal(g.phase,'pon');assert.equal(view(g,'p1').myOffer,'pon');assert.equal(view(g,'p2').myOffer,null);
 assert(!act(g,2,'pon',{accept:true}));assert(act(g,1,'pon',{accept:true}));assert.equal(g.phase,'call');
 assert.deepEqual(g.players[1].melds,[[21,21,21]]);assert.deepEqual(g.players[1].meldSources,[0]);assert.equal(g.players[1].hand.length,5);assert.equal(g.players[0].river[0].called,true);
 assert.deepEqual(view(g,'p2').players[1].melds,[[21,21,21]]);assert(!('hand'in view(g,'p2').players[1]));
 step(g);assert.equal(g.turn,1);assert(act(g,1,'discard',{index:4,reach:false}));step(g);
 while(g.phase==='ron'||g.phase==='pon'){for(const o of g.offers.filter(o=>o.answer===null))act(g,o.i,g.phase,{accept:false});}
 while(g.phase==='draw')step(g);
 // A second legal call with the first group preserved.
 g.turn=2;g.phase='turn';g.phaseStart=20000;g.deadline=55000;g.players[2].hand=[...filler,22];g.players[2].drawn=22;g.players[1].hand=[22,22,7,8];
 assert(act(g,2,'discard',{index:7,reach:false}));step(g);assert.equal(g.phase,'pon');assert(act(g,1,'pon',{accept:true}));assert.equal(g.players[1].hand.length,2);assert.deepEqual(g.players[1].meldSources,[0,2]);assert.equal(g.players[1].melds.length,2);step(g);assert(act(g,1,'discard',{index:0,reach:false}));
});
test('Ron precedes Pon, double ron and head bump use seat order, all points conserved',()=>{
 for(const multi of [true,false]){
  const g=start(4,{multi});const waiting=[0,1,2,7,8,9,21];
  rig(g,0,21,[[...filler,21],waiting,[21,21,2,4,6,11,16],waiting]);
  assert.equal(g.phase,'ron');assert.equal(view(g,'p2').myOffer,null);
  assert(!act(g,2,'pon',{accept:true}));assert(act(g,1,'ron',{accept:true}));assert(act(g,3,'ron',{accept:true}));
  assert.equal(g.phase,'result');assert.equal(g.results.length,multi?2:1);assert.equal(g.results[0].i,3);assert.equal(g.players.reduce((a,p)=>a+p.score,0),100000);
  assert.equal(view(g,'p2').results.length,g.results.length);assert(!('hand'in view(g,'p2').players[1]));
  assert(!act(g,1,'next',{},g.resultReadyAt));assert(!act(g,0,'next',{},g.resultReadyAt-1));assert(act(g,0,'next',{},g.resultReadyAt));
 }
});
test('declined Ron sets furiten, timeouts charge reserve and pass, next Pon permitted',()=>{
 const g=start(4,{furiten:true,limit:5});const waiting=[0,1,2,7,8,9,21];
 rig(g,0,21,[[...filler,21],waiting,[21,21,2,4,6,11,16],filler]);assert.equal(g.phase,'ron');
 step(g);assert(g.players[1].furitenPassed);assert.equal(g.players[1].reserve,0);assert.equal(g.phase,'pon');assert(act(g,2,'pon',{accept:true}));assert.equal(g.phase,'call');
});
test('CPU-filled match advances to final, preserves tile counts and point total, rematch resets',()=>{
 for(const n of [2,3,4]){
  const g=fresh(2);assert(act(g,0,'settings',{settings:{...g.settings,seats:n,length:0,limit:5}}));assert(act(g,0,'begin'));
  let loops=0;while(g.phase!=='result'&&loops++<1000){step(g);const live=g.wall.concat([g.dora,g.uraDora],...g.players.map(p=>p.hand.concat(p.melds.flat(),p.river.filter(r=>!r.called).map(r=>r.t))));assert.equal(live.length,100);assert.equal(g.players.reduce((a,p)=>a+p.score,0)+g.pot,n*25000)}
  assert.equal(g.phase,'result');assert(g.plan.finished);assert(act(g,0,'rematch',{},g.resultReadyAt));assert.equal(g.players.every(p=>p.score===25000),true);
 }
});
class Store{constructor(){this.m=new Map();this.alarm=null}async get(k){return this.m.get(k)}async put(k,v){this.m.set(k,structuredClone(v))}async setAlarm(t){this.alarm=t}async deleteAll(){this.m.clear()}}
test('real room dispatcher selects isolated Plus engine; socket views and alarm private',async()=>{
 const storage=new Store(),sockets=[],ctx={storage,getWebSockets:()=>sockets,blockConcurrencyWhile:f=>f(),acceptWebSocket:s=>sockets.push(s)};
 const object=new OnlineRoom(ctx,{}),req=(path,body)=>new Request('https://internal'+path,{method:'POST',body:JSON.stringify(body)});
 const a=await(await object.fetch(req('/create',{name:'Host',gameId:'bodojan-plus',code:'1234'}))).json();assert.equal(a.room.maxPlayers,4);
 const b=await(await object.fetch(req('/join',{name:'Guest'}))).json();const sock=id=>({events:[],deserializeAttachment(){return {id}},send(s){this.events.push(JSON.parse(s))},close(){}});
 const host=sock(a.id),guest=sock(b.id);sockets.push(host,guest);
 for(const s of sockets)await object.webSocketMessage(s,JSON.stringify({type:'ready',ready:true}));
 await object.webSocketMessage(guest,JSON.stringify({type:'bodojan-start'}));assert(!object.room.bodojan);
 await object.webSocketMessage(host,JSON.stringify({type:'bodojan-start'}));assert.equal(object.room.bodojan.phase,'setup');
 const g=object.room.bodojan;await object.webSocketMessage(host,JSON.stringify({type:'bodojan-action',action:'begin',stamp:g.stamp}));assert.equal(g.phase,'opening');assert.equal(storage.alarm,g.deadline);
 for(const s of sockets){const v=s.events.at(-1).room.bodojan;assert.equal(v.players.filter(p=>'hand'in p).length,1);assert.equal(v.wallCount,100-2-7*4-1)}
 const health=await (await service.fetch(new Request('https://api.test/api/health'),{})).json();assert(health.bodojanPlus);assert.equal(health.bodojanPlusRules,13);assert.equal(health.version,51);assert.equal(health.bodojanLobbyObserver,true);assert.equal(health.bodojanPlusRoleRules,15);assert.equal(health.bodojanTempo,800);assert.equal(health.bodojanNegativeBust,true);
});

// Reference examples use the same tile IDs and winning-hand rules as the engine.
test('Plus reference tiles, roles and inventory match the authoritative rules',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const dir=new URL('../games/bodojan/plus/',import.meta.url);
 const {roleScore}=await import('../worker/src/bodojan-plus-engine.js');
 const ctx={window:{}};
 runInNewContext(readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+readFileSync(new URL('art.js',dir),'utf8')+readFileSync(new URL('reference.js',dir),'utf8'),ctx);
 const r=ctx.window.PlusReference,picks=[0,1,3,2,4,5,6];
 assert.equal(r.roles.length,26);
 for(const [name,points,desc,groups,tab] of r.roles){
  const tiles=groups.flat();assert.equal(tiles.length,8,name);assert(complete(tiles),name);
  if(name==='ピンフ'){const win=groups[0][2];tiles.splice(tiles.indexOf(win),1);tiles.push(win)}
  const scored=roleScore({melds:[],reach:['リーチ','一発','裏ドラ'].includes(name),ippatsu:name==='一発'},tiles,['門前ツモ','海底'].includes(name),name==='ドラ'?21:-1,false,{lastWall:['海底','河底'].includes(name),uraDora:name==='裏ドラ'?groups.at(-1)[0]:null,scoreRules:15});
  assert(scored.roles.some(([n,p])=>name==='赤ドラ'?n==='赤ドラ×2'&&p===1000:name==='ドラ'?n==='ドラ×2'&&p===1000:name==='裏ドラ'?n.startsWith('裏ドラ×')&&p>=500:n===name&&p===points),name);
  assert(r.roleList(picks,tab).includes(name));
 }
 const inventory=r.inventory(picks);
 assert(inventory.includes('全25種類・100枚'));assert.equal((inventory.match(/data-tile=/g)||[]).length,25);
 const full=r.inventory(picks,'all');assert.equal((full.match(/data-tile=/g)||[]).length,100);
 for(let t=0;t<25;t++)assert.equal((full.match(new RegExp('data-tile="'+t+'"','g'))||[]).length,[4,11,18].includes(t)?3:4);for(const t of [25,26,27])assert.equal((full.match(new RegExp('data-tile="'+t+'"','g'))||[]).length,1);
 const legacy=picks.slice(0,6);assert.match(r.inventory(legacy),/全24種類・96枚/);assert.equal((r.inventory(legacy,'all').match(/data-tile=/g)||[]).length,96);
 assert.equal((r.tile(21,picks).match(/pr-number/g)||[]).length,0);
 assert(r.tile(6,picks).includes('7'));
 for(const tab of ['play','roles','reach','points'])assert(r.rules(picks,tab).includes('role="tablist"'));
 const theme={tileColor:'gold',tilePattern:'dots',boardColor:'red',boardPattern:'grid'};
 assert.equal((r.themes(picks,theme).match(/aria-pressed="true"/g)||[]).length,4);
});

test('Plus automatic tile selection minimizes avatar overlap for every 2–4 person roster',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const dir=new URL('../games/bodojan/plus/',import.meta.url);
 const ctx={window:{}};
 const config=runInNewContext(readFileSync(new URL('art.js',dir),'utf8')+readFileSync(new URL('selection.js',dir),'utf8')+'\n;({PlusSelection,C})',ctx);
 const {PlusSelection:p,C}=config;
 const all=Array.from(p.avatars);let seed=831;
 const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32};
 let rosters=0;
 function check(roster,start){
  if(roster.length>=2){
   const occupied=new Set(roster),freeColors=new Set(all.filter(i=>!occupied.has(i)).map(i=>C[i]));
   const picks=p.randomPicks(roster,rng);
   assert(p.validPicks(picks));assert(p.isOptimal(picks,roster));
   assert.equal(picks.filter(i=>occupied.has(i)).length,Math.max(0,7-freeColors.size));rosters++;
  }
  if(roster.length<4)for(let i=start;i<all.length;i++)check([...roster,all[i]],i+1);
 }
 check([],0);assert.equal(rosters,4029);
 assert(p.validPicks([0,1,2,3,4,5,6])); // Manual selections can overlap every avatar.
 assert(!p.validPicks([0,1,2,3,4,6,7])); // Tile colors are still distinct.
 const results=new Set(Array.from({length:20},()=>p.randomPicks([0,1,2,3],rng).join(',')));
 assert(results.size>1);
});

test('human timeout after Pon defaults to a discard that keeps tenpai when available',()=>{
 const g=start(4,{limit:5});const p=g.players[0];
 g.phase='turn';g.turn=0;g.phaseStart=10000;g.deadline=35000;
 p.hand=[0,1,3,7,7];p.melds=[[21,21,21]];p.meldSources=[1];p.drawn=null;p.reach=false;
 assert.equal(waitTiles(p.hand.slice(0,-1),p.melds).length,0);
 assert(advance(g,g.deadline));
 assert.equal(g.phase,'resolve');assert.ok(waitTiles(p.hand,p.melds).length>0);
});

test('new character D has four copies, works in waits, Pon, dora and role points; legacy wall stays 96',async()=>{
 const {roleScore}=await import('../worker/src/bodojan-plus-engine.js');
 const win=[24,24,24,0,1,2,7,7];
 assert(complete(win));
 assert.deepEqual(waitTiles([0,1,2,24,24,24,7]),[7]);
 assert.deepEqual(waitTiles([0,1,2,7,8,9,24]),[24]);
 const score=roleScore({melds:[],reach:false},win,false,24);
 assert(score.roles.some(([n,v])=>n==='キャラ刻子'&&v===800));
 assert(score.roles.some(([n,v])=>n==='ドラ×3'&&v===1500));
 assert(score.roles.some(([n,v])=>n==='チャンタ'&&v===1000));assert.equal(score.total,4300);
 assert.equal(roleScore({melds:[],reach:false},win,false,24,false,{scoreRules:10}).total,2700);
 const g=start();rig(g,0,24,[[...filler,24],[24,24,0,1,5,7,9],filler,filler]);
 assert.equal(view(g,'p1').myOffer,'pon');assert(act(g,1,'pon',{accept:true}));
 assert.deepEqual(g.players[1].melds,[[24,24,24]]);
 assert.equal(view(g,'p1').tileTypes,25);
 const old=fresh();old.settings.picks=old.settings.picks.slice(0,6);
 assert(act(old,0,'begin'));assert.equal(view(old,'p0').tileTypes,24);
 assert.equal(old.wall.concat([old.dora,old.uraDora],...old.players.map(p=>p.hand)).length,96);
 assert(old.wall.concat([old.dora,old.uraDora],...old.players.map(p=>p.hand)).every(t=>t<24));
 assert.deepEqual(waitTiles([0,1,2,7,8,9,24],[],24),[]);
 const latest=fresh();assert(!act(latest,0,'settings',{settings:{...latest.settings,picks:latest.settings.picks.slice(0,6)}}));
});
test('old six manual selections keep their six choices and add an unused color, preferring non-players',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const dir=new URL('../games/bodojan/plus/',import.meta.url);
 const {PlusSelection:p,C}=runInNewContext(readFileSync(new URL('art.js',dir),'utf8')+readFileSync(new URL('selection.js',dir),'utf8')+';({PlusSelection,C})',{});
 const old=[0,1,2,3,4,5],extended=p.expandPicks(old,[6,7,8,9],()=>0);
 assert.deepEqual(Array.from(extended.slice(0,6)),old);
 assert(p.validPicks(extended));assert.equal(new Set(extended.map(i=>C[i])).size,7);
 assert(![6,7,8,9].includes(extended[6]));
});

test('optional open-yaku mode rejects shape-only ron and tsumo, even with dora, but permits real yaku',async()=>{
 const {roleScore}=await import('../worker/src/bodojan-plus-engine.js');
 const melds=[[2,2,2]],hand=[8,9,15,15],p={melds,reach:false};
 assert.deepEqual(waitTiles(hand,melds),[7,10]);
 assert.deepEqual(waitTiles(hand,melds,25,true),[10]);
 assert(complete([...hand,7],melds));assert(!complete([...hand,7],melds,true));
 assert.equal(roleScore(p,[...hand,7],true,15,true),null);
 assert(roleScore(p,[...hand,7],true,15,false).roles.some(([n])=>n==='ドラ×2'));
 assert(roleScore(p,[...hand,10],false,15,true).roles.some(([n])=>n==='タンヤオ(中の数字)'));
 assert(complete([0,1,2,7,8,9,21,21],[],true),'closed hands retain the introductory rule');
 assert(complete([7,8,9,14,14],[[21,21,21]],true),'character Pon guarantees a role');
 assert(complete([7,7],[[2,2,2],[9,9,9]],true),'two Pon groups guarantee トイトイ');
 for(const requireYaku of [false,true]){
  const g=start(4,{requireYaku});g.turn=0;g.phase='turn';g.phaseStart=10000;g.deadline=45000;g.dora=15;
  g.players[0].melds=melds;g.players[0].meldSources=[1];g.players[0].hand=[...hand,7];g.players[0].drawn=7;
  assert.equal(act(g,0,'tsumo'),!requireYaku);
  if(requireYaku){assert.equal(g.phase,'turn');g.players[0].hand=[...hand,10];g.players[0].drawn=10;assert(act(g,0,'tsumo'));assert.equal(g.phase,'result');assert(g.results[0].roles.some(([n])=>n==='タンヤオ(中の数字)'))}
  for(const t of [7,10]){
   const r=start(4,{requireYaku});
   r.turn=0;r.phase='turn';r.phaseStart=10000;r.deadline=45000;r.players.forEach((p,i)=>{p.hand=i===0?[...filler,t]:i===1?hand.slice():filler.slice();p.drawn=i===0?t:null;p.reach=false;p.melds=i===1?melds.map(x=>x.slice()):[];p.meldSources=i===1?[2]:[];p.river=[];p.furitenPassed=false;p.reserve=20000});
   assert(act(r,0,'discard',{index:7,reach:false}));step(r);
   const allowed=!requireYaku||t===10;assert.equal(view(r,'p1').myOffer,allowed?'ron':null);if(allowed)assert(act(r,1,'ron',{accept:true}));else assert(!act(r,1,'ron',{accept:true}));
  }
 }
});
test('open-yaku preference defaults off, validates host-only updates and preserves active/legacy settings',()=>{
 const g=fresh();assert.equal(view(g,'p0').settings.requireYaku,false);
 assert(!act(g,1,'settings',{settings:{...g.settings,requireYaku:true}}));
 assert(!act(g,0,'settings',{settings:{...g.settings,requireYaku:'true'}}));
 assert(act(g,0,'settings',{settings:{...g.settings,requireYaku:true}}));
 assert.equal(view(g,'p1').settings.requireYaku,true);
 const legacy={...g.settings};delete legacy.requireYaku;
 assert(act(g,0,'settings',{settings:legacy}));assert.equal(g.settings.requireYaku,true);
 assert(act(g,0,'begin'));assert(!act(g,0,'settings',{settings:{...g.settings,requireYaku:false}}));
 delete g.settings.requireYaku;assert.equal(view(g,'p0').settings.requireYaku,false);
});
test('strict CPU-filled matches preserve tiles and scores and never settle a roleless open win',()=>{
 for(let k=0;k<15;k++){
  const n=2+k%3,g=fresh(2);assert(act(g,0,'settings',{settings:{...g.settings,seats:n,length:0,limit:5,requireYaku:true}}));assert(act(g,0,'begin'));
  let loops=0;while(g.phase!=='result'&&loops++<1200){step(g);const live=g.wall.concat([g.dora,g.uraDora],...g.players.map(p=>p.hand.concat(p.melds.flat(),p.river.filter(r=>!r.called).map(r=>r.t))));assert.equal(live.length,100);assert.equal(g.players.reduce((a,p)=>a+p.score,0)+g.pot,n*25000)}
  assert.equal(g.phase,'result');for(const win of g.results)if(g.players[win.i].melds.length)assert(win.roles.some(([name])=>name!=='基本の和了'&&!name.startsWith('ドラ')));
 }
});

test('new shape roles, strict wait and context-only bonuses',()=>{
 const mixed=[0,0,0,1,2,3,21,21],twin=[0,1,2,0,1,2,21,21];
 const role=(r,n,v)=>assert(r?.roles.some(([name,p])=>name===n&&p===v),n);
 role(roleScore({melds:[],reach:false},mixed,false,null),'ホンイツ',1500);
 role(roleScore({melds:[],reach:false},twin,false,null),'イーペーコー',2000);
 const openSeq=roleScore({melds:[[0,1,2]],reach:false},[0,1,2,21,21],false,null);
 assert(!openSeq.roles.some(([n])=>n==='イーペーコー'));
 assert.deepEqual(waitTiles([1,2,3,21],[[0,0,0]],25,true),[21]);
 const strict={melds:[[2,2,2]],reach:false},shape=[7,8,9,15,15];
 role(roleScore(strict,shape,true,15,true,{lastWall:true}),'海底',1000);
 role(roleScore(strict,shape,false,15,true,{lastWall:true}),'河底',1000);
 assert.equal(roleScore(strict,shape,false,15,true,{uraDora:15}),null);
 const closed={melds:[],reach:true,ippatsu:true},score=roleScore(closed,twin,false,null,false,{uraDora:21});
 role(score,'一発',500);role(score,'裏ドラ×2',1000);
 assert(!roleScore({...closed,reach:false},twin,false,null,false,{uraDora:21}).roles.some(([n])=>n==='一発'||n.startsWith('裏ドラ')));
});
test('last wall permits strict no-role ron and tsumo, but no last tile Pon',()=>{
 for(const tsumo of [false,true]){
  const g=start(4,{requireYaku:true});g.wall=[];g.turn=0;g.phase='turn';g.phaseStart=10000;g.deadline=45000;
  const p=g.players[tsumo?0:1];p.melds=[[2,2,2]];p.meldSources=[2];p.hand=tsumo?[8,9,15,15,7]:[8,9,15,15];p.drawn=tsumo?7:null;
  if(tsumo){assert(act(g,0,'tsumo'));assert(g.results[0].roles.some(([n])=>n==='海底'))}
  else {g.players[0].hand=[...filler,7];g.players[0].drawn=7;g.players[2].hand=[7,7,1,2,4,6,10];g.players[3].hand=filler.slice();assert(act(g,0,'discard',{index:7,reach:false}));step(g);assert.equal(view(g,'p1').myOffer,'ron');assert(act(g,1,'ron',{accept:true}));assert(g.results[0].roles.some(([n])=>n==='河底'))}
 }
 const g=start();g.wall=[];g.turn=0;g.phase='turn';g.phaseStart=10000;g.deadline=45000;
 g.players.forEach(p=>{p.hand=filler.slice();p.melds=[];p.drawn=null});g.players[0].hand.push(21);g.players[0].drawn=21;
 g.players[1].hand=[21,21,0,2,4,7,9];assert(act(g,0,'discard',{index:7,reach:false}));step(g);assert.equal(g.phase,'result');
});
test('ippatsu and reserved ura lifecycle; old rooms safely omit hidden indicator',()=>{
 const g=start();g.turn=0;g.phase='turn';g.phaseStart=10000;g.deadline=45000;g.wall=[1,2,3,4,5,6];g.uraDora=21;
 g.players.forEach(p=>{p.hand=filler.slice();p.melds=[];p.reach=false;p.ippatsu=false;p.drawn=null});
 const p=g.players[0];p.hand=[0,1,2,7,8,9,21,20];p.drawn=20;
 assert(act(g,0,'discard',{index:7,reach:true}));assert(p.ippatsu);assert(view(g,'p1').players[0].ippatsu);
 assert(!('uraDora' in view(g,'p1')));assert.equal(view(g,'p1').results.length,0);
 g.players[1].hand=[20,20,0,2,4,6,10];step(g);assert.equal(g.phase,'pon');assert(act(g,1,'pon',{accept:true}));assert(g.players.every(q=>!q.ippatsu));
 for(const legacy of [false,true]){
  const r=start();r.turn=0;r.phase='turn';r.phaseStart=10000;r.deadline=45000;r.uraDora=21;if(legacy)delete r.uraDora;
  const q=r.players[0];q.hand=[0,1,2,7,8,9,21,21];q.drawn=21;q.reach=true;q.ippatsu=true;
  assert(act(r,0,'tsumo'));assert(r.results[0].roles.some(([n])=>n==='一発'));assert.equal('uraDora' in view(r,'p1').results[0],!legacy);
 }
 const r=start();r.turn=0;r.phase='turn';r.phaseStart=10000;r.deadline=45000;const q=r.players[0];q.hand=[0,1,2,7,8,9,21,20];q.drawn=20;q.reach=true;q.ippatsu=true;
 assert(act(r,0,'discard',{index:7,reach:false}));assert(!q.ippatsu);
});

test('partial Juri voice is selectable, shared in Plus views, and not randomly assigned to CPUs yet',()=>{
 const g=fresh(2);assert(act(g,0,'cv',{cv:'juri'}));assert(act(g,0,'begin'));
 assert.equal(view(g,'p1').players[0].cv,'juri');assert(g.players.filter(p=>p.cpu).every(p=>p.cv!=='juri'));
});

test('Plus host settings validate CPU difficulty and independent bonuses, retain defaults for legacy clients and synchronize guests',()=>{
 const g=fresh(2),initial=view(g,'p0').settings;
 assert.deepEqual([initial.cpuDifficulty,initial.dealerBonus,initial.honbaBonus],['normal',true,true]);
 for(const field of [{cpuDifficulty:'expert'},{cpuDifficulty:1},{dealerBonus:1},{honbaBonus:'true'}])
  assert(!act(g,0,'settings',{settings:{...g.settings,...field}}));
 assert(!act(g,1,'settings',{settings:{...g.settings,cpuDifficulty:'hard',dealerBonus:true,honbaBonus:true}}));
 for(const [cpuDifficulty,dealerBonus,honbaBonus] of [['easy',false,false],['easy',true,false],['hard',false,true],['normal',true,true]]){
  assert(act(g,0,'settings',{settings:{...g.settings,cpuDifficulty,dealerBonus,honbaBonus}}));
  const s=view(g,'p1').settings;assert.deepEqual([s.cpuDifficulty,s.dealerBonus,s.honbaBonus],[cpuDifficulty,dealerBonus,honbaBonus]);
 }
 const legacy={...g.settings};for(const k of ['cpuDifficulty','dealerBonus','honbaBonus'])delete legacy[k];
 assert(act(g,0,'settings',{settings:legacy}));assert.deepEqual([g.settings.cpuDifficulty,g.settings.dealerBonus,g.settings.honbaBonus],['normal',true,true]);
 assert(act(g,0,'begin'));assert(!act(g,0,'settings',{settings:{...g.settings,cpuDifficulty:'easy'}}));
 for(const k of ['cpuDifficulty','dealerBonus','honbaBonus'])delete g.settings[k];
 const old=view(g,'p1').settings;assert.deepEqual([old.cpuDifficulty,old.dealerBonus,old.honbaBonus],['normal',false,false]);
});

test('rare Plus yaku pay 2,000 in new matches; existing rules 5 and 7 retain their scoring',()=>{
 const rare=[['二色同刻',[1,1,1,8,8,8,21,21]],['イーペーコー',[1,2,3,1,2,3,21,21]]];
 for(const [name,hand] of rare)for(const rules of [5,7,8]){
  const g=start(2,{dealerBonus:false,honbaBonus:false});
  if(rules===5)delete g.scoreRules;else g.scoreRules=rules;
  g.phase='turn';g.turn=0;g.players[0].hand=hand.slice();g.players[0].drawn=hand.at(-1);g.players[0].reach=false;g.players[0].melds=[];g.dora=20;g.uraDora=null;
  assert.equal(view(g,'p0').scoreRules,rules);
  const sc=roleScore(g.players[0],hand,true,g.dora,false,{scoreRules:rules});
  assert(sc.roles.some(([n,points])=>n===name&&points===(rules===5?1000:rules===7?1500:2000)));
  assert(act(g,0,'tsumo'));
  assert.equal(g.results[0].roles.find(([n])=>n===name)[1],rules===5?1000:rules===7?1500:2000);
  assert.equal(g.players.reduce((sum,p)=>sum+p.score,0)+g.pot,50000);
 }
});

test('Plus-only and shared animal avatars are selectable, distinct colors, and preserve the 100-tile rules',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const dir=new URL('../games/bodojan/plus/',import.meta.url);
 const ls=new Map([['bodojan.avatar','3']]),ctx={window:{},localStorage:{getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,v),removeItem:k=>ls.delete(k)}};
 const {PlusSelection:p,C,NAMES,ART,isPlusHead}=runInNewContext(readFileSync(new URL('art.js',dir),'utf8')+readFileSync(new URL('selection.js',dir),'utf8')+';({PlusSelection,C,NAMES,ART,isPlusHead})',ctx);
 assert.equal(p.avatars.length,18);assert(!p.validAvatar(14));assert(p.validAvatar(15));assert(p.validAvatar(16));
 assert.equal(NAMES[15],'きほ');assert.equal(NAMES[16],'いちか');assert(isPlusHead(15)&&isPlusHead(16));assert.notEqual(C[15],C[16]);
 assert.equal(p.readOwnAvatar(),3);p.saveOwnAvatar(15);assert.equal(p.readOwnAvatar(),15);assert.equal(ls.get('bodojan.avatar'),'3');p.saveOwnAvatar(16);assert.equal(p.readOwnAvatar(),16);p.saveOwnAvatar(1);assert.equal(ls.get('bodojan.avatar'),'1');assert(!ls.has('bodojan.plus.avatar'));
 assert.equal(NAMES[17],'からっぴぃ');assert.equal(NAMES[18],'コア');
 assert(p.validAvatar(17)&&p.validAvatar(18)&&isPlusHead(17)&&isPlusHead(18));assert.notEqual(C[17],C[18]);
 assert.match(ART[17],/karage.webp$/);assert.match(ART[18],/core.webp$/);
 p.saveOwnAvatar(18);assert.equal(p.readOwnAvatar(),18);assert.equal(ls.get('bodojan.avatar'),'18');assert(!ls.has('bodojan.plus.avatar'));
 p.saveOwnAvatar(17);assert.equal(p.readOwnAvatar(),17);assert.equal(ls.get('bodojan.avatar'),'17');
 let r=13,seen=new Set();const rng=()=>((r=(Math.imul(r,1664525)+1013904223)>>>0)/2**32);
 for(let i=0;i<200;i++){const ids=p.randomPicks([0,1,2,3],rng);assert(p.validPicks(ids));ids.forEach(n=>seen.add(n));}
 assert(seen.has(17)&&seen.has(18));
 const g=fresh(2),picks=[17,0,1,18,2,3,4];
 assert(g.players.every(p=>p.avatar<17));
 assert(act(g,0,'avatar',{avatar:15}));assert(!act(g,1,'avatar',{avatar:15}));assert(act(g,1,'avatar',{avatar:16}));assert(!act(g,0,'avatar',{avatar:14}));assert(act(g,0,'avatar',{avatar:17}));assert(!act(g,1,'avatar',{avatar:17}));assert(act(g,1,'avatar',{avatar:18}));
 assert(p.validPicks(picks));assert(act(g,0,'settings',{settings:{...g.settings,picks,seats:2}}));assert.deepEqual(view(g,'p1').settings.picks,picks);
 assert(act(g,0,'begin'));assert.equal(view(g,'p1').tileTypes,25);assert.equal(g.wall.concat([g.dora,g.uraDora],...g.players.map(q=>q.hand)).length,100);
 runInNewContext(readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+readFileSync(new URL('reference.js',dir),'utf8'),ctx);
 assert.match(ctx.window.PlusReference.tile(0,picks),/pr-head/);assert.match(ctx.window.PlusReference.tile(0,picks),/からっぴぃ/);assert.match(ctx.window.PlusReference.tile(21,picks),/pr-honor pr-head/);assert.match(ctx.window.PlusReference.tile(21,picks),/コア/);assert.match(ctx.window.PlusReference.inventory(picks),/全25種類・100枚/);
});

test('Plus new matches continue at zero and stop below zero, legacy matches keep zero bust',()=>{
 for(const [points,legacyBust,expected] of [[0,false,false],[-100,false,true],[0,true,true]]){
  const g=start();g.round=0;g.dealer=g.turn=0;g.wall=[];g.players[1].score=points;if(legacyBust)delete g.negativeBust;
  for(let i=0;i<4;i++)Object.assign(g.players[i],{hand:filler.slice(),melds:[],river:[],reach:false,drawn:null});
  g.players[0].hand.push(23);g.players[0].drawn=23;
  assert(act(g,0,'discard',{index:7,reach:false}));step(g);
  assert.equal(g.phase,'result');assert.equal(g.plan.finished,expected);assert.equal(g.plan.finishReason,expected?'bust':'');
  assert.equal(view(g,'p0').negativeBust,!legacyBust);
 }
});

test('normal no-call online Plus discard reaches the next draw at 800ms',()=>{
 const g=start();g.turn=0;g.wall=[1,2,3,4,5,6];g.players.forEach(p=>Object.assign(p,{hand:[0,2,4,7,9,11,14],reach:false,melds:[],river:[],drawn:null}));
 g.players[0].hand.push(24);g.players[0].drawn=24;
 const at=g.phaseStart+1;assert(act(g,0,'discard',{index:7,reach:false},at));assert.equal(g.phase,'resolve');
 step(g);assert.equal(g.phase,'draw');assert.equal(g.deadline-at,800);
});

test('Plus animal CPU avatars are valid, unique, and old-only rooms keep the legacy automatic pool',()=>{
 for(let i=0;i<20;i++){
  const g=fresh(2);assert(g.players.every(p=>p.avatar<17));assert(act(g,0,'settings',{settings:{...g.settings,seats:2}}));assert(act(g,0,'settings',{settings:{...g.settings,seats:4}}));assert(g.players.every(p=>p.avatar<17));
  assert(act(g,0,'cpu-avatar',{cpuId:g.players[2].id,avatar:17}));assert(act(g,0,'cpu-avatar',{cpuId:g.players[3].id,avatar:18}));
  assert.equal(g.players[2].avatar,17);assert.equal(g.players[3].avatar,18);assert(!act(g,1,'cpu-avatar',{cpuId:g.players[2].id,avatar:5}));
  assert(act(g,0,'settings',{settings:{...g.settings,picks:[17,18,0,1,2,3,4]}}));
  assert(!act(g,0,'settings',{settings:{...g.settings,picks:[17,17,0,1,2,3,4]}}));
  assert(act(g,0,'begin'));assert.equal(view(g,'p1').tileTypes,25);
  assert.equal(g.wall.concat([g.dora,g.uraDora],...g.players.map(q=>q.hand)).length,100);
 }
});
