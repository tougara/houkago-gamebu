import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const base=process.env.BODO_CPU_PUBLIC_URL||'http://localhost:8891';
let server,browser;
before(async()=>{
 if(!process.env.BODO_CPU_PUBLIC_URL){
  server=createServer(async(req,res)=>{
   const path=decodeURIComponent(new URL(req.url,base).pathname);
   let f=resolve(root,'.'+path);
   if(!f.startsWith(root+sep))return res.writeHead(403).end();
   if(path.endsWith('/'))f=resolve(f,'index.html');
   try{const bytes=await readFile(f),mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.png':'image/png'}[extname(f)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime}).end(bytes)}catch{res.writeHead(404).end()}
  });await new Promise(r=>server.listen(8891,r));
 }
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
for(const difficulty of ['easy','normal'])for(const formation of ['draft','random'])test(difficulty+' '+formation+' public game entry, 5 rounds and result',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],modules=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().includes('engine.mjs?v='))modules.push([r.url(),r.status()])});
 await p.route('**/bgm/**',r=>r.abort());
 try{
  await p.clock.install();await p.goto(base+'/games/bodo-battle/?v=44');await p.locator('#title-start').click();assert.equal(await p.locator('#release-version').textContent(),'v44');
  await p.locator('#difficulty').selectOption(difficulty);await p.locator('[data-formation='+formation+']').click();await p.locator('[data-act=start-cpu]').click();
  async function step(sel){
   for(let k=0;k<200;k++){
    const t=p.locator(sel).first();
    if(await t.isVisible()&&await t.isEnabled()&&!await p.locator('#battle-cutin').isVisible()&&!await p.locator('#battle-start-cutin').isVisible())return t;
    for(const s of ['#battle-cutin:not([hidden]) .cutin-skip','#battle-start-cutin:not([hidden]) .cutin-skip']){
     const x=p.locator(s).first();if(await x.isVisible())try{await x.click({force:true,timeout:500})}catch{}
    }await p.clock.runFor(450);
   }throw Error('missing '+sel+' '+await p.locator('#app').getAttribute('data-phase'));
  }
  if(formation==='random')await (await step('[data-act=random-next]')).click();
  else for(let i=0;i<6;i++){await (await step('.draft-pool-grid [data-card]:not([disabled])')).click();await (await step('#detail-confirm')).click()}
  await (await step('[data-support=boost]')).click();await (await step('[data-act=confirm-support]')).click();
  for(let i=0;i<5;i++){
   await (await step('.hand [data-card]:not([disabled])')).click();await (await step('[data-act=confirm]')).click();
   if(i===4&&await p.locator('#final-support-confirm-dialog').isVisible())await p.locator('[data-final-support-use]').click();
   for(let k=0;k<200;k++){
    const skip=p.locator('[data-act=skip-reveal]').first(),next=p.locator('[data-act=reveal-next]').first();
    if(await skip.isVisible()){try{await skip.click({force:true,timeout:1500})}catch(e){if(await skip.isVisible())throw e;}}
    if(await next.isVisible()&&await next.isEnabled())break;
    await p.clock.runFor(450);
   }
   await p.locator('[data-act=reveal-next]').click({timeout:3000});
  }
  await step('.victory-page');await (await step('[data-act=end-detail]')).click();
  assert.equal(await p.locator('.history-detail-round').count(),5);
  assert.ok(modules.some(([u,status])=>u.includes('engine.mjs?v=44')&&status===200),JSON.stringify(modules));
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});

for(const formation of ['draft','random'])test('shared-device '+formation+' all five rounds, handover and history',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/bgm/**',r=>r.abort());
 try{
  await p.clock.install();await p.goto(base+'/games/bodo-battle/?v=44');await p.locator('#title-start').click();
  await p.getByRole('button',{name:'キャラ一覧 全18キャラ'}).click();
  assert.match(await p.getByRole('button',{name:'もえのカード詳細'}).innerText(),/戦力7キラー/);
  assert.match(await p.getByRole('button',{name:'からっぴぃのカード詳細'}).innerText(),/基本4キラー/);
  await p.getByRole('button',{name:'キャラ一覧を閉じる'}).click();
  await p.locator('[data-formation='+formation+']').click();await p.locator('[data-act=start-local]').click();
  async function step(sel){
   for(let k=0;k<200;k++){
    const t=p.locator(sel).first();
    if(await t.isVisible()&&await t.isEnabled()&&!await p.locator('#battle-cutin').isVisible()&&!await p.locator('#battle-start-cutin').isVisible())return t;
    for(const xsel of ['#battle-cutin:not([hidden]) .cutin-skip','#battle-start-cutin:not([hidden]) .cutin-skip','[data-act=handover]']){
     const x=p.locator(xsel).first();if(await x.isVisible())try{await x.click({force:true,timeout:500})}catch{}
    }await p.clock.runFor(450);
   }throw Error('missing '+sel+' '+await p.locator('#app').getAttribute('data-phase'));
  }
  if(formation==='random')await (await step('[data-act=random-next]')).click();
  else for(let i=0;i<12;i++){await (await step('.draft-pool-grid [data-card]:not([disabled])')).click();await (await step('#detail-confirm')).click()}
  for(const support of ['boost','wall']){await (await step('[data-support='+support+']')).click();await (await step('[data-act=confirm-support]')).click()}
  for(let i=0;i<5;i++){
   for(let seat=0;seat<2;seat++){
    await (await step('.hand [data-card]:not([disabled])')).click();await (await step('[data-act=confirm]')).click();
    if(i===4&&await p.locator('#final-support-confirm-dialog').isVisible())await p.locator('[data-final-support-use]').click();
   }
   for(let k=0;k<200;k++){
    const skip=p.locator('[data-act=skip-reveal]').first(),next=p.locator('[data-act=reveal-next]').first();
    if(await skip.isVisible())try{await skip.click({force:true,timeout:1500})}catch(e){if(await skip.isVisible())throw e}
    if(await next.isVisible()&&await next.isEnabled())break;
    await p.clock.runFor(450);
   }
   await p.locator('[data-act=reveal-next]').click({timeout:3000});
  }
  await step('.victory-page');await (await step('[data-act=end-detail]')).click();
  assert.equal(await p.locator('.history-detail-round').count(),5);
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});
