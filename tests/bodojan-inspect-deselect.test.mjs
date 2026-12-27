import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../games/bodojan/'+path,import.meta.url),'utf8');
const html={base:read('index.html'),plus:read('plus/play.html')};
function fixture(plus){
 const src=html[plus?'plus':'base'],events=[],listeners={};
 const nodes=[0,1,2].map(i=>({classList:{toggle(name,on){if(on)this[name]=true;else delete this[name]},remove(name){delete this[name]}},dataset:{i:i+'',tile:i+''}}));
 const c={S:{turn:1,phase:'turn',players:[{reach:false,hand:[0,1,2],h:[0,1,2]}]},TYPES:[{c:0},{c:0},{c:1}],selected:-1,inspectIndex:-1,inspectedColor:-1,inspectedTile:-1,canInspectHand:()=>true,canInspectPlus:()=>true,validTile:t=>Number.isInteger(t),handLocked:()=>false,autoTsumogiriPending:()=>false,canDiscard:()=>c.S.turn===0,playSE:x=>events.push(x),audio:{play:x=>events.push(x)},tryDiscard:i=>events.push(['discard',i]),highlightDiscards:()=>events.push('highlight'),updateHint:()=>events.push('hint'),paintSelection(){nodes.forEach((el,i)=>el.classList.toggle('selected',i===c.selected));events.push('selection');c.highlightDiscards()},paintCandidates:()=>events.push('candidates'),paintWait:()=>events.push('wait'),document:{querySelectorAll:s=>s.endsWith('.selected')?nodes.filter(x=>x.classList.selected):nodes,addEventListener:(type,fn)=>listeners[type]=fn}};
 vm.createContext(c);
 vm.runInContext(src.slice(src.indexOf('function clearHandSelection(){'),src.indexOf(plus?'function paintSelection(){':'function showLayoutPreview(')),c);
 const listener=src.split('\n').find(line=>line.startsWith("document.addEventListener('click'")&&line.includes('clearHandSelection'));
 assert(listener,'outside click registered');
 vm.runInContext(listener,c);
 return {c,events,nodes,clickHand:()=>listeners.click({target:{closest:()=>true}}),clickOutside:()=>listeners.click({target:{closest:()=>null}}),value:()=>c[plus?'inspectedTile':'inspectedColor']};
}
for(const plus of [false,true]){
 test((plus?'Plus':'Both Base editions')+': inspect toggles by physical tile and outside click; actual discard selection remains two-tap',()=>{
  const {c,events,nodes,clickHand,clickOutside,value}=fixture(plus);
  c.choose(0);assert.equal(c.inspectIndex,0);assert.equal(c.selected,-1);assert.equal(value(),0);
  clickHand();assert.equal(c.inspectIndex,0);
  c.choose(1);assert.equal(c.inspectIndex,1,'matching color cannot cancel a different physical tile');
  c.choose(1);assert.equal(c.inspectIndex,-1);assert.equal(value(),-1);assert.equal(c.selected,-1);
  c.choose(2);clickOutside();assert.equal(c.inspectIndex,-1);assert.equal(value(),-1);assert.equal(c.selected,-1);
  assert.deepEqual(events.filter(Array.isArray),[]);
  if(plus){c.inspectPon(1);assert.equal(value(),1);c.inspectPon(1);assert.equal(value(),-1);c.inspectPon(2);clickOutside();assert.equal(value(),-1)}
  c.S.turn=0;c.choose(1);assert.equal(c.selected,1);assert(nodes[1].classList.selected);
  clickHand();assert.equal(c.selected,1);
  clickOutside();assert.equal(value(),-1);assert.equal(c.selected,-1);assert(!nodes[1].classList.selected);
  c.choose(1);c.choose(1);assert.deepEqual(events.filter(Array.isArray),[['discard',1]]);
 });
}
