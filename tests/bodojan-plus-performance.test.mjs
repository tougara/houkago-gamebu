import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {waitTiles as authoritativeWait} from '../worker/src/bodojan-plus-engine.js';

const html=readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8');
const cut=(from,to)=>html.slice(html.indexOf(from),html.indexOf(to));
const run=(source,context)=>vm.runInNewContext(source,context);
const plain=x=>JSON.parse(JSON.stringify(x));

test('first tile selection is local, second tap still discards, and riichi still discards immediately',()=>{
 const c={S:{players:[{reach:false,hand:[0,1,2,3,4,5,6,7]}]},selected:-1,inspectedTile:-1,inspectIndex:-1,canInspectPlus:()=>true,validTile:t=>Number.isInteger(t),highlightDiscards:()=>c.events.push('highlight'),canDiscard:i=>i>=0&&i<8,tryDiscard:i=>c.events.push(['discard',i]),audio:{play:x=>c.events.push(x)},paintSelection:()=>c.events.push('selection'),paintCandidates:()=>c.events.push('candidates'),paintWait:()=>c.events.push('wait'),render:()=>assert.fail('selection redrew the table'),events:[]};
 run(cut('function choose(i){','function paintSelection()')+';choose(2)',c);
 assert.equal(c.selected,2);assert.deepEqual(c.events,['select','selection','candidates','wait']);
 run(cut('function choose(i){','function paintSelection()')+';choose(2)',c);
 assert.deepEqual(c.events.at(-1),['discard',2]);
 c.S.players[0].reach=true;run(cut('function choose(i){','function paintSelection()')+';choose(7)',c);
 assert.deepEqual(c.events.at(-1),['discard',7]);
});

test('cached waits match the server, with zero, one or two open sets',()=>{
 const c={};vm.createContext(c);
 vm.runInContext(cut('const TILE_TYPES=25','const allPatterns='),c);
 const hands=[[0,1,2,7,8,9,21],[0,2,5,8,11,15,23],[0,0,0,7,8,9,21],[0,1,2,21],[23]];
 const sets=[[],[],[],[[7,7,7]],[[0,0,0],[7,8,9]]];
 for(let i=0;i<hands.length;i++){
  const h=hands[i],m=sets[i];c.h=h;c.m=m;
  assert.deepEqual(plain(vm.runInContext('waitTiles(h,m)',c)),authoritativeWait(h,m));
  assert.deepEqual(plain(vm.runInContext('waitTiles(h.slice().reverse(),m)',c)),authoritativeWait(h,m));
 }
 c.p={hand:[0,1,2,7,8,9,21,23],melds:[],reach:false,score:25000};
 assert.deepEqual(plain(vm.runInContext('reachOptions(p)',c)),[6,7]);
 assert.equal(vm.runInContext('reachOptions(p)===reachOptions(p)',c),true);
 c.p.hand.reverse();
 assert.deepEqual(plain(vm.runInContext('reachOptions(p)',c)),[0,1]);
 c.p.score=0;assert.deepEqual(plain(vm.runInContext('reachOptions(p)',c)),[]);
});

test('markup patch preserves unchanged nodes and replaces only the changed slot',()=>{
 const node=html=>({html,parent:null,remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null},replaceWith(n){const p=this.parent;p.children[p.children.indexOf(this)]=n;n.parent=p;this.parent=null}});
 const root={children:[],append(n){this.children.push(n);n.parent=this},insertAdjacentHTML(_where,html){for(const x of html.match(/<i>.*?<\/i>/g)||[])this.append(node(x))}};
 const c={document:{createElement(){return {content:{firstElementChild:null},set innerHTML(x){this.content.firstElementChild=node(x)}}}}};
 run(cut('const markupByNode=','function paintDora()'),c);
 c.root=root;c.marks=['<i>1</i>','<i>2</i>','<i>3</i>'];
 assert.equal(c.patchChildren(root,c.marks),true);const first=root.children.slice();
 assert.equal(c.patchChildren(root,c.marks),false);
 assert.deepEqual(root.children,first);
 assert.equal(c.patchChildren(root,['<i>1</i>','<i>4</i>','<i>3</i>']),true);
 assert.equal(root.children[0],first[0]);assert.notEqual(root.children[1],first[1]);assert.equal(root.children[2],first[2]);
 assert.equal(root.children[1].html,'<i>4</i>');
 c.patchChildren(root,['<i>1</i>']);assert.equal(root.children.length,1);assert.equal(root.children[0],first[0]);
});

test('render geometry cache skips stable board and reruns after resize or row change',()=>{
 const c={S:{n:4},gameGeometry:'',key:'initial',calls:[],geometryKey:()=>c.key,positionOwnSeat:()=>{},sizeHandRow:()=>c.calls.push('hand'),sizeRivers:()=>c.calls.push('rivers'),sizeTableHud:()=>c.calls.push('hud'),positionPortraitDora:()=>{},fitScoreLabels:()=>c.calls.push('score')};
 run(cut('function resizeGame(force','function queueResize()'),c);
 c.resizeGame();assert.deepEqual(c.calls,['hand','rivers','hud','score']);
 c.calls=[];c.resizeGame();assert.deepEqual(c.calls,[]);
 c.resizeGame(false,true);assert.deepEqual(c.calls,['score']);
 c.calls=[];c.key='resized';c.resizeGame();assert.deepEqual(c.calls,['hand','rivers','hud','score']);
});

test('tenpai options remain available after Pon and default discard preserves tenpai',()=>{
 const c={};vm.createContext(c);vm.runInContext(cut('const TILE_TYPES=25','const allPatterns='),c);
 for(const p of [{hand:[0,1,3,7,7],melds:[[21,21,21]],reach:false,score:0},{hand:[7,8],melds:[[21,21,21],[22,22,22]],reach:false,score:25000},{hand:[0,1,2,7,8,9,21,23],melds:[],reach:false,score:25000}]){
  c.p=p;const options=plain(vm.runInContext('tenpaiDiscards(p)',c));
  for(let i=0;i<p.hand.length;i++)assert.deepEqual(options[i],authoritativeWait(p.hand.filter((_,j)=>j!==i),p.melds));
  const index=vm.runInContext('preferredDiscard(p)',c);
  if(options.some(w=>w.length))assert.ok(options[index].length>0);
  if(p.melds.length)assert.deepEqual(plain(vm.runInContext('reachOptions(p)',c)),[])
 }
});
test('a tile can be inspected during another turn without selecting or discarding it',()=>{
 const c={S:{players:[{reach:false,hand:[7,8]}]},selected:-1,inspectedTile:-1,inspectIndex:-1,canInspectPlus:()=>true,validTile:t=>Number.isInteger(t),canDiscard:()=>false,tryDiscard:()=>assert.fail('discarded'),audio:{play(){}},highlightDiscards:()=>c.highlighted=true,paintSelection:()=>assert.fail('selected')};
 run(cut('function choose(i){','function paintSelection()')+';choose(1)',c);
 assert.equal(c.selected,-1);assert.equal(c.inspectIndex,1);assert.equal(c.inspectedTile,8);assert.equal(c.highlighted,true);
});
test('fixed open-set footprint and automatic per-discard wait preview are present',()=>{
 assert.match(html,/#handrow\.reserve-draw-slot::after\{order:1\}/);
 assert.match(html,/#plane \.handbacks\.reserve-draw-slot::before\{order:1\}/);
 assert.match(html,/plus-pon-group[^\n]*outline:2px solid/);
 assert.doesNotMatch(html,/class="pon-label"/);
 assert.match(html,/autoPreview=my&&selected>=0&&!!options\[selected\]\?\.length/);
 assert.match(html,/plus-rail-pon \.plus-match \.river-face/);
});

test('Plus CPU and online clock alerts share the same de-duplicated one-second warning logic',()=>{
 const calls=[],c={audio:{play:x=>calls.push(x)}};
 run(cut('function plusClockCue(','function syncClock()'),c);
 const cue=c.plusClockCue,runState={seen:new Set()};
 cue(runState,{base:6});cue(runState,{base:5});cue(runState,{base:5});cue(runState,{base:4});
 cue(runState,{extra:true,reserve:5});cue(runState,{extra:true,reserve:5});cue(runState,{extra:true,reserve:4});cue(runState,{expired:true});cue(runState,{expired:true});
 assert.deepEqual(calls,['clock','clock','clock-end']);
 const online=readFileSync(new URL('../games/bodojan/plus/online.js',import.meta.url),'utf8');
 assert.match(online,/onlineClockCue\(g,parts\)/);
 assert.match(online,/onlineClockCue\(prev,\{expired:true\}\)/);
});

test('Plus online opening gives one cue for each newly shown tile and sorting, without replaying a reconnect',()=>{
 const online=readFileSync(new URL('../games/bodojan/plus/online.js',import.meta.url),'utf8');
 const src=online.slice(online.indexOf('function opening(v,live)'),online.indexOf('const localFinal='));
 for(const live of [true,false]){
  let time=1000;const calls=[],c={g:{phase:'opening'},S:{phase:'dealing',dealStep:0},offset:0,Date:{now:()=>time},audio:{play:(...x)=>calls.push(x)},render(){},paintDora(){},startPlusDoraSlot(){},PLUS_DORA_SLOT_MS:800,revealDealIndex(){},patchText(){},showPlusRoundBanner(){},plusFlash:(...x)=>calls.push(x),$(){return {classList:{add(){}},style:{setProperty(){}}}},visibleWallCount(){return 10},openingTimer:null,setInterval(fn){c.tick=fn;return 1},clearInterval(){}};
  run(src,c);c.opening({phaseStart:1000},live);
  for(let j=0;j<8;j++){time=2150+j*110;c.tick();c.tick()}
  time=3130;c.tick();time=3580;c.tick();
  assert.deepEqual(calls,live?[...Array.from({length:8},(_,i)=>['deal',i]),['sort'],['対局開始',null,true]]:[['対局開始',null,false]]);
  assert.equal(c.S.phase,'ready');assert.equal(c.S.dealStep,8);
 }
});

test('first-hand role target warmup yields and resumes without changing any candidate target',()=>{
 const c=vm.createContext({performance:{now:(()=>{let t=0;return()=>++t})()}});
 run(cut('const TILE_TYPES=25','function newState('),c);
 run(cut('const completionCache=new Map()','function paintCandidates(){'),c);
 c.melds=[];
 const partial=plain(vm.runInContext('const job=completionJob(melds);({done:advanceCompletion(job,2),length:job.out.length})',c));
 assert.equal(partial.done,false);assert.ok(partial.length>=32&&partial.length<200);
 const completed=plain(vm.runInContext('roleTargets([])',c));
 assert.ok(completed.length>15000);
 assert.equal(vm.runInContext('completionCache.has(completionKey([]))&&completionJobs.size===0',c),true);
 const sig=t=>JSON.stringify(t);
 const unique=new Set(completed.map(sig));
 assert.ok(unique.size>10000);
 for(const m of [[[21,21,21]],[[21,21,21],[22,22,22]]]){
  c.melds=m;const targets=plain(vm.runInContext('roleTargets(melds)',c));
  for(const target of targets){
   const h=target.need.flatMap(([id,n])=>Array(n).fill(id));
   assert.ok(h.length+3*m.length===8);assert.ok(authoritativeWait(h.slice(0,-1),m).includes(h.at(-1)));
  }
 }
});

test('new character D waits are correct and old 96-tile room caches never leak that tile',()=>{
 const c={};vm.createContext(c);
 vm.runInContext(cut('const TILE_TYPES=25','const allPatterns='),c);
 c.h=[0,1,2,7,8,9,24];assert.deepEqual(plain(vm.runInContext('waitTiles(h)',c)),[24]);
 c.p={hand:[24,24,0,1,2,7,8,9],melds:[],reach:false,score:25000};
 assert.ok(plain(vm.runInContext('tenpaiDiscards(p)',c)).some(w=>w.includes(24)));
 c.h=[0,1,2,7,8,9,23];
 assert.deepEqual(plain(vm.runInContext('waitTiles(h)',c)),[23]);
 vm.runInContext('activeTileTypes=24',c);
 assert.deepEqual(plain(vm.runInContext('waitTiles(h)',c)),[23]);
 c.h=[0,1,2,7,8,9,24];assert.deepEqual(plain(vm.runInContext('waitTiles(h)',c)),[]);
 vm.runInContext('activeTileTypes=25',c);assert.deepEqual(plain(vm.runInContext('waitTiles(h)',c)),[24]);
});

test('strict and introductory wait caches are isolated, and browser scoring agrees with the worker',async()=>{
 const {complete:serverComplete,roleScore:serverScore}=await import('../worker/src/bodojan-plus-engine.js');
 const c={};vm.createContext(c);vm.runInContext(cut('const TILE_TYPES=25','function newState('),c);
 c.h=[8,9,15,15];c.m=[[2,2,2]];c.p={hand:[8,9,15,15,7],melds:c.m,reach:false,score:25000};
 assert.deepEqual(plain(vm.runInContext('waitTiles(h,m,false)',c)),[7,10]);
 assert.deepEqual(plain(vm.runInContext('waitTiles(h,m,true)',c)),[10]);
 assert.deepEqual(plain(vm.runInContext('waitTiles(h,m,false)',c)),[7,10]);
 for(const t of [7,10])for(const strict of [false,true]){
  c.t=t;c.strict=strict;
  assert.equal(vm.runInContext('complete([...h,t],m,strict)',c),serverComplete([...c.h,t],c.m,strict));
  assert.deepEqual(plain(vm.runInContext('roleScore(p,[...h,t],true,15,strict)',c)),serverScore(c.p,[...c.h,t],true,15,strict));
 }
 assert.equal(vm.runInContext('waitTiles(h,m,true)===waitTiles(h,m,true)',c),true);
 assert(vm.runInContext('tenpaiDiscards(p,true)[4].includes(10)',c));
 assert(!vm.runInContext('tenpaiDiscards(p,true)[4].includes(7)',c));
 assert(vm.runInContext('tenpaiDiscards(p,false)[4].includes(7)',c));
});

test('hand reconciliation retains decoded image nodes across reorder, duplicate tiles and discard',()=>{
 const node=html=>({html,parent:null,get nextElementSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]||null},remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null}});
 const root={children:[],insertBefore(n,before){if(n.parent)n.remove();const i=before===null?this.children.length:this.children.indexOf(before);assert(i>=0);this.children.splice(i,0,n);n.parent=this}};
 const seat=node('seat');root.insertBefore(seat,null);
 const c={document:{createElement(){return {content:{firstElementChild:null},set innerHTML(x){this.content.firstElementChild=node(x)}}}}};
 run(cut('const markupByNode=','function paintDora()'),c);
 const first=c.patchHandChildren(root,['a','b','a','c','pon'],seat);
 assert.deepEqual(c.patchHandChildren(root,['a','b','a','c','pon'],seat),first);
 const next=c.patchHandChildren(root,['c','a','a','pon'],seat);
 assert.equal(next[0],first[3]);assert.equal(next[1],first[0]);assert.equal(next[2],first[2]);assert.equal(next[3],first[4]);
 assert.deepEqual(root.children,[seat,...next]);assert.equal(first[1].parent,null);
 assert.match(html,/faceMarkup\(t,!river\)/);
 assert.match(html,/img\.decode\?\.\(\)/);
});

test('all 6 new role scores and strict situational wins agree with the server without revealing ura in a preview',async()=>{
 const {roleScore:serverScore}=await import('../worker/src/bodojan-plus-engine.js');
 const c=vm.createContext({});vm.runInContext(cut('const TILE_TYPES=25','function newState('),c);
 for(const scenario of [
  {p:{melds:[],reach:true,ippatsu:true},h:[0,1,2,0,1,2,21,21],tsumo:true,dora:0,strict:true,extra:{lastWall:true,uraDora:21}},
  {p:{melds:[[0,0,0]],reach:false},h:[1,2,3,21,21],tsumo:false,dora:21,strict:true,extra:{uraDora:0}},
  {p:{melds:[[2,2,2]],reach:false},h:[8,9,7,15,15],tsumo:false,dora:15,strict:true,extra:{lastWall:true}},
  {p:{melds:[[2,2,2]],reach:false},h:[8,9,7,15,15],tsumo:true,dora:15,strict:true,extra:{lastWall:false}},
  {p:{melds:[[0,1,2]],reach:false},h:[0,1,2,21,21],tsumo:false,dora:0,strict:false,extra:{}},
 ]){Object.assign(c,scenario);assert.deepEqual(plain(vm.runInContext('roleScore(p,h,tsumo,dora,strict,extra)',c)),serverScore(scenario.p,scenario.h,scenario.tsumo,scenario.dora,scenario.strict,scenario.extra))}
 c.S={players:[{melds:[],reach:true,ippatsu:true,drawn:21}],deck:[0],dora:0,uraDora:21,requireYaku:true};
 const hand=[0,1,2,0,1,2,21,21];c.h=hand;
 const preview=plain(vm.runInContext('liveWinScore(S.players[0],h,true)',c));
 const result=plain(vm.runInContext('liveWinScore(S.players[0],h,true,true)',c));
 assert.equal(result.total-preview.total,1000);assert(!preview.roles.some(([n])=>n.startsWith('裏ドラ')));
 assert(result.roles.some(([n])=>n==='裏ドラ×2'));
});
test('local actions clear ippatsu on the following own discard or any accepted Pon; last-wall Pon is blocked',()=>{
 const c=vm.createContext({plusFlash(){},audio:{play(){}}});
 vm.runInContext(cut('const TILE_TYPES=25','function newState(')+cut('function playPlusDiscardCue(','function cpuWantsPon('),c);
 const fresh=(hand,reach=false,ippatsu=false)=>({hand,melds:[],meldSources:[],river:[],reach,ippatsu,score:25000,drawn:hand.at(-1),furitenPassed:false});
 c.S={phase:'turn',turn:0,n:2,players:[fresh([0,1,2,7,8,9,21,23]),fresh([3,3,10,11,12,16,16])],deck:[1,2,3,4],pot:0,requireYaku:false,furiten:false};
 assert(vm.runInContext('applyDiscard(7,true)',c));assert(c.S.players[0].ippatsu);c.S.phase='turn';c.S.players[0].hand.push(4);
 assert(vm.runInContext('applyDiscard(7,false)',c));assert(!c.S.players[0].ippatsu);
 c.S.players[0].ippatsu=true;c.S.last={from:0,t:3,item:{t:3,called:false}};
 c.S.deck=[];assert.deepEqual(plain(vm.runInContext('reactions().pons',c)),[]);
 c.S.deck=[1];assert(vm.runInContext('applyPon(1)',c));assert(c.S.players.every(p=>!p.ippatsu));
});

test('own tile and dora digit scaling uses explicit compatible units, including reduced-size Pon sets',()=>{
 assert.match(html,/#handrow \.handtile\{--plus-digit-w:var\(--fit-tile,24px\)/);
 assert.match(html,/#handrow \.plus-pon-group \.handtile\{--plus-digit-w:var\(--fit-pon-tile/);
 for(const selector of ['#handrow .handtile .plus-number','#handrow .handtile[data-suit="1"] .plus-number','.plus-dora-art .plus-number','.plus-dora-art[data-suit="1"] .plus-number']){
  const i=html.indexOf(selector+'{');assert(i>=0,selector);const rule=html.slice(i,html.indexOf('}',i));
  assert.match(rule,/font-size:clamp\(/);assert.doesNotMatch(rule,/cqw|cqh/);
 }
});

test('Plus result header follows the completed plan for normal turns, repeats, single and early bust',()=>{
 const c=vm.createContext({});vm.runInContext(cut('function plusRoundRemaining(','function acceptedWinners('),c);
 for(const [state,want] of [
  [{n:4,length:1,round:0,phase:'turn'},4],
  [{n:4,length:1,round:0,phase:'result',plan:{moves:1,finished:true}},0],
  [{n:4,length:1,round:1,phase:'result',plan:{moves:2,finished:false}},2],
  [{n:4,length:1,round:1,phase:'result',plan:{moves:1,finished:false}},3],
  [{n:4,length:1,round:3,phase:'result',plan:{moves:3,finished:false}},1],
  [{n:4,length:1,round:3,phase:'result',plan:{moves:4,finished:true}},0],
  [{n:4,length:0,round:0,phase:'result',plan:{moves:0,finished:true}},0],
 ])assert.equal(c.plusRoundRemaining(state),want);
});


test('pinfu candidate cache includes the actual winning draw even for identical hand counts',()=>{
 const c=vm.createContext({performance,formatPoints:n=>n,PlusReference:{roleLabel:s=>s},$:()=>({}),patchHTML(){},visibleCounts:()=>Array(25).fill(3)});
 run(cut('const TILE_TYPES=25','function newState('),c);
 run(cut('const completionCache=new Map()','let clockRun=null'),c);
 vm.runInContext("const hand=[0,1,2,7,8,9,4,4];let S={players:[{hand,melds:[],drawn:2}],phase:'turn',scoreRules:12,requireYaku:false},selected=-1;const target={need:counts(hand).flatMap((n,i)=>n?[[i,n]]:[]),roles:Array(17).fill(0),pinfu:[0,7]};target.roles[13]=1;roleTargets=()=>[target];pairRoleTargets=()=>[];",c);
 vm.runInContext('paintCandidates()',c);
 assert.equal(vm.runInContext('candidateTargets[14]',c),null);
 vm.runInContext('S.players[0].drawn=0;paintCandidates()',c);
 assert.equal(vm.runInContext('candidateTargets[14]===target',c),true);
 vm.runInContext('S.players[0].drawn=2;paintCandidates()',c);
 assert.equal(vm.runInContext('candidateTargets[14]',c),null);
});

test('Plus render during settings cannot dim the whole hand; close restores legal interaction',()=>{
 const tile=i=>({dataset:{i},classes:new Set(),attrs:{},classList:{toggle(k,v){v?tiles[i].classes.add(k):tiles[i].classes.delete(k)}}});
 const tiles=Array.from({length:8},(_,i)=>tile(i));
 const overlay={classList:{remove(){},add(){}}};
 const c=vm.createContext({S:{turn:0,phase:'turn',declare:false,players:[{hand:[0,1,2,3,4,5,6,7],reach:false}]},dialogPaused:true,getMode:()=>'',canInspectPlus:()=>!c.dialogPaused,reachOptions:()=>[6,7],patchAttr:(el,k,v)=>el.attrs[k]=v,$:id=>id==='handrow'?{querySelectorAll:()=>tiles}:overlay,BodojanResultDetail:{cancel(){}},resumePlusMatch(){}});
 vm.runInContext(cut('function plusSeatIsActive(','function tryDiscard(')+cut('function closeDialog(){','let plusReferenceBack='),c);
 vm.runInContext('refreshPlusHandAvailability()',c);
 assert.ok(tiles.every(t=>!t.classes.has('dim')&&t.attrs['data-discardable']===false));
 vm.runInContext('closeDialog()',c);
 assert.ok(tiles.every(t=>!t.classes.has('dim')&&t.attrs['data-discardable']===true&&t.attrs.tabindex===0));
 c.S.declare=true;vm.runInContext('refreshPlusHandAvailability()',c);
 assert.equal(tiles.filter(t=>t.classes.has('dim')).length,6);
 c.S.declare=false;c.S.players[0].reach=true;vm.runInContext('refreshPlusHandAvailability()',c);
 assert.equal(tiles.filter(t=>t.classes.has('dim')).length,7);
 c.S.phase='decision';c.S.turn=2;vm.runInContext('refreshPlusHandAvailability()',c);
 assert.ok(tiles.every(t=>!t.classes.has('dim')));
 assert.equal(vm.runInContext('plusSeatIsActive(2)',c),true);
 c.S.phase='result';assert.equal(vm.runInContext('plusSeatIsActive(2)',c),false);
});
