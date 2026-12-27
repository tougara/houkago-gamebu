import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file))}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/plus/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const sizes=[[320,450],[360,501],[390,540],[390,660],[390,720],[390,844],[430,932],[768,1024],[1024,1366],[640,245],[844,390],[1024,768],[1366,768],[1920,940]];
const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
const members=[{id:'p0',name:'あなた',connected:true},{id:'p1',name:'ゲスト',connected:true}];
async function setupPage(online,ctx){
 const page=await ctx.newPage();await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
 if(online){
  await ctx.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=FakeSocket});
  await page.goto(base+'play.html?online=1&room=1234');await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  const now=Date.now(),g=createBodojanPlus(members,'p0',now);
  assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,action:'begin'},now+1));assert(advanceBodojanPlus(g,g.deadline));g.turn=g.dealer=0;
  const room={code:'1234',gameId:'bodojan-plus',phase:'bodojan',hostId:'p0',members,bodojan:bodojanPlusView(g,'p0',Date.now())};
  await page.evaluate(room=>testSocket.onmessage({data:JSON.stringify({type:'room',room})}),room);
  await page.waitForFunction(()=>S?.phase==='turn');
 }else{
  await page.goto(base+'play.html?cpu=1');await page.waitForFunction(()=>!!S);
 }
 await page.evaluate(()=>{serial++;clearTimeout(restartTimer);closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=0;S.dealer=0;S.dora=25;S.limit=300;S.players[1].river=[{t:4},{t:27},{t:22}];S.players[0].river=[{t:14}];tsumoSkipped=reachSkipped=true;render()});
 return page;
}
async function handFixture(page,meldCount,drawn){
 await page.evaluate(({meldCount,drawn})=>{
  const p=S.players[0];S.phase='turn';S.turn=0;S.pending=null;p.hand=[0,1,2,25,11,19,21,22].slice(0,(drawn?8:7)-3*meldCount);
  p.melds=[[26,11,11],[21,21,21]].slice(0,meldCount);p.meldSources=[1,2].slice(0,meldCount);p.drawn=drawn?p.hand.at(-1):null;
  selected=inspectIndex=inspectedTile=-1;waitShown=false;render();
 },{meldCount,drawn});
 await page.evaluate(frames);
}
async function measure(page){
 return page.evaluate(()=>{
  const row=document.querySelector('#handrow'),game=document.querySelector('#game'),r=row.getBoundingClientRect(),rect=g=>g.getBoundingClientRect(),sel='.handtile[data-i]',ts=[...row.querySelectorAll(sel)],tiles=[...row.querySelectorAll('.handtile')];
  const bad=tiles.filter(t=>{let q=rect(t);return q.left<r.left-.6||q.right>r.right+.6||q.bottom>innerHeight+.6||q.top<r.top-8.6}).map(t=>t.dataset.tile);
  const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.7&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.7;
  const boxes=tiles.map(rect),cover=boxes.some((a,i)=>boxes.slice(i+1).some(b=>overlaps(a,b)));
  const others=['#actions','#role-candidates','#self-seat','#table-hud'].map(x=>document.querySelector(x)).filter(x=>x&&x.offsetWidth&&x.offsetHeight).map(rect),overlapUI=boxes.some(a=>others.some(b=>overlaps(a,b)));
  const first=rect(ts[0]);return {width:Number(first.width.toFixed(2)),height:Number(first.height.toFixed(2)),rowWidth:r.width,table:rect(document.querySelector('#table')).height,bad,cover,overlapUI,fit:getComputedStyle(row).getPropertyValue('--fit-tile'),gameHeight:rect(game).height};
 });
}

test('Plus CPU and online portrait/landscape HUD, dora, all seat counts and long timer coexist',async()=>{
 const sizes=[[320,450],[360,501],[390,540],[390,660],[430,932],[768,1024],[540,260],[640,245],[688,294],[780,299],[780,333],[844,390],[1024,768],[1920,940]];
 const issues=[],rows=[];
 for(const online of [false,true]){
  const ctx=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'});
  try {
   const p=await setupPage(online,ctx);
   await p.evaluate(()=>{window.auditPlayers=S.players.map(x=>({...x}));window.auditAvatars=avatarIds.slice();});
   for(const n of [2,3,4]){
    await p.evaluate(n=>{S.n=n;S.players=Array.from({length:n},(_,i)=>({...auditPlayers[i%auditPlayers.length],name:i===0?'あなた':'長い名前のプレイヤー'+i,hand:[0,1,2,7,8,9,21],melds:[],river:[],drawn:null,score:25000}));avatarIds=Array.from({length:n},(_,i)=>auditAvatars[i%auditAvatars.length]);S.turn=0;S.dealer=0;S.phase='turn';S.limit=300;S.players[0].hand=[0,4,7,11,14,18,21,22];S.players[0].drawn=22;S.dora=25;render();},n);
    for(const [width,height] of sizes){
     if(n!==4&&width>1200)continue;
     await p.setViewportSize({width,height});await p.evaluate(frames);
     const v=await p.evaluate(()=>{
      const q=s=>document.querySelector(s),rect=s=>q(s)?.getBoundingClientRect(),exists=s=>!!q(s)&&q(s).offsetWidth>0&&q(s).offsetHeight>0&&getComputedStyle(q(s)).visibility!=='hidden';
      const ids=['#dora-hud','#left .info','#right .info','#top .info','#self-seat .info','#boardclock','#center'];
      const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
      const outside=r=>r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5;
      const bad=[];for(let i=0;i<ids.length;i++)if(exists(ids[i])){const r=rect(ids[i]);if(outside(r))bad.push([ids[i],'outside']);for(let j=i+1;j<ids.length;j++)if(exists(ids[j])&&overlap(r,rect(ids[j])))bad.push([ids[i],ids[j]])}
      // Ensure both controls remain entirely hit-testable, even in the smallest layout.
      for(const id of ['#wait-button','#auto-win'])if(exists(id)){const r=rect(id);const e=q(id),visible=e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));if(outside(r)||!visible)bad.push([id,'control hidden'])}
      const d={h:Math.round(rect('#handrow .handtile').width*10)/10,river:Math.round(parseFloat(getComputedStyle(q('#plane')).getPropertyValue('--rt'))*10)/10,timer:parseFloat(getComputedStyle(q('#boardclock b')).fontSize),bad};
      return d;
     });
     if(v.bad.length)issues.push({online,n,width,height,...v});
     if(n===4&&width===320&&!online&&process.env.BODO_SCREENSHOTS)await p.screenshot({path:'/tmp/plus-audit-320.png'});
     rows.push({online,n,width,height,...v});
     if(n===4){const before={'688x294':[32.8,13.57],'780x299':[33.9,18.56],'780x333':[48.7,20.41],'844x390':[59.6,22.05],'390x660':[43.2,21.95]}[width+'x'+height];if(before){assert(v.h>=before[0]-.1&&v.river>=before[1]-.15,JSON.stringify({width,height,v,before}));}if(width===390&&height===660)assert(v.timer>=30);}
    }
   }
  }finally{await ctx.close()}
 }
 console.log('Audit checks:',rows.length,'issues:',JSON.stringify(issues));
 assert.deepEqual(issues,[]);
});

// Actual ratio of the reported Android landscape screenshot, including the
// browser bars: net CSS height can land just below 280 even on a large phone.
// The 0.87 comparison values were measured using commit 06fd025's actual
// renderer at the same viewports (not inferred from the screenshot pixels).
test('Plus landscape switch remains below Settings and preserves legacy river size on short phone viewports',async()=>{
 const sizes=[[560,239,13.0,26.7],[600,257,15.4,29.1],[640,272,17.04,31.4],[648,277,17.74,31.1],[688,294,19.1,34.9],[780,333,20.4,48.7],[844,390,22.69,59.6],[1180,504,27.32,60.9]];
 for(const online of [false,true]){
  const ctx=await browser.newContext({viewport:{width:648,height:277},reducedMotion:'reduce',hasTouch:true,isMobile:true,deviceScaleFactor:2.83});
  try{
   const p=await setupPage(online,ctx);
   await p.evaluate(()=>{S.n=4;const template=S.players[0];S.players=Array.from({length:4},(_,i)=>({...template,name:i?'CPU '+i:'あなた',hand:[0,4,7,11,14,18,21,22],melds:[],river:[],drawn:null}));S.players[0].drawn=22;S.turn=0;S.dealer=0;S.phase='turn';S.limit=300;render();});
   for(const [width,height,beforeRiver,beforeHand] of sizes){
    await p.setViewportSize({width,height});await p.evaluate(frames);
    const stats=await p.evaluate(()=>{
     const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),sw=r('header [data-mahjong-toggle]'),settings=r('header>div:last-child button:last-child'),hand=r('#handrow .handtile');
     const obstacles=['#left .info','#right .info','#top .info','#dora-hud','#center'].map(r);
     const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
     return {river:parseFloat(q('#plane').style.getPropertyValue('--rt')),hand:hand.width,stacked:sw.top>=settings.bottom-.5,overlap:obstacles.some(o=>overlap(sw,o)),hit:q('header [data-mahjong-toggle]').contains(document.elementFromPoint(sw.left+sw.width/2,sw.top+sw.height/2))};
    });
    assert(stats.stacked&&!stats.overlap&&stats.hit&&stats.river>=beforeRiver-.06&&stats.hand>=beforeHand-.06,JSON.stringify({online,width,height,beforeRiver,beforeHand,stats}));
    // Actual tap must change only local tile rendering, not its geometry.
    await p.locator('header [data-mahjong-toggle]').tap();
    const after=await p.evaluate(()=>[parseFloat($('plane').style.getPropertyValue('--rt')),document.querySelector('#handrow .handtile').getBoundingClientRect().width]);
    assert.deepEqual(after,[stats.river,stats.hand]);
   }
  }finally{await ctx.close()}
 }
});
