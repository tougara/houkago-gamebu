import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../games/bodojan/',import.meta.url);
const file=f=>readFileSync(new URL(f,root),'utf8');
const ctx=vm.createContext({});vm.runInContext(file('dialog-ui.js'),ctx);
const d=ctx.BodojanDialogs;
test('all three modes use the same confirmation with correct consequences and an explicit safe cancel',()=>{
 for(const [mode,yes] of [['cpu','タイトルへ戻る'],['stop','対局を中止する'],['leave','退室する']]){
  const html=d.exitMarkup(mode);
  assert.match(html,/role="alertdialog"/);assert.match(html,/id="series-exit-no"/);assert(html.includes(yes));
 }
 assert.match(d.exitMarkup('stop'),/全員の現在の対局/);
 const a={},b={focus(){this.focused=true}},status={},panel={querySelector:key=>({'#series-exit-yes':a,'#series-exit-no':b,'#series-exit-status':status}[key])};let y=0,n=0;
 d.bindExit(panel,()=>y++,()=>n++);assert(b.focused);assert.equal(y,0);b.onclick();assert.equal(n,1);a.onclick();a.onclick();assert.equal(y,1);assert.equal(a.disabled,true);assert.equal(b.disabled,true);
 d.exitStatus(panel,'通信に失敗しました',false);assert.equal(a.disabled,false);assert.equal(b.disabled,false);assert.equal(status.textContent,'通信に失敗しました');
});
test('online host can stop a match, guest cannot, and notice is safely escaped',()=>{
 assert.match(d.onlineMenu({host:true,setup:false}),/series-online-stop/);
 assert.doesNotMatch(d.onlineMenu({host:true,setup:true}),/series-online-stop/);
 assert.doesNotMatch(d.onlineMenu({host:false,setup:false}),/series-online-stop/);
 assert.match(d.onlineMenu({notice:'<img src=x>'}),/&lt;img src=x&gt;/);
 assert.equal(d.keepOnlineDialog('plus-reference',{sameRound:true,ownDecision:false,resync:false}),true);
 assert.equal(d.keepOnlineDialog('plus-reference',{sameRound:true,ownDecision:true,resync:false}),false);
 assert.equal(d.keepOnlineDialog('online-exit-confirm',{sameRound:true,ownDecision:true,resync:false}),true);
 assert.equal(d.keepOnlineDialog('plus-reference',{sameRound:false,ownDecision:false,resync:false}),false);
});
test('production series load shared confirmation, title full-screen and fixed role filters',()=>{
 for(const h of [file('index.html'),file('plus/play.html')]){assert.match(h,/dialog-ui\.js\?v=\d+/);assert.match(h,/BodojanDialogs\.exitMarkup\('cpu'\)/)}
 assert.doesNotMatch(file('index.html'),/!confirm\('対局を終了/);
 for(const f of ['online-mode.js','plus/online.js']){const h=file(f);assert.match(h,/BodojanDialogs\.onlineMenu\(/);assert.match(h,/BodojanDialogs\.exitMarkup\(mode\)/)}
 assert.match(file('settings-ui.css'),/#panel\[data-view="home"\]\{width:100%/);
 assert.match(file('plus/reference.js'),/function updateTab\(root,page,html\)/);
});

test('observer role changes carry their own transition reason through the hosted return bridge',()=>{
 const calls=[],warnings=[],child={bodojanAudioHost:{leaveBodojanHostedMatch:(w,clear,reason)=>{calls.push([w,clear,reason]);return true}}};
 const c=vm.createContext({window:child,console:{warn:(...x)=>warnings.push(x)}});
 vm.runInContext(file('dialog-ui.js'),c);
 let cleaned=0;
 child.BodojanDialogs.finishOnlineReturn('/online/?room=1234',false,[()=>cleaned++],'role-swap');
 assert.equal(cleaned,1);assert.deepEqual(calls,[[child,false,'role-swap']]);assert.equal(warnings.length,0);
 child.BodojanDialogs.finishOnlineReturn('/online/?room=1234',false,[]);
 assert.equal(calls.at(-1)[2],'end');
 for(const f of ['online-mode.js','plus/online.js','dx/online.js']){
  const src=file(f);
  assert.match(src,/if\(g&&\(room\.bodojan\.spectator===true\)!==spectating\)\{goLobby\(false,'role-swap'\);return\}/);
  assert.match(src,/if\((?:room\.gameId[^\n]+\|\|)?room\.phase!=='bodojan'\|\|!room\.bodojan\s*\)\{goLobby\(\);return\}/);
 }
 const lobby=readFileSync(new URL('../../online/lobby.js',root),'utf8');
 assert.match(lobby,/roleSwapReturn\?'神視点の交代中です。対局画面を切り替えています':'対局が終了しました。ロビーへ戻っています'/);
 assert.match(lobby,/神視点の交代が完了しました/);
});
