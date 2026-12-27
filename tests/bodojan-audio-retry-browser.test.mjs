import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
import {Music} from '../games/bodojan/bgm.mjs';
import {GameAudio} from '../games/bodojan/game-audio.mjs';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.m4a':'audio/mp4','.mp3':'audio/mpeg'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/plus/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=user-gesture-required'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const tick=()=>new Promise(r=>setImmediate(r));
test('an online/visibility recovery reopens exhausted network retries, but not policy denial',async()=>{
 let attempts=0,allow=false;
 const media={paused:true,play(){attempts++;if(!allow)return Promise.reject(Error('media failed'));this.paused=false;return Promise.resolve()},pause(){this.paused=true},removeAttribute(){}};
 const m=new Music({media});m.setTrack('match');m.gesture();await tick();clearTimeout(m.retryTimer);m.retryTimer=null;
 m.retries=3;m.retryLoad();assert.equal(m.retryBlocked,true);
 allow=true;m.recover(true);await tick();assert.equal(attempts,2);assert.equal(m.retryBlocked,false);
 m.media.pause();m.blocked=true;m.recover(true);await tick();assert.equal(attempts,2);assert.equal(m.blocked,true)
});
test('queued voice cannot be mistaken for a completed playback when stopped or evicted',()=>{
 const done=[],context={state:'suspended',currentTime:0};
 const player={context,unlock:()=>new Promise(()=>{}),stop(){}};
 const game=new GameAudio({player,voices:{load:async()=>({duration:1}),failed:new Set()}});
 game.gesture();assert(game.playVoice('title-plus',false,null,ok=>done.push(ok)));
 game.stop();assert.deepEqual(done,[false]);assert(game.playVoice('title-plus',false,null,ok=>done.push(ok)));
 for(let i=0;i<24;i++)game.play('deal',0);
 assert.deepEqual(done,[false,false])
});
test('Plus title failed voice retries on the next trusted tap; CPU match uses the unlocked parent',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:720},isMobile:true,hasTouch:true});
 try{
  await ctx.addInitScript(()=>localStorage.setItem('bodojan.audio',JSON.stringify({enabled:true,bgmEnabled:false,master:55,cv:'ichika'})));
  const p=await ctx.newPage();await p.goto(base);
  await p.waitForFunction(()=>window.BodojanSE&&window.BodojanBGM);
  await p.evaluate(()=>{window.titleAttempts=0;window.gameCues=[];const g=window.BodojanSE,original=g.playVoice.bind(g),play=g.play.bind(g);g.playVoice=(id,preview,cv,cb)=>{if(id==='title-plus'&&!preview){window.titleAttempts++;queueMicrotask(()=>cb?.(titleAttempts>1));return true}return original(id,preview,cv,cb)};g.play=(...args)=>{window.gameCues.push(args);return play(...args)}});
  await p.locator('.plus-home-title p').tap();await p.waitForTimeout(100);
  assert.equal(await p.evaluate(()=>plusTitlePlayed),false);
  await p.locator('.plus-home-title p').tap();await p.waitForFunction(()=>plusTitlePlayed===true);
  await p.locator('.plus-home-title p').tap();assert.equal(await p.evaluate(()=>titleAttempts),2);
  await p.locator('#home-start').tap();
  await p.frameLocator('#plus-match-frame').locator('#game').waitFor();
  const child=p.frames().find(x=>x.url().includes('/plus/play.html'));assert(child);
  await child.waitForFunction(()=>window.BodojanSE?.ready());
  assert(await child.evaluate(()=>window.BodojanSE===parent.BodojanSE));
  await p.waitForFunction(()=>gameCues.some(x=>x[0]==='start'&&x[3]==='start'),{},{timeout:10000});
  assert.equal(await child.locator('[data-bodojan-audio-retry]').isVisible(),false);
 }finally{await ctx.close()}
});
test('a direct/reconnected Plus room with no prior tap exposes only a nonblocking audio retry; tap restores actual Web Audio',async()=>{
 const ctx=await browser.newContext({viewport:{width:780,height:299},isMobile:true,hasTouch:true});
 try{
  await ctx.addInitScript(()=>{localStorage.setItem('bodojan.audio',JSON.stringify({enabled:true,bgmEnabled:false,master:55,cv:'ichika'}));sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=FakeSocket});
  const p=await ctx.newPage();await p.goto(base+'play.html?online=1&room=1234');
  await p.waitForFunction(()=>window.testSocket?.onmessage);
  const now=Date.now(),members=[{id:'p0',name:'あなた',connected:true},{id:'p1',name:'ゲスト',connected:true}];
  const g=createBodojanPlus(members,'p0',now);assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,action:'begin'},now+1));assert(advanceBodojanPlus(g,g.deadline));g.turn=g.dealer=0;
  const room={code:'1234',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:bodojanPlusView(g,'p0',Date.now())};
  await p.evaluate(room=>testSocket.onmessage({data:JSON.stringify({type:'room',room})}),room);
  await p.waitForFunction(()=>S?.phase==='turn');
  assert.equal(await p.evaluate(()=>BodojanSE.ready()),false);
  const settings=p.locator('#game > header button[onclick="openGameSettings()"]'),before=await settings.boundingBox();
  const retry=p.locator('[data-bodojan-audio-retry]');await retry.waitFor({state:'visible',timeout:5000});
  assert(await p.locator('#handrow').isVisible());assert.equal(await retry.count(),1);
  assert.equal(await retry.evaluate(e=>e.getAttribute('onclick')),'openGameSettings()');
  const after=await retry.boundingBox();for(const k of ['x','y','width','height'])assert(Math.abs(before[k]-after[k])<.25,JSON.stringify({before,after,k}));
  assert.equal(await p.locator('#bodojan-audio-retry').count(),0);
  await retry.tap();await p.waitForFunction(()=>BodojanSE.ready());await retry.waitFor({state:'hidden',timeout:3000});
  assert.equal(await settings.textContent(),'設定');
  assert.equal(await p.evaluate(()=>BodojanSE.player.context.state),'running');
 }finally{await ctx.close()}
});
