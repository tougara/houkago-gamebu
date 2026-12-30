import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
import {createBodojanDX as create,bodojanDXAction as action,bodojanDXView as view,advanceBodojanDX as advance} from '../worker/src/bodojan-dx-engine.js';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const baseline=process.env.DX_LAYOUT_BASELINE||'a8ddb3201c88a6336c576a23fd31f486022695ff';
const profile=process.env.DX_LAYOUT_GROUP||'all';
let server,browser,base,oldHtml;
const path='/games/bodojan/dx/play.html';
before(async()=>{
 oldHtml=execFileSync('git',['show',baseline+':games/bodojan/dx/play.html'],{cwd:root,maxBuffer:8*1024*1024});
 server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost'),p=decodeURIComponent(u.pathname);let f=resolve(root,'.'+p);
  if(!f.startsWith(root+sep)&&f!==root)return res.writeHead(403).end();
  if(p.endsWith('/'))f=resolve(f,'index.html');
  try{const b=p===path&&u.searchParams.has('qaBaseline')?oldHtml:await readFile(f);res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg','.m4a':'audio/mp4'}[extname(f)]||'application/octet-stream'}).end(b)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
const hand=[0,2,4,6,8,10,12,14,16,18,20];
const melds=[[3,3,3],[9,10,11],[24,24,24,24]];
// Deliberately synthetic display snapshots, not gameplay simulations.
// No state is sent to a real room. The actual online adapter still renders
// the authoritative view format via an intercepted WebSocket.
function fixture(g,stage){
 g.phase='turn';g.turn=0;g.dealer=0;g.last=null;g.hadCall=stage===2;g.kanCount=stage===2?1:0;
 g.players.forEach((p,i)=>{
  const groups=stage===2?(i===0?1:i===2?1:3):0;
  p.melds=Array.from({length:groups},(_,j)=>melds[(i+j)%3].slice());
  p.meldKinds=p.melds.map(m=>m.length===4?'minkan':m[0]===m[1]?'pon':'chi');
  p.meldSources=p.melds.map((m,j)=>(i+j+1)%g.players.length===i?(i+1)%g.players.length:(i+j+1)%g.players.length);
  p.meldCalled=p.melds.map(m=>m[0]);p.hand=hand.slice(0,10+(i===0?1:0)-3*groups);
  p.drawn=i===0?p.hand.at(-1):null;
  const k=stage===0?2:stage===1?14:20;
  p.river=Array.from({length:k},(_,j)=>({t:(i*7+j)%34,reach:j===4,called:false}));
  p.reach=false;p.ippatsu=false;p.score=25000;
 });
 return g;
}
async function init(w,h,n,online=false,spectator=false,old=false){
 const context=await browser.newContext({viewport:{width:w,height:h},isMobile:w<1000,hasTouch:w<1000,reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 // The static fixture is offline even for WebSocket adapter coverage.
 await page.route('**/*',route=>route.request().url().startsWith(base)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await page.addInitScript(({n,online,spectator})=>{
 localStorage.setItem('bodojan.dx.match',JSON.stringify({count:n,length:1,multi:true,limit:300,furiten:true,requireYaku:true,cpuDifficulty:'normal',dealerBonus:true,honbaBonus:true,timerDefaultVersion:2}));
 if(online)sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:spectator?'observer':'p0',token:'a'.repeat(64),name:spectator?'観戦者':'あなた'}));
 },{n,online,spectator});
 let socket,g,stamp=0;
 const snapshot=stage=>{
  fixture(g,stage);g.stamp=++stamp;g.phaseStart=Date.now();g.deadline=g.phaseStart+300000;
  const v=view(g,'p0',Date.now());
  if(spectator){v.spectator=true;for(let i=0;i<n;i++){v.players[i].hand=g.players[i].hand.slice();v.players[i].drawnTile=g.players[i].drawn;v.akaTiles.players[i].hand=g.players[i].hand.slice();v.akaTiles.players[i].drawnTile=g.players[i].drawn;}}
  return {type:'room',room:{code:'1234',gameId:'bodojan-dx',phase:'bodojan',hostId:'p0',members:g.players.map(p=>({id:p.id,name:p.name,connected:true})),spectators:spectator?[{id:'observer',name:'観戦者',spectator:true,connected:true}]:[],bodojan:v}};
 };
 if(online){
  g=create(Array.from({length:n},(_,i)=>({id:'p'+i,name:'参加'+i})),'p0',Date.now());
  assert(action(g,'p0',{stamp:g.stamp,action:'settings',settings:{...g.settings,seats:n}},Date.now(),true));
  assert(action(g,'p0',{stamp:g.stamp,action:'begin'},Date.now(),true));
  if(g.phase==='opening')advance(g,g.deadline);
  await page.routeWebSocket(/\/api\/rooms\/1234\/ws\?/,ws=>{socket=ws;ws.send(JSON.stringify(snapshot(0)));ws.onMessage(()=>{})});
 }
 await page.goto(base+path+(online?'?online=1&room=1234'+(spectator?'&spectator=1':''):'?layoutTest=1')+(old?'&qaBaseline=1':''),{waitUntil:'load'});
 // Stop genuine CPU progression only after the entry created the real state,
 // then feed deterministic snapshots through the normal renderer.
 if(!online){
  await page.waitForFunction(()=>typeof S!=='undefined'&&S!==null);
 }
 async function present(stage){
  if(online){
   await page.waitForFunction(()=>typeof S!=='undefined'&&S?.players?.[0]?.river?.length>=2,{},{timeout:15000});
   socket.send(JSON.stringify(snapshot(stage)));
   await page.waitForFunction(k=>S.players[0].river.length===k,stage===0?2:stage===1?14:20);
  }else{
   await page.evaluate(({stage,hand,melds})=>{
    cancelScheduledStep();stopClock();clearOfflinePause();clearFlash();stopPlusDoraSlot();closeDialog();cancelScheduledStep();
    document.body.classList.remove('plus-booting');$('round-banner').classList.add('hide');
    S.phase='turn';S.turn=0;S.dealer=0;S.last=null;S.hadCall=stage===2;S.dealStep=WIN_SIZE;S.declare=false;S.pending=null;
    tsumoSkipped=reachSkipped=kanSkipped=true;selected=-1;winHandsRevealed=false;resetCallSelection();
    S.players.forEach((p,i)=>{
     const groups=stage===2?(i===0?1:i===2?1:3):0;
     p.melds=Array.from({length:groups},(_,j)=>melds[(i+j)%3].slice());
     p.meldKinds=p.melds.map(m=>m.length===4?'minkan':m[0]===m[1]?'pon':'chi');
     p.meldSources=p.melds.map((m,j)=>(i+j+1)%S.n===i?(i+1)%S.n:(i+j+1)%S.n);p.meldCalled=p.melds.map(m=>m[0]);
     p.hand=hand.slice(0,10+(i===0?1:0)-3*groups);p.drawn=i===0?p.hand.at(-1):null;
     p.river=Array.from({length:stage===0?2:stage===1?14:20},(_,j)=>({t:(i*7+j)%34,reach:j===4,called:false}));
     p.reach=false;p.ippatsu=false;p.score=25000;
    });
    render();cancelScheduledStep();stopClock();
   },{stage,hand,melds});
  }
  await page.waitForFunction(()=>document.querySelector('#river-own .river-face')?.getBoundingClientRect().width>0);
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 }
 await present(0);
 return {page,context,errors,present};
}
async function measure(page){
 return page.evaluate(()=>{
  const r=e=>{if(!e||e.getClientRects().length===0)return null;const b=e.getBoundingClientRect();return b.width>0&&b.height>0?{left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height}:null};
  const rect=s=>r(document.querySelector(s)),rects=s=>[...document.querySelectorAll(s)].map(r).filter(Boolean);
  const p=document.querySelector('#plane'),game=document.querySelector('#game');return {
   view:{width:innerWidth,height:innerHeight,left:0,top:0,right:innerWidth,bottom:innerHeight},
   table:rect('#table'),scene:rect('#table-scene'),plane:rect('#plane'),self:rect('#self-seat .info'),name:rect('#self-seat .seattext>span:first-child'),score:rect('#self-seat .seattext strong'),
   top:rect('#top .info'),left:rect('#left .info'),right:rect('#right .info'),dora:rect('#dora-hud'),settings:rect('#game header button[onclick="openGameSettings()"]'),toggle:rect('#game header [data-mahjong-toggle]'),roles:rect('#game header button[onclick="showRoles()"]'),
   center:rect('#center'),candidate:rect('#role-candidates'),clock:rect('#boardclock:not(.hide)'),actions:rect('#actions'),
   hand:rects('#handrow .handtile:not(.deal-hidden),#handrow .plus-meld'),backsOwn:rects('#backs-own i>span,.handbacks#backs-own .rail-meld .river-face'),
   sideMeld:rects('#backs-left .rail-meld .river-face,#backs-right .rail-meld .river-face'),
   river:rects('#plane .river .river-face'),ownFace:rect('#river-own .river-face'),rt:parseFloat(p.style.getPropertyValue('--rt')),rf:parseFloat(p.style.getPropertyValue('--rf')),
   rows:document.querySelector('#river-own').children.length,scroll:document.documentElement.scrollWidth-innerWidth,
   status:document.querySelector('#status')?.textContent,gameWidth:game?.clientWidth,planeClient:[p.clientWidth,p.clientHeight],portraitSolver:typeof portraitMeasuredRiver==='undefined'?null:portraitMeasuredRiver,vars:Object.fromEntries(['--cx','--cy','--river-lift','--river-drop','--stand-size','--side-rail-pad','--rw','--rheight','--rg','--dx-landscape-width','--dx-landscape-depth'].map(k=>[k,p.style.getPropertyValue(k)]))
  }
 })
}
const inside=(a,b,t=2)=>!!a&&!!b&&a.left>=b.left-t&&a.right<=b.right+t&&a.top>=b.top-t&&a.bottom<=b.bottom+t;
const gap=(a,b)=>!a||!b?Infinity:Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
function verify(m,{landscape,n,primary=false,spectator=false}){
 const d=JSON.stringify(m,(k,v)=>['river','hand','backsOwn','sideMeld'].includes(k)?v.length:v);
 assert(m.rt>=5&&m.rf>0,d);assert(m.scroll<=2,d);
 for(const q of [m.self,m.name,m.score,m.top,m.left,m.right,m.dora,m.toggle,m.roles,m.settings,m.center,m.candidate,m.clock].filter(Boolean))assert(inside(q,m.view,2),'UI outside viewport '+d);
 assert(m.self&&m.name&&m.score&&inside(m.name,m.self,1)&&inside(m.score,m.self,1),'self name/score clipped: '+d);
 assert(m.hand.length>0&&m.hand.every(r=>inside(r,m.view,2)),'control hand clipped: '+d);
 for(const q of [m.self,m.candidate,m.clock,m.actions].filter(Boolean))assert(m.hand.every(r=>gap(r,q)>=-1),'control hand overlaps HUD '+d);
 for(const q of [m.top,m.left,m.right,m.dora,m.toggle,m.roles,m.settings,m.center,m.candidate,m.clock].filter(Boolean))assert(gap(m.self,q)>=-1,'self UI overlaps another window '+d);
 for(const k of ['top','left','right','dora','toggle','roles','settings','center','candidate','clock'])if(m[k])for(const r of m.river)assert(gap(r,m[k])>=-1,'river face overlaps '+k+' '+JSON.stringify({face:r,obstacle:m[k],gap:gap(r,m[k])})+' '+d);
 if(primary&&landscape){
  assert(m.toggle&&m.settings&&m.toggle.top>=m.settings.bottom-1,'tile switch must be below settings '+d);
  assert(Math.abs((m.toggle.left+m.toggle.right)/2-(m.settings.left+m.settings.right)/2)<=12,'tile switch aligned to settings '+d);
 }
 if(primary&&!landscape&&n===4)assert(m.dora&&m.left&&m.dora.bottom<=m.left.top+1,'dora must be above left seat '+d);
 if(!landscape&&n>=3)assert(m.sideMeld.every(r=>inside(r,m.scene,2)),'side call faces outside table scene '+d);
 if(primary)assert(m.river.every(r=>inside(r,m.scene,2)),'river face clipped '+d);
}
function stable(a,b,label){assert(Math.abs(a.rt-b.rt)<.05&&Math.abs(a.rf-b.rf)<.05,'river resized after '+label+' '+JSON.stringify([a.rt,b.rt,a.rf,b.rf]));}
const dimensions={portrait:[[410,690,4,true],[320,568,4,false],[390,844,3,false],[768,1024,2,false]],landscape:[[815,348,4,true],[640,245,4,false],[844,390,3,false],[1280,800,2,false]]};
for(const [group,sizes] of Object.entries(dimensions)){
 if(profile!=='all'&&profile!==group)continue;
 for(const [w,h,n,primary] of sizes)test(group+' '+w+'x'+h+' '+n+' seats',async()=>{
  const a=await init(w,h,n);try{
   const initial=await measure(a.page);verify(initial,{landscape:group==='landscape',n,primary});
   await a.present(1);const mid=await measure(a.page);verify(mid,{landscape:group==='landscape',n,primary});stable(initial,mid,'discards');
   await a.present(2);const called=await measure(a.page);verify(called,{landscape:group==='landscape',n,primary});stable(initial,called,'calls');
   await a.page.locator('#game header [data-mahjong-toggle]').click();const mahjong=await measure(a.page);verify(mahjong,{landscape:group==='landscape',n,primary});stable(initial,mahjong,'display toggle');
   assert.deepEqual(a.errors,[]);
   if(primary){const old=await init(w,h,n,false,false,true);try{const before=await measure(old.page);const trim=m=>Object.fromEntries(Object.entries(m).filter(([k])=>!['river','hand','backsOwn','sideMeld'].includes(k)));console.log('DX layout '+w+'x'+h,JSON.stringify({base:before.rt,after:initial.rt,baseFace:before.ownFace,afterFace:initial.ownFace,before:trim(before),initial:trim(initial)}));assert(initial.rt>before.rt+.1,'no river enlargement vs v0.159');assert(initial.ownFace.width*initial.ownFace.height>before.ownFace.width*before.ownFace.height,'projected discard face did not enlarge vs v0.159');}finally{await old.context.close()}}
  }finally{await a.context.close()}
 });
}
if(profile==='all'||profile==='online')for(const [w,h,spectator] of [[815,348,false],[410,690,false],[815,348,true],[410,690,true]])test('actual online adapter '+w+'x'+h+' spectator='+spectator,async()=>{
 const a=await init(w,h,4,true,spectator);try{
  const opts={landscape:w>h,n:4,primary:true,spectator};const initial=await measure(a.page);verify(initial,opts);
  await a.present(1);const mid=await measure(a.page);verify(mid,opts);stable(initial,mid,'online discarded tiles');
  await a.present(2);const called=await measure(a.page);verify(called,opts);stable(initial,called,'online calls');
  if(spectator){await a.page.locator('.spectator-perspective').selectOption('p1');const switched=await measure(a.page);verify(switched,opts);stable(initial,switched,'spectator perspective');}
  assert.deepEqual(a.errors,[]);
 }finally{await a.context.close()}
});
