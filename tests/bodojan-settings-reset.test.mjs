import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createBodojan,bodojanAction,bodojanView} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView} from '../worker/src/bodojan-plus-engine.js';
import {createBodojanDX,bodojanDXAction,bodojanDXView} from '../worker/src/bodojan-dx-engine.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const base='games/bodojan/';
const modes=[['base',createBodojan,bodojanAction,bodojanView],['plus',createBodojanPlus,bodojanPlusAction,bodojanPlusView],['dx',createBodojanDX,bodojanDXAction,bodojanDXView]];
const oneLine=(src,name)=>src.split('\n').find(line=>line.startsWith('function '+name+'('));
for(const [mode,create,action,view] of modes)test(mode+' reset agrees with worker defaults, is host-only and synchronizes without replacing humans',()=>{
 const g=create([{id:'p0',name:'Host'},{id:'p1',name:'Guest'}],'p0',1000),defaults=structuredClone(g.settings),src=read(base+(mode==='base'?'online-mode.js':mode+'/online.js'));
 const send=(id,settings)=>action(g,id,{stamp:g.stamp,action:'settings',settings},1001,true);
 assert.match(src,/host\?'[^']*id="(?:bodo|plus)-reset-settings"/);
 let fromClient;
 if(mode==='base'){
  fromClient=Function('return '+src.match(/settingsDraft=(\{seats:4,length:1,multi:true,limit:30,furiten:false,cpuDifficulty:'normal'\})/)[1])();
 }else{
  assert.match(src,/hostDraft=roomSettings\(\{\.\.\.matchDefaults,seats:matchDefaults\.count,picks:autoForSeats\(matchDefaults\.count,true\)\}\)/);
  const m=Function('return '+read(base+mode+'/play.html').match(/const matchDefaults=(\{[^}]+\})/)[1])();
  const {count,timerDefaultVersion,...rules}=m;
  fromClient={seats:count,...rules,picks:defaults.picks};
  assert.match(src,/onlinePickMode='auto';\s*hostDraft=roomSettings/);
  assert.match(src,/sessionStorage\.setItem\(selectionStore,detailSnapshot\.record\)/);
 }
 assert.deepEqual(fromClient,defaults);
 const different={...defaults,seats:2,length:2,multi:false,limit:300,furiten:!defaults.furiten,cpuDifficulty:'hard'};
 if(mode!=='base')Object.assign(different,{requireYaku:!defaults.requireYaku,dealerBonus:false,honbaBonus:false});
 assert(send('p0',different));const changed=structuredClone(g.settings);
 assert(!send('p1',fromClient));assert.deepEqual(g.settings,changed);
 assert(send('p0',fromClient));assert.deepEqual(g.settings,defaults);
 assert.deepEqual(view(g,'p1',1002).settings,defaults);
 assert.deepEqual(g.players.filter(p=>!p.cpu).map(p=>p.id),['p0','p1']);
 assert.equal(g.players.length,4);assert.equal(g.phase,'setup');
});
test('CPU reset only changes controls, and existing save/cancel is retained in all three games',()=>{
 const helpers=vm.createContext({});vm.runInContext(read(base+'reference-ui.js'),helpers);
 for(const b of [true,false]){
  const html=helpers.BodojanReferenceUI.cpuSettingsForm('',b);
  assert.match(html,/デフォルトに戻す/);assert.match(html,/設定を完了/);assert.match(html,/キャンセル/);
 }
 const opts=Object.fromEntries(['count','length','multi','limit','furiten','cpuDifficulty'].map(k=>[k,{value:'changed'}]));
 opts.matchSettingsScreen={classList:{contains:()=>false}};let refresh=0;
 const ctx=vm.createContext({modal:'home',$:k=>opts[k],refreshHomeSummary:()=>refresh++});
 vm.runInContext(oneLine(read(base+'index.html'),'resetLocalMatchDefaults')+'\nresetLocalMatchDefaults();',ctx);
 assert.deepEqual(Object.fromEntries(Object.entries(opts).filter(([k])=>k!=='matchSettingsScreen').map(([k,v])=>[k,v.value])),{count:'4',length:'1',multi:'1',limit:'30',furiten:'0',cpuDifficulty:'normal'});
 assert.equal(refresh,1);
 for(const mode of ['plus','dx']){
  const src=read(base+mode+'/index.html'),defaults=Function('return '+src.match(/const matchDefaults=(\{[^}]+\})/)[1])();
  const ids=['count','length','multi','limit','furiten','yaku','cpu','dealer-bonus','honba-bonus'];
  const controls=Object.fromEntries(ids.map(id=>['match-'+id,{value:'changed'}]));
  const c=vm.createContext({matchDefaults:defaults,$:id=>controls[id]});
  vm.runInContext(oneLine(src,'resetPlusMatchDefaults')+'\nresetPlusMatchDefaults();',c);
  assert.deepEqual(ids.map(id=>controls['match-'+id].value),[4,1,true,30,mode==='dx',mode==='dx','normal',true,true].map(String));
  assert.match(src,/finishMatchSettings\(\)\{.*saveMatch\(\);closeSetupDialog\(\)/);
 }
});
test('theme and display defaults apply only to personal appearance',()=>{
 const expected={tileColor:'ivory',tilePattern:'plain',boardColor:'green',boardPattern:'line'};
 for(const mode of ['plus','dx'])for(const name of ['index.html','play.html']){
  const theme={tileColor:'dark',tilePattern:'dots',boardColor:'red',boardPattern:'grid'},saved={},canvas={},calls=[];
  const c=vm.createContext({theme,localStorage:{setItem:(k,v)=>saved[k]=v},window:{MahjongDisplay:{set:m=>calls.push(m)}},document:{body:{dataset:canvas}},openPlusReference:x=>calls.push(x)});
  vm.runInContext(oneLine(read(base+mode+'/'+name),'resetPlusThemeDefaults')+'\nresetPlusThemeDefaults();',c);
  assert.deepEqual(theme,expected);assert.deepEqual(JSON.parse(saved['bodojan.theme']),expected);assert.deepEqual(calls,['character','themes']);
  if(name==='play.html')assert.deepEqual(canvas,expected);
 }
});
