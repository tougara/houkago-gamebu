import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanView} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusView} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
const sizes=[[320,450],[390,660],[640,245],[844,390],[1024,768],[768,1024]];
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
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
async function setup(page,edition,online=false){
 await page.addInitScript(({edition,online})=>{
  if(edition==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');
  localStorage.setItem('bodojan.audio',JSON.stringify({cv:'kiho',enabled:true,master:55,voice:100}));
  if(online){
   sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
   class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;window.sent=[];setTimeout(()=>this.onopen?.(),0)}send(m){window.sent.push(JSON.parse(m))}close(){}}
   window.WebSocket=FakeSocket;
  }
 },{edition,online});
 const plus=edition==='plus';
 await page.goto(base+(plus?(online?'plus/play.html':'plus/'):'')+(online?'?online=1&room=ABCD2345':''));
 let room=null;
 if(online){
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const members=[{id:'p0',name:'対戦プレイヤー',connected:true},{id:'p1',name:'参加者',connected:true}];
  const now=Date.now(),g=(plus?createBodojanPlus:createBodojan)(members,'p0',now);
  room={type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:(plus?bodojanPlusView:bodojanView)(g,'p0',now)}};
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),room);
 }else if(!plus&&await page.locator('[data-title-enter]').count()){
  await page.locator('[data-title-enter]').click();
  if(edition==='classic')await page.locator('#homeScreen [data-game-title]').dblclick();
 }
 await page.locator('.bodo-cv-open:visible').first().waitFor();
 assert.equal(await page.locator('[data-game-title]').first().textContent(),edition==='classic'?'ボド雀':edition==='plus'?'ボド雀＋':'ブラックリスト雀');
 return room;
}
async function open(page,selector='.bodo-cv-open:visible'){
 await page.locator(selector).first().click();
 await page.locator('.bodo-cv-dialog[open]').waitFor();
}
async function inspect(page){
 const rect=await page.locator('.bodo-cv-dialog').boundingBox(),viewport=page.viewportSize();
 assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=viewport.width+.1&&rect.y+rect.height<=viewport.height+.1,JSON.stringify(rect));
 assert.ok(await page.locator('.bodo-cv-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.bodo-cv-option img')).every(e=>e.complete&&e.naturalWidth));
 assert.deepEqual(await page.locator('.bodo-cv-option img').evaluateAll(els=>els.map(e=>e.src.split('/').pop())),['16.webp','15.webp','00.webp','02.webp','03.webp']);
 assert.equal(await page.locator('.bodo-cv-option[aria-pressed=true]').count(),1);
 for(const b of await page.locator('.bodo-cv-option').all()){
  const r=await b.boundingBox();assert.ok(r.width>=44&&r.height>=44,JSON.stringify(r));
 }
}
test('all three titles: portrait/landscape/short screens, native compatible save and sound settings',async()=>{
 for(const edition of ['blacklist','classic','plus']){
  const page=await browser.newPage({viewport:{width:390,height:660}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await setup(page,edition);
   for(const [width,height] of sizes){
    await page.setViewportSize({width,height});await open(page);await inspect(page);
    await page.locator('[data-cv-close]').click();
   }
   await open(page);assert.equal(await page.locator('[aria-pressed=true][data-cv-choice]').getAttribute('data-cv-choice'),'kiho');
   await page.locator('[data-cv-choice=momo]').click();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('bodojan.audio')).cv),'momo');
   assert.equal(await page.locator('.bodo-cv-open:visible .bodo-cv-name').first().textContent(),'もも');
   await page.locator(edition==='plus'?'#home-audio':'button:has-text("音量設定")').first().click();
   await open(page,edition==='plus'?'#dialog .bodo-cv-open':'.bodo-cv-open:visible');assert.equal(await page.locator('[aria-pressed=true][data-cv-choice]').getAttribute('data-cv-choice'),'momo');
   await inspect(page);await page.locator('[data-cv-choice=juri]').click();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('bodojan.audio')).cv),'juri');
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
});
test('online lobby: same choices, authoritative existing CV sync and accessible modal at short viewport',async()=>{
 for(const edition of ['blacklist','classic','plus']){
  const page=await browser.newPage({viewport:{width:640,height:245}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   const room=await setup(page,edition,true);
   await open(page);await inspect(page);
   // A lobby redraw must not close a selector the player is using.
   await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),room);
   await page.waitForTimeout(100);assert.ok(await page.locator('.bodo-cv-dialog[open]').isVisible());
   await page.locator('[data-cv-choice=yudai]').click();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('bodojan.audio')).cv),'yudai');
   assert.ok(await page.evaluate(()=>window.sent.some(m=>m.action==='cv'&&m.cv==='yudai')));
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
});

test('Plus retries an offline lobby CV change once after reconnect and does not resend on duplicate snapshots',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:660}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  const room=await setup(page,'plus',true);
  // Server has acknowledged our initial CV selection.
  room.room.bodojan.players.find(p=>p.id==='p0').cv='kiho';
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),room);
  await page.evaluate(()=>{window.oldSocket=window.testSocket;window.oldSocket.readyState=3;window.oldSocket.onclose({code:1006})});
  await open(page);await page.locator('[data-cv-choice=yudai]').click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('bodojan.audio')).cv),'yudai');
  await page.waitForFunction(()=>window.testSocket!==window.oldSocket&&!!window.testSocket.onmessage);
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),room);
  await page.waitForFunction(()=>window.sent.some(m=>m.action==='cv'&&m.cv==='yudai'));
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),room);
  assert.equal(await page.evaluate(()=>window.sent.filter(m=>m.action==='cv'&&m.cv==='yudai').length),1);
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
});
