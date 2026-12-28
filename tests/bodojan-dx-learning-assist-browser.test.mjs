import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp'};
test('DX11 learning assistant opens on actual CPU match, preserves sizing and explains visible counts and threats',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  const p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});await p.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());const errors=[];p.on('pageerror',e=>errors.push(e.stack));
  await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/');
  await p.locator('#home-start').click();await p.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
  const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{
   window.dxFixture=(hand,drawn=null,melds=[],kinds=[],sources=[],called=[])=>{
    serial++;cancelScheduledStep();stopClock();closeDialog();activeScoreRules=14;S.scoreRules=14;S.phase='turn';S.turn=0;S.dealer=0;S.round=0;S.pending=null;S.pendingKan=null;S.last=null;S.lastCall=null;S.hadCall=true;S.dealStep=11;S.declare=false;S.kanCount=0;S.deadWall=[27,28,0,1,9,10,18,19,31,32,33,26,25,24];S.doraIndicator=27;S.uraIndicator=28;S.dora=28;S.uraDora=29;S.doras=[28];S.uraDoras=[29];S.doraIndicators=[27];S.uraIndicators=[28];S.deck=Array(40).fill(3);
    S.players.forEach(q=>{Object.assign(q,{melds:[],meldKinds:[],meldSources:[],meldCalled:[],river:[],reach:false,drawn:null,rinshan:false,furitenPassed:false,ippatsu:false});q.hand=[7,9,10,13,15,17,22,23,30,33]});
    Object.assign(S.players[0],{hand,drawn,melds,meldKinds:kinds,meldSources:sources,meldCalled:called});selected=-1;inspectIndex=-1;kanSkipped=false;reachSkipped=false;tsumoSkipped=false;callPickKind=null;S.before=S.players.map(q=>q.score);document.body.classList.remove('plus-booting');render()
   };
   dxFixture([0,1,2,9,10,11,18,19,31,31,4],4);
   S.players[1].reach=true;S.players[1].river=[{t:34,called:false}];S.players[2].reach=true;S.players[2].river=[{t:0,called:false}];S.furiten=true;render();
  });
  for(const [width,height] of [[320,450],[390,720],[648,277],[844,390],[1024,768]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(100);
   const check=await f.evaluate(()=>{const root=$('role-candidates').getBoundingClientRect(),b=document.querySelector('[data-dx-assist]').getBoundingClientRect();return {within:b.left>=root.left-1&&b.right<=root.right+1&&b.bottom<=root.bottom+1,width:b.width,height:b.height}});
   assert(check.within,JSON.stringify({width,height,check}));
   await f.locator('[data-dx-assist]').click();
   await f.locator('.dx-assist-sheet').waitFor();
   assert.match(await f.locator('.dx-assist-sheet').innerText(),/テンパイ/);
   assert.match(await f.locator('.dx-assist-sheet').innerText(),/未確認枚数/);
   assert.equal(await f.locator('.dx-assist-threat').count(),2);
   const modal=await f.evaluate(()=>{const r=$('panel').getBoundingClientRect();return {width:r.width,screen:innerWidth,scroll:$('panel').scrollWidth,client:$('panel').clientWidth,paused:matchPauseAt!==null}});
   assert(modal.paused&&modal.width<=modal.screen+1&&modal.scroll<=modal.client+2,JSON.stringify(modal));
   await f.locator('#panel button.gold').click();
  }
  // All furiten messages are derived from actual shape waits, not assumptions about yaku.
  await f.evaluate(()=>{dxFixture([0,1,2,9,10,11,18,19,31,31]);S.turn=1;S.phase='react';S.furiten=true;S.players[0].river=[{t:20,called:false}];render()});
  for(const [width,height] of [[320,450],[390,720],[648,277],[844,390],[1024,768]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(80);
   assert.equal(await f.locator('#tenpai-badge').innerText(),'フリテン');
   assert.equal(await f.locator('#tenpai-badge').evaluate(e=>getComputedStyle(e).color),'rgb(166, 0, 19)');
   assert.match(await f.locator('#hint').innerText(),/ロン不可・ツモ可/);
   const g=await f.evaluate(()=>{const b=$('tenpai-badge'),r=b.getBoundingClientRect(),a=$('actions').getBoundingClientRect(),hand=$('handrow').getBoundingClientRect(),table=$('table').getBoundingClientRect();return {visible:r.width>0&&r.left>=a.left-1&&r.right<=a.right+1&&r.top>=a.top-1&&r.bottom<=a.bottom+1,hand:[hand.width,hand.height],table:[table.width,table.height]}});
   assert(g.visible,JSON.stringify({width,height,g}));
   await f.locator('#tenpai-badge').click();
   assert.match(await f.locator('.dx-assist-furiten').innerText(),/自分が捨てた待ち牌/);
   assert.match(await f.locator('.dx-assist-winds').innerText(),/場風：東/);
   assert.match(await f.locator('.dx-assist-winds').innerText(),/自風：東・親/);
   await f.locator('#panel button.gold').click();
   await f.evaluate(()=>{S.furiten=false;paintWait()});
   assert.equal(await f.locator('#tenpai-badge').innerText(),'テンパイ');
   const same=await f.evaluate(()=>{const h=$('handrow').getBoundingClientRect(),t=$('table').getBoundingClientRect();return {hand:[h.width,h.height],table:[t.width,t.height]}});
   assert.deepEqual(same,{hand:g.hand,table:g.table});
   await f.evaluate(()=>{S.furiten=true;paintWait()});
  }
  await f.evaluate(()=>{S.players[0].river=[];S.players[0].furitenPassed=true;paintWait()});
  assert.match(await f.locator('#tenpai-badge').getAttribute('title'),/次の自分のツモまで/);
  await f.evaluate(()=>{S.players[0].reach=true;paintWait()});
  assert.match(await f.locator('#tenpai-badge').getAttribute('title'),/この局のロン/);
  await f.evaluate(()=>{S.players[0].furitenPassed=false;S.players[0].reach=false;paintWait()});
  assert.equal(await f.locator('#tenpai-badge').innerText(),'テンパイ');
  await f.evaluate(()=>{dxFixture([0,1,2,9,10,11,18,19,31,31,20],20);S.furiten=true;selected=10;paintWait()});
  assert.equal(await f.locator('#tenpai-badge').innerText(),'フリテン注意');
  assert.match(await f.locator('#hint').innerText(),/捨てるとロン不可/);
  await f.evaluate(()=>{dxFixture([0,1,3,4,6,7,8,10,11,27]);S.turn=1;S.phase='react';const item={t:2,called:false,reach:false};S.players[1].river.push(item);S.last={from:1,t:2,item};resolveCalls(reactions().calls,[])});
  await f.locator('[data-dx-assist]').click();
  assert.match(await f.locator('.dx-assist-sheet').innerText(),/鳴く前に確認/);
  assert.match(await f.locator('.dx-assist-sheet').innerText(),/上家（直前の人）/);
  assert.match(await f.locator('.dx-assist-sheet').innerText(),/暗カンは門前を維持/);
  await f.locator('#panel button.gold').click();
  assert.equal(await f.locator('#decision [data-act="call-kind:chi"]').count(),1);
  assert.match(await f.locator('#decision [data-act="call-kind:chi"]').innerText(),/連番3枚/);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
