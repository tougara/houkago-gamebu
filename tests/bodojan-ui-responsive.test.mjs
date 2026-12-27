import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'};
const sizes=[[320,450],[320,568],[360,640],[390,844],[430,932],[568,320],[640,245],[844,390],[932,430],[768,1024],[1024,768],[1440,900]];
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}
  catch{if(!res.headersSent)res.writeHead(404);res.end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(done=>server.close(done))});
const room={code:'4321',gameId:'bodojan',phase:'lobby',hostId:'p0',members:Array.from({length:4},(_,i)=>({id:'p'+i,name:i===1?'テストプレイヤーABCDEFGHIJ':'参加者'+i,icon:'🐱',connected:true,ready:true})),maxPlayers:4,allReady:true};
async function resized(page,w,h){await page.setViewportSize({width:w,height:h});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))}
test('Bodojan entry and 4-person online lobby keep primary actions readable and compact, without changing other game styling',async()=>{
 for(const game of ['bodojan','bodojan-plus']){
  for(const state of ['entry','room']){
   const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    if(state==='room')await context.addInitScript(()=>{
     sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'4321',id:'p0',token:'a'.repeat(64),name:'テスト'}));
     class WS{static OPEN=1;constructor(){this.readyState=1;window.auditSocket=this;setTimeout(()=>this.onopen?.(),0)}send(data){window.lastLobbyCommand=JSON.parse(data)}close(){}}
     window.WebSocket=WS;
    });
    await page.goto(base+'/online/?game='+game+(state==='room'?'&room=4321':''));
    await page.waitForFunction(()=>document.querySelectorAll('.icon-option').length===15);
    if(state==='room'){await page.waitForFunction(()=>!!window.auditSocket?.onmessage);await page.evaluate(r=>window.auditSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),{...room,gameId:game})}
    for(const [w,h] of sizes){
     await resized(page,w,h);
     const m=await page.evaluate(state=>{
      const ids=state==='entry'?['nickname','game','create','code','join']:['copy','share','ready','start-secret','leave'];
      const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom}};
      return {width:document.documentElement.scrollWidth,hero:document.querySelector('.hero').getBoundingClientRect().height,board:document.body.classList.contains('bodojan-lobby'),buttons:ids.map(rect)};
     },state);
     assert.equal(m.width,w,`${game} ${state} ${w}x${h}`);assert(m.board);assert(m.hero<115);
     for(const b of m.buttons){assert(b.w>=40&&b.h>=43.5);assert(b.x>=0&&b.x+b.w<=w+1)}
     if((w>=390&&h>=800)||(w>=844&&h>=390)||(w>=600&&h>=700))assert(m.buttons.every(b=>b.b<=h+1),JSON.stringify({game,state,w,h,m}));
    }
    assert.deepEqual(errors,[]);
    if(state==='entry'){
     await page.selectOption('#game','minna-wa-docchi');
     assert.equal(await page.evaluate(()=>document.body.classList.contains('bodojan-lobby')),false);
     assert.equal(await page.locator('.hero h1').textContent(),'友達と同じ部屋に集合！');
    }else{
     await page.waitForFunction(()=>!document.getElementById('ready').disabled);
     await page.click('#ready');assert.deepEqual(await page.evaluate(()=>window.lastLobbyCommand),{type:'ready',ready:false});
    }
   }finally{await context.close()}
  }
 }
});
async function report(page){
 return page.evaluate(()=>{const panel=document.getElementById('panel'),box=panel.getBoundingClientRect(),detail=panel.querySelector('.result-details'),d=detail.getBoundingClientRect(),next=panel.querySelector(':scope>button'),b=next.getBoundingClientRect();return {panel:{top:box.top,bottom:box.bottom,h:box.height,scroll:panel.scrollHeight-panel.clientHeight},detail:{top:d.top,bottom:d.bottom,h:d.height,scroll:detail.scrollHeight-detail.clientHeight,overflowX:detail.scrollWidth-detail.clientWidth},next:{top:b.top,bottom:b.bottom,h:b.height},cards:detail.querySelectorAll('.rd-card').length,height:innerHeight,width:innerWidth}})
}
test('win detail keeps score movement reachable while dense single/double/triple results scroll internally',async()=>{
 for(const edition of ['blacklist','classic','plus']){
  const plus=edition==='plus',context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+'/games/bodojan/'+(plus?'plus/play.html?cpu=1':'?layoutTest=triple-ron&edition='+edition));
   if(plus){await page.waitForFunction(()=>typeof S!=='undefined'&&S!==null);
    await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();S.phase='result';S.winFrom=3;S.winWord='トリプルロン！';S.last={from:3,t:21};S.plan={repeat:true};S.players.forEach(p=>{p.melds=[]});S.results=Array.from({length:3},(_,i)=>({i,points:4400,groups:[[0,1,2],[7,8,9],[21,21]],winningTile:21,uraDora:14,pot:i===0?1000:0,roles:[['基本の和了',1000],['リーチ',1000],['一発',500],['門前ツモ',500],['ドラ×3',900],['裏ドラ×1',300]],adjustments:[] }));window.auditWins=S.results.slice()});
   }else{await page.waitForSelector('#panel .rd-multi');await page.evaluate(()=>window.auditWins=roundResult.wins.slice())}
   for(const count of [1,2,3]){
    if(plus)await page.evaluate(n=>{S.results=window.auditWins.slice(0,n);S.winWord=n===1?'ロン！':n===2?'ダブロン！':'トリプルロン！';showResult()},count);
    else await page.evaluate(n=>{roundResult.wins=window.auditWins.slice(0,n);roundResult.word=n===1?'ロン！':n===2?'ダブロン！':'トリプルロン！';showWinResult()},count);
    await page.waitForTimeout(420);
    for(const [w,h] of sizes){
     await resized(page,w,h);const m=await report(page);
     assert.equal(m.cards,count);assert(m.panel.top>=-1&&m.panel.bottom<=h+1,JSON.stringify({edition,w,h,count,m}));
     assert(m.next.top>=0&&m.next.bottom<=h+1&&m.next.h>=35,JSON.stringify({edition,w,h,count,m}));
     assert(m.detail.h>=35&&m.detail.bottom<=m.next.top+1,JSON.stringify({edition,w,h,count,m}));
     assert(m.detail.overflowX<=1,JSON.stringify({edition,w,h,count,m}));
     if(m.detail.scroll>1){const t=await page.evaluate(()=>{const d=document.querySelector('#panel>.result-details');d.scrollTop=d.scrollHeight;return d.scrollTop});assert(t>0,JSON.stringify({edition,w,h,count,m,t}))}
    }
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});
