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
test('official branded title routes v3, all local choices and legacy direct online',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:700}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.goto(base+'/games/bodo-battle/');await page.locator('[data-act=start-cpu]').waitFor();assert.match(page.url(),/bodo-battle-v3/);
 assert.equal(await page.locator('.brand-cast-asset').evaluate(el=>el.complete&&el.naturalWidth>0),true);
 await page.locator('#rules').click();await page.locator('#rules-dialog').waitFor({state:'visible'});await page.locator('[data-close-rules]').first().click();
 await page.locator('#difficulty').selectOption('hard');await page.locator('[data-act=start-cpu]').click();await page.locator('.draft-phase').waitFor();
 assert.equal(await page.evaluate(()=>localStorage.getItem('bodo-battle.difficulty')),'hard');
 await page.locator('#battle-cutin .cutin-skip').click();await page.locator('#battle-cutin[data-chapter="2"]:not([hidden])').waitFor();await page.locator('#battle-cutin .cutin-skip').click();await page.locator('#battle-cutin').waitFor({state:'hidden'});
 page.once('dialog',d=>d.accept());await page.locator('#home').click();await page.locator('[data-act=start-local]').waitFor();
 await page.locator('[data-act=catalog]').click();await page.locator('#catalog-dialog').waitFor({state:'visible'});assert.equal(await page.locator('[data-catalog-card]').count(),18);await page.locator('[data-close-catalog]').click();
 await page.locator('[data-act=effects]').click();await page.locator('.effects-gallery').waitFor();await page.locator('[data-act=go-home]').click();
 await page.route(/\/online\/\?game=bodo-battle/,route=>route.fulfill({status:200,contentType:'text/html',body:'<h1>lobby intercepted</h1>'}));
 await page.locator('[data-act=start-online]').click();await page.waitForURL(u=>u.pathname==='/online/'&&u.searchParams.get('game')==='bodo-battle-v3');
 await page.goto(base+'/games/bodo-battle/?online=1&room=ABCD2345');await page.waitForURL(u=>u.pathname==='/online/'&&u.searchParams.get('game')==='bodo-battle');assert.deepEqual(errors,[]);
 }finally{await context.close()}
});
