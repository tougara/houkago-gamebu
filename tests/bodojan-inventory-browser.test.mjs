import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanView,bodojanAction,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusView,bodojanPlusAction,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const sizes=[[320,450],[390,660],[640,245],[844,390],[768,1024],[1366,768]];
async function resize(p,[width,height]){await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))}
async function visible(p,selector){
 const l=p.locator(selector),b=await l.boundingBox();assert(b,selector);
 assert(b.x>=-.5&&b.y>=-.5&&b.x+b.width<=p.viewportSize().width+.5&&b.y+b.height<=p.viewportSize().height+.5,JSON.stringify({selector,b,size:p.viewportSize()}));
 assert(await l.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),selector+' obscured');
}
const catalogTile='.inventory-scroll [data-tile]';
async function catalog(p,plus,mode='types',{tileTypes=25,aka=plus}={}){
 const n=plus?tileTypes:15,total=plus?tileTypes*4:79;
 await p.locator('.inventory-scroll').waitFor();
 assert.equal(await p.locator(catalogTile).count(),mode==='types'?n:total);
 assert.equal(await p.locator('[data-inventory-mode="'+mode+'"]').getAttribute('aria-pressed'),'true');
 await visible(p,'[data-inventory-mode="types"]');await visible(p,'[data-inventory-mode="all"]');
 const stats=await p.locator('.inventory-scroll').evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,h:el.clientHeight,scroll:el.scrollHeight-el.clientHeight,doc:document.documentElement.scrollWidth-innerWidth}));
 assert(stats.h>=40&&stats.overflow<=1&&stats.doc<=1,JSON.stringify(stats));
 if(plus){
  assert.match(await p.locator('.pr-lead').textContent(),new RegExp('全'+n+'種類・'+total+'枚'));
  assert.match(await p.locator('[data-inventory-mode="all"]').textContent(),new RegExp('全'+total+'枚'));
  if(mode==='types'){
   for(const t of [4,11,18]){
    const label=await p.locator(catalogTile+'[data-tile="'+t+'"] + .inventory-count').textContent();
    assert.equal(label,aka?'通常3・赤1':'4枚');
   }
  }
 }
 if(mode==='all'){
  const counts=await p.locator(catalogTile).evaluateAll(els=>Object.fromEntries([...new Set(els.map(x=>x.dataset.tile))].map(t=>[t,els.filter(x=>x.dataset.tile===t).length])));
  for(let t=0;t<n;t++)assert.equal(counts[t],plus?(aka&&[4,11,18].includes(t)?3:4):t<6?9:t===14?1:3);
  if(plus){
   assert.equal(await p.locator('.inventory-scroll .pr-number.pr-aka').count(),aka?3:0);
   assert.equal(await p.locator('.inventory-scroll .pr-dora').count(),aka?3:0);
   for(const t of [25,26,27]){
    assert.equal(counts[t]??0,aka?1:0);
    if(aka){
     const tile=p.locator(catalogTile+'[data-tile="'+t+'"]');
     assert.match(await tile.getAttribute('aria-label'),/赤ドラ/);
     assert.equal(await tile.locator('.pr-number.pr-aka').count(),1);
     assert.equal(await tile.evaluate(el=>el.classList.contains('pr-dora')),true);
    }
   }
  }
 }
}
const members=[{id:'p0',name:'あなた',connected:true},{id:'p1',name:'相手',connected:true}];
async function onlinePage(plus,classic){
 const ctx=await browser.newContext({viewport:{width:390,height:660}});
 await ctx.addInitScript(({classic})=>{
  sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'1234',id:'p0',token:'a'.repeat(64)}));
  if(classic)sessionStorage.setItem('bodojan.displayEdition','classic');
  class WS{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(data){window.lastCommand=JSON.parse(data)}close(){}}
  window.WebSocket=WS;
 },{classic});
 const p=await ctx.newPage();await p.goto(base+(plus?'plus/play.html':'')+'?online=1&room=1234');await p.waitForFunction(()=>!!window.testSocket?.onmessage);
 return {ctx,p};
}
async function send(p,g,plus){await p.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),{type:'room',room:{code:'1234',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:(plus?bodojanPlusView:bodojanView)(g,'p0',Date.now())}})}
test('all editions open a readable type catalog and switch to every physical tile from the home screen',async()=>{
 for(const edition of ['blacklist','classic','plus']){
  const plus=edition==='plus',ctx=await browser.newContext({viewport:{width:390,height:660}}),p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  if(edition==='classic')await ctx.addInitScript(()=>sessionStorage.setItem('bodojan.displayEdition','classic'));
  try{
   await p.goto(base+(plus?'plus/':''));
   if(!plus)await p.evaluate(()=>{if($('titleGate'))enterTitle()});
   for(const s of sizes){
    await resize(p,s);await p.getByRole('button',{name:'牌一覧',exact:true}).click();await catalog(p,plus);
    await p.locator('[data-inventory-mode="all"]').click();await catalog(p,plus,'all');
    await p.locator(plus?'#dialog .pr-head button:not([data-mahjong-toggle])':'#panel .roles-head button').click();
    assert(await p.getByRole('button',{name:'牌一覧',exact:true}).isVisible());
   }
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
});
test('online setup can view every tile without changing room settings; Plus catalog matches host draft',async()=>{
 for(const edition of ['blacklist','classic','plus']){
  const plus=edition==='plus',{ctx,p}=await onlinePage(plus,edition==='classic');
  try{
   const g=(plus?createBodojanPlus:createBodojan)(members,'p0',Date.now());await send(p,g,plus);
   await p.waitForSelector(plus?'.plus-online-footer':'.online-lobby');
   for(const s of [[320,450],[640,245],[844,390]]){
    await resize(p,s);
    const expected=plus?await p.evaluate(()=>window.plusOnlineInventoryPicks()):null;
    await p.getByRole('button',{name:'牌一覧',exact:true}).click();await catalog(p,plus);
    if(plus){const got=await p.locator('.inventory-family-title').first().textContent();assert(got.includes(await p.evaluate(i=>NAMES[i],expected[0])))}
    await p.locator('[data-inventory-mode="all"]').click();await catalog(p,plus,'all');
    await p.locator(plus?'#panel .pr-head button:not([data-mahjong-toggle])':'#panel .roles-head button').click();
    assert(await p.getByRole('button',{name:'牌一覧',exact:true}).isVisible());
   }
  }finally{await ctx.close()}
 }
});

test('live CPU and online game settings open the catalog and return to the same settings, including the original rule link',async()=>{
 for(const plus of [false,true])for(const online of [false,true]){
  let ctx,p;
  if(online){
   ({ctx,p}=await onlinePage(plus,false));const g=(plus?createBodojanPlus:createBodojan)(members,'p0',Date.now());
   const action=plus?bodojanPlusAction:bodojanAction,advance=plus?advanceBodojanPlus:advanceBodojan;
   if(plus)assert(action(g,'p1',{stamp:g.stamp,action:'cv',cv:'ichika',aka:true},Date.now()));
   assert(action(g,'p0',{stamp:g.stamp,action:'begin',...(plus?{aka:true}:{})},Date.now()));assert(advance(g,g.deadline));
   if(plus)assert.equal(g.scoreRules,13);
   g.turn=1;g.phase='turn';g.phaseStart=Date.now();g.deadline=Date.now()+50000;await send(p,g,plus);
   await p.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn')
  }else{
   ctx=await browser.newContext({viewport:{width:390,height:660}});p=await ctx.newPage();
   await p.goto(base+(plus?'plus/play.html?cpu=1':'?layoutTest=dense&edition=classic'));
   if(plus){await p.waitForFunction(()=>typeof S!=='undefined'&&S!==null);await p.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=1;render()})}
   else await p.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn');
  }
  try{
   await p.getByRole('button',{name:'設定',exact:true}).click();
   await p.getByRole('button',{name:'牌一覧',exact:true}).click();await catalog(p,plus);
   await p.locator('[data-inventory-mode="all"]').click();await catalog(p,plus,'all');
   await p.locator(plus?'#panel .pr-head button:not([data-mahjong-toggle])':'#panel .roles-head button').click();
   assert(await p.getByRole('button',{name:'牌一覧',exact:true}).isVisible());
   await p.getByRole('button',{name:'ルール',exact:true}).click();
   if(plus)await p.locator('[data-pr-tab="roles"]').click();else await p.locator('[data-rule-page="roles"]').click();
   await p.getByRole('button',{name:'牌一覧・枚数を確認',exact:true}).click();await catalog(p,plus);
   await p.locator(plus?'#panel .pr-head button:not([data-mahjong-toggle])':'#panel .roles-head button').click();
   assert(await p.getByRole('button',{name:'牌一覧・枚数を確認',exact:true}).isVisible());
  }finally{await ctx.close()}
 }
});
test('existing online Plus catalogs retain four ordinary fives and every physical tile, including legacy 96-tile decks',async()=>{
 for(const tileTypes of [24,25]){
  const {ctx,p}=await onlinePage(true,false);
  try{
   const g=createBodojanPlus(members,'p0',Date.now());
   if(tileTypes===24)g.settings.picks=g.settings.picks.slice(0,6);
   // The older guest does not opt in to red fives; this is an active mixed/legacy round.
   assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,action:'begin',aka:true},Date.now()));
   assert.equal(g.scoreRules,12);assert(advanceBodojanPlus(g,g.deadline));
   g.turn=1;g.phase='turn';g.phaseStart=Date.now();g.deadline=Date.now()+50000;
   await send(p,g,true);await p.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn');
   await p.getByRole('button',{name:'設定',exact:true}).click();
   await p.getByRole('button',{name:'牌一覧',exact:true}).click();
   await catalog(p,true,'types',{tileTypes,aka:false});
   await p.locator('[data-inventory-mode="all"]').click();
   await catalog(p,true,'all',{tileTypes,aka:false});
  }finally{await ctx.close()}
 }
});
test('Pon and skip have identical size, font and neutral styling offline and online',async()=>{
 for(const online of [false,true]){
  let p,ctx;
  if(online){
   ({ctx,p}=await onlinePage(true,false));const g=createBodojanPlus(members,'p0',Date.now());
   assert(bodojanPlusAction(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));assert(advanceBodojanPlus(g,g.deadline));
   g.turn=1;g.phase='pon';g.last={from:1,t:21,index:0};g.players[1].river=[{t:21,called:false,reach:false}];g.players[0].hand=[21,21,2,3,7,8,12];g.players[0].drawn=null;g.offers=[{i:0,answer:null,deadline:Date.now()+50000}];g.phaseStart=Date.now();g.deadline=g.offers[0].deadline;
   await send(p,g,true);await p.waitForFunction(()=>typeof S!=='undefined'&&S?.pending?.kind==='pon');
  }else{
   ctx=await browser.newContext({viewport:{width:390,height:660}});p=await ctx.newPage();await p.goto(base+'plus/play.html?cpu=1');await p.waitForFunction(()=>typeof S!=='undefined'&&S!==null);
   await p.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='decision';S.turn=1;S.last={from:1,t:21,item:{t:21,called:false}};S.players[0].hand=[21,21,2,3,7,8,12];S.players[0].melds=[];S.pending={kind:'pon',rons:[],pons:[0]};render()})
  }
  try{
   await p.waitForSelector('#decision[data-mode="pon"] button',{timeout:10000});await p.waitForTimeout(300);
   for(const s of sizes){await resize(p,s);
    const r=await p.locator('#decision[data-mode="pon"] button').evaluateAll(es=>es.map(e=>{const b=e.getBoundingClientRect(),st=getComputedStyle(e);return {w:b.width,h:b.height,font:st.fontSize,bg:st.backgroundImage,color:st.color,border:st.borderColor}}));
    assert.equal(r.length,2);assert(Math.abs(r[0].w-r[1].w)<1&&Math.abs(r[0].h-r[1].h)<1,JSON.stringify({s,r}));assert.equal(r[0].font,r[1].font);assert.equal(r[0].bg,r[1].bg);assert.equal(r[0].border,r[1].border);
   }
  }finally{await ctx.close()}
 }
});
test('Ron and Tsumo action buttons show only their action labels, in CPU and online games',async()=>{
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true]){
  const plus=edition==='plus';let p,ctx;
  if(online){
   ({ctx,p}=await onlinePage(plus,edition==='classic'));
   const g=(plus?createBodojanPlus:createBodojan)(members,'p0',Date.now()),action=plus?bodojanPlusAction:bodojanAction,advance=plus?advanceBodojanPlus:advanceBodojan;
   assert(action(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));assert(advance(g,g.deadline));
   const q=g.players[0],from=g.players[1],now=Date.now();g.turn=1;g.phase='ron';g.phaseStart=now;g.deadline=now+50000;
   if(plus){
    q.hand=[0,1,2,7,8,9,21];q.drawn=null;q.melds=[];q.reach=true;
    from.river=[{t:21,called:false,reach:false}];g.last={from:1,t:21,index:0};g.offers=[{i:0,answer:null,deadline:g.deadline}];
   }else{
    q.h=[0,0,0,1,1,1,2,2];q.reach=true;q.drawn=false;from.d=[{t:2,riichi:false}];g.last={i:1,t:2,riichi:false};
    g.ron={from:1,t:2,offers:[{i:0,r:{i:18,score:120,groups:[[0,0,0],[1,1,1],[2,2,2]]},answer:null,deadline:g.deadline}]};
   }
   await send(p,g,plus);
   try{
    await p.waitForSelector('#decision[data-mode="ron"] .decision-main',{timeout:10000});
    assert.equal((await p.locator('#decision .decision-main').textContent()).trim(),'ロン');
    g.stamp++;g.turn=0;g.phase='turn';g.phaseStart=Date.now();g.deadline=g.phaseStart+50000;
    if(plus){q.hand.push(21);q.drawn=21;g.offers=null}else{q.h.push(2);q.drawn=true;g.ron=null}
    await send(p,g,plus);await p.waitForSelector('#decision[data-mode="tsumo"] .decision-main',{timeout:10000});
    assert.equal((await p.locator('#decision .decision-main').textContent()).trim(),'ツモ');
    assert.equal(await p.locator('#decision .decision-main small').count(),0);
   }finally{await ctx.close()}
  }else{
   ctx=await browser.newContext({viewport:{width:390,height:660}});p=await ctx.newPage();
   try{
    if(!plus){
     for(const mode of ['ron','tsumo']){
      await p.goto(base+'?layoutTest='+mode+'&edition='+edition);
      if(mode==='tsumo')await p.evaluate(()=>{S.players[0].reach=true;render()});
      await p.waitForSelector('#decision[data-mode="'+mode+'"] .decision-main',{timeout:10000});
      assert.equal((await p.locator('#decision .decision-main').textContent()).trim(),mode==='ron'?'ロン':'ツモ');
     }
    }else{
     await p.goto(base+'plus/play.html?cpu=1');await p.waitForFunction(()=>typeof S!=='undefined'&&S!==null);
     await p.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='decision';S.turn=1;S.last={from:1,t:21,item:{t:21,called:false}};S.players[0].hand=[0,1,2,7,8,9,21];S.players[0].drawn=null;S.players[0].melds=[];S.players[0].reach=true;S.pending={kind:'ron',rons:[0],pons:[]};render()});
     await p.waitForSelector('#decision[data-mode="ron"] .decision-main',{timeout:10000});assert.equal((await p.locator('#decision .decision-main').textContent()).trim(),'ロン');
     await p.evaluate(()=>{stopClock();S.pending=null;S.phase='turn';S.turn=0;S.players[0].hand.push(21);S.players[0].drawn=21;tsumoSkipped=false;render()});
     await p.waitForSelector('#decision[data-mode="tsumo"] .decision-main',{timeout:10000});assert.equal((await p.locator('#decision .decision-main').textContent()).trim(),'ツモ');
    }
   }finally{await ctx.close()}
  }
 }
});

test('three editions share title and CPU/online action styling without clipping on home',async()=>{
 const compareSizes=[[320,450],[390,660],[430,932],[640,245],[780,330],[844,390],[1024,600],[768,1024],[1366,768]];
 const baseline=new Map();
 for(const edition of ['blacklist','classic','plus']){
  const plus=edition==='plus',ctx=await browser.newContext(),p=await ctx.newPage();
  try{
   if(edition==='classic')await ctx.addInitScript(()=>sessionStorage.setItem('bodojan.displayEdition','classic'));
   await p.goto(base+(plus?'plus/':''));
   if(!plus)await p.evaluate(()=>{if($('titleGate'))enterTitle()});
   const title=plus?'.plus-home-title h1':'.compact-title h1',actions=plus?'.plus-home-play':'.compact-play';
   for(const s of compareSizes){
    await resize(p,s);
    for(const sel of [title,actions+' button:first-child',actions+' button:last-child',plus?'.plus-home-links':'.compact-links'])await visible(p,sel);
    const stats=await p.evaluate(({title,actions})=>{
     const h=getComputedStyle(document.querySelector(title));
     const bs=[...document.querySelectorAll(actions+' button')].map(el=>{const x=getComputedStyle(el);return [x.fontSize,x.backgroundImage,x.color,x.borderColor,x.minHeight]});
     return {title:h.fontSize,bs,overflow:document.documentElement.scrollHeight-innerHeight};
    },{title,actions});
    assert(stats.overflow<=1,JSON.stringify({edition,s,stats}));
    const key=s.join('x');if(edition==='blacklist')baseline.set(key,stats);else assert.deepEqual(stats,baseline.get(key),edition+' '+key);
   }
  }finally{await ctx.close()}
 }
});
