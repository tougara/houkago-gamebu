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
 const ctx=vm.createContext({closePop(){ctx.modal=''},isAudioModal:()=>ctx.modal==='audio'});
 vm.runInContext(section(html,'function isRoleModal()','function showRoleDetail('),ctx);
 for(const view of ['wait-detail','roles','role-detail','rules','tile-inventory','audio']){
  ctx.modal=view;vm.runInContext('closeReferenceForDecision()',ctx);assert.equal(ctx.modal,'');
 }
 ctx.modal='online-exit';vm.runInContext('closeReferenceForDecision()',ctx);assert.equal(ctx.modal,'online-exit');
 assert.match(html,/function enterTurn\(\)\{hideRoundBanner\(\);if\(S.turn===0\)closeReferenceForDecision\(\)/);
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

test('an open wait detail updates after a public discard and identifies unconfirmed tiles',()=>{
 const classes={add(){},remove(){}},strip={scrollLeft:5};
 const wb={classList:classes,querySelector:()=>strip,innerHTML:''};
 const nodes={hint:{classList:classes},waitbox:wb,'wait-button':{setAttribute(){},removeAttribute(){}},'wait-detail-live':{},bottom:{appendChild(){}}};
 const player={h:[0,0,0,1,1,1,2,2],d:[],reach:true};
 const other={d:[]};
 const ctx=vm.createContext({$:(id)=>nodes[id],modal:'wait-detail',S:{phase:'turn',turn:1,players:[player,other]},selected:-1,
  TYPES:[{n:0},{n:1},{n:2}],copies:[9,9,9],waits:()=>[{t:2,score:120}],displayName:String,rolePointText:String,tile:()=>'<i></i>',
  updateRoleCandidates(){},openingStatus:()=>'',needsTsumoDecision:()=>false,needsReachDecision:()=>false,declare:false,autoTsumogiriPending:()=>false});
 vm.runInContext(section(html,"let waitDetailHTML=''","function canInspectHand("),ctx);
 vm.runInContext('updateHint()',ctx);
 assert.match(nodes['wait-detail-live'].innerHTML,/未確認 7枚/);
 other.d.push({t:2});
 vm.runInContext('updateHint()',ctx);
 assert.match(nodes['wait-detail-live'].innerHTML,/未確認 6枚/);
 assert.match(wb.innerHTML,/未確認 6枚/);
 assert.equal(strip.scrollLeft,5);
 assert.match(nodes['wait-button'].title,/未確認6枚/);
 ctx.waits=()=>[];
 vm.runInContext('updateHint()',ctx);
 assert.match(nodes['wait-detail-live'].innerHTML,/待ち牌はありません/);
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
