import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojanPlus,bodojanPlusView} from '../worker/src/bodojan-plus-engine.js';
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
 base='http://127.0.0.1:'+server.address().port+'/games/bodojan/plus/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(done=>server.close(done))});
const sizes=[[320,450],[390,660],[640,245],[844,390]];
async function visibleAction(page,selector){
 const b=await page.locator(selector).boundingBox();assert.ok(b);
 assert.ok(b.x>=-.5&&b.y>=-.5&&b.x+b.width<=page.viewportSize().width+.5&&b.y+b.height<=page.viewportSize().height+.5,JSON.stringify(b));
 assert.ok(b.height>=35,'completion must be touchable');
 assert.ok(await page.locator(selector).evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}));
}
test('Plus avatar and tile selection enlarge portrait images, keep all 18 choices reachable',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:720}});
 try{
  await page.goto(base);
  for(const [width,height] of [[320,450],[390,720],[640,245],[844,390],[768,1024],[1366,768]]){
   await page.setViewportSize({width,height});await page.locator('#own-avatar').click();
   const dialog=page.locator('.plus-avatar-dialog'),cards=dialog.locator('.char');
   assert.equal(await cards.count(),18);
   const image=await cards.first().locator('.avatar').boundingBox();
   if(width<=540&&height>width){assert.ok(image.height>=54);assert.ok(image.width>=45)}
   assert.ok(await dialog.locator('.setup-dialog-head button').isVisible());
   await cards.last().click();assert.ok(await page.locator('#home').isVisible());
   await page.locator('#tile-settings').click();
   const tileCards=page.locator('#chars .char');
   assert.equal(await tileCards.count(),18);
   if(width<=540&&height>width){
    const tileImage=await tileCards.first().locator('.avatar').boundingBox();assert.ok(tileImage.height>=32);
    assert.equal(await page.locator('#chars').evaluate(e=>getComputedStyle(e).overflowY),'auto');
   }
   await visibleAction(page,'#setup #start');assert.ok(await page.locator('#setup-back').isVisible());await tileCards.last().click();
   await visibleAction(page,'#setup #start');await page.locator('#setup-back').click();assert.ok(await page.locator('#home').isVisible());
  }
 }finally{await page.close()}
});
test('Plus offline picker keeps completion visible while all 18 characters remain reachable',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:660}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base);
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});
   await page.locator('#tile-settings').click();
   await visibleAction(page,'#setup #start');
   const chars=page.locator('#chars .char');
   assert.equal(await chars.count(),18);
   assert.ok((await chars.first().boundingBox()).width>=40);
   if(width>=640&&height<=460)assert.ok((await chars.first().boundingBox()).y<height/2);
   await chars.last().click();
   await visibleAction(page,'#setup #start');
   await page.locator('#setup #start').click();
   assert.ok(await page.locator('#home').isVisible());
  }
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
});
test('Plus online setup keeps actions outside the scroll area and the character picker usable on short landscape',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:660}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{
   sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
   class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}
   window.WebSocket=FakeSocket;
  });
  await page.goto(base+'play.html?online=1&room=ABCD2345');
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const members=[{id:'p0',name:'対戦プレイヤー',connected:true},{id:'p1',name:'参加者',connected:true}];
  const g=createBodojanPlus(members,'p0',Date.now());
  const box={type:'room',room:{code:'ABCD2345',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:bodojanPlusView(g,'p0',Date.now())}};
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),box);
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});
   assert.ok(await page.locator('.plus-online-footer').isVisible());
   const body=await page.locator('.plus-online-setup').boundingBox(),footer=await page.locator('.plus-online-footer').boundingBox();
   assert.ok(body.y+body.height<=footer.y+.5,'scrollable settings must not be overlapped by the footer');
   await page.locator('#plus-setup-settings').click();
   await page.locator('[data-plus-pick]').first().click();
   await visibleAction(page,'#plus-picker-done');
   const chars=page.locator('.plus-picker-char');
   assert.equal(await chars.count(),18);
   assert.ok((await chars.first().boundingBox()).width>=40);
   if(width>=640&&height<=460){
    assert.ok((await chars.first().boundingBox()).y<height/2);
    const p=await page.locator('#panel').evaluate(el=>el.scrollHeight-el.clientHeight);
    assert.ok(p<=3,'short landscape picker should fit without scrolling');
   }
   await chars.last().click();
   await visibleAction(page,'#plus-picker-done');
   await page.locator('#plus-picker-done').click();
   await page.locator('#plus-apply').waitFor({state:'visible'});
   await page.locator('#plus-detail-back').click();
   await page.locator('.plus-online-footer').waitFor({state:'visible'});
  }
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
});
test('Plus online roster-first home, read-only guest settings and one-click host save/start',async()=>{
 const members=[{id:'p0',name:'ホスト長い表示名の確認',connected:true},{id:'p1',name:'参加者',connected:true}];
 const g=createBodojanPlus(members,'p0',Date.now());
 const make=async id=>{
  const ctx=await browser.newContext({viewport:{width:390,height:660}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(id=>{
   sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id,token:'a'.repeat(64)}));
   class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;window.sent=[];setTimeout(()=>this.onopen?.(),0)}send(raw){window.sent.push(JSON.parse(raw))}close(){}}
   window.WebSocket=FakeSocket;
  },id);
  await page.goto(base+'play.html?online=1&room=ABCD2345');
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const feed=async()=>page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),{type:'room',room:{code:'ABCD2345',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:bodojanPlusView(g,id,Date.now())}});
  await feed();return {ctx,page,errors,feed};
 };
 const host=await make('p0'),guest=await make('p1');
 async function geometry(page,size){
  await page.setViewportSize({width:size[0],height:size[1]});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const x=await page.evaluate(()=>{const r=e=>e.getBoundingClientRect(),panel=document.querySelector('#panel'),body=panel.querySelector('.plus-lobby-home,.plus-lobby-detail-body'),footer=panel.querySelector('.plus-lobby-footer,.plus-lobby-detail-footer');return {panel:{top:r(panel).top,bottom:r(panel).bottom,left:r(panel).left,right:r(panel).right},bodyBottom:r(body).bottom,footerTop:r(footer).top,overflow:body.scrollWidth-body.clientWidth,bodyHeight:body.clientHeight,buttons:[...footer.querySelectorAll('button')].map(b=>({x:r(b).x,y:r(b).y,w:r(b).width,h:r(b).height,right:r(b).right,bottom:r(b).bottom,scroll:b.scrollWidth-b.clientWidth})),footerRight:r(footer).right,footerBottom:r(footer).bottom,footerLeft:r(footer).left}});
  assert.ok(x.panel.top>=-.5&&x.panel.bottom<=size[1]+.5&&x.panel.left>=-.5&&x.panel.right<=size[0]+.5,JSON.stringify({size,x}));
  assert.ok(x.bodyBottom<=x.footerTop+.5&&x.overflow<=1&&x.bodyHeight>20,JSON.stringify({size,x}));
  for(const b of x.buttons)assert.ok(b.x>=x.footerLeft-1&&b.right<=x.footerRight+1&&b.bottom<=x.footerBottom+1&&b.w>=28&&b.h>=28&&b.scroll<=1,JSON.stringify({size:size,b,x}));

 }
 try{
  for(const {page} of [host,guest]){
   assert.equal(await page.locator('.plus-lobby-player').count(),4);
   assert.equal(await page.locator('[data-plus-avatar]').count(),1);
   assert.equal(await page.locator('.plus-online-fields select').count(),0);
   assert.equal(await page.locator('[data-plus-pick]').count(),0);
   assert.ok(await page.locator('.plus-lobby-player.is-mine.is-editable').isVisible());
   for(const size of [[320,450],[390,660],[640,245],[844,390],[768,1024],[1366,768]]){
    await geometry(page,size);
    await page.locator('#plus-setup-settings').click();
    await geometry(page,size);
    const isH=page===host.page;
    assert.equal(await page.locator('.plus-online-fields select').count(),isH?9:0);
    assert.equal(await page.locator('[data-plus-pick]').count(),isH?7:0);
    assert.equal(await page.locator('#plus-apply').count(),isH?1:0);
    assert.equal(await page.locator('.plus-lobby-readonly dd').count(),isH?0:9);
    assert.equal(await page.locator('.plus-lobby-cpu-edit').count(),isH?2:0);
    await page.locator('#plus-detail-back').click();
    assert.equal(await page.locator('[data-plus-avatar]').count(),1);
   }
  }
  assert.equal(await guest.page.locator('#plus-begin').count(),0);
  assert.equal(await host.page.locator('#plus-begin').count(),1);
  await host.page.locator('#plus-setup-settings').click();
  await host.page.locator('#plus-length').selectOption('2');
  await host.page.locator('#plus-apply').click();
  const sent=await host.page.evaluate(()=>window.sent.findLast(m=>m.action==='settings'));assert.equal(sent.settings.length,2);
  Object.assign(g.settings,sent.settings);
  await host.feed();await guest.feed();
  assert.ok((await host.page.locator('#plus-setup-settings').textContent()).includes('半荘戦'));
  assert.ok((await guest.page.locator('#plus-setup-settings').textContent()).includes('半荘戦'));
  await host.page.locator('#plus-begin').click();
  assert.equal(await host.page.evaluate(()=>window.sent.at(-1).action),'begin');
  assert.deepEqual(host.errors,[]);assert.deepEqual(guest.errors,[]);
 }finally{await host.ctx.close();await guest.ctx.close()}
});

async function assertContainedPickerCards(page,gridSelector,cardSelector,footerSelector){
 const grid=page.locator(gridSelector),cards=grid.locator(cardSelector);assert.equal(await cards.count(),18);
 await grid.evaluate(g=>Promise.all([...g.querySelectorAll('img')].map(i=>i.decode())));
 const stats=await grid.evaluate(g=>{
  const rect=e=>e.getBoundingClientRect(),r=rect(g),p=rect(g.closest('#panel,#setup,.plus-avatar-dialog'));
  const cards=[...g.children].map(b=>{
   const c=rect(b),i=rect(b.querySelector('.avatar')),label=b.querySelector('strong,.char-label'),n=rect(label),range=document.createRange();range.selectNodeContents(label);const text=range.getBoundingClientRect();
   return {name:label.textContent,contains:i.top>=c.top-.5&&i.bottom<=n.top+.5&&n.bottom<=c.bottom+.5&&i.left>=c.left-.5&&i.right<=c.right+.5&&text.left>=c.left-.5&&text.right<=c.right+.5&&text.bottom<=c.bottom+.5,cardHeight:c.height};
  });
  return {cards,scroll:g.scrollHeight-g.clientHeight,height:r.height,bottom:r.bottom,panelBottom:p.bottom,horizontal:g.scrollWidth-g.clientWidth};
 });
 for(const c of stats.cards)assert.ok(c.contains,JSON.stringify(c));
 assert.ok(stats.horizontal<=1&&stats.height>=Math.min(...stats.cards.map(c=>c.cardHeight))-.5,JSON.stringify(stats));
 const last=cards.last();await last.scrollIntoViewIfNeeded();
 const visible=await last.evaluate(b=>{const r=b.getBoundingClientRect(),g=b.parentElement.getBoundingClientRect(),l=b.querySelector('strong,.char-label').getBoundingClientRect();const hit=document.elementFromPoint(l.x+l.width/2,l.y+l.height/2);return {ok:r.top>=g.top-.5&&l.bottom<=g.bottom+.5&&r.bottom<=g.bottom+1.1&&b.contains(hit),r:r.toJSON(),g:g.toJSON(),l:l.toJSON(),hit:hit?.outerHTML?.slice(0,160),scroll:b.parentElement.scrollTop}});assert.ok(visible.ok,JSON.stringify({viewport:page.viewportSize(),gridSelector,visible,stats}));
 if(footerSelector){const footer=await page.locator(footerSelector).boundingBox();assert.ok(stats.bottom<=footer.y+.5);await visibleAction(page,footerSelector)}
}
test('Plus online and offline cards contain the full name and image; only the list scrolls',async()=>{
 const viewport={width:390,height:660},local=await browser.newPage({viewport}),online=await browser.newPage({viewport}),errors=[];
 for(const page of [local,online]){page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().resourceType()==='media'||/\/game-audio\.mjs|\/bgm\.mjs/.test(r.request().url())?r.abort():r.continue())}
 try{
  await online.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=FakeSocket});
  await local.goto(base);await online.goto(base+'play.html?online=1&room=ABCD2345');await online.waitForFunction(()=>!!window.testSocket?.onmessage);
  const members=[{id:'p0',name:'対戦プレイヤー',connected:true},{id:'p1',name:'参加者',connected:true}];
  const g=createBodojanPlus(members,'p0',Date.now());await online.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),{type:'room',room:{code:'ABCD2345',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:bodojanPlusView(g,'p0',Date.now())}});
  for(const [width,height] of [[320,450],[390,660],[430,800],[390,922],[640,245],[844,390],[768,1024],[1366,768]]){
   for(const page of [local,online])await page.setViewportSize({width,height});
   await local.locator('#own-avatar').click();await assertContainedPickerCards(local,'.plus-avatar-dialog .char-grid','.char');await local.locator('.plus-avatar-dialog .char').last().click();
   await local.locator('#tile-settings').click();await assertContainedPickerCards(local,'#chars','.char','#setup #start');await local.locator('#chars .char').last().click();await local.locator('#setup-back').click();
   await online.locator('[data-plus-avatar]').click();await assertContainedPickerCards(online,'.plus-picker-avatar .plus-picker-grid','.plus-picker-char');await online.locator('#plus-picker-back').click();
   await online.locator('#plus-setup-settings').click();await online.locator('[data-plus-pick]').first().click();await assertContainedPickerCards(online,'.plus-picker-tiles .plus-picker-grid','.plus-picker-char','#plus-picker-done');
   if(width<=540&&height>=600&&height>width)assert(await online.locator('.plus-picker-tiles .plus-picker-grid').evaluate(e=>e.scrollHeight<=e.clientHeight+1));
   await online.locator('.plus-picker-char').last().click();await visibleAction(online,'#plus-picker-done');await online.locator('#plus-picker-done').click();await online.locator('#plus-detail-back').click();
  }
  assert.deepEqual(errors,[]);
 }finally{await local.close();await online.close()}
});

test('Plus title CV names stay complete and all 18 tile portraits fit standard phone screens without scrolling',async()=>{
 const p=await browser.newPage({viewport:{width:390,height:720}});try{
  await p.goto(base);
  for(const [width,height] of [[320,450],[390,660],[390,720],[640,245],[780,333],[844,390],[768,1024],[1366,768]]){
   await p.setViewportSize({width,height});
   for(const cv of ['ichika','kiho','yudai','momo','juri']){
    await p.evaluate(cv=>PlusAudio.setCV(cv),cv);
    await p.waitForFunction(cv=>document.querySelector('#homeCV')?.value===cv,cv);
    const info=await p.locator('#home-cv .bodo-cv-open').evaluate(e=>{
     const name=e.querySelector('.bodo-cv-name'),face=e.querySelector('.bodo-cv-face'),r=e.getBoundingClientRect(),n=name.getBoundingClientRect(),f=face.getBoundingClientRect();
     return {text:name.textContent,fit:name.scrollWidth<=name.clientWidth+1&&n.right<=r.right-1&&n.left>=f.right-1,w:r.width,nameWidth:n.width,needed:name.scrollWidth};
    });assert(info.fit,JSON.stringify({width,height,cv,info}));
   }
   if(width===780&&process.env.BODO_SCREENSHOTS)await p.screenshot({path:'/tmp/plus-cv-fixed.png'});
   if(height>=600&&width<=540){
    await p.locator('#tile-settings').click();
    const stats=await p.locator('#chars').evaluate(el=>{const r=el.getBoundingClientRect(),cards=[...el.querySelectorAll('.char')];return {overflow:el.scrollHeight-el.clientHeight,last:cards.at(-1).getBoundingClientRect().bottom,r:r.bottom,first:cards[0].getBoundingClientRect().width,n:cards.length}});
    assert(stats.n===18&&stats.overflow<=1&&stats.last<=stats.r+1,JSON.stringify({width,height,stats}));
    if(width===390&&height===720&&process.env.BODO_SCREENSHOTS)await p.screenshot({path:'/tmp/plus-picker-fixed.png'});
    await p.locator('#setup-back').click();
   }
  }
 }finally{await p.close()}
});
