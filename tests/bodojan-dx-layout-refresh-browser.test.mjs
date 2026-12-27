import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('Not Found')}});
const sizes=[[320,450],[390,720],[640,245],[844,300],[922,350],[844,390],[768,1024],[1024,768],[1366,768],[1920,940]];
const sets=['一二三四五六七八九','①②③④⑤⑥⑦⑧⑨','123456789','東南西北白發中'];
const glyph=t=>t>=34?sets[t-34][4]:t>=27?sets[3][t-27]:sets[Math.floor(t/9)][t%9];
const raf=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
test('DX controls, catalog width/counts, glyphs and intro banner remain legible across viewport sizes',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/?v=132');
  const metrics=[];
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height});await raf(p);
   const title=await p.evaluate(()=>{
    const group=document.querySelector('.plus-home-links').getBoundingClientRect(),buttons=[...document.querySelectorAll('.plus-home-links button')].map(b=>b.getBoundingClientRect());
    return {n:buttons.length,fits:buttons.every(b=>b.left>=group.left-1&&b.right<=group.right+1&&b.bottom<=innerHeight&&b.top>=0)};
   });assert(title.n===6&&title.fits,JSON.stringify({width,height,title}));
   const mode=await p.evaluate(()=>MahjongDisplay.mode());await p.locator('#home-notation').click();assert.notEqual(await p.evaluate(()=>MahjongDisplay.mode()),mode);
   await p.locator('#home-notation').click();assert.equal(await p.evaluate(()=>MahjongDisplay.mode()),mode);
   await p.locator('#home-inventory').click();await raf(p);
   const result=await p.evaluate(()=>{
    const fam=document.querySelector('.inventory-families'),scroll=document.querySelector('.inventory-scroll'),tile=document.querySelector('.inventory-number-types .pr-tile');
    const counts=[...document.querySelectorAll('.inventory-count')],rect=tile.getBoundingClientRect(),sr=scroll.getBoundingClientRect(),fr=fam.getBoundingClientRect();
    const noWrap=counts.every(c=>getComputedStyle(c).whiteSpace==='nowrap'&&c.scrollWidth<=c.clientWidth+1);
    return {tile:rect.width,scroll:sr.width,fam:fr.width,noWrap,glyphs:[...document.querySelectorAll('.inventory-type-card .pr-tile')].map(x=>[Number(x.dataset.tile),x.querySelector('.pr-number').textContent])};
   });
   assert(result.noWrap&&result.fam>result.scroll*.95,JSON.stringify({width,height,result}));
   assert(result.glyphs.every(([t,g])=>g===glyph(t)),JSON.stringify(result.glyphs));
   // Compact landscape intentionally displays several families at once.
   if(width>height)assert(result.tile>=(height<=500?24:38)&&result.tile<=(height<=500?44.1:76.1),JSON.stringify({width,height,result}));
   await p.locator('#dialog [data-inventory-mode="all"]').click();await raf(p);
   const all=await p.evaluate(()=>[...document.querySelectorAll('#dialog .pr-tile')].map(x=>[Number(x.dataset.tile),x.querySelector('.pr-number').textContent,x.classList.contains('pr-dora')]));
   assert.equal(all.length,136);assert(all.every(([t,g])=>g===glyph(t)));
   assert.equal(all.filter(([t,g,red])=>t>=34&&red).length,3);
   await p.locator('#dialog .pr-head-actions button:last-child').click();
   metrics.push({width,height,catalog:result.tile});
  }
  await p.setViewportSize({width:844,height:300});await raf(p);await p.locator('#home-start').click();await p.waitForSelector('#plus-match-frame');await p.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
  const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{clearTimeout(restartTimer);window.orig={players:S.players,n:S.n};});
  for(const {width,height} of metrics){
   await p.setViewportSize({width,height});await raf(f);
   for(const count of [2,3,4]){
    await f.evaluate(count=>{S.players=orig.players.slice(0,count);S.n=count;S.turn=0;S.phase='intro';showPlusIntro();clearTimeout(restartTimer)},count);await raf(f);
    const intro=await f.evaluate(()=>{
     const b=document.querySelector('.introtitle'),banner=b.getBoundingClientRect(),cards=[...document.querySelectorAll('.introcard')].map(x=>x.getBoundingClientRect());
     const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
     const portraits=[...document.querySelectorAll('.introcard .avatar,.introcard b')].map(x=>x.getBoundingClientRect());
     const obstacles=innerWidth>innerHeight?cards:portraits;
     return {n:cards.length,clear:obstacles.every(c=>!overlap(c,banner))&&cards.every(c=>c.left>=-1&&c.right<=innerWidth+1&&c.top>=-1&&c.bottom<=innerHeight+1),banner:banner.toJSON(),cards:cards.map(x=>x.toJSON()),portraits:portraits.map(x=>x.toJSON()),fade:getComputedStyle(b,'::before').maskImage};
    });
    assert(intro.n===count&&intro.clear&&intro.fade.includes('linear-gradient'),JSON.stringify({width,height,count,intro}));
   }
  }
  await f.evaluate(()=>{S.players=orig.players;S.n=orig.n;S.phase='turn';S.turn=0;S.pending=null;S.dealStep=11;S.declare=false;clearTimeout(restartTimer);closeDialog();tsumoSkipped=true;reachSkipped=true;document.body.classList.remove('plus-booting');document.getElementById('round-banner').classList.add('hide');S.players[0].hand=[0,34,5,9,35,11,18,36,20,27,27];S.players[0].melds=[];S.players[0].drawn=27;S.dora=4;S.doraIndicator=3;render();});
  for(const m of metrics){
   await p.setViewportSize({width:m.width,height:m.height});await raf(f);
   const hand=await f.evaluate(()=>{
    const row=$('handrow'),tiles=[...row.querySelectorAll('.handtile[data-i]')],wait=$('wait-button').getBoundingClientRect(),auto=$('auto-win').getBoundingClientRect(),own=$('self-seat').getBoundingClientRect(),r=row.getBoundingClientRect();
    return {tw:tiles[0].getBoundingClientRect().width,stack:wait.bottom<=auto.top+1,seatLeft:own.right<=r.left+1,seatHeight:own.height,glyphs:tiles.map(x=>[Number(x.dataset.tile),x.querySelector('.plus-number').textContent,x.classList.contains('dora-tile')]),all:[...Array(37)].map((_,i)=>{const e=document.createElement('div');e.innerHTML=tile(i);return [i,e.querySelector('.plus-number').textContent]})};
   });
   assert(hand.glyphs.every(([t,g])=>g===glyph(t))&&hand.all.every(([t,g])=>g===glyph(t)));
   assert.equal(hand.glyphs.filter(([t,g,red])=>t>=34&&red).length,3);
   if(m.width>m.height)assert(hand.stack&&hand.seatLeft&&hand.seatHeight>=25,JSON.stringify({m,hand}));
   m.hand=hand.tw;
  }
  for(const [width,height] of [[320,450],[390,660],[390,720],[414,850],[390,868],[768,1024]]){
   await p.setViewportSize({width,height});await raf(f);
   const dora=await f.evaluate(()=>{
    const d=$('dora-hud').getBoundingClientRect(),seats=[...document.querySelectorAll('#left .info,#right .info,#top .info')].map(e=>e.getBoundingClientRect());
    const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    return {clear:seats.every(r=>!overlap(d,r)),dora:d.toJSON(),seats:seats.map(x=>x.toJSON()),brand:document.querySelector('.header-brand').getBoundingClientRect().toJSON(),menu:document.querySelector('#game>header>div:last-child').getBoundingClientRect().toJSON()};
   });
   assert(dora.clear,JSON.stringify({width,height,dora}));
  }
  assert.deepEqual(errors,[]);console.log(JSON.stringify(metrics));
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
