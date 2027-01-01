import {assertDraft,assertRoster,exerciseBattleInfo,assertRevealRows,assertBattleIntro,assertHomeCancel,assertDraftReady} from './bodo-battle-v21-assertions.mjs';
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
test('official title branded routes v4, all local choices and legacy direct online',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:700}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.goto(base+'/games/bodo-battle/');await page.locator('[data-act=start-cpu]').waitFor();await page.locator('#title-start').click();assert.match(page.url(),/bodo-battle-v4/);
 assert.equal(await page.locator('.hero-cast-figure').count(),18);await page.locator('.hero-cast-figure img').first().evaluate(el=>el.decode());assert.equal(await page.locator('.brand-title-logo img').evaluate(el=>el.complete&&el.naturalWidth>0),true);
 assert.equal(await page.locator('#rules').isVisible(),false);await page.locator('[data-act=home-rules]').click();await page.locator('#rules-dialog').waitFor({state:'visible'});await page.locator('[data-close-rules]').first().click();
 await page.locator('#difficulty').selectOption('hard');await page.locator('[data-act=start-cpu]').click();await page.locator('.draft-phase').waitFor();
 assert.equal(await page.evaluate(()=>localStorage.getItem('bodo-battle.difficulty')),'hard');
 await page.locator('#battle-cutin .cutin-skip').click();await assertDraftReady(page,{skip:true});await page.locator('#battle-cutin').waitFor({state:'hidden'});
 await page.locator('#home').click();await page.locator('#home-confirm-dialog').waitFor({state:'visible'});await page.locator('#home-confirm-dialog [data-home-confirm]').click();await page.locator('[data-act=start-local]').waitFor();
 await page.locator('[data-act=catalog]').click();await page.locator('#catalog-dialog').waitFor({state:'visible'});assert.equal(await page.locator('[data-catalog-card]').count(),18);await page.locator('[data-close-catalog]').click();
 await page.locator('[data-act=effects]').click();await page.locator('.effects-gallery').waitFor();await page.locator('[data-act=go-home]').click();
 await page.route(/\/online\/\?game=bodo-battle/,route=>route.fulfill({status:200,contentType:'text/html',body:'<h1>lobby intercepted</h1>'}));
 await page.locator('[data-act=start-online]').click();await page.waitForURL(u=>u.pathname==='/online/'&&u.searchParams.get('game')==='bodo-battle-v4-standard');
 await page.goto(base+'/games/bodo-battle/?online=1&room=ABCD2345');await page.waitForURL(u=>u.pathname==='/online/'&&u.searchParams.get('game')==='bodo-battle');assert.deepEqual(errors,[]);
 }finally{await context.close()}
});

for(const format of ['standard','advance'])for(const [mode,w,h] of [['cpu',390,700],['local',815,348]])test('v4 '+format+' '+mode+' offline all five rounds; portrait/landscape',async()=>{const count=format==='standard'?1:2;
 const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.addInitScript(()=>{window.__chapterLabels=[];window.__revealMarks=[];new MutationObserver(()=>{const c=document.querySelector('#battle-cutin'),s=document.querySelector('.staged-reveal');if(c&&!c.hidden&&c.dataset.chapter){const t=c.querySelector('.cutin-kicker').textContent;if(!window.__chapterLabels.includes(t))window.__chapterLabels.push(t)}if(s&&s.dataset.revealRound==='1'){const phase=s.dataset.revealPhase;if(!window.__revealMarks.some(x=>x.phase===phase))window.__revealMarks.push({phase,t:performance.now()})}}).observe(document,{subtree:true,attributes:true,childList:true})});await page.goto(base+'/games/bodo-battle/?v=27');await page.locator('[data-format="'+format+'"]').click();await page.locator('[data-act=start-'+mode+']').click();const app=page.locator('#app');let n=0,introChecked=false,draftReadyChecked=false;
 while(n++<220){
  const phase=await app.getAttribute('data-phase');
  if(await page.locator('#battle-cutin[data-chapter="2"]:not([hidden])').isVisible()){await assertDraftReady(page,{reduce:true,skip:true});draftReadyChecked=true;continue;}
  if(await page.locator('#battle-cutin[data-chapter="3"]:not([hidden])').isVisible()){await assertBattleIntro(page,format==='advance'&&mode==='cpu');introChecked=true;continue;}
  const cutin=page.locator('#battle-cutin:not([hidden]) .cutin-skip');if(await cutin.isVisible()){await cutin.click();continue;}
  if(phase==='end')break;
  if(phase==='draft'){
    const pick=app.locator('[data-card]:not([disabled])').first();
    if(await pick.isVisible()&&!(await app.evaluate(e=>e.inert))){await pick.click();await page.locator('#detail-confirm').click();continue}
  }
  if(phase==='handover'){const hand=app.locator('[data-act=handover]');if(await hand.isEnabled()){await hand.click();continue}}
  if(phase==='support'){
    const choices=app.locator('[data-support]:not([disabled])');
    if(await choices.count()>=2){await assertRoster(page);assert.ok(await page.locator('#home').isVisible());for(let i=0;i<count;i++)await choices.nth(i).click();await app.locator('[data-act=confirm-support]').click();continue}
  }
  if(phase==='battle'){
    const pick=app.locator('[data-card]:not([disabled])').first();if(await pick.isVisible()&&!(await app.evaluate(e=>e.inert))){assert.equal(await app.locator('[data-act=confirm]').isEnabled(),false);const id=await pick.getAttribute('data-card');await pick.click();const round=Number((await app.locator('.battle-kicker').textContent()).match(/第(\d+)戦/)[1])-1;await exerciseBattleInfo(page,id,undefined,round);if(round===0||(mode==='local'&&format==='advance'&&round===2))await assertHomeCancel(page);await app.locator('[data-act=confirm]').click();continue}
  }
  if(phase==='reveal'){
    if(mode==='local'&&format==='advance'&&await app.locator('.staged-reveal[data-reveal-round="1"]').count()&&['locked','first','second'].includes(await app.locator('.staged-reveal').getAttribute('data-reveal-phase'))){await app.locator('.staged-reveal[data-reveal-phase="base-strike-first"]').waitFor({timeout:7000});const marks=await page.evaluate(()=>window.__revealMarks);const t=x=>marks.find(y=>y.phase===x)?.t;assert.ok(t('second')-t('first')>=1200&&t('second')-t('first')<=1750,JSON.stringify(marks));assert.ok(t('base-strike-first')-t('second')>=1100&&t('base-strike-first')-t('second')<=1650,JSON.stringify(marks));}
    const skip=app.locator('[data-act=skip-reveal]');if(await skip.isVisible()){await skip.click();continue}
    const next=app.locator('[data-act=reveal-next]');if(await next.isVisible()&&await next.isEnabled()){await assertRevealRows(page);await next.click();continue}
  }
  await page.waitForTimeout(250);
 }
 assert.equal(draftReadyChecked,true);assert.equal(introChecked,true);assert.ok((await page.evaluate(()=>window.__chapterLabels)).every(s=>!/(?:STEP|[1-4]\s*\/\s*4)/.test(s)));await page.locator('.victory-page').waitFor({timeout:10000});
 await app.locator('[data-act=end-detail]').click();assert.equal(await page.locator('[data-history-card]').count(),10);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=2);
 assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});

test('v20 standard is default, advance rules and home selection are explicit, mode is locked in a game',async()=>{
 const c=await browser.newContext({viewport:{width:390,height:700}}),p=await c.newPage();
 try{await p.goto(base+'/games/bodo-battle/?v=27');await p.locator('[data-format=standard]').waitFor();assert.equal(await p.locator('[data-format=standard]').getAttribute('aria-pressed'),'true');assert.equal(await p.locator('.brand-hero-facts').count(),0);assert.match(await p.locator('[data-format=standard] small').textContent(),/固定4種・1枚/);
 await p.locator('[data-act=home-rules]').click();assert.match(await p.locator('#rule-mode-title').textContent(),/スタンダード.*1枚/);assert.equal(await p.locator('[data-advanced-only]:visible').count(),0);await p.locator('#rules-dialog .primary').click();
 await p.locator('[data-format=advance]').click();assert.equal(await p.locator('[data-format=advance]').getAttribute('aria-pressed'),'true');assert.equal(await p.locator('.brand-hero-facts').count(),0);assert.match(await p.locator('[data-format=advance] small').textContent(),/抽選4種・2枚/);await p.locator('[data-act=home-rules]').click();assert.match(await p.locator('#rule-mode-title').textContent(),/アドバンス.*2枚/);assert.equal(await p.locator('[data-advanced-only]:visible').count(),2);await p.locator('#rules-dialog .primary').click();
 await p.locator('[data-act=start-cpu]').click();await p.locator('.draft-phase').waitFor();assert.equal(await p.locator('[data-format]').count(),0);
 }finally{await c.close()}
});