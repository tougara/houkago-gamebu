import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojanDX,bodojanDXAction,bodojanDXView,advanceBodojanDX} from '../worker/src/bodojan-dx-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
const members=[{id:'p0',name:'ホスト',connected:true},{id:'p1',name:'ゲスト',connected:true}],token='a'.repeat(64);
async function assertCallVoice(page,id,cv='ichika',count=1){
 await page.waitForFunction(({id,cv,count})=>window.dxCallLog?.filter(x=>x.id===id&&x.cv===cv&&x.accepted&&x.dxCall).length>=count,{id,cv,count});
 await page.waitForFunction(async({id,cv})=>{
  const se=window.BodojanSE,src=se.voiceSource,bank=se.getCVBank(cv);if(!src)return false;
  const ids=id==='kan'?['kan','kan2']:[id];const buffers=await Promise.all(ids.filter(x=>bank.urls.has(x)).map(x=>bank.load(x,se.player.context)));
  return buffers.some(b=>b&&b===src.buffer);
 },{id,cv},{timeout:5000});
}
test('11-tile Plus uses authoritative DX room settings, physical tiles, live online timer, reconnection, result/rematch/exit',async()=>{
 let browser,server;
 const now=Date.now(),g=createBodojanDX(members,'p0',now);
 const errors=[],sent={p0:0,p1:0},pages={};
 const room=id=>({code:'1234',gameId:'bodojan-dx',phase:'bodojan',hostId:'p0',members,bodojan:bodojanDXView(g,id,Date.now())});
 const feed=async(id,r=room(id))=>pages[id].evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),r);
 const sync=async()=>{for(const id of Object.keys(pages))await feed(id)};
 const flush=async(id)=>{const a=await pages[id].evaluate(n=>window.sent.slice(n),sent[id]);sent[id]+=a.length;for(const msg of a){assert(bodojanDXAction(g,id,msg,Date.now()),JSON.stringify(msg));}return a};
 try{
  server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p==='/online/'){res.writeHead(200,{'content-type':'text/html'}).end('<p>lobby</p>');return}if(p.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
  for(const id of ['p0','p1']){
   const ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'});
   await ctx.addInitScript(({id,token})=>{localStorage.setItem('bodojan.audio',JSON.stringify({cv:id==='p0'?'ichika':'kiho',bgmEnabled:false,enabled:true,master:55,voice:100}));if(!sessionStorage.getItem('fixture-installed')){sessionStorage.setItem('fixture-installed','1');sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id,token}));}
    window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){window.sent.push(JSON.parse(s))}close(){this.readyState=3}}window.WebSocket=FakeSocket;
   },{id,token});
   await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())&&!/\/voices\/plus\/[^/]+\/(chi|kan2?|pon)\.m4a/.test(r.request().url())?r.abort():r.continue());
   const p=pages[id]=await ctx.newPage();p.on('pageerror',e=>errors.push(id+': '+e.message));
   await p.goto(base+'/games/bodojan/dx/play.html?online=1&v=132&room=1234');await p.waitForFunction(()=>!!window.testSocket?.onmessage);await feed(id);await p.locator('#plus-setup-settings').waitFor();await p.waitForFunction(()=>!!window.BodojanSE?.getCVBank);
   await p.evaluate(()=>{const a=BodojanSE,old=a.playVoice.bind(a);window.dxCallLog=[];a.playVoice=(id,preview,cv,done,opts)=>{const accepted=old(id,preview,cv,done,opts);if(['chi','kan','pon'].includes(id))window.dxCallLog.push({id,cv,accepted,dxCall:opts?.dxCall===true||id==='pon'});return accepted}});
   assert.equal(await p.locator('[data-plus-avatar]').count(),1);assert.equal(await p.locator('[data-plus-avatar]').getAttribute('data-plus-avatar'),id);
   for(const [width,height] of [[390,720],[568,245],[844,390],[1024,768]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(30);
    const check=await p.evaluate(()=>{const panel=$('panel'),footer=panel.querySelector('.plus-lobby-footer'),r=footer.getBoundingClientRect(),btn=panel.querySelector('#plus-lobby-exit').getBoundingClientRect();return {clear:r.bottom<=innerHeight+1&&btn.bottom<=r.bottom+1,wide:panel.scrollWidth<=panel.clientWidth+2}});
    assert(check.clear&&check.wide,JSON.stringify({width,height,id,check}));
   }
   await p.setViewportSize({width:390,height:720});
   await p.locator('#plus-setup-settings').click();
   if(id==='p0'){assert.equal(await p.locator('[data-plus-pick]').count(),10);await p.locator('[data-plus-pick]').first().click();assert.equal(await p.locator('.plus-picker-slot').count(),10);assert.equal(await p.locator('.plus-picker-char').count(),18);
    for(const [width,height] of [[390,720],[568,245],[844,390],[1024,768]]){
     await p.setViewportSize({width,height});await p.waitForTimeout(30);
     const check=await p.evaluate(()=>{const el=$('panel'),slots=[...el.querySelectorAll('.plus-picker-slot')],grid=el.querySelector('.plus-picker-slots');return {inside:slots.every(s=>{const a=s.getBoundingClientRect(),b=grid.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1}),wide:el.scrollWidth<=el.clientWidth+2}});
     assert(check.inside&&check.wide,JSON.stringify({width,height,check}));
    }
    await p.setViewportSize({width:390,height:720});await p.locator('#plus-picker-done').click();await p.locator('#plus-seats').selectOption('2');await p.locator('#plus-length').selectOption('0');await p.locator('#plus-apply').click();await flush(id);await feed(id);await flush(id);await feed(id);assert.equal(g.settings.seats,2);assert.equal(g.settings.length,0);}
   else{assert.equal(await p.locator('#plus-apply').count(),0);assert.equal(await p.locator('#plus-seats').count(),0);assert.equal(await p.locator('.plus-online-tile-card').count(),10);await p.locator('#plus-detail-back').click();await flush(id);}
   assert.equal(await p.locator('#plus-begin').count(),id==='p0'?1:0);
  }
  await sync();
  const host=pages.p0,guest=pages.p1;
  await host.locator('#plus-begin').click();for(let j=0;j<4&&g.phase==='setup';j++){await flush('p0');await sync();}
  assert.equal(g.phase,'opening');assert.equal(g.players.length,2);assert.equal(g.wall.length,101);
  await sync();
  // The new renderer must not share any opponent's physical concealed tiles.
  for(const id of ['p0','p1']){const p=pages[id];const info=await p.evaluate(()=>({hand:S.players[0].hand,others:S.players.slice(1).map(q=>q.hand),ind:S.doraIndicator,types:activeTileTypes,picks:picks.length,mode:plusOnlinePage}));assert([10,11].includes(info.hand.length));assert(info.others.every(q=>q.every(t=>t===null)));assert.equal(info.types,34);assert.equal(info.picks,10);assert.equal(info.ind,g.doraIndicator);assert.equal(info.mode,true);}
  assert(advanceBodojanDX(g,g.deadline));g.turn=g.dealer=0;g.hadCall=true;g.phaseStart=Date.now();g.deadline=g.phaseStart+50000;
  // New-client match: actual peer response is sent through the authoritative worker.
  assert.equal(g.scoreRules,14);assert.equal(g.dxRules,2);
  // Server-provided own river and wind determine the same alert as CPU mode.
  g.players[1].hand=[0,1,2,9,10,11,18,19,31,31];g.players[1].drawn=null;g.players[1].river=[{t:20,called:false}];
  await sync();
  await guest.locator('#tenpai-badge.furiten').waitFor();
  assert.equal(await guest.locator('#tenpai-badge').innerText(),'フリテン');
  await guest.locator('#tenpai-badge').click();
  assert.match(await guest.locator('.dx-assist-furiten').innerText(),/自分が捨てた待ち牌/);
  assert.match(await guest.locator('.dx-assist-winds').innerText(),/場風：東/);
  assert.match(await guest.locator('.dx-assist-winds').innerText(),/自風：南/);
  assert.equal(await guest.evaluate(()=>matchPauseAt),null);
  await guest.locator('#panel button.gold').click();
  g.players[1].river=[];
  g.players[0].hand=[0,2,6,8,9,12,15,18,23,27,4];g.players[0].drawn=4;
  g.players[1].hand=[1,2,3,5,6,11,14,16,19,31];g.players[1].drawn=null;
  await sync();await host.evaluate(()=>humanDiscard(10));await flush('p0');
  assert.equal(g.phase,'resolve');assert(advanceBodojanDX(g,g.deadline));await sync();
  assert.equal(g.phase,'pon');await guest.locator('#decision [data-act="call-kind:chi"]').click();await guest.locator('#decision [data-act="call-option:0"]').click();await flush('p1');
  assert.equal(g.phase,'call');assert.equal(g.turn,1);assert.deepEqual(g.players[1].meldKinds,['chi']);await sync();for(const p of Object.values(pages))await assertCallVoice(p,'chi','kiho');
  for(const id of ['p0','p1'])assert.equal(await pages[id].evaluate(()=>S.players.some(q=>q.meldKinds.includes('chi'))),true);
  // Force a fresh legal concealed-kan decision; both browser views must receive 4 physical tiles and 2 indicators.
  g.turn=0;g.phase='turn';g.stamp++;g.phaseStart=Date.now();g.deadline=g.phaseStart+50000;g.players[0].hand=[0,0,0,4,6,9,11,15,19,31,0];g.players[0].drawn=0;
  await sync();await host.locator('#decision [data-act="call-option:0"]').click();await flush('p0');
  assert.equal(g.phase,'call');assert.equal(g.kanCount,1);assert.equal(g.players[0].melds[0].length,4);await sync();for(const p of Object.values(pages))await assertCallVoice(p,'kan','ichika');
  for(const id of ['p0','p1']){assert.equal(await pages[id].evaluate(()=>S.doras.length),2);assert.equal(await pages[id].evaluate(()=>S.players.some(q=>q.meldKinds.includes('ankan')&&q.melds[0].length===4)),true);}
  // Reset fixture to isolated normal red-dora result example.
  g.turn=0;g.phase='turn';g.stamp++;g.phaseStart=Date.now();g.deadline=g.phaseStart+50000;g.kanCount=0;g.doras=[g.dora];g.doraIndicators=[g.doraIndicator];g.uraDoras=[g.uraDora];g.uraIndicators=[g.uraIndicator];g.lastCall=null;g.last=null;
  for(const q of g.players){q.melds=[];q.meldKinds=[];q.meldSources=[];q.meldCalled=[];q.rinshan=false;}
  // Deterministic legal 11-tile tsumo, physical red-five and honor pair.
  g.players[0].hand=[0,1,2,3,34,5,9,10,11,27,27];g.players[0].drawn=27;
  await sync();await host.locator('#decision [data-act="tsumo"]').waitFor();
  // Online menu must never freeze the server's clock.
  await host.locator('header button[onclick="openGameSettings()"]').click();
  assert.equal(await host.evaluate(()=>matchPauseAt),null);
  const one=await host.evaluate(()=>clockParts().base);await host.waitForTimeout(1150);const two=await host.evaluate(()=>clockParts().base);assert(two<one);
  await host.locator('#series-online-back').click();
  await host.locator('#decision [data-act="tsumo"]').click();await flush('p0');assert.equal(g.phase,'result');assert(g.results[0].roles.some(r=>r[0]==='赤ドラ×1'));
  await sync();
  for(const id of ['p0','p1']){const p=pages[id];await p.evaluate(()=>showResult());assert.match(await p.locator('#panel').innerText(),/赤ドラ/);assert.match(await p.locator('#panel').innerText(),/翻/);assert.equal(await p.evaluate(()=>S.results[0].groups.flat().includes(34)),true);await p.evaluate(()=>{startRound(0);if(S.phase!=='result')throw Error('unexpected CPU match');showPlusFinalResult()});await p.locator('#rematch').waitFor();}
  // On reload, the same authorization and exact server result resume.
  await guest.reload();sent.p1=0;await guest.waitForFunction(()=>!!window.testSocket?.onmessage);await feed('p1');await guest.waitForFunction(()=>S?.phase==='result');await guest.evaluate(()=>showPlusFinalResult());assert.equal(await guest.locator('#rematch').isEnabled(),false);
  g.resultReadyAt=Date.now()-1;await sync();await host.locator('#rematch').click();await flush('p0');assert.equal(g.phase,'opening');await sync();
  // Two-way navigation and no stale result/CPU fallback.
  await guest.evaluate(()=>openGameSettings());await guest.locator('#series-online-leave').click();
  await guest.route('**/api/rooms/1234/exit',async r=>{assert.equal(r.request().postDataJSON().mode,'leave');await r.fulfill({json:{ok:true},headers:{'access-control-allow-origin':'*'}})});
  await guest.locator('#series-exit-yes').click();await guest.waitForURL(u=>u.pathname==='/online/');assert.equal(new URL(guest.url()).searchParams.get('game'),'bodojan-dx');assert.equal(await guest.evaluate(()=>sessionStorage.getItem('houkago-online-session-v1')),null);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}
});
