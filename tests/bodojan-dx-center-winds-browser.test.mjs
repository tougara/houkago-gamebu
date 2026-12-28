import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('Not Found')}});
const sizes=[[320,450],[390,660],[430,932],[640,245],[844,300],[844,390],[768,1024],[1024,768],[1366,768],[1920,940]];
const raf=f=>f.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
test('DX wind corners use existing seat/round winds and fit the projected center window across sizes',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/');
  await p.locator('#home-start').click();await p.waitForSelector('#plus-match-frame');
  const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{clearTimeout(restartTimer);window.orig={players:S.players,n:S.n};S.phase='turn';S.turn=0;S.pending=null;S.dealStep=11;S.declare=false;closeDialog();tsumoSkipped=reachSkipped=true;document.body.classList.remove('plus-booting');$('round-banner').classList.add('hide');render()});
  const metrics=[];
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height});await raf(f);
   for(const n of [2,3,4]){
    await f.evaluate(n=>{S.players=orig.players.slice(0,n);S.n=n;S.dealer=n-1;S.round=0;render();resizeGame(true)},n);await raf(f);
    const m=await f.evaluate(()=>{
     const c=$('center').getBoundingClientRect(),style=getComputedStyle($('center')),left=parseFloat(style.getPropertyValue('--center-slant-l')),right=parseFloat(style.getPropertyValue('--center-slant-r'));
     const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
     const items=[...document.querySelectorAll('#center .dx-wind-mark:not([hidden])')],marks=items.map(e=>({seat:e.dataset.seat,wind:e.dataset.wind,highlight:e.classList.contains('is-round-wind'),rotation:getComputedStyle(e.firstElementChild).transform,font:parseFloat(getComputedStyle(e.firstElementChild).fontSize),rect:e.getBoundingClientRect().toJSON()}));
     const main=[...document.querySelectorAll('#center .center-count,#center #status')].map(e=>e.getBoundingClientRect());
     return {marks,center:c.toJSON(),fit:marks.every(p=>p.rect.left>=c.left+left*(1-(p.rect.top-c.top)/c.height)-1&&p.rect.right<=c.right-right*(1-(p.rect.top-c.top)/c.height)+1&&p.rect.top>=c.top&&p.rect.bottom<=c.bottom&&p.rect.width>=10&&p.font>=9),clear:marks.every(m=>main.every(r=>!overlap(m.rect,r))),pair:marks.every((m,i)=>marks.every((q,j)=>i===j||!overlap(m.rect,q.rect))),expected:Object.fromEntries([['own',0],...['top','left','right'].map((k,i)=>[k,seatPositions()[i]])].filter(([,i])=>i!==null).map(([k,i])=>[k,honorLabels[winds(i).seatWind-27]]))}
    });
    assert.equal(m.marks.length,n);assert.deepEqual(Object.fromEntries(m.marks.map(x=>[x.seat,x.wind])),m.expected);
    assert.equal(m.marks.filter(x=>x.highlight).length,1);assert.equal(m.marks.find(x=>x.highlight).wind,'東');assert(m.fit&&m.clear&&m.pair,JSON.stringify({width,height,n,...m}));
    await f.evaluate(()=>{S.round=S.n;render()});assert.equal(await f.locator('.dx-wind-mark.is-round-wind:not([hidden])').getAttribute('data-wind'),'南');
    metrics.push({width,height,n,size:m.marks[0].rect.width,font:m.marks[0].font,centerWidth:m.center.width});
   }
  }
  assert.deepEqual(errors,[]);console.log(JSON.stringify(metrics))
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
