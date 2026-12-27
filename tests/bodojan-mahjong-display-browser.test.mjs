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
const sizes=[[320,450],[390,720],[640,245],[844,390],[768,1024],[1024,768],[1920,940]];
const routeAudio=ctx=>ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
const toggle='header [data-mahjong-toggle]';
const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
async function checkFace(page,traditional=true){
 const result=await page.locator('[data-mahjong-face]').evaluateAll((els,traditional)=>els.map(e=>{const s=getComputedStyle(e);return {kind:e.dataset.mahjongFace,background:s.backgroundImage,color:s.backgroundColor,hidden:[...e.children].filter(c=>c.matches('.plus-artwork,.plus-number,.pr-art,.pr-number')).every(c=>getComputedStyle(c).visibility==='hidden')}}),traditional);
 assert(result.length>0);for(const x of result){assert(x.kind&&x.kind!=='undefined');if(traditional){assert.match(x.background,/data:image\/svg\+xml/);assert(x.hidden);const expected=x.kind.startsWith('m')?'rgb(255, 222, 219)':x.kind.startsWith('p')?'rgb(217, 236, 255)':x.kind.startsWith('s')&&x.kind!=='south'?'rgb(220, 239, 216)':'rgb(255, 248, 232)';assert.equal(x.color,expected,x.kind)}else{assert.equal(x.background,'none');assert(!x.hidden)}}
}
test('all 100 catalog tiles map to 25 normal faces plus red fives; title preference persists into CPU match',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'});await routeAudio(ctx);
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base);await page.locator('#themes').click();await page.locator('.mj-mode-setting button').click();assert.equal(await page.locator('html').getAttribute('data-mahjong-display'),'traditional');
  await page.locator('.pr-head button:not([data-mahjong-toggle])').click();await page.locator('#home-inventory').click();await page.locator('[data-inventory-mode="all"]').click();
  const tokens=await page.locator('.inventory-plus .pr-face').evaluateAll(els=>els.map(e=>e.dataset.mahjongFace));assert.equal(tokens.length,100);assert.equal(new Set(tokens).size,28);
  for(const kind of ['m5r','p5r','s5r'])assert.equal(tokens.filter(x=>x===kind).length,1);
  for(const kind of ['east','south','west','north'])assert.equal(tokens.filter(x=>x===kind).length,4);
  await checkFace(page);
  if(process.env.BODO_SCREENSHOTS)await page.screenshot({path:'/tmp/plus-mahjong-catalog.png'});
  await page.locator('.pr-head button:not([data-mahjong-toggle])').click();await page.locator('#home-start').click();
  await page.frameLocator('#plus-match-frame').locator('#game').waitFor();const child=page.frames().find(f=>f.url().includes('/plus/play.html'));
  assert(child);await child.waitForFunction(()=>S?.phase==='turn');assert.equal(await child.locator('html').getAttribute('data-mahjong-display'),'traditional');
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});
test('in-match switch preserves nodes, selection, clock and state across 7 viewport sizes',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'});await routeAudio(ctx);
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base+'play.html?cpu=1');await page.waitForFunction(()=>!!S);
  // Deterministic visible hand, Pon, river and wait preview; keep the real render path.
  await page.evaluate(()=>{serial++;clearTimeout(restartTimer);closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=0;S.dealer=0;S.dora=25;S.limit=300;S.players[0].hand=[0,1,2,25,21];S.players[0].melds=[[26,11,11]];S.players[0].meldSources=[1];S.players[0].drawn=21;S.players[1].river=[{t:4},{t:27},{t:22}];S.players[0].river=[{t:14}];tsumoSkipped=reachSkipped=true;selected=3;inspectedTile=25;render();waitShown=true;paintWait()});
  const durations=[];
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});await page.evaluate(frames);
   await page.evaluate(()=>{window.oldNodes=[...document.querySelectorAll('#handrow .tile,#plane .river .tile,#dora-hud .plus-dora-art')];window.oldState=JSON.stringify(S);window.oldClock=clockRun;window.oldSelection=selected;window.oldBoxes=oldNodes.map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});});
   const b=page.locator(toggle),box=await b.boundingBox();assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+.5&&box.y+box.height<=height+.5,JSON.stringify({width,height,box}));
   assert(await b.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}));
   await b.click();await checkFace(page);
   assert(await page.evaluate(()=>oldNodes.every(n=>n.isConnected)&&oldState===JSON.stringify(S)&&oldClock===clockRun&&oldSelection===selected&&oldNodes.every((n,i)=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].every((v,j)=>Math.abs(v-oldBoxes[i][j])<.5)})));
   if(process.env.BODO_SCREENSHOTS&&width===390)await page.screenshot({path:'/tmp/plus-mahjong-match.png'});
   await b.click();await checkFace(page,false);
   durations.push(await page.evaluate(()=>{const t=performance.now();MahjongDisplay.toggle();document.querySelector('#handrow').getBoundingClientRect();const d=performance.now()-t;MahjongDisplay.toggle();return d}));
  }
  console.log('Plus switch style/layout ms across 7 sizes:',durations.map(x=>x.toFixed(2)).join(', '));
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});
test('online display selection only changes this client, not the room or messages',async()=>{
 const now=Date.now(),members=[{id:'p0',name:'ホスト',connected:true},{id:'p1',name:'ゲスト',connected:true}],g=createBodojanPlus(members,'p0',now);
 assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,action:'begin'},now+1));assert(advanceBodojanPlus(g,g.deadline));g.turn=g.dealer=0;
 const room={code:'1234',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members};
 const contexts=[];
 try{
  for(const id of ['p0','p1']){
   const ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'});contexts.push(ctx);await routeAudio(ctx);
   await ctx.addInitScript(id=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id,token:'a'.repeat(64)}));window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){sent.push(s)}close(){}}window.WebSocket=FakeSocket},id);
   const p=await ctx.newPage();await p.goto(base+'play.html?online=1&room=1234');await p.waitForFunction(()=>!!window.testSocket?.onmessage);
   const payload={type:'room',room:{...room,bodojan:bodojanPlusView(g,id,Date.now())}};
   await p.evaluate(payload=>testSocket.onmessage({data:JSON.stringify(payload)}),payload);await p.waitForFunction(()=>S?.phase==='turn');await p.waitForSelector('#handrow .handtile');
  }
  const [a,b]=contexts.map(c=>c.pages()[0]);
  const before=await a.evaluate(()=>({sent:sent.length,S:JSON.stringify(S)}));
  await a.locator(toggle).click();assert.equal(await a.locator('html').getAttribute('data-mahjong-display'),'traditional');assert.equal(await b.locator('html').getAttribute('data-mahjong-display'),'character');
  assert.deepEqual(await a.evaluate(()=>({sent:sent.length,S:JSON.stringify(S)})),before);
  await a.locator('header button').filter({hasText:'役一覧'}).click();
  await checkFace(a);
  await a.locator('#panel .pr-head [data-mahjong-toggle]').click();
  assert.equal(await a.locator('html').getAttribute('data-mahjong-display'),'character');
  await checkFace(a,false);
  await a.locator('#panel .pr-head button:not([data-mahjong-toggle])').click();
  assert.equal(await a.locator(toggle).getAttribute('aria-pressed'),'false');
  assert.equal(await b.locator('html').getAttribute('data-mahjong-display'),'character');
  assert.deepEqual(await a.evaluate(()=>({sent:sent.length,S:JSON.stringify(S)})),before);

 }finally{for(const c of contexts)await c.close()}
});

async function assertReferenceToggle(page,scope){
 const head=page.locator(scope+' .pr-head'),button=head.locator('[data-mahjong-toggle]'),back=head.locator('button:not([data-mahjong-toggle])');
 for(const b of [button,back]){
  const visible=await b.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=29&&r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
  assert(visible,'reference header action must remain visible: '+JSON.stringify(await b.boundingBox()));
 }
 const scroll=page.locator(scope+' .pr-scroll');await scroll.evaluate(e=>e.scrollTop=Math.min(130,e.scrollHeight-e.clientHeight));
 const before=await page.locator(scope).evaluate(e=>{window.referenceNodes=[...e.querySelectorAll('[data-mahjong-face]')];return {tab:e.querySelector('[aria-selected="true"]')?.dataset.prTab||null,inventory:e.querySelector('[data-inventory-mode][aria-pressed="true"]')?.dataset.inventoryMode||null,scroll:e.querySelector('.pr-scroll').scrollTop}});
 const current=await button.getAttribute('aria-pressed');
 await button.click();await checkFace(page,current!=='true');
 const after=await page.locator(scope).evaluate(e=>({tab:e.querySelector('[aria-selected="true"]')?.dataset.prTab||null,inventory:e.querySelector('[data-inventory-mode][aria-pressed="true"]')?.dataset.inventoryMode||null,scroll:e.querySelector('.pr-scroll').scrollTop}));
 assert.deepEqual(after,before);assert(await page.evaluate(()=>referenceNodes.every(n=>n.isConnected)));
 assert.equal(await button.getAttribute('aria-pressed'),String(current!=='true'));
 await back.click();
}
test('title and match reference pages switch together, keep tabs and scroll, and tint every suit including red fives',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'});await routeAudio(ctx);
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base);
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});await page.evaluate(frames);
   await page.locator('#home-roles').click();await page.locator('#dialog [data-pr-tab="dora"]').click();await assertReferenceToggle(page,'#dialog');
   await page.locator('#home-inventory').click();await page.locator('#dialog [data-inventory-mode="all"]').click();await assertReferenceToggle(page,'#dialog');
   await page.locator('#home-help').click();await assertReferenceToggle(page,'#dialog');
  }
  // The title's reference toggle is the same persisted preference the CPU
  // iframe reads, and a reference toggle inside that iframe syncs back.
  await page.setViewportSize({width:390,height:660});await page.locator('#home-start').click();
  await page.frameLocator('#plus-match-frame').locator('#game').waitFor();const child=page.frames().find(f=>f.url().includes('/plus/play.html'));
  assert(child);await child.waitForFunction(()=>S?.phase==='turn');
  await child.evaluate(()=>{serial++;clearTimeout(restartTimer);S.phase='turn';S.turn=0;S.limit=300;S.players[0].hand=[0,4,7,11,14,18,21,22];S.players[0].drawn=22;tsumoSkipped=reachSkipped=true;render()});
  await child.locator(toggle).click();const initial=await child.locator('html').getAttribute('data-mahjong-display');await checkFace(child,initial==='traditional');
  await child.locator('header button').filter({hasText:'役一覧'}).click();await checkFace(child,initial==='traditional');
  await assertReferenceToggle(child,'#panel');assert.equal(await child.locator(toggle).getAttribute('aria-pressed'),String(initial!=='traditional'));
  await page.waitForFunction(mode=>document.documentElement.dataset.mahjongDisplay===mode,initial==='traditional'?'character':'traditional');
  await child.locator('header button').filter({hasText:'設定'}).click();await child.locator('#panel .settings-reference button').filter({hasText:'牌一覧'}).click();await child.locator('#panel [data-inventory-mode="all"]').click();
  await assertReferenceToggle(child,'#panel');
  await child.locator('#panel .settings-reference button').filter({hasText:'ルール'}).click();await assertReferenceToggle(child,'#panel');
  await child.locator('#panel button').filter({hasText:'対局に戻る'}).click();
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});

test('direct title control, correct digit family, wide landscape inventory and unobscured opening ribbon',async()=>{
 const ctx=await browser.newContext({viewport:{width:780,height:333},reducedMotion:'reduce'});await routeAudio(ctx);
 const page=await ctx.newPage();try{
  await page.goto(base);
  const titleButton=page.locator('#home [data-mahjong-toggle]');
  await titleButton.click();
  assert.equal(await titleButton.getAttribute('aria-pressed'),'true');
  const titleFaces=await page.locator('#tile-summary [data-mahjong-face]').evaluateAll(els=>els.map(e=>e.dataset.mahjongFace));
  assert.deepEqual(titleFaces,['s1','m1','p1','east','south','west','north']);
  for(const [width,height] of [[640,245],[780,333],[844,390],[1024,768],[390,720]]){
   await page.setViewportSize({width,height});await page.evaluate(frames);
   await page.locator('#home-inventory').click();
   const geo=await page.locator('.inventory-scroll').evaluate(el=>{
    const tile=el.querySelector('.pr-tile'),family=el.querySelector('.inventory-families'),r=el.getBoundingClientRect();
    return {w:tile.getBoundingClientRect().width,wrap:family.getBoundingClientRect().width/r.width,clipped:[...el.querySelectorAll('.inventory-number-types .inventory-count')].some(x=>x.scrollWidth>x.clientWidth+1),overflow:el.scrollWidth-el.clientWidth};
   });
   assert(geo.wrap>.94&&geo.overflow<=1,JSON.stringify({width,height,geo}));assert(!geo.clipped,JSON.stringify({width,height,geo}));
   if(width===780){assert(geo.w>=60,JSON.stringify(geo));if(process.env.BODO_SCREENSHOTS)await page.screenshot({path:'/tmp/plus-landscape-inventory.png'})}
   for(const [id,face] of [[0,'s1'],[7,'m1'],[14,'p1']])assert.equal(await page.locator('.inventory-scroll [data-tile="'+id+'"] .pr-face').getAttribute('data-mahjong-face'),face);
   await page.locator('.pr-head button:not([data-mahjong-toggle])').click();
  }
  await page.setViewportSize({width:780,height:333});await page.locator('#home-start').click();
  const child=page.frames().find(f=>f.url().includes('/plus/play.html'))||await (async()=>{await page.frameLocator('#plus-match-frame').locator('#game').waitFor();return page.frames().find(f=>f.url().includes('/plus/play.html'))})();
  await child.waitForFunction(()=>!!S);
  await child.evaluate(()=>{serial++;clearTimeout(restartTimer);S.phase='intro';showPlusIntro();clearTimeout(restartTimer)});
  for(const [width,height] of [[640,245],[780,333],[844,390],[1024,768]]){
   await page.setViewportSize({width,height});await child.evaluate(frames);
   const result=await child.locator('.introgrid').evaluate(el=>{
    const b=el.querySelector('.introtitle').getBoundingClientRect(),cards=[...el.querySelectorAll('.introcard')].map(x=>x.getBoundingClientRect());
    return {overlap:cards.some(r=>b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top),bottom:Math.max(b.bottom,...cards.map(r=>r.bottom)),top:Math.min(b.top,...cards.map(r=>r.top)),height:innerHeight};
   });
   assert(!result.overlap&&result.bottom<=height&&result.top>=0,JSON.stringify({width,height,result}));
   if(width===780&&process.env.BODO_SCREENSHOTS)await page.screenshot({path:'/tmp/plus-landscape-intro.png'});
  }
  await child.evaluate(()=>{closeDialog();S.phase='turn';S.turn=0;S.limit=300;S.players[0].hand=[0,4,7,11,14,18,21,22];S.players[0].drawn=22;render()});
  for(const [width,height] of [[780,333],[844,390],[1024,768],[1920,940]]){
   await page.setViewportSize({width,height});await child.evaluate(frames);
   const result=await child.evaluate(()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),wait=r('#wait-button'),auto=r('#auto-win'),seat=r('#self-seat'),hand=r('#handrow .handtile'),actions=r('#actions');return {wait:wait.bottom,auto: auto.top,autoEnd:auto.bottom,seat:seat.top,seatEnd:seat.right,handStart:hand.left,tile:hand.width,buttonsVisible:wait.top>=actions.top&&auto.bottom<=actions.bottom+1}});
   assert(result.wait<=result.auto+.5&&result.autoEnd<=result.seat+.5&&result.seatEnd<=result.handStart+.5&&result.buttonsVisible,JSON.stringify({width,height,result}));
   console.log('landscape controls',width,height,result.tile);
   if(width===780&&process.env.BODO_SCREENSHOTS)await page.screenshot({path:'/tmp/plus-landscape-match.png'});
  }
 }finally{await ctx.close()}
});
