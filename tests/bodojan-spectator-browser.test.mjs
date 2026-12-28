import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base,exitBodies=[];
const token='a'.repeat(64),session={code:'1234',id:'observer',token};
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(path==='/online/config.js'){res.writeHead(200,{'Content-Type':'application/javascript'});res.end('window.HOUKAGO_ONLINE_API_URL=location.origin;');return}
  if(path==='/api/rooms/1234/exit'){
    let body='';for await(const chunk of req)body+=chunk;exitBodies.push(JSON.parse(body));res.writeHead(200,{'Content-Type':'application/json'});res.end('{"ok":true}');return
  }
  if(path==='/hosted-fixture'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><script>window.leaveCalls=[];window.leaveBodojanHostedMatch=(child,clear)=>{window.leaveCalls.push(clear);document.querySelector("iframe").remove()};window.attachPlusAudioHost=()=>window</script><iframe title="観戦" style="width:100vw;height:90vh" src="/games/bodojan/spectator/?room=1234&hosted=1"></iframe>');return}
  const file=resolve(root,'.'+path+(path.endsWith('/')?'index.html':''));if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})})
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
async function open({hosted=false,edition='classic'}={}){
 const ctx=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'});
 await ctx.addInitScript(({session})=>{
  sessionStorage.setItem('houkago-online-session-v1',JSON.stringify(session));window.sent=[];window.sockets=[];
  class FakeSocket {constructor(url){this.url=url;this.readyState=1;window.sockets.push(this);window.__ws=this;setTimeout(()=>this.onopen?.(),0)}send(data){window.sent.push(data)}close(){this.readyState=3}}
  window.WebSocket=FakeSocket
 },{session});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+(hosted?'/hosted-fixture':'/games/bodojan/spectator/?room=1234&edition='+edition));
 const f=hosted?p.frameLocator('iframe'):p;await f.locator('#waiting').waitFor();
 const target=hosted?p.frames().find(x=>x.url().includes('/spectator/')):p;
 await target.waitForFunction(()=>!!window.__ws?.onmessage);
 return {ctx,p,f,target,errors}
}
function fixture(mode='base'){
 const gameId=mode==='base'?'bodojan':mode==='plus'?'bodojan-plus':'bodojan-dx';
 const max=mode==='base'?15:mode==='plus'?28:37,size=mode==='base'?9:mode==='plus'?8:11;
 const players=Array.from({length:4},(_,i)=>{
  let hand=Array.from({length:size},(_,j)=>(i*3+j)%max);if(mode!=='base'&&i===3)hand[hand.length-1]=max-1;
  const river=Array.from({length:12+i*3},(_,j)=>({t:(j+i)%max,reach:j===5,called:j===2,riichi:j===5}));
  return {id:'p'+i,name:i===3?'CPU テスト':'プレイヤー'+(i+1),cpu:i===3,avatar:i===3?18:i,score:25000+i*1000,count:hand.length,hand,drawn:i===1,drawnTile:i===1?hand.at(-1):null,reach:i===2,...(mode==='base'?{d:river}:{river,melds:i===2?[[0,0,0]]:[],meldKinds:i===2?['pon']:[]})};
 });
 return {code:session.code,gameId,phase:'bodojan',members:players.slice(0,3),spectators:[{id:session.id,name:'Observer',spectator:true,connected:true}],bodojan:{spectator:true,players,turn:1,dealer:0,round:1,moves:1,honba:0,pot:1000,phase:'turn',serial:1,stamp:5,wallCount:47,dora:3,...(mode==='dx'?{doras:[3,8]}:{}),settings:{picks:mode==='plus'?[0,1,2,3,4,5,6]:[0,1,2,3,4,5,6,7,8,9]},tileTypes:mode==='plus'?25:34,results:[]}};
}
const feed=(target,room)=>target.evaluate(r=>window.__ws.onmessage({data:JSON.stringify({type:'room',room:r})}),room);
test('observer can select all four physical hands, ordinary/base variants and Plus/DX; all mobile/desktop sizes retain selected hand',async()=>{
 for(const mode of ['base','plus','dx']){
  const {ctx,p,target,errors}=await open({edition:mode==='base'?'blacklist':'classic'});
  try{
   const r=fixture(mode);await feed(target,r);await p.locator('#main').waitFor();assert.equal(await p.locator('.seat').count(),4);
   for(let i=0;i<4;i++){
    await p.locator('#seat-'+i).click();assert.deepEqual(await p.locator('#hand .tile').evaluateAll(ts=>ts.map(t=>+t.dataset.tile)),r.bodojan.players[i].hand);
    assert.equal(await p.locator('#seat-'+i).getAttribute('aria-pressed'),'true');
   }
   if(mode!=='base')assert.equal(await p.locator('#hand .red').count(),1);
   else assert.match(await p.locator('#game-title').textContent(),/ブラックリスト雀/);
   for(const [width,height] of [[320,450],[360,640],[390,660],[430,932],[640,245],[844,390],[768,1024],[1366,768]]){
    await p.setViewportSize({width,height});await p.evaluate(frames);
    const m=await p.evaluate(()=>{const h=document.getElementById('hand'),inspect=document.querySelector('.inspect-scroll'),r=inspect.getBoundingClientRect(),ts=[...h.querySelectorAll('.tile')].map(t=>t.getBoundingClientRect()),board=document.querySelector('.board-area').getBoundingClientRect();return {body:document.documentElement.scrollWidth,win:innerWidth,boardHeight:board.height,panel:r.height,all:ts.every(t=>t.left>=r.left-2&&t.right<=r.right+2&&t.top>=r.top-2&&t.bottom<=r.bottom+2)}});
    assert(m.body<=m.win+1&&m.boardHeight>=30&&m.panel>=40&&m.all,JSON.stringify({mode,width,height,...m}));
   }
   if(mode!=='base'){await p.locator('#tile-toggle').click();assert.equal(await p.locator('html').getAttribute('data-mahjong-display'),'traditional');assert.equal(await p.locator('#hand [data-mahjong-face]').count(),r.bodojan.players[3].hand.length)}
   r.bodojan.phase='result';r.bodojan.turn=3;r.bodojan.stamp++;if(mode==='base')r.bodojan.result={word:'ロン！',wins:[{i:3,r:{i:18},amount:3000}]};else{r.bodojan.winWord='ツモ！';r.bodojan.results=[{i:3,points:4000,roles:[['リーチ',mode==='dx'?1:1000]]}]}
   await feed(target,r);assert.match(await p.locator('#result-summary').textContent(),/点/);
   assert.equal(await p.evaluate(()=>window.sent.length),0);assert.deepEqual(errors,[])
  }finally{await ctx.close()}
 }
});
test('unauthorized snapshot and socket disconnect clear all private tiles; reconnect requires fresh authorization',async()=>{
 const {ctx,p,target,errors}=await open();try{
  const r=fixture('dx');await feed(target,r);await p.locator('#main').waitFor();
  await target.evaluate(()=>window.__ws.onclose({code:4001}));assert.equal(await p.locator('#hand .tile').count(),0);assert.equal(await p.locator('.seat').count(),0);assert.equal(await p.locator('#main').isVisible(),false);
  await p.locator('#retry').click();await target.waitForFunction(()=>window.sockets.length===2);await feed(target,r);await p.locator('#main').waitFor();
  r.spectators=[];r.members[0].id=session.id;r.bodojan.spectator=false;await feed(target,r);assert.equal(await p.locator('#hand .tile').count(),0);assert.equal(await p.locator('#main').isVisible(),false);assert.match(await p.locator('#waiting-title').textContent(),/権限/);
  assert.equal(await p.evaluate(()=>window.sent.length),0);assert.deepEqual(errors,[])
 }finally{await ctx.close()}
});
test('hosted observer exit is a real leave only, not a stop or player action; parent detaches',async()=>{
 const {ctx,p,f,target,errors}=await open({hosted:true});try{
  await feed(target,fixture('plus'));await f.locator('#main').waitFor();
  await f.locator('#exit-watch').click();await f.locator('#confirm-leave').click();await p.waitForFunction(()=>window.leaveCalls.length===1);
  assert.deepEqual(exitBodies.at(-1),{token,mode:'leave'});assert.deepEqual(await p.evaluate(()=>window.leaveCalls),[true]);assert.deepEqual(errors,[])
 }finally{await ctx.close()}
});
test('spectator host settings, begin, next, rematch and stop are allowed without any play controls',async()=>{
 const {ctx,p,f,target,errors}=await open({hosted:true});try{
  const r=fixture('dx');r.hostId=session.id;r.bodojan.observerHost=true;r.members.forEach(m=>m.connected=true);
  Object.assign(r.bodojan,{phase:'setup',dxProtocol:2,dxReady:true,settings:{seats:4,length:1,limit:30,multi:true,furiten:true,cpuDifficulty:'normal',requireYaku:true,dealerBonus:true,honbaBonus:true,picks:[0,1,3,2,4,5,6,9,15,16]}});
  await feed(target,r);await f.locator('#main').waitFor();await f.locator('#host-settings').click();await f.locator('#hs-limit').selectOption('60');await f.locator('#hs-yaku').uncheck();await f.locator('#host-save').click();
  let sent=await target.evaluate(()=>window.sent.map(JSON.parse));assert.deepEqual(sent[0],{type:'bodojan-action',action:'settings',stamp:5,settings:{...r.bodojan.settings,limit:60,requireYaku:false}});
  r.bodojan.settings=sent[0].settings;r.bodojan.stamp=6;await feed(target,r);await f.locator('#host-begin').click();
  sent=await target.evaluate(()=>window.sent.map(JSON.parse));assert.equal(sent[1].action,'begin');assert.equal(sent[1].dx,true);
  Object.assign(r.bodojan,{phase:'result',resultReadyAt:0,plan:{finished:false},stamp:7});await feed(target,r);await f.locator('#host-next').click();
  Object.assign(r.bodojan,{phase:'result',resultReadyAt:0,plan:{finished:true},stamp:8});await feed(target,r);await f.locator('#host-rematch').click();
  sent=await target.evaluate(()=>window.sent.map(JSON.parse));assert.deepEqual(sent.map(v=>v.action),['settings','begin','next','rematch']);
  Object.assign(r.bodojan,{phase:'turn',stamp:9});await feed(target,r);
  await f.locator('#seat-3').click();assert.deepEqual(await f.locator('#hand .tile').evaluateAll(ts=>ts.map(t=>+t.dataset.tile)),r.bodojan.players[3].hand);
  assert.equal((await target.evaluate(()=>window.sent)).length,4);
  await f.locator('#host-stop').click();await f.locator('#confirm-leave').click();await p.waitForFunction(()=>window.leaveCalls.length===1);
  assert.deepEqual(exitBodies.at(-1),{token,mode:'stop'});assert.deepEqual(await p.evaluate(()=>window.leaveCalls),[false]);assert.deepEqual(errors,[])
 }finally{await ctx.close()}
});
