import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import vm from 'node:vm';
import {roleScore,complete,waitTiles,createBodojanPlus as create,bodojanPlusAction as action,bodojanPlusView as view,advanceBodojanPlus as advance} from '../worker/src/bodojan-plus-engine.js';
const dir=new URL('../games/bodojan/plus/',import.meta.url);
const html=fs.readFileSync(new URL('play.html',dir),'utf8'),ctx=vm.createContext({performance,Math});
vm.runInContext(html.slice(html.indexOf('const TILE_TYPES=25'),html.indexOf('function newState(')),ctx);
const base=t=>t>=25&&t<=27?4+(t-25)*7:t;
const plain=x=>JSON.parse(JSON.stringify(x));
const score=(p,h,tsumo,dora,strict,extra={})=>{
 extra={scoreRules:13,...extra};const result=roleScore(p,h,tsumo,dora,strict,extra);Object.assign(ctx,{p,h,tsumo,dora,strict,extra});
 assert.deepEqual(result,plain(vm.runInContext('roleScore(p,h,tsumo,dora,strict,extra)',ctx)));return result;
};
const row=(r,n)=>r?.roles.find(([k])=>k===n)?.[1];
test('red fives are one physical copy per colour; suit, pairs, sequences and scoring agree offline/server',()=>{
 const d=plain(vm.runInContext('plusDeck(25,13)',ctx));assert.equal(d.length,100);
 for(let t=0;t<25;t++)assert.equal(d.filter(x=>base(x)===t).length,4);
 for(const t of [25,26,27])assert.equal(d.filter(x=>x===t).length,1);
 assert(complete([2,3,25,9,10,26,18,27]));
 assert(complete([4,25,11,26,18,27,21,21]));
 assert.deepEqual(waitTiles([2,3,9,10,26,18,27]),[1,4]);
 const p={melds:[],reach:true,ippatsu:false},h=[2,3,25,9,10,26,18,27];
 for(const dora of [4,25]){const r=score(p,h,false,dora,false,{uraDora:25});assert.equal(row(r,'ドラ×1'),500);assert.equal(row(r,'裏ドラ×1'),500);assert.equal(row(r,'赤ドラ×3'),1500);assert.deepEqual(r.groups.flat().slice().sort((a,b)=>a-b),h.slice().sort((a,b)=>a-b))}
 // Open shape-only hand: aka does not satisfy yaku.
 assert.equal(score({melds:[[2,2,2]],reach:false},[7,8,9,18,27],false,27,true),null);
 const r=score({melds:[[25,4,4]],reach:false},[8,9,10,15,15],false,4,false);
 assert.equal(row(r,'赤ドラ×1'),500);assert.equal(row(r,'ドラ×3'),1500);assert.deepEqual(r.groups[0],[25,4,4]);
 const legacy=score({melds:[],reach:false},h,false,4,false,{scoreRules:12});assert.equal(row(legacy,'赤ドラ×3'),undefined);
});
const fresh=()=>create([{id:'a',name:'a'},{id:'b',name:'b'}],'a',1);
const act=(g,id,actionName,extra={},now=g.phaseStart+1)=>action(g,id,{action:actionName,stamp:g.stamp,...extra},now,true);
function start(aka=true,guest=true){
 const g=fresh();assert(act(g,'a','settings',{settings:{...g.settings,seats:2,length:0}}));
 if(aka&&guest){assert(act(g,'a','cv',{cv:'ichika',aka:true}));assert(act(g,'b','cv',{cv:'ichika',aka:true}))}
 assert(act(g,'a','begin',aka?{aka:true}:{}));return g
}
test('new hosts with compatible guests get red physical tiles; legacy/mixed rooms retain rules 12',()=>{
 for(const [aka,guest,version] of [[false,false,12],[true,false,12],[true,true,13]]){
  const g=start(aka,guest);assert.equal(g.scoreRules,version);
  const d=g.wall.concat([g.dora,g.uraDora],...g.players.map(p=>p.hand));assert.equal(d.length,100);
  for(let t=0;t<25;t++)assert.equal(d.filter(x=>base(x)===t).length,4);
  assert.equal(d.filter(t=>t>=25).length,version===13?3:0);
  const v=view(g,'a');assert.equal(v.players.filter(p=>'hand'in p).length,1);assert.equal(!!v.akaTiles,version===13);
  if(v.akaTiles){assert.equal(v.akaTiles.players.filter(p=>'hand'in p).length,1);assert.deepEqual(v.akaTiles.players[0].hand,g.players[0].hand);assert.deepEqual(v.players[0].hand,g.players[0].hand.map(base));assert(!('uraDora'in v.akaTiles));assert(!('wall'in v.akaTiles))}
 }
});
test('server red discard, Pon, furiten and visible results preserve exact physical red copy',()=>{
 const g=start();g.turn=0;g.phase='turn';g.phaseStart=1000;g.deadline=100000;g.wall=[0,2,7,9,14,17,24];g.players[0].hand=[0,2,5,7,9,14,17,25];g.players[0].drawn=25;g.players[1].hand=[4,4,0,7,9,14,17];g.players[1].drawn=null;
 assert(act(g,'a','discard',{index:7,reach:false}));assert.equal(g.last.t,25);assert(advance(g,g.deadline));assert.equal(g.phase,'pon');assert(act(g,'b','pon',{accept:true}));assert.equal(g.players[1].melds[0].filter(t=>t===25).length,1);assert.equal(g.players[1].melds[0][1],25);assert.equal(g.players[0].river[0].called,true);
 const pub=view(g,'a');assert.deepEqual(pub.players[1].melds,[[4,4,4]]);assert.deepEqual(pub.akaTiles.players[1].melds,[[4,25,4]]);assert(!('hand' in pub.akaTiles.players[1]));assert.equal(pub.akaTiles.last.t,25);
 const h=start();h.settings.furiten=true;h.turn=0;h.phase='turn';h.phaseStart=1000;h.deadline=100000;h.wall=[0,1,2,3,4,5,6];h.players[0].hand=[0,2,5,7,9,14,17,4];h.players[0].drawn=4;h.players[1].hand=[2,3,7,8,9,21,21];h.players[1].river=[{t:25,called:false,reach:false}];assert(act(h,'a','discard',{index:7,reach:false}));assert(advance(h,h.deadline));assert.notEqual(h.phase,'ron','red discarded earlier causes furiten for normal 5');
});
test('red Ron and Tsumo settlements and canonical/physical result projection are consistent',()=>{
 const g=start();g.turn=0;g.phase='turn';g.phaseStart=1000;g.deadline=100000;g.wall=[0,7,14,20];g.dora=4;g.uraDora=11;g.settings.dealerBonus=false;g.settings.honbaBonus=false;
 g.players[0].hand=[2,3,25,9,10,26,21,21];g.players[0].drawn=21;
 assert(act(g,'a','tsumo'));assert.equal(row(g.results[0],'赤ドラ×2'),1000);assert.equal(row(g.results[0],'ドラ×1'),500);assert.equal(g.players.reduce((a,p)=>a+p.score,0)+g.pot,50000);
 const v=view(g,'b');assert(v.results[0].groups.flat().every(t=>t<25));assert(v.akaTiles.results[0].groups.flat().includes(25));assert(v.akaTiles.results[0].groups.flat().includes(26));
 const h=start();h.turn=0;h.phase='turn';h.phaseStart=1000;h.deadline=100000;h.wall=[0,7,14,20];h.dora=25;h.players[0].hand=[0,2,5,7,9,14,17,26];h.players[0].drawn=26;h.players[1].hand=[9,10,0,1,2,21,21];assert(act(h,'a','discard',{index:7,reach:false}));assert(advance(h,h.deadline));assert.equal(h.phase,'ron');assert(act(h,'b','ron',{accept:true}));assert.equal(row(h.results[0],'赤ドラ×1'),500);assert.equal(view(h,'a').akaTiles.results[0].winningTile,26);assert.equal(view(h,'a').results[0].winningTile,11)
});
test('reference red number and highlight, 3 normal + 1 red, rule list and live renderer',()=>{
 const c=vm.createContext({window:{}});vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('art.js',dir),'utf8')+fs.readFileSync(new URL('reference.js',dir),'utf8'),c);
 const r=c.window.PlusReference,picks=[0,1,3,2,4,5,6];const all=r.inventory(picks,'all',13);
 for(let i=0;i<3;i++){assert.equal((all.match(new RegExp('data-tile="'+(25+i)+'"','g'))||[]).length,1);assert.equal((all.match(new RegExp('data-tile="'+(4+i*7)+'"','g'))||[]).length,3);assert(r.tile(25+i,picks).includes('pr-aka'));assert(r.tile(25+i,picks).includes('pr-dora'))}
 assert.equal((all.match(/data-tile=/g)||[]).length,100);assert(r.inventory(picks,'types',13).includes('通常3・赤1'));
 assert(r.roleList(picks,'dora',13).includes('赤ドラ'));assert(!r.roleList(picks,'dora',12).includes('赤ドラ'));assert(r.rules(picks,'roles',{},13).includes('赤ドラだけでは役必須条件'));
 assert(html.includes('dora||isRed(t)'));assert(html.includes('plus-number.plus-aka'));
});

test('actual shared tile markup uses red numerals and the ordinary dora shimmer in every display context',()=>{
 const c=vm.createContext({window:{},performance,Math});vm.runInContext(fs.readFileSync(new URL('art.js',dir),'utf8'),c);
 const cut=(from,to)=>html.slice(html.indexOf(from),html.indexOf(to));
 vm.runInContext(cut('const TILE_TYPES=25','function newState('),c);
 vm.runInContext("let picks=[0,1,3,2,4,5,6],S={dora:25};const numeralSets=['1234567','一二三四五六七','①②③④⑤⑥⑦'];"+cut('function label(t)','// Cache authored markup'),c);
 for(const t of [25,26,27])for(const cl of ['handtile','plus-meld','openface','dora-result']){
  const m=vm.runInContext('tile('+t+','+JSON.stringify(cl)+',"",false)',c);assert(m.includes('plus-number plus-aka'));assert(m.includes('dora-tile'));assert(m.includes('赤ドラ'));assert(m.includes('data-tile="'+t+'"'))
 }
 const river=vm.runInContext('riverTile(26)',c);assert(river.includes('plus-aka'));assert(river.includes('dora-tile'));assert(river.includes('river-face'));
 const normal=vm.runInContext('tile(4)',c);assert(normal.includes('dora-tile'));assert(!normal.includes('plus-number plus-aka'));
});
