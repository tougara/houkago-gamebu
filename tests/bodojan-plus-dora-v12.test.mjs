import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {roleScore,complete,createBodojanPlus as create,bodojanPlusAction as action,bodojanPlusView as view} from '../worker/src/bodojan-plus-engine.js';
const dir=new URL('../games/bodojan/plus/',import.meta.url);
const html=fs.readFileSync(new URL('play.html',dir),'utf8');
const ctx=vm.createContext({performance,Math});
vm.runInContext(html.slice(html.indexOf('const TILE_TYPES=25'),html.indexOf('function newState(')),ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
const score=(p,h,tsumo,dora,strict,extra)=>{
 const result=roleScore(p,h,tsumo,dora,strict,extra);
 Object.assign(ctx,{p,h,tsumo,dora,strict,extra});
 assert.deepEqual(result,plain(vm.runInContext('roleScore(p,h,tsumo,dora,strict,extra)',ctx)));
 return result;
};
const row=(r,n)=>r?.roles.find(([k])=>k===n)?.[1];
test('12 increases both dora and ura to 500 per tile; 11 and earlier stay 300',()=>{
 const h=[0,1,2,7,8,9,21,21],p={melds:[],reach:true};
 for(const rules of [5,6,7,8,9,10,11,12]){
  const points=rules>=12?500:300;
  const s=score(p,h,false,21,false,{scoreRules:rules,uraDora:21});
  assert.equal(row(s,'ドラ×2'),points*2);assert.equal(row(s,'裏ドラ×2'),points*2);
  const noReach=score({...p,reach:false},h,false,21,false,{scoreRules:rules,uraDora:21});
  assert.equal(row(noReach,'ドラ×2'),points*2);assert.equal(row(noReach,'裏ドラ×2'),undefined);
 }
 const current=score({melds:[[21,21,21]],reach:false},[0,1,2,7,7],false,21,true,{scoreRules:12});
 assert.equal(row(current,'ドラ×3'),1500);assert.equal(row(current,'キャラ刻子'),800);
 const noYaku=score({melds:[[2,2,2]],reach:false},[7,8,9,15,15],false,15,true,{scoreRules:12});
 assert.equal(noYaku,null,'dora alone is not a valid open yaku');
});
test('live online new round 12 and legacy 11 settle separately; rematch updates without changing saved results',()=>{
 for(const rules of [11,12]){
  const g=create([{id:'a',name:'A'},{id:'b',name:'B'}],'a',1);
  assert(action(g,'a',{stamp:g.stamp,action:'settings',settings:{...g.settings,seats:2,length:0,dealerBonus:false,honbaBonus:false}},2));
  assert(action(g,'a',{stamp:g.stamp,action:'begin'},3));assert.equal(g.scoreRules,12);
  g.scoreRules=rules;g.phase='turn';g.phaseStart=4;g.deadline=9999;g.dealer=0;g.turn=0;g.wall=[20,24,22,12];g.dora=21;g.uraDora=21;
  g.players[0].hand=[0,1,2,7,8,9,21,21];g.players[0].drawn=21;g.players[0].reach=true;g.players[0].score=24000;g.pot=1000;
  assert(action(g,'a',{stamp:g.stamp,action:'tsumo'},5));
  const points=rules===12?1000:600;
  assert.equal(row(g.results[0],'ドラ×2'),points);assert.equal(row(g.results[0],'裏ドラ×2'),points);
  assert.equal(g.players.reduce((s,p)=>s+p.score,0)+g.pot,50000);
  assert.equal(view(g,'b').scoreRules,rules);
  assert(action(g,'a',{stamp:g.stamp,action:'rematch'},g.resultReadyAt+1));assert.equal(g.scoreRules,12);
 }
});
test('role labels preserve scoring keys, amounts, and dora/ura names; current vs legacy rule text matches scoring',()=>{
 const c=vm.createContext({window:{}});vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('art.js',dir),'utf8')+fs.readFileSync(new URL('reference.js',dir),'utf8'),c);
 const r=c.window.PlusReference,picks=[0,1,2,3,4,5,6];
 for(const [key,label] of [['二色同順','ニショクドウジュン'],['二色同刻','ニショクドウコウ'],['キャラ刻子','キャラコーツ'],['門前ツモ','メンゼンツモ'],['一発','一発']]){
  assert.equal(r.roleLabel(key),label);assert.equal(r.roleLabel(key,true),label);assert.equal(r.roleKey(key),key);assert.equal(r.roleKey(label),key);assert(r.roleNameMarkup(key).includes(key));assert(r.roleNameMarkup(key).startsWith(label));
 }
 for(const n of ['基本の和了','ドラ','裏ドラ','裏ドラ×2'])assert.equal(r.roleLabel(n,true),n);
 assert.equal(r.roleLabel('キャラ刻子×2',true),'キャラコーツ×2');
 for(const ver of [5,7,11,12]){
  const per=ver>=12?'500':'300',total=ver>=12?'1,000':'600',list=r.roleList(picks,'dora',ver),rules=r.rules(picks,'roles',{},ver);
  assert(list.includes('1枚 ＋'+per+'点'));assert(list.includes('2枚あるので＋'+total+'点'));
  assert(rules.includes('同じ牌1枚につき＋'+per+'点'));
  assert(!r.rules(picks,'reach',{},ver).includes('崩れる牌は暗く表示'));
  assert(r.roleList(picks,'base',ver).includes('異なる対子4組')===(ver>=7));
  if(ver<11)assert(!r.roleList(picks,'all',ver).includes('ショウサンゲン'));
 }
 const latest=r.rules(picks,'roles',{},12);assert(latest.includes('両方の形を一度には加算しません'));assert(latest.includes('チャンタとジュンチャン'));assert(latest.includes('ドラと裏ドラが同じ牌なら両方加点'));
 assert(r.rules(picks,'play',{},12).includes('ポンしていない手は、リーチや別の役がなくても形がそろえば和了'));
});
