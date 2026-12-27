import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
let server,browser,base;
before(async()=>{server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),f=resolve(root,'.'+p);if(!f.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))f=resolve(f,'index.html');try{const data=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(data)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})})});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const fixture=(plus,phase='turn')=>{
 const members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'P'+i,connected:true})),[create,action,view,advance]=plus?[createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus]:[createBodojan,bodojanAction,bodojanView,advanceBodojan],g=create(members,'p0',Date.now());
 const room=()=>({type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',Date.now())}});
 const setup=room();assert(action(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));
 if(phase==='turn'){advance(g,g.deadline);g.turn=0;g.phaseStart=Date.now();g.deadline=g.phaseStart+50000}
 return {setup,current:room(),g,room,advance}
};
async function connect(ctx,page,edition,online){
 const plus=edition==='plus';
 await ctx.addInitScript(({edition,online})=>{if(edition==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');localStorage.setItem('bodojan.audio',JSON.stringify({cv:'yudai',enabled:true,bgmEnabled:false,master:55,voice:100}));if(online){sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class WS{static OPEN=1;constructor(){this.readyState=1;window.auditSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=WS}},{edition,online});
 await page.goto(base+(plus?'plus/play.html':'')+(online?'?online=1&room=ABCD2345':plus?'?cpu=1':'?layoutTest=clock&edition='+edition));
 if(online)await page.waitForFunction(()=>!!window.auditSocket?.onmessage);
 else await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
}
test('normal timer stays ordinary, reserve 5 seconds alerts in all six modes; title stays unchanged during play',async()=>{
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true]){
  const plus=edition==='plus',ctx=await browser.newContext({viewport:{width:393,height:665}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await connect(ctx,page,edition,online);
   if(online){const f=fixture(plus);await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),f.current)}
   else if(plus)await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=0;render()});
   await page.addStyleTag({content:'#boardclock, #boardclock * {transition:none!important;animation:none!important}'});
   const r=await page.evaluate(plus=>{
    S.phase='turn';S.turn=0;const e=$('boardclock'),b=e.querySelector('b');clockRun={start:Date.now()-26050,limit:30000,reserve:20000,seen:new Set()};if(!plus)clockText='4秒';showBoardClock();const normal=[e.classList.contains('urgent'),e.classList.contains('reserve-urgent'),getComputedStyle(b).color];
    clockRun.start=Date.now()-46050;showBoardClock();const extra=[e.classList.contains('urgent'),e.classList.contains('reserve-urgent'),getComputedStyle($('reserveclock')).color];return {normal,extra,title:document.querySelector('[data-game-title]').textContent}
   },plus);
   assert.deepEqual(r.normal.slice(0,2),[false,false]);assert.deepEqual(r.extra.slice(0,2),[false,true]);assert.notEqual(r.normal[2],'rgb(255, 83, 83)');assert.equal(r.extra[2],'rgb(255, 83, 83)');
   await page.evaluate(()=>{const e=document.querySelector('[data-game-title]');e.click();e.click()});
   assert.equal(await page.locator('[data-game-title]').first().textContent(),r.title);assert.deepEqual(errors,[]);
   console.log(edition,online?'online':'CPU','timer/title OK')
  }finally{await ctx.close()}
 }
});
test('Plus dora slot uses one 800ms SE and preserves decoded final image; CPU/online draw pulse does not alter timing',async()=>{
 for(const online of [false,true]){
  const ctx=await browser.newContext({viewport:{width:393,height:665}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await connect(ctx,page,'plus',online);
   await page.waitForFunction(()=>!!window.BodojanSE?.getCVBank);
   await page.evaluate(()=>{window.hits=[];const play=audio.play.bind(audio);audio.play=(id,...a)=>{window.hits.push(id);return play(id,...a)}});
   if(online){const f=fixture(true,'opening');await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),f.setup);await page.waitForTimeout(300);f.current.room.bodojan.phaseStart=f.current.room.bodojan.serverNow=Date.now();f.current.room.bodojan.deadline=f.current.room.bodojan.phaseStart+4000;await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),f.current)}
   else await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='dealing';S.dealStep=0;render();dealNext()});
   try{await page.waitForFunction(()=>!!document.querySelector('#dora-hud .dora-track'),{},{timeout:6000})}catch(e){console.log('DORA FAIL',online,errors,await page.evaluate(()=>({state:S?.phase,step:S?.dealStep,hits:window.hits,slotKey:plusDoraSlotKey,hidden:$('dora-hud').hidden,markup:$('dora-hud').innerHTML.slice(0,180)})));throw e}
   await page.evaluate(()=>window.finalDoraImage=document.querySelector('#dora-hud .dora-window> .dora-art img'));
   await page.waitForFunction(()=>!document.querySelector('#dora-hud .dora-track'));
   assert.equal(await page.evaluate(()=>window.finalDoraImage===document.querySelector('#dora-hud .dora-window> .dora-art img')),true);
   assert.equal(await page.evaluate(()=>window.hits.filter(x=>x==='dora-slot').length),1);
   if(!online){await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();S.phase='draw';S.turn=0;S.deck=[0,1,2,3];step()});assert.equal(await page.locator('#handrow .handtile.drawn.drawpulse').count(),1)}
   // Worker-backed first draw follows a normal no-call discard.
   if(online){
    const f=fixture(true);f.g.turn=0;f.g.phase='draw';f.g.wall=[0,1,2,3];f.g.players[0].drawn=null;f.g.players[0].hand=[0,2,4,7,9,11,14];f.g.serial+=1;f.g.stamp+=20;f.g.phaseStart=Date.now();f.g.deadline=f.g.phaseStart+350;
    const draw=f.room();f.advance(f.g,f.g.deadline);const next=f.room();
    await page.evaluate(({draw,next})=>{window.auditSocket.onmessage({data:JSON.stringify(draw)});window.auditSocket.onmessage({data:JSON.stringify(next)});window.auditSocket.onmessage({data:JSON.stringify(next)})},{draw,next});
    assert.equal(await page.locator('#handrow .handtile.drawn.drawpulse').count(),1)
   }
   assert.deepEqual(errors,[]);console.log(online?'online':'CPU','dora stable, draw pulse OK')
  }finally{await ctx.close()}
 }
});
test('three-digit clock and wrapped candidate names fit every representative viewport',async()=>{
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true]){
  const plus=edition==='plus',ctx=await browser.newContext({viewport:{width:390,height:776}}),page=await ctx.newPage();
  try{
   await connect(ctx,page,edition,online);
   if(online){const f=fixture(plus);await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),f.current)}
   else if(plus)await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=0;render()});
   for(const [width,height] of [[320,450],[390,776],[640,245],[844,390],[768,1024],[1366,768]]){
    await page.setViewportSize({width,height});
    // Measure actual DOM text ink, not just the flex items' boxes:
    // a shrunken flex child can have narrower bounds than its digits.
    const result=await page.evaluate(()=>{
     const clock=document.querySelector('#boardclock'),base=clock.querySelector('b'),reserve=clock.querySelector('.reserve-time'),extra=reserve.querySelector('strong');
     clock.classList.remove('hide','urgent','reserve-active','reserve-urgent');
     base.textContent='300';extra.textContent='20';
     const textRect=x=>{const range=document.createRange();range.selectNodeContents(x);return range.getBoundingClientRect()};
     const rect=x=>x.getBoundingClientRect();
     const b=textRect(base),r=textRect(reserve),c=rect(clock);
     const root=document.querySelector('#role-candidates');
     root.innerHTML='<div class="candidate-head">役候補<small>タップで詳細</small></div><div class="candidate-list">'+['ニショクドウジュン','ショウサンゲン','イーペーコー'].map((n,i)=>'<button class="candidate"><span class="candidate-name">'+n+'</span><span class="candidate-detail">あと3枚<strong>4,000点</strong></span></button>').join('')+'</div>';
     const rows=[...root.querySelectorAll('.candidate')].map(x=>{const row=rect(x),name=textRect(x.querySelector('.candidate-name'));return {top:row.top,bottom:row.bottom,nameBottom:name.bottom,nameTop:name.top}});
     return {timer:{baseRight:b.right,reserveLeft:r.left,left:b.left,right:r.right,clockLeft:c.left,clockRight:c.right},rows};
    });
    const t=result.timer;
    assert.ok(t.baseRight<=t.reserveLeft+1&&t.left>=t.clockLeft-1&&t.right<=t.clockRight+1,JSON.stringify({edition,online,width,height,t}));
    for(let i=0;i<result.rows.length;i++){const a=result.rows[i];assert.ok(a.nameBottom<=a.bottom+1&&a.nameTop>=a.top-1,JSON.stringify({edition,online,width,height,a}));if(i)assert.ok(a.top>=result.rows[i-1].bottom-1)}
   }
  }finally{await ctx.close()}
 }
});
