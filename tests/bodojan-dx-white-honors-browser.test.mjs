import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright'),root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp'};
const palette={east:'rgb(23, 32, 39)',south:'rgb(23, 32, 39)',west:'rgb(23, 32, 39)',north:'rgb(23, 32, 39)',white:'rgb(255, 255, 255)',green:'rgb(20, 113, 67)',red:'rgb(190, 36, 52)'};
async function verify(page,sel,expectedCount=7){
 const data=await page.evaluate(sel=>[...document.querySelectorAll(sel)].map(f=>{const glyph=f.querySelector('.plus-number,.pr-number');const s=getComputedStyle(f),g=getComputedStyle(glyph),r=f.getBoundingClientRect(),a=glyph.getBoundingClientRect();return {face:f.dataset.mahjongFace,bg:s.backgroundColor,ink:g.color,inkBg:g.backgroundColor,stroke:g.webkitTextStrokeColor,strokeWidth:g.webkitTextStrokeWidth,visible:g.visibility,rect:[r.x,r.y,r.width,r.height],fits:a.left>=r.left-1&&a.right<=r.right+1&&a.top>=r.top-1&&a.bottom<=r.bottom+1}}),sel);
 const honors=data.filter(d=>Object.hasOwn(palette,d.face));
 assert(honors.length>=expectedCount,JSON.stringify({sel,honors}));
 for(const a of honors){assert.equal(a.bg,'rgb(255, 255, 255)',JSON.stringify(a));assert.equal(a.inkBg,'rgb(255, 255, 255)',JSON.stringify(a));assert.equal(a.ink,palette[a.face],JSON.stringify(a));assert.equal(a.visible,'visible'); if(a.face==='white'){assert.equal(a.stroke,'rgb(23, 32, 39)');assert(parseFloat(a.strokeWidth)>=1)}}
 for(const a of data.filter(d=>!Object.hasOwn(palette,d.face))){assert.notEqual(a.bg,'rgb(255, 255, 255)',JSON.stringify(a));if(!/5r$/.test(a.face))assert.equal(a.ink,'rgb(255, 255, 255)')}
 return data
}
test('DX white character honor faces use distinct traditional ink in real match, river, dora, result and all reference tiles',async()=>{
 const server=createServer(async(req,res)=>{try{let p=path.join(root,new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const data=await readFile(p);res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.BODO_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  const p=await browser.newPage({viewport:{width:390,height:720},reducedMotion:'reduce'});await p.route(/\.(mp3|m4a|wav)(\?|$)/,r=>r.abort());const errors=[];p.on('pageerror',e=>errors.push(e.stack));
  await p.goto('http://127.0.0.1:'+server.address().port+'/games/bodojan/dx/');
  await p.evaluate(()=>{MahjongDisplay.set('character');openPlusReference('inventory','all')});
  const inventory='#dialog .pr-tile [data-mahjong-face]';
  const all=await verify(p,inventory,28);assert.equal(all.length,136);
  await p.evaluate(()=>{MahjongDisplay.set('traditional');});
  assert.equal(await p.locator(inventory).first().evaluate(e=>getComputedStyle(e).backgroundImage.startsWith('url("data:image/svg+xml,')),true);
  await p.evaluate(()=>{MahjongDisplay.set('character');closePlusReference()});
  await p.locator('#home-start').click();await p.frameLocator('#plus-match-frame').locator('#game').waitFor({state:'attached'});
  const f=p.frames().find(x=>x.url().includes('play.html'));await f.waitForFunction(()=>typeof S!=='undefined'&&!!S);
  await f.evaluate(()=>{serial++;cancelScheduledStep();stopClock();closeDialog();S.phase='turn';S.turn=0;S.dealStep=11;S.pending=null;S.declare=false;S.dora=32;S.doraIndicator=31;S.doras=[32];S.doraIndicators=[31];S.players[0].hand=[0,4,34,9,27,28,29,30,31,32,33];S.players[0].drawn=33;S.players[0].melds=[];S.players[0].meldKinds=[];S.players[1].river=[27,28,29,30,31,32,33].map(t=>({t,called:false}));tsumoSkipped=true;reachSkipped=true;kanSkipped=true;document.body.classList.remove('plus-booting');$('round-banner').classList.add('hide');render()});
  const board='#handrow [data-mahjong-face],#plane .river [data-mahjong-face],#dora-hud [data-mahjong-face]';
  for(const [width,height] of [[320,450],[390,720],[640,245],[844,390],[768,1024],[1366,768]]){
   await p.setViewportSize({width,height});await f.waitForTimeout(80);
   const visible=await verify(f,board,15);
   const before=visible.map(d=>d.rect);
   await f.evaluate(()=>MahjongDisplay.set('traditional',false));
   const after=await f.evaluate(sel=>[...document.querySelectorAll(sel)].map(f=>{const r=f.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}),board);
   assert.deepEqual(after,before,'face geometry does not change');
   await f.evaluate(()=>MahjongDisplay.set('character',false));
  }
  await f.evaluate(()=>{S.dora=31;S.doraIndicator=33;S.doras=[31];S.doraIndicators=[33];render()});
  await verify(f,'#dora-hud [data-mahjong-face]',1);
  await f.evaluate(()=>{const markup=BodojanResultDetail.panel({avatar:avatar(0),name:'検証',character:'検証',dealer:false,groups:[[27,27,27],[32,32,32],[33,33,33],[31,31]],winningTile:31,openGroups:0,dora:32,uraDora:33,drawLabel:'ツモ',rows:[['ヤクハイ',1,'','翻']],amount:3900,format:formatPoints,tile});openDialog(markup,'result-detail')});
  await verify(f,'#panel .rd-card [data-mahjong-face]',13);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
});
