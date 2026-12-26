import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
// The gacha/achievement UI was deliberately rolled back. Keep the old
// specifications for a future reintroduction, and explicitly verify that
// the currently shipped games do not reference the retired entry point.
if(!existsSync(new URL('../games/bodojan/achievements.js',import.meta.url))){
 test('retired achievements.js is not loaded by the active titles',()=>{
  for(const path of ['index.html','plus/index.html','plus/play.html']){
   const html=readFileSync(new URL('../games/bodojan/'+path,import.meta.url),'utf8');
   assert.doesNotMatch(html,/src=["'][^"']*achievements\.js/);
  }
 });
 test.skip('legacy achievements.js suite (feature intentionally paused)');
}else{
const src=readFileSync(new URL('../games/bodojan/achievements.js',import.meta.url),'utf8');
function harness({locks=true,initial=null}={}){
 let value=initial,fail=false,tail=Promise.resolve();const storage={getItem(){return value},setItem(k,v){if(fail)throw Error('quota');value=v}};
 const window={localStorage:storage,crypto:webcrypto,navigator:locks?{locks:{request(k,fn){const next=tail.then(fn);tail=next.catch(()=>{});return next}}}:{}};
 const ctx={window,Event};vm.runInNewContext(src,ctx);return {a:window.BodojanAchievements,setFail:v=>fail=v,read:()=>value};
}
const match=(id,rest={})=>({id,finished:true,wins:0,pons:0,first:false,roles:[],...rest});
test('real completion only, persistent dedup, 1 ticket per finished match, no preview award',async()=>{
 const {a}=harness();const tracker=a.newMatch();assert(!await tracker.round({serial:1,win:true,pon:1,roleIds:['plus:リーチ']}));
 assert.equal(a.gachaInfo().tickets,0);assert(!await tracker.round({serial:1,win:true,finished:true}));assert(await tracker.round({serial:2,win:false,finished:true}));
 assert.equal(a.gachaInfo().tickets,1);
 assert(!await a.recordMatch(match('unfinished',{finished:false})));assert(await a.recordMatch(match('one')));assert(!await a.recordMatch(match('one')));
 assert.equal(a.gachaInfo().tickets,2);assert(a.isUnlocked('theme:board:green'));assert(!a.isUnlocked('theme:board:black'));
});
test('legacy selections, distinct editions, actual roles and repeated wins',async()=>{
 const {a}=harness();assert(!a.isUnlocked('plus-char:15'));await a.grantLegacy(['plus-char:15','theme:board:black']);assert(a.isUnlocked('plus-char:15'));assert(!a.isUnlocked('theme:board:black'));
 assert.deepEqual([...a.plusRoles([['基本の和了',1000],['ドラ×2',600],['裏ドラ×1',300],['スートイツ',1500],['キャラ刻子×2',1000]])],['plus:スートイツ','plus:キャラ刻子']);
 await a.recordOnline(match('remote1',{wins:1,roles:['base:2']}),'classic');await a.recordOnline(match('remote1',{wins:1,roles:['base:2']}),'blacklist');
 await a.recordOnline(match('remote2',{wins:1,roles:['base:2']}),'blacklist');assert.equal(a.list().find(x=>x.id==='ten-role').progress,2);
});
test('free gacha serialized and all unique; failure and unsupported locks cannot spend',async()=>{
 const h=harness(),a=h.a;for(let i=0;i<39;i++)await a.recordMatch(match('m'+i));
 h.setFail(true);assert.equal(await a.drawGacha(),null);assert.equal(a.gachaInfo().tickets,39);h.setFail(false);
 const won=await Promise.all(Array.from({length:13},()=>a.drawGacha()));assert.equal(won.filter(Boolean).length,13);assert.equal(new Set(won.filter(Boolean).map(x=>x.key)).size,13);assert.equal(won.filter(x=>x?.rarity==='jackpot').length,2);assert(a.isUnlocked('plus-char:15'));assert(a.isUnlocked('plus-char:16'));assert.equal(a.gachaInfo().remaining,0);assert.equal(a.gachaInfo().tickets,0);
 assert.equal(await a.drawGacha(),null);const no=harness({locks:false}).a;for(let i=0;i<3;i++)await no.recordMatch(match('n'+i));assert.equal(await no.drawGacha(),null);assert.equal(no.gachaInfo().tickets,3);
});
test('invalid existing storage never overwritten',async()=>{const h=harness({initial:'not json'});assert(!await h.a.recordMatch(match('x')));assert.equal(h.read(),'not json')});
test('server issues own definitive result once, stable across reconnect and rematch changes id',()=>{
 for(const plus of [false,true]){
  const create=plus?createBodojanPlus:createBodojan,act=plus?bodojanPlusAction:bodojanAction,view=plus?bodojanPlusView:bodojanView,advance=plus?advanceBodojanPlus:advanceBodojan;
  const g=create([{id:'p0',name:'a'},{id:'p1',name:'b'}],'p0',1000),cmd=(action,extra={},now=g.phaseStart+1)=>act(g,'p0',{stamp:g.stamp,action,...extra},now,true);
  assert(cmd('settings',{settings:{...g.settings,length:0,seats:4}}));assert(cmd('begin'));assert.equal(view(g,'p0').achievement,null);
  g.players.forEach(p=>p.cpu=true);let cap=0;while(g.phase!=='result'){assert(++cap<800);assert(advance(g,g.deadline))}
  g.players[0].cpu=false;g.players[1].cpu=false;
  const a=view(g,'p0').achievement,b=view(g,'p1').achievement;assert(a.finished&&b.finished);assert.notEqual(a.id,b.id);assert.deepEqual(view(g,'p0').achievement,a);assert.equal(view(g,g.players[2].id).achievement,null);
  if(!plus)assert(cmd('next',{},g.resultReadyAt));assert(cmd('rematch',{},g.resultReadyAt??g.phaseStart+1));assert.equal(view(g,'p0').achievement,null);assert.notEqual(g.achievement.id+':0',a.id);
 }
});

test('jackpots are weighted and legacy-set ownership removes both character and tile from pool',async()=>{
 const {a}=harness(),pool=a.gachaInfo().pool;
 assert.equal(pool.length,13);assert.equal(pool.find(x=>x.key==='plus-char:15').probability,1/24);assert.equal(pool.find(x=>x.rarity==='normal').probability,2/24);
 for(let i=0;i<5;i++)await a.recordMatch(match('a'+i,{wins:1}));assert(!a.isUnlocked('plus-char:15'));assert(!a.isUnlocked('plus-char:16'));
 await a.grantLegacy(['plus-char:15']);assert(a.isUnlocked('plus-char:15'));const remain=a.gachaInfo().pool;assert.equal(remain.length,12);assert.equal(remain.find(x=>x.key==='plus-char:16').probability,1/23);
 const state={version:1,tickets:3,gacha:remain.filter(x=>x.rarity==='normal').map(x=>x.key),matches:0,wins:0,firsts:0,pons:0,roles:[],recorded:[],legacy:['plus-char:15']};const b=harness({initial:JSON.stringify(state)}).a;assert.equal(b.gachaInfo().pool[0].probability,1);const final=await b.drawGacha();assert.equal(final.key,'plus-char:16');assert.equal(final.rarity,'jackpot');assert(b.isUnlocked('plus-char:16'));assert.equal(b.gachaInfo().remaining,0);
});

test('standard design only: all 11 nonstandard theme rewards are draw-only; old theme legacy is not ownership',async()=>{
 const groups={tile:['ivory','silver','gold','dark'],tilePattern:['plain','line','dots'],board:['green','blue','red','black'],boardPattern:['line','plain','grid','dots']};
 const state={version:1,tickets:6,gacha:['theme:tile:gold'],matches:50,wins:50,firsts:10,pons:10,roles:Array.from({length:12},(_,i)=>'plus:r'+i),recorded:[],legacy:['theme:tile:silver','theme:board:red','plus-char:15']};
 const fresh=harness().a;for(const [group,items] of Object.entries(groups))assert.deepEqual(items.filter(x=>fresh.isUnlocked('theme:'+group+':'+x)),[items[0]]);
 assert.equal(fresh.gachaInfo().pool.filter(x=>x.key.startsWith('theme:')).length,11);
 const {a}=harness({initial:JSON.stringify(state)});assert(a.isUnlocked('theme:tile:gold'));assert(a.isUnlocked('plus-char:15'));assert(!a.isUnlocked('theme:tile:silver'));assert(!a.isUnlocked('theme:board:red'));assert(!a.isUnlocked('theme:board:blue'));
 await a.grantLegacy(['theme:board:red','theme:tile:silver']);assert(!a.isUnlocked('theme:board:red'));assert(!a.isUnlocked('theme:tile:silver'));
 assert.equal(a.gachaInfo().pool.length,11);assert.equal(a.gachaInfo().tickets,6);
});

}
