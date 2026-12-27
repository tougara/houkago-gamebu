import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp'};
test('11-tile mode title practice example, CPU wait candidate and Ittsu score panel use corrected rules',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});await p.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/');
  await p.locator('#home-roles').click();await p.locator('#dialog [data-pr-tab="base"]').click();
  const example=await p.locator('#dialog .pr-card .pr-tile').evaluateAll(els=>els.map(e=>+e.dataset.tile));
  assert.deepEqual(example,[0,1,2,3,4,5,18,19,20,27,27]);
  await p.locator('#dialog .pr-head-actions button:last-child').click();await p.locator('#home-start').click();
  await p.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
  const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{serial++;cancelScheduledStep();stopClock();closeDialog();S.phase='turn';S.turn=3;S.dealer=3;S.round=0;S.pending=null;S.dealStep=11;S.declare=false;S.dora=33;S.doraIndicator=32;S.players.forEach(q=>{q.melds=[];q.river=[];q.reach=false;q.drawn=null});S.players[0].hand=[0,1,9,10,11,21,22,23,4,4];selected=-1;document.body.classList.remove('plus-booting');render()});
  assert.notEqual(await f.evaluate(()=>candidateTargets[14]?.missing),1);
  await f.evaluate(()=>{S.players[0].hand=[1,2,9,10,11,21,22,23,4,4];render()});
  assert.equal(await f.evaluate(()=>candidateTargets[14]?.missing),1);
  // Real score settlement / result panel: 123,456,789 plus unrelated pair.
  await f.evaluate(()=>{serial++;cancelScheduledStep();stopClock();S.phase='react';S.turn=3;S.dealer=0;S.before=S.players.map(q=>q.score);S.players[1].hand=[0,1,2,3,4,5,6,7,8,13];S.players[1].melds=[];S.players[1].reach=false;S.players[1].drawn=null;const item={t:13,called:false,reach:false};S.players[3].river.push(item);S.last={from:3,t:13,item};S.winFrom=3;resultData([1],false);S.winWord='ロン！';S.detailRevealLive=false;showResult()});
  assert.equal(await f.evaluate(()=>S.results[0].han),2);
  assert.equal(await f.evaluate(()=>S.results[0].points),2000);
  assert.match(await f.locator('#panel .result-details').innerText(),/イッツー/);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
