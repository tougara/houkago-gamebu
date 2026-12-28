import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.m4a':'audio/mp4'};
async function assertCallVoice(page,id,cv='ichika',count=1){
 await page.waitForFunction(({id,cv,count})=>window.dxCallLog?.filter(x=>x.id===id&&x.cv===cv&&x.accepted&&x.dxCall).length>=count,{id,cv,count});
 await page.waitForFunction(async({id,cv})=>{
  const se=window.BodojanSE,src=se.voiceSource,bank=se.getCVBank(cv);if(!src)return false;
  const ids=id==='kan'?['kan','kan2']:[id];const buffers=await Promise.all(ids.filter(x=>bank.urls.has(x)).map(x=>bank.load(x,se.player.context)));
  return buffers.some(b=>b&&b===src.buffer);
 },{id,cv},{timeout:5000});
}
test('DX11 actual match: choose Chi, concealed/open/additional Kan, physical four-tile groups, kan dora, result and responsive controls',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  const p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});await p.route(/\.(mp3|m4a|wav)(\?|$)/,r=>/\/voices\/plus\/[^/]+\/(chi|kan2?|pon)\.m4a/.test(r.request().url())?r.continue():r.abort());const errors=[];p.on('pageerror',e=>errors.push(e.stack));
  await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/');
  await p.waitForFunction(()=>!!window.BodojanSE?.getCVBank);
  await p.evaluate(()=>{const a=BodojanSE,old=a.playVoice.bind(a);window.dxCallLog=[];a.playVoice=(id,preview,cv,done,opts)=>{const accepted=old(id,preview,cv,done,opts);if(['chi','kan','pon'].includes(id))window.dxCallLog.push({id,cv,accepted,dxCall:opts?.dxCall===true||id==='pon'});return accepted}});
  await p.locator('#home-start').click();await p.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
  const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{
   window.dxFixture=(hand,drawn=null,melds=[],kinds=[],sources=[],called=[])=>{
    serial++;cancelScheduledStep();stopClock();closeDialog();activeScoreRules=14;S.scoreRules=14;S.phase='turn';S.turn=0;S.dealer=0;S.round=0;S.pending=null;S.pendingKan=null;S.last=null;S.lastCall=null;S.hadCall=true;S.dealStep=11;S.declare=false;S.kanCount=0;S.deadWall=[27,28,0,1,9,10,18,19,31,32,33,26,25,24];S.doraIndicator=27;S.uraIndicator=28;S.dora=28;S.uraDora=29;S.doras=[28];S.uraDoras=[29];S.doraIndicators=[27];S.uraIndicators=[28];S.deck=Array(40).fill(3);
    S.players.forEach(q=>{Object.assign(q,{melds:[],meldKinds:[],meldSources:[],meldCalled:[],river:[],reach:false,drawn:null,rinshan:false,furitenPassed:false,ippatsu:false});q.hand=[7,9,10,13,15,17,22,23,30,33]});
    Object.assign(S.players[0],{hand,drawn,melds,meldKinds:kinds,meldSources:sources,meldCalled:called});selected=-1;inspectIndex=-1;kanSkipped=false;reachSkipped=false;tsumoSkipped=false;callPickKind=null;S.before=S.players.map(q=>q.score);document.body.classList.remove('plus-booting');render()
   };
   dxFixture([0,1,3,4,6,7,8,10,11,27]);
   S.turn=1;S.phase='react';const item={t:2,called:false,reach:false};S.players[1].river.push(item);S.last={from:1,t:2,item};resolveCalls(reactions().calls,[]);
  });
  assert.equal(await f.locator('#decision [data-act="call-kind:chi"]').count(),1);
  await f.locator('#decision [data-act="call-kind:chi"]').click();
  assert.equal(await f.locator('#decision [data-act^="call-option:"]').count(),3);
  await f.locator('#decision [data-act="call-option:0"]').click();
  assert.equal(await f.evaluate(()=>S.players[0].meldKinds[0]),'chi');await assertCallVoice(p,'chi');
  assert.equal(await f.evaluate(()=>S.players[1].river[0].called),true);
  assert.equal(await f.locator('#handrow .plus-pon-group .plus-meld').count(),3);
  assert.equal(await f.locator('#handrow .plus-pon-group .sideways').count(),1);
  // Concealed Kan uses one logical meld, four displayed physical tiles and a replacement.
  await f.evaluate(()=>dxFixture([0,0,0,10,11,12,18,19,23,31,0],0));
  await f.locator('#decision [data-act="call-option:0"]').click();
  assert.equal(await f.evaluate(()=>S.players[0].meldKinds[0]),'ankan');await assertCallVoice(p,'kan');
  assert.deepEqual(await f.evaluate(()=>[S.players[0].melds[0].length,S.players[0].hand.length,S.deck.length,S.deadWall.length,S.doras.length,isClosed(S.players[0]),S.players[0].rinshan]),[4,8,39,14,2,true,true]);
  assert.equal(await f.locator('#handrow .dx-kan .plus-meld').count(),4);
  assert.equal(await f.locator('#handrow .dx-ankan .sideways').count(),0);
  assert.equal(await f.locator('#dora-hud .dora-window').count(),2);
  for(const [width,height] of [[320,450],[390,720],[648,277],[844,390],[1024,768]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(100);
   const check=await f.evaluate(()=>{const r=$('handrow').getBoundingClientRect(),ts=[...$('handrow').querySelectorAll('.handtile')].map(e=>e.getBoundingClientRect());return {all:ts.every(t=>t.left>=r.left-2&&t.right<=r.right+2),scroll:document.documentElement.scrollWidth<=innerWidth+1}});
   assert(check.all&&check.scroll,JSON.stringify({width,height,check}))
  }
  // Additional Kan with no robbing win: the original meld grows, not a new group.
  await f.evaluate(()=>dxFixture([10,11,12,18,19,23,31,0],0,[[0,0,0]],['pon'],[1],[0]));
  await f.locator('#decision [data-act="call-option:0"]').click();
  await f.waitForFunction(()=>S.players[0].meldKinds[0]==='kakan');await assertCallVoice(p,'kan','ichika',2);
  assert.deepEqual(await f.evaluate(()=>[S.players[0].melds.length,S.players[0].melds[0].length,S.players[0].hand.length,S.doras.length]),[1,4,8,2]);
  // Discard Kan is offered as a choice beside Pon.
  await f.evaluate(()=>{dxFixture([31,31,31,0,1,2,10,11,12,27]);S.turn=1;S.phase='react';const item={t:31,called:false,reach:false};S.players[1].river.push(item);S.last={from:1,t:31,item};resolveCalls(reactions().calls,[])});
  assert.match(await f.locator('#decision').innerText(),/カン/);
  await f.locator('#decision [data-act="call-option:1"]').click();
  assert.deepEqual(await f.evaluate(()=>[S.players[0].meldKinds[0],S.players[0].melds[0].length,S.players[0].hand.length,isClosed(S.players[0])]),['minkan',4,8,false]);await assertCallVoice(p,'kan','ichika',3);
  // Result roles: all honors and three-kan logical shape with physical 12 tiles.
  await f.evaluate(()=>{dxFixture([28,28,28,29,29,29,30,30],30,[[27,27,27,27]],['ankan'],[null],[null]);S.doras=[28,29];S.doraIndicators=[27,28];S.players[0].rinshan=true;S.winFrom=null;resultData([0],true);S.winWord='ツモ！';S.detailRevealLive=false;showResult()});
  assert.equal(await f.evaluate(()=>S.results[0].han),13);
  assert.match(await f.locator('#panel').innerText(),/ショウスーシー/);
  assert.equal(await f.locator('#panel .rd-group .rd-tile').count(),12);
  assert.equal(await f.locator('#panel .rd-extra-doras .rd-dora-item').count(),2);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
