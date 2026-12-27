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
const members=[{id:'p0',name:'あなた',connected:true},{id:'p1',name:'ゲスト',connected:true}];
async function pageFixture(ctx,online=false){
 const page=await ctx.newPage();
 await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
 if(online){
  await ctx.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=FakeSocket});
  await page.goto(base+'play.html?online=1&room=1234');await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const now=Date.now(),g=createBodojanPlus(members,'p0',now);
  assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,action:'begin'},now+1));assert(advanceBodojanPlus(g,g.deadline));g.turn=g.dealer=0;g.phaseStart=Date.now();g.deadline=g.phaseStart+g.settings.limit*1000+20000;
  const room={code:'1234',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:bodojanPlusView(g,'p0',Date.now())};
  await page.evaluate(room=>testSocket.onmessage({data:JSON.stringify({type:'room',room})}),room);
  await page.waitForFunction(()=>S?.phase==='turn');
 }else{
  await page.goto(base+'play.html?cpu=1');await page.waitForFunction(()=>!!S);
  await page.evaluate(()=>{serial++;cancelPlusStep();stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=0;S.dealer=0;S.limit=5;S.players[0].hand=[0,4,7,11,14,18,21,22];S.players[0].drawn=22;tsumoSkipped=reachSkipped=true;render()});
 }
 return page
}
const snapshot=p=>p.evaluate(()=>({state:JSON.stringify(S),clock:clockParts(),paused:plusPausedAt!==null}));
const settings=p=>p.locator('header button').filter({hasText:/^設定$/}).tap();
const closeSettings=p=>p.getByRole('button',{name:'対局に戻る',exact:true}).tap();
test('CPU normal and reserve clock, role candidate, nested reference/audio/theme/exit views pause continuously',async()=>{
 for(const [width,height] of [[390,660],[648,277]]){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 try{
 const p=await pageFixture(ctx),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await settings(p);
 const a=await snapshot(p);assert(a.paused);
 await p.getByRole('button',{name:'役一覧',exact:true}).last().tap();
 await p.waitForTimeout(1150);
 assert.deepEqual(await snapshot(p),a);
 await p.locator('.pr-head button:not([data-mahjong-toggle])').tap();
 await p.getByRole('button',{name:'音量設定',exact:true}).tap();
 await p.waitForTimeout(1150);assert.deepEqual(await snapshot(p),a);
 await p.locator('.plus-audio-head button').tap();
 await p.getByRole('button',{name:'牌・卓',exact:true}).tap();
 await p.locator('.pr-head button:not([data-mahjong-toggle])').tap();
 await p.getByRole('button',{name:'対局を終了する',exact:true}).tap();
 await p.waitForTimeout(500);assert.deepEqual(await snapshot(p),a);
 await p.locator('#series-exit-no').tap();
 assert(!(await snapshot(p)).paused);
 await p.waitForTimeout(1150);assert((await snapshot(p)).clock.base<a.clock.base);
 // Set reserve elapsed to two seconds using the original clock.
 await p.evaluate(()=>{clockRun.start=Date.now()-clockRun.limit-2000;showBoardClock()});
 await p.locator('#role-candidates [data-role]').first().tap();
 const b=await snapshot(p);assert(b.paused&&b.clock.extra&&b.clock.reserve<=18);
 await p.waitForTimeout(1500);assert.deepEqual(await snapshot(p),b);
 await closeSettings(p);await p.waitForTimeout(1150);
 assert((await snapshot(p)).clock.reserve<b.clock.reserve);
 assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
 }
});
test('CPU scheduled discard freezes and resumes once; Ron/Pon decision countdown freezes too',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:660},hasTouch:true,reducedMotion:'reduce'});
 try{
 const p=await pageFixture(ctx);
 await p.evaluate(()=>{stopClock();S.turn=1;S.phase='turn';S.players[1].hand=[0,4,7,11,14,18,21,22];S.players[1].drawn=22;render();schedule(cpuStep,1500)});
 await settings(p);const frozen=await snapshot(p);assert(frozen.paused);
 const remaining=await p.evaluate(()=>plusScheduledStep.remaining);assert(remaining>0);
 await p.waitForTimeout(1800);assert.deepEqual(await snapshot(p),frozen);
 await p.getByRole('button',{name:'ルール',exact:true}).tap();
 await p.waitForTimeout(300);assert.deepEqual(await snapshot(p),frozen);
 await p.locator('.pr-head button:not([data-mahjong-toggle])').tap();await closeSettings(p);
 await p.waitForFunction(()=>S.players[1].river.length>0,undefined,{timeout:5000});
 await p.evaluate(()=>{cancelPlusStep();stopClock();S.phase='decision';S.turn=1;S.last={from:1,t:21,item:{t:21,called:false}};S.players[0].hand=[21,21,2,3,7,8,12];S.players[0].melds=[];S.pending={kind:'pon',rons:[],pons:[0]};render()});
 await settings(p);const d=await snapshot(p);await p.waitForTimeout(1200);assert.deepEqual(await snapshot(p),d);
 await closeSettings(p);await p.waitForTimeout(1200);assert((await snapshot(p)).clock.base<d.clock.base);
 }finally{await ctx.close()}
});
test('online server clock keeps counting under reference dialog',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:660},hasTouch:true,reducedMotion:'reduce'});
 try{
  const p=await pageFixture(ctx,true);await p.waitForFunction(()=>!!clockRun);
  await p.locator('header button').filter({hasText:/^役一覧$/}).tap();
  const a=await snapshot(p);assert(!a.paused);await p.waitForTimeout(1400);
  const b=await snapshot(p);assert(!b.paused);assert(b.clock.base<a.clock.base||b.clock.reserve<a.clock.reserve,JSON.stringify({a:a.clock,b:b.clock}));
 }finally{await ctx.close()}
});
test('opening an information screen just before timeout cannot auto-discard behind it',async()=>{
 const ctx=await browser.newContext({viewport:{width:648,height:277},hasTouch:true,reducedMotion:'reduce'});
 try{
  const p=await pageFixture(ctx);
  // Actual Settings entry, with a sub-second remaining reserve. Hold over the
  // original deadline, then verify exactly one discard after return.
  await p.evaluate(()=>{clockRun.start=Date.now()-clockRun.limit-clockRun.reserve+750;showBoardClock()});
  await settings(p);
  const a=await snapshot(p);assert(a.paused&&!a.clock.expired);
  await p.waitForTimeout(1400);assert.deepEqual(await snapshot(p),a);
  await closeSettings(p);
  await p.waitForFunction(()=>S.players[0].river.length===1,undefined,{timeout:4000});
  assert.equal(await p.evaluate(()=>S.players[0].river.length),1);
 }finally{await ctx.close()}
});
