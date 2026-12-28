import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBodojanDX as create,bodojanDXAction as action,bodojanDXView as view,advanceBodojanDX as advance,roleScore,complete,waitTiles,plusDeck,baseTile,selfKanOptions,openCount,doraNext} from '../worker/src/bodojan-dx-engine.js';
const fresh=(n=4)=>create(Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i})),'p0',1000),act=(g,i,a,data={},now=g.phaseStart+1)=>action(g,'p'+i,{action:a,stamp:g.stamp,...data},now),step=g=>assert(advance(g,g.deadline));
const start=(n=4,humans=n,settings={})=>{const g=fresh(humans);assert(act(g,0,'settings',{settings:{...g.settings,seats:n,length:0,...settings}}));for(let i=0;i<humans;i++)assert(act(g,i,'cv',{cv:'ichika',dx:true}));assert(act(g,0,'begin',{dx:true}));assert.equal(g.scoreRules,14);step(g);return g};
function invariant(g){
 const live=g.wall.concat(g.deadWall,...g.players.map(p=>p.hand.concat(p.melds.flat(),p.river.filter(r=>!r.called).map(r=>r.t))));assert.equal(live.length,136);
 for(let t=0;t<34;t++)assert.equal(live.filter(v=>baseTile(v)===t).length,4,'tile '+t);
 for(let t=34;t<=36;t++)assert.equal(live.filter(v=>v===t).length,1,'red '+t);
 assert.equal(g.deadWall.length,14);assert.equal(g.players.reduce((a,p)=>a+p.score,0)+g.pot,g.players.length*25000);
 assert.equal(g.doraIndicators.length,1+g.kanCount);assert.deepEqual(g.doras,g.doraIndicators.map(doraNext));assert.equal(g.uraIndicators.length,1+g.kanCount);
}
const p=(melds=[],meldKinds=[])=>({melds,meldKinds,reach:false,ippatsu:false});
const opts={scoreRules:14,winds:{roundWind:27,seatWind:27}};
function exact(h,name){const r=roleScore(p(),h,false,-1,true,opts);assert.deepEqual(r.roles,[[name,13]]);assert.equal(r.total,32000)}
test('new role table awards one yakuman and preserves legacy; situational roles and red/dora counted correctly',()=>{
 exact([27,27,27,31,31,31,32,32,32,29,29],'ツーイーソー');
 exact([27,27,27,28,28,28,29,29,29,30,30],'ショウスーシー');
 exact([19,20,21,23,23,23,25,25,25,32,32],'リューイーソー');
 exact([31,31,31,32,32,32,33,33,33,27,27],'ダイサンゲン');
 const h=[0,1,2,9,10,11,18,19,20,27,27];
 for(const name of ['天和','地和'])assert.deepEqual(roleScore(p(),h,true,-1,true,{...opts,firstWin:name}).roles,[[name,13]]);
 const reach=roleScore({...p(),reach:true,doubleReach:true,ippatsu:true},h,false,-1,true,opts);
 assert(reach.roles.some(r=>r[0]==='ダブルリーチ'&&r[1]===2));assert(!reach.roles.some(r=>r[0]==='リーチ'));
 const value=roleScore(p(),[27,27,27,31,31,31,0,1,2,13,13],false,-1,true,opts);
 for(const key of ['ヤクハイ(場風・東)','ヤクハイ(自風・東)','ヤクハイ(白)'])assert(value.roles.some(r=>r[0]===key&&r[1]===1));
 const kan=roleScore(p([[4,4,4,34]],['ankan']),[0,1,2,6,7,8,27,27],true,4,true,{...opts,doras:[4,4],rinshan:true,lastWall:true});
 assert(kan.roles.some(r=>r[0]==='リンシャン'));assert(kan.roles.some(r=>r[0]==='ドラ×8'&&r[1]===8));assert(kan.roles.some(r=>r[0]==='赤ドラ×1'));assert(kan.roles.some(r=>r[0]==='門前ツモ'));assert(!kan.roles.some(r=>r[0]==='海底'));
 assert(!roleScore(p(),[27,27,27,31,31,31,32,32,32,29,29],false,-1,true,{...opts,scoreRules:13}).roles.some(r=>r[0]==='ツーイーソー'));
});
test('capability handshake allows old rooms unchanged and prevents host starting enhanced with old guest',()=>{
 const g=fresh(2);assert(act(g,0,'settings',{settings:{...g.settings,seats:2}}));
 assert.equal(view(g,'p0').dxProtocol,2);assert(!act(g,0,'begin',{dx:true}));assert.equal(g.phase,'setup');
 assert(act(g,1,'cv',{cv:'kiho',dx:true}));assert(view(g,'p0').dxReady);assert(act(g,0,'begin',{dx:true}));assert.equal(view(g,'p0').dxRules,2);
 const legacy=fresh(2);assert(act(legacy,0,'begin'));assert.equal(view(legacy,'p0').scoreRules,13);assert.equal(view(legacy,'p0').dxRules,1);
 const v=view(g,'p0');assert.equal(v.doraIndicators.length,1);assert(!('uraIndicators'in v));assert.equal(v.players.filter(q=>'hand'in q).length,1);invariant(g)
});
function rig(g,hands,opts={}){
 const deck=plusDeck();const pull=t=>{const index=deck.indexOf(t);assert(index>=0,'rig tile unavailable '+t);deck.splice(index,1);return t};
 g.turn=opts.turn??0;g.dealer=opts.dealer??0;g.phase='turn';g.phaseStart=5000;g.deadline=55000;g.hadCall=!!opts.hadCall;g.kanCount=0;g.pendingKan=null;g.last=null;g.lastCall=null;g.results=[];
 g.players.forEach((q,i)=>{q.hand=(hands[i]||[]).map(pull);q.melds=(opts.melds?.[i]||[]).map(m=>m.map(pull));q.meldSources=q.melds.map(()=>1);q.meldKinds=q.melds.map(()=> 'pon');q.meldCalled=q.melds.map(m=>m[0]);q.river=[];q.reach=false;q.doubleReach=false;q.ippatsu=false;q.rinshan=false;q.drawn=null;q.furitenPassed=false;q.reserve=20000;});
 // Fill omitted hands with a diverse, deterministic set; do not consume requested cards earlier.
 g.players.forEach((q,i)=>{const n=10+Number(i===g.turn)-3*q.melds.length;while(q.hand.length<n){const j=deck.findIndex(t=>!q.hand.some(v=>baseTile(v)===baseTile(t)));q.hand.push(deck.splice(j<0?0:j,1)[0])}assert.equal(q.hand.length,n);q.drawn=i===g.turn?q.hand.at(-1):null});
 g.deadWall=deck.splice(-14);g.wall=deck;g.doraIndicator=g.deadWall[0];g.uraIndicator=g.deadWall[1];g.doras=[g.dora=doraNext(g.doraIndicator)];g.uraDoras=[g.uraDora=doraNext(g.uraIndicator)];g.doraIndicators=[g.doraIndicator];g.uraIndicators=[g.uraIndicator];invariant(g)
}
function drop(g,i=0){assert(act(g,i,'discard',{index:g.players[i].hand.length-1,reach:false}));step(g);if(g.phase==='ron'){for(const o of [...g.offers])if(o.answer===null)assert(act(g,o.i,'ron',{accept:false}))}assert.equal(g.phase,'pon')}
function choose(g,i,kind){const op=view(g,'p'+i).myCalls.find(x=>x.kind===kind);assert(op,kind+' missing for '+i);assert(act(g,i,'call',op))}
function declineOthers(g,i){for(const o of [...g.offers])if(o.i!==i&&o.answer===null)assert(act(g,o.i,'call',{accept:false}));}
const filler=[0,2,6,8,9,12,15,18,23,27];
test('chi restricted to next seat, and pon outranks chi regardless of reply order',()=>{
 const g=start();
 rig(g,[[...filler,4],[4,4,1,3,5,7,10,13,24,28],[0,1,3,5,10,11,20,21,29,30],[1,2,3,5,6,11,14,16,19,31]]);
 drop(g);assert(view(g,'p3').myCalls.some(x=>x.kind==='chi'));assert(!view(g,'p2').myCalls.some(x=>x.kind==='chi'));
 assert(!act(g,3,'call',{kind:'chi',tiles:[0,1]}));choose(g,3,'chi');choose(g,1,'pon');assert.equal(g.phase,'call');assert.equal(g.turn,1);assert.deepEqual(g.players[1].meldKinds,['pon']);assert(g.players[0].river[0].called);invariant(g);
 const c=start();rig(c,[[...filler,4],[0,1,3,5,10,11,20,21,29,30],[0,2,5,7,9,13,22,24,28,33],[1,2,3,5,6,11,14,16,19,31]]);
 drop(c);const options=view(c,'p3').myCalls.filter(x=>x.kind==='chi');assert.equal(options.length,3);choose(c,3,'chi');assert.equal(c.phase,'call');assert.equal(c.turn,3);assert.deepEqual(c.players[3].meldKinds,['chi']);assert.equal(c.players[3].hand.length,8);assert.equal(c.players[3].meldCalled[0],4);invariant(c);step(c);assert.equal(c.players[3].drawn,null);
});
test('minkan replaces from dead wall without leaking hidden indicators or losing red or physical tiles',()=>{
 const g=start();rig(g,[[...filler,34],[],[4,4,4,10,12,14,15,20,22,30],[]]);
 drop(g);const wall=g.wall.length,dead=g.deadWall.slice();declineOthers(g,2);choose(g,2,'minkan');
 assert.equal(g.phase,'call');assert.equal(g.turn,2);assert.equal(g.wall.length,wall-1);assert.equal(g.players[2].drawn,dead[13]);assert.equal(g.players[2].rinshan,true);assert.deepEqual(g.players[2].meldKinds,['minkan']);assert.equal(g.players[2].melds[0].length,4);assert(g.players[2].melds[0].includes(34));assert.equal(g.doraIndicators[1],dead[2]);assert(!('uraIndicators'in view(g,'p1')));invariant(g);
});
test('ankan is concealed; after riichi only unchanged wait and drawn fourth tile may be declared',()=>{
 const reached={...p(),reach:true,hand:[0,0,0,9,10,11,18,19,20,27,0],drawn:0};
 assert.deepEqual(selfKanOptions(reached,14,opts.winds),[{kind:'ankan',tile:0}]);
 assert.deepEqual(selfKanOptions({...reached,drawn:27},14,opts.winds),[]);
 const g=start();rig(g,[reached.hand,[],[],[]]);g.players[0].reach=true;g.players[0].ippatsu=true;
 const wall=g.wall.length;assert(view(g,'p0').myKans.some(x=>x.kind==='ankan'));assert(act(g,0,'kan',{kind:'ankan',tile:0}));assert.equal(g.wall.length,wall-1);assert.equal(openCount(g.players[0].melds,g.players[0].meldKinds),0);assert.equal(g.players[0].ippatsu,false);assert.equal(g.players[0].meldSources[0],null);assert.equal(g.players[0].rinshan,true);invariant(g);
});
test('kakan opens robbing window; no new indicator if robbed, ordinary kakan upgrades all four physical tiles',()=>{
 const g=start();rig(g,[[0,1,2,8,9,10,27,34],[1,2,3,9,10,11,3,5,28,28],[],[]],{melds:[[[4,4,4]]],hadCall:true});
 assert(view(g,'p0').myKans.some(k=>k.kind==='kakan'));assert(act(g,0,'kan',{kind:'kakan',tile:4}));assert.equal(g.phase,'ron');assert(g.last.chankan);assert.equal(g.kanCount,0);assert.equal(g.players[0].melds[0].length,3);assert(act(g,1,'ron',{accept:true}));
 for(const o of [...(g.offers||[])])if(o.answer===null)assert(act(g,o.i,'ron',{accept:false}));assert.equal(g.phase,'result');assert(g.results[0].roles.some(x=>x[0]==='チャンカン'));assert.equal(g.kanCount,0);invariant(g);
 const c=start();rig(c,[[0,1,2,8,9,10,27,34],[],[],[]],{melds:[[[4,4,4]]],hadCall:true});
 assert(act(c,0,'kan',{kind:'kakan',tile:4}));if(c.phase==='ron')for(const o of [...c.offers])if(o.answer===null)assert(act(c,o.i,'ron',{accept:false}));
 assert.equal(c.phase,'call');assert.deepEqual(c.players[0].meldKinds,['kakan']);assert(c.players[0].melds[0].includes(34));assert.equal(c.kanCount,1);invariant(c);
});
test('double reach and first win are derived by authoritative state, not by submitted role flags',()=>{
 const g=start();rig(g,[[0,1,2,9,10,11,18,19,20,27,5],[],[],[]]);assert(act(g,0,'discard',{index:10,reach:true}));assert(g.players[0].doubleReach);assert.equal(g.pot,0);step(g);while(g.phase==='ron')for(const o of [...g.offers])if(o.answer===null)assert(act(g,o.i,'ron',{accept:false}));assert.equal(g.pot,1000);
 const c=start();rig(c,[[0,1,2,9,10,11,18,19,20,27,27],[],[],[]]);assert.equal(view(c,'p0').players[0].firstWin,'天和');assert(act(c,0,'tsumo',{roles:['fake']}));assert.deepEqual(c.results[0].roles,[['天和',13]]);invariant(c);
 const d=start();rig(d,[[],[0,1,2,9,10,11,18,19,20,27,27],[],[]],{turn:1,dealer:0});assert.equal(view(d,'p1').players[1].firstWin,'地和');assert(act(d,1,'tsumo'));assert.deepEqual(d.results[0].roles,[['地和',13]]);invariant(d);
});
test('enhanced CPU/timeout games preserve every physical tile and points at every phase',()=>{
 let states=0,kans=0,chis=0;
 for(const n of [2,3,4])for(const cpuDifficulty of ['easy','normal','hard'])for(let t=0;t<4;t++){
  const g=start(n,2,{cpuDifficulty,limit:5});for(let k=0;k<1500&&g.phase!=='result';k++){step(g);invariant(g);states++}
  assert.equal(g.phase,'result');kans+=g.kanCount;chis+=g.players.flatMap(p=>p.meldKinds).filter(k=>k==='chi').length
 }
 console.log('enhanced simulated rounds=36, states='+states+', kans='+kans+', chis='+chis)
});
