import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}
  catch{if(!res.headersSent)res.writeHead(404);res.end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(done=>server.close(done))});
const fixture=(plus,n=2)=>{
 const [create,act,advance,view]=plus?[createBodojanPlus,bodojanPlusAction,advanceBodojanPlus,bodojanPlusView]:[createBodojan,bodojanAction,advanceBodojan,bodojanView];
 const members=Array.from({length:n},(_,i)=>({id:'p'+i,name:['ゆうだい','いっちゃん','プレイヤー3','プレイヤー4'][i],connected:true}));
 const g=create(members,'p0',Date.now());
 assert(act(g,'p0',{stamp:g.stamp,action:'begin'},Date.now()));assert(advance(g,g.deadline));
 // Keep a real tile distribution, but make the test owner's initial turn
 // deterministic regardless of the dealer draw.
 if(g.turn!==0){const a=g.players[0],b=g.players[g.turn],h=plus?'hand':'h';[a[h],b[h]]=[b[h],a[h]];[a.drawn,b.drawn]=[b.drawn,a.drawn]}
 g.turn=0;g.phaseStart=Date.now();g.deadline=g.phaseStart+50000;
 return {type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',Date.now())}};
};
async function measure(page){
 return page.evaluate(()=>{
  const r=id=>{const b=document.getElementById(id).getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,bottom:b.bottom}};
  const tile=document.querySelector('#handrow .handtile').getBoundingClientRect();
  const tiles=[...document.querySelectorAll('#handrow .handtile:not(.plus-meld)')].map(e=>e.getBoundingClientRect());
  const hr=document.querySelector('#handrow').getBoundingClientRect();
  const handClipped=tiles.some(b=>b.left<hr.left-.5||b.right>hr.right+.5||b.top<hr.top-.5||b.bottom>hr.bottom+.5);
  const handOverlap=tiles.some((b,i)=>tiles.slice(i+1).some(c=>Math.min(b.right,c.right)-Math.max(b.left,c.left)>.5&&Math.min(b.bottom,c.bottom)-Math.max(b.top,c.top)>.5));
  return {game:r('game'),table:r('table'),plane:r('plane'),hand:r('handrow'),handClipped,handOverlap,center:r('center'),tile:{w:tile.width,h:tile.height},width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth-innerWidth,title:document.querySelector('[data-game-title]').textContent,phase:S.phase};
 });
}
async function resize(page,w,h){
 await page.setViewportSize({width:w,height:h});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
 return measure(page);
}
function contained(m){
 assert.equal(m.phase,'turn');assert.equal(m.scroll,0);
 assert.ok(m.game.y>=-.5 && m.game.bottom<=m.height+.5);
 assert.ok(m.table.y>=m.game.y && m.hand.bottom<=m.game.bottom+.5);
 assert.ok(m.center.y>=m.table.y && m.center.bottom<=m.table.bottom);
 assert.ok(m.tile.w>10 && m.tile.h>10);assert.equal(m.handClipped,false);assert.equal(m.handOverlap,false);
}
function closeTo(a,b,tolerance=4){assert.ok(Math.abs(a-b)<=tolerance,`${a} vs ${b}`)}
test('ordinary and tall portrait fit equivalent hand widths for all three online editions; landscape and rotation remain unaffected',async()=>{
 for(const [edition,title] of [['blacklist','ブラックリスト雀'],['classic','ボド雀'],['plus','ボド雀＋']]){
  const plus=edition==='plus',context=await browser.newContext({viewport:{width:390,height:660}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await context.addInitScript(({classic})=>{
    sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
    if(classic)sessionStorage.setItem('bodojan.displayEdition','classic');
    class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}
    window.WebSocket=FakeSocket;
   },{classic:edition==='classic'});
   await page.goto(base+(plus?'plus/play.html':'')+'?online=1&room=ABCD2345');
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);
   await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),fixture(plus));
   await page.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn');
   const normal=await measure(page);contained(normal);assert.equal(normal.title,title);
   const tall=await resize(page,390,776);contained(tall);assert.equal(tall.title,title);
   closeTo(tall.game.h,663+23.4,.7);assert.ok(tall.table.h>=normal.table.h-1);assert.ok(tall.table.h-normal.table.h<30);
   closeTo(tall.tile.w,normal.tile.w,.5);closeTo(tall.tile.h,normal.tile.h,.7);
   const veryTall=await resize(page,390,844);contained(veryTall);closeTo(veryTall.table.h,tall.table.h,.1);closeTo(veryTall.plane.h,tall.plane.h,.1);closeTo(veryTall.tile.w,tall.tile.w,.1);closeTo(veryTall.tile.h,tall.tile.h,.1);
   const landscape=await resize(page,844,390);contained(landscape);closeTo(landscape.game.h,390,.6);closeTo(landscape.game.y,0,.6);
   const tablet=await resize(page,768,1024);contained(tablet);closeTo(tablet.game.h,1024,.6);
   const returned=await resize(page,390,660);contained(returned);closeTo(returned.table.h,normal.table.h,.1);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});

test('offline fits the same hand sizes in ordinary and tall portrait',async()=>{
 for(const edition of ['blacklist','classic','plus']){
  const plus=edition==='plus',context=await browser.newContext({viewport:{width:390,height:660}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+(plus?'plus/play.html?cpu=1':'?layoutTest=dense&edition='+edition));
   await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
   if(plus)await page.evaluate(()=>{clearTimeout(restartTimer);stopClock();closeDialog();S.phase='turn';S.turn=0;document.body.classList.remove('plus-booting');render()});
   const normal=await measure(page);contained(normal);
   const tall=await resize(page,390,776);contained(tall);assert.ok(tall.table.h>=normal.table.h-1);assert.ok(tall.table.h-normal.table.h<30);
   closeTo(tall.tile.w,normal.tile.w,.5);closeTo(tall.tile.h,normal.tile.h,.7);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});

test('discard faces keep their exact size and position from the first tile to a full river',async()=>{
 for(const [w,h] of [[390,776],[320,450],[768,1024],[844,390],[640,245],[1024,768]]){
  for(const plus of [false,true]){
   const context=await browser.newContext({viewport:{width:w,height:h}}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    await page.goto(base+(plus?'plus/play.html?cpu=1':'?layoutTest=dense&edition=classic'));
    await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
    if(plus)await page.evaluate(()=>{clearTimeout(restartTimer);stopClock();closeDialog();S.phase='turn';document.body.classList.remove('plus-booting');render()});
    for(const n of [2,3,4]){
     const max=plus?({2:44,3:29,4:22}[n]):({2:32,3:19,4:12}[n]);
     let first;
     for(const count of [...new Set([1,Math.min(11,max),Math.min(12,max),Math.min(13,max),max])]){
      const m=await page.evaluate(({n,count,plus})=>{
       if(plus){
        S.n=n;const p=S.players[0];S.players=Array.from({length:n},(_,i)=>({...p,name:'P'+i,hand:[0,1,2,7,8,9,21],melds:[],river:Array.from({length:count},(_,j)=>({t:j%25,reach:j===1,called:false})),drawn:null}));
        S.turn=0;S.phase='turn';S.deck=[0];paintRivers();resizeGame(true);
       }else{
        showLayoutPreview('dense',n);S.turn=0;S.phase='turn';
        S.players.forEach(p=>{p.d=Array.from({length:count},(_,j)=>({t:j%14,riichi:j===1}));p.reach=false});
        paintRivers(n===4?[2,1,3]:n===3?[1,null,2]:[1,null,null]);
       }
       const plane=$('plane'),face=document.querySelector('#river-own .river-face'),r=face.getBoundingClientRect();
       return {rt:parseFloat(plane.style.getPropertyValue('--rt')),cols:riverCols(),reserved:riverLayoutRows(riverCols()),tiles:document.querySelectorAll('#river-own .tile').length,face:[r.x,r.y,r.width,r.height],scroll:document.documentElement.scrollWidth-innerWidth};
      },{n,count,plus});
      assert.equal(m.tiles,count);assert.equal(m.scroll,0);assert.ok(m.cols*m.reserved>=max);
      if(first){closeTo(m.rt,first.rt,.001);assert.equal(m.cols,first.cols);m.face.forEach((v,i)=>closeTo(v,first.face[i],.1))}else first=m;
     }
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 }
});

test('short Plus table restores its own rail except when the decision would overlap it online',async()=>{
 const context=await browser.newContext({viewport:{width:780,height:330}}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await context.addInitScript(()=>{
   sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
   class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}
   window.WebSocket=FakeSocket;
  });
  await page.goto(base+'plus/play.html?online=1&room=ABCD2345');
  await page.waitForFunction(()=>!!window.testSocket?.onmessage);
  await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),fixture(true,4));
  await page.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn'&&S.n===4);
  await page.evaluate(()=>{S.declare=false;paintDecision('');resizeGame(true)});
  const measureShort=()=>page.evaluate(()=>{
   const face=document.querySelector('#river-own .river-face'),rect=face?.getBoundingClientRect(),head=document.querySelector('#backs-top i'),hand=$('handrow');
   return {rt:parseFloat($('plane').style.getPropertyValue('--rt')),cols:riverCols(),rows:riverLayoutRows(riverCols()),hidden:getComputedStyle($('backs-own')).display==='none',top:!!head&&head.getBoundingClientRect().height>0,hand:hand.querySelectorAll('.handtile').length,face:rect?[rect.x,rect.y,rect.width,rect.height]:null,clip:Array.from(document.querySelectorAll('#plane .river .river-face')).filter(el=>{const r=el.getBoundingClientRect(),sc=$('table-scene').getBoundingClientRect();return r.left<sc.left-1||r.right>sc.right+1||r.top<sc.top-1||r.bottom>sc.bottom+1}).length};
  });
  let small=await measureShort();assert.equal(small.cols,8);assert.equal(small.rows,3);assert.equal(small.hidden,false);assert.ok(small.top&&small.hand>=7);assert.ok(small.rt>19);
  for(const count of [1,22]){
   await page.evaluate(count=>{S.players.forEach(p=>p.river=Array.from({length:count},(_,j)=>({t:j%25,reach:j===1,called:false})));paintRivers();resizeGame(true)},count);
   const m=await measureShort();assert.equal(m.clip,0);closeTo(m.rt,small.rt,.001);if(count===1)small=m;else m.face.forEach((v,i)=>closeTo(v,small.face[i],.1));
  }
  await page.evaluate(()=>{S.last={t:21,from:1};paintDecision('ron')});assert.equal((await measureShort()).hidden,true);
  await page.evaluate(()=>paintDecision('pon'));assert.equal((await measureShort()).hidden,true);
  await page.evaluate(()=>paintDecision(''));assert.equal((await measureShort()).hidden,false);
  await resize(page,390,540);let shortPortrait=await measureShort();assert.ok([8,11].includes(shortPortrait.cols));assert.equal(shortPortrait.clip,0);
  await resize(page,320,450);let tiny=await measureShort();assert.equal(tiny.cols,11);
  await resize(page,390,660);let tall=await measureShort();assert.equal(tall.hidden,false);assert.equal(tall.cols,8);
  // Mobile browser chrome can reduce the visual viewport without changing
  // innerHeight. Compare actual CSS fits, not a fixed outer-height cutoff.
  await resize(page,393,800);
  for(const height of [665,540,500,665]){
   const m=await page.evaluate(height=>{
    Object.defineProperty(window.visualViewport,'height',{configurable:true,value:height});
    syncViewportVars();paintRivers();resizeGame(true);
    return {...portraitRiverChoice,actual:riverLayoutRows(riverCols()),rt:parseFloat($('plane').style.getPropertyValue('--rt'))}
   },height);
   assert.ok([2,3].includes(m.actual));assert.ok(m.rt>=Math.max(m.two,m.three)-.05);
  }
  await page.evaluate(()=>{delete window.visualViewport.height;syncViewportVars()});
  await resize(page,780,330);let returned=await measureShort();assert.equal(returned.hidden,false);closeTo(returned.rt,small.rt,.01);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});

test('Plus three-row discard guides show every planned slot and highlight the next cell in CPU and online play',async()=>{
 for(const online of [false,true]){
  const context=await browser.newContext({viewport:{width:780,height:330}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   if(online)await context.addInitScript(()=>{
    sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
    class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}
    window.WebSocket=FakeSocket;
   });
   await page.goto(base+'plus/play.html'+(online?'?online=1&room=ABCD2345':'?cpu=1'));
   if(online){
    await page.waitForFunction(()=>!!window.testSocket?.onmessage);
    await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),fixture(true,4));
   }
   await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
   await page.evaluate(()=>{clearTimeout(restartTimer);stopClock();closeDialog();S.n=4;const p=S.players[0];S.players=Array.from({length:4},(_,i)=>({...p,name:'P'+i,hand:[0,1,2,7,8,9,21],melds:[],river:[],drawn:null}));S.phase='turn';S.turn=0;S.deck=[0];document.body.classList.remove('plus-booting');render()});
   for(const [width,height] of [[780,330],[390,660],[390,600],[640,245],[768,1024]]){
    await resize(page,width,height);
    let initial;
    for(const count of [0,7,8,15,16,21,22]){
     const m=await page.evaluate(count=>{
      S.players.forEach(p=>p.river=Array.from({length:count},(_,j)=>({t:j%25,reach:false,called:false})));paintRivers();resizeGame(true);
      const own=$('river-own'),cells=[...own.querySelectorAll('.river-cell')],guide=own.querySelector('.next-guide'),plain=own.querySelector('.river-guide:not(.next-guide)');
      const css=guide?getComputedStyle(guide,'::after'):null,normal=plain?getComputedStyle(plain,'::after'):null,first=cells[0].getBoundingClientRect();
      return {rows:[...document.querySelectorAll('#plane .river')].map(el=>el.children.length),tiles:own.querySelectorAll('.tile').length,guides:own.querySelectorAll('.river-guide').length,capacity:cells.length,next:cells.indexOf(guide),nextStyle:css?.borderColor,normalStyle:normal?.borderColor,style:css?.borderTopStyle,rt:parseFloat($('plane').style.getPropertyValue('--rt')),first:[first.x,first.y,first.width,first.height]};
     },count);
     assert([2,3].includes(m.rows[0])&&m.rows.every(n=>n===m.rows[0]));assert(m.capacity>=22);assert.equal(m.tiles,count);assert.equal(m.guides,m.capacity-count);assert.equal(m.next,count<m.capacity?count:-1);
     if(count<m.capacity){assert.equal(m.style,'dashed');assert.equal(m.nextStyle,'rgba(233, 214, 166, 0.26)')}if(count+1<m.capacity)assert.equal(m.normalStyle,'rgba(230, 244, 227, 0.1)');
     if(initial){closeTo(m.rt,initial.rt,.001);m.first.forEach((v,i)=>closeTo(v,initial.first[i],.1))}else initial=m;
    }
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});

test('larger game menu buttons fit beside all table information in all editions, CPU and online',async()=>{
 for(const edition of ['classic','blacklist','plus'])for(const online of [false,true]){
  const plus=edition==='plus',context=await browser.newContext({viewport:{width:780,height:330}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await context.addInitScript(({classic,online})=>{
    if(classic)sessionStorage.setItem('bodojan.displayEdition','classic');
    if(online){sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=FakeSocket;}
   },{classic:edition==='classic',online});
   await page.goto(base+(plus?'plus/play.html':'')+(online?'?online=1&room=ABCD2345':plus?'?cpu=1':'?layoutTest=dense&edition='+edition));
   if(online){await page.waitForFunction(()=>!!window.testSocket?.onmessage);await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),fixture(plus,4))}
   await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
   if(!online&&plus)await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();S.n=4;const p=S.players[0];S.players=Array.from({length:4},(_,i)=>({...p,name:'P'+i,hand:[0,1,2,7,8,9,21],melds:[],river:[],drawn:null}));S.turn=0;S.phase='turn';S.deck=[0];document.body.classList.remove('plus-booting');render()});
   // Empty river and next-cell guides must share the quieter colors, regardless
   // of series or mode. The CSS does not change tile geometry or pointer behavior.
   const guides=await page.evaluate(()=>{
    const plain=document.querySelector('#plane .river-guide:not(.next-guide)'),next=document.querySelector('#plane .river-guide.next-guide');
    if(!plain||!next)throw Error('river placement guide missing');
    return [getComputedStyle(plain,'::after').borderColor,getComputedStyle(next,'::after').borderColor,getComputedStyle(plain,'::after').borderTopStyle,getComputedStyle(plain).pointerEvents];
   });
   assert.deepEqual(guides,['rgba(230, 244, 227, 0.1)','rgba(233, 214, 166, 0.26)','dashed','none']);
   for(const [width,height] of [[320,450],[393,665],[390,540],[640,245],[560,270],[780,330],[844,390],[768,1024],[1366,768]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
    const result=await page.evaluate(()=>{
     const menu=document.querySelector('#game>header>div:last-child'),buttons=[...menu.querySelectorAll('button')];
     const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'};
     const obs=[...document.querySelectorAll('#top .info,#left .info,#right .info,#game>header .header-brand>b,#round,#dora-hud,.online-status,.plus-online-status,#center,#plane .river .river-face,#plane .handbacks i>span')].filter(visible);
     const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
     return {title:document.querySelector('[data-game-title]').textContent,buttons:buttons.map(b=>{const r=b.getBoundingClientRect();return {label:b.textContent,x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,active:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),collision:obs.filter(o=>overlap(r,o.getBoundingClientRect())).map(o=>o.id||o.className)}}),scroll:document.documentElement.scrollWidth-innerWidth};
    });
    assert.equal(result.buttons.length,plus?3:2);assert.equal(result.scroll,0);
    for(const b of result.buttons){
     const min=width<height?(width<=360?36:40):height<=270?28:34;
     assert(b.h>=min-.5&&b.w>=44&&b.x>=0&&b.y>=0&&b.right<=width+.5&&b.bottom<=height+.5&&b.active&&b.collision.length===0,JSON.stringify({edition,online,width,height,b,result}));
    }
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});

test('Plus portrait tablet keeps both revealed side hands within the table without moving rivers or normal rails',async()=>{
 const context=await browser.newContext({viewport:{width:768,height:1024},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base+'plus/play.html?cpu=1');await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  for(const [width,height] of [[600,960],[768,1024],[800,1280]]){
   await page.setViewportSize({width,height});
   for(const [n,seat,side] of [[4,1,'left'],[4,3,'right'],[3,2,'right'],[2,1,'top']]){
    const result=await page.evaluate(({n,seat,side})=>{
     serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');clearFlash();clearRonBeam();
     picks=[0,1,3,2,4,5,6];avatarIds=[0,1,2,3];S=newState(Array(n).fill(25000),0,0);
     Object.assign(S,{n,length:0,round:0,honba:1,dealer:0,dealerBonus:true,honbaBonus:true,limit:30,before:Array(n).fill(25000),phase:'turn',turn:0});
     const pool=plusDeck(25,13),take=t=>{const j=pool.indexOf(t);if(j<0)throw Error('copies');pool.splice(j,1);return t},p=S.players[seat];
     p.hand=[14,15,16,21].map(take);p.melds=[[8,8,8].map(take)];p.meldSources=[{from:0,slot:0}];p.river=[];
     for(let i=0;i<n;i++)if(i!==seat){S.players[i].hand=pool.splice(20,7);S.players[i].river=[]}
     S.dora=take(24);S.uraDora=take(23);
     for(let j=0;j<8;j++)for(let i=0;i<n;i++)S.players[i].river.push({t:pool.splice(Math.floor(pool.length/2),1)[0],reach:false});
     const t=take(21);S.players[0].river.push({t,reach:false});S.last={from:0,t,item:S.players[0].river.at(-1)};S.deck=pool;
     winHandsRevealed=false;$('table').classList.remove('revealing','winhold');render();resizeGame(true);stopClock();
     const rect=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(x=>Math.round(x*100)/100)};
     const geometry=()=>[rect($('plane')),...[...document.querySelectorAll('#plane .river .river-cell')].map(rect)];
     const before=geometry();
     S.phase='react';S.winFrom=0;resultData([seat],false);S.winWord='ロン！';winHandsRevealed=true;$('table').classList.add('revealing');render();resizeGame(true);stopClock();
     const rail=$('backs-'+side),tiles=[...rail.querySelectorAll('.tile')].map(rect),table=rect($('table'));
     return {before,after:geometry(),opened:rail.classList.contains('opened'),tiles:tiles.length,clip:tiles.length?Math.max(0,table[0]-Math.min(...tiles.map(t=>t[0])),Math.max(...tiles.map(t=>t[2]))-table[2]):null};
    },{n,seat,side});
    assert(result.opened&&result.tiles>0&&result.clip<=1,JSON.stringify({width,height,n,seat,clip:result.clip}));
    assert.deepEqual(result.after,result.before);
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});

test('large landscape four-player rivers expand to three rows offline and online without changing on discard or rotation',async()=>{
 for(const [edition,plus] of [['classic',false],['blacklist',false],['plus',true]]){
  const context=await browser.newContext({viewport:{width:1024,height:768}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',r=>r.request().resourceType()==='media'||/\/game-audio\.mjs|\/bgm\.mjs/.test(r.request().url())?r.abort():r.continue());
  try{
   await context.addInitScript(({edition})=>{
    sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));
    if(edition==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');
    class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}
    window.WebSocket=FakeSocket;
   },{edition});
   await page.goto(base+(plus?'plus/play.html':'')+'?online=1&room=ABCD2345');
   await page.waitForFunction(()=>!!window.testSocket?.onmessage);
   await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),fixture(plus,4));
   await page.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn'&&S.n===4);
   const measureRiver=()=>page.evaluate(()=>{
    const plane=$('plane'),face=document.querySelector('#river-own .river-face'),r=face?.getBoundingClientRect(),scene=$('table-scene').getBoundingClientRect();
    return {rt:parseFloat(plane.style.getPropertyValue('--rt')),cols:riverCols(),rows:riverLayoutRows(riverCols()),tiles:document.querySelectorAll('#river-own .tile').length,face:r&&[r.x,r.y,r.width,r.height],clip:[...document.querySelectorAll('#plane .river .river-face')].filter(el=>{const a=el.getBoundingClientRect();return a.left<scene.left-1||a.right>scene.right+1||a.top<scene.top-1||a.bottom>scene.bottom+1}).length};
   });
   const large=await measureRiver();assert.equal(large.rows,3);assert.equal(large.cols,plus?8:4);
   const max=plus?22:12;
   let first;
   for(const count of [1,max]){
    await page.evaluate(({count,plus})=>{if(plus){S.players.forEach(p=>p.river=Array.from({length:count},(_,j)=>({t:j%25,reach:j===1,called:false})));paintRivers()}else{S.players.forEach(p=>p.d=Array.from({length:count},(_,j)=>({t:j%14,riichi:j===1})));paintRivers([2,1,3])}resizeGame(true)},{count,plus});
    const m=await measureRiver();assert.equal(m.tiles,count);assert.equal(m.clip,0);assert.equal(m.rows,3);assert.equal(m.rt,large.rt);
    if(first)m.face.forEach((v,i)=>closeTo(v,first.face[i],.1));else first=m;
   }
   await resize(page,844,390);const short=await measureRiver();assert.equal(short.rows,plus?3:2);assert.equal(short.clip,0);
   await resize(page,1024,768);const again=await measureRiver();assert.equal(again.rows,3);assert.equal(again.cols,large.cols);closeTo(again.rt,large.rt,.1);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});

test('wide desktop scales tiles without changing touch or phone layout; full rivers stay within the scene',async()=>{
 for(const edition of ['blacklist','classic','plus']){
  const plus=edition==='plus';
  for(const online of [false,true]){
   const context=await browser.newContext({viewport:{width:1920,height:940}}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    await context.addInitScript(({edition,online})=>{
     if(edition==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');
     if(online){sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class WS{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;queueMicrotask(()=>this.onopen?.())}send(){}close(){}}window.WebSocket=WS}
    },{edition,online});
    await page.goto(base+(plus?'plus/play.html':'')+(online?'?online=1&room=ABCD2345':plus?'?cpu=1':'?layoutTest=dense&edition='+edition));
    if(online){await page.waitForFunction(()=>!!window.testSocket?.onmessage);await page.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),fixture(plus,4))}
    else{await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);if(plus)await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=0;render()})}
    await page.evaluate(plus=>{
     if(plus){S.n=4;S.players.forEach((p,i)=>{p.hand=[0,1,2,7,8,9,21,22];p.melds=[];p.river=Array.from({length:22},(_,j)=>({t:j%25,reach:j===1,called:false}));p.drawn=22});paintRivers();resizeGame(true)}
     else{S.players.forEach(p=>{p.d=Array.from({length:12},(_,j)=>({t:j%14,riichi:j===1}))});paintRivers([2,1,3]);resizeGame()}
    },plus);
    for(const [width,height] of [[1920,940],[1366,768],[844,390],[390,660],[1920,940]]){
     await resize(page,width,height);
     const m=await page.evaluate(()=>{
      const scene=$('table-scene').getBoundingClientRect(),plane=$('plane'),hand=document.querySelector('#handrow .handtile').getBoundingClientRect();
      const face=document.querySelector('#river-own .river-face').getBoundingClientRect(),rivers=['own','top','left','right'].map(k=>layoutBounds('#river-'+k+' .river-face,#river-'+k+' .river-side')).filter(Boolean);
      const clip=rivers.filter(r=>r.left<scene.left-1||r.right>scene.right+1||r.top<scene.top-1||r.bottom>scene.bottom+1).length;
      const collision=rivers.some((r,i)=>rivers.slice(i+1).some(a=>layoutRectGap(a,r)<-1)||layoutRectGap(r,$('center').getBoundingClientRect())<-1);
      return {desktop:desktopTileLayout(),rt:parseFloat(plane.style.getPropertyValue('--rt')),face:face.width,hand:hand.width,clip,collision,scroll:document.documentElement.scrollWidth-innerWidth};
     });
     console.log(edition,online?'online':'CPU',width,height,m);
     assert.equal(m.scroll,0);assert.equal(m.desktop,width>=1200);assert.equal(m.clip,0);if(m.desktop)assert.equal(m.collision,false);
     if(width===1920){assert.ok(m.face>(plus?37:48));assert.ok(m.hand>105)}
     if(width===844){if(plus)assert.ok(m.rt>=22.05-.02,'Plus must not shrink from the v0.127 river size');else assert.ok(Math.abs(m.rt-26.83)<.02)}
     if(width===390){assert.ok(Math.abs(m.rt-(plus?21.95757:27.2812))<.02)}
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 }
});

test('base hand portraits reserve an identical name band for short and long names in both editions',async()=>{
 for(const edition of ['classic','blacklist']){
  const context=await browser.newContext({viewport:{width:390,height:660}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',r=>r.request().resourceType()==='media'||/\/game-audio\.mjs|\/bgm\.mjs/.test(r.request().url())?r.abort():r.continue());
  try{
   await page.goto(base+'?layoutTest=dense&edition='+edition);
   for(const [width,height] of [[320,450],[390,660],[640,245],[844,390],[768,1024],[1366,768]]){
    await page.setViewportSize({width,height});
    const stats=[];
    for(const tiles of [[8,9,10,11,0,1,2,3,4],[5,6,7,12,13,14,0,1,2]]){
     await page.evaluate(tiles=>{showLayoutPreview('dense',4);S.turn=0;S.phase='turn';S.players[0].h=tiles;render()},tiles);
     await page.evaluate(()=>Promise.all([...document.querySelectorAll('#handrow .handtile img')].map(i=>i.decode())));
     stats.push(...await page.evaluate(()=>[...document.querySelectorAll('#handrow .handtile')].map(t=>{
      const img=t.querySelector('img'),art=t.querySelector('.art').getBoundingClientRect(),name=t.querySelector('.name').getBoundingClientRect(),r=img.getBoundingClientRect();
      const range=document.createRange();range.selectNodeContents(t.querySelector('.name'));const text=range.getBoundingClientRect();
      return {art:art.height,name:name.height,scale:Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight)*img.naturalHeight,overflow:text.left<name.left-.5||text.right>name.right+.5||text.top<name.top-.5||text.bottom>name.bottom+.5}
     })));
    }
    for(const m of stats){closeTo(m.art,stats[0].art,.05);closeTo(m.name,stats[0].name,.05);closeTo(m.scale,stats[0].scale,.2);assert.equal(m.overflow,false)}
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});

test('Base and Blacklist use the same hand dimensions offline and online at the same viewport',async()=>{
 for(const edition of ['classic','blacklist']){
  const offline=await browser.newPage({viewport:{width:390,height:660}}),online=await browser.newPage({viewport:{width:390,height:660}}),errors=[];
  try{
   for(const page of [offline,online]){page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().resourceType()==='media'||/\/game-audio\.mjs|\/bgm\.mjs/.test(r.request().url())?r.abort():r.continue())}
   await online.addInitScript(ed=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));if(ed==='classic')sessionStorage.setItem('bodojan.displayEdition','classic');class FakeSocket{static OPEN=1;constructor(){this.readyState=1;window.testSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=FakeSocket},edition);
   await offline.goto(base+'?layoutTest=hand-fixed-9&edition='+edition);await online.goto(base+'?online=1&room=ABCD2345');await online.waitForFunction(()=>!!window.testSocket?.onmessage);
   const get=page=>page.evaluate(()=>{
    const r=e=>e.getBoundingClientRect(),row=$('handrow'),tiles=[...row.querySelectorAll('.handtile')],boxes=tiles.map(r),rr=r(row),game=r($('game')),table=r($('table')),self=r($('self-seat')),style=getComputedStyle(row);
    return {w:boxes[0].width,h:boxes[0].height,hand:[rr.width,rr.height],count:boxes.length,span:boxes.at(-1).right-boxes[0].left,leading:boxes[0].left-rr.left,trailing:rr.right-boxes.at(-1).right,bounds:boxes.every(b=>b.left>=rr.left-.5&&b.right<=rr.right+.5&&b.top>=rr.top-.5&&b.bottom<=rr.bottom+.5),gap:boxes.slice(1).every((b,i)=>b.left>=boxes[i].right-.5),game:[game.y,game.height],table:[table.y,table.height],fit:[style.getPropertyValue('--fit-tile'),style.getPropertyValue('--fit-tile-height')],title:gameTitle(),state:S.phase}
   });
   const envelope=fixture(false,4);await online.evaluate(m=>window.testSocket.onmessage({data:JSON.stringify(m)}),envelope);await online.waitForFunction(()=>typeof S!=='undefined'&&S?.phase==='turn'&&S.n===4);await online.evaluate(()=>{window.auditFullHand=S.players[0].h.slice()});
   for(const [width,height] of [[320,450],[360,640],[390,540],[390,660],[390,776],[390,844],[430,932],[640,245],[844,390],[768,1024],[1024,768],[1366,768],[1920,1080]]){
    await offline.setViewportSize({width,height});await online.setViewportSize({width,height});

    for(const n of [9,8]){
     for(const page of [offline,online]){
      if(page===offline)await page.evaluate(n=>showLayoutPreview('hand-fixed-'+n,4),n);
      else await page.evaluate(n=>{S.players[0].h=window.auditFullHand.slice(0,n);S.players[0].drawn=n===9;render();resizeGame(true)},n);
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     }
     const a=await get(offline),b=await get(online);
     assert.equal(a.count,n);assert.equal(b.count,n);assert.ok(a.bounds&&a.gap&&b.bounds&&b.gap);closeTo(a.w,b.w,.1);closeTo(a.h,b.h,.1);a.hand.forEach((v,i)=>closeTo(v,b.hand[i],.1));
    }
   }
   assert.deepEqual(errors,[]);
  }finally{await offline.close();await online.close()}
 }
});

test('Base and Blacklist dora shine repeats every four seconds, respects reduced motion',async()=>{
 for(const edition of ['classic','blacklist']){
  const page=await browser.newPage({viewport:{width:390,height:660},reducedMotion:'no-preference'});
  try{
   await page.route('**/*',r=>r.request().resourceType()==='media'||/\/game-audio\.mjs|\/bgm\.mjs/.test(r.request().url())?r.abort():r.continue());
   await page.goto(base+'?layoutTest=dora&edition='+edition);
   await page.waitForSelector('#handrow .dora-tile');
   const inspect=()=>page.evaluate(()=>{const el=document.querySelector('#handrow .dora-tile .art'),css=getComputedStyle(el,'::after');return {name:css.animationName,duration:css.animationDuration,offset:parseFloat($('game').style.getPropertyValue('--dora-offset'))}});
   const normal=await inspect();assert.equal(normal.name,'dora-glint');assert.equal(normal.duration,'4s');assert.ok(normal.offset<=0&&normal.offset>-4000);
   await page.emulateMedia({reducedMotion:'reduce'});assert.equal((await inspect()).name,'none');
  }finally{await page.close()}
 }
});

test('Base/Blacklist landscape opening band never covers a portrait or name, and dora avoids seats',async()=>{
 for(const edition of ['classic','blacklist']){
  const page=await browser.newPage({viewport:{width:390,height:660},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.route('**/*',r=>r.request().resourceType()==='media'||/\/game-audio\.mjs|\/bgm\.mjs/.test(r.request().url())?r.abort():r.continue());
   await page.goto(base+'?layoutTest=home&edition='+edition);
   for(const [width,height] of [[320,450],[390,660],[640,245],[780,330],[844,390],[768,1024],[1366,768]]){
    await page.setViewportSize({width,height});
    for(const n of [2,3,4]){
     await page.evaluate(n=>showLayoutPreview('intro',n),n);
     const intro=await page.evaluate(()=>{const r=e=>e.getBoundingClientRect(),overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5,t=r(document.querySelector('.introtitle')),p=r($('panel'));return {cards:[...document.querySelectorAll('.introcard')].map(c=>{const b=r(c);return {art:overlap(t,r(c.querySelector('.avatar'))),name:overlap(t,r(c.querySelector('b'))),clip:b.bottom>p.bottom+.5||b.top<p.top-.5}}),scroll:$('panel').scrollHeight-$('panel').clientHeight}});
     assert.equal(intro.cards.length,n);assert.ok(intro.cards.every(c=>!c.art&&!c.name&&!c.clip)&&intro.scroll<=1,JSON.stringify({edition,width,height,n,intro}));
     await page.evaluate(n=>showLayoutPreview('dora',n),n);
     const dora=await page.evaluate(()=>{const r=e=>e.getBoundingClientRect(),d=r($('dora-hud')),visible=e=>r(e).width>0&&r(e).height>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none',overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;return {within:d.left>=0&&d.right<=innerWidth&&d.top>=0&&d.bottom<=innerHeight,blocked:[...document.querySelectorAll('#top .info,#left .info,#right .info,#self-seat .info,#game>header>div:last-child,.header-brand>b,#round')].filter(visible).some(e=>overlap(d,r(e)))}});
     assert.ok(dora.within&&!dora.blocked,JSON.stringify({edition,width,height,n,dora}));
    }
   }
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
});
