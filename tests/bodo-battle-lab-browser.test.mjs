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
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);if(!file.startsWith(root+sep)&&file!==root)return res.writeHead(403).end();
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png'}[extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime}).end(bytes)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
async function open(width,height){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<650,hasTouch:width<650});
 const page=await context.newPage(),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 await page.goto(base+'/games/bodo-battle-lab/?v=1',{waitUntil:'load'});
 await page.locator('[data-act=start-local]').waitFor();
 assert.equal(await page.locator('[data-act=start-online]').count(),0);
 assert.match(await page.title(),/ボドバト/);
 return{context,page,errors,requests};
}
async function widthCheck(page){
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2,'horizontal overflow');
}
async function pick(page){
 const card=page.locator('[data-card]:not([disabled])').first();
 await card.waitFor();const id=await card.getAttribute('data-card');
 await card.click();
 const detail=page.locator('#card-detail-dialog');
 assert.equal(await detail.evaluate(d=>d.open),true);
 assert.equal(await detail.locator('[data-detail-card]').getAttribute('data-detail-card'),id);
 const body=await detail.evaluate(async d=>{
  const img=d.querySelector('.detail-art img');await img.decode();
  const b=d.getBoundingClientRect(),a=d.querySelector('.detail-actions').getBoundingClientRect();
  return {image:img.naturalWidth>0,inside:b.left>=-1&&b.right<=innerWidth+1&&b.top>=-1&&b.bottom<=innerHeight+1,buttons:a.bottom<=b.bottom+1};
 });
 assert.ok(body.image&&body.inside&&body.buttons,JSON.stringify(body));
 await page.locator('#detail-confirm').click();
 assert.equal(await detail.evaluate(d=>d.open),false);
 return id;
}
async function handover(page){
 const b=page.locator('[data-act=handover]');
 if(await b.isVisible()){assert.equal(await page.locator('[data-card]').count(),0);await b.click()}
}
async function support(page,id){
 await handover(page);
 const el=page.locator('[data-support="'+id+'"]');
 await el.waitFor();await el.click();
 const confirmation=page.locator('[data-act=confirm-support]');
 if(await confirmation.isVisible())await confirmation.click();
}
async function finishReveal(page,full=false){
 const next=page.locator('[data-act=reveal-next]');
 await next.waitFor();
 const skip=page.locator('[data-act=skip-reveal]');
 const reveal=page.locator('.staged-reveal');
 assert.equal(await reveal.count(),1);
 if(full){
  for(const phase of ['first','second','ability','support','final','verdict','done']){
   await page.locator('.staged-reveal[data-reveal-phase='+phase+']').waitFor({timeout:15000});
   if(phase==='first')assert.equal(await reveal.getAttribute('data-open-count'),'1');
   if(phase==='support')assert.equal(await page.locator('.support-result').count(),2);
   if(['first','second','ability','support','final'].includes(phase))assert.deepEqual(await page.locator('.score-number').allTextContents(),['0点','0点']);
  }
 }else if(await skip.isVisible())await skip.click();
 await next.waitFor({state:'visible'});
 await next.click({timeout:20000});
}
for(const [w,h] of [[320,568],[390,844],[640,360],[844,390],[768,1024],[1280,800]])test('offline preview layout & 5 rounds '+w+'x'+h,async()=>{
 const {context,page,errors,requests}=await open(w,h);
 try{
  await widthCheck(page);
  await page.locator('[data-act=catalog]').click();
  assert.equal(await page.locator('[data-catalog-card]').count(),18);
  await page.locator('[data-close-catalog]').first().click();
  await page.locator('[data-act=start-local]').click();
  await page.locator('.draft-phase').waitFor();
  let previous=-1;
  for(let i=0;i<12;i++){
   const seat=Number(await page.locator('.draft-phase').getAttribute('data-draft-seat'));
   assert.notEqual(seat,previous,'draft must alternate');previous=seat;await widthCheck(page);await pick(page);
  }
  await support(page,'boost');await support(page,'wall');
  for(let k=0;k<5;k++){
   // The game must never expose the first choice on the transfer screen.
   await handover(page);await widthCheck(page);
   for(let actor=0;actor<2;actor++){
    if(actor)await handover(page);
    const card=page.locator('[data-card]').first();await card.click();
    assert.equal(await page.locator('#card-detail-dialog').evaluate(d=>d.open),false);
    if(k===0)await page.locator('[data-act=toggle-support]').click();
    else assert.equal(await page.locator('[data-act=toggle-support]').count(),0,'spent support must not be reusable');
    await page.locator('[data-act=confirm]').click();
   }
   await widthCheck(page);
   await finishReveal(page,k===0);
  }
  await page.locator('.end-banner').waitFor();
  assert.equal(await page.locator('.result-row').count(),5);
  await widthCheck(page);
  assert.deepEqual(errors,[]);
  assert.ok(requests.every(url=>url.startsWith(base+'/')),'preview must not connect to any network backend');
 }finally{await context.close()}
});
test('CPU draft, support, five rounds, replay, offline isolation',async()=>{
 const {context,page,errors,requests}=await open(390,844);
 try{
  await page.locator('#difficulty').selectOption('normal');
  await page.locator('[data-act=start-cpu]').click();
  for(let i=0;i<6;i++)await pick(page);
  await support(page,'boost');
  for(let k=0;k<5;k++){
   await page.locator('.battle-phase').waitFor();
   await page.locator('[data-card]').first().click();
   if(k===0)await page.locator('[data-act=toggle-support]').click();
   await page.locator('[data-act=confirm]').click();
   await finishReveal(page);
  }
  await page.locator('.end-banner').waitFor();
  assert.equal(await page.locator('.result-row').count(),5);
  await page.locator('[data-act=replay]').click();
  await page.locator('.draft-phase').waitFor();
  await widthCheck(page);
  assert.deepEqual(errors,[]);
  assert.ok(requests.every(url=>url.startsWith(base+'/')));
 }finally{await context.close()}
});
