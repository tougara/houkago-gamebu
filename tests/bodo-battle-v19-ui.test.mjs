import {assertDraft,assertDraftReady} from './bodo-battle-v21-assertions.mjs';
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
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=resolve(root,'.'+pathname);if(!file.startsWith(root+sep)&&file!==root)return res.writeHead(403).end();
  if(pathname.endsWith('/'))file=resolve(file,'index.html');
  try{const bytes=await readFile(file),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png'}[extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime}).end(bytes)}catch{res.writeHead(404).end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});

async function start(page){await page.goto(base+'/games/bodo-battle/?v=27');await page.locator('.brand-v21').waitFor();await page.locator('#title-start').click();}
test('v19 brand: 18 original images, proportional face crops, exactly one visible logo, all play/guide controls fit',async()=>{
 for(const [w,h] of [[390,700],[815,348],[320,568],[640,360],[768,1024],[1280,800]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h}}),p=await ctx.newPage();
 try{
 await start(p);await p.locator('.hero-cast-figure img').evaluateAll(async imgs=>{await Promise.all(imgs.map(i=>i.decode()))});
 const dims=await p.evaluate(()=>{const boxes=[...document.querySelectorAll('.brand-mode-grid button,.brand-guide-grid button,#difficulty,.match-format-picker button')].map(e=>{const r=e.getBoundingClientRect();return {label:e.textContent.trim(),w:r.width,h:r.height,inside:r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}});const images=[...document.querySelectorAll('.hero-cast-figure img')].map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),f=e.closest('[data-brand-cast]').getBoundingClientRect();return {id:e.closest('[data-brand-cast]').dataset.brandCast,src:e.getAttribute('src'),loaded:e.naturalWidth>0,ratio:parseFloat(s.width)/parseFloat(s.height),natural:e.naturalWidth/e.naturalHeight,w:r.width,h:r.height,fit:s.objectFit,contained:r.x>=f.x+1&&r.y>=f.y+1&&r.right<=f.right-1&&getComputedStyle(e.closest('.portrait-crop')).overflow==='hidden'&&getComputedStyle(e.closest('[data-brand-cast]')).overflow==='hidden',transform:s.transform}});return {boxes,images,overflow:document.documentElement.scrollWidth-innerWidth,docHeight:document.documentElement.scrollHeight,logos:[...document.querySelectorAll('img[src$="title-logo.png"]')].filter(e=>getComputedStyle(e).visibility==='visible'&&e.getClientRects().length).length,headerIcon:document.querySelectorAll('.brand-app-icon').length}});
 console.log('brand',w,h,'doc',dims.docHeight,'buttons',dims.boxes.map(x=>[x.w,x.h,x.inside]),'image sizes',dims.images.map(x=>[Math.round(x.w),Math.round(x.h)]));
 assert.equal(dims.logos,1);assert.equal(dims.headerIcon,0);assert.equal(dims.images.length,18);assert.equal(new Set(dims.images.map(x=>x.id)).size,18);assert.ok(dims.images.every(i=>i.loaded&&i.contained&&i.fit==='contain'&&i.transform==='none'&&i.src.startsWith('../bodojan/plus/art/')&&Math.abs(i.ratio/i.natural-1)<.035),JSON.stringify(dims.images));
 assert.ok(dims.overflow<=2);const cast=await p.evaluate(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};return {logo:rect(document.querySelector('.brand-title-logo img')),grid:rect(document.querySelector('.hero-cast-stage')),figures:[...document.querySelectorAll('.hero-cast-figure')].map(e=>({...rect(e),row:Number(e.dataset.castRow),col:Number(e.dataset.castCol),tr:getComputedStyle(e).transform})),facts:document.querySelectorAll('.brand-hero-facts').length}});assert.equal(cast.facts,0);assert.ok(Math.abs(cast.logo.w/cast.grid.w-1)<.16,JSON.stringify(cast));for(let r=0;r<3;r++){const f=cast.figures.filter(x=>x.row===r);assert.equal(f.length,6);assert.ok(f.every((x,i)=>x.tr==='none'&&Math.abs(x.y-f[0].y)<1&&(!i||x.x>=f[i-1].right-1)),JSON.stringify(f));if(r)assert.ok(f[0].y>=cast.figures.find(x=>x.row===r-1).bottom-1);}assert.ok(dims.boxes.every(x=>x.inside&&x.w>=40&&x.h>=36),JSON.stringify(dims.boxes));
 }finally{await ctx.close()}
 }
});
test('v19 three type tabs, six visible cards per type, details preserves selected tab; rules closes',async()=>{
 for(const [w,h] of [[390,700],[815,348]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h}}),p=await ctx.newPage();
 try{
 await start(p);await p.locator('[data-act=catalog]').click();
 for(const [index,type] of ['attack','guard','trick'].entries()){
 const tab=p.locator('[data-catalog-tab="'+type+'"]');await tab.click();
 assert.equal(await tab.getAttribute('aria-selected'),'true');assert.equal(await p.locator('[data-catalog-card]:visible').count(),6);assert.equal(await p.locator('[data-catalog-group="'+type+'"] [data-catalog-card]:visible').count(),6);
 const rects=await p.locator('[data-catalog-tab]').evaluateAll(xs=>xs.map(x=>({x:x.offsetLeft,y:x.offsetTop,h:x.offsetHeight})));assert.ok(rects.every(x=>x.y===rects[0].y&&x.h>=36));
 await p.locator('[data-catalog-card]:visible').first().click();await p.locator('#card-detail-dialog').waitFor({state:'visible'});assert.ok(await p.locator('#card-detail-body [data-detail-card]').count());await p.locator('#card-detail-dialog [data-close-detail]').last().click();assert.equal(await tab.getAttribute('aria-selected'),'true');assert.equal(await p.locator('[data-catalog-card]:visible').count(),6);
 }
 await p.locator('[data-close-catalog]').click();await p.locator('[data-act=home-rules]').click();const button=p.locator('#rules-dialog .primary[data-close-rules]');assert.equal(await button.textContent(),'閉じる');await button.click();assert.equal(await p.locator('#rules-dialog').isVisible(),false);assert.equal(await p.locator('.brand-v21').isVisible(),true);
 }finally{await ctx.close()}
 }
});
test('v19 all 22 effect examples: stance before vector, synchronized sound, delayed result, skip cancels pending cue',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:700}}),p=await ctx.newPage();
 try{
 await p.addInitScript(()=>{window.__fxStarts=[];const original=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.__fxStarts.push({at:performance.now(),stage:document.querySelector('#battle-cutin')?.dataset.fxStage,duration:this.buffer?.duration});return original.apply(this,args)}});
 await start(p);await p.locator('[data-act=effects]').click();const cards=await p.locator('[data-sample-card]').count(),supports=await p.locator('[data-sample-support]:not([data-sample-state])').count();assert.equal(cards,18);assert.equal(supports,4);
 assert.equal(await p.locator('[data-sample-support][data-sample-state]').count(),0);
 for(const sel of ['[data-sample-card]','[data-sample-support]:not([data-sample-state])','[data-sample-support][data-sample-state]']){
 const count=await p.locator(sel).count();
 for(let i=0;i<count;i++){
 const button=p.locator(sel).nth(i);await button.click();const t=await p.evaluate(()=>performance.now()),stance=p.locator('#battle-cutin[data-fx-stage=stance]:not([hidden])');await stance.waitFor({timeout:1500});
 assert.equal(await stance.locator('.signature-vector').count(),0);assert.equal(await stance.locator('.cutin-sub').textContent(),'');const impact=p.locator('#battle-cutin[data-fx-stage=impact]:not([hidden])');await impact.waitFor({timeout:2500});const elapsed=await p.evaluate(()=>performance.now())-t;assert.ok(elapsed>=535&&elapsed<2400,'cue delay '+elapsed);assert.equal(await impact.locator('.signature-vector').count(),1);assert.ok((await impact.locator('.cutin-sub').textContent()).length>0);
 await p.locator('#battle-cutin .cutin-skip').click();await p.locator('#battle-cutin').waitFor({state:'hidden'});
 }
 }
 assert.equal(await p.evaluate(()=>window.__fxStarts.filter(x=>x.stage==='stance'&&x.duration>1).length),22,'each approved layered cue begins once during the stance and reaches its impact about 0.7s later');
 await p.locator('[data-sample-card]').first().click();const n=await p.evaluate(()=>window.__fxStarts.length);await p.locator('#battle-cutin .cutin-skip').click();await p.waitForTimeout(850);assert.equal(await p.evaluate(()=>window.__fxStarts.length),n);assert.equal(await p.locator('#battle-cutin').isVisible(),false);
 }finally{await ctx.close()}
});
test('v19 draft heading does not flash before or during turn band, current name appears afterward',async()=>{
 for(const [mode,w,h] of [['cpu',390,700],['local',815,348]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h}}),p=await ctx.newPage();
 try{
 await p.addInitScript(()=>{window.__draftV19=[];let prior='';new MutationObserver(()=>{const h=document.querySelector('.draft-phase'),c=document.querySelector('#battle-cutin'),m=h?.querySelector('.draft-phase-main');if(!h||!m)return;const d={i:Number(h.dataset.draftIndex),hidden:h.dataset.turnHidden==='true',visible:getComputedStyle(m).visibility==='visible',cut:!c.hidden,kind:c.dataset.kind,geom:[h,m,h.querySelector('.draft-progress'),document.querySelector('.draft-plan')].map(e=>{const r=e.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height]})};const key=JSON.stringify(d);if(key!==prior){window.__draftV19.push(d);prior=key}}).observe(document,{subtree:true,attributes:true,childList:true})});
 await start(p);await p.locator('[data-act=start-'+mode+']').click();await p.locator('.draft-phase').waitFor();await p.locator('#battle-cutin .cutin-skip').click();await assertDraftReady(p);
 for(let n=0;n<12;n++){
 const draft=p.locator('.draft-phase[data-draft-index="'+n+'"]');await draft.waitFor({timeout:15000});await p.locator('#battle-cutin').waitFor({state:'hidden',timeout:10000});
 await assertDraft(p,n);const buttons=p.locator('#app [data-card]:not([disabled])');if(await buttons.count()){await buttons.first().click();await p.locator('#detail-confirm').click();}
 }
 await p.locator('.support-phase,.handover').first().waitFor();const rows=await p.evaluate(()=>window.__draftV19);
 for(let i=0;i<12;i++){const r=rows.filter(x=>x.i===i);assert.ok(r.some(x=>x.cut&&x.kind==='draft-turn'&&x.hidden&&!x.visible),JSON.stringify(r));assert.ok(r.some(x=>!x.cut&&!x.hidden&&x.visible),JSON.stringify(r));assert.ok(r.every(x=>!x.cut||!x.visible),JSON.stringify(r));assert.equal(r[0].visible,false);const geometry=r[0].geom;assert.ok(r.every(x=>x.geom.every((q,k)=>q.every((v,j)=>Math.abs(v-geometry[k][j])<=1))),JSON.stringify(r));}
 }finally{await ctx.close()}
 }
});
test('v27 full draft grid fits tablet and small phone viewports without additional deal animation',async()=>{for(const [w,h] of [[320,568],[640,360],[768,1024],[1280,800]]){const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'no-preference'}),p=await ctx.newPage();try{await start(p);await p.locator('[data-act=start-local]').click();await p.locator('.draft-phase').waitFor();await p.locator('#battle-cutin .cutin-skip').click();await assertDraftReady(p);await assertDraft(p,0);}finally{await ctx.close()}}});

test('v30 standard-only controls and identical catalog/detail trump ratios across phone/tablet/desktop',async()=>{
 for(const [w,h] of [[320,568],[390,700],[815,348],[768,1024],[1024,768],[1280,800]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h}}),p=await ctx.newPage();
  try{
   await start(p);assert.equal(await p.locator('[data-format]').count(),0);
   await p.locator('.hero-cast-figure .card-art').first().evaluate(e=>new Promise((ok,no)=>{let n=0;const t=setInterval(()=>{if(e.style.getPropertyValue('--portrait-fit-w')){clearInterval(t);ok()}else if(++n===40){clearInterval(t);no(new Error('pixel geometry absent'))}},25)}));
   const fitted=await p.locator('.hero-cast-figure .card-art').evaluateAll(xs=>xs.map(e=>({w:parseFloat(e.style.getPropertyValue('--portrait-fit-w')),left:parseFloat(e.style.getPropertyValue('--portrait-fit-x')),window:e.parentElement.clientWidth})));
   assert.equal(fitted.length,18);assert.ok(fitted.every(x=>x.w>0&&x.left>=1&&x.w+x.left<=x.window+1),JSON.stringify(fitted));
   await p.locator('[data-act=support-catalog]').click();const cards=p.locator('#support-catalog-dialog [data-trump-preview]');assert.equal(await cards.count(),4);
   const sizes=await cards.evaluateAll(xs=>xs.map(x=>{const r=x.getBoundingClientRect(),b=x.querySelector('b');return {w:r.width,h:r.height,overflow:b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1}}));
   assert.ok(sizes.every(x=>Math.abs(x.w/x.h-.75)<.02&&!x.overflow&&Math.abs(x.w-sizes[0].w)<1&&Math.abs(x.h-sizes[0].h)<1),JSON.stringify(sizes));
   for(let i=0;i<4;i++){
    await cards.nth(i).click();const detail=p.locator('#support-detail-text .trump-detail-card');await detail.waitFor();
    const d=await detail.evaluate(x=>{const r=x.getBoundingClientRect(),b=x.querySelector('b');return {w:r.width,h:r.height,overflow:b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1}});
    assert.ok(Math.abs(d.w/d.h-.75)<.02&&Math.abs(d.w-sizes[i].w)<1&&!d.overflow,JSON.stringify({w,h,d,card:sizes[i]}));
    assert.ok((await p.locator('#support-detail-text .trump-full-description').textContent()).length>0);await p.locator('#support-detail-dialog [data-close-support-detail]').first().click();
   }
   await p.locator('[data-close-support-catalog]').click();
  }finally{await ctx.close()}
 }
});

test('v31 random formation works without an advanced-mode selector, local and CPU roster is public',async()=>{
 for(const [mode,w,h] of [['cpu',390,700],['local',768,1024],['local',815,348]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce'}),p=await ctx.newPage();try{
   await start(p);const formation=p.locator('[data-formation=random]');assert.equal(await p.locator('[data-formation=draft]').getAttribute('aria-pressed'),'true');await formation.click();assert.equal(await p.locator('[data-formation=random]').getAttribute('aria-pressed'),'true');
   await p.locator('[data-act=start-'+mode+']').click();await p.locator('.random-team').first().waitFor();
   assert.equal(await p.locator('.draft-phase').count(),0);assert.deepEqual(await p.locator('.random-team-cards').evaluateAll(xs=>xs.map(x=>x.querySelectorAll('[data-view-card]').length)),[6,6]);
   await p.locator('[data-act=random-next]').click();await p.locator('.support-phase,.handover').first().waitFor();assert.equal(await p.locator('.random-team').count(),0);
  }finally{await ctx.close()}
 }
});

test('v32 local/CPU final reminder, early confirmations untouched, detail/cancel, use/skip/manual-selected',async()=>{
 for(const [mode,w,h] of [['cpu',390,700],['local',815,348]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce'}),p=await ctx.newPage();
  try{
   await start(p);await p.locator('#difficulty').selectOption('easy');await p.locator('[data-formation=random]').click();await p.locator('[data-act=start-'+mode+']').click();await p.locator('[data-act=random-next]').click();
   const handover=async()=>{if(mode==='local'){await p.locator('[data-act=handover]').waitFor({state:'visible',timeout:20000});await p.locator('[data-act=handover]').click()}};
   const waitBattle=async()=>{await p.locator('.battle-phase').waitFor({state:'visible',timeout:20000});await p.locator('#battle-cutin').waitFor({state:'hidden',timeout:20000});await p.locator('#battle-start-cutin').waitFor({state:'hidden',timeout:20000})};
   const parties=mode==='local'?2:1;
   for(let j=0;j<parties;j++){await handover();await p.locator('[data-support=boost]').click();await p.locator('[data-act=confirm-support]').click();}
   for(let r=0;r<5;r++){
    for(let j=0;j<parties;j++){await handover();await waitBattle();const card=p.locator('.cardgrid.hand [data-card]:not([disabled])').first();await card.click();const id=await card.getAttribute('data-card'),prompt=p.locator('#final-support-confirm-dialog');
     if(r===4&&mode==='local'&&j===1){await p.locator('[data-battle-info=support]').click();await p.locator('[data-battle-support=boost]').click();await p.locator('[data-close-battle-info]').click();}
     await p.locator('[data-act=confirm]').click();
     if(r===4&&(mode==='cpu'||j===0)){
      await prompt.waitFor({state:'visible'});await prompt.locator('[data-final-support-detail]').click();await p.locator('#support-detail-dialog').waitFor({state:'visible'});await p.locator('#support-detail-dialog [data-close-support-detail]').last().click();assert.ok(await prompt.isVisible());
      await prompt.locator('[data-final-support-cancel]').click();assert.equal(await p.locator('[data-card="'+id+'"]').getAttribute('aria-pressed'),'true');await p.locator('[data-act=confirm]').click();await prompt.locator(mode==='cpu'?'[data-final-support-skip]':'[data-final-support-use]').click();
     }else assert.equal(await prompt.isVisible(),false);
    }
    await p.locator('.staged-reveal').waitFor({state:'visible',timeout:20000});const skip=p.locator('[data-act=skip-reveal]');if(await skip.isVisible())await skip.click();await p.locator('.staged-reveal[data-reveal-phase=done]').waitFor({timeout:25000});await p.locator('[data-act=reveal-next]').click();
   }
   await p.locator('.victory-page').waitFor({timeout:15000});
  }finally{await ctx.close()}
 }
});
