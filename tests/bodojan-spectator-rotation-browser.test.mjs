import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const {chromium}=createRequire(import.meta.url)('playwright');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
const members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'対局者'+(i+1),connected:true}));
const spectators=[{id:'s0',name:'神視点',connected:true,spectator:true}];
const modes=[
 ['classic','bodojan','bodojan-engine.js','Bodojan','bodojan','?online=1&room=1234&edition=classic'],
 ['blacklist','bodojan','bodojan-engine.js','Bodojan','bodojan','?online=1&room=1234&edition=blacklist'],
 ['plus8','bodojan-plus','bodojan-plus-engine.js','BodojanPlus','bodojanPlus','plus/play.html?online=1&room=1234'],
 ['plus11','bodojan-dx','bodojan-dx-engine.js','BodojanDX','bodojanDX','dx/play.html?online=1&room=1234']
];
test('four real board renderers: viewing any seat rotates table and shows its exact physical hand without sending actions',async()=>{
 const server=createServer(async(req,res)=>{
  let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep))return res.writeHead(403).end();if(p.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
 try{
 for(const [mode,game,file,suffix,prefix,url] of modes){
  const mod=await import(pathToFileURL(resolve(root,'worker/src',file)).href),g=mod['create'+suffix](members,'p0',Date.now()),view=mod[prefix+'View'],action=mod[prefix+'Action'],advance=mod['advance'+suffix];
  const ctx=await browser.newContext({viewport:{width:390,height:660},hasTouch:true,reducedMotion:'reduce'});
  try{
   await ctx.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'s0',token:'a'.repeat(64)}));window.sent=[];class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(s){window.sent.push(JSON.parse(s))}close(){this.readyState=3}}window.WebSocket=FakeSocket});
   await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/'+url+'&spectator=1');await p.waitForFunction(()=>!!window.testSocket?.onmessage);
   const snapshot=()=>{const v=view(g,'p0',Date.now());for(const k of Object.keys(v))if(k.startsWith('my'))delete v[k];v.spectator=true;v.observerHost=true;
    v.players.forEach((q,i)=>{q.hand=(g.players[i].hand||g.players[i].h).slice();if(game!=='bodojan'){q.drawnTile=g.players[i].drawn??null;q.hand=q.hand.map(t=>t>=25&&game==='bodojan-plus'?4+(t-25)*7:t>=34&&game==='bodojan-dx'?4+(t-34)*9:t)}});
    if(v.akaTiles)v.akaTiles.players.forEach((q,i)=>{q.hand=g.players[i].hand.slice();q.drawnTile=g.players[i].drawn??null});return v};
   const feed=()=>p.evaluate(r=>window.testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),{code:'1234',gameId:game,phase:'bodojan',hostId:'s0',roleSwap:true,members,spectators,bodojan:snapshot()});
   await feed();await p.locator(game==='bodojan'?'#bodo-begin':'#plus-begin').waitFor();assert.equal(await p.locator('[data-plus-avatar],.bodo-lobby-player.is-editable').count(),0,mode);
   // The host can request a seat exchange without adding controls to the live table.
   for(const [width,height] of [[320,450],[390,660],[640,245],[844,390],[1024,768]]){
    await p.setViewportSize({width,height});await p.locator('.role-swap-trigger').click();
    const d=await p.locator('.role-swap-dialog').boundingBox();assert(d.x>=0&&d.y>=0&&d.x+d.width<=width+1&&d.y+d.height<=height+1,JSON.stringify({mode,width,height,d}));
    assert.equal(await p.locator('.role-swap-dialog select option').count(),4);await p.locator('.role-swap-dialog button').first().click();
   }
   await p.locator('.role-swap-trigger').click();await p.locator('.role-swap-dialog select').selectOption('1');await p.locator('.role-swap-dialog button').last().click();
   assert.deepEqual(await p.evaluate(()=>window.sent),[{type:'bodojan-role-swap',seatId:'p1',observerId:'s0',stamp:g.stamp}],mode);await p.evaluate(()=>{window.sent=[]});
   // no playing seat, CV or ready action from viewer.
   assert.deepEqual(await p.evaluate(()=>window.sent),[],mode);
   assert(action(g,'p0',{action:'begin',stamp:g.stamp},Date.now()),mode);await feed();assert(advance(g,g.deadline),mode);await feed();
   await p.locator('.spectator-perspective').waitFor();
   const check=async i=>{
    const expected=g.players[i].hand||g.players[i].h,actual=await p.evaluate(()=>({hand:S.players[0].hand||S.players[0].h,name:S.players[0].name,river:S.players[0].river||S.players[0].d,turn:S.turn,handText:document.querySelector('#self-seat')?.innerText}));
    assert.deepEqual(actual.hand,expected,mode+' '+i);assert.equal(actual.name,g.players[i].name);assert.equal(actual.turn,(g.turn-i+4)%4);assert(actual.handText.includes(g.players[i].name));assert.equal(await p.locator('#decision').isVisible(),false);
   }
   for(const [w,h] of [[320,450],[390,660],[640,245],[844,390],[1024,768]]){
    await p.setViewportSize({width:w,height:h});
    for(let i=0;i<4;i++){await p.locator('.spectator-perspective').selectOption('p'+i);await check(i)}
    // Actual touchscreen hit testing against projected 3D tile faces;
    // no artificial DOM dispatch or forced click.
    for(const [key,offset] of [['top',2],['left',1],['right',3]]){
     await p.locator('.spectator-perspective').selectOption('p0');
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const point=await p.evaluate(key=>{
      const rail=document.getElementById('backs-'+key),els=[...rail.querySelectorAll('i, i>span')];
      for(const el of els){
       const r=el.getBoundingClientRect();
       for(const fx of [.5,.25,.75])for(const fy of [.5,.25,.75]){
        const x=Math.round(r.left+r.width*fx),y=Math.round(r.top+r.height*fy);
        if(x>=1&&x<innerWidth-1&&y>=1&&y<innerHeight-1&&rail.contains(document.elementFromPoint(x,y)))return {x,y};
       }
      }
      return null;
     },key);
     assert(point,JSON.stringify({mode,w,h,key,reason:'no touchable tile'}));
     await p.evaluate(()=>{window.tapEvents=[];for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>window.tapEvents.push([type,e.target?.id,e.target?.className,e.target?.closest('.handbacks')?.id]),{capture:true,once:true})});
     await p.touchscreen.tap(point.x,point.y);
     try{await p.waitForFunction(id=>document.querySelector('.spectator-perspective').value===id,'p'+offset,{timeout:2000});await check(offset)}catch(e){console.log(JSON.stringify({mode,w,h,key,point,events:await p.evaluate(()=>window.tapEvents),current:await p.locator('.spectator-perspective').inputValue()}));throw e}
    }
    const r=await p.locator('.spectator-perspective').boundingBox();assert(r.x>=-1&&r.y>=-1&&r.x+r.width<=w+1&&r.y+r.height<=h+1,JSON.stringify({mode,w,h,r}));
   }
   await p.locator('#left').click();await check(0); // selected p3 -> relative left p0
   await p.evaluate(()=>{if(typeof humanDiscard==='function')humanDiscard(0);if(typeof discard==='function')discard(0,false);if(typeof toggleAuto==='function')toggleAuto()});
   assert.deepEqual(await p.evaluate(()=>window.sent),[],mode);assert.deepEqual(errors,[],mode);
   assert.equal(await p.locator('.role-swap-trigger').isVisible(),false,mode);
   // End a genuine hand, then verify the score screen offers exchange
   // without obscuring the next-round button even in short landscape.
   g.wall=[];const who=g.players[g.turn];
   assert(action(g,who.id,{action:'discard',index:(who.hand||who.h).length-1,stamp:g.stamp,reach:false},Date.now()),mode);
   for(let i=0;i<20&&g.phase!=='result';i++){assert(g.deadline!==null,mode+' '+g.phase);advance(g,g.deadline)}
   assert.equal(g.phase,'result',mode);g.phaseStart=Date.now()-20000;g.resultReadyAt=Date.now()-1;await feed();
   await p.evaluate(()=>{if(typeof showScoreResult==='function')showScoreResult();else showPlusScoreResult()});
   await p.locator('.role-swap-score-actions .role-swap-trigger').waitFor({timeout:8000});
   for(const [width,height] of [[320,450],[390,660],[640,245],[844,390],[1024,768]]){
    await p.setViewportSize({width,height});const a=await p.locator('.role-swap-score-actions .role-swap-trigger').boundingBox(),b=await p.locator('#scorenext').boundingBox();
    assert(a.x+a.width<=b.x+1&&b.x+b.width<=width+1,JSON.stringify({mode,width,height,a,b}));
   }
   // Incoming private view causes a clean return through the authenticated lobby.
   g.players[0].id='s0';g.players[0].name='神視点から交代';g.stamp++;
   const after={code:'1234',gameId:game,phase:'bodojan',hostId:'s0',roleSwap:true,members:[{id:'s0',name:'神視点から交代',connected:true},...members.slice(1)],spectators:[{id:'p0',name:'対局者1',connected:true,spectator:true}],bodojan:view(g,'s0',Date.now())};
   await p.evaluate(r=>testSocket.onmessage({data:JSON.stringify({type:'room',room:r})}),after);
   await p.waitForURL(u=>u.pathname.endsWith('/online/')&&u.searchParams.get('room')==='1234');
   assert.deepEqual(errors,[],mode);

  }finally{await ctx.close()}
 }
 }finally{await browser.close();await new Promise(r=>server.close(r))}
});
