import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {roleScore,complete,createBodojanPlus as create,bodojanPlusView as view,bodojanPlusAction as action,advanceBodojanPlus as advance} from '../worker/src/bodojan-plus-engine.js';
const dir=new URL('../games/bodojan/plus/',import.meta.url);
const html=fs.readFileSync(new URL('play.html',dir),'utf8');
const plain=x=>JSON.parse(JSON.stringify(x));
const cut=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const c=vm.createContext({performance,Math,window:{}});
vm.runInContext(cut('const TILE_TYPES=25','function newState(')+cut('const completionCache=new Map()','function paintCandidates(){'),c);
const fourPairs=[21,21,22,22,23,23,24,24],shosan=[21,21,21,22,22,22,23,23];
const row=(result,name)=>result?.roles.find(([key])=>key===name)?.[1];
const score=(p,h,tsumo=false,dora=-1,scoreRules=14)=>{const extra={scoreRules};Object.assign(c,{p,h,tsumo,dora,extra});const result=roleScore(p,h,tsumo,dora,true,extra);assert.deepEqual(plain(vm.runInContext('roleScore(p,h,tsumo,dora,true,extra)',c)),result);return result};

test('8-tile all-honor four-pairs score 4000 plus existing basic and Suutoitsu; distinct old Shousangen keeps 3000',()=>{
 const p={melds:[],reach:false,ippatsu:false};
 const newScore=score(p,fourPairs);assert.equal(newScore.total,6000);assert.equal(row(newScore,'ツーイーソー'),4000);assert.equal(row(newScore,'スートイツ'),1000);assert.equal(row(newScore,'ショウサンゲン'),undefined);
 const oldScore=score(p,fourPairs,false,-1,13);assert.equal(oldScore.total,2000);assert.equal(row(oldScore,'ツーイーソー'),undefined);
 assert.equal(row(score(p,fourPairs,true,21),'ドラ×2'),1000);
 assert.equal(row(score(p,fourPairs,true),'門前ツモ'),500);
 const reach=score({...p,reach:true},fourPairs);assert.equal(row(reach,'リーチ'),1000);
 const closed=score(p,shosan);assert.equal(row(closed,'ショウサンゲン'),3000);assert.equal(row(closed,'ツーイーソー'),undefined);assert.deepEqual(closed,score(p,shosan,false,-1,13));
 for(let m=1;m<=2;m++){const groups=[[21,21,21],[22,22,22]].slice(0,m);const opened=score({...p,melds:groups},shosan.slice(m*3));assert.equal(row(opened,'ショウサンゲン'),3000);assert.equal(row(opened,'ツーイーソー'),undefined);assert.deepEqual(opened,score({...p,melds:groups},shosan.slice(m*3),false,-1,13))}
 assert.equal(row(score(p,[0,0,22,22,23,23,24,24]),'ツーイーソー'),undefined);
 assert.equal(score(p,[21,21,21,21,22,22,23,23]),null);
 assert(!complete([21,21,21,21,22,22,23,23],[],false,14));
});

test('candidate cache separates rules 13/14; all-honor four-pairs candidate is considered and Shousangen stays available',()=>{
 assert(vm.runInContext("activeScoreRules=13;roleTargets([]).every(t=>t.roles.length===17)",c));
 assert(vm.runInContext("activeScoreRules=14;roleTargets([]).every(t=>t.roles.length===18)",c));
 assert(vm.runInContext("roleTargets([]).some(t=>t.roles[15])&&roleTargets([]).every(t=>!t.roles[17])",c));
 const candidates=plain(vm.runInContext("pairRoleTargets(counts([0,21,21,22,22,23,23]),Array(25).fill(4))",c));
 assert(candidates.some(t=>t.roles[17]&&t.need.map(([i])=>i).join(',')==='21,22,23,24'));
 assert(!vm.runInContext("activeScoreRules=13;pairRoleTargets(counts([0,21,21,22,22,23,23]),Array(25).fill(4)).some(t=>t.roles[17])",c));
});

const act=(g,id,a,extra={},now=g.phaseStart+1)=>action(g,id,{stamp:g.stamp,action:a,...extra},now,true);
function begin(hostNew,guestNew){
 const g=create([{id:'a',name:'A'},{id:'b',name:'B'}],'a',1);
 assert(act(g,'a','settings',{settings:{...g.settings,seats:2,length:0,dealerBonus:false,honbaBonus:false}}));
 assert(act(g,'a','cv',{cv:'ichika',aka:true,tsuuiisou:hostNew}));
 assert(act(g,'b','cv',{cv:'kiho',aka:true,tsuuiisou:guestNew}));
 assert(act(g,'a','begin',{aka:true,tsuuiisou:hostNew}));
 return g;
}
function settle(g,ron=false){
 g.phase='turn';g.phaseStart=1000;g.deadline=100000;g.turn=0;g.dealer=0;g.wall=[0,7,14,20];g.dora=0;g.uraDora=7;
 if(ron){
  g.players[0].hand=[0,1,2,7,8,9,17,24];g.players[0].drawn=24;g.players[1].hand=fourPairs.slice(0,-1);
  assert(act(g,'a','discard',{index:7,reach:false}));assert(advance(g,g.deadline));assert.equal(g.phase,'ron');assert(act(g,'b','ron',{accept:true}));
 }else{g.players[0].hand=fourPairs.slice();g.players[0].drawn=24;assert(act(g,'a','tsumo'))}
 assert.equal(g.phase,'result');assert.equal(g.players.reduce((sum,p)=>sum+p.score,0)+g.pot,50000);
 return view(g,'b');
}
test('online v14 requires both human clients, keeps old round scores, supports Ron/Tsumo and next rematch capability upgrade',()=>{
 for(const [host,guest,ver] of [[true,true,14],[false,true,13],[true,false,13]]){
  for(const ron of [true,false]){
   const g=begin(host,guest);assert.equal(g.scoreRules,ver);const pub=settle(g,ron);
   assert.equal(row(pub.results[0],'ツーイーソー'),ver===14?4000:undefined);assert.equal(pub.scoreRules,ver);
   assert(act(g,'a','aka-ready',{tsuuiisou:true},g.resultReadyAt+1));
   assert(act(g,'b','aka-ready',{tsuuiisou:true},g.resultReadyAt+1));
   assert.equal(g.scoreRules,ver);
   assert(act(g,'a','rematch',{aka:true,tsuuiisou:true},g.resultReadyAt+2));assert.equal(g.scoreRules,14);assert.equal(view(g,'b').scoreRules,14)
  }
 }
});

test('catalog, points tab, result display, candidate illustration and rules all explain unique four-honor-pairs precedence',()=>{
 const ref=vm.createContext({window:{}});vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('art.js',dir),'utf8')+fs.readFileSync(new URL('reference.js',dir),'utf8'),ref);
 const r=ref.window.PlusReference,picks=[0,1,2,3,4,5,6],full=r.roleList(picks,'all',14);
 assert(full.includes('23種類'));assert(r.roleList(picks,'4000',14).includes('ツーイーソー'));assert(r.roleList(picks,'3000',14).includes('ショウサンゲン'));assert(!r.roleList(picks,'all',13).includes('ツーイーソー'));
 assert(r.rules(picks,'roles',{},14).includes('3+3+2ならショウサンゲンを優先'));
 assert(!r.roleList(picks.slice(0,6),'all',14).includes('ツーイーソー'));
 assert.equal(r.examples.length,19);assert.deepEqual(plain(r.examples[18].flat()),fourPairs);
 const ordered=r.resultRoles([['基本の和了',1000],['スートイツ',1000],['ツーイーソー',4000]]);
 assert.equal(ordered[0][0],'ツーイーソー');assert(r.roleNameMarkup('ツーイーソー').includes('字一色'));
 assert(r.rules(picks,'play',{},14).includes('チー・カンはありません'));
});

test('v15 unifies old honor bonus, both shapes qualify at 3000 and all historic scores remain',()=>{
 const p={melds:[],reach:false,ippatsu:false};
 const pairs=score(p,fourPairs,false,-1,15);assert.equal(pairs.total,5000);assert.equal(row(pairs,'ツーイーソー'),3000);assert.equal(row(pairs,'スートイツ'),1000);
 for(let m=0;m<=2;m++){const melds=[[21,21,21],[22,22,22]].slice(0,m),r=score({...p,melds},shosan.slice(m*3),false,-1,15);assert.equal(r.total,score({...p,melds},shosan.slice(m*3),false,-1,14).total);assert.equal(row(r,'ツーイーソー'),3000);assert.equal(row(r,'ショウサンゲン'),undefined);}
 assert.equal(row(score(p,[0,0,22,22,23,23,24,24],false,-1,15),'ツーイーソー'),undefined);
 assert(vm.runInContext("activeScoreRules=15;roleTargets([]).every(t=>t.roles.length===17)&&roleTargets([]).some(t=>t.roles[15])",c));
 assert(vm.runInContext("pairRoleTargets(counts([0,21,21,22,22,23,23]),Array(25).fill(4)).some(t=>t.roles[15]&&!t.roles[17])",c));
 const ref=vm.createContext({window:{}});vm.runInContext(fs.readFileSync(new URL('../games/bodojan/reference-ui.js',import.meta.url),'utf8')+fs.readFileSync(new URL('art.js',dir),'utf8')+fs.readFileSync(new URL('reference.js',dir),'utf8'),ref);
 const r=ref.window.PlusReference,picks=[0,1,2,3,4,5,6],full=r.roleList(picks,'all',15);
 assert.equal(r.roles.length,26);assert(full.includes('22種類'));assert(!full.includes('ショウサンゲン'));assert(r.roleList(picks,'3000',15).includes('ツーイーソー'));assert(!r.roleList(picks,'4000',15).includes('ツーイーソー'));assert(r.rules(picks,'roles',{},15).includes('異なる4対子'));assert(!r.rules(picks,'roles',{},15).includes('ショウサンゲン'));
});
test('v15 new host and guest opt in; mixed clients preserve version14 until rematch',()=>{
 const g=create([{id:'a',name:'A'},{id:'b',name:'B'}],'a',1),cap={aka:true,tsuuiisou:true,honorUnified:true};
 assert(act(g,'a','settings',{settings:{...g.settings,seats:2,length:0,dealerBonus:false,honbaBonus:false}}));
 assert(act(g,'a','cv',{cv:'ichika',...cap}));assert(act(g,'b','cv',{cv:'kiho',aka:true,tsuuiisou:true}));
 assert(act(g,'a','begin',cap));assert.equal(g.scoreRules,14);settle(g);assert.equal(row(g.results[0],'ツーイーソー'),4000);
 for(const id of ['a','b'])assert(act(g,id,'aka-ready',cap,g.resultReadyAt+1));
 assert(act(g,'a','rematch',cap,g.resultReadyAt+2));assert.equal(g.scoreRules,15);settle(g);assert.equal(row(g.results[0],'ツーイーソー'),3000);assert.equal(view(g,'b').scoreRules,15);
});
