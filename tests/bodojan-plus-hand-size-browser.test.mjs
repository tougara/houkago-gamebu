import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/plus/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const sizes=[[320,450],[360,501],[390,540],[390,660],[390,720],[390,844],[430,932],[768,1024],[1024,1366],[640,245],[844,390],[1024,768],[1366,768],[1920,940]];
const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
const members=[{id:'p0',name:'あなた',connected:true},{id:'p1',name:'ゲスト',connected:true}];
async function setupPage(online,ctx){
 const page=await ctx.newPage();await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
 if(online){
  await ctx.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=FakeSocket});
  await page.goto(base+'play.html?online=1&room=1234');await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const now=Date.now(),g=createBodojanPlus(members,'p0',now);
  assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,action:'begin'},now+1));assert(advanceBodojanPlus(g,g.deadline));g.turn=g.dealer=0;
  const room={code:'1234',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:bodojanPlusView(g,'p0',Date.now())};
  await page.evaluate(room=>testSocket.onmessage({data:JSON.stringify({type:'room',room})}),room);
  await page.waitForFunction(()=>S?.phase==='turn');
 }else{
  await page.goto(base+'play.html?cpu=1');await page.waitForFunction(()=>!!S);
 }
 await page.evaluate(()=>{serial++;clearTimeout(restartTimer);closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=0;S.dealer=0;S.dora=25;S.limit=300;S.players[1].river=[{t:4},{t:27},{t:22}];S.players[0].river=[{t:14}];tsumoSkipped=reachSkipped=true;render()});
 return page;
}
async function handFixture(page,meldCount,drawn){
 await page.evaluate(({meldCount,drawn})=>{
  const p=S.players[0];S.phase='turn';S.turn=0;S.pending=null;p.hand=[0,1,2,25,11,19,21,22].slice(0,(drawn?8:7)-3*meldCount);
  p.melds=[[26,11,11],[21,21,21]].slice(0,meldCount);p.meldSources=[1,2].slice(0,meldCount);p.drawn=drawn?p.hand.at(-1):null;
  selected=inspectIndex=inspectedTile=-1;waitShown=false;render();
 },{meldCount,drawn});
 await page.evaluate(frames);
}
async function measure(page){
 return page.evaluate(()=>{
  const row=document.querySelector('#handrow'),game=document.querySelector('#game'),r=row.getBoundingClientRect(),rect=g=>g.getBoundingClientRect(),sel='.handtile[data-i]',ts=[...row.querySelectorAll(sel)],tiles=[...row.querySelectorAll('.handtile')];
  const bad=tiles.filter(t=>{let q=rect(t);return q.left<r.left-.6||q.right>r.right+.6||q.bottom>innerHeight+.6||q.top<r.top-8.6}).map(t=>t.dataset.tile);
  const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.7&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.7;
  const boxes=tiles.map(rect),cover=boxes.some((a,i)=>boxes.slice(i+1).some(b=>overlaps(a,b)));
  const others=['#actions','#role-candidates','#self-seat','#table-hud'].map(x=>document.querySelector(x)).filter(x=>x&&x.offsetWidth&&x.offsetHeight).map(rect),overlapUI=boxes.some(a=>others.some(b=>overlaps(a,b)));
  const first=rect(ts[0]);return {width:Number(first.width.toFixed(2)),height:Number(first.height.toFixed(2)),rowWidth:r.width,table:rect(document.querySelector('#table')).height,bad,cover,overlapUI,fit:getComputedStyle(row).getPropertyValue('--fit-tile'),gameHeight:rect(game).height};
 });
}
test('Plus CPU and online use identical tile widths across toolbar heights, tile counts, Pons and device sizes',async()=>{
 const a=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'}),b=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'});
 try{
  const cpu=await setupPage(false,a),online=await setupPage(true,b),rows=[];
  for(const [width,height] of sizes){
   await Promise.all([cpu.setViewportSize({width,height}),online.setViewportSize({width,height})]);await Promise.all([cpu.evaluate(frames),online.evaluate(frames)]);
   let closed;
   for(const [melds,draw] of [[0,true],[0,false],[1,true],[1,false],[2,true],[2,false]]){
    await Promise.all([handFixture(cpu,melds,draw),handFixture(online,melds,draw)]);
    const [x,y]=await Promise.all([measure(cpu),measure(online)]);
    const label=width+'x'+height+' melds='+melds+' drawn='+draw;
    assert.equal(x.width,y.width,label);assert.equal(x.height,y.height,label);
    if(closed===undefined)closed=x.width;else assert.equal(x.width,closed,label+' stable fit');
    for(const m of [x,y]){
     assert.deepEqual(m.bad,[],label+' no clipping');assert(!m.cover,label+' no overlapping tiles');
     assert(!m.overlapUI,label+' other UI stays clear');
    }
   }
   rows.push({width,height,tile:closed});
   if(width===390&&height>=501)assert(closed>=42,'full-width hand on ordinary portrait');
  }
  console.log('Plus sizes and fitted tile widths:',JSON.stringify(rows));
 }finally{await a.close();await b.close()}
});
test('traditional dots and bamboo remain distinct; role categories are gone and the glow runs every four seconds',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'no-preference'});try{
  const p=await setupPage(false,ctx);await handFixture(p,0,true);
  const tile=p.locator('#handrow [data-tile="25"] .art');
  assert.equal(await tile.evaluate(e=>getComputedStyle(e,'::after').animationDuration),'4s');
  await p.locator('header [data-mahjong-toggle]').click();await p.evaluate(()=>{S.players[0].hand=[7,8,9,10,11,14,15,16];S.players[0].drawn=16;render()});await p.evaluate(frames);
  if(process.env.BODO_SCREENSHOTS)await p.screenshot({path:'/tmp/plus-new-motifs.png'});
  await p.locator('header button').filter({hasText:'役一覧'}).click();
  assert(!await p.locator('.pr-level-picker,.pr-role-level').count());assert.equal(await p.locator('.pr-card').count(),26);
  await p.locator('[data-pr-tab="dora"]').click();assert.equal(await p.locator('.pr-card').count(),3);
  await p.locator('[data-pr-tab="all"]').click();assert.equal(await p.locator('.pr-card').count(),26);
  if(process.env.BODO_SCREENSHOTS)await p.screenshot({path:'/tmp/plus-simple-roles.png'});
 }finally{await ctx.close()}
});
