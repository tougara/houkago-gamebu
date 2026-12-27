import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import * as baseEngine from '../worker/src/bodojan-engine.js';
import * as plusEngine from '../worker/src/bodojan-plus-engine.js';
import * as dxEngine from '../worker/src/bodojan-dx-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let f=resolve(root,'.'+p);if(!f.startsWith(root+sep))throw Error();if(p.endsWith('/'))f=resolve(f,'index.html');const bytes=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const modes=[
 ['classic','index.html','bodojan',baseEngine,'Bodojan',[0,0,1,2,2,3,4,5],6],
 ['blacklist','index.html','bodojan',baseEngine,'Bodojan',[0,0,1,2,2,3,4,5],6],
 ['plus','plus/play.html','bodojan-plus',plusEngine,'BodojanPlus',[0,2,4,6,8,10,15],20],
 ['dx','dx/play.html','bodojan-dx',dxEngine,'BodojanDX',[0,2,4,6,9,11,13,15,18,20],22],
];
async function fixture(edition,url,game,m,suffix,hand,draw,online){
 const modern=game!=='bodojan',ctx=await browser.newContext({viewport:{width:390,height:660},hasTouch:true,reducedMotion:'reduce'});
 await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
 if(online)await ctx.addInitScript(({edition})=>{
  sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));if(edition==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');
  window.sent=[];class WS{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){window.sent.push(JSON.parse(s))}close(){this.readyState=3}}window.WebSocket=WS;
 },{edition});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+url+(online?'?online=1&room=1234':'?layoutTest=home&edition='+edition));
 const members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'参加'+i,connected:true}));
 const create=m['create'+suffix],action=m[suffix[0].toLowerCase()+suffix.slice(1)+'Action'],advance=m['advance'+suffix],view=m[suffix[0].toLowerCase()+suffix.slice(1)+'View'];
 let g;
 if(online){
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  g=create(members,'p0',1000);assert(action(g,'p0',{stamp:g.stamp,action:'begin'},1100,true));assert(advance(g,g.deadline));
 } else if(modern)await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
 else await page.evaluate(()=>showLayoutPreview('clock',4));
 const tile=i=>page.locator('#handrow .handtile[data-i="'+i+'"]');
 const state=()=>page.evaluate(modern=>({count:S.players[0][modern?'hand':'h'].length,river:S.players[0][modern?'river':'d'].length,selected,inspectIndex,phase:S.phase,packets:window.sent?.filter(s=>s.action==='discard')||[]}),modern);
 const feed=async(turn,tiles,reached=false,declareReach=false,preserveEpoch=false)=>{
  if(online){
   g.turn=turn;g.phase='turn';g.stamp++;g.phaseStart=Date.now();g.deadline=g.phaseStart+30000;
   const p=g.players[0];p[modern?'hand':'h']=tiles.slice();p.drawn=modern?(turn===0?tiles.at(-1):null):turn===0;p.reach=reached;
   if(modern){p.melds=[];p.meldSources=[];p.river=[]}else p.d=[];
   await page.evaluate(room=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room})}),{code:'1234',gameId:game,phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',Date.now())});
   await page.evaluate(()=>window.sent=[]);
   if(turn===0)await page.evaluate(({modern,declareReach})=>{reachSkipped=true;tsumoSkipped=true;if(modern)S.declare=declareReach;else {declare=declareReach;handOptions=choices(S.players[0].h)}render()},{modern,declareReach});
  }else await page.evaluate(({modern,turn,tiles,reached,declareReach,preserveEpoch})=>{
   if(modern){if(!preserveEpoch)serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=turn;S.pending=null;S.dealStep=WIN_SIZE;const p=S.players[0];p.hand=tiles;p.drawn=turn===0?tiles.at(-1):null;p.melds=[];p.meldSources=[];p.river=[];p.reach=reached;S.declare=declareReach;clearFlash();$('round-banner').classList.add('hide')}
   else {if(!preserveEpoch)epoch++;stopClock();closePop();S.phase='turn';S.turn=turn;const p=S.players[0];p.h=tiles;p.drawn=turn===0;p.reach=reached;p.d=[];declare=declareReach;handOptions=turn===0?choices(p.h):[]}
   selected=inspectIndex=-1;reachSkipped=true;tsumoSkipped=true;render();
  },{modern,turn,tiles,reached,declareReach,preserveEpoch});
  await tile(0).waitFor();
 };
 const press=async i=>{const box=await tile(i).boundingBox();assert(box);const x=box.x+box.width/2,y=box.y+box.height/2;await page.mouse.move(x,y);await page.mouse.down();return {x,y}};
 const release=async({x,y},swipe=true)=>{if(swipe)await page.mouse.move(x,y-55,{steps:4});await page.mouse.up()};
 const assertNoDiscard=async(n)=>{const st=await state();assert.equal(st.count,n);assert.equal(st.river,0);assert.equal(st.packets.length,0)};
 const assertDiscard=async(n,i,reach=false)=>{
  const st=await state();
  if(online){assert.equal(st.packets.length,1);assert.equal(st.packets[0].index,i);assert.equal(st.packets[0].reach,reach);assert(action(g,'p0',st.packets[0],g.phaseStart+1,true),'real Worker rejected valid packet')}
  else{assert.equal(st.count,n-1);assert.equal(st.river,1)}
 };
 return {ctx,page,errors,tile,feed,press,release,state,assertNoDiscard,assertDiscard,modern,own:[...hand,draw]};
}
test('gestures cannot cross a turn/snapshot; fresh tap and swipe still work in every edition, CPU and online',async()=>{
 for(const mode of modes)for(const online of [false,true]){
  const [edition,url,game,m,suffix,hand,draw]=mode,f=await fixture(...mode,online);
  try{
   await f.feed(1,hand);
   const handColors=()=>f.page.evaluate(()=>[...document.querySelectorAll('#handrow .handtile .art')].map(el=>[getComputedStyle(el).filter,getComputedStyle(el).backgroundColor]));
   const colors=await handColors();await f.tile(0).tap();assert.equal((await f.state()).inspectIndex,0);await f.assertNoDiscard(hand.length);assert.deepEqual(await handColors(),colors);
   await f.tile(0).tap();assert.equal((await f.state()).inspectIndex,-1);
   await f.page.evaluate(()=>window.heldNode=document.querySelector('#handrow .handtile[data-i="0"]'));
   const held=await f.press(0);await f.feed(0,f.own,false,false,true);
   assert(await f.page.evaluate(()=>window.heldNode===document.querySelector('#handrow .handtile[data-i="0"]')),'fixture must preserve the actual DOM node');
   await f.release(held);await f.assertNoDiscard(f.own.length);
   await f.release(await f.press(0));await f.assertDiscard(f.own.length,0);
   assert.deepEqual(f.errors,[]);
  }finally{await f.ctx.close()}
 }
});
test('Plus8/DX11 cancel, replacement, keyboard, two-tap and legal reach discard preserve the original controls',async()=>{
 for(const mode of modes.slice(2))for(const online of [false,true]){
  const f=await fixture(...mode,online);
  try{
   await f.feed(0,f.own);
   let held=await f.press(0);
   await f.tile(0).evaluate(el=>el.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,bubbles:true})));
   await f.release(held);await f.assertNoDiscard(f.own.length);
   held=await f.press(0);
   await f.tile(0).evaluate(el=>el.dispatchEvent(new PointerEvent('lostpointercapture',{pointerId:1,bubbles:true})));
   await f.release(held);await f.assertNoDiscard(f.own.length);
   // Unrelated pointer release cannot steal the actual pointer's gesture.
   held=await f.press(0);
   await f.tile(0).evaluate(el=>el.dispatchEvent(new PointerEvent('pointerup',{pointerId:987,button:0,clientY:0,bubbles:true})));
   await f.assertNoDiscard(f.own.length);await f.release(held);await f.assertDiscard(f.own.length,0);
   await f.feed(0,f.own);
   // Press the same slot on an older hand. A changed physical tile order must
   // not become a discard in a still-own-turn render.
   held=await f.press(0);
   const changed=[f.own[1],f.own[0],...f.own.slice(2)];await f.feed(0,changed,false,false,true);
   await f.release(held);await f.assertNoDiscard(changed.length);
   await f.tile(1).tap();assert.equal((await f.state()).selected,1);await f.assertNoDiscard(changed.length);
   await f.tile(1).tap();await f.assertDiscard(changed.length,1);
   await f.feed(0,f.own);
   await f.tile(0).focus();await f.tile(0).press('Enter');assert.equal((await f.state()).selected,0);await f.assertNoDiscard(f.own.length);
   await f.tile(0).press('Space');await f.assertDiscard(f.own.length,0);
   // Actual tenpai hand with a valid extra discard, not a fabricated legal flag.
   const dx=mode[0]==='dx',ready=dx?[0,1,2,9,10,11,18,19,20,27,28]:[0,1,2,7,8,9,21,22];
   await f.feed(0,ready,false,true);const last=ready.length-1;
   assert.equal(await f.tile(last).getAttribute('data-discardable'),'true');
   const illegal=f.page.locator('#handrow .handtile[data-discardable="false"]').first();
   const wrong=Number(await illegal.getAttribute('data-i'));await f.release(await f.press(wrong));await f.assertNoDiscard(ready.length);
   await f.release(await f.press(last));await f.assertDiscard(ready.length,last,true);
   assert.deepEqual(f.errors,[]);
  }finally{await f.ctx.close()}
 }
});
