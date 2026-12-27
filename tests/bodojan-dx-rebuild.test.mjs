import {test} from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';

const source=fs.readFileSync(new URL('../games/bodojan/dx/play.html',import.meta.url),'utf8');
const core=source.slice(source.indexOf('const TILE_TYPES=34'),source.indexOf('function schedule('));
const candidates=source.slice(source.indexOf('function nearRoleTargets('),source.indexOf('function paintCandidates('));
const context=vm.createContext({console,performance,Math,window:{}});
vm.runInContext(`let S=null,names=['P0','P1','P2','P3'],audio=null,selected=-1,inspectIndex=-1,tsumoSkipped=false,reachSkipped=false,waitShown=false,dialogPaused=false;const next=(i,n=S.n)=>(i+n-1)%n;function shuffle(a,rng){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};function plusFlash(){}function closeDialog(){};\n`+core+candidates+`
globalThis.api={plusDeck,baseTile,doraNext,complete,roleScore,waitTiles,newState,applyDiscard,applyPon,takeDraw,reactions,cpuDiscardPlan,cpuWantsPon,cpuVisibleInfo,cpuShouldReach,resultData,finishDraw,advanceNoCall,dxBasePoints,plusPaymentPlan,nearRoleTargets,groupRoles,counts,endRoundPlan,set:g=>S=g};`,context);
const a=context.api;
const norm=x=>JSON.parse(JSON.stringify(x));
const rng=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const p={melds:[],reach:true,ippatsu:false};
const ctx={winds:{roundWind:27,seatWind:28}};

test('DX actual play code uses 136 physical tiles, three red fives, and the original Plus shape engine extended to 11',()=>{
 const deck=a.plusDeck();assert.equal(deck.length,136);assert.deepEqual(norm(a.counts(deck)),Array(34).fill(4));
 assert.deepEqual(norm(deck.filter(t=>t>=34)),[34,35,36]);
 const hand=[3,34,5,9,10,11,18,19,20,27,27];
 assert(a.complete(hand));assert(!a.complete(hand.slice(0,8)));assert(a.waitTiles(hand.slice(0,10)).includes(27));
 const score=a.roleScore(p,hand,false,4,true,ctx);
 assert(score.roles.some(([name,han])=>name==='赤ドラ×1'&&han===1));
 assert(score.roles.some(([name,han])=>name==='ドラ×1'&&han===1));
 assert(score.groups.flat().includes(34));assert.equal(a.roleScore({...p,reach:false},hand,false,null,true,ctx),null);
 assert(a.roleScore({...p,reach:false},hand,true,null,true,ctx));
 const practice=a.roleScore({...p,reach:false},hand,false,4,false,ctx);
 assert(practice.roles.some(([name,n])=>name==='基本の和了'&&n===1));
});
test('DX dead wall and next-tile dora, including red indicators and wraparound',()=>{
 const g=a.newState([25000,25000,25000,25000],0,0,rng(32));
 assert.equal(g.deck.length,82);assert.equal(g.deadWall.length,14);
 assert.equal(g.dora,a.doraNext(g.deadWall[0]));assert.equal(g.uraDora,a.doraNext(g.deadWall[1]));
 for(const [indicator,expected] of [[8,0],[17,9],[26,18],[30,27],[33,31],[34,5],[35,14],[36,23]])assert.equal(a.doraNext(indicator),expected);
});
test('30 fu fixed standard points, dealer, tsumo, honba and multiple payers',()=>{
 for(const [han,ron] of [[1,1000],[2,2000],[3,3900],[4,7700],[5,8000],[6,12000],[8,16000],[11,24000],[13,32000]])assert.equal(a.plusPaymentPlan({han,n:4,winner:1,dealer:0,from:2,dealerBonus:true}).points,ron);
 assert.equal(a.plusPaymentPlan({han:3,n:4,winner:0,dealer:0,from:2,dealerBonus:true}).points,5800);
 assert.deepEqual(norm(a.plusPaymentPlan({han:3,n:4,winner:1,dealer:0,from:null,dealerBonus:true,honba:1,honbaBonus:true}).payments),[{i:0,amount:2100},{i:2,amount:1100},{i:3,amount:1100}]);
});
test('new adapted roles: genuine value honors, outside roles and yakuman; no 8-tile pairs',()=>{
 const name=(hand,options={})=>a.roleScore({...p,reach:false},hand,false,null,true,{...ctx,...options})?.roles.map(r=>r[0])||[];
 assert(name([27,27,27,0,1,2,9,10,11,18,18],{winds:{roundWind:27,seatWind:27}}).includes('ヤクハイ×2'));
 assert(name([31,31,31,32,32,32,33,33,33,0,0]).includes('ダイサンゲン'));
 assert(name([31,31,31,32,32,32,0,1,2,33,33]).includes('ショウサンゲン'));
 assert(name([0,1,2,3,4,5,6,7,8,27,27]).includes('イッツー'));
 assert(name([0,1,2,9,10,11,18,19,20,27,27]).includes('三色同順'));
 assert(!a.complete([0,0,1,1,2,2,3,3]));
});
test('DX retains Plus round planner: parent repeat, all-last stop, negative bust and escrow',()=>{
 const state={n:4,length:1,moves:0,honba:0,dealer:0,scores:[25000,25000,25000,25000],pot:0};
 const repeat=a.endRoundPlan(state,[0]);assert.equal(repeat.repeat,true);assert.equal(repeat.moves,0);assert.equal(repeat.honba,1);
 const move=a.endRoundPlan(state,[2]);assert.equal(move.dealer,3);assert.equal(move.moves,1);
 const last=a.endRoundPlan({...state,moves:3,scores:[26000,24000,25000,24000],pot:1000},[0]);assert.equal(last.finishReason,'win-stop');assert.equal(last.finalPot.amount,1000);
 assert.equal(a.endRoundPlan({...state,scores:[0,50000,25000,25000]},[2]).finished,false);
 assert.equal(a.endRoundPlan({...state,scores:[-100,50100,25000,25000]},[2]).finishReason,'bust');
});
test('actual DX CPU decisions complete 2–4 seat rounds, preserve every physical tile and balance scores',()=>{
 const originalDeck=a.plusDeck(),expected=Array(37).fill(0);originalDeck.forEach(t=>expected[t]++);
 let total=0,wins=0;const start=performance.now();
 for(const n of [2,3,4])for(const level of ['easy','normal','hard'])for(let i=0;i<3;i++){
  const random=rng(n*1000+i*13+level.length),g=a.newState(Array(n).fill(25000),0,0,random);a.set(g);
  Object.assign(g,{before:Array(n).fill(25000),requireYaku:true,furiten:true,cpuDifficulty:level,dealerBonus:true,honbaBonus:true,length:0});
  function invariant(){
   const all=[...g.deck,...g.deadWall,...g.players.flatMap(q=>[...q.hand,...q.melds.flat(),...q.river.filter(r=>!r.called).map(r=>r.t)])],got=Array(37).fill(0);all.forEach(t=>got[t]++);
   assert.deepEqual(got,expected);assert.equal(g.players.reduce((v,q)=>v+q.score,g.pot),n*25000);total++;
  }
  for(let k=0;k<200&&g.phase!=='result';k++){
   invariant();
   if(g.phase==='draw'){if(!g.deck.length){a.finishDraw();break}a.takeDraw()}
   if(g.phase==='call')g.phase='turn';
   if(g.phase==='turn'){
    const q=g.players[g.turn],score=a.roleScore(q,q.hand,true,g.dora,true,{lastWall:g.deck.length===0,winds:{roundWind:27,seatWind:27+(g.dealer-g.turn+n)%n}});
    if(q.drawn!==null&&score){a.resultData([g.turn],true);wins++;break}
    const info=level==='hard'&&!q.reach?a.cpuVisibleInfo(g.players,g.turn,g.dora,true):null;
    const plan=q.reach?{i:q.hand.length-1,w:[]}:a.cpuDiscardPlan(q.hand,q.melds,34,true,level,info,random);
    assert(plan);const reach=!q.reach&&!q.melds.length&&q.score>=1000&&plan.w.length>0&&g.deck.length>=4&&(level!=='hard'||a.cpuShouldReach(plan,g.deck.length,info,13));assert(a.applyDiscard(plan.i,reach));
   }
   if(g.phase==='react'){
    const {rons,pons}=a.reactions();if(rons.length){a.resultData([rons[0]],false);wins++;break}
    const pon=pons.find(a.cpuWantsPon);if(pon!==undefined)assert(a.applyPon(pon));else a.advanceNoCall();
   }
  }
  invariant();assert.equal(g.phase,'result');
 }
 console.log('DX CPU',27,'rounds',total,'verified states',wins,'wins',Math.round(performance.now()-start),'ms');
});
