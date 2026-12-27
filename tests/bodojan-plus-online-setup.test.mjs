import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createBodojanPlus,bodojanPlusView,bodojanPlusAction} from '../worker/src/bodojan-plus-engine.js';
const source=fs.readFileSync(new URL('../games/bodojan/plus/online.js',import.meta.url),'utf8');
const block=source.slice(source.indexOf('const PICK_LABELS='),source.indexOf('window.plusOnlineCVChanged='));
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
 const ctx=vm.createContext({g,room:{hostId:'p0',members},session:{id,code:'TEST'},S:null,window:{},NAMES:Array.from({length:20},(_,i)=>'キャラ'+i),connected:()=>true,isHost:()=>id==='p0',allConnected:()=>true,localDefaults:{...g.settings,count:4},hostDraft:null,onlinePickMode:'manual',onlineSelection:g.settings.picks.slice(),onlineRosterKey:'',selectionStore:'test',sessionStorage:{getItem:k=>sessionMap[k]||null,setItem:(k,v)=>sessionMap[k]=v},busy:false,notice:'',audio:{cvMarkup:()=>'<div>CV</div>',update(){}},esc:s=>String(s),avatar:i=>'<span class="avatar">'+i+'</span>',plusDifficultyName:x=>x,plusDifficultyChoices:[['easy','やさしい'],['normal','ふつう'],['hard','むずかしい']],validPicks:ids=>Array.isArray(ids)&&ids.length===7,rememberOnlinePicks(){},autoForSeats:()=>g.settings.picks.slice(),stopPlusDoraSlot(){},paintDora(){},clearTimers(){},openDialog,$:id=>nodes[id]||null,document:{querySelectorAll:sel=>all.filter(e=>Object.hasOwn(e.dataset,sel.slice(6,-1).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())))},openPlusAudio(){},openPlusReference(){},exitMenu(){},message(s){ctx.notice=s},send(action,extra={}){sent.push({action,...plain(extra)});return true}});
 vm.runInContext(block,ctx);vm.runInContext('setup()',ctx);
 return {ctx,nodes,all,sent,run:s=>vm.runInContext(s,ctx)};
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
   assert.equal((f.ctx.html.match(/<select id="plus-/g)||[]).length,9);
   assert.equal((f.ctx.html.match(/data-plus-pick=/g)||[]).length,7);
   assert.equal((f.ctx.html.match(/data-setup-cpu=/g)||[]).length,2);
   f.nodes['plus-length'].value='2';f.nodes['plus-length'].onchange();
   f.nodes['plus-apply'].onclick();
   const req=f.sent.at(-1);assert.equal(req.action,'settings');assert.equal(req.settings.length,2);
   assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,...req},Date.now()));
  }else{
   assert.doesNotMatch(f.ctx.html,/<select|data-plus-pick|data-setup-cpu|id="plus-apply"|自動ランダム/);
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
