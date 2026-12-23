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
 const c={S:{players:[{reach:false,hand:[0,1,2,3,4,5,6,7]}]},selected:-1,inspectedTile:-1,canInspectPlus:()=>true,validTile:t=>Number.isInteger(t),highlightDiscards:()=>c.events.push('highlight'),canDiscard:i=>i>=0&&i<8,tryDiscard:i=>c.events.push(['discard',i]),audio:{play:x=>c.events.push(x)},paintSelection:()=>c.events.push('selection'),paintCandidates:()=>c.events.push('candidates'),paintWait:()=>c.events.push('wait'),render:()=>assert.fail('selection redrew the table'),events:[]};
 run(cut('function choose(i){','function paintSelection()')+';choose(2)',c);
 assert.equal(c.selected,2);assert.deepEqual(c.events,['select','selection','candidates','wait']);
 run(cut('function choose(i){','function paintSelection()')+';choose(2)',c);
 assert.deepEqual(c.events.at(-1),['discard',2]);
 c.S.players[0].reach=true;run(cut('function choose(i){','function paintSelection()')+';choose(7)',c);
 assert.deepEqual(c.events.at(-1),['discard',7]);
});

test('cached waits match the server, with zero, one or two open sets',()=>{
 const c={};vm.createContext(c);
 vm.runInContext(cut('const TILE_TYPES=24','const allPatterns='),c);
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
 const c={};vm.createContext(c);vm.runInContext(cut('const TILE_TYPES=24','const allPatterns='),c);
 for(const p of [{hand:[0,1,3,7,7],melds:[[21,21,21]],reach:false,score:0},{hand:[7,8],melds:[[21,21,21],[22,22,22]],reach:false,score:25000},{hand:[0,1,2,7,8,9,21,23],melds:[],reach:false,score:25000}]){
  c.p=p;const options=plain(vm.runInContext('tenpaiDiscards(p)',c));
  for(let i=0;i<p.hand.length;i++)assert.deepEqual(options[i],authoritativeWait(p.hand.filter((_,j)=>j!==i),p.melds));
  const index=vm.runInContext('preferredDiscard(p)',c);
  if(options.some(w=>w.length))assert.ok(options[index].length>0);
  if(p.melds.length)assert.deepEqual(plain(vm.runInContext('reachOptions(p)',c)),[])
 }
});
test('a tile can be inspected during another turn without selecting or discarding it',()=>{
 const c={S:{players:[{reach:false,hand:[7,8]}]},selected:-1,inspectedTile:-1,canInspectPlus:()=>true,validTile:t=>Number.isInteger(t),canDiscard:()=>false,tryDiscard:()=>assert.fail('discarded'),audio:{play(){}},highlightDiscards:()=>c.highlighted=true,paintSelection:()=>assert.fail('selected')};
 run(cut('function choose(i){','function paintSelection()')+';choose(1)',c);
 assert.equal(c.selected,-1);assert.equal(c.inspectedTile,8);assert.equal(c.highlighted,true);
});
test('fixed open-set footprint and automatic per-discard wait preview are present',()=>{
 assert.match(html,/#handrow\.reserve-draw-slot::after\{order:1\}/);
 assert.match(html,/#plane \.handbacks\.reserve-draw-slot::before\{order:1\}/);
 assert.match(html,/plus-pon-group[^\n]*outline:2px solid/);
 assert.doesNotMatch(html,/class="pon-label"/);
 assert.match(html,/autoPreview=my&&selected>=0&&!!options\[selected\]\?\.length/);
 assert.match(html,/plus-rail-pon \.plus-match \.river-face/);
});
