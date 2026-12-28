import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanView,bodojanAction,advanceBodojan} from '../worker/src/bodojan-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
const members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'対局者'+(i+1),connected:true}));
const spectators=[{id:'s0',name:'神視点',connected:true,spectator:true}];
test('online edition is local, keeps turn and hand untouched, and supports the spectator',async()=>{
 const server=createServer(async(req,res)=>{
  const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let file=resolve(root,'.'+p);
  if(!file.startsWith(root+sep))return res.writeHead(403).end();if(p.endsWith('/'))file=resolve(file,'index.html');
  try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
 const g=createBodojan(members,'p0',Date.now());
 const clients=[];
 function view(id){
  const v=bodojanView(g,id==='s0'?'p0':id,Date.now());
  if(id==='s0'){
   Object.keys(v).filter(k=>k.startsWith('my')).forEach(k=>delete v[k]);v.spectator=true;v.observerHost=false;
   v.players.forEach((p,i)=>{p.hand=g.players[i].h.slice()})
  }
  return {code:'1234',gameId:'bodojan',phase:'bodojan',hostId:'p0',members,spectators,bodojan:v}
 }
 try{
  for(const [id,edition] of [['p0','classic'],['p1','blacklist'],['s0','classic']]){
   const ctx=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'});
   await ctx.addInitScript(id=>{
    sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id,token:'a'.repeat(64)}));
    window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(raw){window.sent.push(JSON.parse(raw))}close(){}}
    window.WebSocket=FakeSocket
   },id);
   await ctx.route('**/*',r=>/\.(mp3|wav|m4a)(\?|$)/.test(r.request().url())?r.abort():r.continue());
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const feed=()=>page.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),view(id));
   clients.push({id,edition,ctx,page,feed,errors});
   await page.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/?online=1&room=1234&edition='+edition+(id==='s0'?'&spectator=1':''));
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);await feed();
   await page.locator('.bodo-lobby-home').waitFor();
  }
  assert.ok(bodojanAction(g,'p0',{action:'begin',stamp:g.stamp},Date.now()));
  for(const c of clients)await c.feed();
  assert.ok(advanceBodojan(g,g.deadline));
  for(const c of clients){await c.feed();await c.page.locator('#handrow .handtile').first().waitFor()}
  const snap=p=>p.evaluate(()=>({
   state:JSON.stringify(S),selected,declare,epoch,inspectIndex,inspectedColor,handOptions:JSON.stringify(handOptions),
   pending:JSON.stringify(pending),sent:window.sent.slice(),hand:[...document.querySelectorAll('#handrow .handtile')].map(t=>t.dataset.tile),
   title:gameTitle(),tileNames:[...document.querySelectorAll('#handrow .handtile .name')].map(t=>t.textContent),dora:document.getElementById('dora-hud').title,
   clocks:clockRun&&JSON.stringify(clockRun),spectator:document.querySelector('.spectator-perspective')?.value
  }));
  for(let index=0;index<clients.length;index++){
   const {id,page,edition}=clients[index],other=clients[(index+1)%clients.length];
   if(id==='s0')await page.locator('.spectator-perspective').selectOption('p2');
   for(const [width,height] of [[320,450],[390,660],[640,245],[844,390],[1024,768]]){
    await page.setViewportSize({width,height});
    const before=await snap(page),otherBefore=await snap(other.page);
    await page.locator('header button[onclick="openGameSettings()"]').click();
    const b=page.locator('#bodo-match-edition-switch');await b.waitFor();assert.ok((await b.getAttribute('aria-label')).includes('自分の表示のみ'));
    const box=await b.boundingBox();assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=width+1&&box.y+box.height<=height+1,JSON.stringify({id,width,height,box}));
    await b.click();const after=await snap(page);
    assert.notEqual(after.title,before.title);
    for(const k of ['state','selected','declare','epoch','inspectIndex','inspectedColor','handOptions','pending','sent','hand','clocks','spectator'])assert.deepEqual(after[k],before[k],id+' '+k);
    assert.notDeepEqual(after.tileNames,before.tileNames,id);
    assert.notEqual(after.dora,before.dora,id);
    assert.deepEqual(await snap(other.page),otherBefore);
    assert.equal(new URL(page.url()).searchParams.get('edition'),before.title==='ボド雀'?'blacklist':'classic');
    await page.locator('#series-online-roles').click();
    assert.equal(await page.locator('[data-role-name]').first().textContent(),await page.evaluate(()=>displayRoleName(+document.querySelector('[data-role-name]').dataset.roleName)));
    await page.locator('.roles-head button').click();
    await page.locator('#series-online-back').click();
    // Return to initial mode for each size and continue in the same game.
    await page.locator('header button[onclick="openGameSettings()"]').click();await page.locator('#bodo-match-edition-switch').click();await page.locator('#series-online-back').click();
    assert.deepEqual(await snap(page),before);
   }
   assert.equal(await page.evaluate(()=>classicEdition),edition==='classic');
  }
  // A legal discard is still sent with the exact current stamp after local switching.
  for(let i=0;i<16&&!(g.phase==='turn'&&clients.some(c=>c.id===g.players[g.turn].id));i++)assert.ok(advanceBodojan(g,g.deadline));
  for(const c of clients)await c.feed();
  const me=clients.find(c=>c.id===g.players[g.turn].id);assert.ok(me&&g.phase==='turn');
  const seatCount=g.players[g.turn].h.length;
  await me.page.evaluate(i=>discard(i,false),seatCount-1);
  const req=await me.page.evaluate(()=>window.sent.findLast(x=>x.action==='discard'));
  assert.equal(req.stamp,g.stamp);assert.equal(req.index,seatCount-1);
  assert.ok(bodojanAction(g,me.id,req,Date.now()));
  for(const c of clients){await c.feed();assert.deepEqual(c.errors,[])}
 }finally{
  for(const c of clients)await c.ctx.close();
  await browser.close();await new Promise(r=>server.close(r));
 }
});
