import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,webkit} from 'playwright';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const storeKey='houkago-online-session-v1', token='a'.repeat(64);
const previous={code:'9876',id:'old',token,name:'前の名前'};
const api=/\/api\/(health|rooms)(?:[/?].*)?$/;
let server,base;
const browsers=[];
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)&&file!==root)return res.writeHead(403).end();
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{
   const bytes=await readFile(file),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.png':'image/png','.webp':'image/webp'}[extname(file)]||'application/octet-stream';
   res.writeHead(200,{'Content-Type':mime});res.end(bytes);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{await Promise.all(browsers.map(b=>b.close()));await new Promise(r=>server?.close(r))});
const engines=[['chromium',chromium],...(process.env.BODO_TEST_WEBKIT==='1'?[['webkit',webkit]]:[])];
const snapshots=(code='1234',name='タブレット',id='host',gameId='bodo-battle-v4-standard')=>({code,gameId,phase:'lobby',hostId:id,maxPlayers:2,allReady:false,members:[{id,name,icon:'🐶',connected:true,ready:false}],spectators:[]});
const health={ok:true,bodoBattleHiddenSupport:true,bodoBattle:true,bodoBattleV2:true,bodoBattleV2Rules:2,bodoBattleV3:true,bodoBattleV3Rules:3,bodoBattleV4:true,bodoBattleV4Rules:4};
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'content-type'};
async function fixture(browser,w,h,{saved=null,slow=null,blockedStorage=false}={}){
 const context=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const page=await context.newPage(),errors=[],requests=[],messages=[],sockets=[];
 const state={slow,room:null};
 page.on('pageerror',e=>errors.push(e.message));
 if(saved||blockedStorage)await page.addInitScript(({saved,blockedStorage,storeKey})=>{
  if(saved&&!sessionStorage.getItem(storeKey))sessionStorage.setItem(storeKey,JSON.stringify(saved));
  if(blockedStorage){
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(this===window.sessionStorage)throw new DOMException('Storage disabled','SecurityError');return original.call(this,key,value)};
  }
 },{saved,blockedStorage,storeKey});
 await page.route(api,async route=>{
  const url=new URL(route.request().url()),method=route.request().method(),path=url.pathname;
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  const body=method==='POST'?route.request().postDataJSON():null;
  requests.push({path,method,body});
  // Leave the request pending. The actual app's 15-second deadline must
  // release the disabled buttons; no shortened timer is injected in tests.
  if(state.slow==='health'&&path==='/api/health'||state.slow==='post'&&path.includes('/api/rooms'))return;
  if(path==='/api/health')return route.fulfill({json:health,headers});
  const code=path.endsWith('/join')?path.split('/')[3]:'1234';
  state.room=snapshots(code,body?.name,'host',body?.gameId||new URL(page.url()).searchParams.get('game')||'bodo-battle-v4-standard');
  return route.fulfill({json:{ok:true,code,id:'host',token,room:state.room},headers});
 });
 await page.routeWebSocket(/\/api\/rooms\/[^/]+\/ws\?/,route=>{
  const code=new URL(route.url()).pathname.split('/')[3];sockets.push(code);
  state.room=state.room&&state.room.code===code?state.room:snapshots(code,previous.name,previous.id,'word-wolf');
  route.send(JSON.stringify({type:'welcome',room:state.room}));
  route.onMessage(data=>{
   const msg=JSON.parse(String(data));messages.push(msg);
   if(msg.type==='ready'){
    state.room.members[0].ready=msg.ready;route.send(JSON.stringify({type:'room',room:state.room}));
   }
  });
 });
 return {page,context,state,errors,requests,messages,sockets};
}
async function lobby(page,{title=true,query='?game=bodo-battle-v4-standard&v=220-bodo-v3'}={}){
 if(title){
  await page.goto(base+'/games/bodo-battle/?v=18',{waitUntil:'load'});await page.locator('#title-start').tap();
  await page.locator('[data-act=start-online]').tap();
  await page.waitForURL(u=>u.pathname==='/online/'&&u.searchParams.get('game')==='bodo-battle-v4-standard');
 }else await page.goto(base+'/online/'+query,{waitUntil:'load'});
 await page.locator('#entry').waitFor({state:'attached'});await page.locator('#entry-loader').waitFor({state:'hidden'});
}
async function hit(page,id){
 const l=page.locator(id);await l.scrollIntoViewIfNeeded();
 assert.ok(await l.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}),'target not occluded: '+id);
 return l;
}
async function typeName(page,text){
 const field=await hit(page,'#nickname');
 await field.tap();
 assert.equal(await field.evaluate(el=>document.activeElement===el),true,'native tap focuses name');
 await page.keyboard.insertText(text);
 assert.equal(await field.inputValue(),text);
}
async function finishEntry(f,id){
 await f.page.locator(id).waitFor({state:'visible'});
 await f.page.locator('#connection.connected').waitFor();
 await f.page.locator('#ready').tap();
 await f.page.waitForFunction(()=>document.querySelector('#ready').textContent.includes('取り消す'));
 assert.equal(f.messages.at(-1).type,'ready');
 assert.equal(await f.page.locator('#entry').isHidden(),true);
 assert.deepEqual(f.errors,[]);
}
for(const [engineName,engine] of engines)test(engineName+' real touch: BODOBAT tablet/phone entry, prior room, network failures',async()=>{
 const browser=await engine.launch({headless:true});browsers.push(browser);
 for(const [w,h] of [[768,1024],[1024,768],[800,600],[390,844],[844,390]]){
  const f=await fixture(browser,w,h);
  try{
   const {page}=f;await lobby(page);
   assert.equal(await page.locator('#game').inputValue(),'bodo-battle-v4-standard');
   assert.equal(await page.locator('main').evaluate(el=>el.inert),false);
   assert.equal(await page.locator('#create').isEnabled(),true);
   await typeName(page,'タブレット');
   // Resize to model the reduced visual area while an IME is open, using
   // the actual native input. Real physical IME requires a real device.
   const original=await page.locator('#nickname').elementHandle();
   await page.setViewportSize({width:w,height:Math.max(280,Math.floor(h*.60))});
   assert.equal(await original.evaluate(el=>el===document.getElementById('nickname')&&document.activeElement===el),true);
   await page.keyboard.insertText('日本語');
   assert.equal(await page.locator('#nickname').inputValue(),'タブレット日本語');
   await page.locator('#nickname').dispatchEvent('compositionstart',{data:''});
   await page.locator('#nickname').dispatchEvent('compositionend',{data:'日本語'});
   assert.equal(await page.locator('#nickname').evaluate(el=>document.activeElement===el),true);
   const icon=await hit(page,'#icons button:nth-child(2)');await icon.tap();
   assert.equal(await icon.evaluate(el=>el.classList.contains('selected')),true);
   await hit(page,'#game');await hit(page,'#create');
   await page.locator('#create').tap();
   await finishEntry(f,'#room-panel');
   assert.equal(f.requests.find(r=>r.path==='/api/rooms').body.name,'タブレット日本語');
   assert.equal(f.requests.find(r=>r.path==='/api/rooms').body.gameId,'bodo-battle-v4-standard');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  }finally{await f.context.close()}
 }
 // Explicit new-title link cannot silently reconnect to stale credentials.
 const old=await fixture(browser,1024,768,{saved:previous});
 try{
  await lobby(old.page);
  assert.equal(await old.page.locator('#entry').isVisible(),true);
  assert.equal(await old.page.locator('#resume-room-panel').isVisible(),true);
  assert.match(await old.page.locator('#resume-room-info').innerText(),/9876/);
  assert.equal(old.sockets.length,0);
  await old.page.locator('#resume-room').tap();
  await old.page.locator('#room-panel').waitFor();await old.page.locator('#connection.connected').waitFor();
  assert.deepEqual(old.sockets,['9876']);
  assert.equal(new URL(old.page.url()).searchParams.get('room'),'9876');
  await old.page.reload({waitUntil:'load'});
  await old.page.locator('#room-panel').waitFor();await old.page.locator('#connection.connected').waitFor();
  assert.deepEqual(old.sockets,['9876','9876']);
  assert.deepEqual(old.errors,[]);
 }finally{await old.context.close()}
 // Matching explicit room URL resumes; another invite retains its own code.
 const invite=await fixture(browser,768,1024,{saved:previous});
 try{
  await lobby(invite.page,{title:false,query:'?game=bodo-battle-v2&room=1234&v=210-bodo-v2'});
  assert.equal(await invite.page.locator('#entry').isVisible(),true);
  assert.equal(await invite.page.locator('#code').inputValue(),'1234');
  assert.equal(invite.sockets.length,0);
  await typeName(invite.page,'参加者');await invite.page.locator('#join').tap();
  await finishEntry(invite,'#room-panel');
  assert.equal(invite.requests.find(r=>r.path==='/api/rooms/1234/join').body.name,'参加者');
 }finally{await invite.context.close()}
 // Actual timeout, then another tap works without reloading. No test-altered timers.
 for(const slow of ['health','post']){
  const f=await fixture(browser,800,600,{saved:previous,slow});
  try{
   await lobby(f.page);await typeName(f.page,'再試行者');
   if(slow==='post'){await f.page.locator('#code').tap();await f.page.keyboard.insertText('1234')}
   const button=f.page.locator(slow==='health'?'#create':'#join');
   const started=Date.now();await button.tap();await f.page.locator('#notice').filter({hasText:'通信の応答がありません。'}).waitFor({timeout:22000});
   assert.ok(Date.now()-started>=14500,'real 15 second timeout, not a fake timer');
   assert.equal(await button.isEnabled(),true);
   assert.equal(await f.page.locator('#nickname').inputValue(),'再試行者');
   assert.equal(await f.page.locator('#entry').isVisible(),true);
   assert.deepEqual(await f.page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)),storeKey),previous);
   f.state.slow=null;await button.tap();await finishEntry(f,'#room-panel');
  }finally{await f.context.close()}
 }
 // Browser storage may be unavailable (private/sandboxed session). Report
 // before creating an unusable room rather than failing after server POST.
 const blocked=await fixture(browser,768,1024,{blockedStorage:true});
 try{
  await lobby(blocked.page);await typeName(blocked.page,'保存不可');await blocked.page.locator('#create').tap();
  await blocked.page.getByText('ブラウザの保存機能が使えません。',{exact:false}).waitFor();
  assert.equal(blocked.requests.length,0);assert.equal(await blocked.page.locator('#create').isEnabled(),true);
  assert.equal(await blocked.page.locator('#entry').isVisible(),true);assert.deepEqual(blocked.errors,[]);
 }finally{await blocked.context.close()}
});
