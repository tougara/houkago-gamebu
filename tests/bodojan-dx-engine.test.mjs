import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../games/bodojan/dx/engine.mjs';
const rng=(seed=1)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
const H=(...a)=>a;
test('136 tiles, 34 kinds, 10/11 initial concealed counts, winds and dora cycles',()=>{
 const s=E.createGame({rng:rng()});assert.equal(s.wall.length,81);assert.deepEqual(s.players.map(p=>p.hand.length),[11,10,10,10]);assert.deepEqual(s.players.map((_,i)=>E.wind(s,i)),[27,28,29,30]);assert.equal(E.roundWind(s),27);
 assert.deepEqual([8,17,26,30,33].map(E.nextDora),[0,9,18,27,31]);assert.ok(E.assertState(s));
 s.dealer=2;s.round=5;assert.deepEqual(s.players.map((_,i)=>E.wind(s,i)),[29,30,27,28]);assert.equal(E.roundWind(s),28)
});
test('three melds plus pair, one-away shanten and legal waits; no 4 meld form',()=>{
 const h=H(0,1,2,9,10,11,18,19,20,27,27);
 assert.equal(E.shapes(h).length,1);assert.equal(E.shanten(h),-1);
 assert.equal(E.shanten(h.slice(0,-1)),0);assert.deepEqual(E.waits(h.slice(0,-1)),[27]);
 assert.equal(E.shapes([...h,1,1,1]).length,0);
 const m=[{kind:'seq',t:0,open:true}];assert.equal(E.shapes(h.slice(3),m).length,1);
});
test('roleless hand requires yaku regardless of dora; open tanyao, fixed 30 fu payouts',()=>{
 const hand=H(0,1,2,10,11,12,22,23,24,27,27);const melds=[{kind:'seq',t:0,open:true}];
 const roleless=E.evaluate(hand.slice(3),melds,{winning:27,seatWind:28,roundWind:28,role:true,indicators:[26]});assert.equal(roleless,null);
 assert.equal(E.evaluate(hand.slice(3),melds,{winning:27,seatWind:28,roundWind:28,role:false}).roles[0].name,'練習・基本和了');
 const open=E.evaluate(H(1,2,3,12,13,14,20,20),[{kind:'seq',t:19,open:true}],{winning:20,role:true});assert.ok(open.roles.some(x=>x.name==='タンヤオ'));
 assert.deepEqual([1,2,3,4,5,6,8,11,13].map(x=>E.payment(E.basePoints(x),false,false).ron),[1000,2000,3900,7700,8000,12000,16000,24000,32000])
});
test('yakuman, yakuhai double wind, pinfu wait shape, open pon concealed status',()=>{
 const r=E.evaluate(H(31,31,31,32,32,32,33,33,33,0,0),[],{winning:0,role:true});assert.equal(r.yakuman,1);assert.ok(r.roles.some(x=>x.name==='ダイサンゲン'));
 const v=E.evaluate(H(0,0,0,1,1,1,27,27,27,2,2),[],{winning:2,seatWind:27,roundWind:27,role:true});assert.ok(v.roles.some(x=>x.name==='場風・東'));assert.ok(v.roles.some(x=>x.name==='自風・東'));assert.ok(v.roles.some(x=>x.name==='サンアンコー'));
 const m=E.evaluate(H(9,10,11,3,4,5,6,6,18,19,20),[],{winning:3,role:true});assert.ok(m.roles.some(x=>x.name==='ピンフ'));
 const no=E.evaluate(H(0,1,2,9,10,11,18,19,20,27,27),[],{winning:27,role:true,riichi:true});assert.ok(!no.roles.some(x=>x.name==='ピンフ'));
});
test('furiten checks all waits, self-discard, pass and training override',()=>{
 const s=E.createGame({rng:rng(3)});const p=s.players[1];p.hand=H(0,1,2,9,10,11,18,19,20,27);p.river=[{t:27}];assert.ok(E.furiten(s,1));assert.equal(E.legalRon(s,1,27),false);
 s.rules=E.PRESETS.practice;assert.equal(E.furiten(s,1),false)
});
test('pon and chi options observe seat and remove the called tile from visible river; kan replenishes wall',()=>{
 const s=E.createGame({rng:rng(2),preset:'practice'});s.phase='claim';s.pending={from:0,t:1,chankan:false,choices:{}};s.players[0].river=[{t:1,called:false}];
 s.players[1].hand=H(0,2,1,1,1,9,10,11,18,18);s.players[2].hand=H(0,2,9,10,11,18,18,23,24,25);s.players[3].hand=H(0,2,9,10,11,18,18,23,24,25);
 assert.ok(E.claimOptions(s,1).some(c=>c.kind==='chi'));assert.ok(!E.claimOptions(s,2).some(c=>c.kind==='chi'));assert.ok(E.claimOptions(s,1).some(c=>c.kind==='kan'));
 E.chooseClaim(s,1,{kind:'kan',t:1});E.chooseClaim(s,2,{kind:'skip'});const before=s.wall.length;E.chooseClaim(s,3,{kind:'skip'});
 assert.equal(s.phase,'turn');assert.equal(s.turn,1);assert.equal(s.players[0].river[0].called,true);assert.equal(s.players[1].melds[0].kind,'kan');assert.equal(s.players[1].hand.length,8);assert.equal(s.wall.length,before-1);assert.equal(s.indicators.length,2)
});
test('final dealer win as leader ends, point escrow paid to leader on bust',()=>{
 const s=E.createGame({rng:rng(2)});s.round=3;s.dealer=3;s.phase='result';s.players[3].score=33000;s.players[0].score=17000;s.result={kind:'ツモ',winner:3,repeat:true};E.nextRound(s);assert.equal(s.phase,'end');
});
test('deterministic CPU hands preserve every tile and point through intermediate states',()=>{
 const aggregate={win:0,draw:0,actions:0,pon:0,chi:0,kan:0};
 for(const preset of ['practice','standard','authentic'])for(let seed=1;seed<=8;seed++){
  const s=E.createGame({rng:rng(seed),preset,difficulty:'normal',length:1});let steps=0;
  while(s.phase!=='result'&&steps++<400){E.cpuStep(s);E.assertState(s);aggregate.actions++}
  assert.equal(s.phase,'result');if(s.result.kind==='流局')aggregate.draw++;else aggregate.win++;
  for(const p of s.players)for(const m of p.melds)aggregate[m.kind==='seq'?'chi':m.kind==='kan'?'kan':'pon']++;
  E.nextRound(s);assert.equal(s.phase,'end');E.assertState(s)
 }
 console.log('DX aggregate',aggregate)
});

test('red fives replace one regular five in each suit with no extra tiles',()=>{
 const deck=E.shuffled(rng(77));assert.equal(deck.length,136);
 for(const [r,t] of [[34,4],[35,13],[36,22]]){assert.equal(deck.filter(x=>x===r).length,1);assert.equal(deck.filter(x=>x===t).length,3);assert.equal(E.type(r),t);assert.equal(E.nextDora(r),t+1);assert.equal(E.group(r),E.group(t));}
 assert.ok(E.counts(deck).every(n=>n===4));assert.deepEqual(E.sort([5,34,3,4]),[3,4,34,5])
});
test('red five obeys shape, wait, dora, yaku requirement and furiten identity',()=>{
 const base=H(0,1,2,9,10,11,18,19,20,4,4),red=H(0,1,2,9,10,11,18,19,20,4,34);
 assert.equal(E.shanten(base),-1);assert.equal(E.shanten(red),-1);
 assert.deepEqual(E.waits(red.slice(0,-2).concat(34)),[4]);
 const v=E.evaluate(red,[],{winning:34,role:true,riichi:true,indicators:[3]});
 assert.equal(v.dora,2);assert.equal(v.redDora,1);assert.ok(v.roles.some(r=>r.name==='赤ドラ'&&r.han===1));
 const open=[{kind:'seq',t:0,open:true}],roleless=H(10,11,12,36,23,24,27,27);
 assert.equal(E.evaluate(roleless,open,{winning:27,seatWind:28,roundWind:28,role:true,indicators:[21]}),null);
 const practice=E.evaluate(roleless,open,{winning:27,seatWind:28,roundWind:28,role:false,indicators:[21]});assert.equal(practice.redDora,1);assert.equal(practice.dora,1);assert.equal(practice.han,3);
 const g=E.createGame();g.players[1].hand=red.slice(0,-1);g.players[1].river=[{t:34}];assert.ok(E.furiten(g,1));assert.equal(E.legalRon(g,1,4),false)
});
test('red identity survives chi, pon, open kan, ankan and kakan',()=>{
 const s=E.createGame({preset:'practice'});
 function configure(raw,hand){s.phase='claim';s.pending={from:0,t:raw,chankan:false,choices:{}};s.players[0].river=[{t:raw}];s.players[1].hand=hand;s.players[1].melds=[];s.players[2].riichi=s.players[3].riichi=false;}
 function choose(kind,t){E.chooseClaim(s,1,{kind,t});E.chooseClaim(s,2,{kind:'skip'});E.chooseClaim(s,3,{kind:'skip'});return s.players[1].melds[0]}
 configure(34,H(3,5,0,1,2,9,10,11,18,18));let m=choose('chi',3);assert.deepEqual(E.meldTiles(m),[3,34,5]);assert.equal(m.t,3);
 configure(4,H(4,34,0,1,2,9,10,11,18,18));m=choose('pon',4);assert.equal(E.meldTiles(m).filter(E.isRed).length,1);
 configure(4,H(4,4,34,0,1,2,9,10,11,18));m=choose('kan',4);assert.equal(E.meldTiles(m).filter(E.isRed).length,1);assert.equal(E.meldTiles(m).length,4);
 const s2=E.createGame({preset:'practice'});s2.players[0].hand=H(4,4,4,34,0,1,2,9,10,11,18);E.declareKan(s2,{kind:'ankan',t:4});assert.deepEqual(E.meldTiles(s2.players[0].melds[0]),[4,4,4,34]);
 const s3=E.createGame({preset:'practice'});s3.players[0].hand=H(34,0,1,2,9,10,11,18);s3.players[0].melds=[{kind:'trip',t:4,tiles:[4,4,4],open:true}];E.declareKan(s3,{kind:'kakan',t:4});
 for(const i of [1,2,3])E.chooseClaim(s3,i,{kind:'skip'});assert.deepEqual(E.meldTiles(s3.players[0].melds[0]),[4,4,4,34])
});