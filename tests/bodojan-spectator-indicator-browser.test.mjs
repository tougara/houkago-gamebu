import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const root=process.env.BODO_SPECTATOR_REPO_ROOT||resolve(fileURLToPath(new URL('../',import.meta.url)));
const adapters=process.env.BODO_SPECTATOR_ADAPTER_ROOT||root;
const {chromium}=createRequire(import.meta.url)('playwright');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
const members=[{id:'p0',name:'ホスト',connected:true},{id:'p1',name:'ゲスト',connected:true}],spectators=[{id:'o0',name:'観戦者<&>',connected:true,spectator:true}];
const dimensions=[[320,450],[390,660],[640,245],[844,390],[768,1024],[1366,768]];
const modes=[
 ['classic','bodojan','bodojan-engine.js','Bodojan','bodojan','?online=1&room=1234&edition=classic','.online-status','.bodo-lobby-section-label small','.bodo-lobby-player'],
 ['blacklist','bodojan','bodojan-engine.js','Bodojan','bodojan','?online=1&room=1234&edition=blacklist','.online-status','.bodo-lobby-section-label small','.bodo-lobby-player'],
 ['plus8','bodojan-plus','bodojan-plus-engine.js','BodojanPlus','bodojanPlus','plus/play.html?online=1&room=1234','.plus-online-status','.plus-lobby-section-label small','.plus-lobby-player'],
 ['plus11','bodojan-dx','bodojan-dx-engine.js','BodojanDX','bodojanDX','dx/play.html?online=1&room=1234','.plus-online-status','.plus-lobby-section-label small','.plus-lobby-player']
];
const adapterPaths=new Set(['/games/bodojan/online-mode.js','/games/bodojan/plus/online.js','/games/bodojan/dx/online.js']);
test('active online player sees spectator presence in setup and live game without adding a seat or altering hands/board layout',async()=>{
 const server=createServer(async(req,res)=>{
  const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const r=adapterPaths.has(p)?adapters:root;
  let file=resolve(r,'.'+p);if(!file.startsWith(r+sep))return res.writeHead(403).end();
  if(p.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
 try{
  for(const [mode,id,file,suffix,prefix,url,statusSelector,rosterLabel,rosterCards] of modes){
   const mod=await import(pathToFileURL(resolve(root,'worker/src',file)).href),g=mod['create'+suffix](members,'p0',Date.now());
   const view=mod[prefix+'View'],action=mod[prefix+'Action'],advance=mod['advance'+suffix];
   const ctx=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'});
   try{
    await ctx.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){window.sent.push(JSON.parse(s))}close(){this.readyState=3}}window.WebSocket=FakeSocket});
    await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/'+url);
    await page.waitForFunction(()=>!!window.testSocket?.onmessage);
    const feed=async(s=[],cvOnly=false)=>page.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify(r)}),{type:'room',cvOnly,room:{code:'1234',gameId:id,phase:'bodojan',hostId:'p0',members,spectators:s,bodojan:view(g,'p0',Date.now())}});
    const status=page.locator(statusSelector),label=page.locator(rosterLabel).first();
    await feed();await label.waitFor();assert.equal(await page.locator(rosterCards).count(),4,mode);assert(!((await label.innerText()).includes('神視点')),mode);
    await feed(spectators,true);assert.match(await label.innerText(),/神視点1人観戦中/,mode);assert.match(await label.getAttribute('title'),/観戦者<&>/,mode);assert.equal(await page.locator(rosterCards).count(),4,mode);
    await feed([{...spectators[0],connected:false}],true);assert.match(await label.innerText(),/接続待ち/,mode);
    await feed([],true);assert(!((await label.innerText()).includes('神視点')),mode);
    assert(action(g,'p0',{action:'begin',stamp:g.stamp},Date.now()),mode);await feed();
    assert(advance(g,g.deadline),mode);await feed();
    const before=await page.evaluate(()=>({hands:S.players.map(p=>p.hand||p.h),count:S.players.length,turn:S.turn}));
    assert.equal(before.count,4,mode);
    for(const [width,height] of dimensions){
     await page.setViewportSize({width,height});await page.waitForTimeout(30);
     const geom=()=>page.evaluate(sel=>{const e=document.querySelector(sel),r=e.getBoundingClientRect(),tile=document.querySelector('#plane'),t=tile?.getBoundingClientRect(),header=document.querySelector('#game>header')?.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,board:t&&[t.x,t.y,t.width,t.height],header:header&&[header.x,header.y,header.width,header.height]}},statusSelector);
     const absent=await geom();await feed(spectators,true);
     assert.equal(await status.textContent(),'神視点1人',mode);assert.match(await status.getAttribute('aria-label'),/神視点1人観戦中/,mode);
     assert.match(await status.getAttribute('title'),/観戦者<&>/,mode);
     const present=await geom();
     assert(present.left>=-1&&present.right<=width+1&&present.top>=-1&&present.bottom<=height+1,JSON.stringify({mode,width,height,present}));
     assert.deepEqual(present.board,absent.board,JSON.stringify({mode,width,height,absent,present}));
     assert.deepEqual(await page.evaluate(()=>({hands:S.players.map(p=>p.hand||p.h),count:S.players.length,turn:S.turn})),before,mode);
     await feed([],true);assert.equal(await status.textContent(),'オンライン',mode);
    }
    assert.deepEqual(errors,[],mode);
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await new Promise(r=>server.close(r))}
});
