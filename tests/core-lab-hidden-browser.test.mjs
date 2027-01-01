import {assertDraft,assertRoster,exerciseBattleInfo,assertRevealRows,assertBattleIntro,assertHomeCancel,assertDraftReady} from './bodo-battle-v21-assertions.mjs';

import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {evaluateDuel} from '../games/bodo-battle-v4/engine.mjs';
const root=resolve(fileURLToPath(new URL('../',import.meta.url))),base='http://localhost:8788';
let server,browser;const legacyAssets=new Map();
before(async()=>{
 if(process.env.CORE_LEGACY_CACHE_TEST){const {execFileSync}=await import('node:child_process');const old='387827f2ce1685350157d07304641290fee532f0';for(const file of ['index.html','app.mjs','engine.mjs','online.mjs','style.css'])legacyAssets.set('/games/bodo-battle-v4/'+(file==='index.html'?'':file),{body:execFileSync('git',['show',old+':games/bodo-battle-v4/'+file]),mime:file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css':'text/javascript'});}
 server=createServer(async(req,res)=>{
 const path=decodeURIComponent(new URL(req.url,base).pathname);const legacy=req.headers.cookie?.includes('corev38=1')?legacyAssets.get(path):null;if(legacy)return res.writeHead(200,{'Content-Type':legacy.mime}).end(legacy.body);if(path==='/online/config.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end("window.HOUKAGO_ONLINE_API_URL='http://localhost:8787';");
 let file=resolve(root,'.'+path);if(!file.startsWith(root+sep)&&file!==root)return res.writeHead(403).end();if(path.endsWith('/'))file=resolve(file,'index.html');
 try{const bytes=await readFile(file),mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png'}[extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime}).end(bytes)}catch{res.writeHead(404).end()}
 });await new Promise(r=>server.listen(8788,r));browser=await chromium.launch({headless:true,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
async function wait(fn,label,ms=30000){const start=Date.now();while(Date.now()-start<ms){if(await fn())return;await new Promise(r=>setTimeout(r,50))}throw Error(label)}
async function side(w,h){const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:w<600,hasTouch:true,reducedMotion:'reduce'}),page=await ctx.newPage(),frames=[],errors=[];
 await page.route('**/bgm/**',r=>r.abort());page.on('pageerror',e=>errors.push(e.message));page.on('websocket',ws=>ws.on('framereceived',f=>{try{const x=JSON.parse(f.payload.toString());if(x.room)frames.push(x.room)}catch{}}));await page.addInitScript(()=>{window.__draftGeom=[];window.__dealObserved=false;let prior='';new MutationObserver(()=>{if(document.querySelector('#battle-cutin[data-chapter="2"]:not([hidden]) .draft-deal-panel:not([hidden])'))window.__dealObserved=true;const h=document.querySelector('.draft-phase'),c=document.querySelector('#battle-cutin'),m=h?.querySelector('.draft-phase-main'),p=h?.querySelector('.draft-progress'),plan=document.querySelector('.draft-plan');if(!h||!m||!p||!plan)return;const d={i:Number(h.dataset.draftIndex),hidden:h.dataset.turnHidden==='true',visible:getComputedStyle(m).visibility==='visible',cut:!c.hidden,kind:c.dataset.kind,geom:[h,m,p,plan].map(e=>{const r=e.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height]})};const key=JSON.stringify(d);if(key!==prior){window.__draftGeom.push(d);prior=key}}).observe(document,{subtree:true,attributes:true,childList:true})});return{ctx,page,frames,errors}}
const game=s=>s.frames.at(-1)?.bodoBattle?.game;
const cutin=async p=>{await p.locator('#battle-cutin').waitFor({state:'hidden',timeout:35000});await p.locator('#battle-start-cutin').waitFor({state:'hidden',timeout:35000})};
const points=async p=>(await p.locator('.score-number').allTextContents()).map(s=>parseInt(s,10));
for(const formation of ['draft','random'])for(const format of ['standard'])test('real localhost Wrangler Worker and actual lobby: v4 '+format+' '+formation+' two devices, five rounds, reload, rematch, leave',async()=>{const count=format==='standard'?1:2;
 const a=await side(390,700),b=await side(815,348),sides=[a,b],pages=sides.map(s=>s.page);
 try{
 await a.page.goto(base+'/games/bodo-battle/?v=41');await a.page.locator('#title-start').click();assert.equal(await a.page.locator('#release-version').textContent(),'v41');assert.equal(await a.page.locator('#release-version').isVisible(),true);for(const old of ['#home','#mode-badge','#rules'])assert.equal(await a.page.locator(old).isVisible(),false);assert.equal(await a.page.locator('[data-format]').count(),0);await a.page.locator('[data-formation="'+formation+'"]').click();await a.page.locator('[data-act=start-online]').click();await a.page.locator('#nickname').fill('試験A');await a.page.locator('#create').click();
 await a.page.locator('#room-panel').waitFor({state:'visible'});await wait(()=>/^[0-9]{4}$/.test(a.frames.at(-1)?.code||''),'room code');
 const code=a.frames.at(-1).code;await b.page.goto(base+'/online/?game=bodo-battle-v4-'+format+'&room='+code);await b.page.locator('#nickname').fill('試験B');await b.page.locator('#code').fill(code);assert.equal(await b.page.locator('#game option[value^="bodo-battle"]').count(),1);assert.equal(await b.page.locator('#game option[value="bodo-battle-v4-standard"]').textContent(),'ボドバト');await b.page.locator('#join').click();
 await wait(()=>a.frames.at(-1)?.members.length===2&&b.frames.at(-1)?.members.length===2,'join room');
 for(const p of pages)await p.locator('#ready').click();await a.page.locator('#start-secret').click();
 for(const p of pages){await p.waitForURL(/bodo-battle-v4\/\?mode=online/);assert.equal(new URL(p.url()).searchParams.get('v'),'41');await p.locator('#app[data-online-state=connected]').waitFor();assert.equal(await p.locator('body').getAttribute('data-launch'),'ready');assert.equal(await p.locator('#title-start-dialog').isVisible(),false)}
 await wait(()=>game(a)&&game(b),'v3 start');assert.equal(game(a).ruleVersion,4);assert.equal(game(a).format,format);assert.equal(game(a).formation,formation);assert.equal(game(b).formation,formation);assert.equal(game(a).supportCount,count);assert.deepEqual(game(a).supportCandidates,game(b).supportCandidates);if(formation==='draft'){await Promise.all(pages.map(p=>assertDraftReady(p,{reduce:true})));let bPreviousDraft=[];
 for(let d=0;d<12;d++){await wait(()=>game(a)?.draftIndex===d&&game(b)?.draftIndex===d,'draft sync');const g=game(a),p=pages[g.draftTurn];for(const q of pages){await q.locator('.draft-phase[data-draft-index="'+d+'"]').waitFor();await cutin(q);await assertDraft(q,d);}if(d===1){bPreviousDraft=await b.page.evaluate(()=>window.__draftGeom);await b.page.reload();await b.page.locator('#app[data-online-state=connected]').waitFor();await b.page.locator('.draft-phase[data-draft-index="1"]').waitFor();await cutin(b.page);await assertDraft(b.page,1);assert.equal(await b.page.evaluate(()=>window.__dealObserved),false);assert.equal(game(b).draftIndex,1);}await p.locator('[data-card="'+g.pool[0]+'"]').click();await p.locator('#detail-confirm').click();}
 await wait(()=>game(a)?.phase==='support'&&game(b)?.phase==='support','support');for(const p of pages){await cutin(p);const rows=[...(p===b.page?bPreviousDraft:[]),...await p.evaluate(()=>window.__draftGeom)];for(let i=0;i<12;i++){const r=rows.filter(x=>x.i===i);assert.ok(r.some(x=>x.cut&&x.kind==='draft-turn'&&x.hidden&&!x.visible),JSON.stringify(r));assert.ok(r.some(x=>!x.cut&&!x.hidden&&x.visible),JSON.stringify(r));const g=r[0].geom;assert.ok(r.every(x=>x.geom.every((q,k)=>q.every((v,j)=>Math.abs(v-g[k][j])<=1))),JSON.stringify(r));}if(await p.evaluate(()=>innerWidth<innerHeight))await assertRoster(p);else assert.deepEqual(await p.locator('#support-rosters .chiplane').evaluateAll(xs=>xs.map(x=>x.querySelectorAll('button.chip').length)),[6,6]);}
 }else{
  await wait(()=>game(a)?.phase==='support'&&game(b)?.phase==='support','random support');
  assert.deepEqual(game(a).hands,game(b).hands);assert.equal(new Set(game(a).hands.flat()).size,12);
  for(const p of pages){await p.locator('.random-team').first().waitFor();assert.deepEqual(await p.locator('.random-team-cards').evaluateAll(xs=>xs.map(x=>x.querySelectorAll('[data-view-card]').length)),[6,6]);await p.locator('[data-act=random-next]').click();}
 }
 const candidates=game(a).supportCandidates;for(const id of candidates.slice(0,count))await a.page.locator('[data-support="'+id+'"]').click();await a.page.locator('[data-act=confirm-support]').click();await wait(()=>game(b).supportCommitted[0],'secret receipt');assert.deepEqual(game(b).supportChoices,[null,null]);assert.deepEqual(game(b).supports,[[],[]]);
 await b.page.reload();await b.page.locator('#app[data-online-state=connected]').waitFor();assert.deepEqual(game(b).supportChoices,[null,null]);if(formation==='random')await b.page.locator('[data-act=random-next]').click();
 for(const id of [candidates[3]])await b.page.locator('[data-support="'+id+'"]').click();await b.page.locator('[data-act=confirm-support]').click();await wait(()=>game(a)?.phase==='battle'&&game(b)?.phase==='battle','support reveal');assert.deepEqual(game(a).supports,[[candidates[0]],[]]);assert.deepEqual(game(b).supports,[[],[candidates[3]]]);await Promise.all(pages.map(p=>assertBattleIntro(p)));
 for(let r=0;r<5;r++){
 const g=game(a),ids=g.hands.map((h,i)=>h.find(x=>!g.used[i].includes(x))),promptSeat=formation==='draft'?0:1,supports=r===0?(promptSeat===0?[null,candidates[3]]:[candidates[0],null]):r===4&&formation==='draft'?[candidates[0],null]:[null,null],expected=evaluateDuel(g,ids,supports);
 for(let i=0;i<2;i++){const p=pages[i];await cutin(p);await p.locator('[data-card="'+ids[i]+'"]').click();if(r===0)await assertFooterLayout(p);
  const prompt=p.locator('#final-support-confirm-dialog');
  if(r===4&&i===promptSeat){
   const before=JSON.stringify(game(sides[i]));assert.equal(await prompt.isVisible(),false);await p.locator('[data-act=confirm]').click();await prompt.waitFor({state:'visible'});
   assert.match(await prompt.locator('#final-support-heading').textContent(),/切り札未使用ですが使いますか/);assert.equal(JSON.stringify(game(sides[i])),before);
   const fits=await prompt.evaluate(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1});assert.ok(fits);
   await prompt.locator('[data-final-support-detail]').click();await p.locator('#support-detail-dialog').waitFor({state:'visible'});await p.locator('#support-detail-dialog [data-close-support-detail]').last().click();assert.equal(await prompt.isVisible(),true);assert.equal(JSON.stringify(game(sides[i])),before);
   await prompt.locator('[data-final-support-cancel]').click();assert.equal(await prompt.isVisible(),false);assert.equal(await p.locator('[data-card="'+ids[i]+'"]').getAttribute('aria-pressed'),'true');assert.equal(JSON.stringify(game(sides[i])),before);
   await p.locator('[data-act=confirm]').click();await prompt.waitFor({state:'visible'});await prompt.locator(formation==='draft'?'[data-final-support-use]':'[data-final-support-skip]').click();await prompt.waitFor({state:'hidden'});
  }else{
   await p.locator('[data-battle-info=support]').click();
   const info=p.locator('#battle-info-dialog');await info.waitFor({state:'visible'});
   const other=1-i,ownId=i===0?candidates[0]:candidates[3],otherId=i===0?candidates[3]:candidates[0];
   const enemy=game(sides[i]).supportUsed[other].length===0;
   assert.equal(await info.locator('.hidden-support-back').count(),enemy?1:0);
   if(enemy){const back=info.locator('.hidden-support-entry');assert.equal(await back.locator('button').count(),0);assert(!((await back.innerHTML()).includes('data-support-detail')));}
   if(supports[i])await info.locator('[data-battle-support="'+ownId+'"]').click();
   await info.locator('[data-close-battle-info]').click();if(r===0){const state=JSON.stringify(game(sides[i]));await assertHomeCancel(p);assert.equal(JSON.stringify(game(sides[i])),state);}
   await p.locator('[data-act=confirm]').click();assert.equal(await prompt.isVisible(),false);
  }
  if(i===0){await wait(()=>game(b)?.committed[0],'sealed play');assert.equal(game(b).choices[0],null);assert.equal(game(b).supportPending[0],null);}
 }
 await wait(()=>game(a)?.round===r+1&&game(b)?.round===r+1,'round sync');assert.deepEqual(game(a).history.at(-1),expected);assert.deepEqual(game(a).history,game(b).history);for(let i=0;i<2;i++){const v=game(sides[i]);assert.deepEqual(v.supports[1-i],v.supportUsed[1-i]);assert.equal(v.supportHidden[1-i],v.supportUsed[1-i].length===0)}
 for(const p of pages){await p.locator('.staged-reveal').waitFor();const skip=p.locator('[data-act=skip-reveal]');if(await skip.isVisible())await skip.click();await p.locator('.staged-reveal[data-reveal-phase=done]').waitFor();assert.deepEqual(await points(p),game(a).scores);await assertRevealRows(p);await p.locator('[data-act=reveal-next]').click();}
 }
 const match=a.frames.at(-1).bodoBattle.matchId;for(const p of pages){await p.locator('.victory-page').waitFor();await p.locator('[data-act=replay]').click();}
 await wait(()=>a.frames.at(-1)?.bodoBattle?.matchId!==match&&game(a)?.phase===(formation==='random'?'support':'draft')&&game(b)?.phase===(formation==='random'?'support':'draft'),'rematch');assert.equal(game(a).format,format);assert.equal(game(b).format,format);assert.equal(game(a).formation,formation);assert.equal(game(b).formation,formation);
 await cutin(b.page);await b.page.locator('#home').click();await b.page.locator('#home-confirm-dialog').waitFor({state:'visible'});await b.page.locator('#home-confirm-dialog [data-home-confirm]').click();await b.page.waitForURL(/\/online\/\?/);await wait(()=>a.page.url().includes('/online/'),'remaining peer returns to lobby');for(let i=0;i<2;i++)for(const frame of sides[i].frames){const v=frame.bodoBattle?.game;if(v){assert.deepEqual(v.supports[1-i],v.supportUsed[1-i]);assert.equal(v.supportChoices[1-i],null);assert.equal(v.supportPending[1-i],null)}}assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
 }finally{await a.ctx.close();await b.ctx.close()}
});

test('offline CPU and shared-device: own trump visible, opponent back only, handover wipes modal',async()=>{
 for(const mode of ['cpu','local']){
  const x=await side(390,844),p=x.page;
  try{
   await p.clock.install();await p.goto(base+'/games/bodo-battle/?v=41');await p.locator('#title-start').click();
   await p.locator('[data-formation=random]').click();await p.locator('[data-act=start-'+mode+']').click();
   async function step(target){
    for(let k=0;k<100;k++){
     if(await p.locator(target).first().isVisible())return;
     for(const sel of ['#battle-cutin:not([hidden]) .cutin-skip','#battle-start-cutin:not([hidden]) .cutin-skip','[data-act=handover]']){let item=p.locator(sel).first();if(await item.isVisible())try{await item.click({force:true,timeout:500})}catch{}}
     await p.clock.runFor(400);
    }throw Error('missing '+target);
   }
   await step('[data-act=random-next]');await p.locator('[data-act=random-next]').click();
   await step('[data-support=boost]');await p.locator('[data-support=boost]').click();await p.locator('[data-act=confirm-support]').click();
   if(mode==='local'){await step('[data-support=wall]');await p.locator('[data-support=wall]').click();await p.locator('[data-act=confirm-support]').click();}
   await step('[data-battle-info=support]');await p.locator('[data-battle-info=support]').click();
   let d=p.locator('#battle-info-dialog');await d.waitFor({state:'visible'});assert.equal(await d.locator('.hidden-support-back').count(),1);assert.equal(await d.locator('.hidden-support-entry button').count(),0);
   assert.equal(await d.locator('[data-battle-support]').count(),1);await d.locator('[data-close-battle-info]').click();
   await p.locator('.hand [data-card]:not([disabled])').first().click();await p.locator('[data-act=confirm]').click();
   if(mode==='local'){
    await step('[data-battle-info=support]');assert.equal(await d.isVisible(),false);await p.locator('[data-battle-info=support]').click();
    assert.equal(await d.locator('.hidden-support-back').count(),1);assert.equal(await d.locator('[data-battle-support]').count(),1);await d.locator('[data-close-battle-info]').click();
   }
   assert.deepEqual(x.errors,[]);
  }finally{await x.ctx.close()}
 }
});

async function assertFooterLayout(p){const original=p.viewportSize();for(const [w,h] of [[320,568],[360,640],[390,700],[412,915],[430,932],[568,320],[667,375],[815,348],[844,390],[1024,600],[768,1024],[1024,768],[1280,720],[1440,900],[1920,1080]]){await p.setViewportSize({width:w,height:h});const result=await p.locator('#app').evaluate(a=>{const nav=a.querySelector('.battle-info-controls'),foot=a.querySelector('.battle-actionbar'),o=a.querySelector('[data-battle-info=support]'),c=a.querySelector('[data-act=confirm]'),hand=a.querySelector('.hand');const r=e=>{let x=e.getBoundingClientRect();return {left:x.left,right:x.right,top:x.top,bottom:x.bottom,width:x.width,height:x.height}};return {nav:nav.children.length,footer:foot.children.length,o:r(o),c:r(c),h:r(hand),screen:document.documentElement.clientWidth,glow:getComputedStyle(o).animationName};});assert.equal(result.nav,2);assert.equal(result.footer,2);assert.ok(result.o.right<=result.c.left+1,JSON.stringify({w,h,result}));assert.ok(Math.abs(result.o.width-result.c.width)<=1,JSON.stringify({w,h,result}));assert.ok(result.h.bottom<=result.o.top+1,JSON.stringify({w,h,result}));assert.ok(result.o.left>=0&&result.c.right<=result.screen+1,JSON.stringify({w,h,result}));assert.ok(result.o.height>=36&&result.c.height>=36);}await p.setViewportSize(original);}

// Verify the previous cached page, app, engine and connection module against the
// new production protocol. The gate fetches the exact former main commit.
test('v38 cached client can complete a hidden-v39 round without secret data or exceptions',{skip:!process.env.CORE_LEGACY_CACHE_TEST},async()=>{
 const {execFileSync}=await import('node:child_process'),old='387827f2ce1685350157d07304641290fee532f0';
 const a=await side(390,700),b=await side(815,348),pages=[a.page,b.page];try{
 await b.ctx.addCookies([{name:'corev38',value:'1',domain:'localhost',path:'/'}]);
 await a.page.goto(base+'/games/bodo-battle/?v=41');await a.page.locator('#title-start').click();await a.page.locator('[data-formation=random]').click();await a.page.locator('[data-act=start-online]').click();await a.page.locator('#nickname').fill('新');await a.page.locator('#create').click();await wait(()=>/^[0-9]{4}$/.test(a.frames.at(-1)?.code||''),'room code');
 const code=a.frames.at(-1).code;await b.page.goto(base+'/online/?game=bodo-battle-v4-standard&room='+code);await b.page.locator('#nickname').fill('旧');await b.page.locator('#code').fill(code);await b.page.locator('#join').click();await wait(()=>a.frames.at(-1)?.members.length===2,'join');
 for(const p of pages)await p.locator('#ready').click();await a.page.locator('#start-secret').click();
 for(let i=0;i<2;i++){const p=pages[i];try{await p.locator('.random-team').first().waitFor({timeout:8000});await p.locator('[data-act=random-next]').click();}catch(err){console.error('legacy diagnostic',i,p.url(),JSON.stringify([a.errors,b.errors]),await p.evaluate(()=>({url:window.HOUKAGO_ONLINE_API_URL,session:!!sessionStorage.getItem('houkago-online-session-v1')})),(await p.locator('body').innerText()).slice(0,800));throw err;}}
 for(let i=0;i<2;i++){await pages[i].locator('[data-support="'+(i===0?'boost':'wall')+'"]').click();await pages[i].locator('[data-act=confirm-support]').click();}
 await wait(()=>game(a)?.phase==='battle'&&game(b)?.phase==='battle','battle');assert.deepEqual(game(b).supports,[[],['wall']]);assert.equal(game(b).supportHidden[0],true);
 await Promise.all(pages.map(p=>assertBattleIntro(p)));
 const ids=game(a).hands.map(h=>h[0]);
 for(let i=0;i<2;i++){const p=pages[i];await cutin(p);await p.locator('[data-card="'+ids[i]+'"]').click();await p.locator('[data-battle-info=support]').click();await p.locator('#battle-info-dialog').waitFor();assert.equal(await p.locator('#battle-info-dialog [data-battle-support]').count(),1);if(i===0)await p.locator('[data-battle-support=boost]').click();await p.locator('[data-close-battle-info]').click();await p.locator('[data-act=confirm]').click();}
 await wait(()=>game(a)?.round===1&&game(b)?.round===1,'round');assert.deepEqual(game(b).supports,[['boost'],['wall']]);for(const p of pages){await p.locator('.staged-reveal').waitFor();const skip=p.locator('[data-act=skip-reveal]');if(await skip.isVisible())await skip.click();await p.locator('.staged-reveal[data-reveal-phase=done]').waitFor();await p.locator('[data-act=reveal-next]').click();}
 assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
 }finally{await a.ctx.close();await b.ctx.close()}
});


for(const [w,h] of [[390,844],[815,348]])test('v41 startup shows only loading or tap screen, no initial title/game UI: '+w+'x'+h,async()=>{
 const {ctx,page:p}=await side(w,h);let releaseApp;const gate=new Promise(resolve=>releaseApp=resolve);
 let pending=false;await p.route('**/games/bodo-battle-v4/app.mjs?*',async route=>{pending=true;await gate;await route.continue()});
 const hidden=['.shell','#home','#mode-badge','#rules','#se-settings','#release-version','.hg-game-list-link','#app'];
 async function hiddenShell(){for(const sel of hidden)assert.equal(await p.locator(sel).isVisible(),false,sel);assert.equal(await p.locator('.shell').getAttribute('inert'),'');}
 async function shownNav(expected){for(const sel of ['#home','#mode-badge','#rules'])assert.equal(await p.locator(sel).isVisible(),expected,sel);}
 try{
   await p.goto(base+'/games/bodo-battle/?v=41',{waitUntil:'commit'});
   await p.waitForURL(/bodo-battle-v4\//,{waitUntil:'commit'});
   await p.locator('body[data-launch=boot]').waitFor({state:'attached'});
   await wait(()=>pending,'app module blocked');
   await p.locator('#boot-screen').waitFor({state:'visible'});assert.match(await p.locator('#boot-screen').innerText(),/読み込み中/);
   assert.equal(await p.locator('#title-start').isVisible(),false);
   for(let i=0;i<5;i++){await hiddenShell();await p.waitForTimeout(120)}
   // The loading screen never invites the user to tap an inactive control.
   await p.locator('#boot-screen').click();assert.equal(await p.locator('body').getAttribute('data-launch'),'boot');await hiddenShell();
   releaseApp();
   await p.locator('#title-start-dialog[open]').waitFor({state:'visible'});
   assert.equal(await p.locator('body').getAttribute('data-launch'),'gate');assert.equal(await p.locator('#boot-screen').isVisible(),false);await hiddenShell();
   await p.locator('#title-start').click();await p.locator('.brand-home').waitFor({state:'visible'});
   assert.equal(await p.locator('body').getAttribute('data-launch'),'ready');assert.equal(await p.locator('.shell').getAttribute('inert'),null);
   await shownNav(false);assert.equal(await p.locator('#release-version').textContent(),'v41');assert.ok(await p.locator('#release-version').isVisible());assert.ok(await p.locator('#se-settings').isVisible());
   await p.locator('[data-formation=random]').click();await p.locator('[data-act=start-cpu]').click();await p.locator('.random-team').first().waitFor({state:'visible'});
   await shownNav(true);assert.equal(await p.locator('body').getAttribute('data-launch'),'ready');
   await p.locator('#home').click();await p.locator('#home-confirm-dialog [data-home-confirm]').click();await p.locator('.brand-home').waitFor({state:'visible'});
   await shownNav(false);assert.equal(await p.locator('#release-version').textContent(),'v41');assert.ok(await p.locator('#release-version').isVisible());
   assert.equal(await p.locator('#title-start-dialog').isVisible(),false);
 }finally{releaseApp?.();await ctx.close()}
});
test('reproduce v40 audio button and loading header appearing before tap screen', {skip:!process.env.CORE_REPRO_START_FLASH},async()=>{
 const {execFileSync}=await import('node:child_process'),html=execFileSync('git',['show','cc6eb859885b0a8f1d2a031d73fe52b5cd1c742c:games/bodo-battle-v4/index.html']);
 const {ctx,page:p}=await side(390,844);let release;const gate=new Promise(resolve=>release=resolve);
 try{
 await p.route('**/games/bodo-battle-v4/?v=40-probe',route=>route.fulfill({body:html,contentType:'text/html; charset=utf-8'}));
 await p.route('**/games/bodo-battle-v4/app.mjs?*',async route=>{await gate;await route.abort()});
 await p.goto(base+'/games/bodo-battle-v4/?v=40-probe',{waitUntil:'commit'});await p.locator('#app .loading').waitFor({state:'visible'});
 assert.equal(await p.locator('#se-settings').isVisible(),true);assert.equal(await p.locator('.hg-game-list-link').isVisible(),true);assert.equal(await p.locator('#title-start').isVisible(),false);
 }finally{release?.();await ctx.close()}
});
test('reproduce previous v39 first-paint header flash using prior HTML with delayed module',{skip:!process.env.CORE_REPRO_NAV_FLASH},async()=>{
 const {execFileSync}=await import('node:child_process'),html=execFileSync('git',['show','1ac1c31aacfe80acbae825ddf074225439b3fb3b:games/bodo-battle-v4/index.html']);
 const {ctx,page:p}=await side(390,844);let release;const gate=new Promise(resolve=>release=resolve);
 try{
 await p.route('**/games/bodo-battle-v4/?v=39-probe',route=>route.fulfill({body:html,contentType:'text/html; charset=utf-8'}));
 await p.route('**/games/bodo-battle-v4/app.mjs?*',async route=>{await gate;await route.abort()});
 await p.goto(base+'/games/bodo-battle-v4/?v=39-probe',{waitUntil:'commit'});await p.locator('#app .loading').waitFor({state:'visible'});
 for(const sel of ['#home','#mode-badge','#rules'])assert.equal(await p.locator(sel).isVisible(),true);
 assert.equal(await p.locator('#mode-badge').textContent(),'オフライン');
 }finally{release?.();await ctx.close()}
});
