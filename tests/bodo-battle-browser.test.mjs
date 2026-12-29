import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
let server,browser,base;
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+path);if(!file.startsWith(root+sep)&&file!==root)return res.writeHead(403).end();
  if(path.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png'}[extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime}).end(bytes)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
async function open(width,height){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<650,hasTouch:width<650});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/games/bodo-battle/',{waitUntil:'load'});
 await page.locator('[data-act=start-local]').waitFor();
 assert.equal(await page.title(),'ボドバト | 放課後ゲーム部');
 assert.equal(await page.locator('.hero h1').textContent(),'ボドバト');
 assert.equal(await page.locator('#home b').textContent(),'ボドバト');
 return{context,page,errors};
}
async function noHorizontal(page){
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2);
}
async function checkCardLayout(page,selector){
 const rows=await page.locator(selector).evaluateAll(cards=>cards.map(card=>{
  const b=s=>card.querySelector(s).getBoundingClientRect(),type=b('.card-type'),power=b('.card-power'),portrait=b('.portrait'),crop=b('.portrait-crop'),art=b('.card-art'),name=b('.card-name'),desc=b('.card-desc');
  const [x1,y1,x2,y2]=card.querySelector('.portrait').dataset.faceBox.split(',').map(Number);
  const faceInside=art.left+art.width*x1>=crop.left-1&&art.top+art.height*y1>=crop.top-1&&art.left+art.width*x2<=crop.right+1&&art.top+art.height*y2<=crop.bottom+1;
  const square=Math.abs(crop.width-crop.height)<=1;
  return {faceInside,square,headerClear:Math.max(type.bottom,power.bottom)<=portrait.top+1,typeClear:power.right<=type.left+1,portraitClear:portrait.bottom<=name.top+1,descClear:desc.bottom<=card.getBoundingClientRect().bottom+1,artTop:art.top>=portrait.top,overflow:card.scrollWidth>card.clientWidth+1};
 }));
 assert(rows.length>0);assert(rows.every(row=>row.faceInside&&row.square&&row.headerClear&&row.typeClear&&row.portraitClear&&row.descClear&&row.artTop&&!row.overflow),JSON.stringify(rows));
}
async function traceReveals(page){
 await page.evaluate(()=>{
  window.__revealTrace=[];window.__cutinTrace=[];
  new MutationObserver(()=>{
   const r=document.querySelector('.staged-reveal'),cutin=document.querySelector('#battle-cutin');
   if(r){
    const stage=Number(r.dataset.revealStage),round=Number(r.dataset.revealRound),prev=window.__revealTrace.at(-1);
    if(!prev||prev.stage!==stage||prev.round!==round)window.__revealTrace.push({round,stage,time:performance.now(),first:Number(r.dataset.firstSeat),visible:[...r.querySelectorAll('.open-card')].map(e=>Number(e.dataset.revealSeat)),scores:[...document.querySelectorAll('.score-number')].map(e=>e.textContent),winnerCount:r.querySelectorAll('.duel-side.win').length,activePoint:document.querySelectorAll('.point.active').length,finalPowers:r.querySelectorAll('.duel-number').length,nextDisabled:r.querySelector('[data-act=reveal-next]').disabled});
   }
   if(cutin&&!cutin.hidden){
    const k=cutin.querySelector('.cutin-kicker').textContent,kind=cutin.dataset.kind;
    const prev=window.__cutinTrace.at(-1);
    if(!prev||prev.k!==k||prev.kind!==kind)window.__cutinTrace.push({k,kind});
   }
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-kind']});
 });
}
async function checkRevealTrace(page,round,first){
 await page.locator('[data-act=reveal-next]:enabled').waitFor();
 const {stages,cutins}=await page.evaluate(r=>({stages:window.__revealTrace.filter(x=>x.round===r),cutins:window.__cutinTrace.filter(x=>x.k.startsWith('第'+r+'戦'))}),round);
 assert.deepEqual(stages.map(x=>x.stage),[0,1,2,3,4,5]);
 assert.deepEqual(stages.map(x=>x.visible.length),[0,1,2,2,2,2]);
 assert.deepEqual(stages[1].visible,[first]);
 assert.ok(stages.slice(0,3).every(x=>x.winnerCount===0&&x.finalPowers===0&&x.nextDisabled));
 assert.deepEqual(stages[0].scores,stages[1].scores);assert.deepEqual(stages[1].scores,stages[2].scores);
 assert.equal(stages[3].finalPowers,2);assert.equal(stages[3].winnerCount,0);assert.deepEqual(stages[3].scores,stages[0].scores);assert.equal(stages[4].activePoint,0);assert.equal(stages[5].nextDisabled,false);assert.ok(stages.slice(0,5).every(x=>x.nextDisabled));
 assert.ok(stages[2].time-stages[1].time>=1500);assert.ok(stages[4].time-stages[3].time>=1450);assert.ok(stages[5].time-stages[0].time>=6500);
 assert.deepEqual(cutins.map(x=>x.kind),['round','verdict']);
}
async function checkDraftTurn(page,expectedSeat,index){
 const state=await page.locator('.draft-phase').evaluate(el=>({seat:Number(el.dataset.draftSeat),index:Number(el.dataset.draftIndex),label:el.querySelector('.draft-state').textContent,activeScore:document.querySelector('.score-side.draft-active')?.classList.contains('p'+el.dataset.draftSeat),activeRoster:document.querySelector('.roster.draft-active')?.classList.contains('p'+el.dataset.draftSeat),scoreCount:document.querySelectorAll('.score-side.draft-active').length,rosterCount:document.querySelectorAll('.roster.draft-active').length,progress:el.querySelector('.draft-progress .phase-tag').textContent}));
 assert.equal(state.seat,expectedSeat);assert.equal(state.index,index);
 assert.equal(state.label,index===0?'ドラフト開始':'ドラフト中');assert.equal(state.progress,index+'/12 枚');
 assert.ok(state.activeRoster&&state.scoreCount===0&&state.rosterCount===1);
}
async function checkDetail(page,id,canPick){
 const detail=page.locator('#card-detail-dialog');
 assert.equal(await detail.evaluate(d=>d.open),true);
 assert.equal(await detail.locator('[data-detail-card]').getAttribute('data-detail-card'),id);
 assert.equal(await detail.locator('#detail-confirm').isVisible(),canPick);
 const info=await detail.evaluate(async d=>{
  const img=d.querySelector('.detail-art img');await img.decode();
  const box=d.getBoundingClientRect(),b=d.querySelector('.detail-actions').getBoundingClientRect(),body=d.querySelector('.card-detail-body');
  const stats=[...d.querySelectorAll('.detail-stats b')].map(x=>Number(x.textContent.replace('＋','')));
  return {img:img.naturalWidth>0,stats,within:box.left>=-1&&box.right<=innerWidth+1&&box.top>=-1&&box.bottom<=innerHeight+1,actions:b.top>=box.top&&b.bottom<=box.bottom+1,bodyWidth:body.scrollWidth<=body.clientWidth+2};
 });
 assert.ok(info.img&&info.within&&info.actions&&info.bodyWidth,JSON.stringify(info));assert.equal(info.stats[0]+info.stats[1],info.stats[2]);
}
async function pick(page){
 const card=page.locator('[data-card]:not([disabled])').first();
 await card.waitFor();const id=await card.getAttribute('data-card');await card.click();
 await checkDetail(page,id,true);await page.locator('#detail-confirm').click();
 assert.equal(await page.locator('#card-detail-dialog').evaluate(d=>d.open),false);
}
for(const [width,height] of [[320,568],[390,844],[640,360],[844,390],[768,1024],[1280,800]])test('local secret play / '+width+'x'+height,async()=>{
 const {context,page,errors}=await open(width,height);
 try{
  await noHorizontal(page);
  await page.locator('[data-act=catalog]').click();
  assert.equal(await page.locator('#catalog-dialog').evaluate(d=>d.open),true);
  assert.equal(await page.locator('[data-catalog-card]').count(),18);
  assert.equal(await page.locator('.catalog-group').count(),3);
  assert.equal(await page.locator('#catalog-dialog [data-card]').count(),0);
  await page.locator('#catalog-dialog .card-art').evaluateAll(a=>Promise.all(a.map(x=>x.decode())));
  await checkCardLayout(page,'[data-catalog-card]');
  assert.ok(await page.locator('.catalog-body').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
  const catalogCard=page.locator('[data-catalog-card="17"]');await catalogCard.click();
  await checkDetail(page,'17',false);
  await page.locator('#card-detail-dialog [aria-label="カード詳細を閉じる"]').click();
  assert.equal(await page.locator('#catalog-dialog').evaluate(d=>d.open),true);
  await page.locator('[data-close-catalog]').click();
  assert.equal(await page.locator('#catalog-dialog').evaluate(d=>d.open),false);
  await traceReveals(page);
  await page.locator('[data-act=start-local]').click();
  assert.equal(await page.locator('[data-card]').count(),12);
  const firstSeat=Number(await page.locator('.draft-phase').getAttribute('data-draft-seat')),sequence=[0,1,1,0,0,1,1,0,0,1,1,0];
  await checkDraftTurn(page,firstSeat,0);
  await noHorizontal(page);
  const imgs=await page.locator('.card-art').evaluateAll(async arr=>Promise.all(arr.map(async x=>{await x.decode();return x.naturalWidth})));assert(imgs.every(w=>w>0));
  await checkCardLayout(page,'[data-card]');
  const first=page.locator('[data-card]').first(),firstId=await first.getAttribute('data-card');
  await first.click();await checkDetail(page,firstId,true);
  await page.locator('#card-detail-dialog [aria-label="カード詳細を閉じる"]').click();
  assert.equal(await page.locator('[data-card]').count(),12,'detail inspection did not draft the card');
  await pick(page);
  assert.equal(await page.locator('[data-card]').count(),11);
  await checkDraftTurn(page,sequence[1]^firstSeat,1);
  const chip=page.locator('[data-view-card]').first(),chipId=await chip.getAttribute('data-view-card');await chip.click();
  await checkDetail(page,chipId,false);await page.locator('#card-detail-dialog [aria-label="カード詳細を閉じる"]').click();
  for(let i=1;i<12;i++){await checkDraftTurn(page,sequence[i]^firstSeat,i);await pick(page)}
  for(let round=0;round<5;round++){
   await page.locator('[data-act=handover]').click();await noHorizontal(page);await checkCardLayout(page,'[data-card]');await pick(page);
   assert.equal(await page.locator('[data-card]').count(),0,'previous secret pick not rendered on handover');
   await page.locator('[data-act=handover]').click();await pick(page);
   await page.locator('.reveal').waitFor();await noHorizontal(page);
   await checkRevealTrace(page,round+1,firstSeat^(round%2));
   assert.equal(await page.locator('.duel-side .portrait-crop').count(),2);
   await noHorizontal(page);
   await page.locator('[data-act=reveal-next]').click();
  }
  await page.locator('.end').waitFor();assert.equal(await page.locator('.result-row').count(),5);await noHorizontal(page);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});
test('CPU game completes every round with no blocked action',async()=>{
 const {context,page,errors}=await open(390,844);
 try{
  await page.locator('#difficulty').selectOption('easy');
  await page.evaluate(()=>{
   window.__draftTiming=[];
   new MutationObserver(()=>{
    const d=document.querySelector('.draft-phase');
    const index=d?Number(d.dataset.draftIndex):document.querySelector('.cardgrid.hand')?12:null;
    if(index===null||window.__draftTiming.at(-1)?.index===index)return;
    window.__draftTiming.push({index,seat:d?Number(d.dataset.draftSeat):null,time:performance.now()});
   }).observe(document.querySelector('#app'),{childList:true,subtree:true});
  });
  await page.locator('[data-act=start-cpu]').click();
  for(let i=0;i<6;i++)await pick(page);
  await page.locator('.cardgrid.hand').waitFor();
  const timings=await page.evaluate(()=>window.__draftTiming);
  assert.equal(timings.length,13);const cpuSteps=timings.slice(0,-1).filter(t=>t.seat===1).map(t=>timings[t.index+1].time-t.time);
  assert.equal(cpuSteps.length,6);assert.ok(cpuSteps.every(ms=>ms>=1000),JSON.stringify(cpuSteps));
  for(let round=0;round<5;round++){
   await pick(page);await page.locator('.reveal').waitFor();await page.locator('[data-act=reveal-next]').click();
  }
  await page.locator('.end').waitFor();assert.equal(await page.locator('.result-row').count(),5);assert.deepEqual(errors,[]);
 }finally{await context.close()}
});

