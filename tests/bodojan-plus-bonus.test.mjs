import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createBodojanPlus as create,bodojanPlusAction as action,bodojanPlusView as view,advanceBodojanPlus as advance,roleScore,plusPaymentPlan} from '../worker/src/bodojan-plus-engine.js';
const html=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
const cut=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const plain=x=>JSON.parse(JSON.stringify(x));
const run=(source,context)=>vm.runInNewContext(source,context);
const pay=options=>plusPaymentPlan({base:2500,n:4,winner:1,dealer:0,from:null,...options});
const amounts=x=>x.payments.map(p=>p.amount);

test('parent multiplier and honba are independent, preserve old scores, and use 100-point upward rounding',()=>{
 const base=2500;
 assert.deepEqual(amounts(pay({})),[900,900,900]);
 assert.deepEqual(amounts(pay({dealerBonus:true})),[1300,700,700]);
 assert.deepEqual(amounts(pay({winner:0,dealerBonus:true})),[1300,1300,1300]);
 assert.deepEqual(amounts(pay({winner:0,from:1,dealerBonus:true})),[3800]);
 assert.deepEqual(amounts(pay({winner:1,from:0,dealerBonus:true})),[base]);
 assert.deepEqual(amounts(pay({honbaBonus:true,honba:2})),[1100,1100,1100]);
 assert.deepEqual(amounts(pay({honbaBonus:true,honba:2,from:3})),[3100]);
 assert.deepEqual(amounts(pay({dealerBonus:true,honbaBonus:true,honba:2})),[1500,900,900]);
 assert.deepEqual(amounts(pay({winner:0,from:1,dealerBonus:true,honbaBonus:true,honba:2})),[4400]);
 assert.deepEqual(amounts(pay({n:3,dealerBonus:true})),[1700,900]);
 assert.deepEqual(amounts(pay({n:2,dealerBonus:true})),[2500]);
 assert.deepEqual(amounts(pay({n:2,winner:0,dealerBonus:true,honbaBonus:true,honba:2})),[4000]);
});

test('offline and authoritative payment plans agree for all seats, methods, bonus combinations and honba counts',()=>{
 const c={};run(cut('function plusPaymentPlan(','function resultData('),c);
 for(const n of [2,3,4])for(let dealer=0;dealer<n;dealer++)for(let winner=0;winner<n;winner++)for(const from of [null,...Array.from({length:n},(_,i)=>i).filter(i=>i!==winner)])for(const dealerBonus of [false,true])for(const honbaBonus of [false,true])for(const honba of [0,1,3])for(const base of [1000,1300,2500,3700,5900]){
  const options={base,n,winner,dealer,from,dealerBonus,honbaBonus,honba};
  const server=plusPaymentPlan(options);
  assert.deepEqual(plain(c.plusPaymentPlan(options)),server);
  assert.equal(server.points,server.payments.reduce((sum,p)=>sum+p.amount,0));
  assert.equal(server.points,base+server.adjustments.reduce((sum,p)=>sum+p[1],0));
  assert.equal(server.payments.length,from===null?n-1:1);
  for(const p of server.payments){assert.notEqual(p.i,winner);assert.equal(p.amount%100,0);}
  if(!dealerBonus&&!honbaBonus){
   if(from===null)assert.equal(server.points,Math.ceil(base/((n-1)*100))*100*(n-1));
   else assert.equal(server.points,base);
  }
 }
});

function fresh(n){
 const g=create(Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i})),'p0',1000);
 assert(action(g,'p0',{stamp:g.stamp,action:'settings',settings:{...g.settings,seats:n}},1001));
 g.phase='turn';g.phaseStart=1000;g.deadline=55000;g.dealer=0;g.turn=1;g.honba=2;g.pot=0;g.settings.dealerBonus=true;g.settings.honbaBonus=true;g.settings.multi=true;
 g.wall=[24,23,22,20];g.dora=20;g.uraDora=21;g.players.forEach(p=>{p.hand=[2,4,6,8,10,12,14];p.score=25000;p.reach=false;p.melds=[];p.river=[];p.drawn=null;p.reserve=20000});
 return g
}
const act=(g,i,a,extra={})=>action(g,'p'+i,{stamp:g.stamp,action:a,...extra},g.phaseStart+1);
const completeHand=[0,1,2,7,8,9,21,21];
test('real Worker tsumo action charges parent and children accurately and the result view exposes the full breakdown',()=>{
 for(const n of [2,3,4])for(const winner of [0,1]){
  const g=fresh(n);g.turn=winner;g.players[winner].hand=completeHand.slice();g.players[winner].drawn=21;
  const sc=roleScore(g.players[winner],completeHand,true,g.dora);
  const expected=plusPaymentPlan({base:sc.total,n,winner,dealer:g.dealer,from:null,honba:2,dealerBonus:true,honbaBonus:true});
  assert(act(g,winner,'tsumo'));assert.equal(g.phase,'result');
  assert.equal(g.results[0].points,expected.points);assert.deepEqual(g.results[0].adjustments,expected.adjustments);
  assert.equal(g.players[winner].score,25000+expected.points);
  for(const p of expected.payments)assert.equal(g.players[p.i].score,25000-p.amount);
  assert.equal(g.players.reduce((sum,p)=>sum+p.score,0)+g.pot,n*25000);
  const client=view(g,'p0').results[0];assert.deepEqual(client.adjustments,expected.adjustments);
  assert.deepEqual(client.paymentShares,expected.paymentShares??undefined);
 }
});
test('simultaneous parent and child ron each get the configured honba, only first winner gets the existing pot',()=>{
 const g=fresh(4);g.players[1].hand.push(21);g.players[0].hand=completeHand.slice(0,-1);g.players[2].hand=completeHand.slice(0,-1);g.players[3].hand=[1,3,6,8,10,12,14];g.players[3].score-=1000;g.pot=1000;
 assert(act(g,1,'discard',{index:7,reach:false}));assert(advance(g,g.deadline));assert.equal(g.phase,'ron');
 assert(act(g,0,'ron',{accept:true}));assert(act(g,2,'ron',{accept:true}));assert.equal(g.phase,'result');
 assert.equal(g.results.length,2);assert.equal(g.results[0].pot,1000);assert.equal(g.results[1].pot,undefined);assert.equal(g.pot,0);
 for(const r of g.results){
  const base=r.roles.reduce((sum,x)=>sum+x[1],0);
  const expected=plusPaymentPlan({base,n:4,winner:r.i,dealer:g.dealer,from:1,honba:2,dealerBonus:true,honbaBonus:true});
  assert.equal(r.points,expected.points);assert.deepEqual(r.adjustments,expected.adjustments);
  assert.equal(g.players[r.i].score,25000+r.points+(r.pot||0));
 }
 assert.equal(g.players[1].score,25000-g.results.reduce((sum,r)=>sum+r.points,0));
 assert.equal(g.players.reduce((sum,p)=>sum+p.score,0),100000);
});
test('offline resultData uses the same transfers and presents the sum of roles, adjustment and honba without mislabeling them',()=>{
 const S={n:3,dealer:0,honba:2,dealerBonus:true,honbaBonus:true,players:Array.from({length:3},(_,i)=>({score:25000,name:'P'+i,hand:completeHand.slice(),melds:[],reach:false,drawn:21})),pot:0,winFrom:null};
 const c={S,liveWinScore:(p,hand,tsumo)=>roleScore(p,hand,tsumo,20),validTile:()=>false,planRound:()=>{},PlusReference:{roleLabel:n=>n,roleResultReading:()=>'',resultRoles:rows=>rows.slice()},avatar:()=>'',avatarIds:[0,1,2],NAMES:['A','B','C'],formatPoints:n=>String(n),tile:()=>'',plusWinTier:()=>'',BodojanResultDetail:{panel:opts=>opts},escapePlusName:x=>x};
 run(cut('function plusPaymentPlan(','function endRoundPlan('),c);
 run(cut('function plusResultNote(','function showResult('),c);
 const r=c.resultData([1],true)[0];
 const panel=c.plusWinPanel(r),sum=panel.rows.reduce((v,[,n])=>v+n,0);
 assert.equal(sum,panel.amount);assert.equal(panel.amount,r.points);
 assert.ok(panel.rows.some(([n])=>n==='本場ボーナス ×2'));
 assert.match(c.plusResultNote(),/ツモ支払い：親 .*点・子 .*点/);
 assert.equal(S.players.reduce((sum,p)=>sum+p.score,0),75000);
 // Old in-flight results may not carry adjustments; retain their legacy rounding row.
 const old=c.plusWinPanel({i:1,points:2700,roles:[['基本の和了',2500]],groups:[]});
 assert.equal(old.rows.at(-1)[0],'ツモ配分の端数調整');assert.equal(old.rows.at(-1)[1],200)
});
