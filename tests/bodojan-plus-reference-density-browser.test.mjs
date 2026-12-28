import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojanPlus,bodojanPlusView} from '../worker/src/bodojan-plus-engine.js';
import {createBodojanDX,bodojanDXView} from '../worker/src/bodojan-dx-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
const members=[{id:'p0',name:'ホスト',connected:true},{id:'p1',name:'ゲスト',connected:true}];
const measure=(p,sel)=>p.evaluate(sel=>{
 const el=document.querySelector(sel),s=el.querySelector('.pr-scroll'),z=s.getBoundingClientRect(),items=[...s.querySelectorAll('.pr-tile')],cards=[...s.querySelectorAll('.pr-card')],tabs=el.querySelector('.pr-tabs');
 const inside=r=>r.top>=z.top-.75&&r.bottom<=z.bottom+.75&&r.left>=z.left-.75&&r.right<=z.right+.75;
 return {tiles:items.length,full:items.filter(x=>inside(x.getBoundingClientRect())).length,roles:cards.filter(x=>inside(x.getBoundingClientRect())).length,heads:cards.filter(x=>inside(x.querySelector('h3').getBoundingClientRect())).length,tabH:tabs?.getBoundingClientRect().height,width:items[0]?.offsetWidth||0,overflow:s.scrollWidth-s.clientWidth,scroll:s.scrollHeight-s.clientHeight,contentH:z.height,red:s.querySelectorAll('.pr-aka').length}
},sel);
async function verifyEqualInventoryTiles(p,sel){
 const stats=await p.locator(sel+' .inventory-scroll').evaluate(el=>{
  const rect=x=>x.getBoundingClientRect(),boxes=[...el.querySelectorAll('.pr-tile')].map(rect),base=boxes[0];
  const labels=[...el.querySelectorAll('.inventory-honor-types .inventory-count,.inventory-honor-row>strong')];
  return {count:boxes.length,width:base.width,height:base.height,maxWidthDiff:Math.max(...boxes.map(b=>Math.abs(b.width-base.width))),maxHeightDiff:Math.max(...boxes.map(b=>Math.abs(b.height-base.height))),labelOverflow:labels.filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.textContent)};
 });
 assert(stats.count>0&&stats.width>0,JSON.stringify(stats));
 assert(stats.maxWidthDiff<=1&&stats.maxHeightDiff<=1,JSON.stringify(stats));
 assert.deepEqual(stats.labelOverflow,[],JSON.stringify(stats));
 return stats;
}
async function verifyInventory(p,sel,n,isShort=false){
 const types=await measure(p,sel);assert.equal(types.tiles,n);await verifyEqualInventoryTiles(p,sel);
 if(isShort){assert.equal(types.full,n,JSON.stringify(types));assert(types.width<50&&types.width>=24);}
 assert(types.overflow<=2);
 const oldMode=await p.evaluate(()=>MahjongDisplay.mode());
 await p.locator(sel+' .pr-head-actions [data-mahjong-toggle]').click();assert.notEqual(await p.evaluate(()=>MahjongDisplay.mode()),oldMode);
 await p.locator(sel+' [data-inventory-mode="all"]').click();
 const all=await measure(p,sel);await verifyEqualInventoryTiles(p,sel);
 assert.equal(all.tiles,n*4);assert.equal(all.red,3);if(isShort)assert(all.full>=28&&all.scroll>0,JSON.stringify(all));assert(all.overflow<=2);
 await p.locator(sel+' .inventory-scroll').evaluate(el=>el.scrollTop=el.scrollHeight);
 assert(await p.locator(sel+' .inventory-scroll').evaluate(el=>el.scrollTop)>0||all.scroll<=0);
 await p.locator(sel+' .pr-head-actions button:last-child').click();
}
async function verifyRoles(p,sel,isShort=false){
 const r=await measure(p,sel);if(isShort){assert(r.roles>=2&&r.heads>=2&&r.tabH<=32,JSON.stringify(r));}assert(r.overflow<=2);
 const tab=p.locator(sel+' [data-pr-tab="dora"]');await tab.click();assert.equal(await p.locator(sel+' [data-pr-tab="dora"]').getAttribute('aria-selected'),'true');assert(await p.locator(sel+' .pr-scroll .pr-card').count()>=3);
 await p.locator(sel+' [data-pr-tab="all"]').click();await p.locator(sel+' .pr-scroll').evaluate(el=>el.scrollTop=el.scrollHeight);
 assert(await p.locator(sel+' .pr-scroll').evaluate(el=>el.scrollTop)>0);
 await p.locator(sel+' .pr-head-actions button:last-child').click();
}
test('8/11-tile landscape reference density is shared by title, CPU and online lobby; portrait and controls stay usable',async()=>{
 let browser,server;try{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),f=resolve(root,'.'+p);if(!f.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))f=resolve(f,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(await readFile(f))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
 for(const [edition,n] of [['plus',25],['dx',34]]){
  const ctx=await browser.newContext({viewport:{width:648,height:277},hasTouch:true,isMobile:true,deviceScaleFactor:2.83,reducedMotion:'reduce'});
  await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+edition+'/');await p.locator('#home-inventory').tap();await verifyInventory(p,'#dialog',n,true);
  await p.locator('#home-roles').tap();await verifyRoles(p,'#dialog',true);
  await p.locator('#home-help').tap();assert(await p.locator('#dialog .pr-scroll .pr-card').count()>0);await p.locator('#dialog [data-pr-tab="points"]').tap();assert.equal(await p.locator('#dialog [data-pr-tab="points"]').getAttribute('aria-selected'),'true');await p.locator('#dialog .pr-head-actions button:last-child').tap();
  await p.setViewportSize({width:390,height:660});await p.locator('#home-inventory').tap();const portrait=await measure(p,'#dialog');assert(portrait.width>=30&&portrait.overflow<=2);await p.locator('#dialog .pr-head-actions button:last-child').tap();
  // Real CPU entry: wait for game then use the header and settings links.
  await p.setViewportSize({width:648,height:277});await p.locator('#home-start').tap();
  const f=p.frames().find(f=>f.url().includes('/play.html'))||await new Promise(resolve=>p.on('framenavigated',f=>{if(f.url().includes('/play.html'))resolve(f)}));
  await f.waitForFunction(()=>typeof S!=='undefined'&&!!S&&!presenting());await f.locator('header button[onclick="showRoles()"]').tap();await verifyRoles(f,'#panel',true);
  await f.waitForFunction(()=>typeof S!=='undefined'&&!!S&&!presenting());await f.locator('header button[onclick="openGameSettings()"]').tap();await f.locator('.settings-reference button').filter({hasText:'牌一覧'}).tap();await verifyInventory(f,'#panel',n,true);
  assert.deepEqual(errors,[]);await ctx.close();
  // Actual online adapter entry, fake transport carrying real Worker state.
  const online=await browser.newContext({viewport:{width:648,height:277},hasTouch:true,isMobile:true,deviceScaleFactor:2.83,reducedMotion:'reduce'});
  await online.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
  await online.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));window.WebSocket=class {static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){this.readyState=3}}});
  const q=await online.newPage();const g=edition==='dx'?createBodojanDX(members,'p0'):createBodojanPlus(members,'p0');const room={code:'1234',gameId:edition==='dx'?'bodojan-dx':'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:edition==='dx'?bodojanDXView(g,'p0'):bodojanPlusView(g,'p0')};
  await q.goto(base+edition+'/play.html?online=1&room=1234');await q.waitForFunction(()=>!!window.testSocket?.onmessage);await q.evaluate(room=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room})}),room);
  await q.locator('#plus-setup-inventory').tap();await verifyInventory(q,'#panel',n,true);
  await q.locator('#plus-setup-roles').tap();await verifyRoles(q,'#panel',true);
  await online.close();
 }
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}
});


test('catalog numeric and character tiles have equal dimensions and long character names fit across viewport sizes and tile themes',async()=>{
 let browser,server;try{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),f=resolve(root,'.'+p);if(!f.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))f=resolve(f,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(await readFile(f))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
 for(const [edition,n] of [['plus',25],['dx',34]]){
  const ctx=await browser.newContext({viewport:{width:390,height:660},hasTouch:true,isMobile:true});
  await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());const p=await ctx.newPage();
  await p.goto(base+edition+'/');
  // Match the reported narrow-phone catalog with a long character name and head-only art.
  await p.evaluate(edition=>{picks=edition==='plus'?[0,18,16,2,17,11,8]:[0,18,16,2,17,11,8,3,15,12]},edition);
  for(const [width,height] of [[320,450],[390,660],[412,680],[648,277],[844,390],[768,1024],[1024,768],[1366,768],[1920,940]]){
   await p.setViewportSize({width,height});await p.locator('#home-inventory').click();
   for(let theme=0;theme<2;theme++){
    assert.equal(await p.locator('#dialog .inventory-scroll .pr-tile').count(),n);
    const types=await verifyEqualInventoryTiles(p,'#dialog');
    await p.locator('#dialog [data-inventory-mode="all"]').click();
    assert.equal(await p.locator('#dialog .inventory-scroll .pr-tile').count(),n*4);
    const all=await verifyEqualInventoryTiles(p,'#dialog');
    console.log(edition,width,height,theme,types.width.toFixed(2),all.width.toFixed(2));
    await p.locator('#dialog [data-inventory-mode="types"]').click();
    await p.locator('#dialog .pr-head-actions [data-mahjong-toggle]').click();
   }
   await p.locator('#dialog .pr-head-actions button:last-child').click();
  }
  await ctx.close();
 }
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}
});
