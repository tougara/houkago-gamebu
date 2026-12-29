import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createBodojanPlus,bodojanPlusView,bodojanPlusAction} from '../worker/src/bodojan-plus-engine.js';
const source=fs.readFileSync(new URL('../games/bodojan/plus/online.js',import.meta.url),'utf8');
const block=source.slice(source.indexOf('function observerSummary('),source.indexOf('function paintObserverStatus('))+source.slice(source.indexOf('const PICK_LABELS='),source.indexOf('window.plusOnlineCVChanged='));
const members=[{id:'p0',name:'ホスト',connected:true},{id:'p1',name:'ゲスト',connected:true}];
const plain=x=>JSON.parse(JSON.stringify(x));
function fixture(id,game){
 const g=bodojanPlusView(game,id,Date.now()),sent=[],all=[],nodes={},sessionMap={};
 const panel={dataset:{view:''}};
 const openDialog=(html,view)=>{
  all.length=0;for(const k of Object.keys(nodes))delete nodes[k];nodes.panel=panel;panel.dataset.view=view;ctx.html=html;
  for(const match of html.matchAll(/<(button|select|div|p|span)\b([^>]*)>/g)){
   const tag=match[1],attrs=match[2],el={dataset:{},disabled:/\bdisabled\b/.test(attrs),scrollTop:0,setAttribute(){},innerHTML:''};
   for(const m of attrs.matchAll(/data-([\w-]+)="([^"]*)"/g)){const k=m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase());el.dataset[k]=m[2]}
   const id=attrs.match(/\bid="([^"]*)"/)?.[1];if(id)nodes[id]=el;
   if(Object.keys(el.dataset).length)all.push(el);
   if(tag==='select'){
    const end=html.indexOf('</select>',match.index),options=[...html.slice(match.index,end).matchAll(/<option value="([^"]*)"\s*([^>]*)>/g)];
    el.value=options.find(m=>m[2].includes('selected'))?.[1]||options[0]?.[1];
   }
  }
 };
 const ctx=vm.createContext({g,room:{hostId:'p0',members},session:{id,code:'TEST'},S:null,window:{},NAMES:Array.from({length:20},(_,i)=>'キャラ'+i),connected:()=>true,isHost:()=>id==='p0',allConnected:()=>true,localDefaults:{...g.settings,count:4},matchDefaults:Function('return '+fs.readFileSync(new URL('../games/bodojan/plus/play.html',import.meta.url),'utf8').match(/const matchDefaults=(\{[^}]+\})/)[1])(),hostDraft:null,onlinePickMode:'manual',onlineSelection:g.settings.picks.slice(),onlineRosterKey:'',selectionStore:'test',sessionStorage:{getItem:k=>sessionMap[k]||null,setItem:(k,v)=>sessionMap[k]=v,removeItem:k=>delete sessionMap[k]},busy:false,notice:'',audio:{cvMarkup:()=>'<div>CV</div>',update(){}},esc:s=>String(s),avatar:i=>'<span class="avatar">'+i+'</span>',plusDifficultyName:x=>x,plusDifficultyChoices:[['easy','やさしい'],['normal','ふつう'],['hard','むずかしい']],validPicks:ids=>Array.isArray(ids)&&ids.length===7,rememberOnlinePicks(){},autoForSeats:()=>g.settings.picks.slice(),stopPlusDoraSlot(){},paintDora(){},clearTimers(){},openDialog,$:id=>nodes[id]||null,document:{querySelectorAll:sel=>all.filter(e=>Object.hasOwn(e.dataset,sel.slice(6,-1).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())))},openPlusAudio(){},openPlusReference(){},exitMenu(){},message(s){ctx.notice=s},send(action,extra={}){sent.push({action,...plain(extra)});return true}});
 vm.runInContext(block,ctx);vm.runInContext('setup()',ctx);
 return {ctx,nodes,all,sent,sessionMap,run:s=>vm.runInContext(s,ctx)};
}
test('online main has exactly one self character button, no hidden editing fields, role-aware settings',()=>{
 const g=createBodojanPlus(members,'p0',Date.now());
 for(const id of ['p0','p1']){
  const f=fixture(id,g),html=f.ctx.html;
  assert.equal((html.match(/data-plus-avatar=/g)||[]).length,1);
  assert.match(html,new RegExp('data-plus-avatar="'+id+'"'));
  assert.equal((html.match(/<article class="plus-lobby-player/g)||[]).length,3);
  assert.doesNotMatch(html,/<select id="plus-(?:seats|limit)|data-plus-pick|id="plus-apply"/);
  f.nodes['plus-setup-settings'].onclick();
  assert.match(f.ctx.html,/対局ルール/);
  if(id==='p0'){
   assert.equal((f.ctx.html.match(/<select id="plus-/g)||[]).length,8);assert.match(f.ctx.html,/id="plus-reset-settings"/);assert.doesNotMatch(f.ctx.html,/plus-honba-bonus/);
   assert.equal((f.ctx.html.match(/data-plus-pick=/g)||[]).length,7);
   assert.equal((f.ctx.html.match(/data-setup-cpu=/g)||[]).length,2);
   f.nodes['plus-length'].value='2';f.nodes['plus-length'].onchange();
   f.nodes['plus-apply'].onclick();
   const req=f.sent.at(-1);assert.equal(req.action,'settings');assert.equal(req.settings.length,2);
   assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,...req},Date.now()));
  }else{
   assert.doesNotMatch(f.ctx.html,/<select|data-plus-pick|data-setup-cpu|id="plus-apply"|id="plus-reset-settings"|自動ランダム/);
   assert.match(f.ctx.html,/半荘戦/);assert.match(f.ctx.html,/閲覧のみ/);
   f.nodes['plus-detail-back'].onclick();assert.doesNotMatch(f.ctx.html,/id="plus-begin"/);assert.equal(f.sent.length,0);
  }
 }
});
test('cancel returns to the previous settings draft and host begin sends settings for changed draft before start',()=>{
 const g=createBodojanPlus(members,'p0',Date.now()),f=fixture('p0',g);
 f.nodes['plus-setup-settings'].onclick();f.nodes['plus-length'].value='2';f.nodes['plus-length'].onchange();f.nodes['plus-detail-back'].onclick();
 assert.match(f.ctx.html,/東風戦/);assert.doesNotMatch(f.ctx.html,/半荘戦/);assert.equal(f.sent.length,0);
 f.run('hostDraft.length=2;setup()');f.nodes['plus-begin'].onclick();
 assert.equal(f.sent.at(-1).action,'settings');assert.equal(f.sent.at(-1).settings.length,2);assert(f.run('pendingSettings.begin'));
});

test('automatic picks are re-evaluated against added CPU avatars before saving or beginning',()=>{
 const g=createBodojanPlus(members,'p0',Date.now());
 const initial={...g.settings,seats:2,picks:[2,3,4,5,6,9,12]};
 assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,action:'settings',settings:initial}));
 const f=fixture('p0',g);
 // Use the real browser auto-selection functions instead of the fixture stub.
 const selection=fs.readFileSync(new URL('../games/bodojan/plus/selection.js',import.meta.url),'utf8');
 f.ctx.C=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9,10,11,12,13];
 f.ctx.PLUS_AVATARS=[...Array.from({length:14},(_,i)=>i),15,16,17,18];
 vm.runInContext(selection,f.ctx);
 vm.runInContext(source.slice(source.indexOf('function autoForSeats('),source.indexOf('function message(')),f.ctx);
 f.run("onlinePickMode='auto';onlineRosterKey='4:0,1';onlineSelection=g.settings.picks.slice();hostDraft.seats=4;setup()");
 f.nodes['plus-begin'].onclick();
 const first=f.sent.at(-1);assert.equal(first.action,'settings');assert.equal(first.settings.seats,4);
 assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,...first}));
 // Newly added CPU avatars can collide with the old selections; force
 // this valid roster deterministically to exercise the regression.
 g.players[2].avatar=2;g.players[3].avatar=3;
 f.ctx.g=bodojanPlusView(g,'p0',Date.now());
 assert.equal(f.run('finishSettingsAck(g)'),true);
 const second=f.sent.at(-1);assert.equal(second.action,'settings');
 assert.notDeepEqual(second.settings.picks,first.settings.picks);
 assert(second.settings.picks.every(id=>!g.players.some(p=>p.avatar===id)));
 assert.equal(f.sent.filter(x=>x.action==='begin').length,0);
 assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,...second}));
 f.ctx.g=bodojanPlusView(g,'p0',Date.now());
 assert.equal(f.run('finishSettingsAck(g)'),true);
 assert.equal(f.sent.at(-1).action,'begin');
 assert.equal(f.sent.filter(x=>x.action==='settings').length,2);
});
test('manual picks stay unchanged after resize, even if the new CPU shares the selected avatar',()=>{
 const g=createBodojanPlus(members,'p0',Date.now()),f=fixture('p0',g);
 f.run('hostDraft.seats=3;setup()');f.nodes['plus-begin'].onclick();
 const first=f.sent.at(-1);assert.equal(first.action,'settings');
 assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,...first}));
 f.ctx.g=bodojanPlusView(g,'p0',Date.now());
 assert.equal(f.run('finishSettingsAck(g)'),true);
 assert.equal(f.sent.at(-1).action,'begin');
 assert.equal(f.sent.filter(x=>x.action==='settings').length,1);
 assert.deepEqual(g.settings.picks,first.settings.picks);
});


test('cancel restores exact room selection storage or removes a record created only by the canceled edit',()=>{
 const g=createBodojanPlus(members,'p0',Date.now());
 for(const existing of [null,'{ "mode": "manual", "picks": [0,1,3,2,4,5,6], "roster": "" }']){
  const f=fixture('p0',g);
  vm.runInContext(source.slice(source.indexOf('function rememberOnlinePicks('),source.indexOf('function autoForSeats(')),f.ctx);
  f.run("onlineSelection="+(existing?'g.settings.picks.slice()':'null')+";onlinePickMode='manual';setup()");
  if(existing!==null)f.sessionMap.test=existing;
  f.nodes['plus-setup-settings'].onclick();
  const prior=f.run('detailSnapshot.draft.picks.slice()');
  f.run("onlineSelection=[17,1,3,2,4,5,6];hostDraft.picks=onlineSelection.slice();rememberOnlinePicks()");
  assert.notEqual(f.sessionMap.test,existing);
  f.nodes['plus-detail-back'].onclick();
  assert.deepEqual(plain(f.run('hostDraft.picks')),plain(prior));
  assert.equal(f.sessionMap.test,existing??undefined);
  assert.equal(f.sent.length,0);
 }
});

test('host reset updates visible draft, cancel preserves old choice, save sends fixed honba and 300 seconds',()=>{
 const g=createBodojanPlus(members,'p0',Date.now());
 g.settings.limit=60;g.settings.length=2;g.settings.dealerBonus=false;
 const f=fixture('p0',g);
 f.nodes['plus-setup-settings'].onclick();
 f.nodes['plus-reset-settings'].onclick();
 assert.equal(f.nodes['plus-limit'].value,'300');
 assert.equal(f.nodes['plus-length'].value,'1');
 assert.equal(f.nodes['plus-dealer-bonus'].value,'true');
 assert.equal(f.sent.length,0);
 f.nodes['plus-detail-back'].onclick();
 f.nodes['plus-setup-settings'].onclick();
 assert.equal(f.nodes['plus-limit'].value,'60');
 f.nodes['plus-reset-settings'].onclick();
 f.nodes['plus-apply'].onclick();
 const req=f.sent.at(-1);
 assert.equal(req.action,'settings');assert.equal(req.settings.limit,300);assert.equal(req.settings.honbaBonus,true);
 assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,...req},Date.now()));
 assert.equal(bodojanPlusView(g,'p1').settings.limit,300);
});
