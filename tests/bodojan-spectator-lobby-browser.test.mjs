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
before(async()=>{server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})})});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const h={ok:true,version:51,bodojanSpectator:true,bodojanLobbyObserver:true,bodojanTempo:800,bodojanNegativeBust:true,bodojanRoleRules:3,bodojanPlus:true,bodojanPlusRules:13,bodojanDX:true,bodojanDXRules:1};
const players=Array.from({length:4},(_,i)=>({id:'p'+i,name:'対局者'+i,ready:true,connected:true,icon:'🐶'}));
const observers=[{id:'s0',name:'神視点',spectator:true,connected:true,icon:'👁️'}];
const room=(game='bodojan-plus',phase='lobby',spectators=observers,hostId='p0')=>({code:'1234',hostId,gameId:game,phase,members:players,spectators,maxPlayers:4,maxSpectators:1,lobbyObserverSelection:true,allReady:true});
async function setup({id='s0',game='bodojan-plus',phase='lobby',health=h,spectators=observers,hostId='p0'}={}){
 const ctx=await browser.newContext({viewport:{width:390,height:660},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[],joins=[],creates=[];page.on('pageerror',e=>errors.push(e.message));
 await ctx.addInitScript(()=>{window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){window.sent.push(JSON.parse(s))}close(){this.readyState=3}}window.WebSocket=FakeSocket;});
 const response={ok:true,code:'1234',id,token:'a'.repeat(64),room:room(game,phase,spectators,hostId)};
 await ctx.route('**/api/health',r=>r.fulfill({json:health,headers:{'access-control-allow-origin':'*'}}));
 await ctx.route('**/api/rooms',r=>{creates.push(r.request().postDataJSON());return r.fulfill({json:response,headers:{'access-control-allow-origin':'*'}})});
 await ctx.route('**/api/rooms/1234/join',r=>{joins.push(r.request().postDataJSON());return r.fulfill({json:response,headers:{'access-control-allow-origin':'*'}})});
 await ctx.route(/\/games\/bodojan\/(?:dx\/play.html|plus\/play.html)?\?online=1.*spectator=1/,r=>r.fulfill({body:'<!doctype html><title>神視点</title><h1>観戦</h1>',contentType:'text/html'}));
 await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());return {ctx,page,errors,joins,creates}
}

async function feed(page,r){await page.evaluate(r=>testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),r)}
const allFive=game=>({...room(game,'lobby',[]),members:[...players,{...observers[0],spectator:false,ready:false}],allReady:false});
test('all four editions use the same entry and guests receive the assigned role after joining',async()=>{
 for(const game of ['bodojan','bodojan-plus','bodojan-dx']){
  const {ctx,page,errors,joins}=await setup({game,spectators:[]});
  try{
   await page.goto(base+'/online/?game='+game);assert.equal(await page.locator('#create-spectator,#join-spectator').count(),0);
   await page.locator('#nickname').fill('参加者');await page.locator('#code').fill('1234');await page.locator('#join').tap();
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);assert.equal(joins.length,1);assert.equal(joins[0].spectator,undefined);
   await feed(page,allFive(game));assert.match(await page.locator('#member-count').innerText(),/参加 5\/5人/);assert.equal(await page.locator('#lobby-observer-select').isVisible(),false);
   await feed(page,room(game));assert.match(await page.locator('#member-count').innerText(),/対局 4\/4人.*神視点 1\/1人/);
   assert.equal(await page.locator('#members .member').count(),5);assert.equal(await page.locator('#members .observer-member').count(),1);
   assert.equal(await page.locator('#ready').isVisible(),false);assert.equal(await page.locator('#start-secret').isVisible(),false);assert.match(await page.locator('#observer-notice').innerText(),/神視点に指定/);
   for(const [width,height] of [[320,450],[390,660],[648,277],[844,390],[1024,768]]){await page.setViewportSize({width,height});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
   await feed(page,room(game,'bodojan'));await page.locator('#board-online-frame').waitFor();assert.match(await page.locator('#board-online-frame').getAttribute('src'),/online=1.*room=1234&spectator=1&hosted=1/);assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
});
test('host assigns and clears observer from lobby after ordinary create',async()=>{
 const game='bodojan-dx', {ctx,page,creates}=await setup({id:'p0',game,spectators:[]});
 try{
  await page.goto(base+'/online/?game='+game);await page.locator('#nickname').fill('ホスト');await page.locator('#create').tap();
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);assert.equal(creates[0].spectator,undefined);assert.equal(creates[0].lobbyRoles,true);
  await feed(page,allFive(game));const picker=page.locator('#lobby-observer-select');
  assert.equal(await picker.locator('option').count(),6);assert.equal(await picker.inputValue(),'');assert(await page.locator('#start-secret').isDisabled());
  await picker.selectOption('p0');await page.waitForFunction(()=>sent.some(x=>x.type==='bodojan-lobby-observer'&&x.observerId==='p0'));
  const hostWatcher={...players[0],spectator:true};
  await feed(page,{...room(game,'lobby',[hostWatcher]),members:[...players.slice(1),{...observers[0],spectator:false}],allReady:false});
  assert.equal(await picker.inputValue(),'p0');assert.equal(await page.locator('#ready').isVisible(),false);
  assert.match(await page.locator('#observer-notice').innerText(),/神視点のホスト/);
  await picker.selectOption('');await page.waitForFunction(()=>sent.some(x=>x.type==='bodojan-lobby-observer'&&x.observerId===null));
  await feed(page,allFive(game));assert.equal(await picker.inputValue(),'');assert(await page.locator('#start-secret').isDisabled());
  await picker.selectOption('s0');await page.waitForFunction(()=>sent.some(x=>x.type==='bodojan-lobby-observer'&&x.observerId==='s0'));
  await feed(page,room(game));await page.waitForFunction(()=>!document.getElementById('start-secret').disabled);
  await page.locator('#start-secret').tap();await page.waitForFunction(()=>sent.some(x=>x.type==='bodojan-start'));
 }finally{await ctx.close()}
});
