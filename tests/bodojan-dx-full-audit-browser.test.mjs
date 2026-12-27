import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('Not Found')}});
const sizes=[[320,450],[390,660],[640,245],[844,390],[768,1024],[1366,768]];
const raf=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function panelCheck(p,rootSelector,buttonSelector){
 return await p.evaluate(({rootSelector,buttonSelector})=>{
  const root=document.querySelector(rootSelector),rr=root.getBoundingClientRect(),b=root.querySelector(buttonSelector),br=b?.getBoundingClientRect();
  const over=[...root.querySelectorAll('*')].filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).overflowX==='visible'&&e.getBoundingClientRect().width>5).map(e=>[e.tagName,e.className,e.clientWidth,e.scrollWidth]).slice(0,8);
  const rect=e=>e?.getBoundingClientRect().toJSON();
  return {panel:rect(root),button:rect(b),rootOverflow:root.scrollWidth>root.clientWidth+2,buttonInX:!b||br.left>=rr.left-1&&br.right<=rr.right+1,buttonOnScreen:!b||br.top>=-1&&br.bottom<=innerHeight+1,over,scroll:root.scrollHeight-root.clientHeight};
 },{rootSelector,buttonSelector});
}
test('DX real multi-ron settlement, score transfer and final result stay accessible in six viewports',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 const bugs=[];
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:660},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/?v=012');
  await page.setViewportSize({width:390,height:660});await raf(page);
  await page.locator('#match-settings').click();await page.locator('#match-length').selectOption('0');await page.locator('#dialog button.gold').click();
  await page.locator('#home-start').click();await page.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
  const f=page.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();S.phase='turn';S.turn=0;S.pending=null;S.dealStep=11;S.declare=false;S.limit=300;tsumoSkipped=true;reachSkipped=true;document.body.classList.remove('plus-booting');$('round-banner').classList.add('hide');render();});
  // Genuine scoring function for triple ron: all three hands complete on East.
  await f.evaluate(()=>{
   serial++;stopClock();S.phase='react';S.length=0;S.before=Array(4).fill(25000);S.players.forEach(p=>{p.score=25000;p.melds=[];p.reach=false;p.river=[]});S.players[1].hand=[0,1,2,9,10,11,18,19,20,27];S.players[2].hand=[3,4,5,12,13,14,21,22,23,27];S.players[3].hand=[6,7,8,15,16,17,24,25,26,27];
   S.last={t:27,from:0,item:{t:27,called:false,reach:false}};S.winFrom=0;S.pot=0;S.dora=4;S.doraIndicator=3;resultData([1,2,3],false);S.winWord='トリプルロン！';S.detailRevealLive=false;showResult();
  });
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});await f.waitForTimeout(80);await raf(f);
   const check=await panelCheck(f,'#panel','#plus-score');
   const details=await f.evaluate(()=>{const d=document.querySelector('.result-details');return {cards:d.querySelectorAll('.rd-card').length,w:d.clientWidth,sw:d.scrollWidth,sh:d.scrollHeight,h:d.clientHeight}});
   if(check.rootOverflow||!check.buttonInX||!check.buttonOnScreen||details.cards!==3||details.sw>details.w+2||details.h<20)bugs.push({where:'triple ron result',width,height,check,details});
  }
  await f.locator('#plus-score').click();await f.locator('#scorenext').waitFor({state:'visible'});await f.waitForFunction(()=>!$('scorenext').disabled,{},{timeout:12000});
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});await raf(f);
   const check=await panelCheck(f,'#panel','#scorenext');if(check.rootOverflow||!check.buttonInX||!check.buttonOnScreen)bugs.push({where:'score transfer',width,height,check});
  }
  await f.locator('#scorenext').click();await f.locator('#exit-match').waitFor({state:'attached'});
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});await raf(f);
   const check=await panelCheck(f,'#panel','#exit-match');if(check.rootOverflow||!check.buttonInX||!check.buttonOnScreen)bugs.push({where:'final result',width,height,check});
  }
  await f.locator('#exit-match').click();await page.locator('#home-start').waitFor();
  assert.deepEqual(errors,[]);
  console.log('DX_AUDIT',JSON.stringify(bugs));assert.deepEqual(bugs,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
