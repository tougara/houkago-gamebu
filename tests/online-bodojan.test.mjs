import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {BODO_ID,createBodojan,bodojanAction,bodojanView,advanceBodojan,cpuChoice,secondaryRoleIds,deck,evaluate,waits,sortHand,isFuriten,ronWin,endRoundPlan,winPayments,winAmount,DORA_TILES,doraCount,doraPayout,POINT_TABLE,START_POINTS,RIICHI_POINTS} from '../worker/src/bodojan-engine.js';
import {OnlineRoom} from '../worker/src/index.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const fresh=(n=4)=>createBodojan(Array.from({length:n},(_,i)=>({id:'p'+i,name:'人'+i})),'p0',1000);
const fixture=(n=4)=>{const g=fresh(n);g.players=g.players.filter(p=>!p.cpu);g.settings.seats=n;delete g.scoreVersion;g.players.forEach(p=>p.score=1000);return g};
const act=(g,i,action,extra={},now=g.phaseStart+1,connected=true)=>bodojanAction(g,'p'+i,{stamp:g.stamp,action,...extra},now,connected);
const step=g=>{assert.ok(g.deadline!==null);assert.equal(advanceBodojan(g,g.deadline),true)};
const waiting=[0,0,0,1,1,1,2,2];

test('2–4 people, unique avatar, host-only settings, private opening; no client may supply a wall',()=>{
 for(const n of [2,3,4]){
  const g=fixture(n);
  assert.equal(act(g,1,'avatar',{avatar:0}),false);
  assert.equal(act(g,1,'avatar',{avatar:14}),true);
  assert.equal(act(g,1,'settings',{settings:{length:2,multi:true,limit:5}}),false);
  assert.equal(act(g,0,'settings',{settings:{length:2,multi:false,limit:5}}),true);
  assert.equal(act(g,0,'settings',{settings:{length:4,multi:false,limit:5}}),false);
  assert.equal(act(g,1,'begin'),false);
  assert.equal(act(g,0,'begin',{},1001,false),false);
  assert.equal(act(g,0,'begin',{wall:[14,14]}),true);
  assert.equal(g.phase,'opening');assert.equal(g.wall.length,79-n*8-1);
  assert.deepEqual(g.wall.concat(...g.players.map(p=>p.h)).sort((a,b)=>a-b),deck().sort((a,b)=>a-b));
  for(let i=0;i<n;i++){
   const view=bodojanView(g,'p'+i);
   assert.equal(view.players.filter(p=>p.hand).length,1);
   assert.deepEqual(view.players[i].hand,g.players[i].h);
   assert.equal(view.players.reduce((s,p)=>s+p.count,0),n*8+1);
   assert.ok(!('wall' in view)&&!('ron' in view)&&!('hostId' in view));
   assert.ok(!view.players.some(p=>'reserve' in p));
   assert.equal(act(g,i,'discard',{index:0,reach:false}),false);
  }
  const original=g.players.map(p=>p.h.slice());step(g);
  assert.equal(g.phase,'turn');assert.deepEqual(g.players.map(p=>p.h),original.map(h=>sortHand(h.slice(0,8)).concat(h.slice(8))));
  assert.equal(g.deadline-g.phaseStart,25000);
  assert.ok(bodojanView(g,'p'+g.turn).myClock);
  assert.equal(bodojanView(g,'p'+((g.turn+1)%n)).myClock,null);
  assert.equal(act(g,(g.turn+1)%n,'discard',{index:8,reach:false}),false);
  assert.equal(act(g,g.turn,'discard',{index:8,reach:false,stamp:g.stamp-1}),false);
 }
});
test('server validates riichi, waits, timeouts, reserve deductions and stale actions',()=>{
 const g=fixture();assert.ok(act(g,0,'settings',{settings:{...g.settings,limit:15}}));act(g,0,'begin');step(g);g.turn=g.dealer=0;
 for(const p of g.players.slice(1)){p.h=p.h.slice(0,8);p.drawn=false}
 g.players[0].h=waiting.concat(8);g.players[0].drawn=true;
 const start=g.phaseStart;
 assert.equal(act(g,0,'discard',{index:0,reach:true},start+500),false);
 assert.equal(act(g,0,'discard',{index:8,reach:true},start+17000),true);
 assert.equal(g.players[0].score,990);assert.equal(g.pot,10);assert.equal(g.players[0].reserve,18000);
 assert.equal(g.players[0].reach,true);assert.equal(g.phase,'draw');
 step(g);assert.equal(g.turn,3);assert.equal(g.players[3].h.length,9);step(g);
 assert.equal(g.players[3].h.length,8);assert.equal(g.players[3].reserve,0);assert.ok(['draw','resolve','ron','result'].includes(g.phase));
});
test('simultaneous ron responses are private until resolved; multi-ron and head bump use seat order not response order',()=>{
 for(const multi of [true,false]){
  const g=fixture(4);act(g,0,'settings',{settings:{length:1,multi,limit:5,furiten:true}});act(g,0,'begin');step(g);g.turn=0;g.dealer=0;
  g.players[0].h=[3,3,3,4,4,4,5,5,2];
  for(let i of [2,3]){g.players[i].h=waiting.slice();g.players[i].reach=true;g.players[i].reserve=i===2?0:20000}
  // p1 has a winning shape but previously discarded the same tile: furiten.
  g.players[1].h=waiting.slice();g.players[1].reach=true;g.players[1].d=[{t:2,riichi:false}];
  assert.ok(evaluate(waiting.concat(2)));
  assert.equal(act(g,0,'discard',{index:8,reach:false}),true);
  assert.equal(g.phase,'resolve');assert.equal(bodojanView(g,'p2').myRon,null);step(g);assert.equal(g.phase,'ron');
  assert.equal(bodojanView(g,'p0').myRon,null);assert.equal(bodojanView(g,'p1').myRon,null);
  assert.ok(bodojanView(g,'p2').myRon);assert.ok(bodojanView(g,'p3').myRon);
  assert.equal(act(g,1,'ron',{accept:true}),false);
  assert.equal(act(g,2,'ron',{accept:true}),true);
  assert.equal(g.phase,'ron');assert.equal(bodojanView(g,'p2').myRon,null);
  assert.equal(bodojanView(g,'p0').players.filter(p=>p.hand).length,1);
  assert.equal(act(g,3,'ron',{accept:true}),true);
  assert.equal(g.phase,'result');
  assert.deepEqual(g.result.wins.map(w=>w.i),multi?[3,2]:[3]);
  for(const win of g.result.wins){assert.equal(win.r.score,180);assert.deepEqual(win.secondaryRoles,[15,18]);assert.equal(win.amount,180)}
  const v=bodojanView(g,'p0');assert.deepEqual(v.result.wins.map(w=>w.secondaryRoles),multi?[[15,18],[15,18]]:[[15,18]]);assert.equal(v.players.filter(p=>p.hand).length,multi?3:2);
  assert.equal(v.players[1].hand,undefined);assert.equal(v.players[3].hand.length,8);
  assert.equal(g.players.reduce((s,p)=>s+p.score,0)+g.pot,4000);
  assert.equal(act(g,0,'next',{},g.phaseStart+1),false);
  assert.equal(act(g,1,'next',{},g.resultReadyAt+1),false);
  assert.equal(act(g,0,'next',{},g.resultReadyAt+1),true);assert.equal(g.phase,'opening');assert.equal(g.serial,2);
 }
});
test('ron deadlines are independent; skipping and timeouts continue safely',()=>{
 const g=fixture(3);act(g,0,'settings',{settings:{length:1,multi:true,limit:5,furiten:true}});act(g,0,'begin');step(g);g.turn=0;
 g.players[0].h=[3,3,3,4,4,4,5,5,2];for(let i of [1,2]){g.players[i].h=waiting.slice();g.players[i].reach=true;g.players[i].reserve=i===1?0:20000}
 act(g,0,'discard',{index:8,reach:false});step(g);const first=g.deadline;step(g);assert.equal(g.phase,'ron');assert.ok(g.deadline>first);assert.equal(g.ron.offers.find(o=>o.i===1).answer,false);assert.equal(g.players[1].furitenPassed,true);
 assert.equal(act(g,2,'ron',{accept:false},first+500),true);assert.equal(g.phase,'draw');step(g);assert.equal(g.turn,2);assert.equal(g.players[2].h.length,9);assert.equal(g.players[2].reserve,19500);assert.equal(g.players[2].furitenPassed,true);
});
test('tsumo score, initial dealer, repeat and final result; no hidden hand from others',()=>{
 const g=fixture(3);act(g,0,'settings',{settings:{length:0,multi:true,limit:15}});act(g,0,'begin');step(g);g.turn=g.dealer=0;
 g.players[0].h=Array(9).fill(0);const r=evaluate(g.players[0].h,true);
 assert.ok(r);assert.equal(act(g,1,'tsumo'),false);assert.equal(act(g,0,'tsumo'),true);
 assert.equal(g.players[0].score,1000+r.score);assert.equal(g.players[1].score,1000-r.score/2);
 assert.equal(g.dealer,0);assert.equal(g.moves,0);assert.equal(g.finished,true);
 const v=bodojanView(g,'p1');assert.deepEqual(v.players[0].hand,Array(9).fill(0));assert.equal(v.players[2].hand,undefined);
 assert.equal(act(g,0,'next',{},g.resultReadyAt),true);assert.equal(g.phase,'end');
});
test('host rematch starts a fresh match in the same room and preserves roster and configured rules',()=>{
 for(const humans of [2,3,4]){
  const g=fresh(humans);
  assert.ok(act(g,0,'settings',{settings:{seats:4,length:0,multi:false,limit:5,furiten:true}}));
  assert.ok(act(g,0,'avatar',{avatar:14}));
  const roster=g.players.map(({id,name,avatar,cpu})=>({id,name,avatar,cpu})),settings={...g.settings};
  assert.ok(act(g,0,'begin'));step(g);g.turn=g.dealer=0;g.players[0].h=Array(9).fill(0);g.initialDealer=true;
  const duringStamp=g.stamp;assert.equal(act(g,0,'rematch'),false);
  assert.ok(act(g,0,'tsumo'));assert.equal(g.finished,true);
  assert.equal(act(g,0,'rematch'),false);
  assert.ok(act(g,0,'next',{},g.resultReadyAt+1));assert.equal(g.phase,'end');
  const endStamp=g.stamp;
  assert.equal(act(g,1,'rematch'),false);assert.equal(act(g,0,'rematch',{},g.phaseStart+1,false),false);
  assert.equal(act(g,0,'rematch',{stamp:duringStamp}),false);
  assert.ok(act(g,0,'rematch'));assert.equal(g.phase,'opening');assert.equal(g.stamp,endStamp+1);
  assert.equal(g.finished,false);assert.equal(g.serial,1);assert.equal(g.moves,0);assert.equal(g.honba,0);assert.equal(g.pot,0);assert.equal(g.result,null);assert.equal(g.resultReadyAt,null);
  assert.deepEqual(g.players.map(({id,name,avatar,cpu})=>({id,name,avatar,cpu})),roster);
  assert.deepEqual(g.settings,settings);assert.ok(g.players.every(p=>p.score===START_POINTS&&p.reserve===20000&&p.d.length===0&&!p.reach&&!p.furitenPassed));
  assert.deepEqual(g.wall.concat(...g.players.map(p=>p.h)).sort((a,b)=>a-b),deck().sort((a,b)=>a-b));
  assert.equal(act(g,0,'rematch',{stamp:endStamp}),false);
  for(let i=0;i<humans;i++){let v=bodojanView(g,'p'+i);assert.equal(v.rematchSupported,true);assert.equal(v.players.filter(p=>p.hand).length,1)}
  step(g);assert.equal(g.phase,'turn');
 }
});

test('full timed games reach exhaustion and finish without deadlock, preserve tile and score totals',()=>{
 for(let n of [2,3,4]){
  const g=fixture(n);act(g,0,'settings',{settings:{length:1,multi:true,limit:5}});act(g,0,'begin');
  let ticks=0;while(g.phase!=='end'){
   assert.ok(++ticks<2000);
   if(g.phase==='result'){assert.equal(act(g,0,'next',{},g.resultReadyAt+1),true);continue}
   const tiles=g.wall.concat(...g.players.map(p=>p.h),...g.players.map(p=>p.d.map(d=>d.t)));
   assert.equal(tiles.length,79);assert.equal(g.players.reduce((sum,p)=>sum+p.score,0)+g.pot,n*1000);
   step(g);
  }
  assert.ok(g.moves===n||g.moves===n-1&&g.result.finishReason==='tenpai-stop');assert.ok(g.serial>=n);assert.equal(g.pot,0);assert.equal(g.players.reduce((sum,p)=>sum+p.score,0),n*1000);
 }
});
class Stub{
 constructor(){this.values=new Map();this.sockets=[];this.alarmAt=null;
  const storage={get:async k=>this.values.get(k),put:async(k,v)=>this.values.set(k,structuredClone(v)),deleteAll:async()=>this.values.clear(),setAlarm:async t=>{this.alarmAt=t},deleteAlarm:async()=>{this.alarmAt=null}};
  this.room=new OnlineRoom({storage,blockConcurrencyWhile:fn=>fn(),getWebSockets:()=>this.sockets},{});
 }
}
const req=(path,body)=>new Request('https://internal'+path,{method:'POST',body:JSON.stringify(body)});
function sock(id){return {messages:[],deserializeAttachment:()=>({id}),send(x){this.messages.push(JSON.parse(x))},close(){}}}

test('riichi nonwinning draw automatically discards only the new tile in 850 ms, with no clock or reserve charge',()=>{
 for(const n of [2,3,4]){
  const g=fixture(n);act(g,0,'begin');step(g);
  const p=g.players[0],before=sortHand(waiting.slice());
  Object.assign(p,{h:before.slice(),reach:true,first:false,initial:false,drawn:false,reserve:12345});
  Object.assign(g,{turn:0,phase:'draw',phaseStart:1000,deadline:1350,initialDealer:false,wall:[4,8]});
  for(const q of g.players.slice(1))Object.assign(q,{reach:false,h:[3,4,5,6,7,8,9,10]});
  step(g);assert.equal(g.phase,'turn');assert.equal(g.deadline-g.phaseStart,850);
  assert.deepEqual(p.h,before.concat(8));assert.equal(bodojanView(g,'p0').myClock,null);assert.equal(bodojanView(g,'p0').myWin,null);
  assert.equal(act(g,0,'discard',{index:0,reach:false}),false);assert.equal(advanceBodojan(g,g.deadline-1),false);
  const stamp=g.stamp;assert.equal(advanceBodojan(g,g.deadline+40000),true);
  assert.deepEqual(p.h,before);assert.deepEqual(p.d.at(-1),{t:8,riichi:false});assert.equal(p.reserve,12345);
  assert.equal(act(g,0,'discard',{index:8,reach:false,stamp}),false);
  assert.equal(g.phase,'draw');assert.equal(g.turn,n-1);assert.equal(g.wall.length,1);
 }
});
test('riichi winning draw preserves the choice and normal clock; manual skip discards only the winning draw',()=>{
 for(const claim of [true,false]){
  const g=fixture(2);act(g,0,'settings',{settings:{...g.settings,limit:30}});act(g,0,'begin');step(g);
  const p=g.players[0];Object.assign(p,{h:waiting.slice(),reach:true,first:false,initial:false,drawn:false,reserve:20000});
  Object.assign(g,{turn:0,phase:'draw',phaseStart:1000,deadline:1350,initialDealer:false,wall:[4,2]});
  g.players[1].reach=false;g.players[1].h=[3,4,5,6,7,8,9,10];
  step(g);assert.ok(bodojanView(g,'p0').myWin);assert.ok(bodojanView(g,'p0').myClock);
  assert.equal(g.deadline-g.phaseStart,50000);assert.equal(advanceBodojan(g,g.phaseStart+850),false);
  assert.equal(act(g,0,'discard',{index:0,reach:false}),false);
  if(claim){assert.ok(act(g,0,'tsumo'));assert.equal(g.phase,'result');assert.equal(g.result.wins[0].i,0)}
  else{assert.ok(act(g,0,'discard',{index:8,reach:false}));assert.deepEqual(p.h,waiting);assert.deepEqual(p.d.at(-1),{t:2,riichi:false})}
 }
});

test('Worker lobby, authentication boundaries, per-socket privacy, alarms, stop, join cap',async()=>{
 const st=new Stub(),o=st.room;
 const a=await (await o.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId:BODO_ID}))).json();assert.equal(a.room.maxPlayers,4);
 const users=[a];for(let i=1;i<4;i++)users.push(await (await o.fetch(req('/join',{name:'Guest'+i}))).json());
 assert.equal((await o.fetch(req('/join',{name:'too many'}))).status,409);
 st.sockets.push(...users.map(u=>sock(u.id)));
 const send=(i,data)=>o.webSocketMessage(st.sockets[i],JSON.stringify(data));
 for(let i=0;i<4;i++)await send(i,{type:'ready',ready:true});
 await send(1,{type:'bodojan-start'});assert.equal(o.room.bodojan,undefined);
 await send(0,{type:'bodojan-start'});assert.equal(o.snapshot().phase,'bodojan');
 assert.equal((await o.fetch(req('/join',{name:'late'}))).status,409);
 await send(0,{type:'bodojan-action',action:'begin',stamp:0});assert.equal(o.room.bodojan.phase,'opening');assert.equal(st.alarmAt,o.room.bodojan.deadline);
 for(let i=0;i<4;i++){let msg=st.sockets[i].messages.at(-1).room;assert.equal(msg.bodojan.players.filter(p=>'hand' in p).length,1);assert.equal(msg.bodojan.players[i].id,users[i].id);assert.ok(!('wall' in msg.bodojan));assert.ok(!JSON.stringify(msg).includes('tokenHash'))}
 o.room.bodojan.deadline=Date.now()-1;await o.alarm();assert.equal(o.room.bodojan.phase,'turn');assert.equal(st.alarmAt,o.room.bodojan.deadline);
 await send(1,{type:'room-stop'});assert.equal(o.snapshot().phase,'bodojan');
 await send(0,{type:'room-stop'});assert.equal(o.snapshot().phase,'lobby');assert.equal(st.alarmAt,o.room.expiresAt);assert.ok(o.room.members.every(m=>!m.ready));
 for(let i=0;i<4;i++)await send(i,{type:'ready',ready:true});await send(0,{type:'bodojan-start'});await o.removeMember(users[3].id);assert.equal(o.snapshot().phase,'lobby');assert.equal(o.room.members.length,3);
});
test('four CVs are accepted and CPU CVs exclude every human, including after a rematch',()=>{
 const cvs=['ichika','kiho','yudai','momo'];
 for(const first of cvs)for(const second of cvs){
  const g=fresh(2);
  assert.ok(act(g,0,'cv',{cv:first}));
  assert.ok(act(g,1,'cv',{cv:second}));
  assert.ok(act(g,0,'begin'));
  function check(){
   const bots=g.players.filter(p=>p.cpu).map(p=>p.cv);
   assert.equal(new Set(bots).size,2);
   assert.ok(bots.every(v=>cvs.includes(v)&&v!==first&&v!==second));
   const view=bodojanView(g,'p0');
   assert.equal(view.players[0].name,'人0');
   assert.equal(view.players[0].cv,first);
  }
  check();
  g.phase='end';g.finished=true;
  assert.ok(act(g,0,'rematch'));check();
 }
});
test('CPU and online definitions match exactly on deck and sampled roles',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const context={module:{exports:{}}};vm.createContext(context);vm.runInContext(script,context);
 const cpu=context.module.exports;
 assert.deepEqual([...cpu.deck()],deck());
 const samples=[Array(9).fill(0),[0,0,0,7,7,14,12,12,12],[4,4,4,5,5,5,12,12,12],[0,1,2,3,4,5,6,9,12]];
 let seed=0x49ac136f;const sampleRandom=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2**32};
 for(let i=0;i<200;i++){let d=deck();samples.push(Array.from({length:9},()=>d.splice(Math.floor(sampleRandom()*d.length),1)[0]))}
 const canon=r=>r?{...r,groups:r.groups?.map(g=>g.slice().sort((a,b)=>a-b)).sort((a,b)=>a.join(',').localeCompare(b.join(',')))??null}:r;
 for(const h of samples){assert.deepEqual(canon(JSON.parse(JSON.stringify(cpu.evaluate(h)))),canon(evaluate(h)));assert.deepEqual(JSON.parse(JSON.stringify(cpu.waits(h.slice(0,8)))).map(canon),waits(h.slice(0,8)).map(canon))}
});

test('shared browser renderer rotates each real seat to own hand, sends only actions and displays private/public state',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8'),online=readFileSync(new URL('../games/bodojan/online-mode.js',import.meta.url),'utf8');
 const cpu=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');
 function browser(id,isOnline=true,search=isOnline?'?online=1&room=ABCD2345':'',editionSetup=null){
  const nodes=new Map(),timers=[],listeners=new Map(),storage=new Map(),audioLog=[];
  if(editionSetup==='classic')storage.set('bodojan.displayEdition','classic');
  let riverTiles=[],handTiles=[],audioReady=false,beamSource=null;
  function inspectionTiles(ids){return ids.map(t=>Object.assign(new El(),{dataset:{tile:String(t)}}))}
  function queryTiles(selector){return selector==='#plane .river .tile'?riverTiles:['.handtile','#handrow .handtile'].includes(selector)?handTiles:[]}
  class El{
   constructor(tag='div'){this.tagName=tag.toUpperCase();this._html='';this.children=[];this.attrs={};this.textContent='';this.dataset={};this.style={setProperty(){}};this.offsetWidth=20;this.clientWidth=0;this.classSet=new Set();this.classList={contains:x=>this.classSet.has(x),add:(...a)=>a.forEach(x=>this.classSet.add(x)),remove:(...a)=>a.forEach(x=>this.classSet.delete(x)),toggle:(x,y)=>{const on=y===undefined?!this.classSet.has(x):!!y;if(on)this.classSet.add(x);else this.classSet.delete(x);return on}}}
   get className(){return [...this.classSet].join(' ')}set className(v){this.classSet=new Set(String(v).split(/\s+/).filter(Boolean))}
   get innerHTML(){return this.children.length?this.children.map(n=>n.outerHTML).join(''):this._html}
   set innerHTML(v){this._html=String(v);for(const n of this.children)n.parentElement=null;this.children=[]}
   get outerHTML(){const attrs={...this.attrs};if(this.className||'class' in attrs)attrs.class=this.className;if(this.id)attrs.id=this.id;for(const [k,v] of Object.entries(this.dataset))attrs['data-'+k]=v;return '<'+this.tagName.toLowerCase()+Object.entries(attrs).map(([k,v])=>' '+k+'="'+v+'"').join('')+'>'+this.innerHTML+'</'+this.tagName.toLowerCase()+'>'}
   get firstChild(){return this.children[0]||null}get firstElementChild(){return this.firstChild}get lastElementChild(){return this.children.at(-1)||null}
   get nextElementSibling(){const p=this.parentElement;return p?.children[p.children.indexOf(this)+1]||null}
   getBoundingClientRect(){return {left:0,top:0,right:0,bottom:0,width:0,height:0}}querySelector(s){return s==='b'?new El():null}querySelectorAll(){return []}
   append(...children){for(const child of children)this.appendChild(child)}appendChild(child){return this.insertBefore(child,null)}prepend(child){return this.insertBefore(child,this.firstChild)}
   insertBefore(child,before=null){if(child===before)return child;if(child.parentElement){const p=child.parentElement,j=p.children.indexOf(child);if(j>=0)p.children.splice(j,1)}const i=before===null?this.children.length:this.children.indexOf(before);this.children.splice(i<0?this.children.length:i,0,child);child.parentElement=this;if(child.id)nodes.set(child.id,child);if(child.id==='titleGate'&&!nodes.has('titleEnter')){const button=new El('button');button.id='titleEnter';button.disabled=true;nodes.set(button.id,button)}return child}
   replaceWith(child){const p=this.parentElement;if(p){p.insertBefore(child,this);this.remove()}}
   remove(){const p=this.parentElement;if(p){const j=p.children.indexOf(this);if(j>=0)p.children.splice(j,1)}if(this.id)nodes.delete(this.id);if(this.id==='titleGate')nodes.delete('titleEnter');this.parentElement=null}
   focus(){}addEventListener(){}setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.className=v;if(k.startsWith('data-'))this.dataset[k.slice(5)]=String(v)}getAttribute(k){return this.attrs[k]??null}removeAttribute(k){delete this.attrs[k]}
  }
  function markupNode(html){const m=html.match(/^<([a-z]+)([^>]*)>([\s\S]*)<\/\1>$/i);assert.ok(m,'markup node');const el=new El(m[1]);for(const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g))el.setAttribute(a[1],a[2]);el._html=m[3];if(el.classList.contains('river-cell')&&m[3].startsWith('<div')){el._html='';el.append(markupNode(m[3]))}return el}
  const createMockElement=tag=>tag==='template'?{content:{firstElementChild:null},set innerHTML(html){this.content.firstElementChild=markupNode(html)}}:new El(tag);
  const get=id=>{if(['titleGate','titleEnter','seriesHub','self-seat'].includes(id))return nodes.get(id)||null;if(!nodes.has(id))nodes.set(id,new El());return nodes.get(id)};
  let socket=null;
  class Socket{static OPEN=1;constructor(){socket=this;this.readyState=1;this.sent=[]}send(x){this.sent.push(JSON.parse(x))}close(){}}
  const context={console,document:{getElementById:get,createElement:createMockElement,body:Object.assign(new El(),{dataset:{}}),addEventListener(name,fn){const handlers=listeners.get(name)||[];listeners.set(name,[...handlers,fn])},querySelectorAll:queryTiles,querySelector:s=>s==='#plane .tile.last'?beamSource:s==='.header-brand'||s.startsWith('header button')?get(s):null},window:{addEventListener(){},HOUKAGO_ONLINE_API_URL:'https://example.com',BodojanBGM:{gesture(){},duck(){},setSettings(){}},BodojanSE:{stopVoice(){},playVoice:id=>audioLog.push(['voice',id]),play:(id,step,preview,voice)=>audioLog.push([id,step,voice]),stop(){},gesture(){audioReady=true},ready(){return audioReady}}},localStorage:{getItem(){return null}},sessionStorage:{getItem(k){return k==='houkago-online-session-v1'?JSON.stringify({code:'ABCD2345',id,token:'a'.repeat(64)}):storage.get(k)||null},setItem(k,v){storage.set(k,v)},removeItem(k){storage.delete(k)}},location:{search,replace(){}},URLSearchParams,WebSocket:Socket,matchMedia:()=>({matches:true}),setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length},clearTimeout(){},setInterval:()=>1,clearInterval(){},innerWidth:688,innerHeight:294,confirm:()=>true};
  vm.createContext(context);vm.runInContext(readFileSync(new URL('../games/bodojan/result-flow.js',import.meta.url),'utf8'),context);vm.runInContext(readFileSync(new URL('../games/bodojan/round-display.js',import.meta.url),'utf8'),context);vm.runInContext(readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8'),context);vm.runInContext(readFileSync(new URL('../games/bodojan/dialog-ui.js',import.meta.url),'utf8'),context);context.BodojanDialogs=context.window.BodojanDialogs;vm.runInContext(readFileSync(new URL('../games/bodojan/result-detail.js',import.meta.url),'utf8'),context);vm.runInContext(cpu,context);if(isOnline)vm.runInContext(online,context);vm.runInContext('sound=false',context);
  if(!search.includes('entryTest=1')){vm.runInContext("if($('titleGate'))enterTitle()",context);audioLog.length=0}
  const title=new El();title.closest=()=>title;
  return {audioLog,enableBeam(){beamSource=new El();beamSource.getBoundingClientRect=()=>({left:320,top:140,width:20,height:24})},disconnect(){socket.onclose({code:1006})},inspection(hand,river){handTiles=inspectionTiles(hand);riverTiles=inspectionTiles(river)},matches:()=>riverTiles.filter(el=>el.classSet.has('match-discard')).map(el=>+el.dataset.tile),inspected:()=>handTiles.filter(el=>el.classSet.has('inspect-color')).map(el=>+el.dataset.tile),tapTitle:()=>listeners.get('click')?.forEach(fn=>fn({target:title})),storage,get,run:expression=>vm.runInContext(expression,context),fireTimer(ms){const j=timers.findLastIndex(t=>t.ms===ms);assert.ok(j>=0,'missing timer '+ms);timers.splice(j,1)[0].fn()},send:(g,elapsed=g.phase==='result'?8000:0)=>socket.onmessage({data:JSON.stringify({type:'room',room:{code:'ABCD2345',phase:'bodojan',hostId:'p0',members:g.players.filter(p=>!p.cpu).map(p=>({id:p.id,name:p.name,connected:true})),bodojan:bodojanView(g,id,g.phaseStart+elapsed)}})}),sent:()=>socket.sent};
 }
 // The first-touch splash is one action, opens the actual home in place,
 // and only entry / edition switches request a title voice.
 const entry=browser('local',false,'?entryTest=1');
 assert.equal(entry.run('modal'),'home');
 assert.match(entry.get('titleGate').innerHTML,/data-title-enter/);
 assert.equal((entry.get('titleGate').innerHTML.match(/<button /g)||[]).length,1);
 assert.equal(entry.get('game').inert,true);
 assert.equal(entry.get('overlay').inert,true);
 assert.equal(entry.run('gameTitle()'),'ブラックリスト雀');
 assert.equal(entry.run('window.bodojanBGMState().entry'),true);
 entry.run('sound=true;enterTitle();enterTitle()');
 assert.equal(entry.run('modal'),'home');
 assert.equal(entry.run('window.bodojanBGMState().entry'),false);
 const titleVoices=()=>entry.audioLog.filter(x=>x[0]==='voice').map(x=>x[1]);
 assert.deepEqual(titleVoices(),['title-blacklist']);
 entry.tapTitle();entry.tapTitle();assert.equal(entry.run('gameTitle()'),'ブラックリスト雀');
 assert.deepEqual(titleVoices(),['title-blacklist']); // Series picker is exercised through the real browser.
 entry.run('togglePresentation();playTitleVoice()');assert.equal(entry.run('gameTitle()'),'ボド雀');
 assert.deepEqual(titleVoices(),['title-blacklist','title-classic']);
 const animals=browser('local',false);
 assert.equal(animals.run('BASE_AVATARS.length'),17);
 assert.equal(animals.run('displayName(17)'),'からっぴぃ');assert.equal(animals.run('displayName(18)'),'コア');
 assert.match(animals.run('avatar(17)'),/karage.webp/);assert.match(animals.run('avatar(17)'),/#a87343/);assert.match(animals.run('avatar(18)'),/#7e858d/);
 animals.run('openAvatarPicker(0)');assert.match(animals.get('localAvatarGrid').innerHTML,/pickAvatar\(17\)/);assert.match(animals.get('localAvatarGrid').innerHTML,/pickAvatar\(18\)/);
 animals.run('pickAvatar(17);openAvatarPicker(1);pickAvatar(18)');
 assert.equal(animals.run('avatarChoice'),17);assert.equal(animals.run('cpuAvatarChoices[0]'),18);
 animals.run('togglePresentation()');assert.equal(animals.run('displayName(17)'),'からっぴぃ');assert.equal(animals.run('displayName(18)'),'コア');
 assert.equal(animals.run('deck().length'),79);assert.equal(animals.run('TYPES.length'),15);
 const returned=browser('local',false,'?from=plus&v=095');
 assert.equal(returned.run('gameTitle()'),'ブラックリスト雀');
 assert.equal(returned.get('titleGate'),null);
 assert.equal(returned.run('modal'),'home');
 const g=fixture(4),browsers=g.players.map(p=>browser(p.id));
 for(const edition of ['blacklist','classic']){
  const local=browser('local',false,'?edition='+edition);
  const setup=`epoch++;S={n:2,scoreVersion:2,length:1,limit:15,moves:0,honba:0,dealer:0,turn:0,serial:1,phase:'draw',pot:1000,wall:[4],players:[{name:'あなた',avatar:0,score:24000,h:[0,0,0,1,1,1,2,2,8],d:[],reach:true,first:false,initial:false,drawn:true},{name:'CPU 1',avatar:1,score:25000,h:[3,4,5,6,7,8,9,10],d:[],reach:false}]};reserveMs=20000;enterTurn()`;
  local.run(setup);assert.ok(local.run('autoTsumogiriPending()'));assert.equal(local.run('!!clockRun'),false);
  local.run('choose(0);choose(8);tryDiscard(8)');assert.equal(local.run('S.players[0].h.length'),9);
  local.fireTimer(850);assert.deepEqual([...local.run('S.players[0].h')],waiting);assert.equal(local.run('S.players[0].d[0].t'),8);assert.equal(local.run('reserveMs'),20000);
  local.run(setup.replace('2,2,8]','2,2,2]'));assert.ok(local.run('needsTsumoDecision()'));assert.ok(local.run('!!clockRun'));
  local.run('skipTsumo()');assert.deepEqual([...local.run('S.players[0].h')],waiting);assert.equal(local.run('S.players[0].d[0].t'),2);
  const g=fixture(2),online=browser('p0',true,'?online=1&room=ABCD2345&edition='+edition);act(g,0,'begin');step(g);
  Object.assign(g.players[0],{h:waiting.slice(),reach:true,first:false,initial:false,drawn:false,reserve:20000});
  Object.assign(g,{turn:0,phase:'draw',phaseStart:1000,deadline:1350,initialDealer:false,wall:[4,8]});
  g.players[1].reach=false;g.players[1].h=[3,4,5,6,7,8,9,10];
  online.send(g);step(g);online.send(g);assert.ok(online.run('autoTsumogiriPending()'));assert.equal(online.run('!!clockRun'),false);
  online.run('choose(0);choose(8);tryDiscard(8)');assert.equal(online.sent().length,0);
  step(g);online.send(g);assert.equal(online.run('S.players[0].h.length'),8);assert.equal(online.run('S.players[0].d.at(-1).t'),8);
  Object.assign(g,{turn:0,phase:'draw',deadline:g.phaseStart+350,wall:[4,2]});step(g);online.send(g);
  assert.ok(online.run('needsTsumoDecision()'));assert.ok(online.run('!!clockRun'));online.run('skipTsumo()');
  assert.equal(online.sent().at(-1).action,'discard');assert.equal(online.sent().at(-1).index,8);
 }

 // Audio routes use exactly the same local engine and confirmed online state.
 const audioLocal=browser('local',false);
 audioLocal.run('sound=true');
 for(const [id,value] of Object.entries({count:'4',limit:'15',length:'1',multi:'1',furiten:'0'}))audioLocal.get(id).value=value;
 audioLocal.run("setCV('momo')");audioLocal.audioLog.length=0;audioLocal.run("start();S.dealer=0");assert.deepEqual(audioLocal.audioLog,[['start',null,null]]);
 assert.equal(audioLocal.run('S.players[0].name'),'あなた');
 assert.equal(audioLocal.run('S.players[0].cv'),'momo');
 assert.equal(audioLocal.run('new Set(S.players.slice(1).map(p=>p.cv)).size'),3);
 assert.ok(audioLocal.run("S.players.slice(1).every(p=>p.cv!=='momo')"));
 audioLocal.fireTimer(2300);assert.match(audioLocal.get('round-banner').innerHTML,/東一局.*0本場/);assert.equal(audioLocal.get('round-banner').classSet.has('hide'),false);
 assert.equal(audioLocal.audioLog.filter(x=>x[2]==='start').length,0);audioLocal.fireTimer(1150);assert.equal(audioLocal.get('round-banner').classSet.has('hide'),true);
 for(let j=1;j<9;j++)audioLocal.fireTimer(110);
 assert.deepEqual(audioLocal.audioLog.filter(x=>x[0]==='deal').map(x=>x[1]),[0,1,2,3,4,5,6,7,8]);
 audioLocal.fireTimer(210);assert.equal(audioLocal.audioLog.filter(x=>x[2]==='start').length,0);audioLocal.fireTimer(450);assert.equal(audioLocal.get('flash').innerHTML,'<span>対局開始</span>');assert.equal(audioLocal.audioLog.at(-1)[2],'start');audioLocal.fireTimer(1750);
 assert.deepEqual(audioLocal.audioLog.map(x=>x[0]),['start',...Array(9).fill('deal'),'sort','start']);
 audioLocal.run('reachSkipped=true;tsumoSkipped=true;choose(0);choose(0)');
 assert.deepEqual(audioLocal.audioLog.slice(-2).map(x=>x[0]),['select','discard']);
 audioLocal.run("clockCue('test',{base:5});clockCue('test',{base:5});clockCue('test',{base:4});clockCue('test',{extra:true,reserve:5});clockCue('test',{extra:true,reserve:5});clockCue('test',{extra:true,reserve:4});clockCue('test',{expired:true});clockCue('test',{expired:true})");
 assert.deepEqual(audioLocal.audioLog.slice(-3).map(x=>x[0]),['clock','clock','clock-end']);
 audioLocal.run("sound=false;playSE('ron')");assert.equal(audioLocal.audioLog.at(-1)[0],'clock-end');
 assert.equal(audioLocal.run("roundBannerText({n:4,length:2,moves:7,honba:3,phase:'dealing'}).title"),'オーラス');
 assert.equal(audioLocal.run("roundBannerText({n:4,length:2,moves:7,honba:3,phase:'dealing'}).detail"),'南四局 3本場');
 assert.equal(audioLocal.run("roundBannerText({n:3,length:1,moves:2,honba:1,phase:'dealing'}).detail"),'東三局 1本場');
 assert.equal(audioLocal.run("roundBannerText({n:2,length:0,moves:0,honba:0,phase:'dealing'}).title"),'一局勝負');
 assert.equal(audioLocal.run('openingSchedule(4500).readyAt'),2690);
 assert.ok(audioLocal.run('openingSchedule(3300).readyAt<3300'));
 const audioOnline=browser('p0'),guestAudio=browser('p1'),ag=fixture(2);
 const clients=[audioOnline,guestAudio];
 for(const b of clients){
  b.run('sound=true');b.send(ag);
  assert.match(b.get('panel').innerHTML,/SE 有効化/);
  b.run("toggleSE($('test-se'))");assert.equal(b.run('sound'),true);assert.equal(b.run('seButtonLabel()'),'SE ON');
  b.run("toggleSE($('test-se'))");assert.equal(b.run('seButtonLabel()'),'SE OFF');
  b.run("toggleSE($('test-se'))");assert.equal(b.run('seButtonLabel()'),'SE ON');
  b.audioLog.length=0;
 }
 assert.ok(act(ag,0,'begin'));assert.equal(ag.deadline-ag.phaseStart,4500);ag.turn=ag.dealer=0;
 ag.players[0].h=waiting.concat(8);ag.players[1].h=[3,4,5,6,7,8,9,10];ag.players[1].reach=false;
 for(const b of clients){
  b.send(ag);b.send(ag);assert.match(b.get('round-banner').innerHTML,/東一局.*0本場/);assert.equal(b.audioLog.length,0);b.fireTimer(1150);for(let j=1;j<9;j++)b.fireTimer(110);
  b.fireTimer(210);assert.equal(b.audioLog.filter(x=>x[2]==='start').length,0);b.fireTimer(450);assert.equal(b.audioLog.at(-1)[2],'start');
 }
 const lateOpening=browser('p0');lateOpening.run('sound=true');lateOpening.send(ag,2800);lateOpening.fireTimer(0);assert.equal(lateOpening.run('S.phase'),'ready');assert.deepEqual(lateOpening.audioLog,[]);
 step(ag);for(const b of clients){b.send(ag);assert.deepEqual(b.audioLog.map(x=>x[0]),[...Array(9).fill('deal'),'sort','start'])}
 assert.ok(act(ag,0,'discard',{index:8,reach:true}));
 for(const b of clients){
  b.send(ag,b===guestAudio?1000:0);assert.deepEqual(b.audioLog.slice(-2).map(x=>x[0]),['reach','discard']);
  const afterDiscard=b.audioLog.length;b.send(ag);assert.equal(b.audioLog.length,afterDiscard);
  b.fireTimer(700);assert.equal(b.audioLog.at(-1)[0],'stick');
 }
 step(ag);for(const b of clients){
  b.send(ag,b===guestAudio?1000:0);assert.equal(b.audioLog.at(-1)[0],'draw');
  const afterDraw=b.audioLog.length;b.send(ag);assert.equal(b.audioLog.length,afterDraw);
 }
 assert.deepEqual(audioOnline.audioLog,guestAudio.audioLog);
 const reconnect=browser('p0');reconnect.run('sound=true');reconnect.send(ag,2000);assert.deepEqual(reconnect.audioLog,[]);
 ag.players[ag.turn].h=Array(9).fill(0);ag.dealer=ag.turn;ag.initialDealer=true;assert.ok(act(ag,ag.turn,'tsumo'));
 for(const b of clients){
  b.send(ag,0);assert.equal(b.audioLog.at(-1)[0],'tsumo');
  b.send(ag,10);assert.equal(b.audioLog.filter(x=>x[0]==='tsumo').length,1);
  b.fireTimer(3100);assert.equal(b.audioLog.at(-1)[0],'reveal');
  b.fireTimer(2400);b.fireTimer(720);assert.equal(b.audioLog.at(-1)[0],'role-high');
 }
 assert.deepEqual(audioOnline.audioLog,guestAudio.audioLog);
 // With genuine live transitions, a delayed acknowledgement still gets the tile cue.
 // A reconnect must not play it or repeat a finished scene.
 guestAudio.disconnect();guestAudio.fireTimer(1500);const beforeRestore=guestAudio.audioLog.length;
 guestAudio.send(ag,8500);assert.equal(guestAudio.audioLog.length,beforeRestore);
 const lateResult=browser('p0');lateResult.run('sound=true');lateResult.send(ag,8500);assert.deepEqual(lateResult.audioLog,[]);


 // The beam has its own cue at the visual strike, never at the ron declaration.
 // Test the actual shared renderer and a real authoritative multi-ron result.
 for(const edition of ['blacklist','classic']){
  const b=browser('local',false,'?edition='+edition);
  b.enableBeam();b.run("sound=true;showLayoutPreview('ron',2)");
  const cut=b.run('pending.eligible[0].r.score===600?3100:2500');
  b.run('resolveRon(true)');assert.equal(b.audioLog.at(-1)[0],'ron-high');assert.equal(b.audioLog.at(-1)[2],'ron');
  assert.ok(!b.audioLog.some(x=>/^ron-beam(?:-|$)/.test(x[0])));
  b.fireTimer(cut);assert.equal(b.get('ronbeam').className,'strike');
  assert.deepEqual(b.audioLog.at(-1),['ron-beam-high',null,null]);
  b.fireTimer(1000);assert.equal(b.audioLog.at(-1)[0],'reveal');
 }
 const beamGame=fixture(3);act(beamGame,0,'begin');step(beamGame);beamGame.turn=beamGame.dealer=0;
 beamGame.players[0].h=[3,3,3,4,4,4,5,5,2];beamGame.players[0].drawn=true;
 for(const p of beamGame.players.slice(1)){p.h=waiting.slice();p.reach=true;p.drawn=false}
 const ronClients=[browser('p0'),browser('p1'),browser('p2')];
 for(const b of ronClients){b.enableBeam();b.run('sound=true');b.send(beamGame)}
 assert.ok(act(beamGame,0,'discard',{index:8,reach:false}));step(beamGame);assert.equal(beamGame.phase,'ron');
 for(const b of ronClients)b.send(beamGame);
 assert.ok(act(beamGame,1,'ron',{accept:true}));assert.ok(act(beamGame,2,'ron',{accept:true}));assert.equal(beamGame.phase,'result');
 const cut=beamGame.result.wins.some(w=>w.r.score===600)?3100:2500;
 for(const b of ronClients){
  b.send(beamGame,0);b.send(beamGame,10);assert.equal(b.audioLog.filter(x=>x[0]==='ron').length,1);
  assert.ok(!b.audioLog.some(x=>/^ron-beam(?:-|$)/.test(x[0])));
  b.fireTimer(cut);assert.equal(b.get('ronbeam').className,'strike');
  assert.equal(b.audioLog.filter(x=>/^ron-beam(?:-|$)/.test(x[0])).length,1);
  b.fireTimer(1000);assert.equal(b.audioLog.at(-1)[0],'reveal');
  b.run('showWinResult()');assert.equal((b.get('panel').innerHTML.match(/参考役（加点なし）/g)||[]).length,2);assert.match(b.get('panel').innerHTML,/秘密の共謀・三勢力同盟/);
 }
 const restoreBeam=browser('p0');restoreBeam.enableBeam();restoreBeam.run('sound=true');
 restoreBeam.send(beamGame,cut+250);restoreBeam.fireTimer(0);
 assert.equal(restoreBeam.get('ronbeam').className,'strike');
 assert.ok(!restoreBeam.audioLog.some(x=>/^ron-beam(?:-|$)/.test(x[0])));
 // Replay both UI paths: same CPU choices/settings, and online only the host sends
 // one authenticated action; guests transition on the authoritative opening.
 const cpuReplay=browser('local',false);
 for(const [id,value] of Object.entries({count:'3',limit:'5',length:'0',multi:'0',furiten:'1'}))cpuReplay.get(id).value=value;
 cpuReplay.run('start();S.phase="end";S.finished=true;modal="end";S.players[0].score=35000;S.players[1].score=15000;S.pot=1000;S.honba=3;S.moves=3;S.serial=5;roundResult={finishReason:"single"};nextRound()');
 const cpuRoster=JSON.stringify(cpuReplay.run('S.players.map(p=>[p.name,p.avatar])'));
 assert.match(cpuReplay.get('panel').innerHTML,/id="final-rematch"[^>]*>もう一度対局/);
 cpuReplay.run('rematch();rematch()');
 assert.equal(cpuReplay.run('S.phase'),'intro');
 assert.equal(JSON.stringify(cpuReplay.run('S.players.map(p=>[p.name,p.avatar])')),cpuRoster);
 assert.equal(JSON.stringify(cpuReplay.run('[S.n,S.limit,S.length,S.multi,S.furiten,S.moves,S.honba,S.pot,S.serial,S.finished,roundResult]')),JSON.stringify([3,5,0,false,true,0,0,0,0,false,null]));
 assert.ok(cpuReplay.run('S.players.every(p=>p.score===25000&&!p.h.length&&!p.d.length&&!p.reach)'));
 cpuReplay.fireTimer(2300);assert.equal(cpuReplay.run('S.serial'),1);assert.equal(cpuReplay.run('S.phase'),'dealing');
 const rg=fresh(2),rh=browser('p0'),rguest=browser('p1');
 assert.ok(act(rg,0,'settings',{settings:{seats:4,length:0,multi:true,limit:10,furiten:true}}));
 assert.ok(act(rg,0,'begin'));step(rg);rg.turn=rg.dealer=0;rg.players[0].h=Array(9).fill(0);rg.initialDealer=true;
 assert.ok(act(rg,0,'tsumo'));assert.ok(act(rg,0,'next',{},rg.resultReadyAt+1));
 for(const b of [rh,rguest])b.send(rg);
 assert.match(rh.get('panel').innerHTML,/id="final-rematch"[^>]*>もう一度対局/);
 assert.match(rguest.get('panel').innerHTML,/id="final-rematch"[^>]*disabled>ホストの再戦待ち/);
 rguest.run('rematch()');assert.equal(rguest.sent().length,0);
 rh.run('rematch();rematch()');assert.equal(rh.sent().length,1);assert.equal(rh.sent()[0].action,'rematch');
 assert.ok(bodojanAction(rg,'p0',rh.sent()[0],rg.phaseStart+1,true));
 for(const b of [rh,rguest]){b.send(rg);assert.equal(b.run('S.phase'),'dealing');assert.equal(b.run('S.serial'),1);assert.ok(b.run('S.players.every(p=>p.score===25000)'));assert.equal(b.run('modal'),'')}
 // Offline CPU: all live phases allow color inspection, never a discard selection.
 const local=browser('p0',false),allTiles=Array.from({length:15},(_,i)=>i);
 assert.match(local.get('panel').innerHTML,/id="furiten"[^>]*><option value="0" selected>なし/);
 for(const [id,value] of Object.entries({count:'4',limit:'15',length:'1',multi:'1',furiten:'1'}))local.get(id).value=value;
 local.run('start()');assert.equal(local.run('S.furiten'),true);
 local.run('S=null;home()');assert.match(local.get('panel').innerHTML,/value="1" selected>あり/);
 local.get('furiten').value='0';local.run('start()');assert.equal(local.run('S.furiten'),false);
 local.run('S=null;home()');
 // Both title editions separate role reference from general rules, retaining setup selections.
 for(const classic of [false,true]){
  local.run('classicEdition='+classic);
  local.get('count').value='3';local.get('furiten').value='1';
  local.run('showRoles(600)');
  assert.equal(local.run('modal'),'roles');
  assert.equal((local.get('panel').innerHTML.match(/role="tab"/g)||[]).length,8);
  assert.ok(local.get('panel').innerHTML.includes(local.run('displayRoleName(0)')));
  assert.doesNotMatch(local.get('panel').innerHTML,/連荘・終局|持ち点25,000点|フリテンなし/);
  local.run('showRoles(120);closeHelp()');
  assert.equal(local.get('count').value,'3');assert.equal(local.get('furiten').value,'1');
  local.run('showRules()');assert.equal(local.run('modal'),'rules');
  for(const word of ['遊び方','役・ドラ','リーチ','得点・進行'])assert.ok(local.get('panel').innerHTML.includes(word));
  assert.ok(local.run("rulesContent('points')").includes('25,000点'));
  assert.ok(local.run("rulesContent('roles')").includes(local.run('displayRoleName(17)')));
  local.run('closeHelp()');assert.equal(local.run('modal'),'home');
 }
 local.run('classicEdition=false');

 local.inspection([9,10,6,14],allTiles);
 local.run("S={turn:1,phase:'turn',players:[{h:[9,10,6,14]}]};choose(0)");
 assert.deepEqual(local.matches(),[9,10,11]);
 assert.deepEqual(local.inspected(),[9,10]);
 local.run("S.phase='draw';choose(2)");assert.deepEqual(local.matches(),[6,7,8]);
 local.run("S.phase='resolve';choose(3)");assert.deepEqual(local.matches(),[14]);
 local.run("S.phase='ron';choose(1);choose(1);tryDiscard(1)");assert.deepEqual(local.matches(),[]);
 assert.equal(local.run('selected'),-1);
 local.run("S.phase='dealing';choose(2);highlightDiscards()");assert.deepEqual(local.matches(),[]);
 local.run("S.phase='result';choose(2);highlightDiscards()");assert.deepEqual(local.matches(),[]);
 // Every preview uses the real winning fixture and the very same result renderer.
 const preview=browser('p0',false,'?roleTest=1&edition=classic');
 assert.equal(preview.run('modal'),'role-test');
 assert.equal((preview.get('panel').innerHTML.match(/onclick="playRoleTest\(/g)||[]).length,23);
 for(const classic of [true,false]){
  preview.run('setRoleTestEdition('+classic+')');
  for(let role=0;role<23;role++){
   preview.run('playRoleTest('+role+')');
   assert.equal(preview.run('modal'),'role-cutin');
   assert.ok(preview.get('panel').innerHTML.includes('data-role="'+role+'"'));
   assert.ok(preview.get('panel').innerHTML.includes(preview.run('escapePlayerName(displayRoleName('+role+'))')+'</strong>'));
   assert.ok(preview.get('panel').innerHTML.includes('cutin-character'));
   for(const [roleIndex,order] of [[2,[5,0,6]],[9,[2,0,3]]]){
    if(role!==roleIndex)continue;
    assert.deepEqual([...preview.run('roleSceneCast(roundResult.wins[0].r,S.players[0].h)')],order);
    const rendered=[...preview.get('panel').innerHTML.matchAll(/data-character-alt="(\d+)"/g)].map(m=>+m[1]);
    assert.deepEqual(rendered,order);
   }
   if(role===13){
    assert.deepEqual([...preview.run('roleSceneCast(roundResult.wins[0].r,S.players[0].h)')],[0,1]);
    const markup=preview.get('panel').innerHTML;
    assert.ok(markup.indexOf('data-character-alt="0"')<markup.indexOf('data-character-alt="1"'));
   }
   preview.fireTimer(2400);
   assert.equal(preview.run('modal'),'result');
   assert.ok(preview.get('panel').innerHTML.includes(preview.run('escapePlayerName(displayRoleName('+role+'))')+'</dt>'));
   assert.equal((preview.get('panel').innerHTML.match(/data-tile="/g)||[]).length,9);
   assert.ok(preview.get('panel').innerHTML.includes(preview.run('rolePointText(roles['+role+'][1])')+'<small> 点</small>'));
   preview.run('showRoleTestMenu()');
  }
 }
 const direct=browser('p0',false,'?roleTest=1&edition=classic&role=13');
 assert.equal(direct.run('modal'),'role-cutin');assert.match(direct.get('panel').innerHTML,/相棒<\/strong>/);
 // CPU local skip should set private furiten for the rest of the hand.
 local.run(`S={n:3,length:1,moves:0,dealer:0,serial:1,phase:'ron',limit:15,furiten:true,pot:0,turn:1,wall:[5],players:Array.from({length:3},(_,i)=>({name:'人'+i,avatar:i,h:[0,0,0,1,1,1,9,10],d:[],score:1000,reach:i===0}))};pending={from:1,t:11,eligible:[{i:0,r:evaluate(S.players[0].h.concat(11))}]};resolveRon(false)`);
 assert.equal(local.run('S.players[0].furitenPassed'),true);
 assert.equal(local.run('ronWin(S.players[0],11)'),null);
 assert.match(local.get('hint').textContent,/フリテン/);
 local.run(`S.furiten=false;S.players[0].furitenPassed=false;S.players[0].d=[{t:9}];S.phase='ron';S.turn=1;pending={from:1,t:11,eligible:[{i:0,r:evaluate(S.players[0].h.concat(11))}]};resolveRon(false)`);
 assert.equal(local.run('S.players[0].furitenPassed'),false);
 assert.ok(local.run('ronWin(S.players[0],11,S.furiten)'));
 assert.doesNotMatch(local.get('hint').textContent,/フリテン/);

 // Local CPU draw settlement also uses the real legal waits, not riichi or furiten.
 for(const [moves,scores,pot,expected] of [[0,[1000,1000,1000,990],10,''],[3,[1050,1000,1000,940],10,'tenpai-stop']]){
  local.run(`epoch++;closePop();S={n:4,length:1,limit:15,moves:${moves},honba:2,dealer:0,turn:3,serial:1,phase:'turn',pot:${pot},wall:[],players:${JSON.stringify(scores)}.map((score,i)=>({name:'人'+i,avatar:i,score,h:i===0?[0,0,0,1,1,1,2,2]:[0,1,2,3,4,5,6,7],d:i===0?[{t:2}]:[],reach:false,furitenPassed:true}))};settle([],null,null)`);
  assert.equal(local.run('S.moves'),moves);assert.equal(local.run('S.honba'),3);assert.equal(local.run('roundResult.finishReason'),expected);assert.equal(local.run('S.finished'),!!expected);assert.deepEqual([...local.run('roundResult.tenpai')],[0]);
  local.fireTimer(1200);assert.match(local.get('panel').innerHTML,/テンパイ：人0/);
  if(expected){assert.equal(local.run('S.pot'),0);assert.equal(local.run('S.players[0].score'),1060);assert.match(local.get('panel').innerHTML,/テンパイやめ/)}else {assert.equal(local.run('S.pot'),10);assert.match(local.get('panel').innerHTML,/親テンパイ・連荘/)}
 }
 // CPU multi-ron: preserve the existing hand reveal pause, play each role, then the original combined result.
 local.run(`epoch++;modal='';S={n:4,turn:0,phase:'result',players:Array.from({length:4},(_,i)=>({name:'人'+i,avatar:i,h:i===1?roleExamples[13].slice(1):i===2?roleExamples[10].slice(1):[2,3,4,5,6,7,8,9],d:[],score:1000}))};roundResult={wins:[{i:1,r:evaluate(roleExamples[13])},{i:2,r:evaluate(roleExamples[10])}],from:0,t:0,word:'ダブロン！'};revealWinHands()`);
 assert.equal(local.run('winHandsRevealed'),true);assert.equal(local.run('modal'),'');
 local.fireTimer(2400);assert.equal(local.run('modal'),'role-cutin');assert.match(local.get('panel').innerHTML,/影の右腕<\/strong>/);
 local.fireTimer(2400);assert.equal(local.run('modal'),'role-cutin');assert.match(local.get('panel').innerHTML,/悪魔の契約<\/strong>/);
 local.fireTimer(2400);assert.equal(local.run('modal'),'result');assert.match(local.get('panel').innerHTML,/影の右腕<\/dt>/);assert.match(local.get('panel').innerHTML,/悪魔の契約<\/dt>/);
 const publicNames=['ボス','諜報員','盗賊','道化師','小悪魔','爆弾魔','フィクサー','審判','逃亡者','シスター','狂信者','暗殺者','断罪者','用心棒','リスト'];
 const publicRoles=['完全支配','禁断の儀式','組織の三巨頭','偽りの判決','闇のサーカス','生死の追走劇','二大勢力','電撃制圧','聖域の影','悪党の密会','悪魔の契約','隠された素顔','戦利品の護衛','影の右腕','爆裂の号令','秘密の共謀','華麗なる悪党','ブラックリスト','三勢力同盟','裏社会の総会','裏組織の集結','首領と精鋭','裏社会の女子会'];
 for(const b of browsers){
  assert.deepEqual([...b.run('NAMES.map((_,i)=>displayName(i))')],publicNames);
  assert.deepEqual([...b.run('roles.map((_,i)=>displayRoleName(i))')],publicRoles);
  assert.equal(b.run('roleDescription(2,roles[2])'),'ボス3枚＋爆弾魔3枚＋フィクサー3枚。');
  assert.equal(b.run('roleDescription(8,roles[8])'),'シスター3枚＋暗殺者3枚＋オレンジ以外の自由1組。');
  assert.ok(b.run('roleDescription(17,roles[17])').startsWith('ボスの実牌3枚'));
  assert.equal(b.run('roles.map((r,i)=>roleDescription(i,r)).some(s=>s.includes("undefined"))'),false);
 }

 for(let i=0;i<4;i++){const b=browsers[i];b.send(g);assert.ok(b.get('panel').innerHTML.includes('ブラックリスト雀</span><small>オンライン</small>'));assert.equal(b.get('panel').dataset.view,'online-setup')}
 // Home only exposes the viewer's character and summary. Guests can read
 // every setting but never receive editing controls or a start button.
 for(let i=0;i<4;i++){
  const b=browsers[i],markup=b.get('panel').innerHTML;
  assert.equal((markup.match(/onclick="bodoOpenAvatar\(/g)||[]).length,1);
  assert.match(markup,new RegExp('bodoOpenAvatar\\('+i+'\\)'));
  assert.doesNotMatch(markup,/id="bodo-(?:furiten|seats|cpu-difficulty)"/);
  if(i)assert.doesNotMatch(markup,/id="bodo-begin"/);
  b.run('window.bodoOpenSettings()');
  if(i===0){
   assert.match(b.get('panel').innerHTML,/id="bodo-furiten"><option value="0" selected>なし/);
   assert.match(b.get('panel').innerHTML,/id="bodo-cpu-difficulty">[^<]*<option value="easy"[^>]*>やさしい/);
  }else{
   assert.doesNotMatch(b.get('panel').innerHTML,/<select|id="bodo-apply"|bodoOpenAvatar\(/);
   assert.match(b.get('panel').innerHTML,/<dt>フリテン<\/dt><dd>なし<\/dd>/);
  }
 }
 assert.ok(act(g,0,'settings',{settings:{length:1,multi:true,limit:15,furiten:true}}));
 for(let i=0;i<4;i++){const b=browsers[i];b.send(g);if(i)assert.match(b.get('panel').innerHTML,/<dt>フリテン<\/dt><dd>あり<\/dd>/);b.run('window.bodoCancelSettings()')}
 // Title double-tapping is restricted to the title screen, not online setup.
 browsers[1].tapTitle();browsers[1].tapTitle();
 assert.equal(browsers[1].run('gameTitle()'),'ブラックリスト雀');
 assert.equal(browsers[1].sent().length,0);
 browsers[1]=browser('p1',true,'?online=1&room=ABCD2345','classic');browsers[1].send(g);
 assert.equal(browsers[1].storage.get('bodojan.displayEdition'),'classic');
 assert.equal(browsers[1].run('gameTitle()'),'ボド雀');
 assert.equal(browsers[1].run('displayName(0)'),'雄大');
 assert.equal(browsers[1].run('displayRoleName(0)'),'独壇場');
 assert.equal(browsers[1].run('roleDescription(2,roles[2])'),'雄大3枚＋けんすけ3枚＋トミー3枚。');
 assert.equal(browsers[0].run('gameTitle()'),'ブラックリスト雀');
 assert.equal(browsers[1].sent().length,0);
 act(g,0,'begin');g.turn=g.dealer=2;
 // Give the owner an ordinary non-winning hand so the simulated double tap can discard.
 g.players[2].h=[0,1,2,3,4,5,6,7,8];for(let i of [0,1,3])g.players[i].h=[0,0,1,1,2,2,9,10];
 for(let i=0;i<4;i++){const b=browsers[i];b.send(g);assert.equal(b.run('S.phase'),'dealing');assert.equal(b.run('S.furiten'),true);assert.equal(b.run('S.turn'),(2-i+4)%4);assert.deepEqual([...b.run('S.players[0].h')],g.players[i].h);assert.equal((b.get('handrow').innerHTML.match(/deal-hidden/g)||[]).length,g.players[i].h.length);assert.equal(b.sent().length,0)}
 step(g);
 for(let i=0;i<4;i++){const b=browsers[i];b.send(g);assert.equal(b.run('S.phase'),'turn');assert.deepEqual([...b.run('S.players[0].h')],g.players[i].h);assert.equal(b.run('!!clockRun'),i===2);assert.equal(b.get('backs-left').innerHTML.includes('openface'),false)}
 // The displayed edition cannot be switched during a real match.
 browsers[0].tapTitle();browsers[0].tapTitle();assert.equal(browsers[0].run('gameTitle()'),'ブラックリスト雀');
 browsers[1].tapTitle();browsers[1].tapTitle();assert.equal(browsers[1].run('gameTitle()'),'ボド雀');
 // Both local editions use the same clickable candidate/detail surface.
 for(let i=0;i<4;i++){
  const b=browsers[i],markup=b.get('role-candidates').innerHTML,match=markup.match(/onclick="showRoleDetail\((\d+)\)"/);
  assert.ok(match);assert.match(b.get('round').innerHTML,/東一局/);assert.match(b.get('round').innerHTML,/残り4局/);
  b.run('showRules()');assert.equal(b.run('modal'),'rules');assert.ok(b.run('isRoleModal()'));
  assert.match(b.get('panel').innerHTML,/得点・進行/);
  b.run('closeHelp()');assert.equal(b.run('modal'),'');
  const idx=+match[1];b.run('showRoleDetail('+idx+')');
  assert.equal(b.get('panel').dataset.view,'role-detail');
  assert.ok(b.get('panel').innerHTML.includes((i===1?b.run('roles['+idx+'][0]'):publicRoles[idx])+'</b>'));
  assert.ok(b.get('panel').innerHTML.includes(b.run('roleDescription('+idx+',roles['+idx+'])')));
  assert.equal((b.get('panel').innerHTML.match(/data-tile="/g)||[]).length,9);
  assert.ok(b.get('panel').innerHTML.includes('対局に戻る'));
  assert.equal(b.sent().length,0);
  b.run('closePop()');assert.equal(b.run('modal'),'');
 }
 // Both editions identify the entire orange group during another player's turn.
 for(let i of [0,1]){
  const b=browsers[i];b.inspection(g.players[i].h,allTiles);
  b.run('choose(6);choose(6)');assert.deepEqual(b.matches(),[]);b.run('choose(6)');
  assert.deepEqual(b.matches(),[9,10,11]);assert.deepEqual(b.inspected(),[9,10]);
  assert.equal(b.run('selected'),-1);assert.equal(b.sent().length,0);
  // A fresh server update rerenders the rivers without losing the inspection.
  const updated=structuredClone(g);updated.stamp++;updated.players[2].d.push({t:11,riichi:false});
  b.send(updated);
  assert.deepEqual(b.matches(),[9,10,11]);assert.equal(b.run('selected'),-1);
  // Becoming the active player never promotes the earlier inspection into a discard.
  updated.turn=i;updated.stamp++;updated.players[i].h.push(5);
  b.send(updated);assert.equal(b.run('selected'),-1);
  b.run('reachSkipped=true;tsumoSkipped=true;choose(0)');
  assert.equal(b.run('selected'),0);assert.deepEqual(b.matches(),[0]);assert.equal(b.sent().length,0);
  // Restore original game view for the rest of the integration test.
  b.send(g);
 }
 browsers[0].run('tryDiscard(0)');assert.equal(browsers[0].sent().length,0);
 browsers[2].inspection(g.players[2].h,allTiles);
 browsers[2].run('reachSkipped=true;tsumoSkipped=true;choose(8)');
 assert.deepEqual(browsers[2].matches(),[6,7,8]);assert.equal(browsers[2].sent().length,0);
 browsers[2].run('choose(8)');assert.equal(browsers[2].sent().at(-1).action,'discard');assert.equal(browsers[2].sent().at(-1).index,8);assert.equal(browsers[2].sent().at(-1).stamp,g.stamp);assert.ok(!('hand' in browsers[2].sent().at(-1)));
 // A public tsumo by server seat 2 opens the correct rotated hand on every screen.
 g.players[2].h=Array(9).fill(0);g.initialDealer=true;assert.equal(act(g,2,'tsumo'),true);
 for(let i=0;i<4;i++){const b=browsers[i];b.send(g,i===0?5900:8000);assert.equal(b.run('S.phase'),'result');assert.equal(b.run('roundResult.wins[0].i'),(2-i+4)%4);
  if(i===0){assert.equal(b.run('modal'),'role-cutin');assert.match(b.get('panel').innerHTML,/完全支配<\/strong>/);b.fireTimer(2000)}
  assert.equal(b.run('modal'),'result');assert.match(b.get('panel').innerHTML,/ツモ！/);assert.ok(b.get('panel').innerHTML.includes(i===1?'独壇場</dt>':'完全支配</dt>'));assert.ok(b.get('panel').innerHTML.includes(i===1?'サプライズパーティー</span>':'電撃制圧</span>'));assert.equal(b.run('winHandsRevealed'),true);const backs=['backs-own','backs-left','backs-top','backs-right'][(2-i+4)%4];assert.ok(b.get(backs).classSet.has('opened'));assert.equal((b.get(backs).innerHTML.match(/openface/g)||[]).length,9)}
 // Final draw metadata is seat-rotated for each client; only own hand is sent.
 const drawn=drawFixture({moves:3,dealer:2,scores:[1000,990,1000,1000],pot:10,tenpai:[2,3]});
 drawn.stamp=g.stamp+1;drawn.serial=g.serial+1;
 assert.equal(drawn.result.finishReason,'tenpai-stop');assert.deepEqual(drawn.result.finalPot,{i:0,amount:10});
 for(let i=0;i<4;i++){const b=browsers[i];b.send(drawn,2000);
  assert.deepEqual([...b.run('roundResult.tenpai')],[2,3].map(j=>(j-i+4)%4));
  assert.equal(b.run('roundResult.finalPot.i'),(4-i)%4);
  assert.match(b.get('panel').innerHTML,/オーラス・親テンパイやめ/);
  assert.match(b.get('panel').innerHTML,/残り供託 10点/);
 }

 // The host can fill empty seats in the detail screen; guest sees no edits.
 const mixed=fresh(2),hostBrowser=browser('p0'),guestBrowser=browser('p1');
 hostBrowser.send(mixed);guestBrowser.send(mixed);
 const setFields=(b,values)=>{for(const [name,value] of Object.entries(values))b.get(name).value=value};
 hostBrowser.run('window.bodoOpenSettings()');guestBrowser.run('window.bodoOpenSettings()');
 assert.match(hostBrowser.get('panel').innerHTML,/3人（CPU1人）/);
 assert.match(hostBrowser.get('panel').innerHTML,/4人（CPU2人）/);
 assert.doesNotMatch(guestBrowser.get('panel').innerHTML,/<select|bodoOpenAvatar\(|id="bodo-apply"/);
 const draftFields={'bodo-seats':'4','bodo-length':'1','bodo-limit':'15','bodo-multi':'1','bodo-furiten':'0','bodo-cpu-difficulty':'hard'};
 setFields(hostBrowser,draftFields);
 hostBrowser.run('window.bodoDraftChange()');assert.equal(hostBrowser.sent().length,0);
 hostBrowser.run('window.bodoCancelSettings()');assert.equal(hostBrowser.sent().length,0);
 hostBrowser.run('window.bodoOpenSettings()');setFields(hostBrowser,draftFields);
 hostBrowser.run('window.bodoSettings()');assert.equal(hostBrowser.sent().at(-1).settings.seats,4);assert.equal(hostBrowser.sent().at(-1).settings.cpuDifficulty,'hard');
 assert.match(hostBrowser.get('panel').innerHTML,/設定を反映中/);
 assert.ok(act(mixed,0,'settings',hostBrowser.sent().at(-1)));
 hostBrowser.send(mixed);guestBrowser.send(mixed);
 assert.equal(hostBrowser.get('panel').dataset.view,'online-setup');
 assert.equal(guestBrowser.get('panel').dataset.view,'online-detail');
 assert.match(hostBrowser.get('panel').innerHTML,/4人（CPU2人）/);
 assert.match(guestBrowser.get('panel').innerHTML,/<dt>CPU難易度<\/dt><dd>むずかしい<\/dd>/);
 guestBrowser.run('window.bodoCancelSettings()');assert.match(guestBrowser.get('panel').innerHTML,/CPU 2/);
 const pickHost=browser('p0'),pickGuest=browser('p1');pickHost.send(mixed);pickGuest.send(mixed);
 assert.doesNotMatch(pickHost.get('panel').innerHTML,/bodoOpenAvatar\(2\)/);
 assert.doesNotMatch(pickGuest.get('panel').innerHTML,/bodoOpenAvatar\(2\)/);
 pickGuest.run('window.bodoOpenAvatar(1)');assert.match(pickGuest.get('panel').innerHTML,/使用キャラクターを変更/);
 pickGuest.run('window.bodoAvatar('+mixed.players[2].avatar+')');assert.equal(pickGuest.sent().at(-1).action,'avatar');
 pickHost.run('window.bodoOpenSettings()');
 assert.match(pickHost.get('panel').innerHTML,/bodoOpenAvatar\(2\)/);
 pickHost.run('window.bodoOpenAvatar(2)');assert.match(pickHost.get('panel').innerHTML,/CPU 1キャラクターを変更/);
 const uniqueAvatar=Array.from({length:15},(_,i)=>i).find(i=>!mixed.players.some(p=>p.avatar===i));
 pickHost.run('window.bodoAvatar('+uniqueAvatar+')');assert.deepEqual(pickHost.sent().at(-1),{type:'bodojan-action',action:'cpu-avatar',stamp:mixed.stamp,avatar:uniqueAvatar,cpuId:'cpu:1'});
 assert.equal(pickHost.get('panel').dataset.view,'online-detail');
 // The detail settings remain open after an independently applied CPU avatar.
 assert.ok(act(mixed,0,'cpu-avatar',pickHost.sent().at(-1)));pickHost.send(mixed);
 assert.equal(pickHost.get('panel').dataset.view,'online-detail');
 const localPicker=browser('local',false);localPicker.run('home()');localPicker.get('count').value='4';localPicker.run('renderLocalCpu()');
 const savedCpu=[...localPicker.run('cpuAvatarChoices')];assert.equal(new Set(savedCpu).size,3);assert.match(localPicker.get('cpuAvatars').innerHTML,/CPU 3/);
 localPicker.run('openAvatarPicker(0);pickAvatar('+savedCpu[0]+')');assert.equal(localPicker.run('avatarChoice'),savedCpu[0]);assert.notEqual(localPicker.run('cpuAvatarChoices[0]'),savedCpu[0]);assert.equal(localPicker.run('cpuAvatarChoices[1]'),savedCpu[1]);
 localPicker.run('openAvatarPicker(1);pickAvatar(14)');assert.equal(localPicker.run('cpuAvatarChoices[0]'),14);
 localPicker.get('count').value='2';localPicker.run('renderLocalCpu()');assert.equal(localPicker.run('cpuAvatarChoices.length'),1);
 localPicker.get('count').value='4';localPicker.run('renderLocalCpu()');assert.equal(localPicker.run('cpuAvatarChoices[0]'),14);
 for(const [k,v] of Object.entries({limit:'15',length:'1',multi:'1',furiten:'0'}))localPicker.get(k).value=v;
 localPicker.run('start()');assert.equal(localPicker.run('S.players[1].avatar'),14);assert.equal(localPicker.run('new Set(S.players.map(p=>p.avatar)).size'),4);
 assert.ok(act(mixed,0,'begin'));step(mixed);hostBrowser.send(mixed);
 assert.equal(hostBrowser.run('S.n'),4);assert.equal(hostBrowser.run('S.scoreVersion'),2);
 assert.match(hostBrowser.get('self-seat').innerHTML,/25,000/);

});

test('honba is authoritative in online views, preserves completed round and resets after a nondealer win',()=>{
 const g=fixture();act(g,0,'settings',{settings:{length:2,multi:true,limit:15}});act(g,0,'begin');step(g);
 g.turn=g.dealer=0;g.players[0].h=Array(9).fill(0);
 assert.ok(act(g,0,'tsumo'));
 assert.equal(g.moves,0);assert.equal(g.honba,1);
 let v=bodojanView(g,'p1');assert.equal(v.roundMoves,0);assert.equal(v.roundHonba,0);assert.equal(v.honba,1);
 assert.ok(act(g,0,'next',{},g.resultReadyAt));step(g);
 assert.equal(g.roundHonba,1);
 g.turn=1;g.initialDealer=false;g.players[1].reach=true;g.players[1].h=Array(9).fill(1);
 assert.ok(act(g,1,'tsumo'));
 v=bodojanView(g,'p2');assert.equal(v.roundMoves,0);assert.equal(v.roundHonba,1);assert.equal(v.moves,1);assert.equal(v.honba,0);
 assert.ok(act(g,0,'next',{},g.resultReadyAt));step(g);
 g.wall=[];g.turn=g.dealer;g.players[g.turn].h=[0,1,2,3,4,5,6,7,8];
 g.players.forEach(p=>{p.reach=false;p.initial=false});
 assert.ok(act(g,g.turn,'discard',{index:8,reach:false}));
 while(g.phase!=='result')step(g);
 assert.equal(g.result.wins.length,0);assert.equal(g.roundHonba,0);assert.equal(g.honba,1);assert.equal(g.moves,2);
});

test('same-color and multiple-wait furiten agree on CPU and server; non-winning discard color is permitted',()=>{
 const h=[0,0,0,1,1,1,9,10];
 const p={h,reach:true,d:[]};
 assert.ok(ronWin(p,11));assert.ok(ronWin(p,14));
 p.d=[{t:9}];assert.ok(isFuriten(p));assert.equal(ronWin(p,11),null);assert.equal(ronWin(p,14),null);
 p.d=[{t:0}];assert.equal(isFuriten(p),false);assert.ok(ronWin(p,11));
 const g=fixture(3);act(g,0,'settings',{settings:{length:1,multi:true,limit:15,furiten:true}});act(g,0,'begin');step(g);g.turn=0;
 g.players[0].h=[0,1,2,3,4,5,6,7,11];g.players[1].h=h.slice();g.players[1].reach=true;g.players[1].d=[{t:9}];
 assert.ok(act(g,0,'discard',{index:8,reach:false}));assert.equal(g.phase,'draw');assert.equal(g.ron,null);
});
test('after a declined or timed-out ron, the next ron is forbidden, tsumo remains legal and the next hand clears furiten',()=>{
 for(const timeout of [false,true]){
  const g=fixture(3);act(g,0,'settings',{settings:{length:2,multi:true,limit:5,furiten:true}});act(g,0,'begin');step(g);
  g.turn=g.dealer=0;g.players[0].h=[0,1,2,3,4,5,6,7,11];
  g.players[1].h=[0,0,0,1,1,1,9,10];g.players[1].reach=true;g.players[1].d=[];
  assert.ok(act(g,0,'discard',{index:8,reach:false}));step(g);assert.equal(g.phase,'ron');
  if(timeout)step(g);else assert.ok(act(g,1,'ron',{accept:false}));
  assert.equal(g.phase,'draw');assert.equal(bodojanView(g,'p1').myFuritenPassed,true);
  assert.equal(bodojanView(g,'p0').myFuritenPassed,false);
  assert.ok(bodojanView(g,'p0').players.every(q=>!('furitenPassed'in q)));
  step(g);assert.equal(g.turn,2);g.players[2].h=[0,1,2,3,4,5,6,7,10];
  assert.ok(act(g,2,'discard',{index:8,reach:false}));assert.equal(g.phase,'draw');
  step(g);assert.equal(g.turn,1);g.players[1].h=[0,0,0,1,1,1,9,10,11];
  assert.ok(bodojanView(g,'p1').myWin);assert.ok(act(g,1,'tsumo'));assert.equal(g.phase,'result');
  assert.ok(act(g,0,'next',{},g.resultReadyAt));assert.ok(g.players.every(q=>!q.furitenPassed));assert.equal(bodojanView(g,'p1').myFuritenPassed,false);
 }
});

test('furiten defaults off, host elects shared rule before play; legacy active rooms preserve their old rules',()=>{
 const g=fixture(3);
 assert.equal(g.settings.furiten,false);
 assert.equal(act(g,1,'settings',{settings:{length:1,multi:true,limit:15,furiten:true}}),false);
 assert.equal(act(g,0,'settings',{settings:{length:1,multi:true,limit:15,furiten:'true'}}),false);
 assert.ok(act(g,0,'settings',{settings:{length:1,multi:true,limit:15,furiten:true}}));
 assert.ok(g.players.every(p=>bodojanView(g,p.id).settings.furiten===true));
 assert.ok(act(g,0,'settings',{settings:{length:2,multi:true,limit:15}}));
 assert.equal(g.settings.furiten,true);
 assert.ok(act(g,0,'settings',{settings:{length:2,multi:true,limit:15,furiten:false}}));
 assert.ok(g.players.every(p=>bodojanView(g,p.id).settings.furiten===false));
 assert.ok(act(g,0,'begin'));step(g);
 assert.equal(act(g,0,'settings',{settings:{length:1,multi:true,limit:15,furiten:true}}),false);
 delete g.settings.furiten;assert.equal(bodojanView(g,'p0').settings.furiten,true);
});
test('without furiten, a matching discard color and previously declined or timed-out ron do not prevent another ron',()=>{
 for(const timeout of [false,true]){
  const g=fixture(3);act(g,0,'settings',{settings:{length:1,multi:true,limit:5}});act(g,0,'begin');step(g);
  assert.equal(g.settings.furiten,false);g.turn=g.dealer=0;g.players[0].h=[0,1,2,3,4,5,6,7,11];
  g.players[1].h=[0,0,0,1,1,1,9,10];g.players[1].reach=true;g.players[1].d=[{t:9}];
  assert.ok(act(g,0,'discard',{index:8,reach:false}));step(g);assert.equal(g.phase,'ron');
  if(timeout)step(g);else assert.ok(act(g,1,'ron',{accept:false}));
  assert.equal(g.phase,'draw');assert.equal(bodojanView(g,'p1').myFuritenPassed,false);
  step(g);assert.equal(g.turn,2);g.players[2].h=[0,1,2,3,4,5,6,7,10];
  assert.ok(act(g,2,'discard',{index:8,reach:false}));step(g);assert.equal(g.phase,'ron');
  assert.ok(bodojanView(g,'p1').myRon);assert.ok(act(g,1,'ron',{accept:true}));assert.equal(g.phase,'result');
 }
});


function drawFixture({n=4,length=1,moves=0,honba=0,dealer=0,scores=Array(n).fill(1000),pot=0,tenpai=[],legacyBust=false}={}){
 const g=fixture(n);act(g,0,'settings',{settings:{length,multi:true,limit:15,furiten:true}});act(g,0,'begin');step(g);
 Object.assign(g,{moves,honba,dealer,turn:dealer,pot,wall:[]});if(legacyBust)delete g.negativeBust;
 for(let i=0;i<n;i++)Object.assign(g.players[i],{score:scores[i],h:tenpai.includes(i)?waiting.slice():[0,1,2,3,4,5,6,7],reach:false,first:false,initial:false,drawn:false,furitenPassed:true,d:[{t:2,riichi:false}]});
 g.players[dealer].h.push(8);
 assert.ok(act(g,dealer,'discard',{index:8,reach:false}));assert.equal(g.phase,'result');
 return g;
}
test('real exhausted-wall draws repeat only on dealer tenpai, even without riichi or while furiten',()=>{
 for(const n of [2,3,4]){
  for(const tenpai of [[1],[0,1]]){
   const g=drawFixture({n,dealer:0,honba:2,tenpai});
   const repeat=tenpai.includes(0);
   assert.equal(g.moves,repeat?0:1);assert.equal(g.dealer,repeat?0:n-1);assert.equal(g.honba,3);assert.equal(g.finished,false);
   assert.deepEqual(g.result.tenpai,tenpai);assert.equal(g.result.repeat,repeat);
   const v=bodojanView(g,'p1');assert.deepEqual(v.result.tenpai,tenpai);assert.equal(v.players.filter(p=>p.hand).length,1);
   assert.ok(act(g,0,'next',{},g.resultReadyAt));assert.equal(g.phase,'opening');assert.equal(g.roundHonba,3);
  }
 }
});
test('last hand uses win/tenpai stop, preserves repeats if dealer is behind, and settles unclaimed deposits',()=>{
 const top=drawFixture({moves:3,dealer:1,tenpai:[1],scores:[1000,1100,1000,880],pot:20});
 assert.equal(top.finished,true);assert.equal(top.moves,3);assert.equal(top.result.finishReason,'tenpai-stop');
 assert.deepEqual(top.result.finalPot,{i:1,amount:20});assert.equal(top.players[1].score,1120);assert.equal(top.pot,0);
 assert.ok(act(top,0,'next',{},top.resultReadyAt));assert.equal(top.phase,'end');
 const behind=drawFixture({moves:3,dealer:1,tenpai:[1],scores:[1100,900,1000,980],pot:20});
 assert.equal(behind.finished,false);assert.equal(behind.moves,3);assert.equal(behind.pot,20);
 const noTen=drawFixture({moves:3,dealer:1,tenpai:[0],scores:[1100,900,1000,980],pot:20});
 assert.equal(noTen.finished,true);assert.equal(noTen.result.finishReason,'scheduled');assert.equal(noTen.players[0].score,1120);
 const tie=drawFixture({moves:3,dealer:2,tenpai:[2,3],scores:[1000,990,1000,1000],pot:10});
 assert.deepEqual(tie.result.finalPot,{i:0,amount:10});assert.equal(tie.players.reduce((s,p)=>s+p.score,0),4000);
 for(const [dScore,otherScore,finished] of [[1050,1000,true],[400,1600,false]]){
  const g=fixture();act(g,0,'begin');step(g);g.turn=g.dealer=1;g.moves=3;g.initialDealer=true;
  g.players[1].score=dScore;g.players[2].score=otherScore;g.players[1].h=Array(9).fill(0);
  assert.ok(act(g,1,'tsumo'));assert.equal(g.finished,finished);assert.equal(g.moves,3);assert.equal(g.result.finishReason,finished?'win-stop':'');
 }
});
test('CPU and Worker round planning agree for every seat, match length, draw, multi-ron and finish reason',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const context={module:{exports:{}}};vm.createContext(context);vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
 const cpu=context.module.exports.endRoundPlan;
 for(const n of [2,3,4])for(const length of [0,1,2])for(let moves=0;moves<Math.max(1,n*length);moves++)for(let dealer=0;dealer<n;dealer++){
  const child=(dealer+n-1)%n;
  for(const scores of [Array(n).fill(1000),Array.from({length:n},(_,i)=>i===dealer?900:1050),Array.from({length:n},(_,i)=>i===child?0:1000),Array.from({length:n},(_,i)=>i===child?-100:1000)]){
   for(const [wins,tenpai] of [[[],[]],[[],[dealer]],[[],[child]],[[dealer],[]],[[child],[]],[[child,dealer],[]]]){
    const state={n,length,moves,dealer,honba:2,scores,pot:wins.length?0:10};
    const plan=endRoundPlan(state,wins,tenpai);
    assert.deepEqual(JSON.parse(JSON.stringify(cpu(state,wins,tenpai))),plan);
    if(scores.some(s=>s<0))assert.equal(plan.finishReason,'bust');
    else {assert.notEqual(plan.finishReason,'bust');if(length===0)assert.equal(plan.finishReason,'single')}
    if(plan.finished&&state.pot)assert.equal(plan.finalPot.amount,state.pot);
    if(!plan.finished)assert.equal(plan.finalPot,null);
   }
  }
 }
});

test('v0.41 payout chart uses 25,000 points, 1,000 riichi and exact hundred-point transfers',()=>{
 const g=fresh();assert.equal(g.scoreVersion,2);assert.ok(g.players.every(p=>p.score===25000));assert.equal(START_POINTS,25000);assert.equal(RIICHI_POINTS,1000);
 const state={n:4,scoreVersion:2,dealer:0,honba:0};
 assert.deepEqual(winPayments(state,1,300,2),[0,0,8000,0]);
 assert.deepEqual(winPayments(state,0,300,2),[0,0,12000,0]);
 assert.deepEqual(winPayments(state,1,300,null),[4000,0,2000,2000]);
 assert.deepEqual(winPayments(state,0,300,null),[0,4000,4000,4000]);
 assert.deepEqual(winPayments({...state,honba:2},1,180,2),[0,0,4500,0]);
 assert.deepEqual(winPayments({...state,honba:2},1,180,null),[2200,0,1200,1200]);
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const context={module:{exports:{}}};vm.createContext(context);vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
 const cpu=context.module.exports;
 for(const n of [2,3,4])for(let dealer=0;dealer<n;dealer++)for(let i=0;i<n;i++)for(const score of Object.keys(POINT_TABLE).map(Number))for(const honba of [0,1,5]){
  const st={n,scoreVersion:2,dealer,honba};
  for(const from of [null,...Array.from({length:n},(_,j)=>j).filter(j=>j!==i)]){
   const payments=winPayments(st,i,score,from);assert.deepEqual([...cpu.winPayments(st,i,score,from)],payments);
   assert.equal(payments[i],0);assert.ok(payments.every(v=>v>=0&&v%100===0));
   if(from===null){const row=POINT_TABLE[score];assert.equal(winAmount(st,i,score,from),(i===dealer?row[4]*3:row[2]*2+row[3])+honba*300)}
  }
 }
});
test('actual new server settlement includes dealer payment, honba and deposits; old ongoing games remain unchanged',()=>{
 const g=fresh();act(g,0,'begin');step(g);g.dealer=0;g.turn=1;g.honba=2;g.initialDealer=false;g.players[1].reach=true;g.players[1].h=Array(9).fill(1);
 g.players[1].score-=1000;g.pot=1000;
 const r=evaluate(g.players[1].h),paid=winPayments({n:4,dealer:0,scoreVersion:2,honba:2},1,r.score,null);
 assert.ok(act(g,1,'tsumo'));const amount=paid.reduce((a,v)=>a+v,0);
 assert.deepEqual(g.players.map(p=>p.score),[25000-paid[0],25000+amount,25000-paid[2],25000-paid[3]]);
 assert.equal(g.result.wins[0].amount,amount);assert.equal(g.result.winPot,1000);assert.equal(g.result.roundDealer,0);assert.equal(g.pot,0);
 const v=bodojanView(g,'p2');assert.equal(v.scoreVersion,2);assert.equal(v.result.wins[0].amount,amount);
 const riichi=fresh();act(riichi,0,'begin');step(riichi);riichi.turn=riichi.dealer=0;riichi.players[0].h=waiting.concat(8);
 assert.ok(act(riichi,0,'discard',{index:8,reach:true}));assert.equal(riichi.players[0].score,24000);assert.equal(riichi.pot,1000);
 const poor=fresh();act(poor,0,'begin');step(poor);poor.turn=poor.dealer=0;poor.players[0].h=waiting.concat(8);poor.players[0].score=900;
 assert.equal(act(poor,0,'discard',{index:8,reach:true}),false);
});
test('new room defaults to four seats; human selection displaces CPU only, and only host can edit CPU',()=>{
 for(const humans of [2,3,4]){
  const g=fresh(humans);assert.equal(g.settings.seats,4);assert.equal(g.players.length,4);assert.equal(g.players.filter(p=>p.cpu).length,4-humans);
  if(humans===4)continue;
  const bot=g.players[humans],chosen=bot.avatar,original=g.players.map(p=>p.avatar);
  assert.equal(act(g,1,'cpu-avatar',{cpuId:bot.id,avatar:14}),false);
  assert.equal(act(g,0,'cpu-avatar',{cpuId:'p1',avatar:14}),false);
  assert.equal(act(g,0,'cpu-avatar',{cpuId:bot.id,avatar:1}),false);
  assert.deepEqual(g.players.map(p=>p.avatar),original);
  assert.ok(act(g,1,'avatar',{avatar:chosen}));assert.equal(g.players[1].avatar,chosen);assert.notEqual(bot.avatar,chosen);assert.equal(new Set(g.players.map(p=>p.avatar)).size,4);
  assert.ok(act(g,0,'cpu-avatar',{cpuId:bot.id,avatar:14}));assert.equal(bot.avatar,14);
  if(humans===2){const other=g.players[3],a=other.avatar;assert.ok(act(g,0,'cpu-avatar',{cpuId:bot.id,avatar:a}));assert.equal(bot.avatar,a);assert.notEqual(other.avatar,a)}
  assert.equal(new Set(g.players.map(p=>p.avatar)).size,4);
  assert.ok(act(g,0,'begin'));assert.equal(act(g,0,'cpu-avatar',{cpuId:bot.id,avatar:14}),false);
 }
});
test('host may add/remove only missing CPU seats in setup; humans and characters stay unique',()=>{
 for(const humans of [2,3,4]){
  const g=fresh(humans),settings={length:1,limit:5,multi:true,furiten:true};
  assert.equal(act(g,1,'settings',{settings:{...settings,seats:4}}),false);
  assert.equal(act(g,0,'settings',{settings:{...settings,seats:humans-1}}),false);
  assert.equal(act(g,0,'settings',{settings:{...settings,seats:5}}),false);
  assert.equal(act(g,0,'settings',{settings:{...settings,seats:3.5}}),false);
  const humanIds=g.players.filter(p=>!p.cpu).map(p=>p.id);const humanAvatars=g.players.filter(p=>!p.cpu).map(p=>p.avatar);
  for(let total=humans;total<=4;total++){
   assert.ok(act(g,0,'settings',{settings:{...settings,seats:total}}));
   assert.equal(g.players.length,total);assert.deepEqual(g.players.filter(p=>!p.cpu).map(p=>p.id),humanIds);
   assert.deepEqual(g.players.filter(p=>!p.cpu).map(p=>p.avatar),humanAvatars);
   assert.equal(g.players.filter(p=>p.cpu).length,total-humans);assert.equal(new Set(g.players.map(p=>p.avatar)).size,total);
   assert.equal(bodojanView(g,'p1').players.filter(p=>p.cpu).length,total-humans);
  }
  assert.ok(act(g,0,'settings',{settings:{...settings,seats:humans}}));assert.equal(g.players.length,humans);
  assert.ok(act(g,0,'settings',{settings:{...settings,seats:4}}));
  assert.ok(act(g,0,'begin'));assert.equal(g.wall.length,46);
  assert.equal(act(g,0,'settings',{settings:{...settings,seats:2}}),false);
  for(const p of g.players.filter(p=>p.cpu)){
   assert.equal(bodojanAction(g,p.id,{stamp:g.stamp,action:'discard',index:8,reach:false},g.phaseStart+1),false);
   assert.equal(bodojanView(g,'p0').players.find(q=>q.id===p.id).hand,undefined);
  }
 }
});
test('CPU chooses real discards and riichi, automatically tsumos and rons, waits for simultaneous human ron',()=>{
 const setup=(n=2,total=4)=>{const g=fresh(n);act(g,0,'settings',{settings:{length:1,multi:true,limit:5,furiten:true,seats:total}});act(g,0,'begin');step(g);return g};
 const g=setup();g.turn=g.dealer=2;g.players[2].h=waiting.concat(8);g.initialDealer=false;g.players[2].first=false;g.players[2].initial=false;g.players[2].reach=false;
 g.players.filter((_,i)=>i!==2).forEach(p=>{p.reach=false;p.h=[0,1,2,3,4,5,6,7]});
 step(g);assert.equal(g.players[2].h.length,8);assert.equal(g.players[2].reach,true);assert.equal(g.players[2].score,24000);assert.equal(g.pot,1000);
 const tsumo=setup();tsumo.turn=tsumo.dealer=2;tsumo.initialDealer=true;tsumo.players[2].h=Array(9).fill(0);step(tsumo);assert.equal(tsumo.phase,'result');assert.equal(tsumo.result.wins[0].i,2);assert.equal(tsumo.result.wins[0].amount,24000);
 for(const multi of [true,false]){
  const ron=setup();ron.settings.multi=multi;ron.turn=ron.dealer=0;ron.players[0].h=[3,3,3,4,4,4,5,5,2];
  for(const i of [1,2,3]){const p=ron.players[i];p.h=waiting.slice();p.reach=true;p.furitenPassed=false;p.d=[]}
  assert.ok(act(ron,0,'discard',{index:8,reach:false}));step(ron);assert.equal(ron.phase,'ron');
  assert.equal(ron.ron.offers.filter(x=>x.answer===true).length,2);assert.ok(bodojanView(ron,'p1').myRon);
  assert.equal(bodojanView(ron,'p0').players.filter(p=>p.hand).length,1);
  assert.ok(act(ron,1,'ron',{accept:true}));assert.equal(ron.phase,'result');
  assert.deepEqual(ron.result.wins.map(w=>w.i),multi?[3,2,1]:[3]);
  assert.equal(ron.players.reduce((a,p)=>a+p.score,0)+ron.pot,100000);
 }
 const cpuOnly=setup();cpuOnly.turn=cpuOnly.dealer=0;cpuOnly.players[0].h=[3,3,3,4,4,4,5,5,2];
 cpuOnly.players[1].reach=false;for(const i of [2,3]){cpuOnly.players[i].reach=true;cpuOnly.players[i].h=waiting.slice();cpuOnly.players[i].d=[]}
 assert.ok(act(cpuOnly,0,'discard',{index:8,reach:false}));step(cpuOnly);assert.equal(cpuOnly.phase,'result');assert.deepEqual(cpuOnly.result.wins.map(w=>w.i),[3,2]);
});
test('mixed human/CPU timed tables terminate safely, keep real tile counts and conserve points',()=>{
 for(const total of [3,4]){
  const g=fresh(2);act(g,0,'settings',{settings:{length:1,multi:true,limit:5,seats:total}});act(g,0,'begin');
  let ticks=0;while(g.phase!=='end'){
   assert.ok(++ticks<3000);assert.equal(g.players.reduce((s,p)=>s+p.score,0)+g.pot,total*25000);
   const tiles=g.wall.concat(...g.players.map(p=>p.h),...g.players.map(p=>p.d.map(d=>d.t)));assert.deepEqual(tiles.sort((a,b)=>a-b),deck().sort((a,b)=>a-b));
   if(g.phase==='result'){assert.ok(act(g,0,'next',{},g.resultReadyAt+1));continue}
   step(g);
  }
  assert.equal(g.pot,0);
 }
});

test('mixed lobby retains real membership and alarms advance CPU turns without a socket',async()=>{
 const st=new Stub(),o=st.room;
 const a=await (await o.fetch(req('/create',{code:'ABCD2345',name:'Host',gameId:BODO_ID}))).json();
 const b=await (await o.fetch(req('/join',{name:'Guest'}))).json();
 st.sockets.push(sock(a.id),sock(b.id));
 const send=(i,data)=>o.webSocketMessage(st.sockets[i],JSON.stringify(data));
 for(const i of [0,1])await send(i,{type:'ready',ready:true});
 await send(0,{type:'bodojan-start'});
 await send(0,{type:'bodojan-action',action:'settings',stamp:0,settings:{seats:4,length:1,multi:true,limit:5,furiten:false}});
 assert.equal(o.snapshot().members.length,2);assert.equal(o.room.bodojan.players.length,4);
 await send(0,{type:'bodojan-action',action:'begin',stamp:0});
 const g=o.room.bodojan;g.turn=g.dealer=2;g.players.forEach(p=>p.h=[0,1,2,3,4,5,6,7]);g.players[2].h.push(8);g.initialDealer=false;
 g.deadline=Date.now()-1;await o.alarm();assert.equal(g.phase,'turn');assert.ok(g.deadline-g.phaseStart>=1050&&g.deadline-g.phaseStart<2150);
 g.deadline=Date.now()-1;await o.alarm();assert.equal(g.players[2].h.length,8);assert.ok(g.players[2].d.length===1);assert.equal(st.alarmAt,g.deadline);
 for(const socket of st.sockets){const v=socket.messages.at(-1).room.bodojan;assert.equal(v.players.filter(p=>p.hand).length,1);assert.equal(v.players.filter(p=>p.cpu).length,2)}
});

test('each modern round publishes one common sub-tile dora without removing any tiles',()=>{
 const g=fresh();
 assert.equal(act(g,0,'begin',{dora:0}),true);
 const id=g.dora;
 assert.ok(DORA_TILES.includes(id));
 const all=g.wall.concat(...g.players.map(p=>p.h));
 assert.equal(all.length,79);assert.equal(all.filter(t=>t===id).length,3);
 for(const p of g.players)assert.equal(bodojanView(g,p.id).dora,id);
 step(g);
 assert.equal(bodojanView(g,'p0',g.phaseStart+500).dora,id);
 const persisted=JSON.parse(JSON.stringify(g));
 assert.equal(bodojanView(persisted,'p1').dora,id);
});

test('dora payout includes the ron tile, excludes wildcards and honba, and matches CPU math',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const ctx=vm.createContext({module:{exports:{}}});
 vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 for(const n of [2,3,4])for(const from of [null,0])for(const dora of [6,7,14,null]){
  const s={n,scoreVersion:2,dealer:0,honba:2,dora},hand=[6,6,14,1,1,1,2,2,...(from===null?[6]:[])];
  const result=doraPayout(s,1,180,from,hand,6);
  const base=winPayments(s,1,180,from),role=winPayments({...s,honba:0},1,180,from);
  const count=dora===6?3:0;
  assert.deepEqual(result.payments,base.map((x,i)=>x+role[i]*count/10));
  assert.equal(result.doraCount,count);
  assert.equal(result.amount,result.baseAmount+result.doraBonus);
  ctx.args=[s,1,180,from,hand,6];
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(doraPayout(...args))',ctx)),result);
 }
 assert.equal(doraCount([6,6,14],6,null),2);
});

test('online double ron settles dora separately by winner, preserving the pot and total points',()=>{
 const g=fresh();act(g,0,'begin');step(g);g.dora=6;g.turn=g.dealer=0;g.honba=1;
 g.players[0].h=[3,3,3,4,4,4,5,5,6];
 g.players[1].h=[1,1,1,2,2,2,6,6];
 g.players[2].h=[4,4,4,5,5,5,7,8];
 g.players[3].h=[0,0,0,1,1,1,7,8];
 g.players[1].reach=g.players[3].reach=true;
 g.players[1].score-=1000;g.pot=1000;
 const score1=evaluate(g.players[1].h.concat(6)).score,score3=evaluate(g.players[3].h.concat(6)).score;
 const expect1=doraPayout({...g,n:4},1,score1,0,g.players[1].h,6);
 const expect3=doraPayout({...g,n:4},3,score3,0,g.players[3].h,6);
 assert.equal(act(g,0,'discard',{index:8,reach:false}),true);
 step(g);assert.equal(g.phase,'ron');
 assert.equal(act(g,1,'ron',{accept:true}),true);assert.equal(act(g,3,'ron',{accept:true}),true);
 const v=bodojanView(g,'p0');assert.equal(v.phase,'result');
 assert.deepEqual(v.result.wins.map(w=>[w.i,w.doraCount,w.doraBonus,w.amount]),[[3,1,expect3.doraBonus,expect3.amount],[1,3,expect1.doraBonus,expect1.amount]]);
 assert.equal(v.result.winPot,1000);assert.equal(g.players.reduce((a,p)=>a+p.score,g.pot),100000);
});

test('partial Juri voice is selectable by humans, but CPU uses completed voices until further recordings arrive',()=>{
 const g=fresh(2);assert(act(g,0,'cv',{cv:'juri'}));assert(act(g,0,'begin'));
 assert.equal(bodojanView(g,'p0').players[0].cv,'juri');
 assert(g.players.filter(p=>p.cpu).every(p=>p.cv!=='juri'));
});

test('CPU difficulty uses shared decisions, keeps default, and cannot see hidden tiles',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const context={module:{exports:{}}};vm.createContext(context);vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
 const cpu=context.module.exports;
 const h=[0,0,0,1,1,1,2,2,8],opt={rng:()=>0};
 assert.deepEqual(cpuChoice(h),{i:8,ready:true});assert.deepEqual(cpuChoice(h,[],'normal'),cpuChoice(h));
 assert.deepEqual(cpuChoice(h,[],'easy',opt),{i:0,ready:false});
 const other=[0,1,0,14,3,2,2,5,13],visible=[0,0,0,0,0,0,0,1,1,1,1,1];
 // Keep the original difficulty fixture tied to the match version it was designed for.
 assert.notDeepEqual(cpuChoice(other,visible,'hard',{roleRules:2}),cpuChoice(other,visible,'normal',{roleRules:2}));
 for(const d of ['easy','normal','hard'])for(const [hand,seen] of [[h,[]],[other,visible]])assert.deepEqual(JSON.parse(JSON.stringify(cpu.cpuChoice(hand,seen,d,opt))),cpuChoice(hand,seen,d,opt));
 assert.equal(cpu.normalizeCpuDifficulty('not-a-level'),'normal');
 assert.match(html,/cpuChoice\(p.h,S.players.flatMap\(q=>q.d.map\(x=>x.t\)\),S.cpuDifficulty/);
});
test('CPU difficulty is host-only, persists, defaults for legacy rooms, and every mode plays legitimate moves',()=>{
 const opts={seats:4,length:0,multi:true,limit:15,furiten:false};
 for(const d of ['easy','normal','hard']){
  const g=fresh(2);assert.equal(g.settings.cpuDifficulty,'normal');
  assert.equal(act(g,1,'settings',{settings:{...opts,cpuDifficulty:d}}),false);
  assert.equal(act(g,0,'settings',{settings:{...opts,cpuDifficulty:'invalid'}}),false);
  assert.ok(act(g,0,'settings',{settings:{...opts,cpuDifficulty:d}}));
  assert.equal(bodojanView(g,'p1').settings.cpuDifficulty,d);
  assert.ok(act(g,0,'settings',{settings:opts}));assert.equal(g.settings.cpuDifficulty,d);
  assert.ok(act(g,0,'begin'));g.players.forEach(p=>p.cpu=true);
  let ticks=0;
  while(g.phase!=='result'){assert.ok(++ticks<1000);step(g)}
  assert.equal(g.players.reduce((n,p)=>n+p.score,0)+g.pot,100000);
  assert.equal(g.settings.cpuDifficulty,d);
 }
 const legacy=fresh(2);delete legacy.settings.cpuDifficulty;assert.equal(bodojanView(legacy,'p0').settings.cpuDifficulty,'normal');
});


test('all other legally offered roles are reference-only, unique, and share CPU/worker evaluator',()=>{
 const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
 const context={module:{exports:{}}};vm.createContext(context);vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
 const cpu=context.module.exports;
 const cases=[
  {hand:[0,0,0,1,1,1,2,2,2],initial:false,primary:13,refs:[15,18]}, // equal-scoring and lower role
  {hand:[0,0,0,1,1,1,2,2,2],initial:true,primary:7,refs:[13,15,18]},
  {hand:Array(9).fill(0),initial:true,primary:0,refs:[7]}, // first dealer win does not downgrade a high role
  {hand:[4,4,4,9,9,9,10,10,10],initial:false,primary:1,refs:[6,22,21]},
  {hand:[0,0,0,7,7,14,12,12,12],initial:false,primary:17,refs:[18]}, // wildcard only legal group
  {hand:[0,1,2,3,4,5,6,9,12],initial:true,primary:7,refs:[19]},
  {hand:[9,9,9,11,11,11,5,5,5],initial:false,primary:8,refs:[6,21]}
 ];
 for(const {hand,initial,primary,refs} of cases){
  const best=evaluate(hand,initial);assert.equal(best.i,primary);
  const cached=evaluate(hand);
  assert.deepEqual(secondaryRoleIds(hand,initial,primary),refs);
  assert.deepEqual([...cpu.secondaryRoleIds(hand,initial,primary)],refs);
  assert.deepEqual(secondaryRoleIds(hand.slice().reverse(),initial,primary),refs);
  assert.strictEqual(evaluate(hand),cached); // collecting did not replace cached group/tie choice
  assert.equal(evaluate(hand,initial).score,best.score);
 }
 assert.deepEqual(secondaryRoleIds([0,1,2,3,4,5,6,6,6]),[]);
 assert.deepEqual(secondaryRoleIds([0,0,0,1,1,1,2,2]),[]);
});

test('new matches continue at zero, stop below zero; already-started legacy matches retain their rule',()=>{
 for(const [points,legacyBust,expected] of [[0,false,false],[-100,false,true],[0,true,true]]){
  const g=drawFixture({scores:[25000,points,25000,25000],legacyBust});
  assert.equal(g.finished,expected);assert.equal(g.result.finishReason,expected?'bust':'');
  assert.equal(bodojanView(g,'p0').negativeBust,!legacyBust);
 }
});

test('normal no-call online discard reaches the next draw at the agreed 800ms',()=>{
 const g=fixture();act(g,0,'begin');step(g);g.turn=0;
 g.players[0].h=[0,1,2,3,4,5,6,7,8];g.players[0].reach=false;
 g.players.slice(1).forEach(p=>p.reach=false);
 const at=g.phaseStart+1;assert(act(g,0,'discard',{index:8,reach:false},at));
 assert.equal(g.phase,'draw');assert.equal(g.deadline-at,800);
});

test('Base and Blacklist animal avatars are selectable but never become physical tiles',()=>{
 for(let i=0;i<20;i++){
  const g=fresh(2);assert(g.players.every(p=>p.avatar<17)); // old-only automatic roster
  assert(act(g,0,'avatar',{avatar:17}));assert(!act(g,1,'avatar',{avatar:17}));assert(act(g,1,'avatar',{avatar:18}));
  const bot=g.players[2];assert(!act(g,0,'cpu-avatar',{cpuId:bot.id,avatar:15}));assert(!act(g,0,'cpu-avatar',{cpuId:bot.id,avatar:16}));
  assert(!act(g,0,'cpu-avatar',{cpuId:bot.id,avatar:17}));assert(!act(g,1,'cpu-avatar',{cpuId:bot.id,avatar:14}));
  assert(act(g,0,'settings',{settings:{...g.settings,seats:2}}));assert(act(g,0,'settings',{settings:{...g.settings,seats:4}}));
  assert.equal(new Set(g.players.map(p=>p.avatar)).size,4);assert(act(g,0,'begin'));assert.equal(g.wall.concat(...g.players.map(p=>p.h)).length,79);
  assert.deepEqual(g.wall.concat(...g.players.map(p=>p.h)).sort((a,b)=>a-b),deck().sort((a,b)=>a-b));
  assert.equal(bodojanView(g,'p1').players[0].avatar,17);assert.equal(bodojanView(g,'p0').players[1].avatar,18);
 }
 const cpu=fresh(2);assert(act(cpu,0,'cpu-avatar',{cpuId:cpu.players[2].id,avatar:17}));assert(act(cpu,0,'cpu-avatar',{cpuId:cpu.players[3].id,avatar:18}));
 assert.equal(cpu.players[2].avatar,17);assert.equal(cpu.players[3].avatar,18);
});
