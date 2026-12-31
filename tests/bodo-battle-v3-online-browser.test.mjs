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
import {Stub,socket,send,game,last,req} from './bodo-battle-v2-qa-harness.mjs';
import {createGame,evaluateDuel} from '../games/bodo-battle-v3/engine.mjs';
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
 await page.addInitScript(()=>{window.__draftV19=[];let prior='';new MutationObserver(()=>{const h=document.querySelector('.draft-phase'),c=document.querySelector('#battle-cutin'),m=h?.querySelector('.draft-phase-main');if(!h||!m)return;const d={i:Number(h.dataset.draftIndex),hidden:h.dataset.turnHidden==='true',visible:getComputedStyle(m).visibility==='visible',cut:!c.hidden,kind:c.dataset.kind};const key=JSON.stringify(d);if(key!==prior){window.__draftV19.push(d);prior=key}}).observe(document,{subtree:true,attributes:true,childList:true})});
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(session=>{
  if(location.pathname.includes('/bodo-battle-v3/')&&!sessionStorage.getItem('houkago-online-session-v1'))sessionStorage.setItem('houkago-online-session-v1',JSON.stringify(session));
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
 await page.goto(base+'/games/bodo-battle-v3/?mode=online&room=ABCD2345&v=18',{waitUntil:'load'});
 return {page,context,errors,frames,routes};
}
async function waitCutin(page){await page.locator('#battle-cutin').waitFor({state:'hidden',timeout:30000});}
async function pickDraft(page,id){
 await waitCutin(page);
 await page.locator('[data-card="'+id+'"]').click();
 await page.locator('#detail-confirm').click();
}
async function pickSupport(page,ids){
 await page.locator('[data-support="'+ids[0]+'"]').click();await page.locator('[data-support="'+ids[1]+'"]').click();
 await page.locator('[data-act=confirm-support]').click();
}
async function play(page,id,use){
 await waitCutin(page);
 await page.locator('[data-card="'+id+'"]').click();
 if(use)await page.locator('#battle-support').selectOption(use);
 await page.locator('[data-act=confirm]').click();
}
async function skip(page){
 await page.locator('.staged-reveal').waitFor();
 const button=page.locator('[data-act=skip-reveal]');
 if(await button.isVisible())await button.click();
 await page.locator('.staged-reveal[data-reveal-phase=done]').waitFor();
}
const scores=async page=>(await page.locator('.score-number').allTextContents()).map(s=>Number.parseInt(s,10));

test('v3: two real browser contexts, Worker handler, secret selections, restoration, five rounds, rematch, exit',async()=>{
 const st=new Stub();await st.ready;
 const host=await(await st.fetch(req('/create',{code:'ABCD2345',name:testNames[0],gameId:'bodo-battle-v3'}))).json(),guest=await(await st.fetch(req('/join',{name:testNames[1]}))).json();
 const members=[host,guest],ss=members.map(m=>socket(m.id));st.sockets.push(...ss);
 for(const ws of ss)await send(st,ws,{type:'ready',ready:true});await send(st,ss[0],{type:'bodo-battle-start'});
 // Deterministic test fixture: select a legitimate seeded candidate pool containing swap and counter.
 let chosen;for(let seed=1;seed<1000;seed++){const g=createGame({seed,first:0});if(g.supportCandidates.includes('counter')&&g.supportCandidates.includes('swap')){chosen=g;break}}
 assert.ok(chosen);st.obj.room.bodoBattle.game=chosen;await st.obj.saveAndBroadcast();st.sockets.splice(0);
 const queue={work:Promise.resolve()},sides=[];
 try{
 sides.push(await attachPage(st,members,0,390,700,queue));sides.push(await attachPage(st,members,1,815,348,queue));const pages=sides.map(s=>s.page);
 for(const p of pages)await p.locator('#app[data-online-state=connected]').waitFor();
 for(let i=0;i<12;i++){const g=game(st),seat=g.draftTurn;for(const p of pages)await waitCutin(p);await pickDraft(pages[seat],g.pool[0]);await until(()=>game(st).draftIndex===i+1,'draft');}
 for(const page of pages){const rows=await page.evaluate(()=>window.__draftV19);for(let i=0;i<12;i++){const r=rows.filter(x=>x.i===i);assert.ok(r.some(x=>x.cut&&x.kind==='draft-turn'&&x.hidden&&!x.visible),JSON.stringify(r));assert.ok(r.some(x=>!x.cut&&!x.hidden&&x.visible),JSON.stringify(r));assert.ok(r.every(x=>!x.cut||!x.visible),JSON.stringify(r));assert.equal(r[0].visible,false);}}
 const other=game(st).supportCandidates.find(id=>!['counter','swap'].includes(id)),view=()=>last(sides[1].routes.at(-1).ws).bodoBattle.game;
 await pickSupport(pages[0],['counter','swap']);await until(()=>game(st).supportCommitted[0],'support secret');
 assert.deepEqual(view().supportChoices,[null,null]);assert.deepEqual(view().supports,[[],[]]);
 const lost=sides[1].routes.at(-1),count=sides[1].routes.length;st.sockets.splice(st.sockets.indexOf(lost.ws),1);await st.obj.webSocketClose(lost.ws);await lost.route.close({code:1012,reason:'reconnect'});
 await until(()=>sides[1].routes.length>count,'reconnected',25000);await pages[1].locator('#app[data-online-state=connected]').waitFor();assert.deepEqual(view().supportChoices,[null,null]);
 await pickSupport(pages[1],['counter',other]);await until(()=>game(st).phase==='battle','both committed');
 for(let round=0;round<5;round++){
 const g=game(st),ids=g.hands.map((h,i)=>h.find(id=>!g.used[i].includes(id))),uses=round===0?['counter','counter']:round===1?['swap',other]:[null,null],before=structuredClone(g),expected=evaluateDuel(before,ids,uses);
 await play(pages[0],ids[0],uses[0]);await until(()=>game(st).committed[0],'secret card');assert.equal(view().choices[0],null);assert.equal(view().supportPending[0],null);
 await play(pages[1],ids[1],uses[1]);await until(()=>game(st).round===round+1,'resolved');
 assert.deepEqual(game(st).history.at(-1),expected);
 if(round===0){const p=pages[0],stance=p.locator('#battle-cutin[data-kind=support][data-fx-stage=stance]:not([hidden])');await stance.waitFor({timeout:30000});assert.equal(await stance.locator('.signature-vector').count(),0);assert.equal(await stance.locator('.cutin-sub').textContent(),'');await p.locator('#battle-cutin[data-kind=support][data-fx-stage=impact] .signature-vector').waitFor({timeout:5000});}
 for(const p of pages){await skip(p);assert.deepEqual(await scores(p),game(st).scores);await p.locator('[data-act=reveal-next]').click();}
 }
 for(const p of pages){await p.locator('.victory-page').waitFor();await p.locator('[data-act=end-detail]').click();assert.equal(await p.locator('[data-history-card]').count(),10);await p.locator('[data-history-card]').first().click();await p.locator('#card-detail-dialog').waitFor({state:'visible'});await p.locator('#card-detail-dialog [data-close-detail]').last().click();await p.locator('[data-close-result-detail]').first().click();}
 const previous=st.obj.room.bodoBattle.matchId;await pages[0].locator('[data-act=replay]').click();await until(()=>st.obj.room.bodoBattle.rematchReady[0],'rematch ready');await pages[1].locator('[data-act=replay]').click();await until(()=>st.obj.room.bodoBattle.matchId!==previous,'new match');
 await pages[1].reload();await pages[1].locator('#app[data-online-state=connected]').waitFor();await waitCutin(pages[1]);pages[1].on('dialog',d=>d.accept());await pages[1].locator('#home').click();await until(()=>st.obj.room.members.length===1,'leave');
 assert.equal(st.obj.snapshot().phase,'lobby');for(const side of sides)assert.deepEqual(side.errors,[]);
 }finally{for(const side of sides)await side.context.close()}
});
