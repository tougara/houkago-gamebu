import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
// The gacha/achievement UI was deliberately rolled back. Keep the old
// specifications for a future reintroduction, and explicitly verify that
// the currently shipped games do not reference the retired entry point.
if(!fs.existsSync(new URL('../games/bodojan/achievements-ui.js',import.meta.url))){
 test('retired achievements-ui.js is not loaded by the active titles',()=>{
  for(const path of ['index.html','plus/index.html','plus/play.html']){
   const html=fs.readFileSync(new URL('../games/bodojan/'+path,import.meta.url),'utf8');
   assert.doesNotMatch(html,/src=["'][^"']*achievements-ui\.js/);
  }
 });
 test.skip('legacy achievements-ui.js suite (feature intentionally paused)');
}else{
const uiSource=fs.readFileSync(new URL('../games/bodojan/achievements-ui.js',import.meta.url),'utf8');
const selectionSource=fs.readFileSync(new URL('../games/bodojan/plus/selection.js',import.meta.url),'utf8');
const fixture=(saved={},grantOK=true)=>{
 const storage=new Map(Object.entries(saved)),owned=new Set(),calls=[];
 const window={BodojanAchievements:{list:()=>[{id:'x',title:'実績',description:'5回完走',progress:2,target:5,unlocked:false,reward:{key:'cv:momo',label:'もも'}},{id:'y',title:'一位',description:'一位',progress:0,target:1,unlocked:false,reward:{key:'theme:board:blue',label:'青の卓'}}],isUnlocked:key=>!['plus-char:15','plus-char:16','cv:momo','theme:board:blue'].includes(key)||owned.has(key),grantLegacy:keys=>{calls.push(keys.slice());keys.forEach(k=>owned.add(k));return grantOK},gachaInfo:()=>({tickets:3,cost:3,remaining:2,total:10,pool:[{key:'plus-char:15',label:'きほ（キャラ・牌）',probability:1/3,rarity:'jackpot'},{key:'theme:board:black',label:'黒',probability:2/3,rarity:'normal'}],canDraw:true})}};
 const c=vm.createContext({window,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},setTimeout,clearTimeout});
 vm.runInContext(uiSource,c); c.BodojanAchievementUI=window.BodojanAchievementUI;
 return {c,api:window.BodojanAchievementUI,owned,storage,calls};
};
test('legacy migration grants only existing explicit selections, not old automatic tile picks',async()=>{
 const f=fixture({'bodojan.plus.avatar':'15','bodojan.plus.characters':'[16,0,1,2,3,4,5]','bodojan.plus.pickMode':'auto','bodojan.audio':'{"cv":"momo"}','bodojan.theme':'{"boardColor":"blue"}'});
 assert.equal(f.api.can('plus-char:15'),true);assert.equal(f.api.can('plus-char:16'),false);
 assert.equal(f.api.can('cv:momo'),true);assert.equal(f.api.can('theme:board:blue'),false);
 await Promise.resolve();assert.equal(f.storage.get('bodojan.achievements.legacy.v1'),'1');
 f.storage.set('bodojan.plus.avatar','16');f.api.migrateLegacy();assert.equal(f.calls.length,1);assert.equal(f.api.can('plus-char:16'),false);
});
test('locked reward stays visible and rejects option selection; existing remote selection is unchanged',()=>{
 const {api}=fixture();
 assert.match(api.lockAttr('plus-char:15'),/aria-disabled="true".*data-achievement-lock="plus-char:15"/);
 assert.match(api.option(15,'きほ','plus-char:15',0),/disabled .*きほ/);
 assert.doesNotMatch(api.option(15,'きほ','plus-char:15',15,true),/disabled/);
 assert.equal(api.themeKey('boardPattern','dots'),'theme:boardPattern:dots');
});
test('gacha explains exact dynamic proportions and jackpot, accessibility and progress',()=>{
 const {api}=fixture();
 const h=api.markup('close()');
 assert.match(h,/大当たり.*きほ/);assert.match(h,/33\.33%/);assert.match(h,/66\.67%/);
 assert.match(h,/aria-valuenow="2"/);assert.match(h,/3枚で1回引く/);assert.match(h,/重複・課金なし/);
});
test('random picks never include locked character; seven distinct colors preserved on unlock',()=>{
 const {c,owned}=fixture();
 c.PLUS_AVATARS=[...Array.from({length:14},(_,i)=>i),15,16];
 c.C=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9,10,11];
 c.isPlusHead=n=>n===15||n===16;
 vm.runInContext(selectionSource+'\nglobalThis.selection=PlusSelection;',c);
 for(let i=0;i<100;i++){
  const a=c.selection.randomPicks([0,1,2,3]);assert.equal(a.length,7);assert.equal(new Set(a.map(n=>c.C[n])).size,7);assert.ok(!a.includes(15)&&!a.includes(16));
 }
 owned.add('plus-char:15');
 let found=false;for(let i=0;i<100;i++){const a=c.selection.randomPicks([0,1,2,3]);if(a.includes(15))found=true;assert.ok(!a.includes(16))}
 assert.ok(found);
});

test('legacy marker is not committed when persistence fails but pending unlock is available',async()=>{
 const f=fixture({'bodojan.plus.avatar':'15'},false);await Promise.resolve();
 assert.equal(f.api.can('plus-char:15'),true);assert.equal(f.storage.has('bodojan.achievements.legacy.v1'),false);
});

test('full-screen pickup is the default with ticket, rate dialog and no paid purchases',()=>{
 const {api,owned}=fixture();const h=api.markup('close()');
 assert.match(h,/achievement-full/);assert.match(h,/data-gacha-ticket>🎟 3 枚/);
 assert.match(h,/data-achievement-tab="gacha"/);assert.match(h,/提供割合・詳細/);
 assert.match(h,/role="dialog" aria-label="提供割合" hidden/);
 assert.match(h,/大当たりは＋限定キャラ・牌/);assert.match(h,/全シリーズ共通/);
 assert.match(h,/alt="きほ"/);assert.match(h,/alt="いちか"/);
 assert.doesNotMatch(h,/10連|購入する|料金を支払う/);
 const css=fs.readFileSync(new URL('../games/bodojan/achievements-ui.css',import.meta.url),'utf8');
 assert.match(css,/\.achievement-sheet\.achievement-full\{width:100%;height:100%/);
 assert.match(css,/\.achievement-full \.achievement-rate-modal\[hidden\]\{display:none!important\}/);
});

}
