import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanView,bodojanAction} from '../worker/src/bodojan-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}
  catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(done=>server.close(done))});
test('both base editions keep character-led online setup and read-only guest settings usable at six sizes',async()=>{
 const members=[{id:'p0',name:'ホスト長い表示名の確認',connected:true},{id:'p1',name:'ゲスト',connected:true}];
 const dimensions=[[320,450],[390,660],[640,245],[844,390],[768,1024],[1366,768]];
 async function geometry(page,[width,height]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const x=await page.evaluate(()=>{const r=e=>e.getBoundingClientRect(),panel=document.querySelector('#panel'),body=panel.querySelector('.bodo-lobby-home,.bodo-lobby-detail-body'),footer=panel.querySelector('.bodo-lobby-footer,.bodo-lobby-detail-footer');return {panel:{top:r(panel).top,bottom:r(panel).bottom,left:r(panel).left,right:r(panel).right},bodyBottom:r(body).bottom,footerTop:r(footer).top,overflow:body.scrollWidth-body.clientWidth,bodyHeight:body.clientHeight,buttons:[...footer.querySelectorAll('button')].map(b=>({x:r(b).x,y:r(b).y,w:r(b).width,h:r(b).height,right:r(b).right,bottom:r(b).bottom,scroll:b.scrollWidth-b.clientWidth})),footerRight:r(footer).right,footerBottom:r(footer).bottom,footerLeft:r(footer).left}});
  assert.ok(x.panel.top>=-.5&&x.panel.bottom<=height+.5&&x.panel.left>=-.5&&x.panel.right<=width+.5,JSON.stringify({width,height,x}));
  assert.ok(x.bodyBottom<=x.footerTop+.5&&x.overflow<=1&&x.bodyHeight>20,JSON.stringify({width,height,x}));
  for(const b of x.buttons)assert.ok(b.x>=x.footerLeft-1&&b.right<=x.footerRight+1&&b.bottom<=x.footerBottom+1&&b.w>=28&&b.h>=28&&b.scroll<=1,JSON.stringify({size:[width,height],b,x}));

 }
 for(const edition of ['classic','blacklist']){
  const g=createBodojan(members,'p0',Date.now());
  async function make(id){
   const ctx=await browser.newContext({viewport:{width:390,height:660}}),page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(id=>{
    sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id,token:'a'.repeat(64)}));
    class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;window.sent=[];setTimeout(()=>this.onopen?.(),0)}send(raw){window.sent.push(JSON.parse(raw))}close(){}}
    window.WebSocket=FakeSocket;
   },id);
   await page.goto(base+'?online=1&room=ABCD2345&edition='+edition);
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);
   const feed=async()=>page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),{type:'room',room:{code:'ABCD2345',gameId:'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:bodojanView(g,id,Date.now())}});
   await feed();return {ctx,page,errors,feed};
  }
  const host=await make('p0'),guest=await make('p1');
  try{
   for(const {page} of [host,guest]){
    const isH=page===host.page;
    assert.equal(await page.locator('.bodo-lobby-player').count(),4);
    assert.equal(await page.locator('button.bodo-lobby-player').count(),1);
    assert.equal(await page.locator('.bodo-online-fields select').count(),0);
    assert.equal(await page.locator('#bodo-begin').count(),isH?1:0);
    const heading=page.locator('.bodo-lobby-heading [data-game-title]');
    const original=edition==='classic'?'ボド雀':'ブラックリスト雀',other=edition==='classic'?'ブラックリスト雀':'ボド雀';
    assert.equal(await heading.textContent(),original);
    const before=await page.locator('#bodo-setup-settings').textContent();
    await page.locator('#bodo-edition-switch').click();
    assert.equal(await heading.textContent(),other);
    assert.equal(await page.locator('#bodo-setup-settings').textContent(),before);
    assert.equal(new URL(page.url()).searchParams.get('edition'),edition==='classic'?'blacklist':'classic');
    assert.equal(await page.evaluate(()=>classicEdition),edition!=='classic');
    await heading.dblclick();
    assert.equal(await heading.textContent(),other);
    await page.locator('#bodo-edition-switch').click();
    assert.equal(await heading.textContent(),original);
    assert.equal(new URL(page.url()).searchParams.get('edition'),edition);
    assert.equal(await page.evaluate(()=>classicEdition),edition==='classic');

    for(const size of dimensions){
     await geometry(page,size);
     await page.locator('#bodo-setup-settings').click();await geometry(page,size);
     assert.equal(await page.locator('.bodo-online-fields select').count(),isH?6:0);
     assert.equal(await page.locator('.bodo-lobby-readonly dd').count(),isH?0:6);
     assert.equal(await page.locator('#bodo-apply').count(),isH?1:0);
     assert.equal(await page.locator('.bodo-lobby-cpu-edit').count(),isH?2:0);
     await page.locator('#bodo-detail-back').click();
     assert.equal(await page.locator('button.bodo-lobby-player').count(),1);
    }
   }
   await guest.page.locator('#bodo-setup-settings').click();
   await host.page.locator('#bodo-setup-settings').click();
   await host.page.locator('#bodo-length').selectOption('2');
   await host.page.locator('#bodo-apply').click();
   const req=await host.page.evaluate(()=>window.sent.findLast(m=>m.action==='settings'));
   assert.equal(req.settings.length,2);assert.ok(bodojanAction(g,'p0',req,Date.now()));
   await host.feed();await guest.feed();
   assert.ok((await host.page.locator('#bodo-setup-settings').textContent()).includes('半荘戦'));
   assert.ok((await guest.page.locator('.bodo-lobby-readonly').textContent()).includes('半荘戦'));
   await guest.page.locator('#bodo-detail-back').click();
   await host.page.locator('#bodo-begin').click();
   assert.equal(await host.page.evaluate(()=>window.sent.at(-1).action),'begin');
   assert.deepEqual(host.errors,[]);assert.deepEqual(guest.errors,[]);
  }finally{await host.ctx.close();await guest.ctx.close()}
 }
});

test('common online entry exposes both display editions while preserving canonical room game',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:660}}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(new URL('../../online/?game=bodojan&edition=classic',base).href);
  const selector=page.locator('#board-edition');
  assert(await selector.isVisible());
  assert.equal(await selector.inputValue(),'classic');
  await selector.selectOption('blacklist');
  assert.equal(await page.locator('#game').inputValue(),'bodojan');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('bodojan.displayEdition')),null);
  await selector.selectOption('classic');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('bodojan.displayEdition')),'classic');
  await page.locator('#game').selectOption('bodojan-plus');
  assert.equal(await selector.isVisible(),false);
  await page.locator('#game').selectOption('bodojan');
  assert.equal(await selector.inputValue(),'classic');
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});
