import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)&&file!==root){res.writeHead(403).end();return}
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{
   const bytes=await readFile(file);
   res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[extname(file)]||'application/octet-stream')});res.end(bytes);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(done=>server?.close(done))});
async function open(w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<=550,hasTouch:w<=550});
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/online/shusse-race/?testPlay=1',{waitUntil:'load'});
 await page.waitForFunction(()=>window.ShusseDebug?.game?.stage==='setup');
 return {page,ctx,errors};
}
test('mobile demo completes three clockwise initial building rounds, dice, market and turn pass',async()=>{
 const {page,ctx,errors}=await open(390,844);
 try{
  assert.equal(await page.locator('#roster .person').count(),3);
  assert.match(await page.locator('#mainPanel').innerText(),/5区分/);
  assert.match(await page.locator('#mainPanel').innerText(),/1\/3周目/);
  await page.locator('[data-action="shop"]').click();
  assert.equal(await page.locator('#shopList .shop-card').count(),15,'only 5 visible unique types per deck');
  assert.equal(await page.locator('#shopList .market-group').count(),3);
  assert.equal(await page.locator('[data-filter="landmark"]').isVisible(),true);
  const pick=page.locator('#shopList .market-group').first().locator('[data-card]:not([disabled])').first();
  assert.ok(await pick.isVisible());
  page.once('dialog',d=>d.accept());
  await pick.click();
  assert.equal((await page.evaluate(()=>window.ShusseDebug.game.players[0].cards.length)),1);
  await page.waitForFunction(()=>window.ShusseDebug.game.setupRound===2&&window.ShusseDebug.game.turnIndex===0,{timeout:9000});
  await page.locator('[data-action="pass"]').click();
  await page.waitForFunction(()=>window.ShusseDebug.game.setupRound===3&&window.ShusseDebug.game.turnIndex===0,{timeout:9000});
  await page.locator('[data-action="pass"]').click();
  await page.waitForFunction(()=>window.ShusseDebug.game.stage==='roll'&&window.ShusseDebug.game.turnIndex===0,{timeout:9000});
  assert.equal(await page.evaluate(()=>window.ShusseDebug.game.players[0].rank),0);
  await page.locator('[data-action="roll-one"]').click();
  await page.waitForFunction(()=>window.ShusseDebug.game.stage==='shop');
  assert.ok(await page.locator('[data-action="pass"]').isVisible());
  assert.ok(await page.locator('.dice-total').isVisible());
  await page.locator('[data-action="pass"]').click();
  await page.waitForFunction(()=>window.ShusseDebug.game.players[0].id===window.ShusseDebug.game.players[window.ShusseDebug.game.turnIndex].id&&window.ShusseDebug.game.stage==='roll',{timeout:12000});
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});
test('mobile widths show 15-card three-pile shop, compact controls and modal scrolling',async()=>{
 for(const [w,h] of [[320,720],[375,812],[390,844],[844,390],[1366,768]]){
  const {page,ctx,errors}=await open(w,h);
  try{
   await page.locator('[data-action="shop"]').click();
   const info=await page.evaluate(()=>{
    const dialog=document.querySelector('#shopDialog'),r=dialog.getBoundingClientRect();
    const cards=[...document.querySelectorAll('#shopList .shop-card')];
    return {overflow:document.documentElement.scrollWidth-innerWidth,
     dialog:{w:r.width,h:r.height,x:r.left},cardCount:cards.length,
     groupCount:document.querySelectorAll('#shopList .market-group').length,
     buttonHeights:cards.slice(0,4).map(x=>x.querySelector('button').getBoundingClientRect().height)};
   });
   assert.ok(info.overflow<=2,JSON.stringify({w,info}));
   assert.equal(info.cardCount,15);
   assert.equal(info.groupCount,3);
   assert.ok(info.dialog.w<=w+1&&info.dialog.h<=h+1,JSON.stringify({w,h,info}));
   assert.ok(info.buttonHeights.every(n=>n>=36),JSON.stringify({w,info}));
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
});
test('promotion projects are visible with dynamic costs but cannot be bought in initial draft',async()=>{
 const {page,ctx,errors}=await open(390,844);
 try{
  await page.locator('[data-action="shop"]').click();
  assert.equal(await page.locator('#shopList .market-group').count(),3);
  await page.locator('[data-filter="landmark"]').click();
  assert.equal(await page.locator('#shopList .shop-card').count(),5);
  assert.equal(await page.locator('#shopList .type-dot.gold').count(),5);
  assert.equal(await page.locator('#shopList [data-card]:not([disabled])').count(),0,'no promotion in opening rounds');
  await page.locator('[data-filter="all"]').click();
  assert.ok((await page.locator('#shopList .shop-card').first().innerText()).includes('残り'));
  await page.locator('#shopDone').click();
  await page.locator('.details details').nth(1).locator('summary').click();
  assert.match(await page.locator('.rules').innerText(),/初期購入/);
  assert.match(await page.locator('.rules').innerText(),/昇進案件/);
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});