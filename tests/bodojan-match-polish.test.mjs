import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../games/bodojan/index.html',import.meta.url),'utf8');
const online=readFileSync(new URL('../games/bodojan/online-mode.js',import.meta.url),'utf8');
function section(source,start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a);
 return source.slice(a,b);
}

test('reference overlays yield to incoming own-turn and ron prompts',()=>{
 const ctx=vm.createContext({closePop(){ctx.modal=''},isAudioModal:()=>ctx.modal==='audio',endWaitHold(){}});
 vm.runInContext(section(html,'function isRoleModal()','function showRoleDetail('),ctx);
 for(const view of ['roles','role-detail','rules','tile-inventory','audio']){
  ctx.modal=view;vm.runInContext('closeReferenceForDecision()',ctx);assert.equal(ctx.modal,'');
 }
 ctx.modal='online-exit';vm.runInContext('closeReferenceForDecision()',ctx);assert.equal(ctx.modal,'online-exit');
 assert.match(html,/function enterTurn\(\)\{hideRoundBanner\(\);if\(S.turn===0\)\{inspectIndex=-1;closeReferenceForDecision\(\)/);
 assert.match(html,/function offerRon\(\)\{[^\n]*return;closeReferenceForDecision\(\)/);
 const receiveDecision=online.split('\n').find(line=>line.includes('closeReferenceForDecision()'));
 const yours={phase:'turn',turn:0}, other={phase:'turn',turn:1};
 for(const [s,g,previous,expected] of [
  [yours,yours,other,true],[yours,yours,yours,false],
  [{phase:'ron'},{phase:'ron'},{phase:'resolve'},true],
  [{phase:'ron'},{phase:'ron'},{phase:'ron',myRon:{}},false],
 ]){
  let closed=0;vm.runInNewContext(receiveDecision,{S:s,g,previous,restoring:false,closeReferenceForDecision(){closed++}});
  assert.equal(closed,Number(expected));
 }
});

test('wait preview updates on a discard and only appears during a held input',()=>{
 let text='';const handlers={},classes=new Set(['hide']);
 const wb={classList:{add:x=>classes.add(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)},get innerHTML(){return text},set innerHTML(x){text=x},get firstElementChild(){return text?{}:null}};
 const button={disabled:true,setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}};
 const nodes={hint:{classList:{remove(){}}},waitbox:wb,'wait-button':button};
 const player={h:[0,0,0,1,1,1,2,2],d:[],reach:true};
 const other={d:[]};
 const doc={addEventListener:(event,fn)=>handlers[event]=fn};
 const ctx=vm.createContext({$:(id)=>nodes[id],document:doc,window:doc,S:{phase:'turn',turn:1,players:[player,other]},selected:-1,
  TYPES:[{n:0},{n:1},{n:2}],copies:[9,9,9],waits:()=>[{t:2,score:120}],displayName:String,rolePointText:String,tile:()=>'<i></i>',
  updateRoleCandidates(){},openingStatus:()=>'',needsTsumoDecision:()=>false,needsReachDecision:()=>false,declare:false,autoTsumogiriPending:()=>false});
 vm.runInContext(section(html,'let waitHold=null','function canInspectHand('),ctx);
 vm.runInContext('updateHint()',ctx);
 assert.ok(classes.has('hide'),'riichi does not automatically show waits');
 assert.match(wb.innerHTML,/残り 7枚/);
 const target={closest:()=>button},ev={target,button:0,pointerId:17};
 handlers.pointerdown(ev);assert.ok(!classes.has('hide'));
 other.d.push({t:2});vm.runInContext('updateHint()',ctx);
 assert.match(wb.innerHTML,/残り 6枚/);assert.ok(!classes.has('hide'));
 handlers.pointerup({pointerId:18});assert.ok(!classes.has('hide'));
 handlers.pointerup(ev);assert.ok(classes.has('hide'));
 handlers.pointerdown(ev);handlers.pointercancel(ev);assert.ok(classes.has('hide'));
 handlers.pointerdown(ev);handlers.blur();assert.ok(classes.has('hide'));
 const key={target,key:'Enter',preventDefault(){},stopImmediatePropagation(){}};
 handlers.keydown(key);assert.ok(!classes.has('hide'));
 handlers.keyup(key);assert.ok(classes.has('hide'));
 handlers.pointerdown(ev);vm.runInContext('endWaitHold();updateHint()',ctx);assert.ok(classes.has('hide'));
 assert.match(button['aria-label'],/残り6枚/);
 assert.equal((html.match(/id="waitbox"/g)||[]).length,1,'rerender cannot leave duplicate floating previews');
 assert.match(html,/if\(i===0\)\{endWaitHold\(\);stopClock\(\);inspectedColor=inspectIndex=-1\}/);
 assert.match(online,/if\(newRound\|\|[^\n]+\{inspectedColor=inspectIndex=-1;endWaitHold\(\)\}/);
 assert.match(online,/send\('discard',\{index,reach:!!reach\}\)\)endWaitHold\(\)/);
});

test('online replay shows only disconnected participants, then clears the note on reconnect',()=>{
 const button={},note={textContent:''},members=[{id:'p0',connected:true},{id:'p1',connected:false},{id:'p2',connected:false}];
 const ctx=vm.createContext({room:{members},g:{rematchSupported:true,players:[{id:'p0',name:'ホスト'},{id:'p1',name:'もも'},{id:'p2',name:'じゅり'},{id:'cpu',name:'CPU'}]},
  connected:()=>true,isHost:()=>true,busy:false,notice:'',modal:'end',finalReplayState:null,$:id=>id==='final-rematch'?button:note});
 vm.runInContext(section(online,'finalReplayState=()=>{','rematch=()=>{'),ctx);
 vm.runInContext('refreshFinalActions()',ctx);
 assert.equal(note.textContent,'再接続を待っています：もも、じゅり');
 assert.equal(button.disabled,true);
 members[1].connected=true;vm.runInContext('refreshFinalActions()',ctx);
 assert.equal(note.textContent,'再接続を待っています：じゅり');
 members[2].connected=true;vm.runInContext('refreshFinalActions()',ctx);
 assert.equal(note.textContent,'');assert.equal(button.disabled,false);
 assert.equal(button.textContent,'もう一度対局');
});
