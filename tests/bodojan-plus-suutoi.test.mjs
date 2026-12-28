import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {complete,waitTiles,roleScore,createBodojanPlus as create,bodojanPlusAction as action,bodojanPlusView as view,advanceBodojanPlus as advance} from '../worker/src/bodojan-plus-engine.js';
const html=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
const worker=readFileSync(new URL('../worker/src/bodojan-plus-engine.js',import.meta.url),'utf8');
const cut=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const context=vm.createContext({performance,Math});
vm.runInContext(cut('const TILE_TYPES=25','function newState(')+cut('function pairRoleTargets(','const candidateCache='),context);
const wctx=vm.createContext({performance,Math,crypto});
vm.runInContext(worker.replace(/export\s+(?=(?:const|function)\b)/g,'').replace(/export\s+\{[^}]*\};/g,''),wctx);
const plain=x=>JSON.parse(JSON.stringify(x));
const run=(ctx,e,vars={})=>{Object.assign(ctx,vars);return plain(vm.runInContext(e,ctx))};
const pairs=[0,0,9,9,18,18,21,21],rest=pairs.slice(0,-1),normal=[0,1,2,7,8,9,21,21];
const p={melds:[],reach:false};
function comparison(h,scoreRules=7,melds=[],strict=false,tsumo=false,extra={}){
 const w=roleScore({...p,melds},h,tsumo,-1,strict,{scoreRules,...extra});
 const o=run(context,'roleScore(p,h,tsumo,-1,strict,{scoreRules,...extra})',{p:{...p,melds},h,tsumo,strict,scoreRules,extra});
 assert.deepEqual(w,o);return w
}
test('exactly four distinct closed pairs: alternate win, not quad or open, old rounds unchanged',()=>{
 assert(complete(pairs));assert(complete(pairs,[],true));assert(!complete(pairs,[],false,6));assert(!complete(pairs,[],false,5));
 for(const h of [[0,0,0,0,9,9,18,18],[0,0,0,9,9,18,18,21]])assert(!complete(h),h.join(','));
 assert(!complete([0,0,9,9,18],[[21,21,21]]));
 assert(complete(normal));assert(complete(normal,[],false,6));
 assert.equal(comparison(pairs).total,2000);
 assert.deepEqual(comparison(pairs).groups,[[0,0],[9,9],[18,18],[21,21]]);
 assert.equal(comparison(pairs,6),null);
});
test('only compatible roles add together and ambiguous 3+3+2 keeps the higher legal interpretation',()=>{
 const mixed=[1,1,3,3,21,21,22,22],simple=[1,1,3,3,8,8,15,15],dupeSeq=[1,1,2,2,3,3,21,21];
 assert.deepEqual(comparison(mixed).roles,[['基本の和了',1000],['ホンイツ',1000],['スートイツ',1000]]);
 assert.deepEqual(comparison(simple).roles,[['基本の和了',1000],['タンヤオ(中の数字)',500],['スートイツ',1000]]);
 const amb=comparison(dupeSeq);assert(amb.roles.some(([n])=>n==='イーペーコー'));assert(!amb.roles.some(([n])=>n==='スートイツ'));
 const allHonor=comparison([21,21,22,22,23,23,24,24]);assert.deepEqual(allHonor.roles,[['基本の和了',1000],['スートイツ',1000]]);
 const reach=roleScore({...p,reach:true,ippatsu:true},pairs,true,21,false,{uraDora:9,lastWall:true});
 assert.deepEqual(reach.roles,[['基本の和了',1000],['リーチ',1000],['一発',500],['海底',1000],['門前ツモ',500],['スートイツ',1000],['ドラ×2',1000],['裏ドラ×2',1000]]);
 assert.equal(reach.total,7000);
});
test('four-pair waits, riichi, timeout discard and all CPU levels match server; legacy caches isolated',()=>{
 assert.deepEqual(waitTiles(rest),[21]);assert.deepEqual(waitTiles(rest,[],25,false,6),[]);
 const player={hand:[...rest,24],melds:[],reach:false,score:25000},h=player.hand;
 for(const [rules,expected] of [[7,[6,7]],[6,[]],[7,[6,7]]]){
  assert.deepEqual(run(context,'reachOptions(fixture,rules)',{fixture:player,rules}),expected);
  assert.deepEqual(run(wctx,'reachOptions(fixture,25,rules)',{fixture:player,rules}),expected);
 }
 const info={available:Array(25).fill(4),ownRiver:null,threats:[],furiten:false,dora:null};
 info.available[24]=0;
 for(const level of ['easy','normal','hard']){
  const args={h,level,info};
  const expr="cpuDiscardPlan(h,[],25,false,level,info,()=>0,7)";
  const a=run(context,expr,args),b=run(wctx,expr,args);
  assert.deepEqual(a,b);assert(a.w.length);if(level==='hard')assert.equal(h[a.i],24);
 }
});
test('candidate chooses available distinct pairs and misses minimum, including compatible mixed/simples',()=>{
 const h=[0,0,9,9,18,18,21],a=Array(25).fill(0),available=Array(25).fill(4);
 h.forEach(t=>a[t]++);available[21]=0;
 const targets=run(context,'pairRoleTargets(a,available,25)',{a,available});
 assert(targets.length&&targets.length<20);
 for(const t of targets){assert.equal(t.need.length,4);assert.equal(new Set(t.need.map(x=>x[0])).size,4);assert(t.need.every(([i,n])=>n===2&&n-a[i]<=available[i]));assert.equal(t.roles[8],1)}
 assert(targets.some(t=>t.roles[4]));assert(targets.some(t=>t.roles[6]));
});
function fresh(rules=7){
 const g=create([{id:'p0',name:'P0'},{id:'p1',name:'P1'}],'p0',1);
 assert(action(g,'p0',{stamp:g.stamp,action:'settings',settings:{...g.settings,seats:2,length:0,dealerBonus:false,honbaBonus:false}},2));
 assert(action(g,'p0',{stamp:g.stamp,action:'begin'},3));g.scoreRules=rules;g.phase='turn';g.phaseStart=4;g.deadline=9999;g.dealer=0;g.turn=0;g.wall=[20,23,24,22,12];g.dora=20;g.uraDora=22;
 for(const x of g.players){x.hand=[2,4,6,8,10,12,14];x.melds=[];x.river=[];x.drawn=null;x.reach=false;x.ippatsu=false;x.score=25000}
 return g
}
const act=(g,i,actionName,extra={})=>action(g,'p'+i,{stamp:g.stamp,action:actionName,...extra},g.phaseStart+1);
test('real Worker ron/tsumo and furiten, legacy version remains operative until rematch',()=>{
 for(const rules of [5,6,7]){
  const g=fresh(rules);g.players[0].hand=pairs.slice();g.players[0].drawn=21;assert.equal(act(g,0,'tsumo'),rules===7);
  if(rules===7){assert(g.results[0].roles.some(([n,v])=>n==='スートイツ'&&v===1000));assert.equal(g.results[0].points,2500);assert.equal(g.players.reduce((s,p)=>s+p.score,0)+g.pot,50000);assert.equal(view(g,'p1').results[0].groups.length,4)}
  else assert.equal(view(g,'p0').scoreRules,rules);
 }
 const g=fresh();g.players[0].hand=[2,4,6,8,10,12,14,21];g.players[0].drawn=21;g.players[1].hand=rest.slice();
 assert(act(g,0,'discard',{index:7,reach:false}));assert(advance(g,g.deadline));assert.equal(view(g,'p1').myOffer,'ron');assert(act(g,1,'ron',{accept:true}));assert.equal(g.results[0].points,2000);
 const old=fresh(6);old.players[0].hand=[2,4,6,8,10,12,14,21];old.players[0].drawn=21;old.players[1].hand=rest.slice();
 assert(act(old,0,'discard',{index:7,reach:false}));assert(advance(old,old.deadline));assert.notEqual(view(old,'p1').myOffer,'ron');
 const f=fresh();f.settings.furiten=true;f.players[0].hand=[2,4,6,8,10,12,14,21];f.players[0].drawn=21;f.players[1].hand=rest.slice();f.players[1].river=[{t:21,called:false}];
 assert(act(f,0,'discard',{index:7,reach:false}));assert(advance(f,f.deadline));assert.notEqual(view(f,'p1').myOffer,'ron');
 const legacy=fresh(6);legacy.players[0].hand=normal.slice();legacy.players[0].drawn=21;assert(act(legacy,0,'tsumo'));assert(legacy.plan.finished);assert.equal(legacy.scoreRules,6);
 assert(action(legacy,'p0',{action:'rematch',stamp:legacy.stamp},legacy.resultReadyAt+1));assert.equal(legacy.scoreRules,12);
});
test('role list and rule explanation new version only, example score and four separate pairs',()=>{
 const c=vm.createContext({window:{}}),dir=new URL('../games/bodojan/plus/',import.meta.url);
 vm.runInContext(readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+readFileSync(new URL('art.js',dir),'utf8')+readFileSync(new URL('reference.js',dir),'utf8'),c);
 const r=c.window.PlusReference,picks=[0,1,2,3,4,5,6];
 assert(r.roleList(picks,'1000',7).includes('スートイツ'));assert(!r.roleList(picks,'1000',6).includes('スートイツ'));
 assert(r.rules(picks,'play',{},7).includes('スートイツ'));assert(!r.rules(picks,'play',{},6).includes('スートイツ'));
 assert.equal(r.roleResultReading('スートイツ'),'（四対子）');assert.equal(r.examples[9].length,4);
});
