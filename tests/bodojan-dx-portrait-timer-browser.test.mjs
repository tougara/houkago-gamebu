import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const d=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(d)}catch{res.writeHead(404);res.end('Not found')}});
test('DX portrait 300+20 timer is readable with and without decision actions',async()=>{
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const p=await browser.newPage({viewport:{width:844,height:390},reducedMotion:'reduce'});
 await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/');await p.locator('#home-start').click();await p.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
 const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
 await f.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();S.phase='turn';S.turn=0;S.pending=null;S.dealStep=11;S.limit=300;S.declare=false;tsumoSkipped=true;reachSkipped=true;document.body.classList.remove('plus-booting');$('round-banner').classList.add('hide');S.players.forEach((p,i)=>{p.river=Array.from({length:15},(_,j)=>({t:(i*7+j)%34,called:false,reach:j===8}));});render();});

 for(const [w,h] of [[320,450],[360,640],[390,660],[390,868],[414,896],[768,1024]]){
  await p.setViewportSize({width:w,height:h});await f.waitForTimeout(120);
  const check=await f.evaluate(()=>{
   const r=s=>document.querySelector(s).getBoundingClientRect().toJSON(),out=[];
   for(const decision of [false,true])for(const [base,reserve,extra] of [[300,20,false],[1,20,false],[0,5,true]]){
    S.phase=decision?'decision':'turn';S.pending=decision?{kind:'pon'}:null;paintDecision();const c=$('boardclock');c.classList.remove('hide');c.classList.toggle('reserve-active',extra);c.classList.toggle('reserve-urgent',extra&&reserve<=5);c.querySelector('b').textContent=base;$('reserveclock').textContent=reserve;
    const clock=r('#boardclock'),main=r('#boardclock>b'),reserved=r('#boardclock>.reserve-time'),choice=r('#decision'),hud=r('#table-hud');
    out.push({decision,base,reserve,main:getComputedStyle(c.querySelector('b')).fontSize,reserveSize:getComputedStyle(c.querySelector('.reserve-time')).fontSize,clear:main.left>=clock.left-1&&main.right<=reserved.left&&reserved.right<=clock.right+1&&(!decision||choice.right<=clock.left+1),inside:clock.left>=hud.left-1&&clock.right<=hud.right+1&&main.bottom<=hud.bottom+2&&reserved.bottom<=hud.bottom+2});
   }return out;
  });
  assert(check.every(x=>x.clear&&x.inside),JSON.stringify({w,h,check}));
 }
}finally{await browser.close();await new Promise(r=>server.close(r))}
});
