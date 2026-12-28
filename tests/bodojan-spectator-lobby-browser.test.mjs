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
const h={ok:true,version:47,bodojanSpectator:true,bodojanTempo:800,bodojanNegativeBust:true,bodojanRoleRules:3,bodojanPlus:true,bodojanPlusRules:13,bodojanDX:true,bodojanDXRules:1};
const players=Array.from({length:4},(_,i)=>({id:'p'+i,name:'対局者'+i,ready:true,connected:true,icon:'🐶'}));
const observers=[{id:'s0',name:'神視点',spectator:true,connected:true,icon:'👁️'}];
const room=(game='bodojan-plus',phase='lobby',spectators=observers,hostId='p0')=>({code:'1234',hostId,gameId:game,phase,members:players,spectators,maxPlayers:4,maxSpectators:1,allReady:true});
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
test('spectating is explicit, 4 seats + 1 viewer, no ready/action and responsive lobby for all modes',async()=>{
 for(const game of ['bodojan','bodojan-plus','bodojan-dx']){
 const {ctx,page,errors,joins}=await setup({game});
 try{await page.goto(base+'/online/?game='+game);await page.locator('#nickname').fill('観戦者');await page.locator('#code').fill('1234');await page.locator('#join-spectator').tap();await page.locator('#room-panel').waitFor();await page.waitForFunction(()=>!!window.testSocket?.onmessage);assert.equal(joins[0].spectator,true);
 assert.match(await page.locator('#member-count').innerText(),/対局 4\/4人.*神視点 1\/1人/);assert.equal(await page.locator('#members .member').count(),5);assert.equal(await page.locator('#members .observer-member').count(),1);assert.equal(await page.locator('#ready').isVisible(),false);assert.equal(await page.locator('#start-secret').isVisible(),false);assert.match(await page.locator('#observer-notice').innerText(),/神視点として入室/);
 for(const [width,height] of [[320,450],[390,660],[648,277],[844,390],[1024,768]]){await page.setViewportSize({width,height});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
 await page.evaluate(r=>testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),room(game,'bodojan'));
 await page.locator('#board-online-frame').waitFor();assert.match(await page.locator('#board-online-frame').getAttribute('src'),/online=1.*room=1234&spectator=1&hosted=1/);assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
 }
});
test('offline observer cannot prevent active host from starting; old server never receives spectator join',async()=>{
 const {ctx,page,creates}=await setup({id:'p0',spectators:[{...observers[0],connected:false}]});
 try{await page.goto(base+'/online/?game=bodojan-plus');await page.locator('#nickname').fill('対局者');await page.locator('#create').tap();await page.waitForFunction(()=>!!window.testSocket?.onmessage);assert.equal(creates.length,1);await page.waitForFunction(()=>!document.getElementById('start-secret').disabled);assert(await page.locator('#ready').isVisible());assert.match(await page.locator('#observer-notice').innerText(),/観戦者/);await page.locator('#start-secret').tap();await page.waitForFunction(()=>sent.some(x=>x.type==='bodojan-start'));}finally{await ctx.close()}
 const old=await setup({health:{...h,bodojanSpectator:false}});try{await old.page.goto(base+'/online/?game=bodojan-plus');await old.page.locator('#nickname').fill('観戦者');await old.page.locator('#code').fill('1234');await old.page.locator('#join-spectator').tap();await old.page.waitForFunction(()=>document.getElementById('notice').textContent.includes('サーバー更新後'));assert.equal(old.joins.length,0)}finally{await old.ctx.close()}
});
test('joining as observer during an active match routes straight to spectator without competing lobby socket',async()=>{
 const {ctx,page,joins}=await setup({phase:'bodojan'});try{await page.goto(base+'/online/?game=bodojan-plus');await page.locator('#nickname').fill('観戦者');await page.locator('#code').fill('1234');await page.locator('#join-spectator').tap();await page.locator('#board-online-frame').waitFor();assert.equal(joins[0].spectator,true);assert.equal(await page.evaluate(()=>!!window.testSocket),false)}finally{await ctx.close()}
});

test('spectator host can create, start settings without a ready action or audio gate',async()=>{
 const {ctx,page,creates}=await setup({id:'s0',hostId:'s0'});
 try{await page.goto(base+'/online/?game=bodojan-dx');await page.locator('#nickname').fill('観戦ホスト');await page.locator('#create-spectator').tap();
 await page.locator('#room-panel').waitFor();await page.waitForFunction(()=>!!window.testSocket?.onmessage);assert.equal(creates[0].spectator,true);assert.equal(await page.locator('#ready').isVisible(),false);assert(await page.locator('#change-game').isVisible());assert.match(await page.locator('#observer-notice').innerText(),/神視点のホスト/);await page.waitForFunction(()=>!document.getElementById('start-secret').disabled);
 await page.locator('#start-secret').tap();await page.waitForFunction(()=>sent.some(x=>x.type==='bodojan-start'));
 await page.evaluate(r=>testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),room('bodojan-dx','bodojan',observers,'s0'));
 await page.locator('#board-online-frame').waitFor();assert.match(await page.locator('#board-online-frame').getAttribute('src'),/spectator/);
 }finally{await ctx.close()}
});
