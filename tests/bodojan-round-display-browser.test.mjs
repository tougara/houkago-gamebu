import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
import {createBodojanDX,bodojanDXAction,bodojanDXView,advanceBodojanDX} from '../worker/src/bodojan-dx-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp'};
const modes=[{id:'classic',game:'bodojan',make:createBodojan,act:bodojanAction,view:bodojanView,advance:advanceBodojan},{id:'blacklist',game:'bodojan',make:createBodojan,act:bodojanAction,view:bodojanView,advance:advanceBodojan},{id:'plus',game:'bodojan-plus',make:createBodojanPlus,act:bodojanPlusAction,view:bodojanPlusView,advance:advanceBodojanPlus},{id:'dx',game:'bodojan-dx',make:createBodojanDX,act:bodojanDXAction,view:bodojanDXView,advance:advanceBodojanDX}];
const members=[{id:'p0',name:'自分',connected:true},{id:'p1',name:'ゲスト',connected:true}];
const sizes=[[320,450],[390,720],[640,245],[844,390],[1024,768]];
test('All four games show the same round and honba in CPU and server-fed online play, including zero and final/single banners',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 const metrics=[];
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  const url='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
  for(const m of modes)for(const online of [false,true]){
   const base=m.game==='bodojan',ctx=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce'});await ctx.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   try{
    if(online){
     await ctx.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));class WS{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){this.readyState=3}}window.WebSocket=WS});
     await p.goto(url+(base?'?online=1&room=1234&edition='+m.id:m.id+'/play.html?online=1&room=1234'));
     await p.waitForFunction(()=>!!window.testSocket?.onmessage);
     const g=m.make(members,'p0',Date.now());
     g.settings.length=2;
     if(m.id==='dx')g.players.forEach(q=>q.dxReady=true);
     assert(m.act(g,'p0',{stamp:g.stamp,action:'begin',...(m.id==='dx'?{dx:true}:{})},Date.now()));
     assert(m.advance(g,g.deadline));g.phase='turn';g.turn=1;g.deadline=Date.now()+300000;
     const room={code:'1234',gameId:m.game,phase:'bodojan',hostId:'p0',members,bodojan:m.view(g,'p0',Date.now())};
     await p.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),room);await p.waitForFunction(()=>S?.phase==='turn');
    }else if(base){
     await p.goto(url+'?layoutTest=home&edition='+m.id);await p.locator('#homeScreen').waitFor();await p.locator('#homeScreen').getByRole('button',{name:'CPU対戦スタート',exact:true}).click();await p.waitForFunction(()=>S?.phase==='turn');
    }else{await p.goto(url+m.id+'/play.html?cpu=1');await p.waitForFunction(()=>!!S)}
    await p.evaluate(base=>{if(base){epoch++;stopClock();closePop();S.phase='turn';S.turn=0;S.dealer=0;S.finished=false;S.length=2;S.moves=0;S.honba=0;reachSkipped=tsumoSkipped=true}else{serial++;if(typeof cancelScheduledStep==='function')cancelScheduledStep();else cancelPlusStep();stopClock();closeDialog();S.phase='turn';S.turn=0;S.dealer=0;S.length=2;S.round=0;S.honba=0;S.dealStep=11;S.pending=null;reachSkipped=tsumoSkipped=true;document.body.classList.remove('plus-booting')}render();$('round-banner').classList.add('hide')},base);
    for(const [w,h] of sizes){
     await p.setViewportSize({width:w,height:h});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     for(const [moves,honba,label,remaining] of [[0,0,'東一局',8],[1,2,'東二局',7],[7,3,'南四局',1]]){
      const data=await p.evaluate(({base,moves,honba})=>{
       S.length=2;S.honba=honba;if(base)S.moves=moves;else S.round=moves;render();
       const r=$('round'),children=[...r.children],rect=e=>e.getBoundingClientRect(),bounds=children.map(rect),menu=rect(document.querySelector('#game>header>div:last-child')),overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
       return {name:r.querySelector('.round-name')?.textContent,honba:r.querySelector('.round-honba')?.textContent,rest:r.querySelector('.round-rest')?.textContent,visible:bounds.every(b=>b.width>0&&b.height>0&&b.left>=0&&b.right<=innerWidth+1&&!overlap(b,menu)),boxes:bounds.map(b=>[b.x,b.y,b.width,b.height]),menu:menu.toJSON()}
      },{base,moves,honba});
      assert.equal(data.name,label);assert.equal(data.honba,honba+'本場');assert.match(data.rest,new RegExp('残り'+remaining+'局'));assert(data.visible,JSON.stringify({mode:m.id,online,w,h,data}));
      metrics.push({mode:m.id,online,w,h,moves});
     }
    }
    await p.evaluate(base=>{S.length=0;S.honba=0;if(base){S.moves=0;showRoundBanner()}else{S.round=0;showPlusRoundBanner()}},base);
    assert.equal(await p.locator('#round-banner .round-banner-title').textContent(),'一局勝負');assert.equal(await p.locator('#round-banner .round-banner-detail').textContent(),'東一局 0本場');
    await p.evaluate(base=>{S.length=2;S.honba=3;if(base){S.moves=7;showRoundBanner()}else{S.round=7;showPlusRoundBanner()}},base);
    assert.equal(await p.locator('#round-banner .round-banner-title').textContent(),'オーラス');assert.equal(await p.locator('#round-banner .round-banner-detail').textContent(),'南四局 3本場');
    assert.deepEqual(errors,[]);
   }finally{await ctx.close()}
  }
  console.log('Round/Honba display checks:',metrics.length);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
