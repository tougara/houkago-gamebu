import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
const context=vm.createContext({module:{exports:{}}});
vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
const {evaluate,waits,roleCandidates,rankPlacements,deck,copies,roundProgress}=context.module.exports;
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
test('one-away guidance agrees with exhaustive legal draws across various hands and discard-count restrictions',()=>{
 let state=23;const random=n=>{state=(state*1664525+1013904223)>>>0;return state%n};
 for(let k=0;k<80;k++){
  const remaining=deck(),hand=Array.from({length:8},()=>remaining.splice(random(remaining.length),1)[0]),dead=Array.from({length:20},()=>remaining.splice(random(remaining.length),1)[0]);
  const expected=[...new Set(normal(waits(hand)).filter(x=>hand.filter(t=>t===x.t).length+dead.filter(t=>t===x.t).length<copies[x.t]).map(x=>x.i))].sort((a,b)=>a-b);
  const got=normal(roleCandidates(hand,dead));
  assert.deepEqual(got.filter(r=>r.missing===1).map(r=>r.i).sort((a,b)=>a-b),expected);
  assert.ok(got.every((r,i)=>i===0||got[i-1].missing<r.missing||got[i-1].missing===r.missing&&got[i-1].score>=r.score));
 }
});
test('ranking is descending, ties share the rank, and original seat order remains intact',()=>{
 const players=[{name:'P0',score:700},{name:'P1',score:1200},{name:'P2',score:1200},{name:'P3',score:900}];
 assert.deepEqual(normal(rankPlacements(players)).map(({p,rank})=>[p.name,rank]),[['P1',1],['P2',1],['P3',3],['P0',4]]);
 assert.deepEqual(players.map(p=>p.name),['P0','P1','P2','P3']);
 assert.match(html,/150\+index\*620/);
 assert.match(html,/#role-candidates\{grid-area:1\/3\}/);
 assert.match(html,/prefers-reduced-motion:reduce\)\{\.final-placements/);
});

test('round progress follows dealer rotations in 2–4 player games and excludes extra repeat rounds',()=>{
 for(const n of [2,3,4])for(const length of [1,2]){
  const total=n*length;
  for(let moves=0;moves<total;moves++){
   const state={n,length,moves,serial:moves+7,phase:'turn'};
   assert.deepEqual(normal(roundProgress(state)),{label:(moves<n?'東':'南')+(moves%n+1)+'局',remaining:total-moves,final:moves===total-1});
   // A repeat keeps the same label and count even though a new hand was dealt.
   assert.deepEqual(normal(roundProgress({...state,serial:state.serial+1})),normal(roundProgress(state)));
   const result=roundProgress({...state,phase:'result',roundMoves:moves,moves:moves+1,finished:moves+1===total});
   assert.equal(result.label,roundProgress(state).label);
   assert.equal(result.remaining,total-moves-1);
  }
 }
 assert.deepEqual(normal(roundProgress({n:4,length:0,moves:0,phase:'turn'})),{label:'1局勝負',remaining:1,final:false});
 assert.equal(roundProgress({n:4,length:0,moves:0,phase:'result',finished:true}).remaining,0);
 assert.deepEqual(normal(roundProgress({n:4,length:2,moves:3,phase:'result'})),{label:'精算中',remaining:5,final:false});
 assert.equal(roundProgress({n:4,length:1,moves:2,phase:'result',roundMoves:1,finished:true}).remaining,0);
});
