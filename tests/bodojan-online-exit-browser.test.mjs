import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanDX,bodojanDXAction,bodojanDXView,advanceBodojanDX} from '../worker/src/bodojan-dx-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const members=[{id:'p0',name:'ホスト',connected:true},{id:'p1',name:'ゲスト',connected:true}];
function finalRoom(plus,id,dx=false){
 const now=Date.now(),[create,act,advance,view]=dx?[createBodojanDX,bodojanDXAction,advanceBodojanDX,bodojanDXView]:plus?[createBodojanPlus,bodojanPlusAction,advanceBodojanPlus,bodojanPlusView]:[createBodojan,bodojanAction,advanceBodojan,bodojanView];
 const g=create(members,'p0',now),a=(action,extra={},at=g.phaseStart+1)=>assert(act(g,'p0',{stamp:g.stamp,action,...extra},at));
 a('settings',{settings:{...g.settings,seats:2,length:0}});a('begin');assert(advance(g,g.deadline));
 g.turn=g.dealer=0;
 if(dx){g.players[0].hand=[0,1,2,3,4,5,9,10,11,27,27];g.players[0].drawn=27;}else if(plus){g.players[0].hand=[0,1,2,7,8,9,21,21];g.players[0].drawn=21;}
 else{g.players[0].h=Array(9).fill(0);g.players[0].drawn=true;g.initialDealer=true;}
 a('tsumo');
 if(!plus&&!dx)a('next',{},g.resultReadyAt+1);
 const gameId=dx?'bodojan-dx':plus?'bodojan-plus':'bodojan';
 return {room:{code:'1234',gameId,phase:'bodojan',hostId:'p0',members,bodojan:view(g,id,Date.now()+100000)},gameId};
}
async function install(ctx,id){
 await ctx.addInitScript(id=>{
  // Seed only the first page, so a successful leave must really clear the session.
  if(!sessionStorage.getItem('exit-fixture-installed')){sessionStorage.setItem('exit-fixture-installed','1');sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id,token:'a'.repeat(64)}))}
  window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){window.sent.push(JSON.parse(s))}close(){this.readyState=3}}
  window.WebSocket=FakeSocket;
 },id);
}
const feed=(page,room)=>page.evaluate(room=>window.testSocket?.onmessage?.({data:JSON.stringify({type:'room',room})}),room);
test('host and guest final online pages cannot fall through to CPU, exit ignores early room snapshots',async()=>{
 for(const edition of ['classic','blacklist','plus'])for(const id of ['p0','p1']){
  const plus=edition==='plus',ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await install(ctx,id);
  await ctx.route('**/*',route=>/\.(mp3|m4a|wav)(\?|$)/.test(route.request().url())?route.abort():route.continue());
  try{
   const {room,gameId}=finalRoom(plus,id);
   await page.goto(base+(plus?'plus/play.html':'')+'?online=1&room=1234&edition='+edition);
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);await feed(page,room);
   if(plus){await page.waitForFunction(()=>S?.phase==='result');await page.evaluate(()=>showPlusFinalResult())}
   await page.waitForSelector(plus?'#exit-match':'#final-home');
   const replay=plus?'#rematch':'#final-rematch';
   // Even if an old local action somehow fires on an online document, it cannot start CPUs.
   const before=await page.evaluate(()=>S.players.map(p=>p.name));
   await page.evaluate(plus=>plus?startRound(0):startLocalMatch(S,S.players),plus);
   assert.deepEqual(await page.evaluate(()=>S.players.map(p=>p.name)),before);
   if(id==='p1')assert(!await page.locator(replay).isEnabled());
   await page.locator(plus?'#exit-match':'#final-home').click();
   const mode=id==='p0'?'stop':'leave';
   await page.locator(mode==='stop'?'#series-online-stop':'#series-online-leave').click();
   let exits=0;
   await page.route('**/api/rooms/1234/exit',async route=>{
    exits++;assert.equal(route.request().postDataJSON().mode,mode);
    // The real worker broadcasts the lobby before returning HTTP success.
    await feed(page,{...room,phase:'lobby',bodojan:null});
    assert.match(await page.locator('#panel').getAttribute('data-view'),/online-exit-confirm/);
    await feed(page,room); // a late duplicate cannot re-open the final screen
    assert.match(await page.locator('#panel').getAttribute('data-view'),/online-exit-confirm/);
    await route.fulfill({json:{ok:true,mode},headers:{'access-control-allow-origin':'*'}})
   });
   await page.locator('#series-exit-yes').click();
   await page.waitForURL(u=>u.pathname.endsWith('/online/'));
   assert.equal(exits,1);
   assert.equal(new URL(page.url()).searchParams.get(mode==='stop'?'room':'game'),mode==='stop'?'1234':gameId);
   if(mode==='leave')assert.equal(await page.evaluate(()=>sessionStorage.getItem('houkago-online-session-v1')),null);
   assert.equal(await page.locator('#handrow').count(),0);
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
});
test('Plus direct/stale play URL returns to title; a fresh explicit CPU start and rematch remain possible',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:720}}),page=await ctx.newPage();
 try{
  await page.goto(base+'plus/play.html');await page.waitForURL(u=>u.pathname.endsWith('/plus/'));
  await page.locator('#home-start').click();
  // A hosted CPU iframe consumes its one-shot marker before the first round.
  const frame=page.frameLocator('#plus-match-frame');
  await frame.locator('#game').waitFor();const child=page.frames().find(f=>f.url().includes('/plus/play'));
  assert(child);await child.waitForFunction(()=>!!S);assert.equal(new URL(child.url()).searchParams.get('cpu'),null);
  assert.equal(await child.evaluate(()=>plusCpuMatchAllowed),true);
  await page.goto(base+'plus/play.html?room=1234');await page.waitForURL(u=>u.pathname.endsWith('/online/'));
 }finally{await ctx.close()}
});

test('red fives use their character background and a white outline in hand and reference, including red and pink characters',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:660}}),page=await ctx.newPage();
 try{
  await ctx.addInitScript(()=>{localStorage.setItem('bodojan.plus.characters',JSON.stringify([0,2,15,1,3,4,5]));localStorage.setItem('bodojan.plus.pickMode','manual')});
  await page.goto(base+'plus/');await page.locator('#home-inventory').click();await page.locator('[data-inventory-mode="all"]').click();
  const read=els=>els.map(e=>{const style=getComputedStyle(e),bg=getComputedStyle(e.parentElement).backgroundColor;return {text:e.textContent,bg:style.backgroundColor,expected:bg,stroke:style.webkitTextStrokeColor,width:parseFloat(style.webkitTextStrokeWidth),red:style.color,glow:e.closest('.pr-tile,.tile')?.matches('.pr-dora,.dora-tile')}});
  let red=await page.locator('.pr-number.pr-aka').evaluateAll(read);assert.equal(red.length,3);
  for(const x of red){assert.equal(x.bg,x.expected);assert.equal(x.stroke,'rgb(255, 255, 255)');assert.equal(x.red,'rgb(200, 23, 48)');assert(x.width>0&&x.glow)}
  await page.goto(base+'plus/play.html?cpu=1');await page.waitForFunction(()=>!!S);
  await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=1;S.dealStep=8;S.players[0].hand=[25,26,27,4,11,18,0,21];render()});
  red=await page.locator('#handrow .plus-number.plus-aka').evaluateAll(read);assert.equal(red.length,3);
  for(const x of red){assert.equal(x.bg,x.expected);assert.equal(x.stroke,'rgb(255, 255, 255)');assert.equal(x.red,'rgb(200, 23, 48)');assert(x.width>0&&x.glow)}
 }finally{await ctx.close()}
});

test('hosted online match detaches its iframe and returns to the correct online lobby after finish',async()=>{
 for(const plus of [false,true]){
  const ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'}),page=await ctx.newPage();await install(ctx,'p0');
  try{
   const {room,gameId}=finalRoom(plus,'p0'),lobby={...room,phase:'lobby',bodojan:null,allReady:true,maxPlayers:4};
   await page.goto(new URL('../../online/?room=1234',base).href);
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);await feed(page,lobby);
   await page.waitForFunction(()=>!!window.BodojanSE&&!!window.BodojanBGM);
   await feed(page,room);await page.locator('#board-online-frame').waitFor({state:'visible'});
   const child=page.frames().find(f=>f.url().includes('/games/bodojan/'));assert(child);
   await child.waitForFunction(()=>!!window.testSocket?.onmessage);
   await child.evaluate(room=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room})}),room);
   if(plus){await child.waitForFunction(()=>S?.phase==='result');await child.evaluate(()=>showPlusFinalResult())}
   const frame=page.frameLocator('#board-online-frame');
   await frame.locator(plus?'#exit-match':'#final-home').click();await frame.locator('#series-online-stop').click();
   await page.route('**/api/rooms/1234/exit',async r=>{await child.evaluate(room=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room})}),lobby);await r.fulfill({json:{ok:true,mode:'stop'},headers:{'access-control-allow-origin':'*'}})});
   await frame.locator('#series-exit-yes').click();
   await page.waitForURL(u=>u.pathname.endsWith('/online/')&&u.searchParams.get('v')==='195');
   assert.equal(new URL(page.url()).searchParams.get('room'),'1234');
   assert.equal(await page.locator('#board-online-frame').count(),0);
   assert.equal(await page.locator('#handrow').count(),0);
  }finally{await ctx.close()}
 }
});

test('peer stop always releases a hosted lobby even if an audio/result cleanup throws; missed snapshot closes the old connection',async()=>{
 for(const edition of ['classic','blacklist','plus','dx']){
  const plus=edition==='plus'||edition==='dx',dx=edition==='dx',ctx=await browser.newContext({viewport:{width:648,height:277},reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await install(ctx,'p1');
  await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
  try{
   const {room}=finalRoom(plus,'p1',dx),lobby={...room,phase:'lobby',bodojan:null,allReady:false,maxPlayers:4,members:members.map(m=>({...m,ready:false}))};
   await page.goto(new URL('../../online/?room=1234&edition='+edition,base).href);
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);await feed(page,lobby);
   await page.waitForFunction(()=>!!window.BodojanSE&&!!window.BodojanBGM);
   await feed(page,room);await page.locator('#board-online-frame').waitFor({state:'visible'});
   const child=page.frames().find(f=>f.url().includes('/games/bodojan/'));assert(child);
   await child.waitForFunction(()=>!!window.testSocket?.onmessage);
   await child.evaluate(room=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room})}),room);
   if(plus){await child.waitForFunction(()=>S?.phase==='result');await child.evaluate(()=>showPlusFinalResult())}
   const frame=page.frameLocator('#board-online-frame');
   await frame.locator(plus?'#exit-match':'#final-home').waitFor();
   // A suspended mobile sound context / a cancelled result animation may
   // throw during teardown. Neither can veto an authoritative room stop.
   await child.evaluate(()=>{BodojanResultDetail.cancel=()=>{throw Error('result teardown unavailable')}});
   await page.evaluate(()=>{BodojanSE.stop=()=>{throw Error('audio teardown unavailable')}});
   if(edition==='classic'||edition==='plus')await child.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),lobby);
   else await child.evaluate(()=>window.testSocket.onclose({code:4004,reason:'match-ended'}));
   await page.locator('#board-online-frame').waitFor({state:'detached',timeout:5000});
   assert.equal(await page.evaluate(()=>document.querySelector('main').inert),false);
   assert.equal(new URL(page.url()).searchParams.get('room'),'1234');
   await page.waitForFunction(()=>!!window.testSocket?.onmessage&&window.testSocket.readyState===1);
   await feed(page,lobby);
   assert.equal(await page.locator('#ready').isEnabled(),true);
   await page.locator('#ready').click();assert((await page.evaluate(()=>window.sent)).some(m=>m.type==='ready'));
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
});
test('direct online peer handles terminal close without a final room frame',async()=>{
 for(const edition of ['classic','blacklist','plus','dx']){
  const plus=edition==='plus'||edition==='dx',dx=edition==='dx',ctx=await browser.newContext(),page=await ctx.newPage();
  await install(ctx,'p1');await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
  try{
   const {room}=finalRoom(plus,'p1',dx);
   await page.goto(base+(dx?'dx/play.html':plus?'plus/play.html':'')+'?online=1&room=1234&edition='+edition);
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);await feed(page,room);
   if(plus)await page.waitForFunction(()=>S?.phase==='result');
   await page.evaluate(()=>window.testSocket.onclose({code:4004,reason:'match-ended'}));
   await page.waitForURL(u=>u.pathname.endsWith('/online/'),{timeout:5000});assert.equal(new URL(page.url()).searchParams.get('room'),'1234');
  }finally{await ctx.close()}
 }
});
