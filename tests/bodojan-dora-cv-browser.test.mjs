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
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let f=resolve(root,'.'+path);if(!f.startsWith(root+sep)){res.writeHead(403).end();return}if(path.endsWith('/'))f=resolve(f,'index.html');try{const data=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(data)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
test('new recordings decode, and the actual character preview button reaches dora discard in each edition',async()=>{
 for(const [edition,cv] of [['blacklist','yudai'],['classic','kiho'],['plus','ichika'],['blacklist','momo'],['classic','momo'],['plus','momo']]){
  const ctx=await browser.newContext({viewport:{width:393,height:665}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await ctx.addInitScript(({edition,cv})=>{if(edition==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');localStorage.setItem('bodojan.audio',JSON.stringify({cv,enabled:true,bgmEnabled:false,master:55,voice:100}))},{edition,cv});
   await page.goto(base+(edition==='plus'?'plus/':'?layoutTest=home'));
   if(edition!=='plus'&&await page.locator('[data-title-enter]').count())await page.locator('[data-title-enter]').click();
   await page.waitForFunction(()=>!!window.BodojanSE?.getCVBank);
   await page.locator('.bodo-cv-open:visible').first().click();
   await page.locator('.bodo-cv-dialog[open]').waitFor();
   const audition=page.locator('[data-cv-audition]');
   await page.evaluate(()=>{const e=window.BodojanSE;window.doraCalls=[];window.doraFinished=[];const original=e.playVoice.bind(e);e.playVoice=(id,preview,cv,done)=>{if(preview){window.doraCalls.push([id,cv]);if(id!=='dora-discard'){queueMicrotask(()=>done?.(true));return true}return original(id,preview,cv,ok=>{window.doraFinished.push(ok);done?.(ok)})}return original(id,preview,cv,done)}});
   for(let j=0;j<15;j++){await audition.click();if(await page.evaluate(()=>window.doraCalls.some(([id])=>id==='dora-discard')))break;await page.waitForTimeout(40)}
   assert(await page.evaluate(cv=>window.doraCalls.some(([id,c])=>id==='dora-discard'&&c===cv),cv));
   await page.waitForFunction(()=>window.doraFinished.includes(true),{},{timeout:8000});
   const decoded=await page.evaluate(async()=>{const e=window.BodojanSE;return await Promise.all([['yudai','reach'],['yudai','dora-discard'],['kiho','dora-discard'],['ichika','dora-discard'],['momo','dora-discard']].map(async([cv,id])=>{const b=e.getCVBank(cv);const clip=await b.load(id,e.player.context);return {cv,id,duration:clip?.duration||0,url:b.urls.get(id)?.href}}))});
   assert(decoded.every(x=>x.duration>.5),JSON.stringify(decoded));assert.match(decoded[0].url,/v=108/);
   assert.deepEqual(errors,[]);console.log(edition,cv,'actual preview completed',decoded.map(x=>[x.cv,x.id,x.duration.toFixed(2)]));
  }finally{await ctx.close()}
 }
});

test('actual offline discard and confirmed online discard route to the correct actor only once',async()=>{
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true]){
  const plus=edition==='plus',ctx=await browser.newContext({viewport:{width:640,height:245}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await ctx.addInitScript(({edition,online})=>{if(edition==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');localStorage.setItem('bodojan.audio',JSON.stringify({cv:online?'yudai':'momo',enabled:true,bgmEnabled:false,master:55,voice:100}));if(online){sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class WS{static OPEN=1;constructor(){this.readyState=1;window.auditSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=WS}},{edition,online});
   await page.goto(base+(plus?'plus/play.html':'')+(online?'?online=1&room=ABCD2345':'?layoutTest=home'));
   await page.waitForFunction(()=>!!window.BodojanSE?.getCVBank);
   await page.evaluate(()=>{window.played=[];const e=window.BodojanSE,original=e.play.bind(e);e.play=(...a)=>{window.played.push(a);return original(...a)}});
   if(online){
    const [create,advance,action,view]=plus?[createBodojanPlus,advanceBodojanPlus,bodojanPlusAction,bodojanPlusView]:[createBodojan,advanceBodojan,bodojanAction,bodojanView];
    const members=[{id:'p0',name:'自分',connected:true},{id:'p1',name:'相手',connected:true}],g=create(members,'p0',Date.now());
    assert(action(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));advance(g,g.deadline);g.turn=1;g.players[1].cv='momo';g.players[1].reach=false;
    if(plus){g.dora=0;g.players[1].hand=[0,1,2,3,4,5,6,0];g.players[1].drawn=0}
    else {g.dora=9;g.players[1].h=[0,1,2,3,4,5,6,7,9];g.players[1].drawn=true;g.initialDealer=false}
    const room=()=>({type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',Date.now())}});
    const first=room();assert(action(g,'p1',{stamp:g.stamp,action:'discard',index:plus?7:8,reach:false},g.phaseStart+1));const second=room();
    await page.waitForFunction(()=>!!window.auditSocket?.onmessage);
    await page.evaluate(({first,second})=>{window.auditSocket.onmessage({data:JSON.stringify(first)});window.auditSocket.onmessage({data:JSON.stringify(second)});window.auditSocket.onmessage({data:JSON.stringify(second)})},{first,second});
   } else if(plus){
    await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
    await page.evaluate(()=>{serial++;clearTimeout(restartTimer);closeDialog();document.body.classList.remove('plus-booting');S.turn=0;S.phase='turn';S.dora=0;Object.assign(S.players[0],{reach:false,hand:[0,1,2,3,4,5,6,0],melds:[],river:[]});applyDiscard(7,false)});
   }else{
    await page.evaluate(()=>{showLayoutPreview('clock',4);epoch++;stopClock();closePop();S.turn=0;S.phase='turn';S.dora=9;S.initialDealer=false;Object.assign(S.players[0],{reach:false,first:false,initial:false,h:[0,1,2,3,4,5,6,7,9]});reachSkipped=true;tsumoSkipped=true;discard(8,false)});
   }
   const hits=await page.evaluate(()=>window.played.filter(x=>x[0]==='discard'&&x[3]==='dora-discard'));
   assert.equal(hits.length,1,JSON.stringify({edition,online,hits}));assert.equal(hits[0][4],'momo');assert.deepEqual(errors,[]);console.log(edition,online?'online':'CPU','correct dora voice');
  }finally{await ctx.close()}
 }
});
