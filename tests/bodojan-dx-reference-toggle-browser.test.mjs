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
const server=createServer(async(req,res)=>{
 try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('Not found')}
});
const sizes=[[320,450],[390,720],[640,245],[844,390],[768,1024],[1024,768],[1366,768],[1920,940]];
const raf=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function toggleReference(page,screenSelector){
 const selector=screenSelector+' .pr-head-actions [data-mahjong-toggle]';
 await page.locator(selector).waitFor();
 await raf(page);
 await page.evaluate(screen=>{
  const root=document.querySelector(screen),scroll=root.querySelector('.pr-scroll');scroll.scrollTop=Math.min(111,scroll.scrollHeight-scroll.clientHeight);
  const faces=[...root.querySelectorAll('[data-mahjong-face]')];
  window.referenceBefore={mode:MahjongDisplay.mode(),scroll,top:scroll.scrollTop,faces,ids:faces.map(e=>e.dataset.mahjongFace),tab:root.querySelector('[aria-selected="true"]')??root.querySelector('[data-inventory-mode][aria-pressed="true"]')};
 },screenSelector);
 await page.locator(selector).click();
 await raf(page);
 const result=await page.evaluate(screen=>{
  const root=document.querySelector(screen),saved=window.referenceBefore,scroll=root.querySelector('.pr-scroll'),faces=[...root.querySelectorAll('[data-mahjong-face]')],on=MahjongDisplay.mode()==='traditional',button=root.querySelector('.pr-head-actions [data-mahjong-toggle]'),back=root.querySelector('.pr-head-actions button:last-child');
  const head=root.querySelector('.pr-head').getBoundingClientRect(),h=root.querySelector('h2').getBoundingClientRect(),b=button.getBoundingClientRect(),r=back.getBoundingClientRect();
  const fits=h.right<=b.left+1&&b.right<=r.left+1&&r.right<=head.right+1&&head.left>=0&&head.right<=innerWidth+1&&head.bottom<=innerHeight+1;
  const colors=Object.fromEntries(['m1','p1','s1','east','south','m5r','p5r','s5r'].map(name=>[name,faces.find(e=>e.dataset.mahjongFace===name)?getComputedStyle(faces.find(e=>e.dataset.mahjongFace===name)).backgroundColor:null]));
  return {modeChanged:saved.mode!==MahjongDisplay.mode(),on,scroll:saved.scroll===scroll&&Math.abs(saved.top-scroll.scrollTop)<=1,top:saved.top,after:scroll.scrollTop,
   facesStable:saved.faces.length===faces.length&&faces.every((e,i)=>e===saved.faces[i]&&e.dataset.mahjongFace===saved.ids[i]),
   tab:saved.tab===(root.querySelector('[aria-selected="true"]')??root.querySelector('[data-inventory-mode][aria-pressed="true"]')),
   render:faces.every(e=>on?getComputedStyle(e).backgroundImage.startsWith('url("data:image/svg+xml,'):getComputedStyle(e.children[0]).visibility==='visible'),
   pressed:button.getAttribute('aria-pressed')===String(on),fits,count:faces.length,colors};
 },screenSelector);
 assert(result.modeChanged&&result.scroll&&result.facesStable&&result.tab&&result.render&&result.pressed&&result.fits&&result.count>0,JSON.stringify(result));
 return result;
}
test('DX reference headers switch the same local tile preference without resetting tabs, scroll or match',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:720}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/?v=013');
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});await raf(page);
   await page.locator('#home-roles').click();await page.locator('#dialog [data-pr-tab="1"]').click();
   await toggleReference(page,'#dialog');await toggleReference(page,'#dialog');await page.locator('#dialog .pr-head-actions button:last-child').click();
   await page.locator('#home-inventory').click();await page.locator('#dialog [data-inventory-mode="all"]').click();
   const all=await toggleReference(page,'#dialog');const check=all.on?all:await toggleReference(page,'#dialog');
   assert.equal(check.count,136);
   assert.deepEqual(check.colors,{m1:'rgb(255, 222, 219)',p1:'rgb(217, 236, 255)',s1:'rgb(220, 239, 216)',east:'rgb(255, 248, 232)',south:'rgb(255, 248, 232)',m5r:'rgb(255, 222, 219)',p5r:'rgb(217, 236, 255)',s5r:'rgb(220, 239, 216)'});
   // Finish on the original skin before testing another screen.
   if(await page.evaluate(()=>MahjongDisplay.mode())==='traditional')await toggleReference(page,'#dialog');
   await page.locator('#dialog .pr-head-actions button:last-child').click();
   await page.locator('#home-help').click();await page.locator('#dialog [data-pr-tab="roles"]').click();
   await toggleReference(page,'#dialog');await toggleReference(page,'#dialog');
   await page.locator('#dialog .pr-head-actions button:last-child').click();
  }
  await page.setViewportSize({width:390,height:720});await raf(page);
  await page.locator('#home-roles').click();await toggleReference(page,'#dialog');await page.locator('#dialog .pr-head-actions button:last-child').click();
  assert.equal(await page.evaluate(()=>MahjongDisplay.mode()),'traditional');
  await page.locator('#home-start').click();await page.waitForSelector('#plus-match-frame');
  const f=page.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{clearTimeout(restartTimer);closeDialog();S.phase='turn';S.turn=0;S.dealStep=11;S.pending=null;S.declare=false;tsumoSkipped=true;reachSkipped=true;document.body.classList.remove('plus-booting');document.getElementById('round-banner').classList.add('hide');render();window.refMatch={S,clock:clockRun,start:clockRun.start,hand:document.querySelector('#handrow .handtile[data-i="0"]')};});
  assert.equal(await f.evaluate(()=>MahjongDisplay.mode()),'traditional');
  await f.locator('header button:has-text("役一覧")').click();await f.locator('#panel [data-pr-tab="2"]').click();
  await toggleReference(f,'#panel');await f.locator('#panel .pr-head-actions button:last-child').click();
  assert.equal(await f.evaluate(()=>MahjongDisplay.mode()),'character');
  assert(await f.evaluate(()=>refMatch.S===S&&refMatch.clock===clockRun&&clockRun.start===refMatch.start&&refMatch.hand===document.querySelector('#handrow .handtile[data-i="0"]')));
  await f.evaluate(()=>{plusReferenceBack='game';openPlusReference('inventory','all')});await toggleReference(f,'#panel');await f.locator('#panel .pr-head-actions button:last-child').click();
  assert.equal(await f.evaluate(()=>MahjongDisplay.mode()),'traditional');
  await f.evaluate(()=>goHome()).catch(e=>{if(!String(e).includes('Frame was detached'))throw e});await page.waitForSelector('#home-start');
  assert.equal(await page.evaluate(()=>MahjongDisplay.mode()),'traditional');
  await page.reload();assert.equal(await page.evaluate(()=>MahjongDisplay.mode()),'traditional');
  assert.deepEqual(errors,[]);
  console.log('DX role / 136 tile inventory / rules: 8 viewport sizes, both skins, stable scroll and tab; hosted match preserved');
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
