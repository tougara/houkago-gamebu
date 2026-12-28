// Opt-in: disposable, independently authenticated production rooms only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const enabled=process.env.BODO_TEST_PRODUCTION==='1';
const site='https://houkago-gamebu.pages.dev';
const modes=[['bodojan','classic'],['bodojan','blacklist'],['bodojan-plus',''],['bodojan-dx','']];
for(const [game,edition] of modes)test('real exit and restart '+(edition||game),{skip:!enabled,timeout:180000},async()=>{
 let browser;const contexts=[],pages=[],errors=[],sessions=[];
 const api='https://houkago-online-api.kenkyo11.workers.dev';
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_PROXY&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{}),...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
  for(let i=0;i<(game==='bodojan-dx'?3:2);i++){
   const c=await browser.newContext({viewport:i===0?{width:648,height:277}:{width:390,height:660},isMobile:true,hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:!!process.env.BODO_PROXY});contexts.push(c);
   await c.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
   const p=await c.newPage();pages.push(p);p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>d.accept());
  }
  const [host,guest,watcher]=pages,entry=site+'/online/?game='+game+'&edition='+edition+'&v=192';
  await host.goto(entry);await host.locator('#nickname').fill('終了確認ホスト');await host.locator('#create').tap();
  await host.waitForFunction(()=>/^\d{4}$/.test(document.getElementById('room-code').textContent.trim()));
  const code=(await host.locator('#room-code').textContent()).trim();
  sessions.push(await host.evaluate(()=>JSON.parse(sessionStorage.getItem('houkago-online-session-v1'))));
  await guest.goto(entry+'&room='+code);await guest.locator('#nickname').fill('終了確認ゲスト');await guest.locator('#join').tap();
  await guest.waitForFunction(()=>document.querySelectorAll('#members .member').length===2);
  sessions.push(await guest.evaluate(()=>JSON.parse(sessionStorage.getItem('houkago-online-session-v1'))));
  if(watcher){
   await watcher.goto(entry+'&room='+code);await watcher.locator('#nickname').fill('終了確認観戦');await watcher.locator('#join-spectator').tap();
   await watcher.waitForFunction(()=>document.querySelectorAll('#members .member').length===3);
   sessions.push(await watcher.evaluate(()=>JSON.parse(sessionStorage.getItem('houkago-online-session-v1'))));
  }
  const frame=p=>p.frameLocator('#board-online-frame');
  const set=game==='bodojan'?'#bodo-setup-settings':'#plus-setup-settings',begin=game==='bodojan'?'#bodo-begin':'#plus-begin';
  async function start(){
   await Promise.all([host,guest].map(p=>p.locator('#ready').tap()));
   await host.locator('#start-secret').tap();
   await Promise.all(pages.map(p=>p.locator('#board-online-frame').waitFor()));
   await Promise.all([frame(host).locator(set).waitFor(),frame(guest).locator(set).waitFor()]);
   await frame(host).locator(begin).tap();
   await Promise.all([host,guest].map(p=>frame(p).locator('#handrow .handtile').first().waitFor()));
   await Promise.all([host,guest].map(p=>p.frames().find(f=>f.url().includes('/games/bodojan/')).waitForFunction(()=>S?.phase==='turn')));
  }
  async function back(p,n){
   await p.locator('#board-online-frame').waitFor({state:'detached',timeout:15000});
   await p.waitForFunction(({code,n})=>document.getElementById('room-code')?.textContent.trim()===code&&document.querySelectorAll('#members .member').length===n&&!document.querySelector('main').inert,{code,n});
  }
  const settings=(p)=>frame(p).locator('header button').filter({hasText:/^設定$/});
  await start();
  await settings(guest).tap(); // Guest is reading a modal when the host ends.
  await settings(host).tap();await frame(host).locator('#series-online-stop').tap();await frame(host).locator('#series-exit-yes').tap();
  await Promise.all(pages.map(p=>back(p,pages.length)));
  await Promise.all([host,guest].map(p=>p.waitForFunction(()=>!document.getElementById('ready').disabled)));
  await start(); // A genuine second match, not merely a detached iframe.
  await settings(guest).tap();await frame(guest).locator('#series-online-leave').tap();await frame(guest).locator('#series-exit-yes').tap();
  await guest.locator('#board-online-frame').waitFor({state:'detached',timeout:15000});
  await guest.locator('#entry').waitFor({state:'visible'});
  await Promise.all([host,...(watcher?[watcher]:[])].map(p=>back(p,pages.length-1)));
  assert.deepEqual(errors,[]);
 }finally{
  for(let i=0;i<sessions.length;i++)try{await fetch(api+'/api/rooms/'+sessions[i].code+'/exit',{method:'POST',headers:{'content-type':'application/json',origin:site},body:JSON.stringify({token:sessions[i].token,mode:'leave'})})}catch{}
  for(const c of contexts)await c.close();await browser?.close()
 }
});
