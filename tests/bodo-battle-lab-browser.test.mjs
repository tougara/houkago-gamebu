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
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
async function open(width,height,seed=null){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<650,hasTouch:width<650});
 const page=await context.newPage(),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 if(seed!==null)await page.addInitScript(value=>{Math.random=()=>value},(seed+.5)/4294967295);
 await page.goto(base+'/games/bodo-battle-lab/?v=2',{waitUntil:'load'});
 await page.locator('[data-act=start-local]').waitFor();
 assert.equal(await page.locator('[data-act=start-online]').count(),0);
 assert.match(await page.title(),/ボドバト/);
 return{context,page,errors,requests};
}
async function widthCheck(page){
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2,'horizontal overflow');
}
async function pick(page,wanted=null){
 const card=page.locator(wanted===null?'[data-card]:not([disabled])':`[data-card="${wanted}"]:not([disabled])`).first();
 await card.waitFor();await page.locator('#battle-cutin').waitFor({state:'hidden'});const id=await card.getAttribute('data-card');
 await card.click();
 const detail=page.locator('#card-detail-dialog');
 assert.equal(await detail.evaluate(d=>d.open),true);
 assert.equal(await detail.locator('[data-detail-card]').getAttribute('data-detail-card'),id);
 const body=await detail.evaluate(async d=>{
  const img=d.querySelector('.detail-art img');await img.decode();
  const b=d.getBoundingClientRect(),a=d.querySelector('.detail-actions').getBoundingClientRect();
  return {image:img.naturalWidth>0,inside:b.left>=-1&&b.right<=innerWidth+1&&b.top>=-1&&b.bottom<=innerHeight+1,buttons:a.bottom<=b.bottom+1};
 });
 assert.ok(body.image&&body.inside&&body.buttons,JSON.stringify(body));
 assert.equal(await page.locator('#detail-confirm').isVisible(),true);
 await page.locator('#detail-confirm').click();
 assert.equal(await detail.evaluate(d=>d.open),false);
 return id;
}
async function handover(page){
 const b=page.locator('[data-act=handover]');
 if(await b.isVisible()){assert.equal(await page.locator('[data-card]').count(),0);await b.click()}
 await page.locator('#battle-cutin').waitFor({state:'hidden'});
}
async function support(page,id,inspectHands=false){
 await handover(page);
 const el=page.locator('[data-support="'+id+'"]');
 await el.waitFor();
 if(inspectHands){
  const hands=page.locator('details#support-rosters');
  assert.equal(await hands.count(),1,'both public rosters must be inspectable from support selection');
  assert.equal(await hands.evaluate(d=>d.open),false,'rosters start collapsed');
  await hands.locator('summary').click();
  assert.equal(await hands.evaluate(d=>d.open),true);
  for(const side of [0,1]){
   const roster=hands.locator('.roster.p'+side),chips=roster.locator('[data-view-card]');
   assert.equal(await chips.count(),6,'each drafted roster has six cards');
   const id=await chips.first().getAttribute('data-view-card');
   await chips.first().click();
   const detail=page.locator('#card-detail-dialog');
   assert.equal(await detail.evaluate(d=>d.open),true);
   assert.equal(await detail.locator('[data-detail-card]').getAttribute('data-detail-card'),id);
   assert.equal(await detail.locator('#detail-confirm').isVisible(),false,'roster inspection cannot commit a card');
   await detail.locator('[data-close-detail]').first().click();
   assert.equal(await detail.evaluate(d=>d.open),false);
  }
  await hands.locator('summary').click();
  assert.equal(await hands.evaluate(d=>d.open),false);
 }
 assert.equal(await page.locator('[data-support][aria-pressed=true]').count(),0,'partner selection must not be shown');
 const confirmation=page.locator('[data-act=confirm-support]');
 assert.equal(await confirmation.isDisabled(),true,'must choose before confirm');
 await el.click();
 assert.equal(await page.locator('[data-support="'+id+'"]').getAttribute('aria-pressed'),'true');
 assert.equal(await confirmation.isEnabled(),true);
 await confirmation.click();
}
async function supportDetails(page,used=false){
 for(const [id,owner,label] of [['boost',0,'全力投入'],['rally',1,'逆転の一手']]){
  const trigger=page.locator(`[data-support-detail="${id}"][data-support-owner="${owner}"]`);
  await trigger.waitFor();
  assert.equal(await trigger.getAttribute('data-support-used'),String(used));
  await trigger.click();
  const modal=page.locator('#support-detail-dialog');
  assert.equal(await modal.evaluate(d=>d.open),true);
  assert.match(await modal.innerText(),new RegExp(label));
  const rect=await modal.evaluate(d=>{const r=d.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,vw:innerWidth,vh:innerHeight}});
  assert.ok(rect.left>=-1&&rect.right<=rect.vw+1&&rect.top>=-1&&rect.bottom<=rect.vh+1,JSON.stringify(rect));
  await modal.locator('[data-close-support-detail]').first().click();
  assert.equal(await modal.evaluate(d=>d.open),false);
 }
}
async function assertPortraitSize(page,w,h,phase){
 const sizes=await page.locator('#app .cardgrid .portrait-crop').evaluateAll(async crops=>Promise.all(crops.map(async c=>{
  const img=c.querySelector('img');await img.decode();
  const r=c.getBoundingClientRect();
  return {width:r.width,height:r.height,loaded:img.naturalWidth>0};
 })));
 assert.ok(sizes.length>0,'cards present for portrait measurement');
 assert.ok(sizes.every(x=>x.loaded),JSON.stringify(sizes));
 const min=Math.min(...sizes.map(x=>Math.min(x.width,x.height)));
 // Vertical phones should have the enlarged 60px / 66px battle-hand crop; draft and
 // landscape must not regress from the prior branch's portrait dimensions.
 const expected=w<h&&w<=390?(phase==='battle'?(w===320?60:66):Math.max(44,w*.12)):w>h&&h<=500?(phase==='draft'?Math.min(45,Math.max(31,h*.09)):Math.min(49,Math.max(35,h*.10))):49;
 assert.ok(min>=expected-1,`${w}x${h} ${phase} portrait ${min.toFixed(2)}px below ${expected}px`);
 console.log('portrait minimum',w+'x'+h,phase,min.toFixed(2)+'px', 'target',expected);
}
async function displayedScores(page){return page.locator('.score-number').allTextContents()}
async function finishReveal(page,full=false,priorScores=null){
 const next=page.locator('[data-act=reveal-next]');
 await next.waitFor();
 const skip=page.locator('[data-act=skip-reveal]');
 const reveal=page.locator('.staged-reveal');
 assert.equal(await reveal.count(),1);
 if(priorScores&&['locked','first','second','ability','support','final'].includes(await reveal.getAttribute('data-reveal-phase')))assert.deepEqual(await displayedScores(page),priorScores,'score leaked before verdict');
 if(full){
  for(const phase of ['first','second','ability','support','final','verdict','done']){
   await page.locator('.staged-reveal[data-reveal-phase='+phase+']').waitFor({timeout:15000});
   if(phase==='first'){assert.equal(await reveal.getAttribute('data-open-count'),'1');assert.equal(await reveal.locator('.duel-side.open-card').count(),1);}
   if(phase==='second')assert.equal(await reveal.getAttribute('data-open-count'),'2');
   if(phase==='ability')assert.deepEqual(await reveal.locator('.duel-number').allTextContents(),['4','5'],'before support player 2 leads');
   if(phase==='support'){
    assert.equal(await reveal.locator('.support-result').count(),2);
    assert.match(await reveal.locator('.duel-side.p0 .support-result.activated').innerText(),/全力投入.*戦力.*＋2/);
    assert.match(await reveal.locator('.duel-side.p1 .support-result').innerText(),/不発/);
    assert.equal(await reveal.getAttribute('data-highlight'),'support','support changed the winner');
    const cutin=page.locator('#battle-cutin[data-kind=support][data-highlight=support]');
    await cutin.waitFor({state:'visible'});
    assert.match(await cutin.innerText(),/逆転/,'reversal cut-in must show what changed');
   }
   if(phase==='final')assert.deepEqual(await reveal.locator('.duel-number').allTextContents(),['6','5'],'support reverses lead');
   if(['first','second','ability'].includes(phase)){assert.equal(await reveal.getAttribute('data-highlight'),'normal','later reversal must not be leaked');assert.equal(await reveal.locator('.support-result').count(),0)}
   if(['first','second','ability','support','final'].includes(phase)){
    assert.equal(await reveal.locator('.duel-side.win').count(),0,'winner must not be marked before verdict');
    assert.deepEqual(await displayedScores(page),['0点','0点'],'no early score update');
    assert.equal(await next.isDisabled(),true,'cannot advance before verdict/animation');
   }
   if(phase==='verdict'||phase==='done'){
    assert.deepEqual(await displayedScores(page),['1点','0点']);
    assert.equal(await reveal.locator('.duel-side.p0.win').count(),1);
   }
   await widthCheck(page);
  }
 }else if(await skip.isVisible()){
  await skip.click();
  await page.locator('.staged-reveal[data-reveal-phase=done]').waitFor();
  assert.equal(await skip.isVisible(),false,'early skip completes animation exactly once');
 }
 await next.waitFor({state:'visible'});
 await next.click({timeout:20000});
}
for(const [w,h] of [[320,568],[390,844],[640,360],[844,390],[768,1024],[1280,800]])test('offline preview layout & 5 rounds '+w+'x'+h,async()=>{
 // Seed 2 has both target cards; P0's Yudai 4 vs P1's Kensuke 5 is reversed by boost.
 // P1 uses rally at 0-0, so it fails yet is consumed. No production game state is modified.
 const {context,page,errors,requests}=await open(w,h,2);
 try{
  await widthCheck(page);
  await page.locator('[data-act=catalog]').click();
  assert.equal(await page.locator('[data-catalog-card]').count(),18);
  await page.locator('[data-close-catalog]').first().click();
  await page.locator('[data-act=start-local]').click();
  await page.locator('.draft-phase').waitFor();
  await assertPortraitSize(page,w,h,'draft');
  let previous=-1;
  for(let i=0;i<12;i++){
   const seat=Number(await page.locator('.draft-phase').getAttribute('data-draft-seat'));
   assert.notEqual(seat,previous,'draft must alternate');previous=seat;await widthCheck(page);
   await pick(page,i<2?(seat===0?0:5):null);
  }
  // With seed 2, local draft first is P0; verify both public rosters can be viewed.
  await support(page,'boost',true);await support(page,'rally',true);
  for(let k=0;k<5;k++){
   await handover(page);await widthCheck(page);
   if(k===0)await assertPortraitSize(page,w,h,'battle');
   if(k===0||k===1)await supportDetails(page,k>0);
   const before=await displayedScores(page);
   for(let actor=0;actor<2;actor++){
    if(actor)await handover(page);
    const confirm=page.locator('[data-act=confirm]');
    assert.equal(await confirm.isDisabled(),true,'card required before confirm');
    const card=k===0?page.locator('[data-card="'+(actor===0?0:5)+'"]'):page.locator('[data-card]').first();
    await card.click();
    assert.equal(await page.locator('#card-detail-dialog').evaluate(d=>d.open),false);
    assert.equal(await page.locator('[data-card][aria-pressed=true]').count(),1);
    if(k===0)await page.locator('[data-act=toggle-support]').click();
    else assert.equal(await page.locator('[data-act=toggle-support]').count(),0,'spent support must not be reusable');
    assert.equal(await confirm.isEnabled(),true);
    await confirm.scrollIntoViewIfNeeded();
    const controls=await page.locator('.battle-actionbar').evaluate(bar=>{const b=bar.querySelector('[data-act=confirm]').getBoundingClientRect(),c=bar.querySelector('[data-act=toggle-support]')?.getBoundingClientRect();return {confirmVisible:b.top>=-1&&b.bottom<=innerHeight+1&&b.left>=-1&&b.right<=innerWidth+1,supportDisjoint:!c||c.right<=b.left+1||c.left>=b.right-1||c.bottom<=b.top+1||c.top>=b.bottom-1}});
    assert.ok(controls.confirmVisible&&controls.supportDisjoint,JSON.stringify(controls));
    await confirm.click();
   }
   await widthCheck(page);
   await finishReveal(page,k===0,before);
  }
  await page.locator('.end-banner').waitFor();
  assert.equal(await page.locator('.result-row').count(),5);
  await widthCheck(page);
  assert.deepEqual(errors,[]);
  assert.ok(requests.every(url=>url.startsWith(base+'/')),'preview must not connect to any network backend');
 }finally{await context.close()}
});
test('CPU draft, support, five rounds, replay, offline isolation',async()=>{
 const {context,page,errors,requests}=await open(390,844);
 try{
  await page.locator('#difficulty').selectOption('normal');
  await page.locator('[data-act=start-cpu]').click();
  for(let i=0;i<6;i++)await pick(page);
  await support(page,'boost');
  for(let k=0;k<5;k++){
   await page.locator('.battle-phase').waitFor();await page.locator('#battle-cutin').waitFor({state:'hidden'});
   const before=await displayedScores(page);
   await page.locator('[data-card]').first().click();
   if(k===0)await page.locator('[data-act=toggle-support]').click();
   await page.locator('[data-act=confirm]').click();
   await finishReveal(page,false,before);
  }
  await page.locator('.end-banner').waitFor();
  assert.equal(await page.locator('.result-row').count(),5);
  await page.locator('[data-act=replay]').click();
  await page.locator('.draft-phase').waitFor();
  await widthCheck(page);
  assert.deepEqual(errors,[]);
  assert.ok(requests.every(url=>url.startsWith(base+'/')));
 }finally{await context.close()}
});
