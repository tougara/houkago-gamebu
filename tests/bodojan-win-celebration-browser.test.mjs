import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.m4a':'audio/mp4'};
test('4 titles use 4 payout tiers for Ron/Tsumo, new non-musical SE, original CV and the same flash footprint',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const bytes=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'}).end(bytes)}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
  const url='http://127.0.0.1:'+server.address().port+'/games/bodojan/',samples=[];
  for(const mode of ['classic','blacklist','plus','dx']){
   const base=['classic','blacklist'].includes(mode),p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
   await p.goto(url+(base?'?layoutTest=home&edition='+mode:mode+'/play.html?cpu=1'));
   if(!base)await p.waitForFunction(()=>!!S);
   await p.waitForFunction(()=>!!window.BodojanSE);
   await p.evaluate(base=>{if(base){showLayoutPreview('clock',4);epoch++;stopClock();closePop();sound=true}else{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting')}window.BodojanSE.gesture();window.winSfx=[];const g=window.BodojanSE,old=g.play.bind(g);g.play=(...args)=>{window.winSfx.push(args);return old(...args)}},base);
   await p.waitForFunction(()=>window.BodojanSE.ready());
   for(const [width,height] of [[320,450],[390,720],[640,245],[844,390],[1024,768]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(50);
    for(const cue of ['ron','tsumo']){
     const variants=[];
     for(const [level,points] of [['standard',1000],['high',4000],['grand',8000],['legend',mode==='plus'?12000:16000]]){
      const v=await p.evaluate(({base,cue,points,mode})=>{
       const R=BodojanResults,level=R.winTier(points,mode==='plus'?'plus':'normal'),word=cue==='ron'?'ロン！':'ツモ！';window.winSfx.length=0;
       if(base)flash(word,0,false,true,level);else plusFlash(word,0,true,false,level);
       const f=$('flash');f.classList.add('winfx');for(const a of f.getAnimations()){a.pause();a.currentTime=500}
       const b=f.querySelector(':scope>span:last-child').getBoundingClientRect(),avatar=f.querySelector('.avatar').getBoundingClientRect(),gradient=getComputedStyle(f,'::before').backgroundImage;
       const id=R.winCue(cue,level),g=window.BodojanSE;const audioBuffer=g.player.buffer(id,'standard');return {tier:f.dataset.winTier,gradient,after:getComputedStyle(f,'::after').content,animation:getComputedStyle(f,'::after').animationName,cue:window.winSfx.at(-1)?.[0],voice:window.winSfx.at(-1)?.[3],duration:audioBuffer.duration,rect:[b.x,b.y,b.width,b.height,avatar.x,avatar.y,avatar.width,avatar.height],fit:b.left>=-1&&b.right<=innerWidth+1&&b.top>=-1&&b.bottom<=innerHeight+1&&avatar.left>=-1&&avatar.right<=innerWidth+1}
      },{base,cue,points,mode});
      assert.equal(v.tier,level);assert.equal(v.cue,level==='standard'?cue:cue+'-'+level);assert.equal(v.voice,cue);assert(v.fit,JSON.stringify({mode,width,height,cue,level,v}));
      if(level==='grand'||level==='legend'){assert.notEqual(v.after,'none');assert.equal(v.animation,'none')}
      variants.push(v);samples.push({mode,width,height,cue,level});
     }
     assert.equal(new Set(variants.map(v=>v.gradient)).size,4);assert(variants.every((v,i)=>i===0||v.duration>variants[i-1].duration));
     for(const v of variants.slice(1))assert.deepEqual(v.rect,variants[0].rect);
    }
   }
   // Actual game-result controller chooses the largest payout independent of winner ordering.
   await p.evaluate(base=>{if(base){flash('リーチ！',0,false,false)}else plusFlash('リーチ！',0,false);},base);
   assert.equal(await p.locator('#flash').getAttribute('data-win-tier'),null);
   assert.equal(await p.evaluate(()=>BodojanResults.maxWinTier([{points:1000},{points:16000}],w=>BodojanResults.winTier(w.points))),'legend');
   assert.deepEqual(errors,[]);await p.close()
  }
  console.log('Win celebration visual/audio conditions:',samples.length);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});

test('authoritative online win payouts select identical effects on peers without replaying on repeated snapshots',async()=>{
 const engines=[
  {id:'classic',game:'bodojan',...(await import('../worker/src/bodojan-engine.js')),base:true},
  {id:'blacklist',game:'bodojan',...(await import('../worker/src/bodojan-engine.js')),base:true},
  {id:'plus',game:'bodojan-plus',...(await import('../worker/src/bodojan-plus-engine.js'))},
  {id:'dx',game:'bodojan-dx',...(await import('../worker/src/bodojan-dx-engine.js'))}
 ];
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const bytes=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'}).end(bytes)}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const url='http://127.0.0.1:'+server.address().port+'/games/bodojan/',members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'参加者'+i,connected:true}));
  for(const m of engines){
   const suffix=m.base?'':m.id==='plus'?'Plus':'DX',make=m['createBodojan'+suffix],act=m['bodojan'+suffix+'Action'],view=m['bodojan'+suffix+'View'],advance=m['advanceBodojan'+suffix],g=make(members,'p0',1000);
   if(m.id==='dx')g.players.forEach(q=>q.dxReady=true);
   if(m.id==='plus')g.players.forEach(q=>{q.akaReady=true;q.tsuuiisouReady=true});
   assert(act(g,'p0',{stamp:g.stamp,action:'begin',...(m.id==='dx'?{dx:true}:{})},1001));assert(advance(g,g.deadline));
   g.turn=g.dealer=0;g.phase='turn';g.phaseStart=Date.now();g.deadline=g.phaseStart+300000;
   if(m.base){g.players[0].h=Array(9).fill(0);g.players[0].drawn=true;g.initialDealer=true}
   else if(m.id==='plus'){g.players[0].hand=[21,21,21,22,22,22,23,23];g.players[0].drawn=23;g.players[0].reach=false}
   else{g.players[0].hand=[31,31,31,32,32,32,33,33,33,27,27];g.players[0].drawn=27;g.hadCall=true}
   const room=id=>({code:'1234',gameId:m.game,phase:'bodojan',hostId:'p0',members,bodojan:view(g,id,g.phaseStart)});
   const peers=[];
   for(const id of ['p0','p1']){
    const ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'});await ctx.addInitScript(id=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id,token:'a'.repeat(64)}));class WS{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){this.readyState=3}}window.WebSocket=WS},id);
    await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url+(m.base?'?online=1&room=1234&edition='+m.id:m.id+'/play.html?online=1&room=1234'));
    await p.waitForFunction(()=>!!window.testSocket?.onmessage);await p.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),room(id));await p.waitForFunction(()=>S?.phase==='turn'&&!!window.BodojanSE);
    await p.evaluate(()=>{window.BodojanSE.gesture();window.winSfx=[];const g=window.BodojanSE,old=g.play.bind(g);g.play=(...args)=>{if(args[0].startsWith('tsumo'))window.winSfx.push(args);return old(...args)}});await p.waitForFunction(()=>window.BodojanSE.ready());peers.push({id,ctx,p,errors});
   }
   assert(act(g,'p0',{stamp:g.stamp,action:'tsumo'},g.phaseStart+1),m.id);assert.equal(g.phase,'result');
   const payout=m.base?g.result.wins[0].amount:g.results[0].points;
   assert(payout>=4000,JSON.stringify({mode:m.id,payout}));
   const tier=payout>=(m.id==='plus'?12000:16000)?'legend':payout>=8000?'grand':'high';
   for(const {id,ctx,p,errors} of peers){
    const snapshot=room(id);await p.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),snapshot);
    assert.equal(await p.locator('#flash').getAttribute('data-win-tier'),tier);
    assert.equal(await p.evaluate(()=>window.winSfx[0]?.[0]),'tsumo-'+tier);
    assert.equal(await p.evaluate(()=>window.winSfx[0]?.[3]),'tsumo');
    await p.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),snapshot);
    assert.equal(await p.evaluate(()=>window.winSfx.length),1);assert.deepEqual(errors,[]);await ctx.close();
   }
   console.log(m.id,payout,tier);
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
