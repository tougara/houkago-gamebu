import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+pathname);if(!file.startsWith(root+sep)&&file!==root)return res.writeHead(403).end();
  if(pathname.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png'}[extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime}).end(bytes)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
test('official title routes all new modes while keeping legacy direct online entry',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base+'/games/bodo-battle/');await page.locator('[data-act=start-cpu]').waitFor();
  await page.locator('#rules').click();assert.equal(await page.locator('#new-offline-rules').isVisible(),true);assert.match(await page.locator('#rules-dialog').innerText(),/新ルール：全対戦共通/);await page.locator('[data-close-rules]').first().click();
  await page.locator('#difficulty').selectOption('hard');
  await page.locator('[data-act=start-cpu]').click();await page.waitForURL(u=>u.pathname==='/games/bodo-battle-offline/'&&u.searchParams.get('v')==='16');await page.locator('.draft-phase').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('bodo-battle.difficulty')),'hard');assert.equal(await page.title(),'ボドバト | 放課後ゲーム部');
  const cutin=page.locator('#battle-cutin');
  await cutin.locator('.cutin-skip').waitFor({state:'visible'});
  assert.equal(await cutin.getAttribute('data-kind'),'match-plan');
  assert.equal(await page.locator('#app').evaluate(el=>el.inert),true);
  await cutin.locator('.cutin-skip').click();
  await page.locator('#battle-cutin[data-chapter="2"]:not([hidden])').waitFor();
  await cutin.locator('.cutin-skip').click();
  await page.locator('#battle-cutin[data-kind="draft-turn"]:not([hidden])').waitFor();
  assert.equal(await cutin.getAttribute('data-draft-index'),'0');
  await cutin.waitFor({state:'hidden'});
  page.once('dialog',d=>d.accept());await page.locator('#home').click();await page.waitForURL(u=>u.pathname==='/games/bodo-battle/'&&u.searchParams.get('v')==='16');
  await page.locator('[data-act=start-local]').click();await page.waitForURL(u=>u.pathname==='/games/bodo-battle-offline/'&&u.searchParams.get('v')==='16');await page.locator('.draft-phase').waitFor();
  page.once('dialog',d=>d.accept());await page.locator('#home').click();await page.waitForURL(u=>u.pathname==='/games/bodo-battle/'&&u.searchParams.get('v')==='16');
  await page.locator('[data-act=catalog]').click();await page.waitForURL(u=>u.pathname==='/games/bodo-battle-offline/'&&u.searchParams.get('v')==='16');await page.locator('#catalog-dialog').waitFor({state:'visible'});
  assert.equal(await page.locator('[data-catalog-card]').count(),18);await page.locator('[data-close-catalog]').click();await page.locator('#home').click();await page.waitForURL(u=>u.pathname==='/games/bodo-battle/'&&u.searchParams.get('v')==='16');
  await page.route(/\/online\/\?game=bodo-battle/,route=>route.fulfill({status:200,contentType:'text/html',body:'<h1>lobby intercepted</h1>'}));
  await page.locator('[data-act=start-online]').click();await page.waitForURL(u=>u.pathname==='/online/'&&u.searchParams.get('game')==='bodo-battle-v2');
  await page.goto(base+'/games/bodo-battle/?online=1&room=ABCD2345');await page.waitForURL(u=>u.pathname==='/online/'&&u.searchParams.get('game')==='bodo-battle');assert.deepEqual(errors,[]);
 }finally{await context.close()}
});
