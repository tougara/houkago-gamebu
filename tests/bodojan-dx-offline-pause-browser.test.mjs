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

test('DX hosted offline pause preserves reserve, CPU delay and decisions across nested dialogs; audio CV names fit',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const p=await browser.newPage({viewport:{width:648,height:277},reducedMotion:'reduce'});
  await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/?v=132');await p.locator('#home-start').click();await p.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
  const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{serial++;cancelScheduledStep();stopClock();closeDialog();S.phase='turn';S.turn=0;S.pending=null;S.dealStep=11;S.limit=30;S.declare=false;tsumoSkipped=true;reachSkipped=true;document.body.classList.remove('plus-booting');render();clockRun.start=Date.now()-31200;});
  const clock=()=>f.evaluate(()=>({parts:clockParts(),key:clockRun?.key,seen:clockRun?[...clockRun.seen]:[],reserveMs,paused:matchPauseAt!==null}));
  await f.locator('header button[onclick="openGameSettings()"]').click();
  const frozen=await clock();assert.equal(frozen.paused,true);assert(frozen.parts.extra&&frozen.parts.reserve>=18);
  await f.locator('.settings-reference button').filter({hasText:'役一覧'}).click();
  assert.equal(await f.locator('#panel').getAttribute('data-view'),'plus-reference');
  await f.waitForTimeout(1200);assert.deepEqual(await clock(),frozen);
  await f.evaluate(()=>closePlusReference());assert.equal(await f.locator('#panel').getAttribute('data-view'),'game-settings');
  await f.locator('.settings-reference button').filter({hasText:'音量設定'}).click();
  await f.locator('#panel .bodo-cv-open').waitFor();
  for(const [width,height] of [[568,245],[648,277],[780,333],[844,390],[1024,768],[390,660]]){
   await p.setViewportSize({width,height});
   const names=await f.evaluate(async()=>{
    const root=$('panel').querySelector('.plus-cv-setting'),select=root.querySelector('select'),out=[];
    for(const value of [...select.options].map(o=>o.value)){
      select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const n=root.querySelector('.bodo-cv-name'),b=root.querySelector('.bodo-cv-open'),r=n.getBoundingClientRect(),br=b.getBoundingClientRect();
      const range=document.createRange();range.selectNodeContents(n);const text=range.getBoundingClientRect();
      out.push({name:n.textContent,clear:r.left>=br.left-1&&text.right<=br.right+1&&r.right<=br.right+1});
    }return out;
   });
   assert(names.length===5&&names.every(n=>n.clear),JSON.stringify({width,height,names}));
  }
  assert.deepEqual(await clock(),frozen);
  await f.locator('.plus-audio-head button').click();await f.locator('.compact-subhead button').click();
  assert.equal((await clock()).paused,false);assert((await clock()).parts.reserve>=frozen.parts.reserve-1);await f.waitForTimeout(1150);assert((await clock()).parts.reserve<frozen.parts.reserve);
  // Real CPU step waits while the user opens a visible role-list control.
  await f.evaluate(()=>{stopClock();S.phase='turn';S.turn=1;S.pending=null;render();schedule(cpuStep,900);});
  await f.locator('header button[onclick="showRoles()"]').click();
  const cpuSnap=()=>f.evaluate(()=>JSON.stringify({phase:S.phase,turn:S.turn,wall:S.deck.length,hands:S.players.map(p=>p.hand),rivers:S.players.map(p=>p.river)}));
  const before=await cpuSnap();await f.waitForTimeout(1300);assert.equal(await cpuSnap(),before);
  await f.evaluate(()=>closePlusReference());await f.waitForTimeout(1100);assert.notEqual(await cpuSnap(),before);
  // Decision timeout stays unspent across role-detail and reference panels.
  await f.evaluate(()=>{serial++;cancelScheduledStep();stopClock();S.phase='decision';S.turn=1;S.pending={kind:'pon',pons:[0]};S.limit=30;reserveMs=20000;render();clockRun.start=Date.now()-44500;openDialog('<button onclick="closeDialog()">戻る</button>','role-detail')});
  const decision=await clock();assert(decision.parts.extra&&decision.parts.reserve>0);
  await f.waitForTimeout(800);assert.deepEqual(await clock(),decision);
  await f.locator('#panel button').click();assert.equal((await clock()).paused,false);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
