import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp'};
test('4 titles share reference components; 11-tile role examples stay on one row without changing tile IDs or clipping',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const bytes=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'}).end(bytes)}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  const url='http://127.0.0.1:'+server.address().port+'/games/bodojan/',metrics=[];
  for(const mode of ['classic','blacklist','plus','dx']){
   const base=['classic','blacklist'].includes(mode),p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
   await p.goto(url+(base?'?layoutTest=home&edition='+mode:mode+'/'));assert(await p.evaluate(()=>!!window.BodojanReferenceUI));
   // Shared CPU settings shell retains game-specific values and actions.
   await p.evaluate(base=>base?openMatchSettings():openMatch(),base);
   const settings=base?'#matchSettingsScreen':'#dialog';
   assert.equal(await p.locator(settings).getByRole('heading').textContent(),'CPU対局設定');
   const selects=p.locator(settings+' select');assert.equal(await selects.count(),base?6:9);
   const timer=p.locator(base?'#limit':'#match-limit');await timer.selectOption('60');
   await p.locator(settings).getByRole('button',{name:'設定を完了',exact:true}).click();
   await p.evaluate(base=>base?openMatchSettings():openMatch(),base);
   assert.equal(await timer.inputValue(),'60');
   await p.locator(settings).getByRole('button',{name:'キャンセル',exact:true}).click();

   for(const [w,h] of [[320,450],[390,720],[640,245],[844,390],[768,1024],[1366,768]]){
    await p.setViewportSize({width:w,height:h});
    for(const type of ['roles','inventory']){
     await p.evaluate(({base,type})=>base?(type==='roles'?showRoles():showTileInventory()):openPlusReference(type,type==='roles'?'all':'types'),{base,type});await p.waitForTimeout(60);
     const info=await p.evaluate(({base,type})=>{
      const sc=document.querySelector(base?'.reference-scroll':'.pr-scroll'),r=sc.getBoundingClientRect(),items=[...sc.querySelectorAll(type==='roles'?(base?'.role-sheet':'.pr-card'):'.inventory-type-card')];
      const f=items[0]?.querySelector(base?'.tile':'.pr-tile'),rect=f?.getBoundingClientRect(),first=items[0]?.getBoundingClientRect(),tiles=[...items[0].querySelectorAll(base?'.tile':'.pr-tile')].map(e=>e.getBoundingClientRect()),visible=tiles.every(a=>a.left>=first.left-1&&a.right<=first.right+1&&a.top>=first.top-1&&a.bottom<=first.bottom+1);
      const labels=[...sc.querySelectorAll('.inventory-red-count')].map(e=>e.parentElement.textContent);
      return {total:items.length,width:rect?.width??0,overflow:sc.scrollWidth-sc.clientWidth,visible,labels,firstCardHeight:first?.height??0,exampleCount:tiles.length,rows:new Set(tiles.map(t=>Math.round(t.top))).size}
     },{base,type});
     assert.equal(info.total,type==='roles'?(base?23:mode==='plus'?26:34):(base?15:mode==='plus'?25:34));
     assert(info.overflow<=1&&info.visible,JSON.stringify({mode,w,h,type,info}));
     if(type==='roles'&&w===390){assert(info.width>=(mode==='dx'?24:35),JSON.stringify({mode,info}));if(mode==='dx'){assert.equal(info.exampleCount,11);assert.equal(info.rows,1)}}
     if(type==='inventory'&&!base)assert.deepEqual(info.labels,['4枚赤1','4枚赤1','4枚赤1']);
     metrics.push({mode,w,h,type,width:Math.round(info.width*10)/10,firstCardHeight:Math.round(info.firstCardHeight)});
     await p.evaluate(({base,type})=>base?(type==='roles'?closeHelp():closeTileInventory()):closePlusReference(),{base,type});
    }
   }
   assert.deepEqual(errors,[]);await p.close();
  }
  console.log(JSON.stringify(metrics.filter(m=>m.w===390)));
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
