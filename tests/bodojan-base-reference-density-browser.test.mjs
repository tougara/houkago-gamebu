import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanView,bodojanAction,advanceBodojan} from '../worker/src/bodojan-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const dimensions=[[648,277],[640,245],[844,390],[1366,768],[390,660],[768,1024]];
async function stats(p,sel){
 return p.locator('.reference-scroll').evaluate((el,selector)=>{
  const r=el.getBoundingClientRect(),items=[...el.querySelectorAll(selector)];
  const within=x=>{const b=x.getBoundingClientRect();return b.top>=r.top-1&&b.bottom<=r.bottom+1&&b.left>=r.left-1&&b.right<=r.right+1};
  return {all:items.length,visible:items.filter(within).length,tiles:el.querySelectorAll('.tile').length,scroll:el.scrollHeight-el.clientHeight,overflow:el.scrollWidth-el.clientWidth,document:document.documentElement.scrollWidth-innerWidth,labels:items.flatMap(x=>[...x.querySelectorAll('.inventory-count,.role-title,.inventory-group h3')]).filter(x=>x.scrollWidth>x.clientWidth+2).length,heading:el.querySelector('.role-sheet p')?parseFloat(getComputedStyle(el.querySelector('.role-sheet p')).fontSize):null};
 },sel)
}
async function checkLists(p,w,h,entry){
 const btn=(name)=>p.locator(entry==='home'?'#homeScreen':entry==='online-setup'?'#panel':entry==='game'?'#panel':'#panel').getByRole('button',{name,exact:true});
 const landscape=w>h,short=landscape&&h<=300;
 await btn('牌一覧').click();
 let v=await stats(p,'.inventory-type-card');assert.equal(v.all,15);assert.equal(v.overflow,0);assert.equal(v.document,0);assert.equal(v.labels,0);
 if(short)assert(v.visible===15&&v.scroll===0,JSON.stringify({entry,w,h,v}));
 await p.locator('[data-inventory-mode="all"]').click();v=await stats(p,'.inventory-group');assert.equal(v.tiles,79);assert.equal(v.overflow,0);assert.equal(v.labels,0);
 if(short)assert(v.visible>=(entry==='game'&&h<=260?4:6),JSON.stringify({entry,w,h,v}));
 await p.locator('.reference-scroll').evaluate(el=>el.scrollTop=el.scrollHeight);
 assert(await p.locator('#panel .roles-head button').isVisible());await p.locator('#panel .roles-head button').click();
 await btn('役一覧').click();v=await stats(p,'.role-sheet');assert.equal(v.all,23);assert.equal(v.tiles,207);assert.equal(v.overflow,0);assert.equal(v.labels,0);
 if(w===648)assert(v.visible>=4&&v.heading>=10,JSON.stringify({entry,w,h,v}));
 if(w===844)assert(v.visible>=6,JSON.stringify({entry,w,h,v}));
 if(w===1366)assert(v.visible>=12,JSON.stringify({entry,w,h,v}));
 const panel=await p.locator('#panel').boundingBox();
 const tabs=p.locator('[data-role-points]');await tabs.nth(1).click();assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');assert.deepEqual(await p.locator('#panel').boundingBox(),panel);
 await tabs.first().click();assert.equal(await p.locator('.role-sheet').count(),23);
 await p.locator('.reference-scroll').evaluate(el=>el.scrollTop=el.scrollHeight);
 assert(await p.locator('#panel .roles-head button').isVisible());await p.locator('#panel .roles-head button').click();
}
test('Base/Blacklist references compact in landscape from title, CPU and online; tabs and fixed top stay usable',async()=>{
 for(const edition of ['classic','blacklist'])for(const entry of ['home','cpu','online']){
  const ctx=await browser.newContext({viewport:{width:648,height:277}});
  await ctx.route('**/*',r=>r.request().resourceType()==='media'||/\/(?:game-audio|bgm)\.mjs/.test(r.request().url())?r.abort():r.continue());
  if(edition==='classic')await ctx.addInitScript(()=>sessionStorage.setItem('bodojan.displayEdition','classic'));
  if(entry==='online')await ctx.addInitScript(()=>{
   sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));
   class WS{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(data){window.lastCommand=JSON.parse(data)}close(){}}
   window.WebSocket=WS;
  });
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  try{
   if(entry==='home'){await p.goto(base+'?layoutTest=home&edition='+edition);await p.locator('#homeScreen').waitFor()}
   if(entry==='cpu'){await p.goto(base+'?layoutTest=home&edition='+edition);await p.locator('#homeScreen').waitFor();await p.locator('#homeScreen').getByRole('button',{name:'CPU対戦スタート',exact:true}).click();await p.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn');}
   if(entry==='online'){
    await p.goto(base+'?online=1&room=1234');await p.waitForFunction(()=>!!window.testSocket?.onmessage);
    const members=[{id:'p0',name:'自分',connected:true},{id:'p1',name:'相手',connected:true}],g=createBodojan(members,'p0',Date.now());
    const send=()=>p.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),{type:'room',room:{code:'1234',gameId:'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:bodojanView(g,'p0',Date.now())}});
    await send();await p.locator('.online-lobby').waitFor();await checkLists(p,648,277,'online-setup');
    assert(bodojanAction(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));assert(advanceBodojan(g,g.deadline));
    g.turn=1;g.phase='turn';g.phaseStart=Date.now();g.deadline=Date.now()+300000;await send();
    await p.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn');
   }
   for(const [w,h] of dimensions){
    await p.setViewportSize({width:w,height:h});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    if(entry==='home')await checkLists(p,w,h,'home');
    else{
     await p.locator('#game').getByRole('button',{name:'設定',exact:true}).click();
     await checkLists(p,w,h,'game');
     await p.locator('#panel').getByRole('button',{name:'対局に戻る',exact:true}).click();
    }
   }
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
});
