import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav','.json':'application/json'};
const widths=[[320,450],[390,720],[640,245],[844,390],[768,1024],[1024,768],[1366,768]];
const raf=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const server=createServer(async(req,res)=>{
 try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('Not found')}
});
test('DX traditional tile skin toggles the same nodes in the hosted match and all 136 catalog tiles',async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:720}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/?v=008');
  await page.locator('#themes').click();
  await page.locator('.mj-mode-setting [data-mahjong-toggle]').click();
  assert.equal(await page.evaluate(()=>MahjongDisplay.mode()),'traditional');
  const catalog=await page.evaluate(()=>{
   closePlusReference();openPlusReference('inventory','all');
   const faces=[...document.querySelectorAll('.pr-tile [data-mahjong-face]')];
   return {n:faces.length,types:new Set(faces.map(x=>x.dataset.mahjongFace)).size,red:faces.filter(x=>/5r$/.test(x.dataset.mahjongFace)).length,backgrounds:faces.every(x=>getComputedStyle(x).backgroundImage.startsWith('url("data:image/svg+xml,')),hidden:faces.every(x=>getComputedStyle(x.querySelector('.pr-art')).visibility==='hidden')}
  });
  assert.deepEqual(catalog,{n:136,types:37,red:3,backgrounds:true,hidden:true});
  await page.evaluate(()=>closePlusReference());
  await page.locator('#home-start').click();
  await page.waitForSelector('#plus-match-frame');
  const f=page.frames().find(f=>f.url().includes('play.html'));
  assert(f);
  await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  // Seed a legal-looking UI fixture into the genuine match rendering path.
  // Keep clock and selection live while changing presentation, independent of random CPU turn.
  await f.evaluate(()=>{
   clearTimeout(restartTimer);closeDialog();S.phase='turn';S.turn=0;S.dealStep=11;S.pending=null;S.declare=false;S.dora=34;S.doraIndicator=3;S.players[0].hand=[0,34,5,9,10,11,27,27];S.players[0].melds=[[18,18,18]];S.players[0].meldSources=[1];S.players[0].drawn=27;
   S.players[1].river=[{t:35,called:false},{t:23,called:false}];S.players[2].river=[{t:33,called:false}];tsumoSkipped=true;reachSkipped=true;document.body.classList.remove('plus-booting');document.getElementById('round-banner').classList.add('hide');render();choose(0);
   window.dxBaseline={state:S,clock:clockRun,start:clockRun.start,selected,hand:document.querySelector('#handrow .handtile[data-i="0"]'),avatar:document.querySelector('#self-seat .avatar img')};
  });
  assert.equal(await f.evaluate(()=>MahjongDisplay.mode()),'traditional');
  const timings=[];
  for(const [width,height] of widths){
   await page.setViewportSize({width,height});await raf(f);await f.waitForTimeout(70);await raf(f);
   const compare=await f.evaluate(async()=>{
    const b=document.querySelector('header [data-mahjong-toggle]'),tiles=[...document.querySelectorAll('#handrow [data-mahjong-face],#plane .river [data-mahjong-face],#dora-hud [data-mahjong-face]')];
    const bounds=els=>els.map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
    const before=bounds(tiles),modeBefore=MahjongDisplay.mode(),start=performance.now();b.click();
    // Force style calculation and sample before frame scheduling.
    const traditional=MahjongDisplay.mode()==='traditional';
    const styles=tiles.every(e=>traditional?getComputedStyle(e).backgroundImage.startsWith('url("data:image/svg+xml,'):getComputedStyle(e.children[0]).visibility==='visible');
    const elapsed=performance.now()-start;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const after=bounds(tiles),header=b.getBoundingClientRect(),title=document.querySelector('.header-brand').getBoundingClientRect();
    return {before,after,elapsed,styles,changed:modeBefore!==MahjongDisplay.mode(),same:window.dxBaseline.state===S&&window.dxBaseline.clock===clockRun&&clockRun.start===window.dxBaseline.start&&selected===window.dxBaseline.selected&&window.dxBaseline.hand===document.querySelector('#handrow .handtile[data-i="0"]')&&window.dxBaseline.avatar===document.querySelector('#self-seat .avatar img'),fits:header.x>=title.right&&header.right<=innerWidth&&header.bottom<=innerHeight,red:tiles.some(e=>e.dataset.mahjongFace==='m5r'&&e.closest('.dora-tile')),count:tiles.length}
   });
   assert(compare.changed&&compare.styles&&compare.same&&compare.fits&&compare.red&&compare.count>=15,JSON.stringify({width,height,...compare}));
   assert.deepEqual(compare.after,compare.before,'toggle must not change tile positions at '+width+'x'+height);
   timings.push(compare.elapsed);
  }
  // One trusted user click must preserve selection too (document click cancels selection normally).
  const before=await f.evaluate(()=>selected);await f.locator('header [data-mahjong-toggle]').click();assert.equal(await f.evaluate(()=>selected),before);
  const visibleWaits=await f.evaluate(()=>[...document.querySelectorAll('#waitbox [data-mahjong-face]')].map(x=>x.dataset.mahjongFace));
  assert(visibleWaits.length>0,'tenpai wait preview rendered through skin renderer');
  const result=await f.evaluate(()=>{
   const markup=BodojanResultDetail.panel({avatar:avatar(0),name:'テスト',character:'テスト',dealer:false,groups:[[18,18,18],[3,34,5],[9,10,11],[27,27]],winningTile:34,openGroups:1,dora:34,uraDora:33,drawLabel:'ツモ',rows:[['赤ドラ',1,'','翻']],amount:3900,format:formatPoints,tile});
   openDialog(markup,'result-detail');
   const faces=[...document.querySelectorAll('#panel .rd-card [data-mahjong-face]')];
   return {count:faces.length,red:faces.filter(e=>e.dataset.mahjongFace==='m5r').length,background:faces.every(e=>getComputedStyle(e).backgroundImage.startsWith('url("data:image/svg+xml,'))}
  });
  assert.deepEqual(result,{count:13,red:2,background:true});
  await f.evaluate(()=>closeDialog());
  assert.deepEqual(errors,[]);
  // Real settings mode is shared with the parent home in its same-origin hosted frame.
  await f.evaluate(()=>goHome()).catch(e=>{if(!String(e).includes('Frame was detached'))throw e});await page.waitForSelector('#home-start');
  assert.equal(await page.evaluate(()=>MahjongDisplay.mode()),'traditional');
  await page.reload();assert.equal(await page.evaluate(()=>MahjongDisplay.mode()),'traditional');
  timings.sort((a,b)=>a-b);console.log('DX switch forced style median',timings[3].toFixed(2),'ms; max',timings.at(-1).toFixed(2),'ms across 7 viewports');
 } finally {await browser?.close();await new Promise(r=>server.close(r))}
});
