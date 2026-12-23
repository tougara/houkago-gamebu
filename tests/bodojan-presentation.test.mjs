import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
const resultFlow=readFileSync(new URL('../games/bodojan/result-flow.js',import.meta.url),'utf8');
const context=vm.createContext({module:{exports:{}}});
vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
const {evaluate,waits,roleCandidates,rankPlacements,scoreTier,roundOpeningScores,honbaAfter,deck,copies,roundProgress,isFuriten,ronWin}=context.module.exports;
const normal=x=>JSON.parse(JSON.stringify(x));
test('role guidance matches the actual highest-scoring role, including wildcard and exhausted tiles',()=>{
 const h=[0,0,0,1,1,1,2,2];
 const expected=normal(waits(h)).map(x=>x.i).sort((a,b)=>a-b);
 const candidates=normal(roleCandidates(h));
 assert.deepEqual(candidates.filter(r=>r.missing===1).map(r=>r.i).sort((a,b)=>a-b),[...new Set(expected)]);
 assert.equal(candidates[0].missing,1);
 const dead=deck().filter(t=>t===2).slice(0,7).concat(14);
 assert.equal(roleCandidates(h,dead).some(r=>r.missing===1),false);
 const complete=[0,0,0,5,5,5,6,6,14],r=evaluate(complete);
 assert.equal(roleCandidates(complete)[0].i,r.i);
 assert.equal(roleCandidates(complete)[0].missing,0);
 const initial=[0,0,0,1,1,1,2,2,2];
 assert.equal(roleCandidates(initial,[],true)[0].i,7);
 assert.equal(roleCandidates(initial,[],true).some(r=>r.i===evaluate(initial).i&&r.missing===0),false);
 assert.equal(roleCandidates(initial).some(r=>r.i===7),false);
 assert.ok(roleCandidates(h,[],false,true).every(r=>r.missing<=1));
 assert.deepEqual(normal(roleCandidates([0,1,2])),[]);
});
test('every displayed one-away role is an actual legal draw, even with discard-count restrictions',()=>{
 let state=23;const random=n=>{state=(state*1664525+1013904223)>>>0;return state%n};
 for(let k=0;k<80;k++){
  const remaining=deck(),hand=Array.from({length:8},()=>remaining.splice(random(remaining.length),1)[0]),dead=Array.from({length:20},()=>remaining.splice(random(remaining.length),1)[0]);
  const expected=[...new Set(normal(waits(hand)).filter(x=>hand.filter(t=>t===x.t).length+dead.filter(t=>t===x.t).length<copies[x.t]).map(x=>x.i))].sort((a,b)=>a-b);
  const got=normal(roleCandidates(hand,dead));
  assert.ok(got.filter(r=>r.missing===1).every(r=>expected.includes(r.i)));
  assert.ok(got.every((r,i)=>i===0||got[i-1].missing<r.missing||got[i-1].missing===r.missing&&got[i-1].score>=r.score));
 }
});
test('ranking is descending, ties share the rank, and original seat order remains intact',()=>{
 const players=[{name:'P0',score:700},{name:'P1',score:1200},{name:'P2',score:1200},{name:'P3',score:900}];
 assert.deepEqual(normal(rankPlacements(players)).map(({p,rank})=>[p.name,rank]),[['P1',1],['P2',1],['P3',3],['P0',4]]);
 assert.deepEqual(players.map(p=>p.name),['P0','P1','P2','P3']);
 assert.match(resultFlow,/150\+index\*620/);
 assert.match(html,/#role-candidates\{grid-area:1\/3\}/);
 assert.match(html,/prefers-reduced-motion:reduce\)\{\.final-placements/);
});

test('round progress follows dealer rotations in 2–4 player games and excludes extra repeat rounds',()=>{
 for(const n of [2,3,4])for(const length of [1,2]){
  const total=n*length;
  for(let moves=0;moves<total;moves++){
   const state={n,length,moves,serial:moves+7,phase:'turn'};
   assert.deepEqual(normal(roundProgress(state)),{label:(moves<n?'東':'南')+'一二三四'[moves%n]+'局',honba:0,remaining:total-moves,final:moves===total-1});
   // A repeat keeps the same label and count even though a new hand was dealt.
   assert.deepEqual(normal(roundProgress({...state,serial:state.serial+1})),normal(roundProgress(state)));
   const result=roundProgress({...state,phase:'result',roundMoves:moves,moves:moves+1,finished:moves+1===total});
   assert.equal(result.label,roundProgress(state).label);
   assert.equal(result.remaining,total-moves-1);
  }
 }
 assert.deepEqual(normal(roundProgress({n:4,length:0,moves:0,phase:'turn'})),{label:'東一局',honba:0,remaining:1,final:false});
 assert.equal(roundProgress({n:4,length:0,moves:0,phase:'result',finished:true}).remaining,0);
 assert.deepEqual(normal(roundProgress({n:4,length:2,moves:3,phase:'result'})),{label:'精算中',remaining:5,final:false});
 assert.equal(roundProgress({n:4,length:1,moves:2,phase:'result',roundMoves:1,finished:true}).remaining,0);
});

test('named candidates appear only after each specified character has two real copies',()=>{
 const includes=(hand,i,dead=[])=>roleCandidates(hand,dead).some(r=>r.i===i);
 // 相棒 / 影の右腕: both pairs required; the completely free set need not be present.
 const pair=[0,0,1,1,4,6,9,12];
 assert.ok(includes(pair,13));
 assert.ok(!includes([0,0,1,4,6,9,12,13],13));
 assert.ok(!includes([0,0,1,14,4,6,9,12],13));
 assert.ok(!includes([0,1,1,4,6,9,12,13],13));
 assert.ok(!includes(pair,13,Array(7).fill(1).concat(14)));
 // Selecting one required tile for discard immediately removes the qualifying pair.
 assert.ok(!includes(pair.filter((_,j)=>j!==2).concat(3),13,[1]));
 // Three named pairs are required for 雄大の右腕左腕 / 組織の三巨頭.
 assert.ok(includes([0,0,5,5,6,6,2,3],2));
 assert.ok(!includes([0,0,5,5,6,2,3,4],2));
 // A real win/valid draw does not change just because the guidance suppresses a speculative role.
 const singleWithList=[0,0,0,1,14,2,2,2];
 assert.ok(waits(singleWithList).some(r=>r.t===1&&r.i===13));
 assert.ok(!includes(singleWithList,13));
 assert.equal(evaluate(singleWithList.concat(1)).i,13);
});
test('generic and special role suggestions have their own partial-set thresholds',()=>{
 const includes=(hand,i)=>roleCandidates(hand).some(r=>r.i===i);
 assert.ok(includes([0,0,0,0,0,0,1,2],0));
 assert.ok(!includes([0,0,0,0,0,1,2,3],0));
 assert.ok(includes([0,0,0,0,2,2,4,6],6));
 assert.ok(!includes([0,0,0,2,2,4,6,9],6));
 // Same-color pairs may consist of different characters in that color.
 assert.ok(includes([4,4,6,7,9,10,3,12],18));
 // Two different color pairs suffice even if the third set has not formed.
 assert.ok(includes([4,4,6,7,9,3,12,1],18));
 assert.ok(includes([4,4,4,4,6,7,8,6],18));
 assert.ok(includes([6,7,9,10,0,1,2,3],18));
 assert.ok(!includes([4,4,6,9,3,12,1,0],18));
 assert.ok(!includes([4,4,6,14,9,3,12,1],18));
 // The rule still requires three sets of three tiles and awards 120 points.
 assert.equal(evaluate([4,4,4,6,7,8,9,10,11]).i,18);
 assert.equal(evaluate([4,4,4,6,7,8,9,10,11]).score,120);
 assert.ok(includes([0,1,2,3,4,5,7,8],19));
 assert.ok(!includes([0,0,1,1,2,2,3,4],19));
 // The list's own special role needs two bosses and a separate pair, not overlapping the boss pair.
 assert.ok(includes([0,0,7,7,4,6,9,12],17));
 assert.ok(includes([0,0,7,14,4,6,9,12],17));
 assert.ok(!includes([0,0,7,4,2,9,12,1],17));
 assert.ok(!includes([0,7,7,14,4,6,9,12],17));
});

test('all-equal scores are neutral; changed scores use equal decoration for tied ranks',()=>{
 assert.deepEqual([0,1,2,3].map(i=>scoreTier([1000,1000,1000,1000],i)),['neutral','neutral','neutral','neutral']);
 assert.deepEqual([0,1,2,3].map(i=>scoreTier([1000,1060,940,1000],i)),['2','1','4','2']);
 assert.deepEqual([0,1,2,3].map(i=>scoreTier([1100,1050,1000,850],i)),['1','2','3','4']);
 assert.deepEqual([0,1,2,3].map(i=>scoreTier([1100,1100,900,900],i)),['1','1','3','3']);
});
test('honba increments on repeats and draws, resets on nondealer wins; result keeps the completed round',()=>{
 assert.equal(honbaAfter(0,true,false),1);
 assert.equal(honbaAfter(1,false,true),2);
 assert.equal(honbaAfter(2,false,false),0);
 const state={n:4,length:2,moves:1,honba:2,phase:'turn'};
 assert.deepEqual(normal(roundProgress(state)),{label:'東二局',honba:2,remaining:7,final:false});
 assert.equal(roundProgress({...state,phase:'result',moves:2,honba:0,roundMoves:1,roundHonba:2}).honba,2);
 assert.equal(roundProgress({...state,moves:4,honba:0}).label,'南一局');
});

test('color furiten blocks all winning waits, allows changing waits, and never changes tsumo evaluation',()=>{
 const h=[0,0,0,1,1,1,9,10];
 const p={h,reach:true,d:[]};
 assert.ok(waits(h).some(w=>w.t===11));assert.ok(waits(h).some(w=>w.t===14));
 assert.ok(ronWin(p,11));assert.ok(ronWin(p,14));
 p.d=[{t:9}];assert.equal(isFuriten(p),true);
 assert.equal(ronWin(p,11),null);assert.equal(ronWin(p,14),null);assert.ok(ronWin(p,11,false));assert.ok(ronWin(p,14,false));
 assert.ok(evaluate(h.concat(11)));
 p.h=[0,0,0,1,1,1,2,2];assert.equal(isFuriten(p),false);assert.ok(ronWin(p,2));
 p.furitenPassed=true;assert.equal(ronWin(p,2),null);assert.ok(ronWin(p,2,false));assert.ok(evaluate(p.h.concat(2)));
 assert.equal(ronWin({...p,reach:false,furitenPassed:false},2),null);
});

test('initial settlement starts with equal ranks even when riichi has changed the ledger; later rounds preserve actual opening positions',()=>{
 for(const n of [2,3,4]){
  for(const scoreVersion of [1,2]){
   const initial=scoreVersion===2?25000:1000,cost=scoreVersion===2?1000:10;
   const state={scoreVersion,players:Array.from({length:n},(_,i)=>({reach:i%2===1}))};
   const before=state.players.map(p=>initial-(p.reach?cost:0));
   const opening=roundOpeningScores(state,before);
   assert.deepEqual(normal(opening),Array(n).fill(initial));
   assert.ok(opening.every((_,i)=>scoreTier(opening,i)==='neutral'));
   const after=before.map((v,i)=>v+(i===0?cost:i===1?-cost:0));
   assert.equal(after.reduce((a,v,i)=>a+v-opening[i],0),after.reduce((a,v)=>a+v,0)-initial*n);
   // Prior round balances, including deposits carried over, aren't reset.
   const prior=before.map((v,i)=>v+(i===0?cost*2:i===1?-cost*3:0));
   assert.deepEqual(normal(roundOpeningScores(state,prior)),Array.from({length:n},(_,i)=>initial+(i===0?cost*2:i===1?-cost*3:0)));
  }
 }
 assert.match(html,/before=roundOpeningScores\(S,settlementBefore\)/);
 assert.match(resultFlow,/tier\(after,i\)/);
});
