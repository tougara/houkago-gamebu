import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),f=resolve(root,'.'+p);if(!f.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))f=resolve(f,'index.html');try{const data=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(data)}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();await new Promise(r=>server.close(r))});
async function setup(edition,online=false){
 const page=await browser.newPage({viewport:{width:390,height:660},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().resourceType()==='media'||/\/game-audio\.mjs|\/bgm\.mjs/.test(r.request().url())?r.abort():r.continue());
 if(online)await page.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=FakeSocket});
 await page.goto(base+(online?'?online=1&room=ABCD2345&edition='+edition:'?layoutTest=clock&edition='+edition));
 if(online){
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'P'+i,connected:true})),g=createBodojan(members,'p0',Date.now());
  assert(bodojanAction(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));assert(advanceBodojan(g,g.deadline));
  if(g.turn!==0){const a=g.players[0],b=g.players[g.turn];[a.h,b.h]=[b.h,a.h];[a.drawn,b.drawn]=[b.drawn,a.drawn]}
  g.turn=0;g.phaseStart=Date.now();g.deadline=g.phaseStart+50000;
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),{type:'room',room:{code:'ABCD2345',gameId:'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:bodojanView(g,'p0',Date.now())}});
 }
 await page.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn');return {page,errors};
}
const timer=p=>p.evaluate(()=>({elapsed:localTime()-clockRun.start,parts:clockParts(),paused:localPaused(),modal,expired:window.auditExpired||0}));
test('Base and Blacklist CPU clock stops exactly across nested references, settings and reserve time',async()=>{
 for(const edition of ['classic','blacklist']){
  const {page,errors}=await setup(edition);
  try{
   for(const reserve of [false,true]){
    await page.evaluate(reserve=>{showLayoutPreview('clock',4);S.limit=reserve?1:30;reserveMs=20000;window.auditExpired=0;startClock('turn',()=>window.auditExpired++);clockRun.start=Date.now()-(reserve?1950:450);showBoardClock()},reserve);
    await page.locator('#game>header button:has-text("設定")').click();
    const first=await timer(page);assert(first.paused);assert.equal(first.parts.extra,reserve);
    await page.locator('#panel button:has-text("ルール")').click();
    await page.locator('[data-rule-page="roles"]').click();
    // Reference tabs and a nested role list must not resume the clock.
    await page.locator('#panel button:has-text("役一覧")').first().click();
    await page.waitForTimeout(1150);const nested=await timer(page);assert.deepEqual(nested.parts,first.parts);assert.equal(nested.elapsed,first.elapsed);
    await page.locator('#panel .roles-head button').click();await page.locator('#panel .roles-head button').click();
    assert.equal((await timer(page)).modal,'game-settings');assert.equal((await timer(page)).elapsed,first.elapsed);
    await page.locator('#panel button:has-text("対局に戻る")').click();await page.waitForTimeout(250);
    const resumed=await timer(page);assert(!resumed.paused);assert(resumed.elapsed>=first.elapsed+180&&resumed.elapsed<first.elapsed+700);assert.equal(resumed.expired,0);
    await page.evaluate(()=>stopClock());
   }
   // Hand role candidate detail is the same pausing modal, and exits via Escape.
   await page.evaluate(()=>{showLayoutPreview('clock',4);startClock('turn',()=>window.auditExpired++);showRoleDetail(0)});
   const detail=await timer(page);assert(detail.paused&&detail.modal==='role-detail');await page.waitForTimeout(350);assert.equal((await timer(page)).elapsed,detail.elapsed);await page.keyboard.press('Escape');assert(!(await timer(page)).paused);
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
});
test('opening reference pauses real CPU scheduled discard; returning resumes remaining delay and exit cancels stale work',async()=>{
 for(const edition of ['classic','blacklist']){
  const {page,errors}=await setup(edition);
  try{
   await page.evaluate(()=>{showLayoutPreview('clock',4);stopClock();S.phase='draw';S.turn=1;S.players[1].h.push(S.wall.pop());S.players[1].drawn=true;enterTurn()});
   await page.locator('#game>header button:has-text("役一覧")').click();
   const frozen=await page.evaluate(()=>({state:JSON.stringify(S),paused:localPaused(),jobs:[...localJobs].map(j=>j.remaining)}));
   assert(frozen.paused&&frozen.jobs.length>0);
   const due=Math.max(...frozen.jobs);await page.waitForTimeout(due+200);
   assert.equal(await page.evaluate(()=>JSON.stringify(S)),frozen.state);
   await page.locator('#panel .roles-head button').click();await page.waitForFunction(state=>JSON.stringify(S)!==state,frozen.state,{timeout:10000});
   await page.evaluate(()=>{showLayoutPreview('clock',4);stopClock();window.stale=0;later(()=>window.stale++,450);openGameSettings()});
   await page.locator('#panel button:has-text("対局を終了する")').click();
   await page.locator('#series-exit-yes').click();await page.waitForTimeout(600);
   assert.deepEqual(await page.evaluate(()=>[S,localPaused(),window.stale,localJobs.size]),[null,false,0,0]);assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
});
test('opening deal and imminent timeout both resume only after returning to the CPU table',async()=>{
 for(const edition of ['classic','blacklist']){
  const {page,errors}=await setup(edition);
  try{
   await page.evaluate(()=>{showLayoutPreview('clock',4);newRound()});
   await page.locator('#game>header button:has-text("役一覧")').click();
   const dealt=await page.evaluate(()=>({state:JSON.stringify(S),paused:localPaused(),due:[...localJobs].map(j=>j.remaining)}));assert(dealt.paused&&dealt.due.length>0);
   await page.waitForTimeout(Math.max(...dealt.due)+200);assert.equal(await page.evaluate(()=>JSON.stringify(S)),dealt.state);
   await page.locator('#panel .roles-head button').click();await page.waitForFunction(()=>S.dealStep>0);
   await page.evaluate(()=>{showLayoutPreview('clock',4);S.limit=1;reserveMs=0;window.auditExpired=0;startClock('turn',()=>window.auditExpired++);clockRun.start=Date.now()-650;showRoleDetail(0)});
   await page.waitForTimeout(1100);assert.equal(await page.evaluate(()=>window.auditExpired),0);
   await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>window.auditExpired),0);
   await page.waitForFunction(()=>window.auditExpired===1);await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>window.auditExpired),1);
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
});
test('online reference windows do not pause the Worker-authoritative clock',async()=>{
 for(const edition of ['classic','blacklist']){
  const {page,errors}=await setup(edition,true);
  try{
   await page.locator('#game>header button:has-text("役一覧")').click();
   const first=await page.evaluate(()=>({time:clockParts(),paused:localPaused(),local:localMatchPage}));
   await page.waitForTimeout(1250);const next=await page.evaluate(()=>({time:clockParts(),paused:localPaused()}));
   assert(!first.local&&!first.paused&&!next.paused);assert(next.time.base<first.time.base||next.time.reserve<first.time.reserve);assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
});
