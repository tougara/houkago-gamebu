import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {installDraftQa,draftRows,assertDraftRows} from './bodo-battle-draft-qa.mjs';
import {installChapterQa,chapterRows,assertChapterRows} from './bodo-battle-chapter-qa.mjs';
import {installTempoQa,assertTempoRound,assertTempoIntro} from './bodo-battle-tempo-qa.mjs';
import {setup,socket,send,game,last,req,compareSettlement} from './bodo-battle-v2-qa-harness.mjs';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
let server,browser,base;
const testNames=['春夏秋冬東西南北花鳥風月山川海空','甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳'];
before(async()=>{
 server=createServer(async(request,response)=>{
  const path=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)&&file!==root)return response.writeHead(403).end();
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png'}[extname(file)]||'application/octet-stream';response.writeHead(200,{'Content-Type':mime}).end(bytes)}catch{response.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
async function until(fn,label,ms=15000){
 const at=Date.now();while(Date.now()-at<ms){if(await fn())return;await new Promise(r=>setTimeout(r,35))}throw Error(label);
}
async function attachPage(st,members,seat,w,h,queue){
 const context=await browser.newContext({viewport:{width:w,height:h},isMobile:w<650,hasTouch:w<850});
 const page=await context.newPage(),errors=[],frames=[],routes=[];
 await installDraftQa(page);
 await installChapterQa(page);
 await installTempoQa(page);
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(session=>{
  if(location.pathname.includes('/bodo-battle-offline/')&&!sessionStorage.getItem('houkago-online-session-v1'))sessionStorage.setItem('houkago-online-session-v1',JSON.stringify(session));
  // All reveal, cut-in, CSS and protocol timers run naturally in this context.
 },{code:'ABCD2345',id:members[seat].id,token:members[seat].token,name:testNames[seat]});
 await page.routeWebSocket(/\/api\/rooms\/ABCD2345\/ws\?/,route=>{
  const ws=socket(members[seat].id,packet=>{frames.push(JSON.parse(packet));route.send(packet)});
  routes.push({route,ws});st.sockets.push(ws);
  route.onMessage(message=>{
   queue.work=queue.work.then(()=>send(st,ws,JSON.parse(String(message)))).catch(e=>errors.push(e.message));
  });
  route.onClose(()=>{
   const i=st.sockets.indexOf(ws);if(i>=0)st.sockets.splice(i,1);
   st.obj.webSocketClose(ws);
  });
  st.obj.broadcast();
 });
 // Browser exit goes through the actual room removal method; prevent any
 // external API or lobby from creating a real room during this test.
 await page.route(/\/api\/rooms\/ABCD2345\/exit/,async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type'}});
  const r=await st.fetch(req('/exit',route.request().postDataJSON()));
  await route.fulfill({status:r.status,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},body:await r.text()});
 });
 await page.route(/\/online\/\?/,route=>route.fulfill({status:200,contentType:'text/html',body:'<h1>Test lobby redirect</h1>'}));
 await page.goto(base+'/games/bodo-battle-offline/?mode=online&room=ABCD2345&v=16',{waitUntil:'load'});
 return {page,context,errors,frames,routes};
}
async function waitCutin(page){await page.locator('#battle-cutin').waitFor({state:'hidden',timeout:30000});}
async function pickDraft(page,id){
 await waitCutin(page);
 await page.locator('[data-card="'+id+'"]').click();
 await page.locator('#detail-confirm').click();
}
async function pickSupport(page,id){
 await page.locator('[data-support="'+id+'"]').click();
 await page.locator('[data-act=confirm-support]').click();
}
async function play(page,id,use){
 await waitCutin(page);
 await page.locator('[data-card="'+id+'"]').click();
 if(use)await page.locator('[data-act=toggle-support]').click();
 await page.locator('[data-act=confirm]').click();
}
async function skip(page){
 await page.locator('.staged-reveal').waitFor();
 const button=page.locator('[data-act=skip-reveal]');
 if(await button.isVisible())await button.click();
 await page.locator('.staged-reveal[data-reveal-phase=done]').waitFor();
}
const scores=async page=>(await page.locator('.score-number').allTextContents()).map(s=>Number.parseInt(s,10));
test('two browser contexts via actual Worker actions: v2 secrecy, reconnect, independent animation, five rounds, rematch and leave',async()=>{
 const {st,members}=await setup(2,testNames); // seed 2 yields legal exact fixture
 st.sockets.splice(0); // Replace test setup sockets with the browser bridge.
 const queue={work:Promise.resolve()};
 const sides=[];
 try{
  sides.push(await attachPage(st,members,0,390,844,queue));
  sides.push(await attachPage(st,members,1,844,390,queue));
  const pages=sides.map(s=>s.page);
  for(const page of pages)await page.locator('#app[data-online-state=connected]').waitFor();
  let round;
  for(let i=0;i<12;i++){
   const g=game(st),seat=g.draftTurn,id=i<2?[0,7][seat]:g.pool[0];
   assert.equal(seat,i%2);
   for(const page of pages)await page.waitForFunction(index=>window.__draftQA.some(r=>r.index===index),i);
   // Duplicate authoritative broadcasts while a band is visible must not start it again.
   if(i===2){st.obj.broadcast();st.obj.broadcast();}
   for(const page of pages)await waitCutin(page);
   if(i===2){
    const old=await draftRows(pages[1]);assert.equal(old.filter(r=>r.index===2).length,1);
    const initialRoutes=sides[1].routes.length,lost=sides[1].routes.at(-1);
    st.sockets.splice(st.sockets.indexOf(lost.ws),1);st.obj.webSocketClose(lost.ws);
    await lost.route.close({code:1012,reason:'draft reconnect'});
    await until(()=>sides[1].routes.length>initialRoutes,'draft reconnect creates fresh socket',20000);
    await pages[1].locator('#app[data-online-state=connected]').waitFor();
    assert.equal((await draftRows(pages[1])).filter(r=>r.index===2).length,1,'same draft index not replayed on reconnect');
    assert.equal(await pages[1].locator('#battle-cutin[data-kind=draft-turn]:not([hidden])').count(),0);
   }
   await pickDraft(pages[seat],id);
   await until(()=>game(st).draftIndex===i+1,'draft must reach authoritative index');
   for(const page of pages)assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2,'mobile landscape/portrait overflow');
  }
  for(let player=0;player<2;player++)await assertDraftRows(pages[player],{mode:'online',seat:player,first:0,names:testNames});
  await pickSupport(pages[0],'wall');await until(()=>game(st).supportCommitted[0],'host support confirmed');
  const s1=()=>last(sides[1].routes.at(-1).ws).bodoBattle.game;
  assert.deepEqual(s1().supportChoices,[null,null]);assert.deepEqual(s1().supports,[null,null]);
  // Force a genuine WebSocket close in the Guest page and automatic reconnect.
  const initialRoutes=sides[1].routes.length;
  const lost=sides[1].routes.at(-1);st.sockets.splice(st.sockets.indexOf(lost.ws),1);st.obj.webSocketClose(lost.ws);
  await lost.route.close({code:1012,reason:'test reconnect'});
  await until(()=>sides[1].routes.length>initialRoutes,'guest reconnect creates fresh socket',20000);
  await pages[1].locator('#app[data-online-state=connected]').waitFor();
  assert.equal(game(st).supportChoices[0],'wall');assert.deepEqual(s1().supportChoices,[null,null]);
  await pickSupport(pages[1],'boost');await until(()=>game(st).phase==='battle','both support accepted');
  const rounds=[[0,7,false,true],[9,3,true,false],[13,12,false,false],[5,18,false,false],[6,10,false,false]];
  for(round=0;round<5;round++){
   const [a,b,u,v]=rounds[round],ids=[a,b],uses=[u,v],prior=structuredClone(game(st));
   await play(pages[0],a,u);await until(()=>game(st).committed[0],'host commit');
   assert.equal(game(st).round,round);assert.equal(s1().choices[0],null);assert.equal(s1().supportPending[0],null);
   assert.equal(await pages[1].locator('.staged-reveal').count(),0);
   await play(pages[1],b,v);await until(()=>game(st).round===round+1,'both commits accepted');
   compareSettlement(prior,game(st),ids,uses.map((use,i)=>use?prior.supports[i]:null));
   for(const page of pages){await page.locator('.staged-reveal').waitFor();assert.deepEqual(await scores(page),prior.scores,'before verdict score is masked');}
   await skip(pages[0]);
   assert.deepEqual(await scores(pages[0]),game(st).scores);
   assert.notEqual(await pages[1].locator('.staged-reveal').getAttribute('data-reveal-phase'),'done','early skip affects only one device');
   await pages[0].locator('[data-act=reveal-next]').click();
   if(round===0){
    // Guest views the natural production sequence while the Host skips.
    await pages[1].locator('.staged-reveal[data-reveal-phase=done]').waitFor({timeout:30000});
    const abilities=game(st).history[0].bonus.filter(x=>x>0).length;
    await assertTempoRound(pages[1],{abilities,support:true});
   }else await skip(pages[1]);
   assert.deepEqual(await scores(pages[1]),game(st).scores);
   await pages[1].locator('[data-act=reveal-next]').click();
  }
  assert.deepEqual(game(st).scores,[2,2]);assert.equal(game(st).winner,null);
  for(const page of pages){
   await page.locator('.victory-page[data-result-winner=draw]').waitFor();
   await assertChapterRows(page);
   await assertTempoIntro(page,{stage4:true});
   assert.equal(await page.locator('.victory-team').count(),2);assert.equal(await page.locator('.victory-card').count(),12);
  }
  const rowCounts=await Promise.all(pages.map(async page=>(await chapterRows(page)).length));
  const previous=st.obj.room.bodoBattle.matchId;
  await pages[0].locator('[data-act=replay]').click();await until(()=>st.obj.room.bodoBattle.rematchReady[0],'host rematch ready');
  await pages[1].locator('[data-act=replay]').click();await until(()=>st.obj.room.bodoBattle.matchId!==previous,'new match');
  for(const page of pages){await page.locator('.draft-phase').waitFor();await page.waitForFunction(()=>window.__draftQA.length===13&&window.__draftQA[12].index===0);await waitCutin(page);}
  for(let i=0;i<2;i++)await assertChapterRows(pages[i],{start:rowCounts[i],completed:false});
  await pages[1].reload({waitUntil:'load'});await pages[1].locator('#app[data-online-state=connected]').waitFor();
  await pages[1].locator('.draft-phase[data-draft-index="0"]').waitFor();
  assert.equal((await draftRows(pages[1])).length,0,'same match/index reload must not replay draft band');
  assert.equal((await chapterRows(pages[1])).filter(r=>r.chapter).length,0,'same match/index reload must not replay chapter banners');
  assert.equal(await pages[1].locator('#battle-cutin[data-kind=draft-turn]:not([hidden])').count(),0);
  pages[1].on('dialog',d=>d.accept());
  await pages[1].locator('#home').click();
  await until(()=>st.obj.room.members.length===1,'guest leave');
  assert.equal(st.obj.snapshot().phase,'lobby');
  for(const side of sides)assert.deepEqual(side.errors,[]);
 }finally{for(const side of sides)await side.context.close()}
});
