// Opt-in, disposable production rooms; never touches an existing user's room.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const site='https://houkago-gamebu.pages.dev',api='https://houkago-online-api.kenkyo11.workers.dev';
const enabled=process.env.BODO_TEST_PRODUCTION==='1';
const game=process.env.BODO_OBSERVER_GAME||'bodojan-plus';
test('real production observer host plus four independently authenticated active seats', {skip:!enabled,timeout:120000},async()=>{
 let browser; const contexts=[],pages=[],sessions=[],errors=[];
 const post=(page,path,body)=>page.evaluate(async({api,path,body})=>{const r=await fetch(api+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:r.status,...await r.json()}},{api,path,body});
 const waitRoom=(p,phase)=>p.waitForFunction(phase=>window.fixtureRoom?.phase===phase,phase);
 const send=(p,msg)=>p.evaluate(msg=>window.fixtureSocket.send(JSON.stringify(msg)),msg);
 const connect=async(p,s)=>{await p.evaluate(({api,s})=>{window.fixtureRoom=null;const ws=new WebSocket(api.replace(/^http/,'ws')+'/api/rooms/'+s.code+'/ws?token='+encodeURIComponent(s.token));window.fixtureSocket=ws;ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.room)window.fixtureRoom=msg.room;};},{api,s});await p.waitForFunction(()=>!!window.fixtureRoom)};
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{}),...(process.env.BODO_PROXY==='1'&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
  for(let i=0;i<5;i++){
   const context=await browser.newContext({viewport:{width:i===0?844:390,height:i===0?390:660},ignoreHTTPSErrors:process.env.BODO_PROXY==='1',reducedMotion:'reduce'});contexts.push(context);const p=await context.newPage();pages.push(p);p.on('pageerror',e=>errors.push(e.message));await context.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());await p.goto(site+'/online/?game='+game+'&v=180')
  }
  const host=await post(pages[0],'/api/rooms',{name:'確認観戦ホスト',gameId:game,spectator:true});assert(host.ok,JSON.stringify(host));sessions.push(host);assert.equal(host.room.spectators[0].id,host.id);
  for(let i=1;i<5;i++){const s=await post(pages[i],'/api/rooms/'+host.code+'/join',{name:'確認対局'+i});assert(s.ok,JSON.stringify(s));sessions.push(s)}
  const full=await post(pages[0],'/api/rooms/'+host.code+'/join',{name:'満員テスト',spectator:true});assert(!full.ok);
  await Promise.all(pages.map((p,i)=>connect(p,sessions[i])));
  await Promise.all(pages.slice(1).map(p=>send(p,{type:'ready',ready:true})));
  await pages[0].waitForFunction(()=>window.fixtureRoom?.allReady===true&&window.fixtureRoom.members.length===4);
  await send(pages[0],{type:'bodojan-start'});await Promise.all(pages.map(p=>waitRoom(p,'bodojan')));
  if(game!=='bodojan')await Promise.all(pages.slice(1).map(p=>send(p,{type:'bodojan-action',action:'cv',cv:'ichika',aka:true,tsuuiisou:true,honorUnified:true,dx:true})));
  await pages[0].evaluate(s=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:s.code,id:s.id,token:s.token,name:'確認観戦ホスト'}));window.fixtureSocket.close()},host);
  await pages[0].goto(site+'/games/bodojan/spectator/?v=1&edition=classic&room='+host.code);
  await pages[0].locator('#host-settings').waitFor();
  await pages[0].locator('#host-settings').click();await pages[0].locator('#hs-length').selectOption('0');await pages[0].locator('#hs-seats').selectOption('4');await pages[0].locator('#host-save').click();
  await pages[1].waitForFunction(()=>window.fixtureRoom?.bodojan?.settings.length===0);
  await pages[0].locator('#host-begin').click();
  await Promise.all(pages.slice(1).map(p=>p.waitForFunction(()=>window.fixtureRoom?.bodojan?.phase==='turn')));
  await pages[0].locator('#seat-3').waitFor();
  // Every seat is selectable; verify its actual physical tiles against the
  // owner's authenticated snapshot rather than a guessed hand count.
  for(let i=0;i<4;i++){
   const snap=await pages[i+1].evaluate(()=>window.fixtureRoom.bodojan);
   assert.equal(snap.players.filter(p=>Array.isArray(p.hand)).length,1);
   if(snap.akaTiles)assert.equal(snap.akaTiles.players.filter(p=>Array.isArray(p.hand)).length,1);
   const me=snap.players.findIndex(p=>p.id===sessions[i+1].id),expected=snap.akaTiles?.players[me]?.hand??snap.players[me].hand;
   await pages[0].locator('#seat-'+me).click();
   const got=await pages[0].locator('#hand .tile[data-tile]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.tile)));
   assert.deepEqual(got,expected);
  }
  const snapshot=await pages[1].evaluate(()=>window.fixtureRoom.bodojan),turn=snapshot.turn,who=snapshot.players[turn].id,actor=pages[sessions.findIndex(s=>s.id===who)];
  const own=await actor.evaluate(()=>window.fixtureRoom.bodojan),hand=own.players.find(p=>p.hand).hand;
  await send(actor,{type:'bodojan-action',action:'discard',index:hand.length-1,reach:false,stamp:own.stamp});
  await pages[0].waitForFunction(i=>document.querySelector('#seat-'+i+' .river [data-tile]')!==null,turn);
  await pages[0].locator('#host-stop').click();await pages[0].locator('#confirm-leave').click();
  await Promise.all(pages.slice(1).map(p=>waitRoom(p,'lobby')));
  console.log(game,'5 clients: 4 private hands, viewer selected all 4, settings/begin/discard/stop verified');
  assert.deepEqual(errors,[]);
 }finally{
  for(let i=sessions.length-1;i>=0;i--)try{await post(pages[i],'/api/rooms/'+sessions[i].code+'/exit',{token:sessions[i].token,mode:'leave'})}catch{};
  for(const ctx of contexts)await ctx.close();await browser?.close()
 }
});
