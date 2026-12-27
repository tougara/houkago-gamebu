import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createBodojan,bodojanAction,bodojanView,advanceBodojan} from '../worker/src/bodojan-engine.js';
import {createBodojanPlus,bodojanPlusAction,bodojanPlusView,advanceBodojanPlus} from '../worker/src/bodojan-plus-engine.js';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(data)}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
function fixture(plus,count){
 const members=Array.from({length:4},(_,i)=>({id:'p'+i,name:'参加者'+i,connected:true})),[create,action,advance,view]=plus?[createBodojanPlus,bodojanPlusAction,advanceBodojanPlus,bodojanPlusView]:[createBodojan,bodojanAction,advanceBodojan,bodojanView];
 const g=create(members,'p0',1000),act=(i,a,extra={})=>assert(action(g,'p'+i,{stamp:g.stamp,action:a,...extra},g.phaseStart+1));
 const step=()=>assert(advance(g,g.deadline));
 act(0,'settings',{settings:{...g.settings,multi:true,furiten:false}});act(0,'begin');step();g.turn=0;g.dealer=1;g.honba=1;g.pot=1000;g.players[1].score-=1000;
 if(plus){
  const filler=[0,2,4,7,9,11,14],waiting=[0,0,9,9,18,18,21];
  g.phase='turn';g.phaseStart=10000;g.deadline=45000;g.wall=[20,19,18,17,16,15,14];g.players.forEach((p,i)=>{p.hand=i===0?[...filler,21]:(i===1||count===2&&i===3)?waiting.slice():filler.slice();p.drawn=i===0?21:null;p.reach=i===1;p.ippatsu=false;p.melds=[];p.meldSources=[];p.river=[];p.furitenPassed=false;p.reserve=20000});
 }else{
  g.dora=6;g.players[0].h=[3,3,3,4,4,4,5,5,6];g.players[1].h=[1,1,1,2,2,2,6,6];g.players[2].h=[4,4,4,5,5,5,7,8];g.players[3].h=[0,0,0,1,1,1,7,8];g.players.forEach((p,i)=>p.reach=i===1||count===2&&i===3);
 }
 const room=()=>({type:'room',room:{code:'ABCD2345',gameId:plus?'bodojan-plus':'bodojan',phase:'bodojan',hostId:'p0',members,bodojan:view(g,'p0',g.phaseStart+20000)}});
 const before=room();act(0,'discard',{index:plus?7:8,reach:false});step();assert.equal(g.phase,'ron');act(1,'ron',{accept:true});if(count===2)act(3,'ron',{accept:true});assert.equal(g.phase,'result');return {before,after:room(),result:g};
}
async function unlock(page){
 await page.waitForFunction(()=>!!window.BodojanSE);
 await page.evaluate(()=>window.BodojanSE.gesture());
 await page.waitForFunction(()=>window.BodojanSE.ready());
 await page.evaluate(()=>{const g=window.BodojanSE;g.setLevels({master:55,scene:100});window.revealCues=[];window.revealStops=0;const p=g.player,play=p.play.bind(p),stop=p.stop.bind(p);p.play=(id,...args)=>{if(id==='role'||id==='role-high')window.revealCues.push(id);return play(id,...args)};p.stop=(...args)=>{window.revealStops++;return stop(...args)}});
}
const measure=()=>{const panel=document.getElementById('panel'),details=panel.querySelector('.result-details'),button=panel.querySelector(':scope>button'),cards=Array.from(details.querySelectorAll('.rd-card')),rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};return {cards:cards.map(c=>{const rows=Array.from(c.querySelectorAll('.rd-breakdown dl>div'));return {names:rows.map(e=>e.querySelector('dt').textContent),rowCount:rows.length,visible:rows.filter(e=>getComputedStyle(e).visibility==='visible').length,total:!c.querySelector('.rd-amount').classList.contains('rd-pending')}}),layout:[details.scrollHeight,details.clientHeight,rect(details),rect(button)],cta:button.getBoundingClientRect().bottom<=innerHeight+1,sounds:window.revealCues.slice(),stops:window.revealStops}};
test('real offline and online result cards reveal rows and existing WebAudio cues in sequence, preserve geometry and allow immediate proceed',async()=>{
 for(const plus of [false,true])for(const online of [false,true])for(const count of [1,2]){
  const context=await browser.newContext({viewport:count===1?{width:390,height:660}:{width:640,height:245}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   const f=fixture(plus,count);
   if(online)await context.addInitScript(()=>{sessionStorage.setItem('houkago-online-session-v1',JSON.stringify({code:'ABCD2345',id:'p0',token:'a'.repeat(64)}));class WS{static OPEN=1;constructor(){this.readyState=1;window.auditSocket=this;setTimeout(()=>this.onopen?.(),0)}send(){}close(){}}window.WebSocket=WS});
   await page.goto(base+(plus?'plus/play.html':'')+(online?'?online=1&room=ABCD2345':'?layoutTest=home&edition=classic'));
   if(online){await page.waitForFunction(()=>!!window.auditSocket?.onmessage);await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),f.before)}
   else if(plus){await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog()})}
   await unlock(page);
   if(online){await page.evaluate(m=>window.auditSocket.onmessage({data:JSON.stringify(m)}),f.after)}
   else if(plus){await page.evaluate(({results,winFrom,players,plan,last})=>{S.phase='result';S.results=results;S.winFrom=winFrom;S.winWord=results.length===1?'ロン！':'ダブロン！';S.last={from:last.from,t:last.t};S.plan=plan;S.before=Array(4).fill(25000);S.players.forEach((p,i)=>{p.hand=players[i].hand;p.melds=players[i].melds||[];p.reach=players[i].reach;p.score=players[i].score});showResult()},{results:f.result.results,winFrom:f.result.winFrom,players:f.result.players,plan:f.result.plan,last:f.result.last})}
   else {await page.evaluate(count=>{showLayoutPreview('double-ron',4);BodojanResultDetail.cancel($('panel'));window.revealCues.length=0;roundResult={...roundResult,wins:roundResult.wins.slice(0,count),word:count===1?'ロン！':'ダブロン！'};showWinResult()},count)}
   const initial=await page.evaluate(measure);assert.equal(initial.cards.length,count);assert(initial.cards.every(c=>!c.total));assert(initial.cta);
   await page.waitForFunction(()=>window.revealCues.includes('role'));
   const middle=await page.evaluate(measure);assert(middle.cards.every(c=>c.visible>=1&&!c.total));assert(middle.cta);
   if(plus){assert(middle.cards.some(c=>c.names[0].startsWith('基本の和了')));assert(middle.cards.some(c=>c.names.some(x=>x.includes('スートイツ'))))}
   if(count===2){
    // Clicking the normal score-movement button remains possible at any stage.
    await page.locator('#panel>button.gold').click();
    const prior=await page.evaluate(()=>window.revealCues.length);
    await page.waitForTimeout(1000);assert.equal(await page.evaluate(()=>window.revealCues.length),prior);
    assert.equal(await page.evaluate(()=>$('panel').dataset.view),'score');assert(await page.evaluate(()=>window.revealStops)>middle.stops);
   }else{
    await page.waitForFunction(()=>window.revealCues.includes('role-high'));
    await page.waitForTimeout(500);const final=await page.evaluate(measure);
    assert(final.cards.every(c=>c.total&&c.visible===c.rowCount));assert.deepEqual(final.layout,initial.layout);assert(final.cta);
    assert.equal(final.sounds.at(-1),'role-high');assert.equal(final.sounds.filter(x=>x==='role').length,Math.max(...final.cards.map(c=>c.rowCount)) + 1); // deposit subtotal
    await page.evaluate(plus=>plus?showResult():showWinResult(),plus);
    await page.waitForTimeout(650);const again=await page.evaluate(measure);assert(again.cards.every(c=>c.total&&c.visible===c.rowCount));assert.deepEqual(again.sounds,final.sounds);
   }
   assert.deepEqual(errors,[]);
  } finally {await context.close()}
 }
});

test('reduced motion shows the complete breakdown immediately without new result SE',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'}),page=await context.newPage();
 try{await page.goto(base+'?layoutTest=home&edition=classic');await unlock(page);await page.evaluate(()=>showLayoutPreview('double-ron',4));const result=await page.evaluate(measure);assert(result.cards.every(c=>c.total&&c.visible===c.rowCount));await page.waitForTimeout(700);assert.deepEqual(await page.evaluate(()=>window.revealCues),[])}
 finally{await context.close()}
});

test('SE off suppresses result cues but preserves the staged score text',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:660}}),page=await context.newPage();
 try{await page.goto(base+'?layoutTest=home&edition=classic');await unlock(page);await page.evaluate(()=>{sound=false;showLayoutPreview('double-ron',4)});assert((await page.evaluate(measure)).cards.some(c=>!c.total));await page.waitForFunction(()=>!document.querySelector('.rd-amount.rd-pending'));assert.deepEqual(await page.evaluate(()=>window.revealCues),[])}
 finally{await context.close()}
});

test('six-row score with deposit and ura-dora fits typical phone sizes without clipping the gain or hand',async()=>{
 for(const edition of ['plus','classic','blacklist']){
  const plus=edition==='plus',context=await browser.newContext({viewport:{width:780,height:330},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+(plus?'plus/play.html?cpu=1':'?layoutTest=home&edition='+edition));
   if(plus){await page.waitForFunction(()=>typeof S!=='undefined'&&!!S);await page.evaluate(()=>{serial++;clearTimeout(restartTimer);stopClock();closeDialog()})}
   for(const [width,height] of [[780,330],[393,665],[390,600],[320,450],[640,245],[844,390],[768,1024],[1366,768]]){
    await page.setViewportSize({width,height});
    await page.evaluate(({plus})=>{
     const rows=plus?[['基本の和了',1000,'キホンノホーラ'],['リーチ',1000],['一発',500,'イッパツ'],['二色同順',1000,'ニショクドウジュン'],['親倍率 ×1.5',1750],['100点単位の端数調整',50]]:[['ボドゲ会',3500],['ドラ×2',600],['積み棒（1本）',300]];
     const card=BodojanResultDetail.panel({avatar:avatar(plus?15:0,'heroavatar'),name:'あなた',character:plus?'きほ':'雄大',dealer:true,groups:plus?[[0,1,2],[7,8,9],[4,4]]:[[0,0,0],[1,1,1],[2,2,2]],winningTile:0,dora:1,uraDora:plus?11:null,drawLabel:'ロン',rows,amount:5300,pot:1000,format:formatPoints,tile,high:true});
     const html='<h2>ロン！</h2><div class="ron-source">CPU 1 の捨て牌（みおりん 一） → あなた</div><div class="result-details">'+card+'</div><p class="round-result-note">親の和了・連荘 ／ 供託 1,000点 → あなた</p><button class="gold">得点移動へ</button>';
     if(plus)openDialog(html,'result');else pop(html,'result');
     BodojanResultDetail.reveal($('panel'),{key:Math.random(),animate:false});
    },{plus});
    const result=await page.evaluate(()=>{
     const p=$('panel'),d=p.querySelector('.result-details'),r=d.getBoundingClientRect(),rt=p.querySelector('.rd-amount').getBoundingClientRect(),b=p.querySelector(':scope>button').getBoundingClientRect();
     return {fit:d.dataset.rdFit,overflow:d.scrollHeight-d.clientHeight,xOverflow:d.scrollWidth-d.clientWidth,amount:rt.bottom,limit:r.top+d.clientHeight,cta:b.bottom,viewport:innerHeight,tiles:p.querySelectorAll('.rd-hand .rd-tile').length,score:p.querySelector('.rd-amount strong').textContent};
    });
    assert(result.overflow<=1&&result.xOverflow<=1&&result.amount<=result.limit+1&&result.cta<=result.viewport+1,JSON.stringify({edition,width,height,result}));
    assert.equal(result.tiles,plus?8:9);assert.match(result.score,/6,300/);
   }
   // The same open result must also adapt when the device rotates or
   // its browser controls change the available height.
   for(const [width,height] of [[780,330],[390,600],[844,390]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
    await page.waitForFunction(()=>{const d=$('panel').querySelector('.result-details'),a=d.querySelector('.rd-amount');return d.scrollHeight<=d.clientHeight+1&&a.getBoundingClientRect().bottom<=d.getBoundingClientRect().top+d.clientHeight+1});
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }
});
