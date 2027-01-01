import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {installDraftQa,draftRows,assertDraftRows} from './bodo-battle-draft-qa.mjs';
import {installChapterQa,chapterRows,assertChapterRows} from './bodo-battle-chapter-qa.mjs';
import {installTempoQa,assertTempoRound,assertTempoIntro} from './bodo-battle-tempo-qa.mjs';
const official=process.env.BODOBAT_QA_OFFICIAL!=='0';
const root=resolve(process.env.BODOBAT_QA_ROOT||fileURLToPath(new URL('../',import.meta.url)));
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
async function open(width,height,seed=null,stretch=true){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<650,hasTouch:width<650});
 const page=await context.newPage(),errors=[],requests=[];
 await installDraftQa(page);
 await installChapterQa(page);
 await installTempoQa(page);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 if(seed!==null)await page.addInitScript(value=>{Math.random=()=>value},(seed+.5)/4294967295);
 // CI observes short-lived DOM stages under throttled headless rendering. Stretch ONLY
 // reveal-presentation timers in this test context; leave CPU, input, navigation,
 // game settlement, CSS durations/transforms, and clearTimeout semantics unchanged.
 // This prevents a 350–500ms stage from disappearing between Playwright assertions.
 if(stretch)await page.addInitScript(()=>{
  const schedule=window.setTimeout.bind(window),observed=[];
  Object.defineProperty(window,'__bodoQaRevealTimers',{value:observed});
  window.setTimeout=(callback,ms,...args)=>{
   const source=typeof callback==='function'?Function.prototype.toString.call(callback):'';
   const isReveal=/\badvanceReveal\(seq\)/.test(source);
   const kind=document.getElementById('battle-cutin')?.dataset.kind;
   const isHeroClose=/cutinTimer\s*=\s*null/.test(source)&&['ability','support','verdict'].includes(kind);
   if(isReveal||isHeroClose){
    observed.push({kind:isReveal?'reveal':'hero-close',original:Number(ms),testDelay:Math.max(Number(ms),2300)});
    return schedule(callback,Math.max(Number(ms),2300),...args);
   }
   return schedule(callback,ms,...args);
  };
 });
 await page.goto(base+(official?'/games/bodo-battle-offline/?v=17-legacy':'/games/bodo-battle-lab/?v=4'),{waitUntil:'load'});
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
async function checkHeroCutin(page,kind,seats,title){
 const cutin=page.locator('#battle-cutin.hero-scene[data-kind='+kind+']');
 await cutin.waitFor({state:'visible',timeout:30000});
 assert.deepEqual(await cutin.locator('[data-hero-seat]').evaluateAll(xs=>xs.map(x=>Number(x.dataset.heroSeat))),seats);
 if(title)assert.match(await cutin.locator('.cutin-title').innerText(),title);
 const size=await cutin.evaluate(async node=>{
  const imgs=[...node.querySelectorAll('.cutin-hero-portrait img')];
  await Promise.all(imgs.map(img=>img.decode()));
  const rect=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}};
  const skip=node.querySelector('.cutin-skip'),sr=skip.getBoundingClientRect();const hit=document.elementFromPoint(sr.x+sr.width/2,sr.y+sr.height/2);
  return {viewport:[innerWidth,innerHeight],images:imgs.map(img=>({loaded:img.naturalWidth>0,...rect(img)})),portraits:rect(node.querySelector('.cutin-hero-portraits')),band:rect(node.querySelector('.cutin-band')),title:rect(node.querySelector('.cutin-title')),sub:rect(node.querySelector('.cutin-sub')),skip:rect(skip),skipHit:hit===skip||skip.contains(hit)};
 });
 const minHeight=seats.length===1?(size.viewport[0]>size.viewport[1]?235:250):160;
 assert.ok(size.images.every(img=>img.loaded&&img.w>0&&img.h>=minHeight),JSON.stringify(size));
 const separated=(a,b)=>a.x+a.w<=b.x+2||b.x+b.w<=a.x+2||a.y+a.h<=b.y+2||b.y+b.h<=a.y+2;
 assert.ok(separated(size.portraits,size.band)&&separated(size.portraits,size.skip)&&separated(size.band,size.skip)&&size.skipHit,JSON.stringify(size));
 for(const r of [size.title,size.sub,size.skip].filter(Boolean))assert.ok(r.x>=-1&&r.y>=-1&&r.x+r.w<=size.viewport[0]+1&&r.y+r.h<=size.viewport[1]+1,JSON.stringify(size));
 await widthCheck(page);
 console.log('hero cutin',kind,size.viewport.join('x'),size.images.map(x=>Math.round(x.w)+'x'+Math.round(x.h)).join(','));
 return cutin;
}
async function checkAbilityBand(page,seat,skill){
 const band=page.locator('#battle-cutin.ability.ability-band[data-kind=ability]');
 await band.waitFor({state:'visible'});
 assert.equal(await band.locator('.cutin-hero-portrait[data-hero-seat="'+seat+'"]').count(),1);
 assert.match(await band.locator('.cutin-title').innerText(),skill);
 const geo=await band.evaluate(async n=>{
  const img=n.querySelector('img');await img.decode();
  const box=n.querySelector('.cutin-band').getBoundingClientRect();
  const bounds=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}};
  const cards=[...document.querySelectorAll('.staged-reveal .duel-side.open-card')].map(bounds);
  // At least a part of each real card remains visible outside the horizontal ability band.
  return {image:img.naturalWidth>0,bounds:bounds(n.querySelector('.cutin-band')),vw:innerWidth,vh:innerHeight,cardsVisible:cards.length===2&&cards.every(r=>r.w>0&&r.h>0&&(r.y<box.top-4||r.y+r.h>box.bottom+4||r.x<box.left-4||r.x+r.w>box.right+4))};
 });
 assert.ok(geo.image&&geo.cardsVisible&&geo.bounds.x>=-1&&geo.bounds.x+geo.bounds.w<=geo.vw+1&&geo.bounds.h<geo.vh*.65,JSON.stringify(geo));
 await widthCheck(page);
 return band;
}
async function checkVictoryPage(page){
 const result=page.locator('.victory-page');
 await result.waitFor();
 const teams=result.locator('.victory-team[data-result-seat]');
 const resultWinner=await result.getAttribute('data-result-winner');
 assert.equal(await teams.count(),resultWinner==='draw'?2:1,'winner one team / match draw two');
 if(resultWinner!=='draw')assert.equal(await teams.first().getAttribute('data-result-seat'),resultWinner);
 for(const team of await teams.all()){
  const cards=team.locator('.victory-card[data-result-character]');
  assert.equal(await cards.count(),6,'show all six drafted characters');
  const values=await cards.evaluateAll(async xs=>Promise.all(xs.map(async x=>{const img=x.querySelector('img');await img.decode();return {id:x.dataset.resultCharacter,loaded:img.naturalWidth>0}})));
  assert.equal(new Set(values.map(x=>x.id)).size,6);assert.ok(values.every(x=>x.loaded));
 }
 await widthCheck(page);
 const firstCard=teams.first().locator('.victory-card').first(),cardId=await firstCard.getAttribute('data-result-character');
 await firstCard.click();const cardDetail=page.locator('#card-detail-dialog');
 assert.equal(await cardDetail.evaluate(d=>d.open),true);
 assert.equal(await cardDetail.locator('[data-detail-card]').getAttribute('data-detail-card'),cardId);
 assert.equal(await cardDetail.locator('#detail-confirm').isVisible(),false);
 await cardDetail.locator('[data-close-detail]').first().click();
 await result.locator('[data-act=end-detail]').click();
 const detail=page.locator('#result-detail-dialog');await detail.waitFor();
 assert.equal(await detail.evaluate(d=>d.open),true);assert.equal(await detail.locator('.result-row:not(.result-labels)').count(),5);
 await detail.locator('[data-close-result-detail]').first().click();
 assert.equal(await detail.evaluate(d=>d.open),false);
 assert.equal(await page.locator('[data-act=replay]').isVisible(),true);
 assert.equal(await page.locator('[data-act=go-home]').isVisible(),true);
}
async function checkStrike(page,phase,attacker,kind,checkReduced=false){
 const strike=page.locator('.staged-reveal[data-reveal-phase="'+phase+'"][data-strike="'+kind+'"][data-strike-seat="'+attacker+'"]');
 await strike.waitFor({timeout:30000});
 const read=()=>strike.locator('.duel-side').evaluateAll(xs=>xs.map(x=>{
  const cs=getComputedStyle(x),data={impact:x.dataset.impact,animation:cs.animationName,face:getComputedStyle(x.querySelector('.reveal-face')).animationName,duration:parseFloat(cs.animationDuration),peak:0,peakMs:0};
  // Inspect real computed card-frame translation along the CSS animation timeline.
  const anim=x.getAnimations().find(a=>a.animationName===data.animation);
  if(anim&&anim.effect){const saved=anim.currentTime,t=anim.effect.getTiming(),duration=Number(t.duration);try{for(const frame of anim.effect.getKeyframes()){anim.currentTime=Number(t.delay||0)+duration*frame.computedOffset;const transform=getComputedStyle(x).transform,dx=transform==='none'?0:Math.abs(new DOMMatrixReadOnly(transform).m41);if(dx>data.peak){data.peak=dx;data.peakMs=duration*frame.computedOffset}}}finally{anim.currentTime=saved}}
  return data;
 }));
 const actual=await read();
 assert.deepEqual(actual.map(x=>x.impact),attacker===0?['attack','hit']:['hit','attack']);
 assert.ok(actual.every(x=>x.animation==='duel-'+kind+'-'+(x.impact==='attack'?'lunge':'hit')&&x.face==='none'&&x.duration>0&&x.peak>0),JSON.stringify(actual));
 const attack=actual[attacker];
 assert.equal(attack.duration,kind==='base'?1:1.1,'a strike has approximately 1s of visible motion');
 if(checkReduced){
  await page.emulateMedia({reducedMotion:'reduce'});
  const reduced=await read();
  assert.equal(reduced.length,2,'strike stays in the current phase');
  assert.ok(reduced.every(x=>x.animation==='none'&&x.face==='none'),JSON.stringify(reduced));
  await page.emulateMedia({reducedMotion:'no-preference'});
 }
 assert.equal(await strike.locator('.duel-side[data-defeated="true"]').count(),0,'no grey before verdict');
 assert.equal(await strike.locator('.duel-side.win').count(),0,'no winner before verdict');
 return attack;
}
async function assertDefeated(page,winner){
 const reveal=page.locator('.staged-reveal'),sides=await reveal.locator('.duel-side').evaluateAll(xs=>xs.map(x=>({defeated:x.dataset.defeated==='true',filters:[x,...x.querySelectorAll('.reveal-face,.portrait,.portrait img')].map(el=>getComputedStyle(el).filter)})));
 assert.deepEqual(sides.map(x=>x.defeated),winner===null?[false,false]:winner===0?[false,true]:[true,false]);
 for(let i=0;i<2;i++){
  const grey=sides[i].filters.some(f=>Number(f.match(/grayscale\(([\d.]+)/)?.[1])>0);
  assert.equal(grey,winner!==null&&i!==winner,JSON.stringify(sides));
 }
}
async function finishReveal(page,full=false,priorScores=null){
 const next=page.locator('[data-act=reveal-next]');
 await next.waitFor();
 const skip=page.locator('[data-act=skip-reveal]');
 const reveal=page.locator('.staged-reveal');
 assert.equal(await reveal.count(),1);
 if(priorScores&&['locked','first','second','ability','support','final','base-strike-first','base-strike-second','skill-strike'].includes(await reveal.getAttribute('data-reveal-phase')))assert.deepEqual(await displayedScores(page),priorScores,'score leaked before verdict');
 if(full){
  for(const phase of ['first','second','base-strike-first','base-strike-second','ability','support','final','decision','verdict','done']){
   await page.locator('.staged-reveal[data-reveal-phase='+phase+']').waitFor({timeout:30000});
   if(phase==='first'){assert.equal(await reveal.getAttribute('data-open-count'),'1');assert.equal(await reveal.locator('.duel-side.open-card').count(),1);}
   if(phase==='second'){assert.equal(await reveal.getAttribute('data-open-count'),'2');assert.deepEqual(await reveal.locator('.duel-side .pending-power,.duel-side .duel-number').allTextContents(),['基本 4','基本 5']);}
   if(phase.startsWith('base-strike')){const first=Number(await reveal.getAttribute('data-first-seat'));await checkStrike(page,phase,phase==='base-strike-first'?first:1-first,'base',page.viewportSize().width===390&&phase==='base-strike-first');}
   if(phase==='ability'){assert.equal(await reveal.getAttribute('data-ability-seat'),'none');assert.equal(await page.locator('#battle-cutin.ability-band:not([hidden])').count(),0);assert.deepEqual(await reveal.locator('.duel-number').allTextContents(),['4','5'],'before support player 2 leads');}
   if(phase==='support'){
    assert.equal(await reveal.locator('.support-result').count(),2);
    assert.match(await reveal.locator('.duel-side.p0 .support-result.activated').innerText(),/全力投入.*戦力.*＋2/);
    assert.match(await reveal.locator('.duel-side.p1 .support-result').innerText(),/不発/);
    assert.equal(await reveal.getAttribute('data-highlight'),'support','support changed the winner');
    const cutin=page.locator('#battle-cutin[data-kind=support][data-highlight=support]');
    await cutin.waitFor({state:'visible'});
    assert.match(await cutin.innerText(),/逆転/,'reversal cut-in must show what changed');
    await checkHeroCutin(page,'support',[0,1],/逆転/);
    assert.equal(await cutin.locator('[data-hero-seat="0"]').getAttribute('data-support-active'),'true');
    assert.equal(await cutin.locator('[data-hero-seat="1"]').getAttribute('data-support-active'),'false');
    assert.equal(await cutin.locator('[data-hero-seat="0"]').getAttribute('data-effect'),'boost');
    assert.equal(await cutin.locator('[data-hero-seat="1"]').getAttribute('data-effect'),'fail');
   }
   
   if(phase==='final')assert.deepEqual(await reveal.locator('.duel-number').allTextContents(),['6','5'],'support reverses lead');
   if(['first','second','ability'].includes(phase)){assert.equal(await reveal.getAttribute('data-highlight'),'normal','later reversal must not be leaked');assert.equal(await reveal.locator('.support-result').count(),0)}
   if(['first','second','ability','support','final','base-strike-first','base-strike-second','skill-strike'].includes(phase)){
    assert.equal(await reveal.locator('.duel-side.win').count(),0,'winner must not be marked before verdict');
    assert.deepEqual(await displayedScores(page),['0点','0点'],'no early score update');
    assert.equal(await next.isDisabled(),true,'cannot advance before verdict/animation');
   }
   if(phase==='verdict'){const cutin=await checkHeroCutin(page,'verdict',[0],/雄大/);assert.equal(await cutin.getAttribute('data-effect'),'reverse');}
   if(phase==='decision')assert.equal(await page.locator('#battle-cutin[data-kind=verdict]:not([hidden])').count(),0,'grey decision visible before full-screen victory');
   if(['decision','verdict','done'].includes(phase)){
    assert.deepEqual(await displayedScores(page),['1点','0点']);
    assert.equal(await reveal.locator('.duel-side.p0.win').count(),1);await assertDefeated(page,0);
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
  await page.locator('#catalog-dialog').waitFor({state:'visible'});
  assert.equal(await page.locator('[data-catalog-card]').count(),18);
  await page.locator('[data-close-catalog]').first().click();
  await page.locator('[data-act=start-local]').click();
  await page.locator('.draft-phase').waitFor();
  if(official)assert.equal(new URL(page.url()).pathname,'/games/bodo-battle-offline/');
  await assertPortraitSize(page,w,h,'draft');
  let previous=-1;
  for(let i=0;i<12;i++){
   const seat=Number(await page.locator('.draft-phase').getAttribute('data-draft-seat'));
   assert.notEqual(seat,previous,'draft must alternate');previous=seat;await widthCheck(page);
   await pick(page,i<2?(seat===0?0:5):null);
  }
  await assertDraftRows(page,{mode:'local',first:0});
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
   if(k===0){
    const timers=await page.evaluate(()=>window.__bodoQaRevealTimers);
    assert.ok(timers.some(t=>t.kind==='reveal'&&t.original===1500&&t.testDelay===2300),'extended base stage includes 500ms rest');
    assert.ok(timers.filter(t=>t.kind==='reveal').every(t=>Number.isFinite(t.original)&&t.original>0&&t.original<3000),'original reveal delays remain bounded');
   }
  }
  await checkVictoryPage(page);
  await assertChapterRows(page);
  if(w===320){await page.locator('[data-act=go-home]').click();await page.locator('[data-act=start-local]').waitFor();if(official)assert.equal(new URL(page.url()).pathname,'/games/bodo-battle-v4/');}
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
  const draftLog=await assertDraftRows(page,{mode:'cpu'});
  for(const row of draftLog.filter(r=>r.seat===1&&r.index<11))assert.ok(draftLog[row.index+1].start-row.end>=900,'CPU must think only after the turn band');
  for(let k=0;k<5;k++){
   await page.locator('.battle-phase').waitFor();await page.locator('#battle-cutin').waitFor({state:'hidden'});
   const before=await displayedScores(page);
   await page.locator('[data-card]').first().click();
   if(k===0)await page.locator('[data-act=toggle-support]').click();
   await page.locator('[data-act=confirm]').click();
   await finishReveal(page,false,before);
  }
  await checkVictoryPage(page);
  await assertChapterRows(page);
  await page.locator('[data-act=replay]').click();
  await page.locator('.draft-phase').waitFor();
  await page.waitForFunction(()=>window.__draftQA.length>=13&&window.__draftQA[12].index===0);
  await widthCheck(page);
  assert.deepEqual(errors,[]);
  assert.ok(requests.every(url=>url.startsWith(base+'/')));
 }finally{await context.close()}
});

async function startFixture(page,ids,supports){
 await page.locator('[data-act=start-local]').click();await page.locator('.draft-phase').waitFor();
 let first;
 for(let i=0;i<12;i++){
  const seat=Number(await page.locator('.draft-phase').getAttribute('data-draft-seat'));
  if(i===0)first=seat;
  await pick(page,i<2?ids[seat]:null);
 }
 await support(page,supports[first]);await support(page,supports[1-first]);
 return first;
}
async function playFixture(page,ids,uses,round=0){
 for(const seat of [round%2,1-round%2]){
  await handover(page);
  await page.locator('[data-card="'+ids[seat]+'"]').click();
  if(uses[seat])await page.locator('[data-act=toggle-support]').click();
  await page.locator('[data-act=confirm]').click();
 }
}
test('two real abilities each show the character and skill in reveal order',async()=>{
 const {context,page,errors}=await open(390,844,5,false);
 try{
  const first=await startFixture(page,[1,9],['boost','wall']);
  await playFixture(page,[1,9],[false,false]);
  const reveal=page.locator('.staged-reveal');
  const baseFirst=await checkStrike(page,'base-strike-first',first,'base');
  const baseSecond=await checkStrike(page,'base-strike-second',1-first,'base');
  for(const seat of [first,1-first]){
   await page.locator('.staged-reveal[data-reveal-phase=ability][data-ability-seat="'+seat+'"]').waitFor({timeout:30000});
   const cutin=await checkAbilityBand(page,seat,seat===0?/冷静な判断/:/守備崩し/);
   assert.match(await cutin.locator('.cutin-sub').innerText(),seat===0?/＋3/:/＋4/);
   assert.match(await cutin.locator('img').getAttribute('alt'),seat===0?/松/:/もえ/);
   assert.equal(await cutin.getAttribute('data-effect'),'counter');
   if(seat===first)assert.equal(await reveal.locator('.duel-side.p'+(1-seat)+' .duel-number').textContent(),seat===0?'3':'4');
   assert.deepEqual(await displayedScores(page),['0点','0点']);
   assert.equal(await reveal.locator('.duel-side.win').count(),0);
   const strong=await checkStrike(page,'skill-strike',seat,'skill');
   const base=seat===first?baseFirst:baseSecond;assert.ok(strong.peak>base.peak+1&&strong.peak/strong.peakMs>base.peak/base.peakMs,JSON.stringify({base,strong}));
   assert.deepEqual(await displayedScores(page),['0点','0点']);
  }
  await page.locator('.staged-reveal[data-reveal-phase=decision]').waitFor({timeout:30000});
  await assertDefeated(page,0);assert.deepEqual(await displayedScores(page),['1点','0点']);
  await page.locator('.staged-reveal[data-reveal-phase=verdict]').waitFor({timeout:30000});
  const cutin=await checkHeroCutin(page,'verdict',[0],/松/);assert.equal(await cutin.getAttribute('data-effect'),'matchup');
  assert.deepEqual(await displayedScores(page),['1点','0点']);await assertDefeated(page,0);
  await page.locator('[data-act=reveal-next]').waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.querySelector('[data-act=reveal-next]').disabled);
  await assertTempoRound(page,{abilities:2,support:false}); await assertTempoIntro(page,{draft:12});
  await page.locator('[data-act=reveal-next]').click({timeout:30000});
  await handover(page);
  assert.match(await page.locator('.battle-kicker').innerText(),/第2戦/);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});
test('draw shows both art portraits, no winner, and cut-in skip changes presentation only',async()=>{
 const {context,page,errors}=await open(640,360,2);
 try{
  await startFixture(page,[0,7],['wall','boost']);
  await playFixture(page,[0,7],[false,true]);
  const first=Number(await page.locator('.staged-reveal').getAttribute('data-first-seat'));
  await checkStrike(page,'base-strike-first',first,'base');await checkStrike(page,'base-strike-second',1-first,'base');
  await page.locator('.staged-reveal[data-reveal-phase=decision]').waitFor({timeout:30000});
  await assertDefeated(page,null);assert.deepEqual(await displayedScores(page),['0点','0点']);
  await page.locator('.staged-reveal[data-reveal-phase=verdict]').waitFor({timeout:30000});
  const cutin=await checkHeroCutin(page,'verdict',[0,1],/引き分け/);assert.equal(await cutin.getAttribute('data-effect'),'draw');
  assert.equal(await page.locator('.staged-reveal .duel-side.win').count(),0);await assertDefeated(page,null);
  assert.deepEqual(await displayedScores(page),['0点','0点']);
  await cutin.locator('.cutin-skip').click();
  await page.locator('.staged-reveal[data-reveal-phase=done]').waitFor();
  assert.deepEqual(await displayedScores(page),['0点','0点']);
  await page.locator('[data-act=reveal-next]').click();
  await handover(page);
  assert.match(await page.locator('.battle-kicker').innerText(),/第2戦/);
  assert.deepEqual(await displayedScores(page),['0点','0点']);
  await playFixture(page,[9,3],[true,false],1);
  const clash=page.locator('.staged-reveal[data-reveal-phase=final]');
  await clash.waitFor({timeout:30000});
  assert.equal(await clash.locator('.duel-side.p0[data-impact=guard] .impact-shield').count(),1);
  assert.equal(await clash.locator('.duel-side[data-defeated=true]').count(),0);
  assert.deepEqual(await displayedScores(page),['0点','0点']);
  await finishReveal(page,false,['0点','0点']);
  for(const [k,ids] of [[2,[13,12]],[3,[5,18]],[4,[6,10]]]){
   await playFixture(page,ids,[false,false],k);await finishReveal(page);
  }
  await checkVictoryPage(page);
  await assertChapterRows(page);
  assert.equal(await page.locator('.victory-page').getAttribute('data-result-winner'),'draw');
  assert.equal(await page.locator('.victory-team').count(),2);
  assert.deepEqual(await page.locator('.victory-score strong').allTextContents(),['2','2']);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});

test('official home online entry routes to new lobby; legacy direct path stays separate',{skip:!official},async()=>{
 const {context,page}=await open(390,844);
 try{
  await page.goto(base+'/games/bodo-battle/?v=18',{waitUntil:'load'});await page.locator('#title-start').click();
  // Verify only the user-facing link target. The mock response prevents network matchmaking.
  await page.route('**/online/?game=bodo-battle**',route=>route.fulfill({status:200,contentType:'text/html',body:'<h1>new lobby route</h1>'}));
  await page.locator('[data-act=start-online]').click();
  await page.waitForURL(u=>u.pathname==='/online/'&&u.searchParams.get('game')==='bodo-battle-v4-standard');
  const u=new URL(page.url());assert.equal(u.pathname,'/online/');assert.equal(u.searchParams.get('game'),'bodo-battle-v4-standard');
 }finally{await context.close()}
});
