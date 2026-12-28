import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {complete,waitTiles,roleScore,createBodojanPlus as create,bodojanPlusAction as action,bodojanPlusView as view,advanceBodojanPlus as advance} from '../worker/src/bodojan-plus-engine.js';
const dir=new URL('../games/bodojan/plus/',import.meta.url);
const page=fs.readFileSync(new URL('play.html',dir),'utf8');
const cut=(a,b)=>page.slice(page.indexOf(a),page.indexOf(b,page.indexOf(a)));
const ctx=vm.createContext({performance,Math});
vm.runInContext(cut('const TILE_TYPES=25','function newState(')+cut('const completionCache=new Map()','function paintCandidates(){'),ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
function compare(groups,win,tsumo=false,open=0,rules=11,strict=false){
 const melds=groups.slice(0,open),h=groups.slice(open).flat();assert(h.includes(win));h.splice(h.indexOf(win),1);h.push(win);
 const p={melds,reach:false,ippatsu:false};
 const result=roleScore(p,h,tsumo,-1,strict,{scoreRules:rules});
 Object.assign(ctx,{p,h,tsumo,rules,strict});
 assert.deepEqual(result,plain(vm.runInContext('roleScore(p,h,tsumo,-1,strict,{scoreRules:rules})',ctx)));
 return result;
}
const chanta=[[0,1,2],[11,12,13],[21,21]],jun=[[0,1,2],[11,12,13],[14,14]],honro=[[0,0,0],[21,21,21],[6,6]],mini=[[0,1,2],[3,4,5],[6,6]],pinfu=[[1,2,3],[10,11,12],[4,4]],anko=[[2,2,2],[10,10,10],[4,4]],shosan=[[21,21,21],[22,22,22],[23,23]],chinro=[[0,0,0],[7,7,7],[6,6]];
const shapeNames=['チャンタ','ジュンチャン','ホンロウトウ','ミニイッツー','ピンフ','リャンアンコー','ショウサンゲン','チンロウトウ'];
const points=[1000,1500,2000,1500,500,1500,3000,4000];
const testCases=[[chanta,13],[jun,13],[honro,6],[mini,6],[pinfu,3],[anko,4],[shosan,23],[chinro,6]];
const role=(r,name)=>r?.roles.find(([n])=>n===name)?.[1];
test('eight role awards agree on offline and server, without changing legacy scores',()=>{
 for(let i=0;i<testCases.length;i++){
  const [gs,win]=testCases[i],r=compare(gs,win);
  assert.equal(role(r,shapeNames[i]),points[i],shapeNames[i]);
  for(const v of [5,6,7,8,9,10])assert.equal(role(compare(gs,win,false,0,v),shapeNames[i]),undefined);
 }
});
test('mixed/pure terminals and three characters exclude duplicate bonuses; legal existing combinations stay',()=>{
 const a=compare(chanta,13),b=compare(jun,13),c=compare(honro,6),d=compare(shosan,23,false,1),e=compare(chinro,6,true);
 assert.equal(role(a,'ジュンチャン'),undefined);assert.equal(role(b,'チャンタ'),undefined);
 for(const r of [d,e])assert.equal(role(r,'ホンロウトウ'),undefined);
 assert.equal(role(c,'チンロウトウ'),undefined);
 assert.equal(d.total,7600);assert.equal(role(d,'トイトイ'),2000);assert.equal(role(d,'キャラ刻子×2'),1600);
 assert.equal(e.total,11000);assert.equal(role(e,'二色同刻'),2000);
 const four=compare([[0,0],[6,6],[7,7],[21,21]],21);assert.equal(role(four,'スートイツ'),1000);assert.equal(role(four,'ホンロウトウ'),2000);
 const pureFour=compare([[0,0],[6,6],[7,7],[13,13]],13);assert.equal(role(pureFour,'チンロウトウ'),4000);assert.equal(role(pureFour,'ホンロウトウ'),undefined);
 const allHonor=compare([[21,21],[22,22],[23,23],[24,24]],24);assert.equal(role(allHonor,'ホンロウトウ'),undefined);assert.equal(role(allHonor,'ショウサンゲン'),undefined);
});
test('pinfu respects actual two-sided wait; ryan anko requires two concealed triplets',()=>{
 for(const t of [1,3,10,12])assert.equal(role(compare(pinfu,t),'ピンフ'),500);
 for(const t of [2,11,4])assert.equal(role(compare(pinfu,t),'ピンフ'),undefined);
 const edge=[[0,1,2],[11,12,13],[4,4]];
 for(const t of [2,11])assert.equal(role(compare(edge,t),'ピンフ'),undefined);
 const honorPair=[[1,2,3],[10,11,12],[21,21]];assert.equal(role(compare(honorPair,3),'ピンフ'),undefined);
 for(const t of [2,10]){assert.equal(role(compare(anko,t),'リャンアンコー'),undefined);assert.equal(role(compare(anko,t,true),'リャンアンコー'),1500)}
 assert.equal(role(compare(anko,4),'リャンアンコー'),1500);
 assert.equal(role(compare(anko,4,false,1),'リャンアンコー'),undefined);
});
test('role-required Pon can now win chanta/junchan but cannot in scoreRules10; caches isolated',()=>{
 const m=[[0,0,0]],h=[11,12,13,7,7],rest=h.slice(0,-1);
 assert(complete(h,m,true,11));assert(!complete(h,m,true,10));
 assert(waitTiles(rest,m,25,true,11).includes(7));assert(!waitTiles(rest,m,25,true,10).includes(7));
 assert.equal(role(compare([m[0],[11,12,13],[7,7]],7,false,1,11,true),'ジュンチャン'),1500);
 Object.assign(ctx,{h:rest,m});
 for(const rules of [10,11,10,11]){
  ctx.rules=rules;assert.deepEqual(plain(vm.runInContext('waitTiles(h,m,true,rules)',ctx)),waitTiles(rest,m,25,true,rules));
  assert.equal(vm.runInContext('qualityFor(h,m,true,25,rules)',ctx),rules===11?4:2);
 }
 // Finishing target cache includes the scoring version.
 assert(vm.runInContext("activeScoreRules=10;roleTargets([]).every(t=>t.roles.length===9)",ctx));
 assert(vm.runInContext("activeScoreRules=11;roleTargets([]).every(t=>t.roles.length===17)",ctx));
 assert(vm.runInContext("roleTargets([]).some(t=>t.roles[13]&&t.pinfu.length)",ctx));
});
test('reference shows latest roles in descending points, old match hides them',()=>{
 const c=vm.createContext({window:{}});vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('art.js',dir),'utf8')+fs.readFileSync(new URL('reference.js',dir),'utf8'),c);
 const r=c.window.PlusReference,picks=[0,1,2,3,4,5,6],old=r.roleList(picks,'all',10),html=r.roleList(picks,'all',11);
 for(const n of shapeNames){assert(!old.includes(n));assert(html.includes(n));assert(r.roleNameMarkup(n).includes('<small'));assert(r.resultRoles([['リーチ',1000],[n,points[shapeNames.indexOf(n)]]])[0][0]===n)}
 assert(html.includes('22種類'));assert(html.includes('data-pr-count="10"'));assert(html.indexOf('チンロウトウ')<html.indexOf('ショウサンゲン'));
 assert.equal(r.examples.length,19);
 for(let i=0;i<8;i++){const gs=plain(r.examples[10+i]),win= i===4?3:i===5?4:gs.flat().at(-1);assert.equal(role(compare(gs,win),shapeNames[i]),points[i])}
});
test('real server settlement: old and new rooms retain rules until rematch',()=>{
 for(const rules of [10,11]){
  const g=create([{id:'a',name:'A'},{id:'b',name:'B'}],'a',1);
  assert(action(g,'a',{stamp:g.stamp,action:'settings',settings:{...g.settings,seats:2,length:0,dealerBonus:false,honbaBonus:false}},2));
  assert(action(g,'a',{stamp:g.stamp,action:'begin'},3));g.scoreRules=rules;g.phase='turn';g.phaseStart=4;g.deadline=9999;g.dealer=0;g.turn=0;g.wall=[20,24,22,12];g.dora=20;g.uraDora=22;
  g.players[0].hand=shosan.flat();g.players[0].drawn=23;
  assert(action(g,'a',{stamp:g.stamp,action:'tsumo'},5));
  assert.equal(role(g.results[0],'ショウサンゲン'),rules===11?3000:undefined);
  assert.equal(g.players.reduce((s,p)=>s+p.score,0)+g.pot,50000);
  assert.equal(view(g,'b').scoreRules,rules);
  assert(action(g,'a',{stamp:g.stamp,action:'rematch'},g.resultReadyAt+1));
  assert.equal(g.scoreRules,12);
 }
});
