import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {OnlineRoom} from '../worker/src/index.js';
import {advanceBodojan} from '../worker/src/bodojan-engine.js';
import {advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
import {advanceBodojanDX} from '../worker/src/bodojan-dx-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let file=resolve(root,'.'+path);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(path.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
async function fixture(gameId){
 const data=new Map(),sockets=[],storage={alarm:null,async get(k){return data.get(k)},async put(k,v){data.set(k,structuredClone(v))},async setAlarm(t){this.alarm=t}};
 const room=new OnlineRoom({storage,getWebSockets:()=>sockets,blockConcurrencyWhile:f=>f()},{}),req=(path,body)=>new Request('https://internal'+path,{method:'POST',body:JSON.stringify(body)});
 const host=await(await room.fetch(req('/create',{name:'ホスト',gameId,code:'1234'}))).json(),guest=await(await room.fetch(req('/join',{name:'ゲスト'}))).json();
 for(const p of [host,guest])sockets.push({id:p.id,events:[],deserializeAttachment(){return {id:this.id}},send(s){this.events.push(JSON.parse(s))},close(){}});
 const send=(i,data)=>room.webSocketMessage(sockets[i],JSON.stringify(data));
 for(let i=0;i<2;i++)await send(i,{type:'ready',ready:true});
 await send(0,{type:'bodojan-start'});
 const g=room.room.bodojan;
 const action=(i,action,extra={})=>send(i,{type:'bodojan-action',action,stamp:g.stamp,...extra});
 await action(0,'cv',{cv:'ichika',aka:true});await action(1,'cv',{cv:'kiho',aka:true});
 await action(0,'settings',{settings:{...g.settings,seats:4,length:0,limit:60}});
 return{room,g,sockets,storage,action,send,people:[host,guest]};
}
const stateOf=g=>JSON.parse(JSON.stringify(g,(k,v)=>k==='cv'?undefined:v));
test('all four online modes synchronize CV through the real signed-member dispatcher without changing gameplay or rematch', {timeout:120000},async()=>{
 for(const mode of ['classic','blacklist','plus','dx']){
  const plus=mode==='plus'||mode==='dx',game=plus?'bodojan-'+mode:'bodojan',f=await fixture(game),{room,g,sockets,storage,action}=f,pages=[],errors=[],sent=[0,0],eventCursor=[0,0];
  const feed=async()=>{
   for(let i=0;i<2;i++)for(const msg of sockets[i].events.slice(eventCursor[i]))await pages[i].evaluate(msg=>window.testSocket.onmessage({data:JSON.stringify(msg)}),msg);
   for(let i=0;i<2;i++)eventCursor[i]=sockets[i].events.length;
  };
  const flush=async()=>{for(let i=0;i<2;i++){const messages=await pages[i].evaluate(n=>window.sent.slice(n),sent[i]);sent[i]+=messages.length;for(const m of messages)await f.send(i,m)}await feed()};
  try{
   for(let i=0;i<2;i++){
    const page=await browser.newPage({viewport:{width:i?390:648,height:i?660:330}});pages[i]=page;page.on('pageerror',e=>errors.push(mode+': '+e.message));
    await page.route(/\.(?:mp3|m4a|wav|pack)(?:\?|$)/,r=>r.abort());
    await page.addInitScript(({id,cv})=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id,token:'a'.repeat(64)}));localStorage.setItem('bodojan.audio',JSON.stringify({cv,enabled:true,master:55,voice:100}));window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){window.sent.push(JSON.parse(s))}close(){this.readyState=3}}window.WebSocket=FakeSocket},{id:f.people[i].id,cv:i?'kiho':'ichika'});
    await page.goto(base+(plus?mode+'/play.html':'')+'?online=1&room=1234&edition='+mode);await page.waitForFunction(()=>!!window.testSocket?.onmessage);
    eventCursor[i]=sockets[i].events.length-1;
   }
   await feed();for(const page of pages)await page.locator(plus?'#plus-setup-settings':'#bodo-setup-settings').waitFor();
   if(mode==='dx'){
    for(const page of pages){await page.locator('#plus-setup-settings').click();assert.match(await page.locator('#panel').innerText(),/和了役/);assert.doesNotMatch(await page.locator('#panel').innerText(),/ポン後の役/);await page.locator('#plus-detail-back').click()}
   }
   await flush();await action(0,'begin',{aka:true});await feed();
   const advance=mode==='dx'?advanceBodojanDX:plus?advanceBodojanPlus:advanceBodojan;
   assert(advance(g,g.deadline));assert.equal(g.phase,'turn');await room.ctx.storage.setAlarm(g.deadline);room.broadcast();await feed();
   for(const page of pages)await page.waitForFunction(()=>S?.phase==='turn');
   // Select via the real settings entry and actual image-based CV picker.
   const hp=pages[0],gp=pages[1];
   await hp.locator('header button').filter({hasText:/^設定$/}).click();await hp.locator('#series-online-audio').click();
   await hp.locator('.bodo-cv-open:visible').click();await hp.locator('[data-cv-choice=momo]').click();
   assert.equal(await hp.evaluate(()=>JSON.parse(localStorage.getItem('bodojan.audio')).cv),'momo');
   await gp.evaluate(()=>{window.cvBeforeS=S;window.cvBeforeSelected=selected});
   const before=stateOf(g),beforeAlarm=storage.alarm,oldCpu=g.players.filter(p=>p.cpu).map(p=>p.cv);
   assert.equal(await hp.evaluate(()=>window.sent.filter(m=>m.action==='cv'&&m.cv==='momo').length),1);
   await flush();assert.equal(g.players[0].cv,'momo');assert.equal(g.players[1].cv,'kiho');assert.deepEqual(stateOf(g),before);assert.equal(storage.alarm,beforeAlarm);
   assert.equal(sockets[0].events.at(-1).cvOnly,true);assert.equal(sockets[1].events.at(-1).room.bodojan.stamp,g.stamp);
   assert.equal(await gp.evaluate(plus=>plus?PlusAudio.playerCV(S.n-1):eventPlayerCV(S.n-1),plus),'momo');
   assert.equal(await hp.evaluate(plus=>plus?PlusAudio.playerCV(0):eventPlayerCV(0),plus),'momo');
   assert.equal(await gp.evaluate(()=>S===window.cvBeforeS&&selected===window.cvBeforeSelected),true);
   const cpu=g.players.filter(p=>p.cpu).map(p=>p.cv);assert.equal(new Set(cpu).size,cpu.length);assert.ok(!cpu.includes('momo')&&!cpu.includes('kiho'));
   for(let j=0;j<cpu.length;j++)if(oldCpu[j]!=='momo')assert.equal(cpu[j],oldCpu[j]);
   const count=await hp.evaluate(()=>window.sent.filter(m=>m.action==='cv').length);room.broadcast();await feed();assert.equal(await hp.evaluate(()=>window.sent.filter(m=>m.action==='cv').length),count);
   // Invalid/forged values never change another player; stale stamp is harmless
   // for this presentation-only preference. The alarm must not advance a turn.
   const oldDeadline=g.deadline,expired=Date.now()-1;g.deadline=expired;const oldStamp=g.stamp;
   await action(0,'cv',{cv:'yudai',id:g.players[1].id,stamp:-1});assert.equal(g.players[0].cv,'yudai');assert.equal(g.players[1].cv,'kiho');assert.equal(g.stamp,oldStamp);assert.equal(g.deadline,expired);assert.equal(storage.alarm,beforeAlarm);
   await action(1,'cv',{cv:'invalid'});assert.equal(g.players[1].cv,'kiho');g.deadline=oldDeadline;
   // Complete the existing game with the actual engine's timer steps,
   // and rematch with the updated preference intact.
   let steps=0;while(g.phase!=='result'&&steps++<1500){assert(advance(g,g.deadline))}
   assert.equal(g.phase,'result');
   if(!plus){assert(g.finished);g.resultReadyAt=Date.now()-1;await action(0,'next');assert.equal(g.phase,'end')}
   else assert(g.plan.finished);
   g.resultReadyAt=Date.now()-1;await action(0,'rematch',{aka:true});
   assert.equal(g.phase,'opening');assert.equal(g.players[0].cv,'yudai');assert.equal(g.players[1].cv,'kiho');assert.ok(g.players.filter(p=>p.cpu).every(p=>!['kiho','yudai'].includes(p.cv)));
   assert.deepEqual(errors,[]);
  }finally{for(const page of pages)await page.close()}
 }
});
