import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}
  catch{if(!res.headersSent)res.writeHead(404);res.end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(done=>server.close(done))});
const fixture=plus=>{
 const [create,act,advance,view]=plus?[createBodojanPlus,bodojanPlusAction,advanceBodojanPlus,bodojanPlusView]:[createBodojan,bodojanAction,advanceBodojan,bodojanView];
 const members=[{id:'p0',name:'ゆうだい',connected:true},{id:'p1',name:'いっちゃん',connected:true}];
 const g=create(members,'p0',Date.now());
 assert(act(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));assert(advance(g,g.deadline));
 // Keep a real tile distribution, but make the test owner's initial turn
 // deterministic regardless of the dealer draw.
 if(g.turn!==0){const a=g.players[0],b=g.players[g.turn],h=plus?'hand':'h';[a[h],b[h]]=[b[h],a[h]];[a.drawn,b.drawn]=[b.drawn,a.drawn]}
 g.turn=0;g.phaseStart=Date.now();g.deadline=g.phaseStart+50000;
 return {type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',Date.now())}};
};
async function measure(page){
 return page.evaluate(()=>{
  const r=id=>{const b=document.getElementById(id).getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,bottom:b.bottom}};
  const tile=document.querySelector('#handrow .handtile').getBoundingClientRect();
  return {game:r('game'),table:r('table'),plane:r('plane'),hand:r('handrow'),center:r('center'),tile:{w:tile.width,h:tile.height},width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth-innerWidth,title:document.querySelector('[data-game-title]').textContent,phase:S.phase};
 });
}
async function resize(page,w,h){
 await page.setViewportSize({width:w,height:h});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
 return measure(page);
}
function contained(m){
 assert.equal(m.phase,'turn');assert.equal(m.scroll,0);
 assert.ok(m.game.y>=-.5 && m.game.bottom<=m.height+.5);
 assert.ok(m.table.y>=m.game.y && m.hand.bottom<=m.game.bottom+.5);
 assert.ok(m.center.y>=m.table.y && m.center.bottom<=m.table.bottom);
 assert.ok(m.tile.w>10 && m.tile.h>10);
}
function closeTo(a,b,tolerance=4){assert.ok(Math.abs(a-b)<=tolerance,`${a} vs ${b}`)}
test('portrait game stays compact through toolbar changes for all three online editions; landscape and rotation are unaffected',async()=>{
 for(const [edition,title] of [['blacklist','ブラックリスト雀'],['classic','ボド雀'],['plus','ボド雀＋']]){
  const plus=edition==='plus',context=await browser.newContext({viewport:{width:390,height:660}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await context.addInitScript(({classic})=>{
    sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
    if(classic)sessionStorage.setItem('bodojan.displayEdition','classic');
    class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}
    window.WebSocket=FakeSocket;
   },{classic:edition==='classic'});
   await page.goto(base+(plus?'plus/play.html':'')+'?online=1&room=ABCD2345');
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);
   await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),fixture(plus));
   await page.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn');
   const normal=await measure(page);contained(normal);assert.equal(normal.title,title);
   const tall=await resize(page,390,776);contained(tall);assert.equal(tall.title,title);
   closeTo(tall.game.h,663,.6);closeTo(tall.table.h,normal.table.h);
   closeTo(tall.plane.h,normal.plane.h);closeTo(tall.tile.w,normal.tile.w,.1);closeTo(tall.tile.h,normal.tile.h,.1);
   const veryTall=await resize(page,390,844);contained(veryTall);closeTo(veryTall.table.h,tall.table.h,.1);closeTo(veryTall.plane.h,tall.plane.h,.1);
   const landscape=await resize(page,844,390);contained(landscape);closeTo(landscape.game.h,390,.6);closeTo(landscape.game.y,0,.6);
   const tablet=await resize(page,768,1024);contained(tablet);closeTo(tablet.game.h,1024,.6);
   const returned=await resize(page,390,660);contained(returned);closeTo(returned.table.h,normal.table.h,.1);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});

test('offline uses the same compact portrait play area without moving or shrinking the tiles',async()=>{
 for(const edition of ['blacklist','classic','plus']){
  const plus=edition==='plus',context=await browser.newContext({viewport:{width:390,height:660}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+(plus?'plus/play.html':'?layoutTest=dense&edition='+edition));
   await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
   if(plus)await page.evaluate(()=>{clearTimeout(restartTimer);stopClock();closeDialog();S.phase='turn';S.turn=0;document.body.classList.remove('plus-booting');render()});
   const normal=await measure(page);contained(normal);
   const tall=await resize(page,390,776);contained(tall);closeTo(tall.table.h,normal.table.h);closeTo(tall.plane.h,normal.plane.h);
   closeTo(tall.tile.w,normal.tile.w,.1);closeTo(tall.tile.h,normal.tile.h,.1);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});
