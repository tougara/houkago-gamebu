import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createBodojanDX,advanceBodojanDX,roleScore as workerScore,cpuDiscardPlan as workerPlan,waitTiles as workerWait,plusPaymentPlan as workerPayment} from '../worker/src/bodojan-dx-engine.js';
const source=fs.readFileSync(new URL('../games/bodojan/dx/play.html',import.meta.url),'utf8');
const core=source.slice(source.indexOf('const TILE_TYPES=34'),source.indexOf('function schedule('));
const candidates=source.slice(source.indexOf('function nearRoleTargets('),source.indexOf('let clockRun='));
const ctx=vm.createContext({console,Math,window:{}});
vm.runInContext(`
 let S=null,names=['P0','P1','P2','P3'],audio=null,selected=-1,inspectIndex=-1,tsumoSkipped=false,reachSkipped=false,waitShown=false,dialogPaused=false;
 const next=(i,n=S.n)=>(i+n-1)%n;function shuffle(a,rng){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 const root={html:''},$=()=>root,PlusReference={roleLabel:n=>n};
 function patchHTML(el,html){el.html=html}function plusFlash(){}function closeDialog(){}
 function visibleCounts(){const a=counts(S.players[0].hand);return a.map(n=>4-n)}
 const candidateCache=new Map();let candidateTargets=[];
 `+core+candidates+`
 globalThis.api={roleScore,waitTiles,groupRoles,cpuWantsPon,cpuVisibleInfo,cpuDiscardPlan,cpuWaitValue,nearRoleTargets,counts,plusPaymentPlan,paintCandidates,targets:()=>candidateTargets,html:()=>root.html,set:g=>{S=g;selected=-1},start:()=>newState()};
 `,ctx);
const a=ctx.api,plain=x=>JSON.parse(JSON.stringify(x));
const winds={roundWind:27,seatWind:29},options={scoreRules:13,winds},p={melds:[],reach:false,ippatsu:false};
const compare=(player,hand,tsumo,requireYaku=true,extra=options)=>{const offline=plain(a.roleScore(player,hand,tsumo,33,requireYaku,extra));assert.deepEqual(offline,plain(workerScore(player,hand,tsumo,33,requireYaku,extra)));return offline};

test('Ittsu scores same-suit 123/456/789 regardless of pair; offline and Worker are identical',()=>{
 const seq=[0,1,2,3,4,5,6,7,8],unrelated=[...seq,13,13];
 const ron=compare(p,unrelated,false);assert.deepEqual(ron.roles,[['イッツー',2]]);assert.equal(ron.han,2);assert.equal(ron.total,2000);
 const tsumo=compare(p,unrelated,true);assert.deepEqual(tsumo.roles,[['門前ツモ',1],['イッツー',2]]);assert.equal(tsumo.han,3);
 const payment={han:tsumo.han,n:4,winner:2,dealer:0,from:null,dealerBonus:true};
 assert.deepEqual(plain(a.plusPaymentPlan(payment)),plain(workerPayment(payment)));assert.equal(workerPayment(payment).points,4000);
 const honors=compare(p,[...seq,27,27],false);assert(honors.roles.some(([n])=>n==='イッツー'));assert(honors.roles.some(([n])=>n==='ホンイツ'));
 assert(compare(p,[...seq,4,4],false).roles.some(([n])=>n==='イッツー'));
 // A future open sequence reduces Ittsu to one han; the currently playable Pon never makes a sequence.
 const open=compare({...p,melds:[[0,1,2]]},[3,4,5,6,7,8,13,13],false);assert.deepEqual(open.roles,[['イッツー',1]]);
 const pon=compare({...p,melds:[[28,28,28]]},[0,1,2,3,4,5,13,13],false);assert.equal(pon,null);
 assert.equal(compare(p,[0,1,2,12,13,14,24,25,26,27,27],false),null);
});

test('Pinfu candidate respects actual missing tile and known winning tile, retaining two-sided/longer routes',()=>{
 const penchan=[0,1,9,10,11,21,22,23,4,4],kanchan=[0,2,9,10,11,21,22,23,4,4],tanki=[0,1,2,9,10,11,21,22,23,4],ryanmen=[1,2,9,10,11,21,22,23,4,4];
 const optionsFor=hand=>a.nearRoleTargets(hand,[],plain(a.counts(hand)).map(n=>4-n),3,winds);
 for(const [hand,waits] of [[penchan,[2]],[kanchan,[1]],[tanki,[4]]]){
  assert.deepEqual(plain(a.waitTiles(hand,[],false,13,winds)),waits);
  const targets=optionsFor(hand);assert(!targets.some(t=>t.missing===1&&t.roles[13]),JSON.stringify(hand));assert(targets.some(t=>t.missing>1&&t.roles[13]),JSON.stringify(hand));
  const state=a.start();state.players[0].hand=hand;state.players[0].drawn=null;state.turn=3;state.phase='turn';a.set(state);a.paintCandidates();assert.notEqual(a.targets()[14]?.missing,1);
 }
 assert(optionsFor(ryanmen).some(t=>t.missing===1&&t.roles[13]&&t.pinfu.some(x=>x===0||x===3)));
 const state=a.start();state.players[0].hand=[...penchan,2];state.players[0].drawn=2;state.turn=0;state.phase='turn';a.set(state);a.paintCandidates();assert.notEqual(a.targets()[14]?.missing,0);
 state.players[0].drawn=0;a.paintCandidates();assert.equal(a.targets()[14]?.missing,0); // same hand, different last draw: cache key must distinguish them
 const actual=a.roleScore(p,[...penchan,2],false,33,true,options);assert.equal(actual,null);
});

const members=[{id:'h0',name:'H0'},{id:'h1',name:'H1'}];
function fixture(tile,level='hard'){
 const g=createBodojanDX(members,'h0',1000),state=a.start(),hand=[tile,tile,0,1,2,12,13,14,24,24];
 Object.assign(g,{phase:'resolve',deadline:1001,turn:3,dealer:0,round:0,dora:8,doraIndicator:7,wall:Array(50).fill(0),last:{from:3,t:tile,index:0}});
 Object.assign(g.settings,{requireYaku:true,furiten:true,cpuDifficulty:level});
 for(const [i,q] of g.players.entries()){q.hand=i===2?hand.slice():[1,3,5,7,9,11,13,15,17,19];q.melds=[];q.river=i===3?[{t:tile,called:false,reach:false}]:[];q.reach=false;q.drawn=null;q.furitenPassed=false}
 Object.assign(state,{phase:'react',turn:3,dealer:0,round:0,dora:8,doraIndicator:7,deck:Array(50).fill(0),last:{from:3,t:tile,item:g.players[3].river[0]},requireYaku:true,furiten:true,cpuDifficulty:level,players:plain(g.players),n:4});
 a.set(state);return {g,state,hand};
}
test('Offline CPU Pon and wait valuation use the caller wind rather than discarder wind',()=>{
 for(const [tile,want] of [[28,false],[29,true]]){
  const {g,state,hand}=fixture(tile,'normal'),melds=[[tile,tile,tile]],rest=hand.slice(2),local=plain(a.cpuVisibleInfo(state.players,2,state.dora,state.furiten));
  assert.deepEqual(local.ctx,winds);
  const w=plain(a.waitTiles(rest.slice(0,-1),melds,true,13,winds));assert.deepEqual(w,workerWait(rest.slice(0,-1),melds,true,13,winds));
  const info=a.cpuVisibleInfo(state.players,2,state.dora,state.furiten),plan=plain(a.cpuDiscardPlan(rest,melds,34,true,'hard',info,()=>0.99,13,winds));
  assert.deepEqual(plan,plain(workerPlan(rest,melds,34,true,'hard',info,()=>0.99,13,winds)));
  assert.equal(a.cpuWantsPon(2),want);
  state.cpuDifficulty='hard';assert.equal(a.cpuWantsPon(2),false);
  if(!want){assert(advanceBodojanDX(g,1001));assert.equal(g.phase,'draw');assert.equal(g.players[2].melds.length,0);}
  else { // West is caller's value honor; unlike the South fixture, the CPU can immediately win on Ron.
   assert(advanceBodojanDX(g,1001));assert.equal(g.phase,'result');assert.equal(g.results[0].i,2);assert(g.results[0].roles.some(([n])=>n==='ヤクハイ'));
  }
 }
 // Normal and easy plans explicitly propagate seat wind, not only hard info.
 const {state,hand}=fixture(28,'normal'),rest=hand.slice(2),melds=[[28,28,28]];
 for(const level of ['normal','easy'])for(const context of [winds,{roundWind:27,seatWind:28}]){
  const actual=plain(a.cpuDiscardPlan(rest,melds,34,true,level,null,()=>0.99,13,context)),expected=workerPlan(rest,melds,34,true,level,null,()=>0.99,13,context);
  assert.deepEqual(actual,plain(expected));
 }
});

test('The practice-only basic role has a real no-yaku ron example; other role demos remain valid',()=>{
 const ref=vm.createContext({window:{}});vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('../games/bodojan/dx/reference.js',import.meta.url),'utf8'),ref);const r=ref.window.PlusReference;
 const example=plain(r.roles[0][3].flat());assert.deepEqual(example,[0,1,2,3,4,5,18,19,20,27,27]);assert.equal(compare(p,example,false),null);
 const practice=compare(p,example,false,false);assert.deepEqual(practice.roles,[['基本の和了',1]]);
 assert.deepEqual(plain(r.roles.find(x=>x[0]==='リーチ')[3]),[[0,1,2],[9,10,11],[18,19,20],[27,27]]);
});
