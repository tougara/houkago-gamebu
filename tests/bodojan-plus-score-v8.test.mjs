import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {roleScore,plusPaymentPlan} from '../worker/src/bodojan-plus-engine.js';
const html=fs.readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8'),c=vm.createContext({});
vm.runInContext(html.slice(html.indexOf('const TILE_TYPES=25'),html.indexOf('function newState(')),c);
const p={melds:[],reach:false};
const cases=[
 ['トイトイ',[0,0,0,7,7,7,21,21],1000,2000],
 ['一色揃え',[0,1,2,3,4,5,6,6],1500,2000],
 ['二色同順',[1,2,3,8,9,10,21,21],1000,1500],
 ['二色同刻',[1,1,1,8,8,8,21,21],1500,2000],
 ['キャラ刻子',[21,21,21,0,1,2,7,7],500,800],
 ['キャラ刻子×2',[21,21,21,22,22,22,7,7],1000,1600],
 ['ホンイツ',[0,1,2,3,4,5,21,21],1000,1500],
 ['イーペーコー',[1,2,3,1,2,3,21,21],1500,2000],
 ['海底',[0,1,2,8,9,10,21,21],500,1000,true],
 ['河底',[0,1,2,8,9,10,21,21],500,1000,false],
 ['タンヤオ(中の数字)',[1,2,3,9,10,11,15,15],500,500],
 ['スートイツ',[0,0,9,9,18,18,21,21],1000,1000]
];
test('new role values, legacy rules, stacked character triplets and CPU/server parity',()=>{
 for(const [name,hand,old,latest,lastTsumo] of cases)for(const scoreRules of [5,6,7,8,9,10]){
  if(name==='スートイツ'&&scoreRules<7)continue;
  const extra={scoreRules,lastWall:lastTsumo!==undefined},tsumo=lastTsumo===true,expected=scoreRules>=9&&name==='タンヤオ(中の数字)'?800:scoreRules>=8?latest:scoreRules===5&&['二色同刻','イーペーコー'].includes(name)?1000:old;
  const server=roleScore(p,hand,tsumo,null,false,extra);
  Object.assign(c,{p,hand,tsumo,extra});
  const browser=JSON.parse(vm.runInContext('JSON.stringify(roleScore(p,hand,tsumo,null,false,extra))',c));
  assert.deepEqual(browser,server,name+':'+scoreRules);assert.equal(server.roles.find(r=>r[0]===name)?.[1],expected,name+':'+scoreRules);
  assert.equal(server.total,server.roles.reduce((sum,[,n])=>sum+n,0));
  const pay=plusPaymentPlan({base:server.total,n:4,winner:0,dealer:0,from:null,honba:2,dealerBonus:true,honbaBonus:true});
  assert.equal(pay.points,pay.payments.reduce((sum,r)=>sum+r.amount,0));
 }
});
test('role list tabs and descriptions match v8 and preserve v7',()=>{
 const ctx=vm.createContext({window:{}}),dir=new URL('../games/bodojan/plus/',import.meta.url);
 vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('art.js',dir),'utf8')+fs.readFileSync(new URL('reference.js',dir),'utf8'),ctx);
 const r=ctx.window.PlusReference,picks=[0,1,2,3,4,5,6];
 for(const [name,hand,old,latest] of cases.filter(x=>!x[0].includes('×'))){
  const row=r.roles.find(x=>x[0]===name);assert.equal(row?.[1],name==='タンヤオ(中の数字)'?800:latest,name);
 }
 for(const version of [7,8,9,10]){
  const all=r.roleList(picks,'all',version),count=version>=8?8:6;
  assert.equal((all.match(/data-pr-tab=/g)||[]).length,count);
  assert.match(r.roleList(picks,version>=8?'800':'500',version),version>=8?/2組なら＋1,600点/:/2組なら＋1,000点/);
  assert.match(r.rules(picks,'roles',{},version),version>=8?/どちらも＋1,000点/:/どちらも＋500点/);
 }
});

test('Tanyao tab changes only on rules 9 and remains in +500 for rules 8',()=>{const ctx=vm.createContext({window:{}}),dir=new URL('../games/bodojan/plus/',import.meta.url);vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('art.js',dir),'utf8')+fs.readFileSync(new URL('reference.js',dir),'utf8'),ctx);const r=ctx.window.PlusReference,p=[0,1,2,3,4,5,6];assert.match(r.roleList(p,'800',9),/タンヤオ/);assert.doesNotMatch(r.roleList(p,'500',9),/タンヤオ/);assert.match(r.roleList(p,'500',8),/タンヤオ/);assert.doesNotMatch(r.roleList(p,'800',8),/タンヤオ/)});
