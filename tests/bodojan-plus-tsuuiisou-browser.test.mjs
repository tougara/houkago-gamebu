import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'};
let browser,server,base;
before(async()=>{
 server=createServer(async(req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+p);if(!file.startsWith(root+sep)){res.writeHead(403).end();return}if(p.endsWith('/'))file=resolve(file,'index.html');try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port+'/games/bodojan/plus/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BODO_CHROMIUM_PATH?{executablePath:process.env.BODO_CHROMIUM_PATH}:{})});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r))});
const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
test('8-tile public role list and 3000 filter keep all four character pairs readable across six viewports',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'});
 try{
  await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'?v=137');await p.locator('#home-roles').click();
  assert.equal(await p.locator('.pr-card').count(),26);
  const filter=p.locator('[data-pr-tab="3000"]');
  await filter.click();
  assert.equal(await p.locator('.pr-card').count(),1);
  const card=p.locator('.pr-card').filter({hasText:'ツーイーソー'});assert.match(await card.textContent(),/字一色/);assert.match(await card.textContent(),/3,000点/);assert.equal(await card.locator('[data-tile]').count(),16);
  for(const [width,height] of [[320,450],[390,660],[640,245],[844,390],[768,1024],[1366,768]]){
   await p.setViewportSize({width,height});await p.evaluate(frames);
   const measured=await card.evaluate(el=>{const scroll=el.closest('.pr-scroll'),rr=scroll.getBoundingClientRect(),tiles=[...el.querySelectorAll('[data-tile]')].map(n=>n.getBoundingClientRect());return {overflow:scroll.scrollWidth-scroll.clientWidth,windowW:document.documentElement.scrollWidth-innerWidth,tiles:tiles.length,h:rr.height,allSame:tiles.every(r=>Math.abs(r.width-tiles[0].width)<1&&Math.abs(r.height-tiles[0].height)<1),inside:tiles.every(r=>r.left>=rr.left-1&&r.right<=rr.right+1)}});
   assert(measured.h>20&&measured.overflow<=1&&measured.windowW<=1&&measured.tiles===16&&measured.allSame&&measured.inside,JSON.stringify({width,height,measured}));
  }
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});
test('8-tile live candidate and detail display obligatory Suutoitsu and actual 5000 points',async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:660},reducedMotion:'reduce'});
 try{
  await ctx.route('**/*',r=>/\.(mp3|m4a|wav)(\?|$)/.test(r.request().url())?r.abort():r.continue());
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'play.html?cpu=1');await p.waitForFunction(()=>!!S);
  await p.evaluate(()=>{serial++;clearTimeout(restartTimer);closeDialog();document.body.classList.remove('plus-booting');S.phase='turn';S.turn=0;S.dealer=0;S.dora=0;S.limit=300;S.scoreRules=15;S.dealerBonus=false;S.honbaBonus=false;S.players.forEach(x=>{x.river=[];x.melds=[];x.meldSources=[];x.drawn=null});S.players[0].hand=[0,21,21,22,22,23,23,24];S.players[0].drawn=24;selected=0;tsumoSkipped=reachSkipped=true;render()});
  const button=p.locator('#role-candidates [data-role="16"]');await button.waitFor();
  assert.match(await button.textContent(),/5,000点/);
  await button.click();const sheet=p.locator('.role-sheet');assert.match(await sheet.textContent(),/ツーイーソー/);assert.match(await sheet.textContent(),/スートイツ 1,000点/);assert.equal(await sheet.locator('.plus-detail-group').count(),4);assert.match(await sheet.locator('.role-title strong').textContent(),/5,000点/);
  assert.deepEqual(errors,[]);
 }finally{await ctx.close()}
});
