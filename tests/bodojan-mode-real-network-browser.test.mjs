// Opt-in: run with BODO_TEST_API=http://localhost:8789 against a freshly
// started local Wrangler Worker, or BODO_TEST_PRODUCTION=1 for the deployed
// public application. No fake WebSocket, forced deal or mock room is used.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const prod=process.env.BODO_TEST_PRODUCTION==='1',api=process.env.BODO_TEST_API;
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'};
const {chromium}=createRequire(import.meta.url)('playwright');
test('two separate browser clients create, join and play a real 11 tile room', {skip:!prod&&!api,timeout:150000},async()=>{
 let server,browser,host,guest;
 try{
  let site='https://houkago-gamebu.pages.dev';
  if(!prod){
   server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p==='/online/config.js'){res.writeHead(200,{'Content-Type':'text/javascript'}).end('window.HOUKAGO_ONLINE_API_URL='+JSON.stringify(api)+';');return}if(p.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
   await new Promise(r=>server.listen(8788,'127.0.0.1',r));site='http://127.0.0.1:8788';
  }
  const health=await fetch((prod?'https://houkago-online-api.kenkyo11.workers.dev':api)+'/api/health').then(r=>r.json());
  assert.equal(health.bodojanDX,true);assert.equal(health.bodojanDXRules,1);
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_PROXY&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{}),...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
  host=await browser.newContext({viewport:{width:648,height:277},isMobile:true,hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:!!process.env.BODO_PROXY});
  guest=await browser.newContext({viewport:{width:390,height:660},isMobile:true,hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:!!process.env.BODO_PROXY});
  // Avoid streaming music while testing communications; no game/audio code is replaced.
  for(const ctx of [host,guest])await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
  const hp=await host.newPage(),gp=await guest.newPage(),errors=[];
  for(const p of [hp,gp])p.on('pageerror',e=>errors.push(e.message));
  await hp.goto(site+'/online/?game=bodojan-dx&v=184');
  assert.equal(await hp.locator('#game').inputValue(),'bodojan-dx');
  await hp.locator('#nickname').fill('確認ホスト');await hp.locator('#create').tap();
  await hp.waitForFunction(()=>/^\d{4}$/.test(document.getElementById('room-code').textContent.trim()));
  const code=(await hp.locator('#room-code').textContent()).trim();assert.match(code,/^\d{4}$/);
  await gp.goto(site+'/online/?game=bodojan-plus&room='+code+'&v=184');
  await gp.locator('#nickname').fill('確認ゲスト');await gp.locator('#join').tap();
  await gp.waitForFunction(()=>document.getElementById('game-name').textContent==='ボド雀DX（11枚）');
  await Promise.all([hp.waitForFunction(()=>document.querySelectorAll('#members .member').length===2),gp.waitForFunction(()=>document.querySelectorAll('#members .member').length===2)]);
  await Promise.all([hp.locator('#ready').tap(),gp.locator('#ready').tap()]);
  await hp.locator('#start-secret').tap();
  const hf=hp.frameLocator('#board-online-frame'),gf=gp.frameLocator('#board-online-frame');
  await Promise.all([hf.locator('#plus-setup-settings').waitFor(),gf.locator('#plus-setup-settings').waitFor()]);
  assert.equal(await gf.locator('#plus-begin').count(),0);
  await gf.locator('#plus-setup-settings').tap();
  assert.equal(await gf.locator('#plus-apply').count(),0);
  await gf.locator('#plus-detail-back').tap();
  await hf.locator('#plus-setup-settings').tap();
  await hf.locator('#plus-seats').selectOption('2');await hf.locator('#plus-length').selectOption('0');await hf.locator('#plus-limit').selectOption('30');
  assert.equal(await hf.locator('[data-plus-pick]').count(),10);
  await hf.locator('#plus-apply').tap();await hf.locator('#plus-setup-settings').waitFor();
  await hf.locator('#plus-begin').tap();
  const child=p=>p.frames().find(f=>/\/dx\/play(?:\.html)?(?:[?#]|$)/.test(f.url()));
  await Promise.all([hf.locator('#handrow .handtile').first().waitFor(),gf.locator('#handrow .handtile').first().waitFor()]);
  const a=child(hp),b=child(gp);assert(a&&b);
  await Promise.all([a.waitForFunction(()=>S?.phase==='turn'),b.waitForFunction(()=>S?.phase==='turn')]);
  const state=f=>f.evaluate(()=>({n:S.n,tileTypes:activeTileTypes,winSize:WIN_SIZE,own:S.players[0].hand.slice(),other:S.players[1].hand.slice(),round:S.round,wall:S.deck.length,turn:S.turn,picks:picks.length,river:S.players.reduce((n,p)=>n+p.river.length,0)}));
  let x=await state(a),y=await state(b);
  assert.equal(x.winSize,11);assert.equal(y.winSize,11);assert.equal(x.tileTypes,34);assert.equal(y.tileTypes,34);assert.equal(x.n,2);assert.equal(x.picks,10);
  assert(x.own.every(Number.isInteger)&&y.own.every(Number.isInteger));assert(x.other.every(v=>v===null)&&y.other.every(v=>v===null));assert.equal(x.wall,y.wall);assert.equal(x.own.length+y.own.length,21);
  // Act on the real human turn. A visible reach/tsumo prompt can be skipped
  // in order to exercise actual tile disposal. No server state is mutated.
  const turn=x.turn===0?a:b,frame=x.turn===0?hf:gf;
  const skip=frame.locator('#decision button').filter({hasText:/スキップ/}).first();
  if(await skip.isVisible())await skip.tap();
  await turn.waitForFunction(()=>S?.phase==='turn'&&S.turn===0&&!getMode());
  const tile=frame.locator('#handrow .handtile[data-i]').last();await tile.tap();await tile.tap();
  await Promise.all([a.waitForFunction(()=>S.players.some(p=>p.river.length>0)),b.waitForFunction(()=>S.players.some(p=>p.river.length>0))]);
  x=await state(a);y=await state(b);assert.equal(x.river,y.river);assert(x.river>=1);
  // Host asks to stop the match and returns both participants to the room.
  await hf.locator('header button').filter({hasText:/^設定$/}).tap();
  await hf.locator('#series-online-stop').tap();await hf.locator('#series-exit-yes').tap();
  await Promise.all([hp.locator('#board-online-frame').waitFor({state:'detached'}),gp.locator('#board-online-frame').waitFor({state:'detached'})]);
  await Promise.all([hp.waitForFunction(code=>document.getElementById('room-code')?.textContent.trim()===code,code),gp.waitForFunction(code=>document.getElementById('room-code')?.textContent.trim()===code,code)]);
  assert.equal((await hp.locator('#room-code').textContent()).trim(),code);
  assert.equal(await hp.locator('#board-online-frame').count(),0);assert.equal(await gp.locator('#board-online-frame').count(),0);
  hp.on('dialog',d=>d.accept());gp.on('dialog',d=>d.accept());await gp.locator('#leave').tap();await hp.locator('#leave').tap();
  assert.deepEqual(errors,[]);
 }finally{await host?.close();await guest?.close();await browser?.close();if(server)await new Promise(r=>server.close(r))}
});
