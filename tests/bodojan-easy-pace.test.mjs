import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const variants=[
 ['base','games/bodojan/index.html','worker/src/bodojan-engine.js',[0,0,0,1,1,1,2,2],2],
 ['plus','games/bodojan/plus/play.html','worker/src/bodojan-plus-engine.js',[0,1,2,7,8,9,21],21]
];
function build(path,plus){
 const context=vm.createContext({crypto:webcrypto,Math,performance});
 vm.runInContext(read(path).replace(/export\s+(?=(?:const|function)\b)/g,'').replace(/export\s+\{[^}]*\};/g,''),context);
 const a=vm.runInContext(plus?'({create:createBodojanPlus,action:bodojanPlusAction,advance:advanceBodojanPlus,cpuAcceptWin,cpuThinkDelay})':'({create:createBodojan,action:bodojanAction,advance:advanceBodojan,cpuAcceptWin,cpuThinkDelay,evaluate})',context);
 const fixed=n=>{context.crypto={getRandomValues(a){a.fill(n);return a}}};
 return {a,fixed};
}
for(const [name,page,server,waiting,tile] of variants){
 const plus=name==='plus',html=read(page);
 test(name+': CPU acceptance and variable thinking delay match the offline renderer, normal/hard always accept',()=>{
  const {a}=build(server,plus);
  const code=html.match(/function cpuThinkDelay\([\s\S]*?\n\}/)[0]+html.match(/function cpuAcceptWin\([\s\S]*?\n\}/)[0];
  const c=vm.createContext({Math});vm.runInContext(code,c);
  const offline=vm.runInContext('({cpuThinkDelay,cpuAcceptWin})',c);
  for(const kind of ['ron','tsumo'])for(const level of ['easy','normal','hard',undefined])for(const remaining of [0,12,13,60])for(let i=0;i<100;i++){
   assert.equal(a.cpuAcceptWin(level,kind,remaining,4,()=>i/100),offline.cpuAcceptWin(level,kind,remaining,4,()=>i/100));
   if(level!=='easy')assert.equal(a.cpuAcceptWin(level,kind,remaining,4,()=>i/100),true);
  }
  // Rule 3/10 enables stronger late acceptance; old rounds stay exactly as they were.
  for(const seats of [2,3,4])for(const remaining of [0,seats*3,seats*3+1,60])for(const kind of ['ron','tsumo'])for(const boost of [false,true]){
   const expected=remaining>seats*3?(plus?35:kind==='ron'?25:20):boost?(kind==='ron'?75:80):plus?(kind==='ron'?55:60):(kind==='ron'?50:45);
   let hits=0;
   for(let i=0;i<100;i++){const got=a.cpuAcceptWin('easy',kind,remaining,seats,()=>i/100,boost);assert.equal(got,offline.cpuAcceptWin('easy',kind,remaining,seats,()=>i/100,boost));hits+=Number(got)}
   assert.equal(hits,expected);
  }
  assert.equal(a.cpuAcceptWin('easy','ron',60,4,()=>0),true);
  assert.equal(a.cpuAcceptWin('easy','ron',60,4,()=>.99),false);
  for(const reached of [true,false])for(const x of [0,.14,.15,.5,.99]){
   const delay=a.cpuThinkDelay(reached,()=>x);assert.equal(delay,offline.cpuThinkDelay(reached,()=>x));
   assert.ok(reached?delay>=750&&delay<950:x<.15?delay>=1600&&delay<2150:delay>=1050&&delay<1450);
  }
 });
 function rig({level='easy',from=1,ron=false}={}){
  const {a,fixed}=build(server,plus);
  const g=a.create([{id:'p0',name:'human'},{id:'p1',name:'cpu'}],'p0',1000);
  g.players=g.players.slice(0,2);g.players[1].cpu=true;
  Object.assign(g.settings,{seats:2,length:0,furiten:true,cpuDifficulty:level});
  assert.equal(g.settings.limit,300);
  assert.ok(a.action(g,'p0',{stamp:g.stamp,action:'begin'},1001,true));
  Object.assign(g,{turn:from,dealer:0,phase:'turn',phaseStart:10000,deadline:11000,initialDealer:false,wall:Array(15).fill(6)});
  g.players.forEach((p,i)=>{
   let h=i===from&&!ron?waiting.concat(tile):ron&&i===1?waiting.slice():plus?[0,2,4,7,9,11,14]:[3,4,5,6,7,8,9,10];
   if(plus){Object.assign(p,{hand:h,melds:[],meldSources:[],river:[],reach:i===1||!ron&&i===from,drawn:i===from&&!ron?tile:null,furitenPassed:false,ippatsu:false,reserve:20000})}
   else Object.assign(p,{h,d:[],reach:i===1||!ron&&i===from,first:false,initial:false,drawn:i===from&&!ron,furitenPassed:false,reserve:20000});
  });
  if(ron){g.phase='resolve';if(plus){g.last={from:0,t:tile,index:0};g.players[0].river=[{t:tile,called:false}]}
   else {g.last={i:0,t:tile};g.players[0].d=[{t:tile}];g.ron={from:0,t:tile,offers:[{i:1,r:a.evaluate(waiting.concat(tile)),answer:null,deadline:null}]}}
  }
  return {g,a,fixed};
 }
 test(name+': easy CPU can pass tsumo and ron exactly once; furiten and human wins are preserved',()=>{
  for(const ron of [true,false]){
   const pass=rig({ron});pass.fixed(99);
   assert.equal(pass.a.advance(pass.g,pass.g.deadline-1),false);
   assert.equal(pass.a.advance(pass.g,pass.g.deadline),true);
   assert.notEqual(pass.g.phase,'result');
   if(ron)assert.equal(pass.g.players[1].furitenPassed,true);
   else assert.equal((plus?pass.g.players[1].hand:pass.g.players[1].h).length,waiting.length);
   for(const level of ['easy','normal','hard']){
    const take=rig({level,ron});take.fixed(level==='easy'?0:99);
    assert.equal(take.a.advance(take.g,take.g.deadline),true);
    assert.equal(take.g.phase,'result');
    const result=plus?take.g.results:take.g.result.wins;assert.equal(result[0].i,1);
   }
  }
  // A 65% draw succeeds for both latest terminal acceptance thresholds, but
  // not in the old online match or one tile before the final-three-draw boundary.
  for(const ron of [true,false])for(const [legacy,remaining,accepted] of [[false,6,true],[true,6,false],[false,7,false]]){
   const t=rig({ron});t.fixed(65);t.g.wall=Array(remaining).fill(6);
   if(legacy)t.g[plus?'scoreRules':'roleRules']=plus?9:2;
   assert.equal(t.a.advance(t.g,t.g.deadline),true);
   assert.equal(t.g.phase==='result',accepted);
   if(accepted)assert.equal((plus?t.g.results:t.g.result.wins)[0].i,1);
  }
  const human=rig({from:0});human.fixed(99);
  assert.ok(human.a.action(human.g,'p0',{stamp:human.g.stamp,action:'tsumo'},10001));
  assert.equal(human.g.phase,'result');assert.equal((plus?human.g.results:human.g.result.wins)[0].i,0);
 });
}
test('300-second default migration corrects old 30 only once and preserves later manual settings',()=>{
 const base=read(variants[0][1]);
 assert.match(base,/<option value="300" selected>300秒＋0秒/);
 const start=base.indexOf('let matchSettingsDraft=null,matchSaved=null;'),end=base.indexOf('function captureHomeDraft',start);
 for(const page of ['games/bodojan/index.html','games/bodojan/plus/index.html','games/bodojan/plus/play.html','games/bodojan/dx/index.html','games/bodojan/dx/play.html']){
  const src=read(page),isBase=page===variants[0][1];
  const code=isBase?base.slice(start,end):src.slice(src.indexOf('const matchDefaults='),src.indexOf('const matchSettings=readMatch();')+'const matchSettings=readMatch();'.length);
  for(const [input,expected] of [[{limit:isBase?'30':30},300],[{limit:isBase?'60':60},60],[{limit:isBase?'15':15},15],[{limit:isBase?'30':30,timerDefaultVersion:2,honbaBonus:true},30]]){
   const context=vm.createContext({localStorage:{getItem:()=>JSON.stringify(input),setItem:(_,v)=>context.saved=JSON.parse(v)}});
   vm.runInContext(code,context);assert.equal(+vm.runInContext(isBase?'matchSaved.limit':'matchSettings.limit',context),expected);
   if(input.timerDefaultVersion!==2)assert.equal(context.saved.timerDefaultVersion,2);
   if(!isBase)assert.equal(vm.runInContext('matchSettings.honbaBonus',context),true);
  }
 }
});
