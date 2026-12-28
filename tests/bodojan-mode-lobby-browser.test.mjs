import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const oldHealth={ok:true,version:42,bodojanTempo:800,bodojanNegativeBust:true,bodojanRoleRules:3,bodojanPlus:true,bodojanPlusRules:13};
const newHealth={...oldHealth,version:44,bodojanDX:true,bodojanDXRules:1};
const players=[{id:'p0',name:'ホスト',ready:true,connected:true},{id:'p1',name:'ゲスト',ready:true,connected:true}];
const lobby=(id='bodojan-dx')=>({code:'1234',hostId:'p0',gameId:id,phase:'lobby',members:players,maxPlayers:4,allReady:true});
const feed=(page,room)=>page.evaluate(room=>testSocket.onmessage({data:JSON.stringify({type:'room',room})}),room);
async function fixture(id,game='bodojan-dx',health=newHealth){
 const ctx=await browser.newContext({viewport:{width:648,height:277},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.addInitScript(()=>{window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){window.sent.push(JSON.parse(s))}close(){this.readyState=3}}window.WebSocket=FakeSocket});
 let creates=[],joins=[];
 const response={ok:true,code:'1234',id,token:'a'.repeat(64),room:lobby(game)};
 await ctx.route('**/api/health',r=>r.fulfill({json:health,headers:{'access-control-allow-origin':'*'}}));
 await ctx.route('**/api/rooms',r=>{creates.push(r.request().postDataJSON());return r.fulfill({json:response,headers:{'access-control-allow-origin':'*'}})});
 await ctx.route('**/api/rooms/1234/join',r=>{joins.push(r.request().postDataJSON());return r.fulfill({json:response,headers:{'access-control-allow-origin':'*'}})});
 await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
 return {ctx,page,errors,creates,joins};
}
test('DX room uses separate branding, authoritative host mode and correct hosted destination',async()=>{
 for(const id of ['p0','p1']){
  const {ctx,page,errors,creates,joins}=await fixture(id);
  try{
   // Guest comes in via an 8-tile bookmark: room metadata wins.
   await page.goto(base+'/online/?game=bodojan-plus&mode='+(id==='p0'?'11':'8'));
   assert.equal(await page.locator('#game').inputValue(),id==='p0'?'bodojan-dx':'bodojan-plus');
   await page.locator('#nickname').fill(id==='p0'?'ホスト':'ゲスト');
   if(id==='p0'){await page.locator('#create').tap();await page.waitForFunction(()=>!!window.testSocket?.onmessage);assert.equal(creates[0].gameId,'bodojan-dx')}
   else {await page.locator('#code').fill('1234');await page.locator('#join').tap();await page.waitForFunction(()=>!!window.testSocket?.onmessage);assert.equal(joins.length,1)}
   await page.waitForFunction(()=>document.getElementById('game-name').textContent==='ボド雀DX（11枚）');
   assert.equal(await page.locator('#game').inputValue(),'bodojan-dx');
   assert(await page.locator('body').evaluate(b=>b.classList.contains('dx-lobby')));
   assert.equal(await page.locator('.hero h1').innerText(),'ボド雀DX オンライン');
   assert.equal(await page.locator('#change-game').isVisible(),id==='p0');
   if(id==='p0'){
    await page.waitForFunction(()=>!!window.BodojanSE&&!!window.BodojanBGM);
    await page.locator('#start-secret').tap();await page.waitForFunction(()=>sent.some(x=>x.type==='bodojan-start'));
   }
   await feed(page,{...lobby(),phase:'bodojan'});
   await page.waitForFunction(()=>!!document.querySelector('#board-online-frame')||location.pathname.includes('/dx/play'));
   const frame=await page.locator('#board-online-frame').count();
   if(frame){const src=await page.locator('#board-online-frame').getAttribute('src');assert.match(src,/\/dx\/play\.html\?online=1&v=154&room=1234&hosted=1/)}
   else assert.match(page.url(),/\/dx\/play\.html\?online=1&v=154&room=1234/);
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
});
test('old Worker allows 8 tiles but prevents creating or switching to unavailable 11 tile rooms',async()=>{
 const {ctx,page,creates}=await fixture('p0','bodojan-plus',oldHealth);
 try{
  await page.goto(base+'/online/?game=bodojan-dx');await page.locator('#nickname').fill('ホスト');
  await page.locator('#create').tap();await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('更新待ち'));
  assert.equal(creates.length,0);
  await page.locator('#game').selectOption('bodojan-plus');await page.locator('#create').tap();await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  assert.equal(creates[0].gameId,'bodojan-plus');
  await page.locator('#change-game').tap();await page.locator('#game-in-room').selectOption('bodojan-dx');await page.locator('#apply-game').tap();
  await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('更新待ち'));
  assert.equal(await page.evaluate(()=>sent.some(x=>x.type==='game'&&x.gameId==='bodojan-dx')),false);
  assert.equal(await page.locator('#game-name').innerText(),'ボド雀＋（8枚）');
 }finally{await ctx.close()}
});
